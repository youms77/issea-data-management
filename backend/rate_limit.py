"""
Quota d'usage de l'assistant IA, pour une instance publique.

Raison d'être : sur le déploiement public, l'assistant tourne avec la clé
d'API du propriétaire du projet. Sans plafond, un seul visiteur (ou un robot)
épuiserait le quota du fournisseur en quelques minutes, et la démonstration
serait morte pour tout le monde.

Deux plafonds superposés, décidés le 18 août 2026 :
  - 30 requêtes par adresse IP et par heure, fenêtre glissante ;
  - 500 requêtes par jour pour l'instance entière, fenêtre glissante aussi.

Le second est le vrai filet de sécurité. Le premier répartit l'usage entre
visiteurs, mais il se contourne : derrière le proxy d'hébergement, l'adresse
du client est lue dans l'en-tête `X-Forwarded-For`, qu'un client déterminé
peut falsifier. On ne cherche pas à s'en prémunir ici : le plafond
d'instance borne la dépense quoi qu'il arrive.

État en mémoire du processus, volontairement : l'application n'a ni base ni
cache externe (voir session_store.py), un seul conteneur sert le trafic, et
un redémarrage qui remet les compteurs à zéro est sans conséquence.
"""

from __future__ import annotations

import os
import threading
import time
from collections import deque

from fastapi import HTTPException, Request

from backend.i18n import trv

_HOUR = 3600.0
_DAY = 86400.0


def _int_env(name: str, default: int) -> int:
    """Lit un entier positif depuis l'environnement, sans jamais lever :
    une variable mal saisie ne doit pas empêcher le service de démarrer."""
    try:
        value = int((os.environ.get(name) or "").strip())
    except ValueError:
        return default
    return value if value > 0 else default


def _enabled() -> bool:
    # Actif par défaut. Mettre AI_RATE_LIMIT=off pour le désactiver en local.
    return (os.environ.get("AI_RATE_LIMIT") or "on").strip().lower() not in {
        "off",
        "0",
        "false",
        "no",
    }


_LOCK = threading.Lock()
_PER_IP: dict[str, deque[float]] = {}
_INSTANCE: deque[float] = deque()


def client_ip(request: Request) -> str:
    """Adresse du client telle qu'on peut la connaître derrière un proxy.

    `X-Forwarded-For` contient la chaîne des relais, le client d'origine en
    tête. On prend donc le premier élément. Sans en-tête (appel direct en
    local), on retombe sur l'adresse de la connexion.
    """
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        first = forwarded.split(",")[0].strip()
        if first:
            return first
    return request.client.host if request.client else "inconnu"


def _prune(stamps: deque[float], now: float, window: float) -> None:
    while stamps and now - stamps[0] >= window:
        stamps.popleft()


def enforce_ai_quota(request: Request) -> None:
    """Dépendance FastAPI posée sur le routeur de l'assistant IA.

    Lève 429 avec un message explicite quand un plafond est atteint. La
    requête n'est comptée que si elle est acceptée : une requête refusée ne
    doit pas allonger la pénalité.
    """
    if not _enabled():
        return

    per_ip_limit = _int_env("AI_RATE_PER_IP_HOUR", 30)
    per_day_limit = _int_env("AI_RATE_PER_DAY", 500)

    ip = client_ip(request)
    now = time.monotonic()

    with _LOCK:
        _prune(_INSTANCE, now, _DAY)
        if len(_INSTANCE) >= per_day_limit:
            raise HTTPException(
                status_code=429,
                detail=trv(
                    "L'assistant IA a atteint son quota quotidien pour cette "
                    "démonstration publique. Il redevient disponible dans les "
                    "heures qui viennent. Toutes les analyses statistiques, "
                    "elles, restent utilisables.",
                    "The AI assistant has reached its daily quota for this "
                    "public demo. It becomes available again within a few "
                    "hours. Every statistical analysis remains usable.",
                ),
            )

        stamps = _PER_IP.get(ip)
        if stamps is None:
            stamps = _PER_IP[ip] = deque()
        _prune(stamps, now, _HOUR)
        if len(stamps) >= per_ip_limit:
            wait_minutes = max(1, int((_HOUR - (now - stamps[0])) // 60) + 1)
            raise HTTPException(
                status_code=429,
                detail=trv(
                    f"Vous avez atteint {per_ip_limit} interprétations par "
                    f"heure sur cette démonstration publique. Réessayez dans "
                    f"environ {wait_minutes} minutes. Les analyses "
                    f"statistiques restent disponibles.",
                    f"You have reached {per_ip_limit} interpretations per hour "
                    f"on this public demo. Try again in about {wait_minutes} "
                    f"minutes. Statistical analyses remain available.",
                ),
            )

        stamps.append(now)
        _INSTANCE.append(now)

        # Les adresses inactives depuis plus d'une heure ne servent plus à
        # rien : sans ce ménage, le dictionnaire grossirait indéfiniment sur
        # une instance publique de longue durée.
        if len(_PER_IP) > 512:
            for key in [k for k, v in _PER_IP.items() if not v]:
                del _PER_IP[key]


def quota_snapshot() -> dict[str, int | bool]:
    """État courant des compteurs, exposé par /api/health pour pouvoir
    diagnostiquer une instance publique sans y ouvrir un shell."""
    now = time.monotonic()
    with _LOCK:
        _prune(_INSTANCE, now, _DAY)
        return {
            "enabled": _enabled(),
            "per_ip_hour_limit": _int_env("AI_RATE_PER_IP_HOUR", 30),
            "per_day_limit": _int_env("AI_RATE_PER_DAY", 500),
            "used_today": len(_INSTANCE),
            "tracked_ips": len(_PER_IP),
        }
