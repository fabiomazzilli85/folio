# Folio

**Folio** è un'applicazione web locale di lettura e studio tipografico che trasforma qualsiasi articolo online in una pagina pulita e priva di distrazioni.

Basata su **FastAPI** (Python) e **Vanilla JavaScript** senza passaggi di build, estrae automaticamente il corpo principale delle pagine web rimuovendo banner, pop-up e script, permette di calibrare ogni dettaglio tipografico, modificare o annotare il testo direttamente nella pagina ed esportarlo in **Markdown**, **TXT** o **PDF**.

---

## Funzionalità principali

### Estrazione semantica multi-stadio
Il motore di estrazione ([`extractor.py`](extractor.py)) utilizza una pipeline a tre livelli con fallback automatico per massimizzare la compatibilità con i siti web:
1. **Trafilatura** (estrazione primaria del testo formattato e dei metadati: titolo, autore, data, immagine di copertina e nome del sito).
2. **readability-lxml + BeautifulSoup4** (primo fallback).
3. **BeautifulSoup4** su `<article>`, `<main>` o `<body>` (fallback finale).

L'HTML estratto viene ripulito da elementi non pertinenti (`<script>`, `<style>`, `<iframe>`, `<form>`, `<nav>`, `<footer>`, `<aside>`), normalizzato nella gerarchia dei titoli (`H2`/`H3`) e arricchito con il calcolo automatico del **numero di parole** e del **tempo di lettura stimato**. Include inoltre una gestione esplicita di errori di rete, timeout, codici HTTP (`401`, `402`, `403`, `404`, `429`) e rilevamento di paywall o protezioni anti-bot.

### Controlli di leggibilità e studio tipografico
Attraverso il pannello laterale **Leggibilità (`Aa`)** è possibile personalizzare l'esperienza di lettura in tempo reale:
- **4 famiglie di caratteri**:
  - *Serif Classico* (`Merriweather` / Georgia)
  - *Sans Moderno* (`Inter` / System-UI)
  - *Serif Editoriale* (`Charter` / Lora)
  - *Monospace* (`JetBrains Mono` / Courier)
- **Dimensione del testo**: da `14px` a `28px`
- **Interlinea**: da `1.2` a `2.2`
- **Larghezza della colonna**: da `50ch` a `90ch`
- **Allineamento**: a sinistra o giustificato
- **4 temi colore**: Chiaro, Seppia, Scuro e Alto Contrasto
- **Colori personalizzati**: selettori dedicati per scegliere esattamente colore di sfondo e del testo
- **Persistenza locale**: tutte le preferenze vengono salvate automaticamente in `localStorage` e possono essere ripristinate con un clic.

### Modifica diretta e annotazione
Attivando la modalità **Modifica** (`contenteditable`), è possibile intervenire direttamente sul titolo e sul corpo dell'articolo:
- Formattazione rapida: **Grassetto** (`Ctrl/Cmd+B`), *Corsivo* (`Ctrl/Cmd+I`), <u>Sottolineato</u> (`Ctrl/Cmd+U`)
- **Evidenziazione** del testo selezionato (`<mark>`)
- **Inserimento di note personali** (`+ Nota`) dopo il paragrafo corrente
- **Eliminazione di blocchi/paragrafi** superflui
- Aggiornamento automatico del conteggio parole e del tempo di lettura al termine della modifica.

### Esportazione e stampa PDF
Dal menu **Esporta** è possibile salvare l'articolo (incluse eventuali modifiche, evidenziazioni e note):
- **Copia testo pulito** negli appunti
- **Markdown (`.md`)** con metadati, titoli, citazioni, liste, link, evidenziazioni (`==testo==`) e note
- **Testo semplice (`.txt`)**
- **Stampa / Salva PDF** tramite foglio di stile `@media print` dedicato che rimuove l'interfaccia e ottimizza margini e impaginazione.

### Modalità demo e letture recenti
- **Articolo dimostrativo integrato** (`/api/demo`) per testare subito tipografia, editing ed esportazione anche offline.
- **Letture Recenti**: memorizza localmente (in `localStorage`) gli ultimi 3 articoli aperti per riaprirli rapidamente dalla schermata iniziale.

---

## Stack tecnologico

- **Backend**: Python 3.9+, [FastAPI](https://fastapi.tiangolo.com/), [Uvicorn](https://www.uvicorn.org/), [Pydantic](https://docs.pydantic.dev/)
- **Estrazione e parsing HTML**: [Trafilatura](https://trafilatura.readthedocs.io/), [readability-lxml](https://github.com/buriy/python-readability), [BeautifulSoup4](https://www.crummy.com/software/BeautifulSoup/), `lxml`, `lxml_html_clean`, `requests`
- **Frontend**: HTML5, CSS3 (CSS Custom Properties, layout responsive, `@media print`), Vanilla JavaScript, Google Fonts (con fallback di sistema)

---

## Struttura del progetto

```text
folio/
├── app.py                       # Server FastAPI ed endpoint API (/, /api/extract, /api/demo)
├── extractor.py                 # Motore di estrazione articoli multi-stadio e pulizia HTML
├── requirements.txt             # Dipendenze Python
├── Avvia_CustomReader.command   # Launcher rapido per macOS
└── static/
    ├── index.html               # Interfaccia web (home, lettore, sidebar tipografica, toolbar)
    ├── style.css                # Stili, temi colore e foglio di stampa @media print
    └── app.js                   # Logica frontend, localStorage, editing ed esportazione
```

---

## Requisiti

- **Python 3.9** o superiore
- **pip** (gestore pacchetti Python)
- Un browser web moderno

---

## Installazione e avvio

### 1. Clona il repository

```bash
git clone https://github.com/fabiomazzilli85/folio.git
cd folio
```

### 2. Crea e attiva un ambiente virtuale

**macOS / Linux:**
```bash
python3 -m venv venv
source venv/bin/activate
```

**Windows (PowerShell):**
```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
```

### 3. Installa le dipendenze

```bash
pip install -r requirements.txt
```

### 4. Avvia l'applicazione

```bash
python app.py
```

In alternativa, puoi avviare il server tramite `uvicorn`:

```bash
uvicorn app:app --host 127.0.0.1 --port 8000
```

Apri quindi il browser all'indirizzo:

```text
http://127.0.0.1:8000
```

#### Avvio rapido su macOS
Dopo aver creato l'ambiente virtuale nella cartella `venv/`, puoi avviare l'app e aprire automaticamente il browser facendo doppio clic su `Avvia_CustomReader.command`. Se necessario, rendi eseguibile lo script con:

```bash
chmod +x Avvia_CustomReader.command
```

---

## API disponibili

Il server locale espone le seguenti rotte (con documentazione interattiva Swagger disponibile su `http://127.0.0.1:8000/docs`):

| Metodo | Endpoint | Descrizione |
| :--- | :--- | :--- |
| `GET` | `/` | Serve l'interfaccia web principale (`static/index.html`). |
| `POST` | `/api/extract` | Estrae e pulisce l'articolo dall'URL fornito nel body JSON (`{"url": "https://..."}`). |
| `GET` | `/api/demo` | Restituisce un articolo dimostrativo pronto all'uso anche senza connessione internet. |

### Esempio di richiesta `POST /api/extract`

```bash
curl -X POST http://127.0.0.1:8000/api/extract \
  -H "Content-Type: application/json" \
  -d '{"url": "https://it.wikipedia.org/wiki/Tipografia"}'
```

---

## Privacy e limitazioni note

- **Esecuzione locale**: l'applicazione gira esclusivamente in locale (`127.0.0.1:8000`) senza database esterni né telemetria. Preferenze tipografiche e cronologia degli ultimi 3 articoli risiedono solo nel `localStorage` del browser.
- **Paywall e sistemi anti-bot**: pagine protette da login obbligatorio, paywall rigidi o protezioni anti-bot avanzate (come Cloudflare o CAPTCHA) possono bloccare il recupero automatico e restituire un avviso esplicito nell'interfaccia.
- **Google Fonts**: i font tipografici (`Merriweather`, `Inter`, `Lora`, `JetBrains Mono`) vengono caricati da Google Fonts con fallback completi ai caratteri di sistema in caso di utilizzo offline.

---

## Licenza

Scegli e aggiungi una licenza al repository (ad esempio **MIT**) creando un file `LICENSE` nella root del progetto.
