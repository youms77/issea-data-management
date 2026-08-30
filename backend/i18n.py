"""
Socle d'internationalisation FR/EN du backend.

Langue à portée de requête via ContextVar (et non une globale : FastAPI est
asynchrone, plusieurs requêtes peuvent être en vol en même temps sur le même
worker — une globale mélangerait leurs langues). Posée par le middleware
`LanguageMiddleware` (voir backend/main.py), lue par `tr()` depuis n'importe
quel helper sans rien propager dans les signatures de fonctions.

Catalogues : backend/locales/fr.py et backend/locales/en.py, chacun un dict
plat `MSG = {"cle": "gabarit %s", ...}`. `tr("cle", *args)` choisit le
gabarit selon la langue courante puis applique `%` (comme sprintf côté R).
"""

from contextvars import ContextVar

_lang: ContextVar[str] = ContextVar("lang", default="fr")


def lang_set(value: str | None) -> None:
    """Normalise et pose la langue courante. Accepte un en-tête Accept-Language
    brut (ex. "en-US,en;q=0.9,fr;q=0.8") aussi bien qu'un code nu ("en")."""
    _lang.set(_normalize(value))


def lang_get() -> str:
    return _lang.get()


def _normalize(value: str | None) -> str:
    if not value:
        return "fr"
    primary = value.split(",")[0].strip().lower()
    return "en" if primary.startswith("en") else "fr"


def tr(key: str, *args, **kwargs) -> str:
    """Traduit `key` selon la langue courante. `*args`/`**kwargs` sont
    appliqués au gabarit via str.format ou % selon le type de placeholders."""
    from backend.locales import MSG

    entry = MSG.get(key)
    if entry is None:
        # Clé manquante : on ne casse jamais une réponse pour une traduction
        # absente, on renvoie la clé elle-même pour qu'elle soit repérable.
        return key
    template = entry.get(lang_get()) or entry.get("fr") or key
    if args or kwargs:
        try:
            return template.format(*args, **kwargs)
        except (IndexError, KeyError):
            return template
    return template


def trv(fr: str, en: str) -> str:
    """Couple ponctuel fr/en, pour les cas où inventer une clé coûte plus
    cher que d'écrire les deux versions sur place."""
    return en if lang_get() == "en" else fr
