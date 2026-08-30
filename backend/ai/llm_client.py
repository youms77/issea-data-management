"""
Client LLM générique — backend/ai/llm_client.py

Ce module ne connaît RIEN aux statistiques de l'application. Il sait juste
envoyer un message système + un message utilisateur à UN fournisseur de LLM
compatible avec l'API "chat completions" d'OpenAI, et renvoyer le texte
produit (en une fois, ou morceau par morceau en streaming).

Toute la logique métier (garde-fous, construction du prompt à partir des
statistiques déjà calculées) vit dans `backend/routes/ai.py`. Ce fichier reste
volontairement "bête" : c'est ce qui permet de changer de fournisseur en ne
touchant qu'à des variables d'environnement.

Fournisseurs pris en charge nativement (mêmes routes HTTP pour les deux, car
les deux exposent une API compatible OpenAI) :
  - "groq"         → https://api.groq.com/openai/v1
  - "huggingface"  → https://router.huggingface.co/v1
  - "openai_compatible" → n'importe quelle autre API compatible (vous devez
    alors fournir vous-même LLM_BASE_URL et LLM_MODEL).

⚠️ Les modèles hébergés par ces fournisseurs changent régulièrement. Les
valeurs par défaut ci-dessous sont fournies pour démarrer rapidement, mais il
est recommandé de vérifier le nom exact du modèle sur la documentation du
fournisseur (console.groq.com/docs/models ou huggingface.co/docs) et de le
fixer explicitement via LLM_MODEL si besoin.

Historique : Groq a mis hors service `llama-3.3-70b-versatile` le 16 août 2026.
Le défaut Groq est désormais `openai/gpt-oss-120b`, un modèle À RAISONNEMENT,
ce qui change deux choses par rapport à Llama et explique le code ci-dessous :
  - il écrit d'abord une chaîne de pensée, facturée et comptée dans max_tokens,
    d'où les paramètres `reasoning_effort` / `reasoning_format` et des budgets
    de jetons plus larges ;
  - sans `reasoning_format`, cette chaîne de pensée arrive dans le contenu,
    encadrée par <think>…</think>, et serait affichée à l'utilisateur.
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, replace
from typing import Any, AsyncIterator, Optional

import httpx


# ==================================================================
# Erreurs dédiées — routes/ai.py les attrape pour répondre proprement
# ==================================================================

class LLMConfigError(RuntimeError):
    """Le fournisseur n'est pas configuré correctement (clé absente, etc.)."""


class LLMRequestError(RuntimeError):
    """Le fournisseur a été contacté mais la requête a échoué (réseau, timeout,
    quota, erreur HTTP, réponse illisible...)."""


# ==================================================================
# Configuration — lue depuis les variables d'environnement à chaque appel
# (volontairement : cela permet de changer de clé sans redémarrer en dev,
# et évite de garder une clé en mémoire plus longtemps que nécessaire)
# ==================================================================

_DEFAULT_BASE_URLS = {
    "groq": "https://api.groq.com/openai/v1",
    "huggingface": "https://router.huggingface.co/v1",
}

_DEFAULT_MODELS = {
    # Remplacement recommandé par Groq après le retrait de llama-3.3-70b-versatile.
    # Le préfixe "openai/" fait partie de l'identifiant Groq : c'est bien le modèle
    # OUVERT gpt-oss servi par Groq, aucun appel n'est fait à l'API d'OpenAI.
    # Pour basculer sur Qwen, il suffit de renseigner LLM_MODEL dans backend/.env
    # avec l'identifiant exact repris de console.groq.com/docs/models.
    "groq": "openai/gpt-oss-120b",
    # Hugging Face n'est pas concerné par le retrait : ce dépôt reste servi.
    "huggingface": "meta-llama/Llama-3.3-70B-Instruct",
}

# Modèles de repli, essayés dans l'ordre quand celui qui est configuré a
# disparu du catalogue.
#
# Raison d'être : un fournisseur retire un modèle sans prévenir (Groq a retiré
# llama-3.3-70b-versatile le 16 août 2026, et l'assistant est resté muet jusqu'à
# ce qu'on édite le .env à la main). Sur une instance publique que personne ne
# surveille, cette panne durerait des semaines. Avec cette liste, l'application
# bascule seule sur le modèle suivant et le visiteur ne voit rien.
#
# Familles délibérément différentes : deux modèles du même fournisseur sont
# souvent retirés dans la même vague.
_FALLBACK_MODELS = {
    "groq": (
        "openai/gpt-oss-120b",
        "openai/gpt-oss-20b",
        "llama-3.1-8b-instant",
        "qwen/qwen3-32b",
    ),
    "huggingface": (
        "meta-llama/Llama-3.3-70B-Instruct",
        "Qwen/Qwen2.5-7B-Instruct",
        "mistralai/Mistral-7B-Instruct-v0.3",
    ),
}


# Modèles à raisonnement : ils produisent une chaîne de pensée avant la réponse.
# Chez Groq, deux paramètres facultatifs permettent de la brider
# (`reasoning_effort`) et de ne pas la recevoir (`reasoning_format`).
#
# ATTENTION : ces deux paramètres sont propres à cette famille de modèles. Les
# envoyer à un modèle qui ne les connaît pas (Llama chez Groq, ou un fournisseur
# openai_compatible quelconque) provoque un 400. On ne les ajoute donc au corps
# de la requête que lorsque le fournisseur EST Groq et que le modèle configuré
# est reconnu comme un modèle à raisonnement.
_REASONING_MODEL_MARKERS = ("gpt-oss", "qwen")

# Balises de raisonnement renvoyées DANS le contenu par certains modèles quand
# le format n'est pas maîtrisé (voir _strip_reasoning).
_THINK_OPEN = "<think>"
_THINK_CLOSE = "</think>"


@dataclass
class LLMConfig:
    provider: str
    api_key: str
    model: str
    base_url: str
    timeout: float = 30.0
    # Candidats à essayer dans l'ordre, `model` en tête. Voir _FALLBACK_MODELS.
    models: tuple[str, ...] = ()


def load_config() -> LLMConfig:
    provider = (os.environ.get("LLM_PROVIDER") or "").strip().lower()
    if not provider:
        raise LLMConfigError(
            "LLM_PROVIDER n'est pas défini (valeurs possibles : 'groq', "
            "'huggingface', 'openai_compatible')."
        )

    api_key = (os.environ.get("LLM_API_KEY") or "").strip()
    if not api_key:
        raise LLMConfigError("LLM_API_KEY n'est pas défini.")

    base_url = (os.environ.get("LLM_BASE_URL") or "").strip() or _DEFAULT_BASE_URLS.get(provider, "")
    if not base_url:
        raise LLMConfigError(
            f"Aucune URL de base connue pour le fournisseur '{provider}'. "
            "Définissez LLM_BASE_URL dans votre .env."
        )

    model = (os.environ.get("LLM_MODEL") or "").strip() or _DEFAULT_MODELS.get(provider, "")
    if not model:
        raise LLMConfigError(
            f"Aucun modèle par défaut pour '{provider}'. Définissez LLM_MODEL dans votre .env."
        )

    timeout_raw = os.environ.get("LLM_TIMEOUT_SECONDS", "30")
    try:
        timeout = float(timeout_raw)
    except ValueError:
        timeout = 30.0

    # Ordre des candidats : le modèle demandé d'abord, puis ceux que
    # l'exploitant a listés dans LLM_MODEL_FALLBACKS, puis les replis intégrés.
    # `dict.fromkeys` déduplique en gardant l'ordre : un modèle cité deux fois
    # ne serait pas réessayé deux fois.
    extra = [m.strip() for m in (os.environ.get("LLM_MODEL_FALLBACKS") or "").split(",")]
    candidates = [model, *[m for m in extra if m], *_FALLBACK_MODELS.get(provider, ())]

    return LLMConfig(
        provider=provider,
        api_key=api_key,
        model=model,
        base_url=base_url.rstrip("/"),
        timeout=timeout,
        models=tuple(dict.fromkeys(candidates)),
    )


def _is_reasoning_model(config: LLMConfig) -> bool:
    """Vrai si le modèle configuré accepte les paramètres de raisonnement Groq."""
    if config.provider != "groq":
        return False
    model = config.model.lower()
    return any(marker in model for marker in _REASONING_MODEL_MARKERS)


def _strip_reasoning(text: str) -> str:
    """Retire un bloc <think>…</think> placé en tête du texte renvoyé.

    `reasoning_format: "hidden"` suffit chez Groq, mais ce filet reste utile le
    jour où LLM_MODEL désigne un autre modèle à raisonnement (Qwen auto-hébergé,
    endpoint openai_compatible) qui, lui, renvoie sa chaîne de pensée dans le
    contenu. Sans ce filtre, l'utilisateur lirait le brouillon du modèle à la
    place de l'interprétation.

    Renvoie une chaîne vide si le raisonnement n'est même pas terminé : l'appelant
    traite ce cas comme une réponse absente, pas comme un texte valide.
    """
    cleaned = text.lstrip()
    if cleaned.startswith(_THINK_OPEN):
        end = cleaned.find(_THINK_CLOSE)
        if end == -1:
            return ""
        cleaned = cleaned[end + len(_THINK_CLOSE):]
    return cleaned.strip()


def _payload(config: LLMConfig, system_prompt: str, user_message: str, *, stream: bool,
             temperature: float, max_tokens: int) -> dict:
    body = {
        "model": config.model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_message},
        ],
        "temperature": temperature,
        "max_tokens": max_tokens,
        "stream": stream,
    }
    if _is_reasoning_model(config):
        # "low" : le raisonnement reste court, or il est facturé ET décompté de
        # max_tokens ; une interprétation de quelques phrases n'a pas besoin de
        # plus. "hidden" : le contenu ne comporte que le texte final, sans bloc
        # <think>, donc rien à nettoyer côté affichage.
        body["reasoning_effort"] = "low"
        body["reasoning_format"] = "hidden"
    return body


# Formulations employées par les fournisseurs quand un modèle n'existe plus.
# Elles arrivent tantôt en 404, tantôt en 400 : c'est le message qui tranche,
# pas le code. Comparaison en minuscules, sur le corps brut de la réponse.
_MODEL_GONE_MARKERS = (
    "model_not_found",
    "model not found",
    "does not exist",
    "no longer",
    "decommission",
    "deprecat",
    "has been retired",
    "is not supported",
)


def _is_model_unavailable(status_code: int, raw_body: Optional[bytes]) -> bool:
    """Vrai si l'erreur signale un modèle absent du catalogue, et non une
    panne générale.

    Distinction essentielle : sur un 401 (clé refusée) ou un 429 (quota),
    réessayer avec un autre modèle ne ferait qu'ajouter des appels inutiles et
    retarder le message d'erreur juste. Seul le cas « ce modèle-là n'existe
    plus » mérite une bascule.
    """
    if status_code not in (400, 403, 404):
        return False
    if status_code == 404:
        return True
    body = (raw_body or b"").decode("utf-8", "replace").lower()
    return any(marker in body for marker in _MODEL_GONE_MARKERS)


def _explain_http_error(status_code: int, raw_body: Optional[bytes], model: str = "") -> str:
    detail = None
    if raw_body:
        try:
            payload = json.loads(raw_body.decode("utf-8"))
            detail = (payload.get("error") or {}).get("message") or payload.get("message")
        except Exception:
            detail = None
    if status_code == 401:
        return "Clé d'API invalide ou refusée par le fournisseur."
    if status_code == 429:
        return "Quota ou limite de débit atteint chez le fournisseur. Réessayez plus tard."
    if status_code == 404:
        # Panne typique d'un modèle retiré du catalogue (cas de
        # llama-3.3-70b-versatile en août 2026) : sans le nom du modèle dans le
        # message, un 404 ressemble à une route cassée de l'application et
        # oblige à interroger l'API à la main pour comprendre.
        cible = f" « {model} »" if model else ""
        return (
            f"Le modèle{cible} n'existe pas (ou plus) chez ce fournisseur, ou il n'est "
            "pas accessible avec cette clé. Corrigez LLM_MODEL dans backend/.env à "
            "partir de la liste à jour : https://console.groq.com/docs/models"
        )
    suffix = f" : {detail}" if detail else ""
    return f"Le fournisseur a renvoyé une erreur ({status_code}){suffix}."


# ==================================================================
# Appel simple (non-streaming)
# ==================================================================

async def get_interpretation(
    system_prompt: str,
    user_message: str,
    *,
    temperature: float = 0.2,
    # 1000 et non 700 : avec un modèle à raisonnement, les jetons de la chaîne de
    # pensée sont décomptés de ce budget. À 700, une interprétation en trois
    # parties pouvait être tronquée, voire vide (tout le budget parti en
    # raisonnement). Le surcoût est nul quand le modèle n'en consomme pas.
    max_tokens: int = 1000,
) -> str:
    """Envoie les messages au LLM et renvoie le texte complet de la réponse."""
    config = load_config()
    url = f"{config.base_url}/chat/completions"
    headers = {"Authorization": f"Bearer {config.api_key}", "Content-Type": "application/json"}

    # Chaque candidat a son propre corps de requête : les paramètres de
    # raisonnement dépendent du nom du modèle (voir _is_reasoning_model), les
    # envoyer à un modèle qui les ignore provoquerait un 400.
    resp = None
    last_error = ""
    for candidate in config.models:
        attempt = replace(config, model=candidate)
        body = _payload(attempt, system_prompt, user_message, stream=False,
                        temperature=temperature, max_tokens=max_tokens)
        try:
            async with httpx.AsyncClient(timeout=config.timeout) as client:
                resp = await client.post(url, headers=headers, json=body)
        except httpx.TimeoutException as exc:
            raise LLMRequestError("Le service d'IA n'a pas répondu à temps (délai dépassé).") from exc
        except httpx.RequestError as exc:
            raise LLMRequestError(f"Impossible de joindre le service d'IA ({exc.__class__.__name__}).") from exc

        if resp.status_code < 400:
            break
        last_error = _explain_http_error(resp.status_code, resp.content, candidate)
        if not _is_model_unavailable(resp.status_code, resp.content):
            raise LLMRequestError(last_error)
        # Modèle disparu du catalogue : on passe au suivant sans rien dire à
        # l'utilisateur, c'est tout l'intérêt de la liste.
        resp = None

    if resp is None:
        raise LLMRequestError(
            "Aucun des modèles configurés n'est disponible chez ce fournisseur. "
            f"Dernière erreur : {last_error}"
        )

    try:
        data = resp.json()
        choice = data["choices"][0]
        raw_text = choice["message"].get("content") or ""
        finish_reason = choice.get("finish_reason")
    except (KeyError, IndexError, TypeError, json.JSONDecodeError) as exc:
        raise LLMRequestError("Réponse du fournisseur illisible (format inattendu).") from exc

    text = _strip_reasoning(raw_text)
    if not text:
        # Cas réel avec un modèle à raisonnement : la réponse est un 200 valide,
        # mais le texte final est vide parce que le budget de jetons est parti
        # dans la chaîne de pensée. Renvoyer "" afficherait une carte
        # d'interprétation muette, sans rien à comprendre.
        if finish_reason == "length":
            raise LLMRequestError(
                "Le modèle a épuisé son budget de jetons avant d'écrire sa réponse "
                "(raisonnement trop long). Réessayez, ou réduisez le nombre de "
                "statistiques transmises."
            )
        raise LLMRequestError("Le fournisseur a renvoyé une réponse vide.")
    return text


# ==================================================================
# Appel en streaming — produit le texte morceau par morceau (deltas)
# ==================================================================

async def stream_interpretation(
    system_prompt: str,
    user_message: str,
    *,
    temperature: float = 0.2,
    max_tokens: int = 1000,  # même raison que get_interpretation : jetons de raisonnement
) -> AsyncIterator[str]:
    """Comme get_interpretation, mais fait un `yield` de chaque fragment de
    texte au fur et à mesure qu'il arrive (affichage progressif côté client).

    Les fragments de raisonnement d'un modèle à raisonnement arrivent dans
    `delta.reasoning` et non dans `delta.content` : ils sont donc ignorés
    naturellement. Le filtre <think> ci-dessous ne sert qu'aux modèles qui les
    mêlent au contenu."""
    config = load_config()
    url = f"{config.base_url}/chat/completions"
    headers = {"Authorization": f"Bearer {config.api_key}", "Content-Type": "application/json"}

    # Même chaîne de repli que get_interpretation. Le basculement est sûr ici
    # parce que le code de statut est vérifié AVANT le premier `yield` : rien
    # n'a encore été envoyé au navigateur quand on change de modèle.
    last_error = ""
    for candidate in config.models:
        attempt = replace(config, model=candidate)
        body = _payload(attempt, system_prompt, user_message, stream=True,
                        temperature=temperature, max_tokens=max_tokens)
        try:
            async with httpx.AsyncClient(timeout=config.timeout) as client:
                async with client.stream("POST", url, headers=headers, json=body) as resp:
                    if resp.status_code >= 400:
                        raw = await resp.aread()
                        last_error = _explain_http_error(resp.status_code, raw, candidate)
                        # Clé refusée, quota, panne : réessayer avec un autre
                        # modèle n'y changerait rien et retarderait le message.
                        if not _is_model_unavailable(resp.status_code, raw):
                            raise LLMRequestError(last_error)
                        continue

                    # Filtre de raisonnement en streaming : impossible d'attendre la
                    # fin du texte pour trancher comme le fait _strip_reasoning. On
                    # retient donc les tout premiers caractères le temps de savoir
                    # s'ils ouvrent un bloc <think> ; un texte normal n'est retardé
                    # que de quelques caractères, le temps d'un fragment.
                    mode = "unknown"  # unknown | think | text
                    pending = ""

                    async for line in resp.aiter_lines():
                        if not line or not line.startswith("data:"):
                            continue
                        chunk = line[len("data:"):].strip()
                        if chunk == "[DONE]":
                            break
                        try:
                            obj: dict[str, Any] = json.loads(chunk)
                            delta = obj["choices"][0]["delta"].get("content")
                        except (json.JSONDecodeError, KeyError, IndexError, TypeError):
                            continue
                        if not delta:
                            continue

                        if mode == "text":
                            yield delta
                            continue

                        pending += delta

                        if mode == "unknown":
                            head = pending.lstrip()
                            if not head:
                                continue
                            if head.startswith(_THINK_OPEN):
                                mode = "think"
                                pending = head[len(_THINK_OPEN):]
                            elif len(head) < len(_THINK_OPEN) and _THINK_OPEN.startswith(head):
                                continue  # balise potentiellement à cheval sur deux fragments
                            else:
                                mode = "text"
                                out, pending = pending, ""
                                yield out
                                continue

                        if mode == "think":
                            end = pending.find(_THINK_CLOSE)
                            if end == -1:
                                continue  # raisonnement encore en cours, rien à afficher
                            mode = "text"
                            out = pending[end + len(_THINK_CLOSE):].lstrip()
                            pending = ""
                            if out:
                                yield out

                    # Flux terminé sans avoir pu trancher : le texte est simplement
                    # plus court que la balise. Il serait perdu sans cette sortie.
                    if mode == "unknown" and pending.strip():
                        yield pending
        except httpx.TimeoutException as exc:
            raise LLMRequestError("Le service d'IA n'a pas répondu à temps (délai dépassé).") from exc
        except httpx.RequestError as exc:
            raise LLMRequestError(f"Impossible de joindre le service d'IA ({exc.__class__.__name__}).") from exc
        return

    raise LLMRequestError(
        "Aucun des modèles configurés n'est disponible chez ce fournisseur. "
        f"Dernière erreur : {last_error}"
    )
