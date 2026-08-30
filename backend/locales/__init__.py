"""
Catalogues de messages bilingues, un module par domaine fonctionnel
(data_processing, univariate, bivariate, multivariate, modeling, ai, core).

Chaque module expose un dict `MSG_<domaine> = {"cle": {"fr": "...", "en": "..."}}`.
Ce fichier les agrège dans un unique `MSG` plat, lu par `backend.i18n.tr()`.
"""

from backend.locales.core import MSG_CORE
from backend.locales.data_processing import MSG_DATA_PROCESSING
from backend.locales.univariate import MSG_UNIVARIATE
from backend.locales.bivariate import MSG_BIVARIATE
from backend.locales.multivariate import MSG_MULTIVARIATE
from backend.locales.modeling import MSG_MODELING
from backend.locales.ai import MSG_AI

MSG: dict[str, dict[str, str]] = {
    **MSG_CORE,
    **MSG_DATA_PROCESSING,
    **MSG_UNIVARIATE,
    **MSG_BIVARIATE,
    **MSG_MULTIVARIATE,
    **MSG_MODELING,
    **MSG_AI,
}
