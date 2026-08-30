"""
Jeux de démonstration livrés avec l'application.

Raison d'être : un visiteur qui arrive sans fichier ne peut rien faire d'une
plateforme d'analyse. Un jeu embarqué, chargeable en un clic depuis l'étape
d'import, ouvre la totalité du parcours (prétraitement, univarié, bivarié,
multivarié, modélisation) sans qu'il ait à trouver puis nettoyer des données.
C'est aussi le jeu sur lequel s'appuie la démonstration publique.

Sécurité : l'API n'accepte jamais un chemin, seulement un identifiant de ce
registre. Un identifiant inconnu est refusé, il n'y a donc pas de traversée de
répertoire possible depuis l'extérieur.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pandas as pd

DEMO_DIR = Path(__file__).resolve().parent / "demo"

# Les libellés vivent ici plutôt que dans backend/locales/ parce qu'ils
# décrivent une donnée, pas un message d'interface : ils voyagent avec le
# fichier et se lisent d'un seul tenant quand on ajoute un jeu.
DEMO_DATASETS: dict[str, dict[str, Any]] = {
    "imdb_movies": {
        "file": "imdb_5000_movies.csv",
        "doc": "imdb_5000_movies.md",
        "label": {
            "fr": "IMDb, 5 000 films",
            "en": "IMDb, 5,000 movies",
        },
        "question": {
            "fr": "Qu'est-ce qui distingue un film bien noté d'un film rentable ?",
            "en": "What separates a well-rated film from a profitable one?",
        },
        "description": {
            "fr": (
                "Cinq mille films sortis entre 1916 et 2016, décrits par leur budget, "
                "leurs recettes, leur durée, leur note IMDb, leur pays, leur "
                "classification et leurs mots-clés de scénario. Le jeu est livré "
                "brut : il contient de vrais manquants, de vrais doublons et de "
                "vraies valeurs extrêmes, de quoi faire travailler chaque étape du "
                "prétraitement avant d'attaquer l'analyse."
            ),
            "en": (
                "Five thousand films released between 1916 and 2016, described by "
                "budget, gross, runtime, IMDb rating, country, content rating and "
                "plot keywords. The file ships raw: it carries genuine missing "
                "values, genuine duplicates and genuine outliers, so every "
                "preprocessing step has real work to do before the analysis starts."
            ),
        },
        "source": "IMDb 5000 Movie Dataset (Kaggle)",
    },
}


def demo_path(dataset_id: str) -> Path | None:
    """Chemin du fichier d'un jeu de démonstration, ou None si l'identifiant
    est inconnu ou si le fichier manque à l'appel (déploiement incomplet)."""
    entry = DEMO_DATASETS.get(dataset_id)
    if entry is None:
        return None
    path = DEMO_DIR / entry["file"]
    return path if path.is_file() else None


def load_demo(dataset_id: str) -> pd.DataFrame:
    """Charge le jeu en DataFrame. L'appelant a vérifié l'identifiant via
    `demo_path()` au préalable."""
    path = demo_path(dataset_id)
    if path is None:
        raise FileNotFoundError(dataset_id)
    return pd.read_csv(path, encoding="utf-8")


# Le profil est calculé une fois par processus : la liste est demandée à chaque
# affichage de l'étape d'import, relire 1,3 Mo de CSV à chaque fois serait
# gratuit en information et coûteux en temps de réponse.
_PROFILE_CACHE: dict[str, dict[str, int]] = {}


def _profile(dataset_id: str, path: Path) -> dict[str, int] | None:
    cached = _PROFILE_CACHE.get(dataset_id)
    if cached is not None:
        return cached
    try:
        df = pd.read_csv(path, encoding="utf-8")
    except Exception:
        return None
    numeric = df.select_dtypes(include="number").shape[1]
    profile = {
        "n_rows": int(len(df)),
        "n_cols": int(df.shape[1]),
        "n_numeric": int(numeric),
        "n_other": int(df.shape[1] - numeric),
    }
    _PROFILE_CACHE[dataset_id] = profile
    return profile


def demo_catalog(lang: str) -> list[dict[str, Any]]:
    """Catalogue destiné au frontend : uniquement les jeux réellement présents
    sur le disque, déjà résolus dans la langue de la requête.

    Le profil (lignes, colonnes, part numérique) est recalculé à la lecture du
    fichier plutôt que codé en dur ici : un chiffre figé finit toujours par
    mentir le jour où le fichier change.
    """
    out: list[dict[str, Any]] = []
    for dataset_id, entry in DEMO_DATASETS.items():
        path = demo_path(dataset_id)
        if path is None:
            continue
        profile = _profile(dataset_id, path)
        if profile is None:
            continue
        out.append(
            {
                "id": dataset_id,
                "filename": entry["file"],
                "label": entry["label"].get(lang, entry["label"]["en"]),
                "question": entry["question"].get(lang, entry["question"]["en"]),
                "description": entry["description"].get(lang, entry["description"]["en"]),
                "source": entry["source"],
                "size_bytes": int(path.stat().st_size),
                **profile,
            }
        )
    return out
