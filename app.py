import os
import uvicorn
from fastapi import FastAPI
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from extractor import extract_article, ExtractionError

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(BASE_DIR, "static")

app = FastAPI(
    title="CustomReader",
    description="Lettore web locale ad alta personalizzazione con estrazione automatica ed editing diretto.",
    version="1.0.0",
)

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


class ExtractRequest(BaseModel):
    url: str


@app.get("/")
async def index():
    return FileResponse(os.path.join(STATIC_DIR, "index.html"))


@app.post("/api/extract")
async def api_extract(payload: ExtractRequest):
    try:
        result = extract_article(payload.url)
        return JSONResponse(status_code=200, content={"ok": True, "article": result})
    except ExtractionError as exc:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "ok": False,
                "error": exc.message,
                "error_type": exc.error_type,
                "status_code": exc.status_code,
            },
        )
    except Exception as exc:
        return JSONResponse(
            status_code=500,
            content={
                "ok": False,
                "error": f"Errore imprevisto durante l'elaborazione della pagina: {str(exc)}",
                "error_type": "INTERNAL_ERROR",
                "status_code": 500,
            },
        )


@app.get("/api/demo")
async def api_demo():
    """Fornisce un articolo dimostrativo pronto per testare tipografia, modifica ed esportazione anche offline."""
    demo_article = {
        "url": "https://customreader.local/esempio-tipografia-digitale",
        "title": "L'Arte della Tipografia Digitale e della Lettura Senza Distrazioni",
        "author": "Aldo Manuzio & Team CustomReader",
        "date": "2026-11-15",
        "image": "https://images.unsplash.com/photo-1457369804613-52c61a468e7d?auto=format&fit=crop&w=1200&q=80",
        "sitename": "customreader.local",
        "extractor": "demo-integrato",
        "word_count": 325,
        "reading_time_min": 2,
        "warning": None,
        "content_html": """
            <p>La lettura sul web moderno è spesso ostacolata da banner invasivi, pop-up, layout disordinati e scelte tipografiche che affaticano la vista. <strong>CustomReader</strong> nasce per restituire al lettore il pieno controllo sulla pagina, trasformando qualsiasi articolo online in uno spazio calmo, curato e su misura.</p>
            <h2>Perché la larghezza della riga e l'interlinea contano</h2>
            <p>Secondo i principi classici della tipografia, una riga di testo ottimale dovrebbe contenere tra i <strong>50 e i 75 caratteri</strong> (espressi in CSS tramite l'unità <code>ch</code>). Quando le righe sono troppo lunghe, l'occhio fatica a trovare l'inizio della riga successiva; quando sono troppo corte, il ritmo di lettura viene continuamente spezzato.</p>
            <blockquote>«La tipografia esiste per onorare il contenuto. È uno strumento al servizio del lettore, mai un ostacolo tra il pensiero dell'autore e la mente di chi legge.» — Robert Bringhurst</blockquote>
            <h3>Come personalizzare la tua esperienza in CustomReader</h3>
            <p>Usa il pannello laterale di <em>Controlli Leggibilità</em> per adattare ogni parametro alle tue preferenze visive:</p>
            <ul>
                <li><strong>Famiglia di Font:</strong> Scegli tra un Serif classico (Georgia/Merriweather), un Sans-serif nitido (Inter/System-UI), un Serif editoriale (Charter/Lora) o un Monospace tecnico.</li>
                <li><strong>Temi e Colori su misura:</strong> Passa istantaneamente tra Chiaro, Seppia, Scuro e Alto Contrasto, oppure seleziona manualmente i colori esatti di sfondo e testo.</li>
                <li><strong>Modifica Diretta:</strong> Attiva il pulsante <em>Modifica Testo</em> per correggere refusi, eliminare paragrafi superflui, aggiungere annotazioni personali o evidenziare i passaggi chiave.</li>
            </ul>
            <h2>Esporta e conserva le tue letture</h2>
            <p>Una volta perfezionato il testo, puoi copiarlo negli appunti, scaricarlo in formato <strong>Markdown (.md)</strong> o <strong>Testo semplice (.txt)</strong>, oppure stamparlo e salvarlo come <strong>PDF nitido</strong> grazie al foglio di stile dedicato alla stampa.</p>
        """,
    }
    return JSONResponse(status_code=200, content={"ok": True, "article": demo_article})


if __name__ == "__main__":
    uvicorn.run("app:app", host="127.0.0.1", port=8000, reload=False)
