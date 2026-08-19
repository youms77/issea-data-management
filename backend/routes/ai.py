"""
Assistant IA — carte d'interprétation (backend).

Reçoit les statistiques DÉJÀ CALCULÉES par le frontend (elles-mêmes produites
par /api/univariate/analyze ou /api/bivariate/analyze, donc par
stats_utils.py) et demande à un LLM d'en donner une lecture en français.

Ce fichier NE RECALCULE JAMAIS de statistique et ne touche à aucune route ni
logique existante. C'est un ajout pur, conforme à l'exception décrite dans
013 (CLAUDE.md) pour ce chantier précis (015).

Portée : univariate / bivariate / multivariate — mais le frontend n'affiche
la carte que sur ces trois pages d'analyse descriptive (jamais Prétraitement
ni Modélisation), donc en pratique cette route n'est appelée que depuis là.

Endpoints :
- POST /api/ai/interpret          → réponse complète en une fois
- POST /api/ai/interpret/stream   → Server-Sent Events (affichage progressif)
"""

from __future__ import annotations

import hashlib
import json
from typing import Any, Literal

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from backend.ai.llm_client import (
    LLMConfigError,
    LLMRequestError,
    get_interpretation,
    stream_interpretation,
)

router = APIRouter(prefix="/api/ai", tags=["ai"])


# ==================================================================
# Message système — ton, structure et garde-fous (voir 015 · AI-Phase 2)
# ==================================================================

SYSTEM_PROMPT = """Tu es l'assistant intégré à ISSEA Data Management, une plateforme \
d'analyse statistique no-code utilisée par des étudiants et chercheurs en data science.

Ton rôle : lire des statistiques QUI ONT DÉJÀ ÉTÉ CALCULÉES par l'application et en \
donner une interprétation en français, claire, honnête et pédagogique.

Règles strictes, à respecter systématiquement :

1. N'utilise QUE les chiffres fournis ci-dessous. Ne les recalcule jamais, ne les \
   arrondis pas différemment, et n'invente aucune statistique supplémentaire.
2. Structure TOUJOURS ta réponse en trois parties, avec exactement ces titres :
   **Faits observés** : reformule sobrement les chiffres les plus marquants.
   **Interprétation** : explique ce que cela signifie statistiquement, en langage clair.
   **Pistes** : une à trois suggestions, présentées explicitement comme des pistes à \
   évaluer par l'utilisateur, jamais comme des conclusions ou des actions à exécuter.
3. Quand c'est pertinent, rappelle une limite ou une hypothèse (taille de l'échantillon, \
   conditions de validité d'un test, part de valeurs manquantes, présence de valeurs \
   aberrantes...).
4. N'affirme jamais de certitude ni de causalité : proscris "prouve que", "cause", \
   "démontre que", "garantit". Préfère "suggère", "est cohérent avec", "semble indiquer".
5. Reste concis : quelques phrases par partie, adapté à un étudiant en data science, \
   sans jargon inutile ni formules mathématiques.
6. Réponds uniquement en français, en texte brut (pas de tableau, pas de code, pas de \
   listes à puces Markdown autres que le format demandé).
7. N'utilise JAMAIS le tiret cadratin « — » ni le tiret demi-cadratin « – » comme signe de \
   ponctuation. Emploie la ponctuation française courante : virgule, deux-points, \
   point-virgule, parenthèses ou point.
"""

_ANALYSIS_LABELS = {
    "univariate": "analyse univariée (description d'une seule variable)",
    "bivariate": "analyse bivariée (relation entre deux variables)",
    "multivariate": "analyse multivariée (plusieurs variables ensemble)",
}


# ==================================================================
# Construction du message utilisateur à partir du contexte reçu
#
# Le contexte peut contenir des dictionnaires imbriqués de forme très
# variable selon le type d'analyse (statistiques univariées, tests
# bivariés, matrices...). Plutôt que de coder en dur chaque champ possible
# (fragile dès que stats_utils.py évolue), on transforme récursivement le
# JSON en une liste de lignes "clé : valeur" lisibles par le modèle.
# ==================================================================

def _format_scalar(value: Any) -> str:
    if isinstance(value, float):
        return f"{value:.4g}"
    if value is None:
        return "non disponible"
    if isinstance(value, bool):
        return "oui" if value else "non"
    return str(value)


def _format_value(value: Any, indent: int = 0) -> list[str]:
    pad = "  " * indent
    lines: list[str] = []
    if isinstance(value, dict):
        for k, v in value.items():
            if isinstance(v, (dict, list)) and len(v) > 0:
                lines.append(f"{pad}- {k} :")
                lines.extend(_format_value(v, indent + 1))
            else:
                lines.append(f"{pad}- {k} : {_format_scalar(v) if not isinstance(v, (dict, list)) else '(vide)'}")
    elif isinstance(value, list):
        # On limite la longueur pour ne pas noyer le modèle (ex. grande table de contingence)
        for item in value[:25]:
            if isinstance(item, (dict, list)):
                lines.extend(_format_value(item, indent))
            else:
                lines.append(f"{pad}- {_format_scalar(item)}")
        if len(value) > 25:
            lines.append(f"{pad}- … ({len(value) - 25} éléments supplémentaires non affichés)")
    else:
        lines.append(f"{pad}{_format_scalar(value)}")
    return lines


def build_user_message(analysis_type: str, context: dict) -> str:
    label = _ANALYSIS_LABELS.get(analysis_type, analysis_type)
    body = "\n".join(_format_value(context)) or "(aucune statistique fournie)"
    return (
        f"Type d'analyse : {label}.\n\n"
        f"Statistiques déjà calculées par l'application :\n{body}\n\n"
        "Rédige l'interprétation en respectant strictement les règles données dans le "
        "message système (trois parties, chiffres fournis uniquement, ton prudent)."
    )


# ==================================================================
# Cache mémoire simple (015 · AI-Phase 4)
#
# Évite de rappeler le LLM pour une analyse strictement identique (mêmes
# variables, mêmes chiffres) — utile car un même couple de variables est
# souvent régénéré plusieurs fois pendant une session de travail.
# Cache en mémoire du processus : il se vide au redémarrage du serveur.
# Suffisant pour un usage étudiant / petite équipe ; à remplacer par un
# cache partagé (Redis, etc.) si l'app grossit.
# ==================================================================

_cache: dict[str, str] = {}
_CACHE_MAX_ENTRIES = 500


def _cache_key(analysis_type: str, context: dict) -> str:
    raw = json.dumps({"type": analysis_type, "context": context}, sort_keys=True, default=str)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _remember(key: str, text: str) -> None:
    if len(_cache) >= _CACHE_MAX_ENTRIES:
        _cache.pop(next(iter(_cache)))  # éviction simple du plus ancien
    _cache[key] = text


# ==================================================================
# Requête
# ==================================================================

class InterpretRequest(BaseModel):
    analysis_type: Literal["univariate", "bivariate", "multivariate"]
    context: dict


# ==================================================================
# Routes
# ==================================================================

@router.post("/interpret")
async def interpret(req: InterpretRequest):
    """Réponse complète en une fois : { "interpretation": "<texte>" }."""
    key = _cache_key(req.analysis_type, req.context)
    if key in _cache:
        return {"interpretation": _cache[key], "cached": True}

    user_message = build_user_message(req.analysis_type, req.context)
    try:
        text = await get_interpretation(SYSTEM_PROMPT, user_message)
    except LLMConfigError as exc:
        raise HTTPException(status_code=503, detail=f"Assistant IA non configuré : {exc}")
    except LLMRequestError as exc:
        raise HTTPException(status_code=502, detail=str(exc))

    _remember(key, text)
    return {"interpretation": text, "cached": False}


@router.post("/interpret/stream")
async def interpret_stream(req: InterpretRequest):
    """Variante streaming (Server-Sent Events).

    Chaque événement est une ligne `data: {"delta": "..."}\\n\\n`. Le flux se
    termine par `data: [DONE]\\n\\n`. En cas d'erreur, un évènement
    `data: {"error": "..."}\\n\\n` est envoyé avant la fin du flux — la
    connexion HTTP elle-même reste 200 OK (le SSE ne permet pas de changer
    de code de statut après le premier octet envoyé).
    """
    key = _cache_key(req.analysis_type, req.context)

    if key in _cache:
        cached_text = _cache[key]

        async def _replay():
            yield f"data: {json.dumps({'delta': cached_text})}\n\n"
            yield "data: [DONE]\n\n"

        return StreamingResponse(_replay(), media_type="text/event-stream")

    user_message = build_user_message(req.analysis_type, req.context)

    async def _gen():
        collected: list[str] = []
        try:
            async for delta in stream_interpretation(SYSTEM_PROMPT, user_message):
                collected.append(delta)
                yield f"data: {json.dumps({'delta': delta})}\n\n"
        except LLMConfigError as exc:
            yield f"data: {json.dumps({'error': f'Assistant IA non configuré : {exc}'})}\n\n"
            yield "data: [DONE]\n\n"
            return
        except LLMRequestError as exc:
            yield f"data: {json.dumps({'error': str(exc)})}\n\n"
            yield "data: [DONE]\n\n"
            return

        full_text = "".join(collected).strip()
        if not full_text:
            # Un modèle à raisonnement (gpt-oss, qwen) peut renvoyer un flux
            # parfaitement valide mais VIDE : tout son budget de jetons est parti
            # dans sa chaîne de pensée. Sans cet évènement, la carte reste
            # blanche et le défaut passe pour un bug de l'application.
            message_vide = (
                "L'assistant n'a rien écrit : son budget de jetons a été consommé par "
                "son raisonnement interne. Réessayez, ou réduisez le nombre de "
                "statistiques transmises."
            )
            yield f"data: {json.dumps({'error': message_vide})}\n\n"
            yield "data: [DONE]\n\n"
            return

        _remember(key, full_text)
        yield "data: [DONE]\n\n"

    return StreamingResponse(_gen(), media_type="text/event-stream")
