"""
ISSEA Data Management — Comparaison et amélioration des modèles (phase M5, prompt 025).

Étape 6 du parcours de modélisation. Trois services, tous strictement cantonnés
au jeu d'entraînement :

1. ``compare_runs``  : tableau aligné des modèles entraînés de la session, avec
   la meilleure valeur repérée pour chaque métrique et la baseline toujours
   présente en dernière ligne.
2. ``tune_model``    : recherche d'hyperparamètres (aléatoire ou exhaustive) par
   validation croisée SUR LE TRAIN, puis création d'un nouveau modèle entraîné
   avec les meilleurs réglages trouvés.
3. ``delete_run``    : suppression d'un modèle de la session (les modèles figés
   sont supprimables : supprimer n'est pas modifier).

Garde-fous repris de 019 §1 et du prompt 025 :
- aucun chemin de ce fichier ne lit ``test_idx`` ni ne calcule quoi que ce soit
  sur le jeu de test ; les métriques de test ne sont que RECOPIÉES pour les
  modèles déjà figés par l'utilisateur ;
- comparer des modèles qui ne portent pas sur la même cible ou le même
  sous-module est refusé plutôt que produit de travers ;
- le nombre total d'ajustements d'une recherche est plafonné et annoncé avant
  lancement.
"""

from __future__ import annotations

from datetime import datetime, timezone

import numpy as np
from fastapi import HTTPException
from sklearn.model_selection import GridSearchCV, KFold, RandomizedSearchCV, StratifiedKFold

from backend import ml_utils
from backend.i18n import tr
from backend.ml_registry import (
    MODEL_REGISTRY, _localize_entry,
    metric_label, model_label, submodule_label,
)
from backend.session_store import get_value, set_value

RANDOM_STATE = ml_utils.RANDOM_STATE

# Plafond du nombre total d'ajustements d'une recherche (candidats × blocs).
# Au-delà, on refuse et on explique, plutôt que de laisser tourner sans fin.
MAX_TOTAL_FITS = 200


# ======================================================================
#  Sens de lecture des métriques
# ======================================================================

# True = la plus grande valeur est la meilleure ; False = la plus petite.
METRIC_HIGHER_IS_BETTER = {
    "r2": True,
    "auc": True,
    "auc_pr": True,
    "f1": True,
    "f1_macro": True,
    "balanced_accuracy": True,
    "accuracy": True,
    "rmse": False,
    "mae": False,
    "brier": False,
    "log_loss": False,
    "deviance": False,
    "pinball": False,
}

# Critères d'information : toujours « plus petit = mieux ».
INFO_CRITERIA = ("aic", "bic")


def _higher_is_better(metric: str) -> bool:
    return bool(METRIC_HIGHER_IS_BETTER.get(metric, False))


def _setup_or_empty(session_id: str) -> dict:
    """Configuration courante, ou dictionnaire vide.

    La liste des modèles est demandée dès l'ouverture de la page, avant toute
    configuration : elle doit répondre une liste vide plutôt qu'une erreur.
    """
    return get_value(session_id, "modeling_setup") or {}


# ======================================================================
#  Identité d'un modèle entraîné (tâche, sous-module, cible)
# ======================================================================

def _identity(run: dict, setup: dict) -> dict:
    """Tâche / sous-module / cible d'un modèle entraîné.

    Les modèles de classification enregistrent déjà leur sous-module ; pour les
    autres, le registre fait foi. La cible vient de la configuration courante :
    changer de cible efface les modèles entraînés (garde-fou de
    ``create_or_reuse_setup``), donc tous les modèles présents portent bien sur
    la cible en cours.
    """
    entry = MODEL_REGISTRY.get(run.get("model_id"), {})
    submodule = run.get("submodule")
    if not submodule:
        sub = entry.get("submodule")
        submodule = sub[0] if isinstance(sub, list) else sub
    return {
        "task": run.get("task") or entry.get("task") or setup.get("task"),
        "submodule": submodule,
        "target": run.get("target") or setup.get("target"),
    }


def _metric_keys(run: dict) -> list[str]:
    """Métriques d'un modèle, dans l'ordre de lecture voulu."""
    order = run.get("metrics_order")
    if order:
        return [str(m) for m in order]
    entry = MODEL_REGISTRY.get(run.get("model_id"), {})
    if entry.get("metrics"):
        return [str(m) for m in entry["metrics"]]
    return list((run.get("validation_metrics") or {}).keys())


def _info_criteria(run: dict) -> dict:
    """AIC / BIC quand le moteur est statsmodels (sinon dictionnaire vide)."""
    summary = run.get("summary") or {}
    out = {}
    for key in INFO_CRITERIA:
        value = summary.get(key)
        if value is None and isinstance(summary.get("thresholds"), list) and summary["thresholds"]:
            # Logit ordinal généralisé : un ajustement par seuil, on somme.
            values = [t.get(key) for t in summary["thresholds"] if t.get(key) is not None]
            value = float(np.sum(values)) if values else None
        if value is not None and np.isfinite(float(value)):
            out[key] = float(value)
    return out


def _row_from_run(run: dict, setup: dict) -> dict:
    """Une ligne du tableau comparatif à partir d'un modèle entraîné."""
    ident = _identity(run, setup)
    return {
        "run_id": run["run_id"],
        "model_id": run["model_id"],
        "label": model_label(run["model_id"]),
        "preset": run.get("preset"),
        "params": run.get("params") or {},
        "cv_folds": run.get("cv_folds"),
        "task": ident["task"],
        "submodule": ident["submodule"],
        "target": ident["target"],
        "validation_metrics": run.get("validation_metrics") or {},
        "information_criteria": _info_criteria(run),
        "is_frozen": bool(run.get("is_frozen")),
        # Jamais de métrique de test pour un modèle non figé : le test n'a pas été ouvert.
        "test_metrics": run.get("test_metrics") if run.get("is_frozen") else None,
        "is_baseline": False,
        "is_tuned": bool(run.get("tuning")),
        "created_at": run.get("created_at"),
    }


# ======================================================================
#  Liste enrichie des modèles entraînés (alimente GET /api/modeling/runs)
# ======================================================================

def list_runs(session_id: str) -> dict:
    """Modèles entraînés de la session, enrichis pour la comparaison.

    La baseline de la configuration courante est renvoyée à part (champ
    ``baseline``) plutôt que mélangée aux modèles : elle n'a pas de ``run_id``,
    ne se sélectionne pas et ne s'évalue pas sur le test. Le tableau comparatif
    l'affiche en dernière ligne, comme point de repère permanent.
    """
    runs = ml_utils.get_runs(session_id)
    setup = _setup_or_empty(session_id)

    items = [_row_from_run(run, setup) for run in runs.values()]
    items.sort(key=lambda r: r.get("created_at") or "", reverse=True)

    baseline = _baseline_row(list(runs.values()), setup)

    return {
        "runs": items,
        "baseline": baseline,
        "baseline_note_fr": tr("mdl.cmp.baseline_note") if baseline else None,
    }


def _baseline_row(runs: list[dict], setup: dict) -> dict | None:
    """Ligne « baseline » synthétique, reprise du dernier modèle entraîné qui en porte une."""
    ordered = sorted(runs, key=lambda r: r.get("created_at") or "", reverse=True)
    for run in ordered:
        baseline = run.get("baseline")
        if not baseline:
            continue
        ident = _identity(run, setup)
        return {
            "run_id": None,
            "model_id": baseline.get("model_id"),
            "label": model_label(baseline.get("model_id")) if baseline.get("model_id") else baseline.get("label"),
            "preset": "equilibre",
            "params": {},
            "cv_folds": run.get("cv_folds"),
            "task": ident["task"],
            "submodule": ident["submodule"],
            "target": ident["target"],
            "validation_metrics": baseline.get("metrics") or {},
            "information_criteria": {},
            "is_frozen": False,
            "test_metrics": None,
            "is_baseline": True,
            "is_tuned": False,
            "created_at": run.get("created_at"),
        }
    return None


# ======================================================================
#  Comparaison d'une sélection de modèles
# ======================================================================

def compare_runs(session_id: str, run_ids: list[str]) -> dict:
    if not run_ids:
        raise HTTPException(status_code=400, detail=tr("mdl.cmp.select_at_least_one"))

    setup = _setup_or_empty(session_id)
    all_runs = ml_utils.get_runs(session_id)

    selected = []
    for run_id in run_ids:
        run = all_runs.get(run_id)
        if run is None:
            raise HTTPException(status_code=404, detail=tr("mdl.cmp.run_gone"))
        selected.append(run)

    # --- Règle d'honnêteté : on ne compare que des choses comparables ---
    identities = [_identity(run, setup) for run in selected]
    targets = {i["target"] for i in identities}
    if len(targets) > 1:
        raise HTTPException(
            status_code=400,
            detail=tr("mdl.cmp.different_targets", targets=", ".join(sorted(map(str, targets)))),
        )
    submodules = {i["submodule"] for i in identities}
    if len(submodules) > 1:
        noms = ", ".join(sorted(submodule_label(s) for s in submodules))
        raise HTTPException(
            status_code=400,
            detail=tr("mdl.cmp.different_families", names=noms),
        )

    rows = [_row_from_run(run, setup) for run in selected]
    baseline = _baseline_row(selected, setup)
    if baseline is not None:
        rows.append(baseline)

    # --- Métriques affichées : union ordonnée, l'ordre du premier modèle d'abord ---
    metrics: list[str] = []
    for run in selected:
        for key in _metric_keys(run):
            if key not in metrics:
                metrics.append(key)
    for row in rows:
        for key in row["validation_metrics"]:
            if key not in metrics:
                metrics.append(key)

    columns = [{"key": key,
                "label_fr": metric_label(key),
                "higher_is_better": _higher_is_better(key)}
               for key in metrics]

    has_ic = any(row["information_criteria"] for row in rows)
    if has_ic:
        for key in INFO_CRITERIA:
            if any(key in row["information_criteria"] for row in rows):
                columns.append({"key": key, "label_fr": key.upper(), "higher_is_better": False})

    # --- Meilleure valeur par métrique (baseline incluse : c'est le point de repère) ---
    best: dict[str, dict] = {}
    for col in columns:
        key = col["key"]
        candidates = []
        for row in rows:
            value = (row["validation_metrics"].get(key) or {}).get("mean") \
                if key not in INFO_CRITERIA else row["information_criteria"].get(key)
            if value is not None and np.isfinite(float(value)):
                candidates.append((float(value), row))
        if not candidates:
            continue
        chooser = max if col["higher_is_better"] else min
        value, row = chooser(candidates, key=lambda pair: pair[0])
        best[key] = {"value": value,
                     "run_id": row["run_id"],
                     "label": row["label"],
                     "is_baseline": row["is_baseline"]}

    # --- Signalements honnêtes ---
    warnings: list[str] = []
    folds = {row["cv_folds"] for row in rows if row["cv_folds"]}
    if len(folds) > 1:
        warnings.append(tr("mdl.cmp.warn_folds",
                           folds=", ".join(str(f) for f in sorted(folds))))
    baseline_ids = {r.get("baseline", {}).get("model_id") for r in selected if r.get("baseline")}
    if len(baseline_ids) > 1:
        warnings.append(tr("mdl.cmp.warn_baselines"))
    if not any(row["is_frozen"] for row in rows):
        warnings.append(tr("mdl.cmp.warn_no_frozen"))

    return {
        "target": next(iter(targets)) if targets else None,
        "submodule": next(iter(submodules)) if submodules else None,
        "submodule_label": submodule_label(next(iter(submodules))) if submodules else None,
        "columns": columns,
        "rows": rows,
        "best": best,
        "warnings": warnings,
        "note_fr": tr("mdl.cmp.note"),
    }


# ======================================================================
#  Réglage des hyperparamètres
# ======================================================================

# Modèles réglables : ceux dont l'entraînement passe par un pipeline scikit-learn
# générique. Les modèles économétriques (statsmodels) n'ont pas d'hyperparamètre
# à optimiser au sens de la validation croisée : leurs paramètres sont estimés
# par maximum de vraisemblance.
def _tuning_availability(model_id: str) -> tuple[bool, str | None]:
    entry = MODEL_REGISTRY.get(model_id)
    if entry is None:
        raise HTTPException(status_code=400, detail=tr("mdl.unknown_model", model_id=model_id))
    label = model_label(model_id)
    if not entry.get("available", False):
        return False, tr("mdl.tune.model_unavailable", label=label)
    if entry.get("engine") != "sklearn":
        return False, tr("mdl.tune.econometric", label=label)
    sub = entry.get("submodule")
    subs = sub if isinstance(sub, list) else [sub]
    if entry["task"] == "regression" and "continuous" not in subs:
        return False, tr("mdl.tune.family_specific", label=label)
    if not (entry.get("hyperparams") or {}).get("schema"):
        return False, tr("mdl.tune.no_hyperparams", label=label)
    return True, None


def _candidate_values(name: str, spec: dict, n_points: int) -> list:
    """Valeurs candidates pour un hyperparamètre, à partir du schéma du registre.

    Les paramètres de régularisation (alpha, C) varient sur plusieurs ordres de
    grandeur : on les échantillonne en échelle logarithmique, sans quoi la
    quasi-totalité des candidats se concentrerait sur les grandes valeurs.
    """
    kind = spec.get("type")
    if kind == "choice":
        return list(spec.get("choices") or [spec.get("default")])

    lo, hi = spec.get("min"), spec.get("max")
    if lo is None or hi is None or hi <= lo:
        return [spec.get("default")]

    log_scale = lo > 0 and (hi / lo) >= 50
    if log_scale:
        values = np.geomspace(float(lo), float(hi), n_points)
    else:
        values = np.linspace(float(lo), float(hi), n_points)

    if kind == "integer":
        step = int(spec.get("step") or 1)
        out = sorted({max(int(lo), min(int(hi), int(round(v / step)) * step)) for v in values})
        return [int(v) for v in out] or [int(spec.get("default", lo))]
    return [round(float(v), 6) for v in values]


def _build_param_space(model_id: str, n_points: int, param_space: dict | None) -> dict:
    """Espace de recherche, préfixé « model__ » pour s'appliquer dans le pipeline."""
    schema = (MODEL_REGISTRY[model_id].get("hyperparams") or {}).get("schema") or {}
    space: dict[str, list] = {}
    for name, spec in schema.items():
        if param_space and name in param_space:
            values = list(param_space[name])
        else:
            values = _candidate_values(name, spec, n_points)
        values = [v for v in values if v is not None]
        if len(values) > 1:
            space[name] = values
    if not space:
        raise HTTPException(status_code=400, detail=tr("mdl.tune.no_param_space"))
    return space


def _readable_space(space: dict, model_id: str) -> list[dict]:
    entry = _localize_entry(MODEL_REGISTRY[model_id])
    schema = (entry.get("hyperparams") or {}).get("schema") or {}
    return [{"name": name,
             "label_fr": (schema.get(name) or {}).get("label_fr", name),
             "values": values,
             "n_values": len(values)}
            for name, values in space.items()]


def _tuning_context(session_id: str, model_id: str, cv_folds: int):
    """Données d'entraînement, constructeur de pipeline et score de sélection."""
    entry = MODEL_REGISTRY[model_id]
    X_train, y_train, _, _, setup = ml_utils._split_frames(session_id)
    if entry["task"] != setup["task"]:
        raise HTTPException(status_code=400, detail=tr("mdl.tune.task_mismatch"))

    mask = y_train.notna()
    X_train, y_train = X_train.loc[mask], y_train.loc[mask]
    if len(y_train) < max(20, 2 * cv_folds):
        raise HTTPException(status_code=400, detail=tr("mdl.tune.too_few_obs"))

    numeric, categorical = ml_utils._feature_types(X_train)

    if entry["task"] == "classification":
        from backend import ml_classification
        y_train = y_train.astype(str)
        n_classes = int(y_train.nunique())
        min_count = int(y_train.value_counts().min())
        if min_count < cv_folds:
            raise HTTPException(status_code=400,
                                detail=tr("mdl.tune.rare_class_folds", n=min_count, folds=cv_folds))
        cv = StratifiedKFold(n_splits=cv_folds, shuffle=True, random_state=RANDOM_STATE)
        make_pipeline = lambda p: ml_classification.build_clf_pipeline(model_id, p, numeric, categorical)
        scoring = "roc_auc" if n_classes == 2 else "f1_macro"
        scoring_key = "auc" if n_classes == 2 else "f1_macro"
        scoring_label = tr("mdl.tune.scoring_auc") if n_classes == 2 else tr("mdl.tune.scoring_f1_macro")
        scoring_higher_is_better = True
    else:
        cv = KFold(n_splits=cv_folds, shuffle=True, random_state=RANDOM_STATE)
        make_pipeline = lambda p: ml_utils.build_pipeline(model_id, p, numeric, categorical)
        scoring = "neg_root_mean_squared_error"
        scoring_key = "rmse"
        scoring_label = tr("mdl.tune.scoring_rmse")
        scoring_higher_is_better = False

    return (X_train, y_train, cv, make_pipeline, scoring, scoring_label,
            scoring_higher_is_better, scoring_key)


def estimate_tuning(session_id: str, model_id: str, search: str, n_iter: int,
                    cv_folds: int, param_space: dict | None = None) -> dict:
    """Nombre d'ajustements prévus et durée estimée, AVANT de lancer la recherche."""
    available, reason = _tuning_availability(model_id)
    if not available:
        return {"available": False, "message_fr": reason}

    space = _build_param_space(model_id, n_points=_points_for(search), param_space=param_space)
    n_grid = int(np.prod([len(v) for v in space.values()]))
    n_candidates = n_grid if search == "grid" else min(int(n_iter), n_grid)
    total_fits = n_candidates * cv_folds

    if total_fits > MAX_TOTAL_FITS:
        if search == "grid":
            message = tr("mdl.tune.grid_over_limit", n_grid=n_grid, folds=cv_folds,
                         total=total_fits, limit=MAX_TOTAL_FITS)
        else:
            message = tr("mdl.tune.random_over_limit", n=n_candidates, folds=cv_folds,
                         total=total_fits, limit=MAX_TOTAL_FITS)
        return {"available": False, "message_fr": message,
                "n_candidates": n_candidates, "total_fits": total_fits, "max_total_fits": MAX_TOTAL_FITS}

    # Durée : une estimation d'entraînement unitaire, multipliée par le nombre d'ajustements.
    single = ml_utils.estimate_training_time(session_id, model_id, "equilibre", None, cv_folds=1)
    per_fit = single.get("estimated_seconds")
    estimated = round(float(per_fit) / 2 * total_fits, 1) if per_fit else None

    return {
        "available": True,
        "search": search,
        "n_grid": n_grid,
        "n_candidates": n_candidates,
        "cv_folds": cv_folds,
        "total_fits": total_fits,
        "max_total_fits": MAX_TOTAL_FITS,
        "estimated_seconds": estimated,
        "space": _readable_space(space, model_id),
        "message_fr": tr("mdl.tune.estimate_msg", n=n_candidates, folds=cv_folds, total=total_fits),
    }


def _points_for(search: str) -> int:
    """Finesse de la grille : plus resserrée en recherche exhaustive, pour rester sous le plafond."""
    return 4 if search == "grid" else 8


def tune_model(session_id: str, model_id: str, search: str = "random", n_iter: int = 20,
               cv_folds: int = 5, param_space: dict | None = None) -> dict:
    if search not in ("grid", "random"):
        raise HTTPException(status_code=400, detail=tr("mdl.tune.unknown_search"))
    if not (3 <= cv_folds <= 10):
        raise HTTPException(status_code=400, detail=tr("mdl.tune.folds_range"))

    available, reason = _tuning_availability(model_id)
    if not available:
        raise HTTPException(status_code=400, detail=reason)

    space = _build_param_space(model_id, n_points=_points_for(search), param_space=param_space)
    n_grid = int(np.prod([len(v) for v in space.values()]))
    n_candidates = n_grid if search == "grid" else max(1, min(int(n_iter), n_grid))
    total_fits = n_candidates * cv_folds
    if total_fits > MAX_TOTAL_FITS:
        raise HTTPException(status_code=400,
                            detail=tr("mdl.tune.too_costly", total=total_fits, limit=MAX_TOTAL_FITS))

    X_train, y_train, cv, make_pipeline, scoring, scoring_label, higher, scoring_key = \
        _tuning_context(session_id, model_id, cv_folds)

    pipeline = make_pipeline(ml_utils.resolve_params(model_id, "equilibre", None))
    grid = {f"model__{name}": values for name, values in space.items()}

    if search == "grid":
        searcher = GridSearchCV(pipeline, grid, scoring=scoring, cv=cv, n_jobs=None,
                                refit=False, error_score=np.nan)
    else:
        searcher = RandomizedSearchCV(pipeline, grid, n_iter=n_candidates, scoring=scoring, cv=cv,
                                      n_jobs=None, refit=False, random_state=RANDOM_STATE,
                                      error_score=np.nan)

    try:
        searcher.fit(X_train, y_train)
    except Exception as exc:  # honnête plutôt que silencieux
        raise HTTPException(status_code=400,
                            detail=tr("mdl.tune.search_failed", error=type(exc).__name__))

    results = searcher.cv_results_
    trials = []
    for i in range(len(results["params"])):
        mean = results["mean_test_score"][i]
        if mean is None or not np.isfinite(mean):
            continue
        # scikit-learn maximise toujours : les erreurs sont stockées en négatif.
        sign = -1.0 if scoring.startswith("neg_") else 1.0
        trials.append({
            "params": {k.replace("model__", ""): _jsonable(v) for k, v in results["params"][i].items()},
            "score": float(sign * mean),
            "score_std": float(results["std_test_score"][i]),
        })
    if not trials:
        raise HTTPException(status_code=400, detail=tr("mdl.tune.no_combination"))

    trials.sort(key=lambda t: t["score"], reverse=higher)
    trials = trials[:50]
    best_params = trials[0]["params"]

    # --- Un vrai modèle entraîné avec les meilleurs réglages ---
    # On repasse par le chemin d'entraînement normal : mêmes métriques, même
    # baseline, mêmes diagnostics que n'importe quel autre modèle de la liste.
    run = ml_utils.train_model(session_id, model_id, None, dict(best_params), cv_folds)
    # Champs STOCKÉS : uniquement des codes stables (relocalisés à la lecture).
    run["preset"] = "tuned"
    run["tuning"] = {
        "search": search,                       # "grid" | "random"
        "n_candidates": n_candidates,
        "n_grid": n_grid,
        "cv_folds": cv_folds,
        "total_fits": total_fits,
        "scoring": scoring,                      # code scikit-learn
        "scoring_key": scoring_key,             # "auc" | "f1_macro" | "rmse" (clé de catalogue)
        "higher_is_better": higher,
        "best_params": best_params,
        "best_score": trials[0]["score"],
        "tuned_at": datetime.now(timezone.utc).isoformat(),
    }
    runs = ml_utils.get_runs(session_id)
    runs[run["run_id"]] = run
    set_value(session_id, "modeling_runs", runs)

    search_label = tr("mdl.tune.search_grid") if search == "grid" else tr("mdl.tune.search_random")
    return {
        "run": ml_utils.public_run(run),
        "best_params": best_params,
        "trials": trials,
        "n_trials_shown": len(trials),
        "scoring_label_fr": scoring_label,
        "higher_is_better": higher,
        "search_label_fr": search_label,
        "total_fits": total_fits,
        "message_fr": tr("mdl.tune.result_msg", search=search_label, n=n_candidates, folds=cv_folds),
    }


def _jsonable(value):
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating,)):
        return float(value)
    if isinstance(value, (np.bool_,)):
        return bool(value)
    return value


# ======================================================================
#  Suppression d'un modèle entraîné
# ======================================================================

def delete_run(session_id: str, run_id: str) -> dict:
    """Retire un modèle de la session. Les modèles figés sont supprimables :
    supprimer n'est pas modifier, et l'utilisateur reste maître de sa liste."""
    runs = ml_utils.get_runs(session_id)
    run = runs.get(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail=tr("mdl.run.not_found"))
    label = run.get("label") or tr("mdl.run.this_model")
    del runs[run_id]
    set_value(session_id, "modeling_runs", runs)
    return {
        "deleted": run_id,
        "remaining": len(runs),
        "message_fr": tr("mdl.run.deleted_msg", label=label),
    }
