"""Messages partagés par tous les modules (erreurs génériques, santé de l'API)."""

MSG_CORE: dict[str, dict[str, str]] = {
    "core.session_not_found": {
        "fr": "Session introuvable ou expirée.",
        "en": "Session not found or expired.",
    },
}
