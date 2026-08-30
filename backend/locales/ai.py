"""Messages de l'Assistant IA (backend/routes/ai.py).

Préfixe : ``ai.``. Les gabarits utilisent ``str.format`` (accolades nommées).

Les deux messages système complets (FR / EN) qui pilotent le ton et la structure
de la réponse du LLM vivent dans ``backend/routes/ai.py`` (constantes
``SYSTEM_PROMPT_FR`` / ``SYSTEM_PROMPT_EN``) : ce sont des instructions
structurelles, pas des messages d'interface, et les garder près de la route les
rend plus faciles à relire ensemble.
"""

MSG_AI: dict[str, dict[str, str]] = {
    "ai.scalar.na": {"fr": "non disponible", "en": "not available"},
    "ai.scalar.yes": {"fr": "oui", "en": "yes"},
    "ai.scalar.no": {"fr": "non", "en": "no"},
    "ai.value.empty": {"fr": "(vide)", "en": "(empty)"},
    "ai.value.more": {
        "fr": "… ({count} éléments supplémentaires non affichés)",
        "en": "… ({count} more items not shown)",
    },
    "ai.analysis.univariate": {
        "fr": "analyse univariée (description d'une seule variable)",
        "en": "univariate analysis (description of a single variable)",
    },
    "ai.analysis.bivariate": {
        "fr": "analyse bivariée (relation entre deux variables)",
        "en": "bivariate analysis (relationship between two variables)",
    },
    "ai.analysis.multivariate": {
        "fr": "analyse multivariée (plusieurs variables ensemble)",
        "en": "multivariate analysis (several variables together)",
    },
    "ai.user_msg.no_stats": {
        "fr": "(aucune statistique fournie)",
        "en": "(no statistics provided)",
    },
    "ai.user_msg": {
        "fr": (
            "Type d'analyse : {label}.\n\n"
            "Statistiques déjà calculées par l'application :\n{body}\n\n"
            "Rédige l'interprétation en respectant strictement les règles données dans le "
            "message système (trois parties, chiffres fournis uniquement, ton prudent)."
        ),
        "en": (
            "Analysis type: {label}.\n\n"
            "Statistics already computed by the application:\n{body}\n\n"
            "Write the interpretation while strictly following the rules given in the "
            "system message (three parts, provided figures only, cautious tone)."
        ),
    },
    "ai.not_configured": {
        "fr": "Assistant IA non configuré : {error}",
        "en": "AI assistant not configured: {error}",
    },
    "ai.empty_response": {
        "fr": (
            "L'assistant n'a rien écrit : son budget de jetons a été consommé par "
            "son raisonnement interne. Réessayez, ou réduisez le nombre de "
            "statistiques transmises."
        ),
        "en": (
            "The assistant wrote nothing: its token budget was consumed by its "
            "internal reasoning. Try again, or reduce the number of statistics "
            "sent."
        ),
    },
}
