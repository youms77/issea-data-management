"""
ISSEA Data Management — FastAPI backend.

Run:
    uvicorn backend.main:app --reload --port 8000
"""

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv
from starlette.types import ASGIApp, Receive, Scope, Send

from backend.i18n import lang_set
from backend.rate_limit import quota_snapshot
from backend.routes.data_processing import router as data_router
from backend.routes.univariate import router as univariate_router
from backend.routes.bivariate import router as bivariate_router
from backend.routes.multivariate import router as multivariate_router
from backend.routes.modeling import router as modeling_router
from backend.routes.ai import router as ai_router

# Charge le fichier .env situé À CÔTÉ de ce fichier (backend/.env), quel que
# soit le dossier depuis lequel uvicorn est lancé. Sans le chemin explicite,
# load_dotenv() chercherait .env dans le dossier courant (souvent la racine du
# projet) et ne le trouverait pas.
load_dotenv(Path(__file__).resolve().parent / ".env")

app = FastAPI(
    title="ISSEA Data Management API",
    version="0.3.0",
    description="Backend statistique de la plateforme ISSEA.",
)

# NB: when the frontend is served through the Vite proxy (see vite.config.js),
# requests are same-origin and CORS becomes irrelevant. We keep this list as a
# safety net for direct access (e.g. `npm run preview` without the proxy).
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
        "http://localhost:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class LanguageMiddleware:
    """Pose la langue de la requête dans la ContextVar de backend.i18n.

    Volontairement un middleware ASGI PUR (classe __call__), pas le décorateur
    `@app.middleware("http")` : celui-ci s'appuie sur Starlette BaseHTTPMiddleware,
    qui exécute l'app interne dans une Task anyio séparée — la ContextVar posée
    avant `call_next()` ne traverse alors PAS jusqu'au handler de route (constaté
    en vérifiant par de vrais appels API : Accept-Language était bien reçu mais
    `tr()` retombait toujours sur le français). Un middleware ASGI pur s'exécute
    dans la même tâche que le reste de la requête, donc la ContextVar propage
    correctement — y compris jusque dans le threadpool des handlers synchrones
    (`run_in_threadpool` copie le contexte courant).
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http":
            headers = dict(scope.get("headers") or [])
            accept_language = headers.get(b"accept-language")
            lang_set(accept_language.decode("latin-1") if accept_language else None)
        await self.app(scope, receive, send)


app.add_middleware(LanguageMiddleware)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "issea-data-api",
        "version": "0.3.0",
        "frontend_bundled": _DIST.is_dir(),
        "ai_quota": quota_snapshot(),
    }


app.include_router(data_router)
app.include_router(univariate_router)
app.include_router(bivariate_router)
app.include_router(multivariate_router)
app.include_router(modeling_router)
app.include_router(ai_router)


# ==================================================================
# Frontend compilé, servi par ce même processus
#
# En conteneur, `npm run build` dépose le frontend dans dist/ à la racine du
# projet et ce backend le sert : une seule origine, donc pas de CORS, pas de
# second serveur à faire tourner, et une seule URL à communiquer.
#
# En développement, dist/ n'existe pas : Vite sert le frontend sur 5173 et
# relaie /api vers ce backend (voir vite.config.js). Tout ce bloc est alors
# simplement sauté, et rien ne change pour le confort local.
# ==================================================================

_DIST = Path(__file__).resolve().parent.parent / "dist"

if _DIST.is_dir():
    _ASSETS = _DIST / "assets"
    if _ASSETS.is_dir():
        # Montage dédié : les fichiers d'assets portent une empreinte dans leur
        # nom, StaticFiles leur pose les bons en-têtes de cache.
        app.mount("/assets", StaticFiles(directory=_ASSETS), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_frontend(full_path: str):
        """Sert un fichier réel de dist/, sinon index.html.

        Le repli sur index.html est ce qui fait marcher le routage côté
        client : le frontend utilise BrowserRouter, donc /univariate est une
        vraie URL que le navigateur demande au serveur au premier chargement
        et après un rafraîchissement. Sans ce repli, ces URL renverraient 404.
        """
        # Une route /api/* non reconnue doit rester une 404 d'API, pas la page
        # d'accueil : sinon une faute de frappe dans un appel fetch renverrait
        # du HTML et le message d'erreur côté client deviendrait illisible.
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")

        if full_path:
            candidate = (_DIST / full_path).resolve()
            # is_relative_to ferme la traversée de répertoire : un chemin
            # bricolé du genre ../../backend/.env ne sort pas de dist/.
            if candidate.is_file() and candidate.is_relative_to(_DIST):
                return FileResponse(candidate)

        return FileResponse(_DIST / "index.html")
