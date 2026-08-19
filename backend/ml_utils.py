"""
ISSEA Data Management — Utilitaires de modélisation (page Modélisation).

Séparé de stats_utils.py (réservé au descriptif) — règle 019 §2.

Décision méthodologique (garde-fou 019 imposé, journal §4) :
la modélisation part des données TRAITÉES de la session (« processed_data »,
comme la page Multivariée) et TOUTES les transformations (imputation,
standardisation, encodage one-hot) vivent DANS un Pipeline scikit-learn,
ajusté uniquement sur le train — jamais avant la séparation (anti-fuite).
On n'utilise volontairement PAS la version « analysis-ready » ici : elle
standardise et encode l'ensemble du jeu de données d'un bloc, ce qui ferait
fuiter de l'information du test vers l'entraînement.
"""

from __future__ import annotations

import io
import uuid
from datetime import datetime, timezone

import numpy as np
import pandas as pd
from fastapi import HTTPException

from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler, PolynomialFeatures
from sklearn.model_selection import KFold, cross_validate, cross_val_predict, train_test_split
from sklearn.linear_model import LinearRegression, Ridge, Lasso, ElasticNet
from sklearn.tree import DecisionTreeRegressor
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor
from sklearn.svm import SVR
from sklearn.neural_network import MLPRegressor

from backend.constants import DEFAULTS
from backend.ml_registry import MODEL_REGISTRY, PRECHECK_LABELS
from backend.session_store import get_value, set_value

RANDOM_STATE = DEFAULTS.get("RANDOM_STATE", 42)


# ======================================================================
#  Accès aux données de la session
# ======================================================================

def get_modeling_df(session_id: str) -> pd.DataFrame:
    """DataFrame traité de la session (même source que la page Multivariée)."""
    df = get_value(session_id, "processed_data")
    if df is None:
        raise HTTPException(status_code=404, detail="Session ou données introuvables. Importez d'abord un fichier au Prétraitement.")
    return df


def get_setup(session_id: str) -> dict:
    setup = get_value(session_id, "modeling_setup")
    if not setup:
        raise HTTPException(status_code=400, detail="Aucune configuration : préparez d'abord les données à l'étape 1.")
    return setup


def get_runs(session_id: str) -> dict:
    return get_value(session_id, "modeling_runs") or {}


def get_run(session_id: str, run_id: str) -> dict:
    run = get_runs(session_id).get(run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Modèle entraîné introuvable pour cette session.")
    return run


def _split_frames(session_id: str):
    """(X_train, y_train, X_test, y_test, setup) à partir des indices stockés."""
    setup = get_setup(session_id)
    df = get_modeling_df(session_id)
    target, features = setup["target"], setup["features"]

    missing_cols = [c for c in [target, *features] if c not in df.columns]
    if missing_cols:
        raise HTTPException(
            status_code=400,
            detail="Colonnes absentes des données actuelles : " + ", ".join(missing_cols)
            + ". Refaites la préparation des données (étape 1).",
        )

    train_idx = [i for i in setup["train_idx"] if i in df.index]
    test_idx = [i for i in setup["test_idx"] if i in df.index]
    X_train = df.loc[train_idx, features]
    X_test = df.loc[test_idx, features]

    # La cible n'est convertie en nombre que pour la régression. En classification
    # on garde les étiquettes telles quelles (texte ou catégories), pour que
    # « 0/1 », « oui/non » ou « faible/moyen/élevé » restent lisibles partout.
    if setup.get("task") == "regression":
        y_train = pd.to_numeric(df.loc[train_idx, target], errors="coerce")
        y_test = pd.to_numeric(df.loc[test_idx, target], errors="coerce")
    else:
        y_train = df.loc[train_idx, target].astype("object")
        y_test = df.loc[test_idx, target].astype("object")
    return X_train, y_train, X_test, y_test, setup


def _feature_types(X: pd.DataFrame):
    """Sépare explicatives numériques / catégorielles (bool et texte → catégorielles)."""
    numeric, categorical = [], []
    for col in X.columns:
        s = X[col]
        if pd.api.types.is_bool_dtype(s):
            categorical.append(col)
        elif pd.api.types.is_numeric_dtype(s):
            numeric.append(col)
        else:
            categorical.append(col)
    return numeric, categorical


# ======================================================================
#  Fabrique de pipelines (anti-fuite : tout le prétraitement DANS le pipeline)
# ======================================================================

def _make_estimator(model_id: str, params: dict):
    p = dict(params or {})
    if model_id == "reg_linear":
        return LinearRegression()
    if model_id == "reg_polynomial":
        return LinearRegression()  # PolynomialFeatures ajouté dans build_pipeline
    if model_id == "reg_ridge":
        return Ridge(alpha=float(p.get("alpha", 1.0)), random_state=RANDOM_STATE)
    if model_id == "reg_lasso":
        return Lasso(alpha=float(p.get("alpha", 0.1)), max_iter=int(p.get("max_iter", 5000)),
                     random_state=RANDOM_STATE)
    if model_id == "reg_elastic_net":
        return ElasticNet(alpha=float(p.get("alpha", 0.1)), l1_ratio=float(p.get("l1_ratio", 0.5)),
                          max_iter=int(p.get("max_iter", 5000)), random_state=RANDOM_STATE)
    if model_id == "reg_tree":
        return DecisionTreeRegressor(max_depth=int(p.get("max_depth", 6)),
                                     min_samples_leaf=int(p.get("min_samples_leaf", 5)),
                                     random_state=RANDOM_STATE)
    if model_id == "reg_random_forest":
        return RandomForestRegressor(n_estimators=int(p.get("n_estimators", 300)),
                                     max_depth=int(p.get("max_depth", 12)),
                                     min_samples_leaf=int(p.get("min_samples_leaf", 2)),
                                     random_state=RANDOM_STATE, n_jobs=-1)
    if model_id == "reg_gradient_boosting":
        return GradientBoostingRegressor(n_estimators=int(p.get("n_estimators", 300)),
                                         learning_rate=float(p.get("learning_rate", 0.05)),
                                         max_depth=int(p.get("max_depth", 3)),
                                         random_state=RANDOM_STATE)
    if model_id == "reg_xgboost":
        try:
            from xgboost import XGBRegressor  # import paresseux
        except ImportError:
            raise HTTPException(
                status_code=400,
                detail="Le paquet « xgboost » n'est pas installé sur le serveur. "
                       "Installez-le (pip install xgboost) puis relancez le backend.",
            )
        return XGBRegressor(n_estimators=int(p.get("n_estimators", 300)),
                            learning_rate=float(p.get("learning_rate", 0.05)),
                            max_depth=int(p.get("max_depth", 4)),
                            subsample=float(p.get("subsample", 0.9)),
                            random_state=RANDOM_STATE, n_jobs=-1, verbosity=0)
    if model_id == "reg_svr":
        return SVR(C=float(p.get("C", 1.0)), epsilon=float(p.get("epsilon", 0.1)),
                   kernel=str(p.get("kernel", "rbf")))
    if model_id == "reg_mlp":
        size = int(p.get("hidden_layer_size", 64))
        layers = int(p.get("n_hidden_layers", 1))
        return MLPRegressor(hidden_layer_sizes=(size,) * layers,
                            alpha=float(p.get("alpha", 0.001)),
                            max_iter=int(p.get("max_iter", 500)),
                            random_state=RANDOM_STATE)
    raise HTTPException(status_code=400, detail=f"Modèle inconnu ou non branché : {model_id}")


def build_pipeline(model_id: str, params: dict, numeric_cols: list[str], categorical_cols: list[str]) -> Pipeline:
    """Pipeline complet : imputation + standardisation (num) / imputation + one-hot (cat) → estimateur."""
    transformers = []
    if numeric_cols:
        transformers.append((
            "num",
            Pipeline([
                ("imputer", SimpleImputer(strategy="median")),
                ("scaler", StandardScaler()),
            ]),
            numeric_cols,
        ))
    if categorical_cols:
        transformers.append((
            "cat",
            Pipeline([
                ("imputer", SimpleImputer(strategy="most_frequent")),
                ("onehot", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
            ]),
            categorical_cols,
        ))
    pre = ColumnTransformer(transformers, remainder="drop", verbose_feature_names_out=False)

    steps = [("preprocessor", pre)]
    if model_id == "reg_polynomial":
        degree = int((params or {}).get("degree", 2))
        steps.append(("poly", PolynomialFeatures(degree=degree, include_bias=False)))
    steps.append(("model", _make_estimator(model_id, params)))
    return Pipeline(steps)


def resolve_params(model_id: str, preset: str | None, params: dict | None) -> dict:
    """Paramètres effectifs = préréglage du registre, éventuellement surchargé."""
    entry = MODEL_REGISTRY.get(model_id)
    if entry is None:
        raise HTTPException(status_code=400, detail=f"Modèle inconnu : {model_id}")
    presets = entry["hyperparams"].get("presets", {})
    effective = dict(presets.get(preset or "equilibre", presets.get("equilibre", {})))
    if params:
        effective.update(params)
    return effective


# ======================================================================
#  Contrôles préalables (sur le TRAIN uniquement — jamais le test)
# ======================================================================

def _check(check_id, status, message_fr, details=None):
    return {
        "id": check_id,
        "label_fr": PRECHECK_LABELS.get(check_id, check_id),
        "status": status,          # "ok" | "warning" | "error"
        "message_fr": message_fr,
        "details": details or {},
    }


def run_prechecks(session_id: str, model_id: str) -> list[dict]:
    entry = MODEL_REGISTRY.get(model_id)
    if entry is None:
        raise HTTPException(status_code=400, detail=f"Modèle inconnu : {model_id}")
    X_train, y_train, _, _, setup = _split_frames(session_id)
    wanted = entry.get("prechecks", [])
    results = []

    n, p = len(X_train), max(len(X_train.columns), 1)

    if "sample_size" in wanted:
        ratio = n / p
        if n < 10 * p:
            status, msg = "warning", (
                f"{n} observations pour {p} variables (ratio {ratio:.0f}). "
                "En dessous de 10 observations par variable, les estimations deviennent instables."
            )
        else:
            status, msg = "ok", f"{n} observations d'entraînement pour {p} variables (ratio {ratio:.0f}) : suffisant."
        results.append(_check("sample_size", status, msg, {"n": n, "p": p, "ratio": round(ratio, 1)}))

    if "missing_values" in wanted:
        miss = (X_train.isna().mean() * 100).round(1)
        worst = miss.sort_values(ascending=False)
        per_var = [{"variable": str(k), "missing_pct": float(v)} for k, v in worst.items() if v > 0]
        max_pct = float(worst.iloc[0]) if len(worst) else 0.0
        if max_pct > 30:
            status = "warning"
            msg = (f"Jusqu'à {max_pct:.0f} % de valeurs manquantes sur certaines variables. "
                   "Elles seront imputées automatiquement (médiane / mode), mais un traitement au Prétraitement serait préférable.")
        elif max_pct > 0:
            status, msg = "ok", "Quelques valeurs manquantes : elles seront imputées automatiquement dans le pipeline."
        else:
            status, msg = "ok", "Aucune valeur manquante dans les variables retenues."
        results.append(_check("missing_values", status, msg, {"per_variable": per_var}))

    if "target_distribution" in wanted:
        y = y_train.dropna()
        skew = float(y.skew()) if len(y) > 2 else 0.0
        counts, edges = np.histogram(y, bins=min(20, max(5, int(np.sqrt(len(y))))))
        hist = [
            {"bin": f"{edges[i]:.3g} – {edges[i+1]:.3g}", "count": int(counts[i])}
            for i in range(len(counts))
        ]
        is_count_like = bool(
            pd.api.types.is_integer_dtype(y_train.dropna().convert_dtypes())
            and y.min() >= 0 and y.nunique() <= max(30, int(0.05 * len(y)))
        )
        if is_count_like:
            status = "warning"
            msg = ("La cible ressemble à un comptage (entiers positifs, peu de valeurs distinctes) : "
                   "envisagez le sous-module « Comptage » (Poisson, binomiale négative) quand il sera disponible.")
        elif abs(skew) > 2:
            status = "warning"
            msg = (f"La cible est très asymétrique (asymétrie = {skew:.2f}) : "
                   "envisagez le sous-module « Positive asymétrique » ou une transformation (log) au Prétraitement.")
        else:
            status = "ok"
            msg = f"Distribution de la cible sans anomalie majeure (asymétrie = {skew:.2f})."
        results.append(_check("target_distribution", status, msg, {
            "histogram": hist,
            "skewness": round(skew, 3),
            "min": float(y.min()) if len(y) else None,
            "max": float(y.max()) if len(y) else None,
        }))

    if "vif" in wanted:
        numeric, _ = _feature_types(X_train)
        vif_rows, status, msg = [], "ok", "Pas de multicolinéarité préoccupante entre les explicatives numériques."
        if len(numeric) >= 2:
            try:
                import statsmodels.api as sm
                from statsmodels.stats.outliers_influence import variance_inflation_factor
                sub = X_train[numeric].apply(pd.to_numeric, errors="coerce")
                sub = sub.dropna()
                sub = sub.loc[:, sub.std(numeric_only=True) > 0]
                cols = list(sub.columns)[:30]  # borne de sécurité
                if len(cols) >= 2 and len(sub) > len(cols) + 2:
                    mat = sm.add_constant(sub[cols].astype(float), has_constant="add")
                    for i, col in enumerate(cols, start=1):
                        v = float(variance_inflation_factor(mat.values, i))
                        level = "fort" if v > 10 else ("attention" if v > 5 else "ok")
                        vif_rows.append({"variable": col, "vif": round(v, 2), "level": level})
                    worst = max((r["vif"] for r in vif_rows), default=0)
                    if worst > 10:
                        status, msg = "warning", ("VIF > 10 sur au moins une variable : multicolinéarité forte. "
                                                  "Les coefficients d'un modèle linéaire deviennent instables ; Ridge ou Elastic Net y sont robustes.")
                    elif worst > 5:
                        status, msg = "warning", "VIF entre 5 et 10 sur certaines variables : multicolinéarité à surveiller."
            except Exception:
                msg = "Le VIF n'a pas pu être calculé sur ces données (variables insuffisantes ou dégénérées)."
        else:
            msg = "Moins de deux explicatives numériques : le VIF ne s'applique pas."
        results.append(_check("vif", status, msg, {"per_variable": vif_rows,
                                                   "thresholds": {"attention": 5, "fort": 10}}))

    if "near_zero_variance" in wanted:
        flagged = []
        for col in X_train.columns:
            s = X_train[col].dropna()
            if len(s) == 0:
                continue
            top_share = s.value_counts(normalize=True).iloc[0]
            if s.nunique() <= 1 or top_share > 0.98:
                flagged.append({"variable": str(col), "dominant_share_pct": round(float(top_share) * 100, 1)})
        if flagged:
            status, msg = "warning", ("Certaines variables sont quasi constantes : elles n'apportent presque "
                                      "aucune information et peuvent être retirées.")
        else:
            status, msg = "ok", "Aucune variable quasi constante parmi les explicatives."
        results.append(_check("near_zero_variance", status, msg, {"per_variable": flagged}))

    # --- Prechecks spécifiques classification (effectifs par classe, séparation parfaite) ---
    if any(c in wanted for c in ("class_counts", "separation")):
        from backend import ml_classification  # import paresseux : évite la boucle d'import
        results.extend(ml_classification.classification_prechecks(wanted, X_train, y_train))

    # --- Prechecks spécifiques comptage (Poisson, binomiale négative, inflation de zéros) ---
    if any(c in wanted for c in ("count_target", "overdispersion", "zero_share")):
        from backend import ml_count  # import paresseux : évite la boucle d'import
        results.extend(ml_count.count_prechecks(wanted, X_train, y_train))

    # --- Prechecks spécifiques positive asymétrique (Gamma, log-linéaire, Tweedie, quantile) ---
    if any(c in wanted for c in ("positive_target", "target_shape")):
        from backend import ml_skewed  # import paresseux : évite la boucle d'import
        results.extend(ml_skewed.skewed_prechecks(wanted, X_train, y_train))

    return results


# ======================================================================
#  Entraînement (CV sur le train, baseline automatique, jamais le test)
# ======================================================================

_SCORING = {
    "rmse": "neg_root_mean_squared_error",
    "mae": "neg_mean_absolute_error",
    "r2": "r2",
}


def _cv_metrics_and_oof(pipeline: Pipeline, X, y, cv_folds: int):
    """Métriques de validation croisée (moyenne ± écart-type) + prédictions out-of-fold."""
    kf = KFold(n_splits=cv_folds, shuffle=True, random_state=RANDOM_STATE)
    scores = cross_validate(pipeline, X, y, cv=kf, scoring=_SCORING, n_jobs=None)
    metrics = {}
    for key, scorer in _SCORING.items():
        vals = scores[f"test_{key}"]
        sign = -1.0 if scorer.startswith("neg_") else 1.0
        metrics[key] = {"mean": float(sign * np.mean(vals)), "std": float(np.std(vals))}
    oof = cross_val_predict(pipeline, X, y, cv=kf, n_jobs=None)
    return metrics, np.asarray(oof, dtype=float)


def _feature_names_out(fitted_pipeline: Pipeline) -> list[str]:
    names = fitted_pipeline.named_steps["preprocessor"].get_feature_names_out()
    if "poly" in fitted_pipeline.named_steps:
        names = fitted_pipeline.named_steps["poly"].get_feature_names_out(names)
    return [str(n) for n in names]


def _linear_coefficients(fitted_pipeline: Pipeline) -> list[dict] | None:
    model = fitted_pipeline.named_steps["model"]
    coef = getattr(model, "coef_", None)
    if coef is None:
        return None
    coef = np.ravel(coef)
    names = _feature_names_out(fitted_pipeline)
    rows = [{"variable": n, "coefficient": float(c)} for n, c in zip(names, coef)]
    intercept = getattr(model, "intercept_", None)
    if intercept is not None:
        rows.insert(0, {"variable": "(constante)", "coefficient": float(np.ravel([intercept])[0])})
    return rows


def _ols_summary(fitted_pipeline: Pipeline, X_train, y_train) -> dict | None:
    """Résumé statsmodels OLS (coefs, erreurs-types, p-values…) — reg_linear uniquement."""
    try:
        import statsmodels.api as sm
        Xt = fitted_pipeline.named_steps["preprocessor"].transform(X_train)
        names = _feature_names_out(fitted_pipeline)
        Xt = pd.DataFrame(np.asarray(Xt, dtype=float), columns=names)
        # Colonnes dégénérées (variance nulle) → retirées pour éviter une matrice singulière
        keep = [c for c in Xt.columns if Xt[c].std() > 0]
        Xt = sm.add_constant(Xt[keep], has_constant="add")
        y = pd.to_numeric(pd.Series(np.asarray(y_train, dtype=float)), errors="coerce")
        res = sm.OLS(y.values, Xt.values, missing="drop").fit()
        labels = ["(constante)"] + keep
        conf = res.conf_int()
        rows = []
        for i, name in enumerate(labels):
            rows.append({
                "variable": name,
                "coefficient": float(res.params[i]),
                "std_error": float(res.bse[i]),
                "t_value": float(res.tvalues[i]),
                "p_value": float(res.pvalues[i]),
                "ci_low": float(conf[i][0]),
                "ci_high": float(conf[i][1]),
            })
        return {
            "coefficients": rows,
            "r2": float(res.rsquared),
            "r2_adj": float(res.rsquared_adj),
            "f_statistic": float(res.fvalue) if res.fvalue is not None else None,
            "f_pvalue": float(res.f_pvalue) if res.f_pvalue is not None else None,
            "n_obs": int(res.nobs),
        }
    except Exception:
        return None

def estimate_training_time(session_id: str, model_id: str, preset: str | None,
                           params: dict | None, cv_folds: int = 5) -> dict:
    """Estimation approximative de la durée totale d'entraînement, à partir de
    DEUX essais minutés sur un échantillon (petit puis moyen), extrapolés par
    une loi de puissance temps ~ n^b. Deux points de calibration au lieu d'un
    seul : reste correct même sur des modèles dont le coût croît plus vite que
    n (ex. SVM), pas seulement les modèles linéaires en n.
    N'entraîne rien pour de vrai : aucun run n'est enregistré en session."""
    import time as _time

    entry = MODEL_REGISTRY.get(model_id)
    if entry is None:
        raise HTTPException(status_code=400, detail=f"Modèle inconnu : {model_id}")
    if not entry.get("available", False):
        raise HTTPException(status_code=400, detail=f"Le modèle « {entry['label']} » n'est pas encore disponible.")

    X_train, y_train, _, _, setup = _split_frames(session_id)
    if entry["task"] != setup["task"]:
        raise HTTPException(status_code=400, detail="Ce modèle ne correspond pas au type de problème configuré à l'étape 1.")

    mask = y_train.notna()
    X_train, y_train = X_train.loc[mask], y_train.loc[mask]
    n_full = len(X_train)
    if n_full < 10000:
        return {"estimated_seconds": None, "n_obs": n_full,
                "message_fr": "Base trop petite pour que l'estimation soit utile : l'entraînement sera de toute façon quasi instantané."}

    effective = resolve_params(model_id, preset, params)
    numeric, categorical = _feature_types(X_train)

    if entry["task"] == "classification":
        from backend import ml_classification
        y_train = y_train.astype(str)
        if model_id in ("clf_ologit", "clf_gologit") and setup.get("class_order"):
            effective = {**effective, "_class_order": setup.get("class_order")}
        if model_id == "clf_mnlogit" and not effective.get("reference_category"):
            effective["reference_category"] = str(y_train.value_counts().idxmax())
        build = lambda p, n, c: ml_classification.build_clf_pipeline(model_id, p, n, c)
        # coût dominant : cv_folds fits (_stratified_cv, un seul passage) + 1 fit final
        multiplier = cv_folds + 1
    else:
        build = lambda p, n, c: build_pipeline(model_id, p, n, c)
        # coût dominant : cross_validate (cv_folds fits) + cross_val_predict (cv_folds fits) + 1 fit final
        multiplier = 2 * cv_folds + 1

    def _time_fit(n_sample: int) -> float:
        n_sample = min(n_sample, n_full)
        if n_sample >= n_full:
            idx = X_train.index
        else:
            strat = y_train if entry["task"] == "classification" else None
            try:
                idx, _ = train_test_split(X_train.index, train_size=n_sample, stratify=strat, random_state=RANDOM_STATE)
            except ValueError:
                idx, _ = train_test_split(X_train.index, train_size=n_sample, random_state=RANDOM_STATE)
        try:
            pipe = build(effective, numeric, categorical)
            t0 = _time.perf_counter()
            pipe.fit(X_train.loc[idx], y_train.loc[idx])
            return _time.perf_counter() - t0
        except Exception:
            return 0.0

    n1 = min(n_full, 300)
    n2 = min(n_full, 1200)
    t1 = _time_fit(n1)
    t2 = _time_fit(n2) if n2 > n1 else t1

    if t1 <= 0 and t2 <= 0:
        return {"estimated_seconds": None, "n_obs": n_full,
                "message_fr": "Impossible de fournir une estimation fiable pour ces réglages : "
                              "lancez l'entraînement pour voir directement le résultat (vous pourrez l'annuler à tout moment)."}

    if n2 > n1 and t1 > 0 and t2 > 0:
        b = float(np.clip(np.log(t2 / t1) / np.log(n2 / n1), 0.5, 3.0))  # borne de sécurité
        a = t2 / (n2 ** b)
    else:
        a, b = (t1 / max(n1, 1)) if t1 > 0 else (t2 / max(n2, 1)), 1.0

    t_full_fit = a * (n_full ** b)
    estimated = round(t_full_fit * multiplier, 1)
    return {
        "estimated_seconds": estimated,
        "n_obs": n_full,
        "message_fr": "Estimation approximative, fondée sur un essai à petite échelle : le temps réel "
                      "peut varier selon la charge du serveur et les réglages choisis.",
    }

def train_model(session_id: str, model_id: str, preset: str | None,
                params: dict | None, cv_folds: int = 5) -> dict:
    entry = MODEL_REGISTRY.get(model_id)
    if entry is None:
        raise HTTPException(status_code=400, detail=f"Modèle inconnu : {model_id}")
    if not entry.get("available", False):
        raise HTTPException(status_code=400, detail=f"Le modèle « {entry['label']} » n'est pas encore disponible.")

    # --- Aiguillage classification : tout le pipeline classification vit dans ml_classification ---
    if entry["task"] == "classification":
        from backend import ml_classification  # import paresseux : évite la boucle d'import
        return ml_classification.train_classifier(session_id, model_id, preset, params, cv_folds)

    # --- Aiguillage comptage : tout le pipeline comptage vit dans ml_count ---
    if entry.get("submodule") == "count":
        from backend import ml_count  # import paresseux : évite la boucle d'import
        return ml_count.train_count_model(session_id, model_id, preset, params, cv_folds)

    # --- Aiguillage positive asymétrique : tout le pipeline vit dans ml_skewed ---
    if entry.get("submodule") == "skewed_positive":
        from backend import ml_skewed  # import paresseux : évite la boucle d'import
        return ml_skewed.train_skewed_model(session_id, model_id, preset, params, cv_folds)

    X_train, y_train, _, _, setup = _split_frames(session_id)
    if entry["task"] != setup["task"]:
        raise HTTPException(status_code=400, detail="Ce modèle ne correspond pas au type de problème configuré à l'étape 1.")

    mask = y_train.notna()
    X_train, y_train = X_train.loc[mask], y_train.loc[mask]
    if len(y_train) < max(20, 2 * cv_folds):
        raise HTTPException(status_code=400, detail="Trop peu d'observations d'entraînement valides pour une validation croisée fiable.")

    effective = resolve_params(model_id, preset, params)
    numeric, categorical = _feature_types(X_train)

    pipeline = build_pipeline(model_id, effective, numeric, categorical)
    metrics, oof = _cv_metrics_and_oof(pipeline, X_train, y_train, cv_folds)
    pipeline.fit(X_train, y_train)

    # --- Baseline automatique (même découpage, mêmes folds) ---
    baseline_payload = None
    baseline_id = entry.get("baseline_id")
    if baseline_id and baseline_id != model_id:
        b_entry = MODEL_REGISTRY[baseline_id]
        b_params = resolve_params(baseline_id, "equilibre", None)
        b_pipe = build_pipeline(baseline_id, b_params, numeric, categorical)
        b_metrics, _ = _cv_metrics_and_oof(b_pipe, X_train, y_train, cv_folds)
        baseline_payload = {"model_id": baseline_id, "label": b_entry["label"], "metrics": b_metrics}

    coefficients = _linear_coefficients(pipeline)
    summary = _ols_summary(pipeline, X_train, y_train) if model_id == "reg_linear" else None

    run_id = str(uuid.uuid4())
    run = {
        "run_id": run_id,
        "model_id": model_id,
        "label": entry["label"],
        "preset": preset or ("personnalisé" if params else "equilibre"),
        "params": effective,
        "cv_folds": cv_folds,
        "validation_metrics": metrics,
        "baseline": baseline_payload,
        "coefficients": coefficients,
        "summary": summary,
        "is_frozen": False,
        "test_metrics": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        # Objets Python (jamais sérialisés en JSON — restent en mémoire de session)
        "_pipeline": pipeline,
        "_oof": {"index": list(X_train.index), "y": [float(v) for v in y_train.values],
                 "y_pred": [float(v) for v in oof]},
        "_features": {"numeric": numeric, "categorical": categorical, "all": list(X_train.columns)},
    }
    runs = get_runs(session_id)
    runs[run_id] = run
    set_value(session_id, "modeling_runs", runs)
    return run


def public_run(run: dict) -> dict:
    """Version JSON-safe d'un run (sans le pipeline ni les objets internes)."""
    return {k: v for k, v in run.items() if not k.startswith("_")}


# ======================================================================
#  Diagnostics (sur les prédictions de validation out-of-fold — pas le test)
# ======================================================================

def _sample_points(points: list[dict], cap: int = 2000) -> list[dict]:
    if len(points) <= cap:
        return points
    idx = np.linspace(0, len(points) - 1, cap).astype(int)
    return [points[i] for i in idx]


def compute_diagnostics(session_id: str, run_id: str) -> dict:
    run = get_run(session_id, run_id)
    if MODEL_REGISTRY.get(run["model_id"], {}).get("submodule") == "count":
        from backend import ml_count
        return ml_count.compute_diagnostics_count(session_id, run_id)
    if MODEL_REGISTRY.get(run["model_id"], {}).get("submodule") == "skewed_positive":
        from backend import ml_skewed
        return ml_skewed.compute_diagnostics_skewed(session_id, run_id)
    if MODEL_REGISTRY.get(run["model_id"], {}).get("task") == "classification":
        from backend import ml_classification
        return ml_classification.compute_diagnostics_classification(session_id, run_id)
    y = np.asarray(run["_oof"]["y"], dtype=float)
    y_pred = np.asarray(run["_oof"]["y_pred"], dtype=float)
    resid = y - y_pred

    rvf = _sample_points([{"fitted": float(f), "residual": float(r)} for f, r in zip(y_pred, resid)])

    counts, edges = np.histogram(resid, bins=min(30, max(8, int(np.sqrt(len(resid))))))
    hist = [{"bin": f"{edges[i]:.3g} – {edges[i+1]:.3g}",
             "center": float((edges[i] + edges[i + 1]) / 2),
             "count": int(counts[i])} for i in range(len(counts))]

    from scipy import stats as sps
    std = resid.std(ddof=1) if len(resid) > 1 else 1.0
    std = std if std > 0 else 1.0
    sorted_resid = np.sort((resid - resid.mean()) / std)
    n = len(sorted_resid)
    theo = sps.norm.ppf((np.arange(1, n + 1) - 0.5) / n)
    qq = _sample_points([{"theoretical": float(t), "observed": float(o)} for t, o in zip(theo, sorted_resid)])

    ovp = _sample_points([{"y": float(a), "y_pred": float(b)} for a, b in zip(y, y_pred)])
    lo, hi = float(min(y.min(), y_pred.min())), float(max(y.max(), y_pred.max()))

    return {
        "run_id": run_id,
        "residuals_vs_fitted": {
            "points": rvf,
            "message_fr": "Les points doivent former un nuage sans structure autour de zéro. "
                          "Des résidus en éventail suggèrent une variance non constante ; une courbe suggère une relation non linéaire manquée.",
        },
        "residuals_hist": {
            "bins": hist,
            "message_fr": "Un histogramme approximativement symétrique et centré sur zéro est attendu. "
                          "Une forte asymétrie ou des queues épaisses peuvent affaiblir les tests du modèle linéaire.",
        },
        "qq_plot": {
            "points": qq,
            "message_fr": "Si les résidus suivent une loi normale, les points s'alignent sur la diagonale. "
                          "Des écarts aux extrémités signalent des valeurs extrêmes ou des queues épaisses.",
        },
        "observed_vs_predicted": {
            "points": ovp,
            "identity": {"min": lo, "max": hi},
            "message_fr": "Plus les points sont proches de la diagonale y = x, meilleures sont les prédictions. "
                          "Un aplatissement horizontal indique que le modèle prédit mal les valeurs extrêmes.",
        },
    }


# ======================================================================
#  Évaluation finale sur le test (action unique — fige le run)
# ======================================================================

def evaluate_on_test(session_id: str, run_id: str) -> dict:
    run = get_run(session_id, run_id)
    if MODEL_REGISTRY.get(run["model_id"], {}).get("submodule") == "count":
        from backend import ml_count
        return ml_count.evaluate_on_test_count(session_id, run_id)
    if MODEL_REGISTRY.get(run["model_id"], {}).get("submodule") == "skewed_positive":
        from backend import ml_skewed
        return ml_skewed.evaluate_on_test_skewed(session_id, run_id)
    if MODEL_REGISTRY.get(run["model_id"], {}).get("task") == "classification":
        from backend import ml_classification
        return ml_classification.evaluate_on_test_classification(session_id, run_id)
    if run.get("is_frozen"):
        raise HTTPException(status_code=400,
                            detail="Ce modèle est déjà figé : il a été évalué sur le jeu de test. "
                                   "Pour continuer à expérimenter, entraînez un nouveau modèle (on n'optimise jamais sur le test).")
    _, _, X_test, y_test, _ = _split_frames(session_id)
    mask = y_test.notna()
    X_test, y_test = X_test.loc[mask], y_test.loc[mask]
    if len(y_test) == 0:
        raise HTTPException(status_code=400, detail="Le jeu de test ne contient aucune observation valide.")

    y_pred = np.asarray(run["_pipeline"].predict(X_test), dtype=float)
    y_true = np.asarray(y_test.values, dtype=float)
    rmse = float(np.sqrt(np.mean((y_true - y_pred) ** 2)))
    mae = float(np.mean(np.abs(y_true - y_pred)))
    ss_res = float(np.sum((y_true - y_pred) ** 2))
    ss_tot = float(np.sum((y_true - y_true.mean()) ** 2))
    r2 = float(1 - ss_res / ss_tot) if ss_tot > 0 else None

    run["test_metrics"] = {"rmse": rmse, "mae": mae, "r2": r2, "n_test": int(len(y_true))}
    run["is_frozen"] = True
    run["frozen_at"] = datetime.now(timezone.utc).isoformat()
    runs = get_runs(session_id)
    runs[run_id] = run
    set_value(session_id, "modeling_runs", runs)
    return run


# ======================================================================
#  Prédiction sur de nouvelles données
# ======================================================================

def predict_rows(session_id: str, run_id: str, new_df: pd.DataFrame) -> pd.DataFrame:
    run = get_run(session_id, run_id)
    if MODEL_REGISTRY.get(run["model_id"], {}).get("submodule") == "count":
        from backend import ml_count
        return ml_count.predict_rows_count(run, new_df)
    if MODEL_REGISTRY.get(run["model_id"], {}).get("submodule") == "skewed_positive":
        from backend import ml_skewed
        return ml_skewed.predict_rows_skewed(run, new_df)
    if MODEL_REGISTRY.get(run["model_id"], {}).get("task") == "classification":
        from backend import ml_classification
        return ml_classification.predict_rows_classification(run, new_df)
    expected = run["_features"]["all"]
    missing = [c for c in expected if c not in new_df.columns]
    if missing:
        raise HTTPException(status_code=400,
                            detail="Colonnes manquantes dans les données à prédire : " + ", ".join(missing))
    X = new_df[expected].copy()
    for col in run["_features"]["numeric"]:
        X[col] = pd.to_numeric(X[col], errors="coerce")
    preds = run["_pipeline"].predict(X)
    out = new_df.copy()
    out["prediction"] = np.asarray(preds, dtype=float)
    return out


# ======================================================================
#  Rapport de résultats (HTML autonome, imprimable en PDF)
# ======================================================================

def _fmt(v, digits=4):
    if v is None:
        return "n. d."
    try:
        return f"{float(v):.{digits}g}"
    except (TypeError, ValueError):
        return str(v)


def build_report_html(session_id: str, run_id: str, prechecks: list[dict] | None = None) -> str:
    run = get_run(session_id, run_id)
    setup = get_setup(session_id)
    entry = MODEL_REGISTRY[run["model_id"]]

    if entry.get("submodule") == "count":
        from backend import ml_count
        return ml_count.build_report_html_count(session_id, run_id, prechecks)
    if entry.get("submodule") == "skewed_positive":
        from backend import ml_skewed
        return ml_skewed.build_report_html_skewed(session_id, run_id, prechecks)
    if entry.get("task") == "classification":
        from backend import ml_classification
        return ml_classification.build_report_html_classification(session_id, run_id, prechecks)
    
    def metric_row(name, m):
        return f"<tr><td>{name}</td><td class='num'>{_fmt(m['mean'])}</td><td class='num'>± {_fmt(m['std'], 3)}</td></tr>"

    val_rows = "".join(metric_row(k.upper(), m) for k, m in run["validation_metrics"].items())

    baseline_html = ""
    if run.get("baseline"):
        b = run["baseline"]
        b_rows = "".join(metric_row(k.upper(), m) for k, m in b["metrics"].items())
        baseline_html = (
            f"<h3>Modèle de référence (baseline) : {b['label']}</h3>"
            f"<table><tr><th>Métrique</th><th>Validation croisée</th><th>Écart-type</th></tr>{b_rows}</table>"
            "<p class='note'>La baseline est entraînée automatiquement sur les mêmes données et les mêmes découpages, "
            "pour situer la performance du modèle choisi.</p>"
        )

    test_html = "<p class='note'>Ce modèle n'a pas été évalué sur le jeu de test.</p>"
    if run.get("is_frozen") and run.get("test_metrics"):
        t = run["test_metrics"]
        test_html = (
            "<table><tr><th>Métrique</th><th>Jeu de test</th></tr>"
            f"<tr><td>RMSE</td><td class='num'>{_fmt(t['rmse'])}</td></tr>"
            f"<tr><td>MAE</td><td class='num'>{_fmt(t['mae'])}</td></tr>"
            f"<tr><td>R²</td><td class='num'>{_fmt(t['r2'])}</td></tr>"
            f"</table><p class='note'>Évaluation finale réalisée une seule fois, sur {t['n_test']} observations de test.</p>"
        )

    hypo_html = "".join(f"<li>{h}</li>" for h in entry["hypotheses"])

    prechecks_html = ""
    if prechecks:
        status_fr = {"ok": "OK", "warning": "Attention", "error": "Problème"}
        rows = "".join(
            f"<tr><td>{c['label_fr']}</td><td>{status_fr.get(c['status'], c['status'])}</td><td>{c['message_fr']}</td></tr>"
            for c in prechecks
        )
        prechecks_html = f"<h2>Contrôles préalables</h2><table><tr><th>Contrôle</th><th>Statut</th><th>Détail</th></tr>{rows}</table>"

    coef_html = ""
    if run.get("summary"):
        s = run["summary"]
        rows = "".join(
            f"<tr><td>{r['variable']}</td><td class='num'>{_fmt(r['coefficient'])}</td>"
            f"<td class='num'>{_fmt(r['std_error'])}</td><td class='num'>{_fmt(r['p_value'], 3)}</td></tr>"
            for r in s["coefficients"]
        )
        coef_html = (
            "<h2>Coefficients estimés (moindres carrés ordinaires)</h2>"
            "<table><tr><th>Variable</th><th>Coefficient</th><th>Erreur-type</th><th>p-value</th></tr>"
            f"{rows}</table>"
            f"<p class='note'>R² ajusté = {_fmt(s['r2_adj'])} · Statistique F = {_fmt(s['f_statistic'])} "
            f"(p = {_fmt(s['f_pvalue'], 3)}) · n = {s['n_obs']}</p>"
        )
    elif run.get("coefficients"):
        rows = "".join(
            f"<tr><td>{r['variable']}</td><td class='num'>{_fmt(r['coefficient'])}</td></tr>"
            for r in run["coefficients"]
        )
        coef_html = ("<h2>Coefficients estimés</h2>"
                     f"<table><tr><th>Variable</th><th>Coefficient</th></tr>{rows}</table>")

    params_html = "".join(f"<tr><td>{k}</td><td class='num'>{v}</td></tr>" for k, v in run["params"].items()) \
        or "<tr><td colspan='2'>Aucun hyperparamètre (réglages par défaut).</td></tr>"

    generated = datetime.now(timezone.utc).strftime("%d/%m/%Y %H:%M UTC")
    n_train, n_test = len(setup["train_idx"]), len(setup["test_idx"])

    from backend import ml_effects  # tables permutation/PDP/SHAP déjà calculées (jamais de calcul ici)
    effects_html = ml_effects.effects_report_html(run)

    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>Rapport de résultats : {entry['label']}</title>
<style>
  body {{ font-family: Georgia, 'Times New Roman', serif; color: #1c1b19; max-width: 860px; margin: 40px auto; padding: 0 24px; line-height: 1.55; }}
  h1 {{ font-size: 24px; border-bottom: 2px solid #1c1b19; padding-bottom: 8px; }}
  h2 {{ font-size: 18px; margin-top: 32px; }}
  h3 {{ font-size: 15px; margin-top: 24px; }}
  table {{ border-collapse: collapse; width: 100%; margin: 12px 0; font-size: 14px; }}
  th, td {{ border: 1px solid #c9c5bd; padding: 6px 10px; text-align: left; }}
  th {{ background: #f2f0ec; }}
  td.num {{ font-family: 'Courier New', monospace; text-align: right; }}
  .note {{ font-size: 12.5px; color: #625e57; }}
  ul {{ font-size: 14px; }}
  @media print {{ body {{ margin: 12mm; }} }}
</style>
</head>
<body>
<h1>Rapport de résultats : {entry['label']}</h1>
<p class="note">ISSEA Data Management · généré le {generated} · identifiant du modèle entraîné : {run_id}</p>

<h2>Configuration</h2>
<table>
  <tr><th>Variable cible</th><td>{setup['target']}</td></tr>
  <tr><th>Variables explicatives</th><td>{', '.join(setup['features'])}</td></tr>
  <tr><th>Séparation train / test</th><td>{n_train} observations d'entraînement · {n_test} observations de test</td></tr>
  <tr><th>Validation</th><td>Validation croisée à {run['cv_folds']} blocs sur le jeu d'entraînement</td></tr>
  <tr><th>Préréglage</th><td>{run['preset']}</td></tr>
</table>

<h2>Hypothèses et conditions du modèle</h2>
<ul>{hypo_html}</ul>
<p class="note">{entry['notes']}</p>

{prechecks_html}

<h2>Hyperparamètres effectifs</h2>
<table><tr><th>Paramètre</th><th>Valeur</th></tr>{params_html}</table>

<h2>Performance en validation (jeu d'entraînement, validation croisée)</h2>
<table><tr><th>Métrique</th><th>Moyenne</th><th>Écart-type</th></tr>{val_rows}</table>
{baseline_html}

<h2>Évaluation finale sur le jeu de test</h2>
{test_html}

{coef_html}

{effects_html}

<p class="note">Rapport généré automatiquement à partir des seuls résultats calculés par l'application.</p>
</body>
</html>"""


# ======================================================================
#  Configuration & séparation train/test (split verrouillé)
# ======================================================================

def create_or_reuse_setup(session_id: str, task: str, target: str, features: list[str],
                          train_size: float, stratify: bool,
                          submodule: str | None = None,
                          class_order: list[str] | None = None) -> dict:
    df = get_modeling_df(session_id)

    if target not in df.columns:
        raise HTTPException(status_code=400, detail=f"La variable cible « {target} » n'existe pas dans les données.")
    features = [f for f in features if f != target]
    missing = [f for f in features if f not in df.columns]
    if missing:
        raise HTTPException(status_code=400, detail="Variables explicatives introuvables : " + ", ".join(missing))
    if not features:
        raise HTTPException(status_code=400, detail="Choisissez au moins une variable explicative.")

    warnings = []
    y_raw = df[target]
    n_missing_target = int(y_raw.isna().sum())
    if n_missing_target:
        warnings.append(f"{n_missing_target} observation(s) sans valeur de cible seront écartées.")

    valid_index = df.index[y_raw.notna()]
    if task == "regression":
        y_num = pd.to_numeric(df.loc[valid_index, target], errors="coerce")
        n_bad = int(y_num.isna().sum())
        if n_bad:
            warnings.append(f"{n_bad} valeur(s) de cible non numériques seront écartées.")
            valid_index = valid_index[y_num.notna().values]
        if df.loc[valid_index, target].nunique() <= 1:
            raise HTTPException(status_code=400, detail="La cible est constante : rien à modéliser.")

    # --- Validation du sous-module de classification (nombre de modalités) ---
    if task == "classification":
        labels = df.loc[valid_index, target].astype(str)
        n_classes = int(labels.nunique())
        present = list(labels.value_counts().index)
        if n_classes < 2:
            raise HTTPException(status_code=400, detail="La cible n'a qu'une seule modalité : rien à classer.")
        if submodule == "binary" and n_classes != 2:
            raise HTTPException(
                status_code=400,
                detail=f"La classification binaire attend exactement 2 modalités, or la cible en a {n_classes}. "
                       "Choisissez le sous-module « Multinomiale » ou « Ordinale ».",
            )
        if submodule in ("multinomial", "ordinal") and n_classes < 3:
            raise HTTPException(
                status_code=400,
                detail=f"Ce sous-module attend au moins 3 modalités, or la cible en a {n_classes}. "
                       "Choisissez le sous-module « Binaire ».",
            )
        if submodule == "ordinal":
            if not class_order:
                raise HTTPException(
                    status_code=400,
                    detail="La classification ordinale exige l'ordre des modalités (du plus petit au plus grand).",
                )
            order_set, present_set = set(map(str, class_order)), set(present)
            if order_set != present_set:
                manquantes = present_set - order_set
                en_trop = order_set - present_set
                bouts = []
                if manquantes:
                    bouts.append("absentes de l'ordre : " + ", ".join(sorted(manquantes)))
                if en_trop:
                    bouts.append("inconnues dans les données : " + ", ".join(sorted(en_trop)))
                raise HTTPException(
                    status_code=400,
                    detail="L'ordre des modalités doit couvrir exactement les modalités présentes (" + " ; ".join(bouts) + ").",
                )

    # --- GARDE-FOU : le split ne se retire jamais ---
    existing = get_value(session_id, "modeling_setup")
    if existing and existing.get("target") == target and existing.get("task") == task \
            and abs(existing.get("train_size", 0) - train_size) < 1e-9:
        existing["features"] = features  # les explicatives peuvent changer sans re-split
        if submodule is not None:
            existing["submodule"] = submodule
        if class_order is not None:
            existing["class_order"] = [str(c) for c in class_order]
        set_value(session_id, "modeling_setup", existing)
        setup = existing
        reused = True
    else:
        if existing:
            # Changer de cible / de taille recrée un split ET invalide les runs
            set_value(session_id, "modeling_runs", {})
            warnings.append("La configuration a changé : les modèles entraînés précédemment ont été supprimés.")
        strat = None
        if stratify and task == "classification":
            strat = df.loc[valid_index, target]
        train_idx, test_idx = train_test_split(
            list(valid_index), train_size=train_size,
            random_state=RANDOM_STATE, stratify=strat,
        )
        setup = {
            "task": task,
            "target": target,
            "features": features,
            "train_size": train_size,
            "train_idx": list(train_idx),
            "test_idx": list(test_idx),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        if submodule is not None:
            setup["submodule"] = submodule
        if class_order is not None:
            setup["class_order"] = [str(c) for c in class_order]
        set_value(session_id, "modeling_setup", setup)
        reused = False

    # --- Aperçu de la cible : TRAIN uniquement (jamais de statistique de test) ---
    train_target = df.loc[[i for i in setup["train_idx"] if i in df.index], target]
    if task == "regression":
        t = pd.to_numeric(train_target, errors="coerce").dropna()
        counts, edges = np.histogram(t, bins=min(20, max(5, int(np.sqrt(max(len(t), 1))))))
        target_preview = {
            "kind": "numeric",
            "histogram": [{"bin": f"{edges[i]:.3g} – {edges[i+1]:.3g}", "count": int(counts[i])}
                          for i in range(len(counts))],
            "mean": float(t.mean()) if len(t) else None,
            "min": float(t.min()) if len(t) else None,
            "max": float(t.max()) if len(t) else None,
        }
    else:
        vc = train_target.astype(str).value_counts()
        target_preview = {"kind": "categorical",
                          "classes": [{"label": str(k), "count": int(v)} for k, v in vc.items()]}
        small = [c["label"] for c in target_preview["classes"] if c["count"] < 30]
        if small:
            warnings.append("Classes avec moins de 30 observations d'entraînement : " + ", ".join(small))

    return {
        "reused_existing_split": reused,
        "task": setup["task"],
        "target": setup["target"],
        "features": setup["features"],
        "train_size": setup["train_size"],
        "n_train": len(setup["train_idx"]),
        "n_test": len(setup["test_idx"]),
        "submodule": setup.get("submodule"),
        "class_order": setup.get("class_order"),
        "target_preview": target_preview,
        "warnings": warnings,
        "created_at": setup["created_at"],
    }
