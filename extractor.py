import json
import logging
from typing import Dict, Any, Optional
from urllib.parse import urljoin, urlparse

import requests
import trafilatura
from readability import Document
from bs4 import BeautifulSoup

logger = logging.getLogger(__name__)

REALISTIC_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/124.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "it-IT,it;q=0.9,en-US;q=0.8,en;q=0.7",
    "Accept-Encoding": "gzip, deflate",
    "DNT": "1",
    "Connection": "keep-alive",
    "Upgrade-Insecure-Requests": "1",
}


class ExtractionError(Exception):
    def __init__(self, message: str, status_code: int = 400, error_type: str = "EXTRACTION_FAILED"):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.error_type = error_type


def validate_url(url: str) -> str:
    url = url.strip()
    if not url:
        raise ExtractionError("Inserisci un URL valido.", status_code=400, error_type="INVALID_URL")
    if not url.startswith(("http://", "https://")):
        url = "https://" + url
    parsed = urlparse(url)
    if not parsed.netloc or "." not in parsed.netloc:
        raise ExtractionError("Formato URL non valido. Assicurati di inserire un indirizzo web completo.", status_code=400, error_type="INVALID_URL")
    return url


def fetch_html(url: str) -> str:
    try:
        session = requests.Session()
        response = session.get(url, headers=REALISTIC_HEADERS, timeout=15, allow_redirects=True)
    except requests.exceptions.Timeout:
        raise ExtractionError(
            "Timeout della connessione: il sito ha impiegato troppo tempo a rispondere.",
            status_code=504,
            error_type="TIMEOUT",
        )
    except requests.exceptions.SSLError:
        raise ExtractionError(
            "Errore di sicurezza SSL: impossibile verificare il certificato del sito.",
            status_code=502,
            error_type="SSL_ERROR",
        )
    except requests.exceptions.ConnectionError:
        raise ExtractionError(
            "Pagina non raggiungibile: controlla l'URL o la tua connessione di rete.",
            status_code=502,
            error_type="UNREACHABLE",
        )
    except requests.exceptions.RequestException as exc:
        raise ExtractionError(
            f"Errore durante il recupero della pagina: {str(exc)}",
            status_code=500,
            error_type="REQUEST_ERROR",
        )

    if response.status_code == 403:
        raise ExtractionError(
            "Accesso negato (Errore 403): il sito web blocca l'accesso automatizzato o richiede una verifica anti-bot.",
            status_code=403,
            error_type="FORBIDDEN_403",
        )
    if response.status_code == 401 or response.status_code == 402:
        raise ExtractionError(
            f"Contenuto protetto (Errore {response.status_code}): la pagina richiede autenticazione o abbonamento (paywall).",
            status_code=response.status_code,
            error_type="PAYWALL_AUTH",
        )
    if response.status_code == 404:
        raise ExtractionError(
            "Pagina non trovata (Errore 404): l'articolo cercato non esiste o è stato rimosso.",
            status_code=404,
            error_type="NOT_FOUND_404",
        )
    if response.status_code == 429:
        raise ExtractionError(
            "Troppe richieste (Errore 429): il sito ha temporaneamente limitato gli accessi. Riprova tra qualche istante.",
            status_code=429,
            error_type="RATE_LIMIT",
        )
    if response.status_code >= 400:
        raise ExtractionError(
            f"Il server ha risposto con un errore HTTP {response.status_code}.",
            status_code=response.status_code,
            error_type="HTTP_ERROR",
        )

    if response.encoding is None or response.encoding.lower() == "iso-8859-1":
        response.encoding = response.apparent_encoding or "utf-8"

    html = response.text
    if not html or len(html.strip()) < 100:
        raise ExtractionError(
            "La pagina restituita è vuota o non contiene testo leggibile.",
            status_code=422,
            error_type="EMPTY_RESPONSE",
        )
    return html


def _extract_meta_from_soup(soup: BeautifulSoup, base_url: str) -> Dict[str, Optional[str]]:
    def get_meta(keys):
        for k in keys:
            tag = soup.find("meta", attrs={"property": k}) or soup.find("meta", attrs={"name": k})
            if tag and tag.get("content"):
                return tag["content"].strip()
        return None

    title = get_meta(["og:title", "twitter:title"])
    if not title and soup.title and soup.title.string:
        title = soup.title.string.strip()

    author = get_meta(["author", "article:author", "og:article:author", "twitter:creator", "dc.creator"])
    date = get_meta([
        "article:published_time",
        "og:article:published_time",
        "pubdate",
        "publishdate",
        "date",
        "dc.date",
    ])
    if not date:
        time_tag = soup.find("time")
        if time_tag:
            date = time_tag.get("datetime") or time_tag.get_text(strip=True)

    image = get_meta(["og:image", "twitter:image", "twitter:image:src"])
    if image:
        image = urljoin(base_url, image)

    sitename = get_meta(["og:site_name", "application-name"])
    if not sitename:
        sitename = urlparse(base_url).netloc.replace("www.", "")

    return {
        "title": title,
        "author": author,
        "date": date,
        "image": image,
        "sitename": sitename,
    }


def _clean_and_normalize_html(raw_html: str, base_url: str) -> str:
    """Normalizza l'HTML estratto mantenendo paragrafi, H2/H3, citazioni, liste, link e immagini."""
    soup = BeautifulSoup(raw_html, "html.parser")

    for bad in soup.find_all(["script", "style", "iframe", "form", "button", "nav", "footer", "aside"]):
        bad.decompose()

    # Converti H1 in H2 nel corpo per evitare conflitti col titolo principale e H4-H6 in H3
    for h1 in soup.find_all("h1"):
        h1.name = "h2"
    for h_tag in soup.find_all(["h4", "h5", "h6"]):
        h_tag.name = "h3"

    # Trafilatura può usare <head rend="h2"> o simili se proviene da XML/HTML
    for head_tag in soup.find_all("head"):
        rend = head_tag.get("rend", "h2")
        head_tag.name = "h3" if "3" in rend else "h2"
        head_tag.attrs = {}

    for quote_tag in soup.find_all("quote"):
        quote_tag.name = "blockquote"
        quote_tag.attrs = {}

    # Rendi assoluti i link e le immagini e apri i link in una nuova scheda
    for a in soup.find_all("a"):
        href = a.get("href")
        if href:
            a["href"] = urljoin(base_url, href)
            a["target"] = "_blank"
            a["rel"] = "noopener noreferrer"

    for img in soup.find_all("img"):
        src = img.get("src") or img.get("data-src") or img.get("data-lazy-src")
        if src:
            img["src"] = urljoin(base_url, src)
            img["loading"] = "lazy"
        else:
            img.decompose()

    # Rimuovi attributi superflui (class, id, style, ecc.) per garantire un testo pulito
    allowed_attrs = {
        "a": ["href", "title", "target", "rel"],
        "img": ["src", "alt", "title", "loading"],
    }
    for tag in soup.find_all(True):
        allowed = allowed_attrs.get(tag.name, [])
        tag.attrs = {k: v for k, v in tag.attrs.items() if k in allowed}

    return str(soup).strip()


def _detect_paywall_or_empty(text_content: str, full_soup: BeautifulSoup) -> Optional[str]:
    clean_words = text_content.split()
    if len(clean_words) < 35:
        page_text = full_soup.get_text(" ", strip=True).lower()
        paywall_keywords = [
            "abbonati per continuare",
            "contenuto riservato agli abbonati",
            "subscribe to continue",
            "subscribe to read",
            "this article is for subscribers",
            "enable javascript and cookies to continue",
            "please verify you are a human",
            "cloudflare",
            "captcha",
        ]
        for kw in paywall_keywords:
            if kw in page_text:
                return (
                    "Impossibile estrarre l'articolo completo: la pagina sembra protetta da un paywall rigido "
                    "o da un sistema di protezione anti-bot."
                )
        if len(clean_words) < 10:
            return "Impossibile individuare il corpo principale dell'articolo in questa pagina."
    return None


def extract_article(url: str) -> Dict[str, Any]:
    url = validate_url(url)
    raw_html = fetch_html(url)
    full_soup = BeautifulSoup(raw_html, "html.parser")
    soup_meta = _extract_meta_from_soup(full_soup, url)

    title = soup_meta["title"]
    author = soup_meta["author"]
    date = soup_meta["date"]
    image = soup_meta["image"]
    sitename = soup_meta["sitename"]
    content_html = ""
    extractor_used = "trafilatura"

    # 1. Tentativo primario con Trafilatura
    try:
        metadata = trafilatura.extract_metadata(raw_html, default_url=url)
        if metadata:
            title = metadata.title or title
            author = metadata.author or author
            date = metadata.date or date
            if metadata.image:
                image = urljoin(url, metadata.image)
            sitename = metadata.sitename or sitename

        traf_html = trafilatura.extract(
            raw_html,
            url=url,
            output_format="html",
            include_formatting=True,
            include_links=True,
            include_images=False,
            include_tables=True,
            favor_recall=True,
        )
        if traf_html:
            cleaned = _clean_and_normalize_html(traf_html, url)
            text_only = BeautifulSoup(cleaned, "html.parser").get_text(" ", strip=True)
            if len(text_only.split()) >= 40:
                content_html = cleaned
    except Exception as exc:
        logger.warning("Trafilatura extraction failed for %s: %s", url, exc)

    # 2. Fallback con readability-lxml + BeautifulSoup4
    if not content_html:
        extractor_used = "readability-lxml + bs4"
        try:
            doc = Document(raw_html)
            if not title or title == sitename:
                title = doc.short_title() or doc.title() or title
            summary_html = doc.summary(html_partial=True)
            if summary_html:
                cleaned = _clean_and_normalize_html(summary_html, url)
                text_only = BeautifulSoup(cleaned, "html.parser").get_text(" ", strip=True)
                if len(text_only.split()) >= 15:
                    content_html = cleaned
        except Exception as exc:
            logger.warning("Readability fallback failed for %s: %s", url, exc)

    # 3. Ultimo fallback puro BeautifulSoup su tag <article> o <main>
    if not content_html:
        extractor_used = "beautifulsoup4"
        container = full_soup.find("article") or full_soup.find("main") or full_soup.find("body")
        if container:
            paragraphs = container.find_all(["h2", "h3", "p", "blockquote", "ul", "ol"])
            if paragraphs:
                joined = "\n".join(str(p) for p in paragraphs)
                content_html = _clean_and_normalize_html(joined, url)

    plain_text = BeautifulSoup(content_html, "html.parser").get_text("\n\n", strip=True) if content_html else ""
    paywall_msg = _detect_paywall_or_empty(plain_text, full_soup)
    if paywall_msg and len(plain_text.split()) < 25:
        raise ExtractionError(paywall_msg, status_code=422, error_type="PAYWALL_OR_EMPTY")

    if not content_html:
        raise ExtractionError(
            "Impossibile estrarre un contenuto leggibile dalla pagina fornita.",
            status_code=422,
            error_type="EXTRACTION_FAILED",
        )

    word_count = len(plain_text.split())
    reading_time_min = max(1, round(word_count / 220))

    return {
        "url": url,
        "title": title or "Articolo senza titolo",
        "author": author,
        "date": date,
        "image": image,
        "sitename": sitename,
        "content_html": content_html,
        "word_count": word_count,
        "reading_time_min": reading_time_min,
        "extractor": extractor_used,
        "warning": paywall_msg,
    }
