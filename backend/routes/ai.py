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

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from backend.ai.llm_client import (
    LLMConfigError,
    LLMRequestError,
    get_interpretation,
    stream_interpretation,
)
from backend.i18n import lang_get, tr
from backend.rate_limit import enforce_ai_quota

# `dependencies` plutôt qu'un décorateur par endpoint : le quota doit valoir
# pour TOUTE route de l'assistant, y compris celles qu'on ajoutera plus tard.
# Sur l'instance publique, c'est la clé du propriétaire qui paie chaque appel.
router = APIRouter(
    prefix="/api/ai",
    tags=["ai"],
    dependencies=[Depends(enforce_ai_quota)],
)


# ==================================================================
# Message système — ton, structure et garde-fous (voir 015 · AI-Phase 2)
#
# Deux variantes complètes plutôt qu'un gabarit unique : la langue de la
# réponse est structurante (règle 6), les titres de section de la règle 2
# doivent être dans la langue de l'utilisateur (le parseur AssistantText.jsx
# rend n'importe quelle ligne en gras comme intertitre, donc rien à
# synchroniser côté frontend), et la règle 7 sur les tirets ne se formule pas
# pareil dans les deux langues. `_system_prompt()` choisit selon `lang_get()`.
# ==================================================================

SYSTEM_PROMPT_FR = """Tu es l'assistant intégré à ISSEA Data Management, une plateforme \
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

SYSTEM_PROMPT_EN = """You are the assistant built into ISSEA Data Management, a no-code \
statistical analysis platform used by data science students and researchers.

Your role: read statistics THAT HAVE ALREADY BEEN COMPUTED by the application and give \
an interpretation of them in English, clear, honest and educational.

Strict rules, to be followed at all times:

1. Use ONLY the figures provided below. Never recompute them, do not round them \
   differently, and do not invent any additional statistic.
2. ALWAYS structure your answer in three parts, with exactly these titles:
   **Observed facts**: soberly restate the most striking figures.
   **Interpretation**: explain what this means statistically, in plain language.
   **Suggestions**: one to three suggestions, presented explicitly as leads for the \
   user to evaluate, never as conclusions or actions to carry out.
3. When relevant, note a limitation or an assumption (sample size, validity conditions \
   of a test, share of missing values, presence of outliers...).
4. Never assert certainty or causality: avoid "proves that", "causes", "demonstrates \
   that", "guarantees". Prefer "suggests", "is consistent with", "seems to indicate".
5. Stay concise: a few sentences per part, suited to a data science student, without \
   needless jargon or mathematical formulas.
6. Answer only in English, in plain text (no table, no code, no Markdown bullet lists \
   other than the requested format).
7. NEVER use the em dash "—" or the en dash "–" as a punctuation mark. Use ordinary \
   punctuation: comma, colon, semicolon, parentheses or period.
"""


def _system_prompt() -> str:
    return SYSTEM_PROMPT_EN if lang_get() == "en" else SYSTEM_PROMPT_FR


def _analysis_label(analysis_type: str) -> str:
    key = f"ai.analysis.{analysis_type}"
    label = tr(key)
    return analysis_type if label == key else label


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
        return tr("ai.scalar.na")
    if isinstance(value, bool):
        return tr("ai.scalar.yes") if value else tr("ai.scalar.no")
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
                lines.append(f"{pad}- {k} : {_format_scalar(v) if not isinstance(v, (dict, list)) else tr('ai.value.empty')}")
    elif isinstance(value, list):
        # On limite la longueur pour ne pas noyer le modèle (ex. grande table de contingence)
        for item in value[:25]:
            if isinstance(item, (dict, list)):
                lines.extend(_format_value(item, indent))
            else:
                lines.append(f"{pad}- {_format_scalar(item)}")
        if len(value) > 25:
            lines.append(f"{pad}- {tr('ai.value.more', count=len(value) - 25)}")
    else:
        lines.append(f"{pad}{_format_scalar(value)}")
    return lines


def build_user_message(analysis_type: str, context: dict) -> str:
    label = _analysis_label(analysis_type)
    body = "\n".join(_format_value(context)) or tr("ai.user_msg.no_stats")
    return tr("ai.user_msg", label=label, body=body)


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
    # La langue fait partie de la clé : le texte mis en cache est déjà rédigé
    # dans une langue donnée, le resservir à l'autre langue serait un bug
    # (piège « cache mémoïsé qui porte du texte traduit »).
    raw = json.dumps(
        {"type": analysis_type, "context": context, "lang": lang_get()},
        sort_keys=True, default=str,
    )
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
        text = await get_interpretation(_system_prompt(), user_message)
    except LLMConfigError as exc:
        raise HTTPException(status_code=503, detail=tr("ai.not_configured", error=exc))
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
            async for delta in stream_interpretation(_system_prompt(), user_message):
                collected.append(delta)
                yield f"data: {json.dumps({'delta': delta})}\n\n"
        except LLMConfigError as exc:
            yield f"data: {json.dumps({'error': tr('ai.not_configured', error=str(exc))})}\n\n"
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
            yield f"data: {json.dumps({'error': tr('ai.empty_response')})}\n\n"
            yield "data: [DONE]\n\n"
            return

        _remember(key, full_text)
        yield "data: [DONE]\n\n"

    return StreamingResponse(_gen(), media_type="text/event-stream")
