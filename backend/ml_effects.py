"""
ISSEA Data Management — M6 : Effets & interprétation avancés (prompt 026).

Trois calculs pour l'étape 7 de la page Modélisation :
  - importance par permutation (tous les modèles),
  - dépendance partielle (PDP, 1 ou 2 variables),
  - valeurs de Shapley (SHAP, modèles à base d'arbres et linéaires sklearn).

Décisions méthodologiques (garde-fous ml-expert, cf. 026) :
  - L'importance mesure l'UTILITÉ PRÉDICTIVE d'une variable, pas la direction
    ni la magnitude d'un effet ; association ≠ causalité. Ces deux rappels
    sont inclus dans chaque réponse (message_fr).
  - Permutation : quand le run possède un pipeline sklearn ré-entraînable,
    on ré-ajuste une COPIE du pipeline sur 75 % du train et on mesure la
    dégradation sur les 25 % restants (pli de validation dédié — l'option la
    plus rigoureuse réalisable ici, le test restant verrouillé). Quand le
    modèle n'est pas ré-entraînable proprement (statsmodels comptage /
    asymétrique), on mesure sur le train complet avec un avertissement
    explicite (warning_fr) : les importances peuvent être flattées si le
    modèle surapprend.
  - Les permutations se font sur les colonnes BRUTES : permuter une variable
    catégorielle permute d'un coup toutes ses indicatrices one-hot — le
    regroupement par variable d'origine est donc exact par construction.
  - SHAP : regroupement one-hot par SOMME des valeurs de Shapley des
    indicatrices (valide par additivité), puis moyenne des valeurs absolues.

Tout est calculé sur le jeu d'ENTRAÎNEMENT (ou un pli interne de celui-ci) :
le jeu de test ne sert jamais ici.
"""

from __future__ import annotations

import json

import numpy as np
import pandas as pd
from fastapi import HTTPException

from backend.ml_registry import MODEL_REGISTRY
from backend.session_store import set_value

RANDOM_STATE = 42

# Deux rappels non négociables, joints à chaque réponse.
GUARDRAILS_FR = (
    "Ces mesures indiquent quelles variables aident le modèle à prédire. "
    "Elles ne donnent ni le sens ni la force d'un effet, et n'établissent "
    "pas de lien de cause à effet."
)

# Modèles sklearn pour lesquels un expliqueur SHAP existe.
_SHAP_TREE_IDS = {
    "reg_tree", "reg_random_forest", "reg_gradient_boosting", "reg_xgboost",
    "clf_tree", "clf_random_forest", "clf_gradient_boosting", "clf_xgboost", "clf_catboost",
}
_SHAP_LINEAR_IDS = {"reg_linear", "reg_ridge", "reg_lasso", "reg_elastic_net", "clf_logistic"}


# ======================================================================
#  Accès aux données et sauvegarde du run (cache des résultats)
# ======================================================================

def _train_frames(session_id: str, run: dict):
    """(X_train, y_train) restreints aux features du run, cible valide, mêmes
    règles de coercion que l'entraînement (numérique pour la régression)."""
    from backend import ml_utils
    X_train, y_train, _, _, setup = ml_utils._split_frames(session_id)
    task = MODEL_REGISTRY.get(run["model_id"], {}).get("task", setup.get("task"))
    if task == "regression":
        y_train = pd.to_numeric(y_train, errors="coerce")
    else:
        y_train = y_train.astype(str)
    mask = y_train.notna()
    X_train, y_train = X_train.loc[mask], y_train.loc[mask]
    feats = run["_features"]["all"]
    X_train = X_train[feats].copy()
    for col in run["_features"]["numeric"]:
        X_train[col] = pd.to_numeric(X_train[col], errors="coerce")
    return X_train, y_train


def _save_run(session_id: str, run: dict):
    from backend import ml_utils
    runs = ml_utils.get_runs(session_id)
    runs[run["run_id"]] = run
    set_value(session_id, "modeling_runs", runs)


# ======================================================================
#  Adaptateurs de prédiction — une interface unique pour tous les moteurs
# ======================================================================

def _predict_fn(run: dict):
    """Renvoie une fonction predict(X_brut) -> valeurs (régression) ou
    étiquettes (classification), quel que soit le moteur du modèle."""
    entry = MODEL_REGISTRY.get(run["model_id"], {})
    sub = entry.get("submodule")
    sub_list = sub if isinstance(sub, list) else [sub]

    if "count" in sub_list and "_count_kind" in run:
        from backend import ml_count
        return lambda X: ml_count._predict_mu_new(run, ml_count._transform_new(run, X))
    if "skewed_positive" in sub_list and "_skewed_kind" in run:
        from backend import ml_skewed
        return lambda X: ml_skewed._predict_new(run, X)
    pipe = run.get("_pipeline")
    if pipe is None:
        raise HTTPException(status_code=400, detail="Ce modèle entraîné ne permet pas de nouvelles prédictions.")
    return lambda X: np.asarray(pipe.predict(X))


def _proba_fn(run: dict):
    """(fonction predict_proba(X_brut) -> matrice n×K, liste des classes) — classification uniquement."""
    pipe = run.get("_pipeline")
    if pipe is None or not hasattr(pipe, "predict_proba"):
        return None, None
    model = pipe.named_steps.get("model")
    classes = [str(c) for c in getattr(model, "classes_", [])]
    return (lambda X: np.asarray(pipe.predict_proba(X))), classes


def _default_target_class(run: dict, classes: list[str], y_train: pd.Series) -> str:
    """Classe expliquée par défaut : la classe positive (binaire, définie à
    l'entraînement M2) sinon la classe la plus fréquente du train."""
    if run.get("positive_class") and str(run["positive_class"]) in classes:
        return str(run["positive_class"])
    if len(classes) == 2:
        return classes[-1]
    return str(y_train.value_counts().idxmax())


# ======================================================================
#  1) Importance par permutation
# ======================================================================

def _refit_holdout(run: dict, X_train: pd.DataFrame, y_train: pd.Series, task: str):
    """Ré-ajuste une copie du pipeline sur 75 % du train et renvoie
    (predict, X_val, y_val) pour mesurer l'importance sur un pli de
    validation dédié. None si le run n'a pas de pipeline ré-entraînable."""
    pipe = run.get("_pipeline")
    if pipe is None or not hasattr(pipe, "named_steps"):
        return None
    from sklearn.base import clone
    from sklearn.model_selection import train_test_split
    strat = y_train if task == "classification" else None
    try:
        idx_tr, idx_val = train_test_split(X_train.index, train_size=0.75,
                                           random_state=RANDOM_STATE, stratify=strat)
    except ValueError:
        idx_tr, idx_val = train_test_split(X_train.index, train_size=0.75,
                                           random_state=RANDOM_STATE)
    try:
        pipe2 = clone(pipe)
        pipe2.fit(X_train.loc[idx_tr], y_train.loc[idx_tr])
    except Exception:
        return None  # repli : mesure sur le train complet, avec avertissement
    return (lambda X: np.asarray(pipe2.predict(X))), X_train.loc[idx_val], y_train.loc[idx_val]


def permutation_importance_effect(session_id: str, run: dict, n_repeats: int = 10) -> dict:
    n_repeats = int(min(max(n_repeats, 3), 30))
    entry = MODEL_REGISTRY.get(run["model_id"], {})
    task = entry.get("task", "regression")
    X_train, y_train = _train_frames(session_id, run)

    # --- Métrique de référence, alignée sur la nature du modèle ---
    if task == "classification":
        from sklearn.metrics import balanced_accuracy_score
        metric = lambda y, p: float(balanced_accuracy_score(np.asarray(y).astype(str), np.asarray(p).astype(str)))
        higher_is_better, metric_id = True, "balanced_accuracy"
        metric_label = "baisse de la balanced accuracy quand la variable est permutée"
    elif run["model_id"] == "reg_quantile":
        metric = lambda y, p: float(np.mean(np.abs(np.asarray(y, float) - np.asarray(p, float))))
        higher_is_better, metric_id = False, "mae"
        metric_label = "hausse de la MAE quand la variable est permutée"
    else:
        metric = lambda y, p: float(np.sqrt(np.mean((np.asarray(y, float) - np.asarray(p, float)) ** 2)))
        higher_is_better, metric_id = False, "rmse"
        metric_label = "hausse du RMSE quand la variable est permutée"

    # --- Où mesurer : pli de validation dédié si possible, sinon train + avertissement ---
    warning_fr = None
    held = _refit_holdout(run, X_train, y_train, task)
    if held is not None:
        predict, X_eval, y_eval = held
        evaluation_fr = ("Mesurée sur un pli de validation dédié : une copie du modèle est ré-entraînée "
                         "sur 75 % du jeu d'entraînement, puis chaque variable est permutée sur les 25 % restants. "
                         "Le jeu de test n'est jamais utilisé.")
    else:
        predict = _predict_fn(run)
        X_eval, y_eval = X_train, y_train
        evaluation_fr = "Mesurée sur le jeu d'entraînement complet, avec le modèle déjà ajusté."
        warning_fr = ("Ce modèle ne peut pas être ré-ajusté sur un pli interne : l'importance est mesurée "
                      "sur les données qui ont servi à l'entraîner. Si le modèle surapprend, ces importances "
                      "peuvent être un peu flattées.")

    # Borne de coût : au plus 2000 observations pour l'évaluation.
    rng = np.random.default_rng(RANDOM_STATE)
    if len(X_eval) > 2000:
        pick = rng.choice(len(X_eval), size=2000, replace=False)
        X_eval = X_eval.iloc[np.sort(pick)]
        y_eval = y_eval.iloc[np.sort(pick)]
    X_eval = X_eval.reset_index(drop=True)
    y_eval = y_eval.reset_index(drop=True)

    base = metric(y_eval, predict(X_eval))
    items = []
    for col in X_eval.columns:
        diffs = []
        for _ in range(n_repeats):
            Xp = X_eval.copy()
            Xp[col] = rng.permutation(Xp[col].values)
            score = metric(y_eval, predict(Xp))
            diffs.append((base - score) if higher_is_better else (score - base))
        diffs = np.asarray(diffs, dtype=float)
        items.append({
            "variable": str(col),
            "importance_mean": float(diffs.mean()),
            "importance_std": float(diffs.std()),
        })
    items.sort(key=lambda r: r["importance_mean"], reverse=True)

    return {
        "kind": "permutation_importance",
        "metric": metric_id,
        "metric_label_fr": metric_label,
        "baseline_score": base,
        "n_repeats": n_repeats,
        "n_eval": int(len(X_eval)),
        "evaluation_fr": evaluation_fr,
        "warning_fr": warning_fr,
        "items": items,
        "message_fr": ("Chaque variable est mélangée aléatoirement (ses valeurs sont permutées entre les "
                       "observations) : plus la performance se dégrade, plus le modèle s'appuyait sur elle. "
                       "Les variables catégorielles sont permutées en bloc (toutes leurs modalités ensemble). "
                       + GUARDRAILS_FR),
    }


# ======================================================================
#  2) Dépendance partielle (PDP) — 1 ou 2 variables
# ======================================================================

def _pdp_predictor(run: dict, y_train: pd.Series, target_class: str | None):
    """Fonction 'valeur moyenne prédite' + libellé + classe expliquée éventuelle."""
    entry = MODEL_REGISTRY.get(run["model_id"], {})
    if entry.get("task") == "classification":
        proba, classes = _proba_fn(run)
        if proba is None or not classes:
            raise HTTPException(status_code=400, detail="Ce modèle n'expose pas de probabilités : la dépendance partielle n'est pas disponible.")
        tclass = str(target_class) if target_class else _default_target_class(run, classes, y_train)
        if tclass not in classes:
            raise HTTPException(status_code=400, detail=f"Modalité inconnue de la cible : « {tclass} ».")
        j = classes.index(tclass)
        return (lambda X: float(np.mean(proba(X)[:, j]))), f"Probabilité moyenne prédite de « {tclass} »", tclass, classes
    predict = _predict_fn(run)
    return (lambda X: float(np.mean(np.asarray(predict(X), dtype=float)))), "Prédiction moyenne", None, None


def _grid_for(X: pd.DataFrame, feature: str, categorical: list[str], n_points: int):
    if feature in categorical:
        vals = X[feature].astype(str).value_counts().index.tolist()[:12]
        return vals, True
    x = pd.to_numeric(X[feature], errors="coerce").dropna()
    if x.nunique() <= n_points:
        return sorted(float(v) for v in x.unique()), False
    qs = np.linspace(0.02, 0.98, n_points)
    return sorted(float(v) for v in np.unique(np.quantile(x, qs))), False


def pdp_effect(session_id: str, run: dict, features: list[str], target_class: str | None = None) -> dict:
    if not features or len(features) > 2:
        raise HTTPException(status_code=400, detail="Choisissez une ou deux variables pour la dépendance partielle.")
    all_feats = run["_features"]["all"]
    for f in features:
        if f not in all_feats:
            raise HTTPException(status_code=400, detail=f"La variable « {f} » ne fait pas partie du modèle.")

    X_train, y_train = _train_frames(session_id, run)
    mean_pred, y_label_fr, tclass, classes = _pdp_predictor(run, y_train, target_class)
    categorical = run["_features"]["categorical"]

    # Échantillon de fond : au plus 300 observations du train (coût maîtrisé).
    rng = np.random.default_rng(RANDOM_STATE)
    if len(X_train) > 300:
        pick = np.sort(rng.choice(len(X_train), size=300, replace=False))
        X_bg = X_train.iloc[pick].reset_index(drop=True)
    else:
        X_bg = X_train.reset_index(drop=True)

    common = {
        "kind": "pdp",
        "features": features,
        "target_class": tclass,
        "classes": classes,
        "y_label_fr": y_label_fr,
        "n_background": int(len(X_bg)),
        "message_fr": ("La courbe montre la prédiction moyenne du modèle quand on fixe la variable à chaque "
                       "valeur de la grille, toutes les autres variables restant telles qu'observées. "
                       "C'est une description du MODÈLE, pas des données. " + GUARDRAILS_FR),
    }

    if len(features) == 1:
        f = features[0]
        grid, is_cat = _grid_for(X_bg, f, categorical, n_points=20)
        points = []
        for g in grid:
            Xg = X_bg.copy()
            Xg[f] = g
            points.append({"x": g, "y": mean_pred(Xg)})
        return {**common, "plot_kind": "bars" if is_cat else "line", "points": points}

    f1, f2 = features
    grid1, cat1 = _grid_for(X_bg, f1, categorical, n_points=10)
    grid2, cat2 = _grid_for(X_bg, f2, categorical, n_points=10)
    points = []
    for g1 in grid1:
        Xg1 = X_bg.copy()
        Xg1[f1] = g1
        for g2 in grid2:
            Xg = Xg1.copy()
            Xg[f2] = g2
            points.append({"x": g1, "y": g2, "value": mean_pred(Xg)})
    return {**common, "plot_kind": "heatmap",
            "x_is_categorical": cat1, "y_is_categorical": cat2,
            "x_values": grid1, "y_values": grid2, "points": points}


# ======================================================================
#  3) Valeurs de Shapley (SHAP)
# ======================================================================

def _shap_unavailable_message(run: dict) -> str | None:
    """None si SHAP est disponible, sinon un message poli et honnête."""
    mid = run["model_id"]
    if mid in _SHAP_TREE_IDS or mid in _SHAP_LINEAR_IDS:
        return None if run.get("_pipeline") is not None else \
            "Expliqueur non disponible pour ce modèle : utilisez l'importance par permutation."
    entry = MODEL_REGISTRY.get(mid, {})
    if entry.get("engine") == "statsmodels":
        return ("Les valeurs de Shapley ne sont pas proposées pour ce modèle économétrique : ses "
                "coefficients (et, selon le modèle, ses effets marginaux, RRR ou IRR) sont déjà "
                "directement interprétables. L'importance par permutation reste disponible ci-dessus.")
    return ("Expliqueur SHAP non disponible pour ce modèle (il n'est ni à base d'arbres, ni linéaire) : "
            "utilisez l'importance par permutation, qui fonctionne pour tous les modèles.")


def _orig_variable_map(preprocessor) -> list[str]:
    """Pour chaque colonne transformée (dans l'ordre), la variable brute d'origine
    — les indicatrices one-hot pointent vers leur variable catégorielle."""
    mapping = []
    for name, trans, cols in preprocessor.transformers_:
        if name == "remainder" or trans == "drop":
            continue
        onehot = getattr(trans, "named_steps", {}).get("onehot") if hasattr(trans, "named_steps") else None
        if onehot is not None:
            drop_one = 1 if getattr(onehot, "drop", None) is not None else 0
            for col, cats in zip(cols, onehot.categories_):
                mapping.extend([str(col)] * max(len(cats) - drop_one, 0))
        else:
            mapping.extend([str(c) for c in cols])
    return mapping


def _unwrap_estimator(model):
    """Déballe UNIQUEMENT les enveloppes maison (MetaClassifier, LDA équilibré) :
    les ensembles sklearn (forêt…) ont aussi un attribut estimator_ (le modèle
    de base NON ajusté) qu'il ne faut surtout pas déballer."""
    if type(model).__name__ in ("MetaClassifier", "_LDAUniformPriors"):
        inner = getattr(model, "estimator_", None)
        if inner is not None:
            return inner
    return model


def _normalize_shap_values(sv, n_features: int, class_idx: int | None):
    """SHAP renvoie, selon la version et le modèle : un tableau 2D, une liste de
    tableaux (un par classe) ou un tableau 3D (n, features, classes). On
    normalise vers un tableau 2D (n, features)."""
    if isinstance(sv, list):
        if len(sv) == 1:
            return np.asarray(sv[0])
        return np.asarray(sv[class_idx if class_idx is not None else -1])
    sv = np.asarray(sv)
    if sv.ndim == 3:
        return sv[:, :, class_idx if class_idx is not None else -1]
    return sv


def shap_effect(session_id: str, run: dict, max_samples: int = 500,
                target_class: str | None = None) -> dict:
    reason = _shap_unavailable_message(run)
    if reason:
        return {"kind": "shap", "available": False, "message_fr": reason}

    try:
        import shap  # import paresseux
    except ImportError:
        raise HTTPException(status_code=400,
                            detail="Le paquet « shap » n'est pas installé sur le serveur. "
                                   "Installez-le (pip install shap) puis relancez le backend.")

    max_samples = int(min(max(max_samples, 50), 2000))
    entry = MODEL_REGISTRY.get(run["model_id"], {})
    task = entry.get("task", "regression")
    X_train, y_train = _train_frames(session_id, run)

    rng = np.random.default_rng(RANDOM_STATE)
    if len(X_train) > max_samples:
        pick = np.sort(rng.choice(len(X_train), size=max_samples, replace=False))
        X_raw = X_train.iloc[pick].reset_index(drop=True)
    else:
        X_raw = X_train.reset_index(drop=True)

    pipe = run["_pipeline"]
    pre = pipe.named_steps["preprocessor"]
    Xt = np.asarray(pre.transform(X_raw), dtype=float)
    orig_map = _orig_variable_map(pre)
    if len(orig_map) != Xt.shape[1]:  # garde-fou : jamais d'attribution fausse
        return {"kind": "shap", "available": False,
                "message_fr": ("Le regroupement des indicatrices par variable d'origine n'a pas pu être établi "
                               "pour ce modèle : utilisez l'importance par permutation.")}

    wrapper = pipe.named_steps["model"]
    model = _unwrap_estimator(wrapper)

    # --- Classe expliquée (classification) ---
    tclass, classes, class_idx = None, None, None
    if task == "classification":
        classes = [str(c) for c in getattr(wrapper, "classes_", [])]
        tclass = str(target_class) if target_class else _default_target_class(run, classes, y_train)
        if tclass not in classes:
            raise HTTPException(status_code=400, detail=f"Modalité inconnue de la cible : « {tclass} ».")
        class_idx = classes.index(tclass)

    # --- Expliqueur ---
    try:
        if run["model_id"] in _SHAP_TREE_IDS:
            explainer = shap.TreeExplainer(model)
            sv_raw = explainer.shap_values(Xt)
        else:
            explainer = shap.LinearExplainer(model, Xt)
            sv_raw = explainer.shap_values(Xt)
    except Exception as e:  # honnête plutôt que silencieux
        return {"kind": "shap", "available": False,
                "message_fr": ("Le calcul SHAP a échoué sur ce modèle (" + type(e).__name__ + ") : "
                               "utilisez l'importance par permutation.")}

    sv = _normalize_shap_values(sv_raw, Xt.shape[1], class_idx)
    # Sortie unique en binaire (gradient boosting, XGBoost) : elle explique la
    # 2e classe de classes_ — on aligne le signe si l'utilisateur en veut une autre.
    if task == "classification" and not isinstance(sv_raw, list) and np.asarray(sv_raw).ndim == 2 \
            and classes and len(classes) == 2 and class_idx == 0:
        sv = -sv

    # --- Regroupement one-hot : somme des SHAP par variable d'origine ---
    variables = list(dict.fromkeys(orig_map))  # ordre d'apparition, sans doublon
    grouped = np.zeros((sv.shape[0], len(variables)), dtype=float)
    col_of = {v: i for i, v in enumerate(variables)}
    for j, orig in enumerate(orig_map):
        grouped[:, col_of[orig]] += sv[:, j]

    importance = np.mean(np.abs(grouped), axis=0)
    order = np.argsort(-importance)
    global_importance = [{"variable": variables[i], "mean_abs_shap": float(importance[i])} for i in order]

    # --- Beeswarm simplifié : top 10 variables, points plafonnés ---
    top = [variables[i] for i in order[: min(10, len(variables))]]
    cap_per_var = 120
    n = grouped.shape[0]
    keep_idx = np.linspace(0, n - 1, min(cap_per_var, n)).astype(int)
    categorical = set(run["_features"]["categorical"])
    points = []
    for var in top:
        gi = col_of[var]
        raw = X_raw[var]
        if var in categorical:
            codes = pd.Categorical(raw.astype(str)).codes.astype(float)
            k = max(float(np.nanmax(codes)), 1.0)
            norm = codes / k
            labels = raw.astype(str).values
        else:
            vals = pd.to_numeric(raw, errors="coerce").astype(float).values
            lo, hi = np.nanmin(vals), np.nanmax(vals)
            norm = (vals - lo) / (hi - lo) if hi > lo else np.full_like(vals, 0.5)
            labels = [f"{v:.4g}" if np.isfinite(v) else "n. d." for v in vals]
        for i in keep_idx:
            v = norm[i]
            points.append({
                "variable": var,
                "shap": float(grouped[i, gi]),
                "value_norm": float(v) if np.isfinite(v) else 0.5,
                "value_label": str(labels[i]),
            })

    return {
        "kind": "shap",
        "available": True,
        "explainer": "tree" if run["model_id"] in _SHAP_TREE_IDS else "linear",
        "target_class": tclass,
        "classes": classes,
        "n_samples": int(len(X_raw)),
        "global_importance": global_importance,
        "beeswarm": {"variables": top, "points": points},
        "message_fr": ("Pour chaque observation, la valeur de Shapley d'une variable mesure sa contribution "
                       "à la prédiction, par rapport à la prédiction moyenne. L'importance globale est la "
                       "moyenne des contributions en valeur absolue (indicatrices one-hot regroupées par "
                       "variable d'origine). " + GUARDRAILS_FR),
    }


# ======================================================================
#  Point d'entrée + cache par (run, kind, paramètres)
# ======================================================================

def compute_effects(session_id: str, run_id: str, kind: str,
                    features: list[str] | None = None,
                    target_class: str | None = None,
                    max_samples: int = 500,
                    n_repeats: int = 10) -> dict:
    from backend import ml_utils
    run = ml_utils.get_run(session_id, run_id)

    if kind == "permutation_importance":
        options = {"n_repeats": int(min(max(n_repeats, 3), 30))}
    elif kind == "pdp":
        options = {"features": list(features or []), "target_class": target_class}
    elif kind == "shap":
        options = {"max_samples": int(min(max(max_samples, 50), 2000)), "target_class": target_class}
    else:
        raise HTTPException(status_code=400, detail=f"Type de calcul inconnu : {kind}.")

    key = kind + "|" + json.dumps(options, sort_keys=True, ensure_ascii=False, default=str)
    cache = run.setdefault("_effects_cache", {})
    if key in cache:
        return {**cache[key], "cached": True}

    if kind == "permutation_importance":
        result = permutation_importance_effect(session_id, run, **options)
    elif kind == "pdp":
        result = pdp_effect(session_id, run, options["features"], options["target_class"])
    else:
        result = shap_effect(session_id, run, options["max_samples"], options["target_class"])

    cache[key] = result

    # Résumé public pour le rapport exporté (jamais de calcul implicite à l'export).
    summary = run.get("effects_summary") or {}
    if kind == "permutation_importance":
        summary["permutation"] = {
            "metric_label_fr": result["metric_label_fr"],
            "evaluation_fr": result["evaluation_fr"],
            "warning_fr": result.get("warning_fr"),
            "items": result["items"][:15],
        }
    elif kind == "shap" and result.get("available"):
        summary["shap"] = {
            "target_class": result.get("target_class"),
            "n_samples": result.get("n_samples"),
            "items": result["global_importance"][:15],
        }
    run["effects_summary"] = summary
    _save_run(session_id, run)
    return result


# ======================================================================
#  Bloc HTML pour le rapport exporté (uniquement si déjà calculé)
# ======================================================================

def effects_report_html(run: dict) -> str:
    summary = run.get("effects_summary") or {}
    if not summary:
        return ""
    parts = ["<h2>Importance des variables (étape 7)</h2>",
             "<p class='note'>Ces mesures indiquent quelles variables aident le modèle à prédire. "
             "Elles ne donnent ni le sens ni la force d'un effet, et n'établissent pas de lien de "
             "cause à effet.</p>"]
    perm = summary.get("permutation")
    if perm:
        rows = "".join(
            f"<tr><td>{r['variable']}</td><td class='num'>{r['importance_mean']:.4g}</td>"
            f"<td class='num'>± {r['importance_std']:.3g}</td></tr>"
            for r in perm["items"]
        )
        note = perm["evaluation_fr"] + ((" " + perm["warning_fr"]) if perm.get("warning_fr") else "")
        parts.append(
            "<h3>Importance par permutation</h3>"
            f"<table><tr><th>Variable</th><th>Importance ({perm['metric_label_fr']})</th><th>Écart-type</th></tr>{rows}</table>"
            f"<p class='note'>{note}</p>"
        )
    sh = summary.get("shap")
    if sh:
        rows = "".join(
            f"<tr><td>{r['variable']}</td><td class='num'>{r['mean_abs_shap']:.4g}</td></tr>"
            for r in sh["items"]
        )
        extra = f" · classe expliquée : {sh['target_class']}" if sh.get("target_class") else ""
        parts.append(
            "<h3>Importance globale SHAP (moyenne des |valeurs de Shapley|)</h3>"
            f"<table><tr><th>Variable</th><th>Importance</th></tr>{rows}</table>"
            f"<p class='note'>Calculée sur {sh['n_samples']} observations du jeu d'entraînement{extra} ; "
            "indicatrices one-hot regroupées par variable d'origine.</p>"
        )
    return "".join(parts)
