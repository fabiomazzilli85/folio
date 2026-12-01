/**
 * CustomReader — Logica Frontend (Vanilla JS)
 * Gestisce estrazione URL, controlli di leggibilità con persistenza localStorage,
 * modalità modifica diretta (contenteditable) ed esportazione (.md, .txt, appunti, PDF).
 */

(() => {
    const STORAGE_KEY = "customreader_preferences_v1";

    const FONT_MAP = {
        "serif-classic": "'Merriweather', Georgia, 'Times New Roman', serif",
        "sans-modern": "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        "serif-editorial": "Charter, 'Bitstream Charter', 'Lora', 'Sitka Text', Cambria, serif",
        "monospace": "'JetBrains Mono', 'Fira Code', 'SFMono-Regular', Consolas, monospace",
    };

    const THEME_PRESET_COLORS = {
        light: { bg: "#ffffff", text: "#1e293b" },
        sepia: { bg: "#f4ecd8", text: "#3c2f25" },
        dark: { bg: "#181a1f", text: "#e2e8f0" },
        contrast: { bg: "#000000", text: "#ffffff" },
    };

    const DEFAULT_PREFS = {
        fontFamily: "serif-classic",
        fontSize: 19,
        lineHeight: 1.7,
        colWidth: 68,
        textAlign: "left",
        theme: "light",
        useCustomColors: false,
        customBg: "#ffffff",
        customText: "#1e293b",
    };

    let currentPrefs = { ...DEFAULT_PREFS };
    let currentArticle = null;
    let isEditing = false;

    // Riferimenti DOM
    const dom = {
        body: document.body,
        root: document.documentElement,
        brandReset: document.getElementById("brandReset"),
        extractForm: document.getElementById("extractForm"),
        urlInput: document.getElementById("urlInput"),
        clearUrlBtn: document.getElementById("clearUrlBtn"),
        extractBtn: document.getElementById("extractBtn"),
        extractSpinner: document.getElementById("extractSpinner"),

        toggleEditBtn: document.getElementById("toggleEditBtn"),
        editBtnText: document.getElementById("editBtnText"),
        editToolbar: document.getElementById("editToolbar"),
        highlightBtn: document.getElementById("highlightBtn"),
        addNoteBtn: document.getElementById("addNoteBtn"),
        deleteBlockBtn: document.getElementById("deleteBlockBtn"),
        finishEditBtn: document.getElementById("finishEditBtn"),

        exportMenuBtn: document.getElementById("exportMenuBtn"),
        exportMenu: document.getElementById("exportMenu"),
        copyTextBtn: document.getElementById("copyTextBtn"),
        downloadMdBtn: document.getElementById("downloadMdBtn"),
        downloadTxtBtn: document.getElementById("downloadTxtBtn"),
        printPdfBtn: document.getElementById("printPdfBtn"),

        toggleSidebarBtn: document.getElementById("toggleSidebarBtn"),
        readabilitySidebar: document.getElementById("readabilitySidebar"),
        closeSidebarBtn: document.getElementById("closeSidebarBtn"),

        fontFamilyGroup: document.getElementById("fontFamilyGroup"),
        fontSizeSlider: document.getElementById("fontSizeSlider"),
        fontSizeValue: document.getElementById("fontSizeValue"),
        lineHeightSlider: document.getElementById("lineHeightSlider"),
        lineHeightValue: document.getElementById("lineHeightValue"),
        colWidthSlider: document.getElementById("colWidthSlider"),
        colWidthValue: document.getElementById("colWidthValue"),
        textAlignGroup: document.getElementById("textAlignGroup"),
        themeGroup: document.getElementById("themeGroup"),
        customBgColor: document.getElementById("customBgColor"),
        customBgHex: document.getElementById("customBgHex"),
        customTextColor: document.getElementById("customTextColor"),
        customTextHex: document.getElementById("customTextHex"),
        customColorBadge: document.getElementById("customColorBadge"),
        resetPrefsBtn: document.getElementById("resetPrefsBtn"),

        errorAlert: document.getElementById("errorAlert"),
        errorTitle: document.getElementById("errorTitle"),
        errorMessage: document.getElementById("errorMessage"),
        errorMeta: document.getElementById("errorMeta"),
        closeErrorBtn: document.getElementById("closeErrorBtn"),

        loadingState: document.getElementById("loadingState"),
        emptyState: document.getElementById("emptyState"),
        loadDemoBtn: document.getElementById("loadDemoBtn"),
        heroUrlInput: document.getElementById("heroUrlInput"),
        heroExtractBtn: document.getElementById("heroExtractBtn"),
        pasteClipboardBtn: document.getElementById("pasteClipboardBtn"),
        heroOpenSidebarBtn: document.getElementById("heroOpenSidebarBtn"),
        recentArticlesSection: document.getElementById("recentArticlesSection"),
        recentArticlesGrid: document.getElementById("recentArticlesGrid"),
        clearHistoryBtn: document.getElementById("clearHistoryBtn"),

        articleView: document.getElementById("articleView"),
        articleSitename: document.getElementById("articleSitename"),
        articleReadingTime: document.getElementById("articleReadingTime"),
        articleExtractorBadge: document.getElementById("articleExtractorBadge"),
        articleTitle: document.getElementById("articleTitle"),
        articleAuthor: document.getElementById("articleAuthor"),
        authorDateSep: document.getElementById("authorDateSep"),
        articleDate: document.getElementById("articleDate"),
        articleOriginalUrl: document.getElementById("articleOriginalUrl"),
        articleCoverFigure: document.getElementById("articleCoverFigure"),
        articleCoverImg: document.getElementById("articleCoverImg"),
        articleContent: document.getElementById("articleContent"),

        toast: document.getElementById("toast"),
    };

    let toastTimer = null;

    function showToast(message) {
        if (toastTimer) clearTimeout(toastTimer);
        dom.toast.textContent = message;
        dom.toast.classList.remove("hidden");
        toastTimer = setTimeout(() => {
            dom.toast.classList.add("hidden");
        }, 2800);
    }

    // =========================================================================
    // 1. GESTIONE PREFERENZE & LOCALSTORAGE
    // =========================================================================
    function loadPreferences() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                currentPrefs = { ...DEFAULT_PREFS, ...parsed };
            }
        } catch (err) {
            console.warn("Impossibile leggere localStorage:", err);
        }
        applyPreferencesToUI();
    }

    function savePreferences() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(currentPrefs));
        } catch (err) {
            console.warn("Impossibile salvare in localStorage:", err);
        }
    }

    function applyPreferencesToUI() {
        const fontStack = FONT_MAP[currentPrefs.fontFamily] || FONT_MAP["serif-classic"];
        dom.root.style.setProperty("--reader-font-family", fontStack);
        dom.root.style.setProperty("--reader-font-size", `${currentPrefs.fontSize}px`);
        dom.root.style.setProperty("--reader-line-height", currentPrefs.lineHeight);
        dom.root.style.setProperty("--reader-col-width", `${currentPrefs.colWidth}ch`);
        dom.root.style.setProperty("--reader-text-align", currentPrefs.textAlign);

        // Aggiorna controlli UI
        dom.fontSizeSlider.value = currentPrefs.fontSize;
        dom.fontSizeValue.textContent = `${currentPrefs.fontSize}px`;

        dom.lineHeightSlider.value = currentPrefs.lineHeight;
        dom.lineHeightValue.textContent = Number(currentPrefs.lineHeight).toFixed(2).replace(/\.00$/, ".0");

        dom.colWidthSlider.value = currentPrefs.colWidth;
        dom.colWidthValue.textContent = `${currentPrefs.colWidth}ch`;

        // Font cards
        dom.fontFamilyGroup.querySelectorAll(".font-card").forEach((btn) => {
            btn.classList.toggle("active", btn.dataset.font === currentPrefs.fontFamily);
        });

        // Allineamento
        dom.textAlignGroup.querySelectorAll(".segment-btn").forEach((btn) => {
            btn.classList.toggle("active", btn.dataset.align === currentPrefs.textAlign);
        });

        // Tema & Colori personalizzati
        dom.body.setAttribute("data-theme", currentPrefs.theme);
        dom.themeGroup.querySelectorAll(".theme-chip").forEach((btn) => {
            btn.classList.toggle("active", !currentPrefs.useCustomColors && btn.dataset.theme === currentPrefs.theme);
        });

        if (currentPrefs.useCustomColors) {
            dom.body.style.backgroundColor = currentPrefs.customBg;
            dom.body.style.color = currentPrefs.customText;
            dom.articleTitle.style.color = currentPrefs.customText;
            dom.customColorBadge.classList.remove("hidden");
        } else {
            dom.body.style.backgroundColor = "";
            dom.body.style.color = "";
            dom.articleTitle.style.color = "";
            dom.customColorBadge.classList.add("hidden");
            const preset = THEME_PRESET_COLORS[currentPrefs.theme] || THEME_PRESET_COLORS.light;
            currentPrefs.customBg = preset.bg;
            currentPrefs.customText = preset.text;
        }

        dom.customBgColor.value = currentPrefs.customBg;
        dom.customBgHex.textContent = currentPrefs.customBg;
        dom.customTextColor.value = currentPrefs.customText;
        dom.customTextHex.textContent = currentPrefs.customText;
    }

    // =========================================================================
    // 2. ESTRAZIONE CONTENUTI & GESTIONE ERRORI
    // =========================================================================
    function hideError() {
        dom.errorAlert.classList.add("hidden");
    }

    function showError(message, errorType = "", statusCode = "") {
        const titles = {
            FORBIDDEN_403: "Accesso bloccato dal sito web (Errore 403)",
            PAYWALL_AUTH: "Contenuto protetto da Paywall o Login",
            PAYWALL_OR_EMPTY: "Contenuto non accessibile o Paywall rilevato",
            NOT_FOUND_404: "Articolo non trovato (Errore 404)",
            TIMEOUT: "Tempo di attesa scaduto (Timeout)",
            UNREACHABLE: "Sito web non raggiungibile",
            INVALID_URL: "Indirizzo URL non valido",
        };
        dom.errorTitle.textContent = titles[errorType] || "Impossibile estrarre l'articolo";
        dom.errorMessage.textContent = message;
        dom.errorMeta.textContent = statusCode ? `Codice stato: ${statusCode} (${errorType})` : "";
        dom.errorAlert.classList.remove("hidden");
    }

    function setLoading(loading) {
        dom.extractBtn.disabled = loading;
        dom.urlInput.disabled = loading;
        if (dom.heroExtractBtn) dom.heroExtractBtn.disabled = loading;
        if (dom.heroUrlInput) dom.heroUrlInput.disabled = loading;
        dom.extractSpinner.classList.toggle("hidden", !loading);
        dom.loadingState.classList.toggle("hidden", !loading);
        if (loading) {
            hideError();
            dom.emptyState.classList.add("hidden");
            dom.articleView.classList.add("hidden");
        }
    }

    // Gestione Cronologia Letture Recenti nella Schermata Iniziale
    const RECENT_STORAGE_KEY = "customreader_recent_v1";

    function loadRecentArticles() {
        try {
            const raw = localStorage.getItem(RECENT_STORAGE_KEY);
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    }

    function saveToRecentArticles(article) {
        if (!article || !article.title) return;
        try {
            const list = loadRecentArticles().filter((item) => item.url !== article.url);
            list.unshift({
                url: article.url,
                title: article.title,
                sitename: article.sitename || "Web",
                reading_time_min: article.reading_time_min || 1,
                word_count: article.word_count || 0,
                author: article.author || "",
                date: article.date || "",
                image: article.image || "",
                extractor: article.extractor || "trafilatura",
                content_html: article.content_html || "",
            });
            localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(list.slice(0, 3)));
            renderRecentArticles();
        } catch (err) {
            console.warn("Impossibile salvare cronologia recente:", err);
        }
    }

    function renderRecentArticles() {
        if (!dom.recentArticlesSection || !dom.recentArticlesGrid) return;
        const list = loadRecentArticles();
        if (!list.length) {
            dom.recentArticlesSection.classList.add("hidden");
            dom.recentArticlesGrid.innerHTML = "";
            return;
        }
        dom.recentArticlesSection.classList.remove("hidden");
        dom.recentArticlesGrid.innerHTML = "";
        list.forEach((item) => {
            const card = document.createElement("button");
            card.type = "button";
            card.className = "recent-card";
            card.innerHTML = `
                <div class="recent-card-meta">
                    <span>${item.sitename || "Articolo"}</span>
                    <span class="recent-card-time">${item.reading_time_min || 1} min &bull; ${item.word_count || 0} par.</span>
                </div>
                <h3 class="recent-card-title"></h3>
            `;
            card.querySelector(".recent-card-title").textContent = item.title;
            card.addEventListener("click", () => {
                dom.urlInput.value = item.url || "";
                if (dom.heroUrlInput) dom.heroUrlInput.value = item.url || "";
                dom.clearUrlBtn.classList.toggle("hidden", !item.url);
                renderArticle(item);
                showToast("Articolo riaperto dalla cronologia");
            });
            dom.recentArticlesGrid.appendChild(card);
        });
    }

    function renderArticle(article) {
        currentArticle = article;
        if (isEditing) toggleEditMode(false);
        saveToRecentArticles(article);

        dom.articleSitename.textContent = article.sitename || "Web";
        dom.articleReadingTime.textContent = `${article.reading_time_min || 1} min di lettura (${article.word_count || 0} parole)`;
        dom.articleExtractorBadge.textContent = `Estrattore: ${article.extractor || "trafilatura"}`;
        dom.articleTitle.textContent = article.title || "Articolo senza titolo";

        const hasAuthor = Boolean(article.author);
        const hasDate = Boolean(article.date);
        dom.articleAuthor.textContent = hasAuthor ? article.author : "Autore non specificato";
        dom.articleDate.textContent = hasDate ? article.date : "";
        dom.authorDateSep.classList.toggle("hidden", !hasDate);

        dom.articleOriginalUrl.href = article.url || "#";

        if (article.image) {
            dom.articleCoverImg.src = article.image;
            dom.articleCoverFigure.classList.remove("hidden");
            dom.articleCoverImg.onerror = () => {
                dom.articleCoverFigure.classList.add("hidden");
            };
        } else {
            dom.articleCoverFigure.classList.add("hidden");
            dom.articleCoverImg.src = "";
        }

        dom.articleContent.innerHTML = article.content_html || "";

        dom.emptyState.classList.add("hidden");
        dom.articleView.classList.remove("hidden");
        dom.toggleEditBtn.disabled = false;
        dom.exportMenuBtn.disabled = false;

        if (article.warning) {
            showError(article.warning, "AVVISO_CONTENUTO_PARZIALE", 206);
        }

        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    async function handleExtract(url) {
        setLoading(true);
        try {
            const response = await fetch("/api/extract", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ url }),
            });
            const data = await response.json();

            if (!response.ok || !data.ok) {
                showError(
                    data.error || "Si è verificato un errore durante l'estrazione dell'articolo.",
                    data.error_type || "ERROR",
                    data.status_code || response.status
                );
                if (!currentArticle) {
                    dom.emptyState.classList.remove("hidden");
                } else {
                    dom.articleView.classList.remove("hidden");
                }
                return;
            }

            renderArticle(data.article);
            showToast("Articolo estratto con successo");
        } catch (err) {
            showError(
                "Errore di comunicazione con il server locale CustomReader. Verifica che il backend sia attivo.",
                "NETWORK_ERROR",
                500
            );
            if (!currentArticle) dom.emptyState.classList.remove("hidden");
        } finally {
            setLoading(false);
        }
    }

    async function handleLoadDemo() {
        setLoading(true);
        try {
            const response = await fetch("/api/demo");
            const data = await response.json();
            if (data.ok && data.article) {
                dom.urlInput.value = data.article.url;
                dom.clearUrlBtn.classList.remove("hidden");
                renderArticle(data.article);
                showToast("Articolo dimostrativo caricato");
            }
        } catch (err) {
            showError("Impossibile caricare l'articolo dimostrativo.", "DEMO_ERROR", 500);
        } finally {
            setLoading(false);
        }
    }

    // =========================================================================
    // 3. MODALITÀ MODIFICA DIRETTA (CONTENTEDITABLE)
    // =========================================================================
    function toggleEditMode(forceState) {
        isEditing = typeof forceState === "boolean" ? forceState : !isEditing;

        dom.articleContent.setAttribute("contenteditable", isEditing ? "true" : "false");
        dom.articleTitle.setAttribute("contenteditable", isEditing ? "true" : "false");
        dom.articleContent.setAttribute("spellcheck", isEditing ? "true" : "false");

        dom.toggleEditBtn.classList.toggle("active-edit", isEditing);
        dom.editBtnText.textContent = isEditing ? "Modifica Attiva" : "Modifica";
        dom.editToolbar.classList.toggle("hidden", !isEditing);

        if (isEditing) {
            dom.articleContent.focus();
            showToast("Modalità modifica attivata: clicca sul testo per modificarlo");
        } else {
            updateWordCountAfterEdit();
            showToast("Modifiche applicate all'articolo");
        }
    }

    function updateWordCountAfterEdit() {
        if (!currentArticle) return;
        const text = dom.articleContent.innerText || "";
        const words = text.trim().split(/\s+/).filter(Boolean).length;
        const mins = Math.max(1, Math.round(words / 220));
        currentArticle.word_count = words;
        currentArticle.reading_time_min = mins;
        currentArticle.title = dom.articleTitle.innerText.trim() || currentArticle.title;
        dom.articleReadingTime.textContent = `${mins} min di lettura (${words} parole)`;
    }

    function highlightSelection() {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
            showToast("Seleziona prima una porzione di testo nell'articolo per evidenziarla");
            return;
        }
        const range = sel.getRangeAt(0);
        if (!dom.articleContent.contains(range.commonAncestorContainer)) {
            showToast("Seleziona del testo all'interno del corpo dell'articolo");
            return;
        }

        const parentMark = range.commonAncestorContainer.parentElement?.closest("mark");
        if (parentMark) {
            // Rimuovi evidenziazione esistente
            const textNode = document.createTextNode(parentMark.textContent);
            parentMark.replaceWith(textNode);
            return;
        }

        const mark = document.createElement("mark");
        mark.className = "reader-highlight";
        try {
            range.surroundContents(mark);
            sel.removeAllRanges();
        } catch {
            // Se la selezione attraversa più nodi HTML, usa un DocumentFragment
            const fragment = range.extractContents();
            mark.appendChild(fragment);
            range.insertNode(mark);
            sel.removeAllRanges();
        }
    }

    function insertNoteBlock() {
        const note = document.createElement("div");
        note.className = "reader-note";
        note.innerHTML = "<strong>Nota personale:</strong> Scrivi qui il tuo appunto...";

        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && dom.articleContent.contains(sel.anchorNode)) {
            let block = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
            while (block && block.parentElement !== dom.articleContent && block !== dom.articleContent) {
                block = block.parentElement;
            }
            if (block && block !== dom.articleContent) {
                block.after(note);
                return;
            }
        }
        dom.articleContent.prepend(note);
    }

    function deleteCurrentBlock() {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0 || !dom.articleContent.contains(sel.anchorNode)) {
            showToast("Posiziona il cursore nel paragrafo che desideri eliminare");
            return;
        }
        let block = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
        while (block && block.parentElement !== dom.articleContent && block !== dom.articleContent) {
            block = block.parentElement;
        }
        if (block && block !== dom.articleContent) {
            block.remove();
            showToast("Paragrafo rimosso");
        }
    }

    // =========================================================================
    // 4. ESPORTAZIONE (TESTO PULITO, MARKDOWN .MD, .TXT, STAMPA PDF)
    // =========================================================================
    function getSanitizedFilename(ext) {
        const rawTitle = (dom.articleTitle.innerText || "articolo-customreader").trim().toLowerCase();
        const slug = rawTitle
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 60) || "articolo";
        return `${slug}.${ext}`;
    }

    function htmlNodeToMarkdown(node) {
        if (node.nodeType === Node.TEXT_NODE) {
            return node.textContent.replace(/\s+/g, " ");
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return "";

        const tag = node.tagName.toLowerCase();
        const childrenMd = Array.from(node.childNodes).map(htmlNodeToMarkdown).join("");

        switch (tag) {
            case "h1":
                return `\n# ${childrenMd.trim()}\n\n`;
            case "h2":
                return `\n## ${childrenMd.trim()}\n\n`;
            case "h3":
            case "h4":
                return `\n### ${childrenMd.trim()}\n\n`;
            case "p":
                return `${childrenMd.trim()}\n\n`;
            case "strong":
            case "b":
                return `**${childrenMd.trim()}**`;
            case "em":
            case "i":
                return `*${childrenMd.trim()}*`;
            case "u":
                return `<u>${childrenMd.trim()}</u>`;
            case "mark":
                return `==${childrenMd.trim()}==`;
            case "code":
                return `\`${childrenMd.trim()}\``;
            case "blockquote":
                return (
                    "\n" +
                    childrenMd
                        .trim()
                        .split("\n")
                        .map((line) => `> ${line}`)
                        .join("\n") +
                    "\n\n"
                );
            case "ul": {
                const items = Array.from(node.children)
                    .filter((el) => el.tagName.toLowerCase() === "li")
                    .map((li) => `- ${htmlNodeToMarkdown(li).trim()}`)
                    .join("\n");
                return `\n${items}\n\n`;
            }
            case "ol": {
                const items = Array.from(node.children)
                    .filter((el) => el.tagName.toLowerCase() === "li")
                    .map((li, idx) => `${idx + 1}. ${htmlNodeToMarkdown(li).trim()}`)
                    .join("\n");
                return `\n${items}\n\n`;
            }
            case "li":
                return childrenMd.trim();
            case "a": {
                const href = node.getAttribute("href") || "";
                return href ? `[${childrenMd.trim()}](${href})` : childrenMd;
            }
            case "img": {
                const src = node.getAttribute("src") || "";
                const alt = node.getAttribute("alt") || "Immagine";
                return src ? `\n![${alt}](${src})\n\n` : "";
            }
            case "br":
                return "\n";
            case "div":
                if (node.classList.contains("reader-note")) {
                    return `\n> **Nota:** ${childrenMd.trim()}\n\n`;
                }
                return `${childrenMd.trim()}\n\n`;
            default:
                return childrenMd;
        }
    }

    function buildMarkdownDocument() {
        const title = dom.articleTitle.innerText.trim();
        const author = dom.articleAuthor.innerText.trim();
        const date = dom.articleDate.innerText.trim();
        const source = currentArticle?.url || "";

        let header = `# ${title}\n\n`;
        const metaLines = [];
        if (author) metaLines.push(`- **Autore:** ${author}`);
        if (date) metaLines.push(`- **Data:** ${date}`);
        if (source) metaLines.push(`- **Fonte:** ${source}`);
        if (metaLines.length > 0) {
            header += metaLines.join("\n") + "\n\n---\n\n";
        }

        const bodyMd = Array.from(dom.articleContent.childNodes)
            .map(htmlNodeToMarkdown)
            .join("")
            .replace(/\n{3,}/g, "\n\n")
            .trim();

        return `${header}${bodyMd}\n`;
    }

    function buildPlainTextDocument() {
        const title = dom.articleTitle.innerText.trim();
        const author = dom.articleAuthor.innerText.trim();
        const date = dom.articleDate.innerText.trim();
        const source = currentArticle?.url || "";

        let header = `${title.toUpperCase()}\n${"=".repeat(Math.min(title.length, 70))}\n`;
        if (author) header += `Autore: ${author}\n`;
        if (date) header += `Data: ${date}\n`;
        if (source) header += `Fonte: ${source}\n`;
        header += `\n----------------------------------------\n\n`;

        const bodyText = dom.articleContent.innerText.replace(/\n{3,}/g, "\n\n").trim();
        return `${header}${bodyText}\n`;
    }

    function triggerDownload(content, filename, mimeType) {
        const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    // =========================================================================
    // 5. EVENT LISTENERS
    // =========================================================================
    function bindEvents() {
        // Invio Form Estrazione
        dom.extractForm.addEventListener("submit", (e) => {
            e.preventDefault();
            const url = dom.urlInput.value.trim();
            if (url) handleExtract(url);
        });

        dom.urlInput.addEventListener("input", () => {
            dom.clearUrlBtn.classList.toggle("hidden", !dom.urlInput.value);
            if (dom.heroUrlInput) dom.heroUrlInput.value = dom.urlInput.value;
        });

        dom.clearUrlBtn.addEventListener("click", () => {
            dom.urlInput.value = "";
            if (dom.heroUrlInput) dom.heroUrlInput.value = "";
            dom.clearUrlBtn.classList.add("hidden");
            dom.urlInput.focus();
        });

        // Barra Comando nella Schermata Iniziale (Hero)
        if (dom.heroUrlInput) {
            dom.heroUrlInput.addEventListener("input", () => {
                dom.urlInput.value = dom.heroUrlInput.value;
                dom.clearUrlBtn.classList.toggle("hidden", !dom.heroUrlInput.value);
            });
            dom.heroUrlInput.addEventListener("keydown", (e) => {
                if (e.key === "Enter") {
                    e.preventDefault();
                    const url = dom.heroUrlInput.value.trim();
                    if (url) handleExtract(url);
                }
            });
        }

        if (dom.heroExtractBtn) {
            dom.heroExtractBtn.addEventListener("click", () => {
                const url = (dom.heroUrlInput?.value || dom.urlInput.value).trim();
                if (!url) {
                    dom.heroUrlInput?.focus();
                    showToast("Incolla prima l'URL di un articolo da estrarre");
                    return;
                }
                dom.urlInput.value = url;
                dom.clearUrlBtn.classList.remove("hidden");
                handleExtract(url);
            });
        }

        if (dom.pasteClipboardBtn) {
            dom.pasteClipboardBtn.addEventListener("click", async () => {
                try {
                    const clipText = (await navigator.clipboard.readText()).trim();
                    if (!clipText) {
                        showToast("Gli appunti sono vuoti");
                        return;
                    }
                    dom.urlInput.value = clipText;
                    if (dom.heroUrlInput) dom.heroUrlInput.value = clipText;
                    dom.clearUrlBtn.classList.remove("hidden");
                    showToast("URL incollato dagli appunti");
                    dom.heroUrlInput?.focus();
                } catch {
                    dom.heroUrlInput?.focus();
                    showToast("Usa Cmd+V / Ctrl+V per incollare l'URL nel campo");
                }
            });
        }

        if (dom.heroOpenSidebarBtn) {
            dom.heroOpenSidebarBtn.addEventListener("click", () => {
                dom.readabilitySidebar.classList.add("open");
                dom.toggleSidebarBtn.setAttribute("aria-expanded", "true");
            });
        }

        if (dom.clearHistoryBtn) {
            dom.clearHistoryBtn.addEventListener("click", () => {
                localStorage.removeItem(RECENT_STORAGE_KEY);
                renderRecentArticles();
                showToast("Cronologia letture recenti cancellata");
            });
        }

        // Reset schermata iniziale cliccando sul logo
        dom.brandReset.addEventListener("click", () => {
            if (isEditing) toggleEditMode(false);
            hideError();
            dom.articleView.classList.add("hidden");
            dom.emptyState.classList.remove("hidden");
        });

        // Demo e URL di esempio
        dom.loadDemoBtn.addEventListener("click", handleLoadDemo);
        document.querySelectorAll(".sample-url-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                const sampleUrl = btn.dataset.url;
                dom.urlInput.value = sampleUrl;
                if (dom.heroUrlInput) dom.heroUrlInput.value = sampleUrl;
                dom.clearUrlBtn.classList.remove("hidden");
                handleExtract(sampleUrl);
            });
        });

        dom.closeErrorBtn.addEventListener("click", hideError);

        // Sidebar Controlli Leggibilità
        dom.toggleSidebarBtn.addEventListener("click", () => {
            const isOpen = dom.readabilitySidebar.classList.toggle("open");
            dom.toggleSidebarBtn.setAttribute("aria-expanded", String(isOpen));
        });

        dom.closeSidebarBtn.addEventListener("click", () => {
            dom.readabilitySidebar.classList.remove("open");
            dom.toggleSidebarBtn.setAttribute("aria-expanded", "false");
        });

        //Controlli Tipografici
        dom.fontFamilyGroup.addEventListener("click", (e) => {
            const card = e.target.closest(".font-card");
            if (!card) return;
            currentPrefs.fontFamily = card.dataset.font;
            applyPreferencesToUI();
            savePreferences();
        });

        dom.fontSizeSlider.addEventListener("input", (e) => {
            currentPrefs.fontSize = Number(e.target.value);
            applyPreferencesToUI();
            savePreferences();
        });

        dom.lineHeightSlider.addEventListener("input", (e) => {
            currentPrefs.lineHeight = Number(e.target.value);
            applyPreferencesToUI();
            savePreferences();
        });

        dom.colWidthSlider.addEventListener("input", (e) => {
            currentPrefs.colWidth = Number(e.target.value);
            applyPreferencesToUI();
            savePreferences();
        });

        dom.textAlignGroup.addEventListener("click", (e) => {
            const btn = e.target.closest(".segment-btn");
            if (!btn) return;
            currentPrefs.textAlign = btn.dataset.align;
            applyPreferencesToUI();
            savePreferences();
        });

        dom.themeGroup.addEventListener("click", (e) => {
            const chip = e.target.closest(".theme-chip");
            if (!chip) return;
            currentPrefs.theme = chip.dataset.theme;
            currentPrefs.useCustomColors = false;
            applyPreferencesToUI();
            savePreferences();
        });

        dom.customBgColor.addEventListener("input", (e) => {
            currentPrefs.customBg = e.target.value;
            currentPrefs.useCustomColors = true;
            applyPreferencesToUI();
            savePreferences();
        });

        dom.customTextColor.addEventListener("input", (e) => {
            currentPrefs.customText = e.target.value;
            currentPrefs.useCustomColors = true;
            applyPreferencesToUI();
            savePreferences();
        });

        dom.resetPrefsBtn.addEventListener("click", () => {
            currentPrefs = { ...DEFAULT_PREFS };
            applyPreferencesToUI();
            savePreferences();
            showToast("Preferenze tipografiche ripristinate");
        });

        // Modifica Diretta
        dom.toggleEditBtn.addEventListener("click", () => toggleEditMode());
        dom.finishEditBtn.addEventListener("click", () => toggleEditMode(false));

        document.querySelectorAll(".tool-btn[data-cmd]").forEach((btn) => {
            btn.addEventListener("click", () => {
                document.execCommand(btn.dataset.cmd, false, null);
                dom.articleContent.focus();
            });
        });

        dom.highlightBtn.addEventListener("click", highlightSelection);
        dom.addNoteBtn.addEventListener("click", insertNoteBlock);
        dom.deleteBlockBtn.addEventListener("click", deleteCurrentBlock);

        // Menu Esportazione
        dom.exportMenuBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            dom.exportMenu.classList.toggle("hidden");
        });

        document.addEventListener("click", (e) => {
            if (!dom.exportMenu.contains(e.target) && e.target !== dom.exportMenuBtn) {
                dom.exportMenu.classList.add("hidden");
            }
        });

        dom.copyTextBtn.addEventListener("click", async () => {
            dom.exportMenu.classList.add("hidden");
            const txt = buildPlainTextDocument();
            try {
                await navigator.clipboard.writeText(txt);
                showToast("Testo pulito copiato negli appunti");
            } catch {
                showToast("Impossibile copiare automaticamente negli appunti");
            }
        });

        dom.downloadMdBtn.addEventListener("click", () => {
            dom.exportMenu.classList.add("hidden");
            const md = buildMarkdownDocument();
            triggerDownload(md, getSanitizedFilename("md"), "text/markdown");
            showToast("File Markdown (.md) scaricato");
        });

        dom.downloadTxtBtn.addEventListener("click", () => {
            dom.exportMenu.classList.add("hidden");
            const txt = buildPlainTextDocument();
            triggerDownload(txt, getSanitizedFilename("txt"), "text/plain");
            showToast("File di testo (.txt) scaricato");
        });

        dom.printPdfBtn.addEventListener("click", () => {
            dom.exportMenu.classList.add("hidden");
            if (isEditing) toggleEditMode(false);
            window.print();
        });
    }

    // Inizializzazione
    loadPreferences();
    renderRecentArticles();
    bindEvents();
})();
