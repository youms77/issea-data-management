"""
ISSEA Data Management — FastAPI backend.

Run:
    uvicorn backend.main:app --reload --port 8000
"""

from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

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


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "issea-data-api", "version": "0.3.0"}


app.include_router(data_router)
app.include_router(univariate_router)
app.include_router(bivariate_router)
app.include_router(multivariate_router)
app.include_router(modeling_router)
app.include_router(ai_router)