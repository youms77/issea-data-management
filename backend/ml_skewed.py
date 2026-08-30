"""
ISSEA Data Management — Régression positive asymétrique (page Modélisation).

Sous-module « skewed_positive » du module Régression (019 §1, prompt 024,
phase M4-2) : Gamma (GLM lien log), régression log-linéaire (OLS sur log(y)
avec correction de Duan), Tweedie (sklearn), régression quantile (statsmodels,
un ou plusieurs quantiles en un seul entraînement).

Fichier isolé, aiguillé par import paresseux depuis ml_utils.py — même
convention que ml_count.py / ml_classification.py (aucune boucle d'import).

Méthodologie :
- Matrice de plan « économétrique » : imputation, PAS de standardisation,
  one-hot avec suppression de la première modalité (coefficients en unités
  d'origine), sauf Tweedie (sklearn) qui standardise les numériques comme
  les autres modèles ML — la lecture de Tweedie se fait sur les prédictions,
  pas sur des coefficients interprétables.
- Cible STRICTEMENT POSITIVE exigée pour Gamma et log-linéaire (le log d'un
  zéro est indéfini) : refus propre et message d'orientation si des zéros
  sont présents. Tweedie tolère les zéros (loi Poisson-Gamma composée) et la
  régression quantile aussi.
- log-linéaire : OLS sur log(y), prédictions retransformées en exp() PUIS
  corrigées par le facteur de lissage de Duan (moyenne des exp(résidus)) —
  sans quoi la moyenne prédite serait systématiquement sous-estimée.
- Régression quantile : plusieurs quantiles τ en un run (défaut 0,5 = médiane).
  Renvoie les coefficients PAR quantile (pour le graphique coef = f(τ)).
- Validation croisée K-Fold (cible numérique) sur le TRAIN uniquement.
  Métriques : MAE, RMSE (+ déviance pour Gamma). Pour la régression
  quantile, la « perte pinball » au quantile médian sert de repère.
"""

from __future__ import annotations

import uuid
import warnings
from datetime import datetime, timezone

import numpy as np
import pandas as pd
from fastapi import HTTPException

from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.model_selection import KFold
from sklearn.linear_model import TweedieRegressor

from backend.constants import DEFAULTS
from backend.i18n import tr
from backend.ml_registry import MODEL_REGISTRY, model_label, precheck_label
from backend.session_store import get_value, set_value

RANDOM_STATE = DEFAULTS.get("RANDOM_STATE", 42)

_STRICT_POSITIVE_MODELS = {"reg_gamma", "reg_loglinear"}
_DEFAULT_QUANTILES = [0.1, 0.5, 0.9]


# ======================================================================
#  Prétraitement — matrice de plan économétrique (statsmodels) ou standard (Tweedie)
# ======================================================================

def _econ_preprocessor(numeric_cols, categorical_cols) -> ColumnTransformer:
    transformers = []
    if numeric_cols:
        transformers.append(("num", Pipeline([
            ("imputer", SimpleImputer(strategy="median")),
        ]), numeric_cols))
    if categorical_cols:
        transformers.append(("cat", Pipeline([
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(drop="first", handle_unknown="ignore", sparse_output=False)),
        ]), categorical_cols))
    return ColumnTransformer(transformers, remainder="drop", verbose_feature_names_out=False)


def _sk_preprocessor(numeric_cols, categorical_cols) -> ColumnTransformer:
    """Tweedie (sklearn) : standardisation des numériques + one-hot complet."""
    transformers = []
    if numeric_cols:
        transformers.append(("num", Pipeline([
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]), numeric_cols))
    if categorical_cols:
        transformers.append(("cat", Pipeline([
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
        ]), categorical_cols))
    return ColumnTransformer(transformers, remainder="drop", verbose_feature_names_out=False)


def _humanize(name: str) -> str:
    return tr("mdl.intercept") if name == "const" else str(name)


# ======================================================================
#  Contrôles préalables propres à la positive asymétrique
# ======================================================================

def skewed_prechecks(wanted: list[str], X_train: pd.DataFrame, y_train: pd.Series) -> list[dict]:
    results = []
    y = pd.to_numeric(y_train, errors="coerce").dropna()

    if "positive_target" in wanted:
        n_zero = int((y == 0).sum())
        n_neg = int((y < 0).sum())
        zero_share = float((y == 0).mean()) if len(y) else 0.0
        if n_neg > 0:
            status = "error"
            msg = tr("mdl.skw.pc.positive.negatives")
        elif n_zero > 0:
            status = "warning"
            msg = tr("mdl.skw.pc.positive.zeros", n=n_zero, share=zero_share * 100)
        else:
            status = "ok"
            msg = tr("mdl.skw.pc.positive.ok")
        results.append({
            "id": "positive_target",
            "label_fr": precheck_label("positive_target"),
            "status": status, "message_fr": msg,
            "details": {"n_zero": n_zero, "n_negative": n_neg, "zero_share_pct": round(zero_share * 100, 1)},
        })

    if "target_shape" in wanted and len(y) > 3:
        skew = float(y.skew())
        kurt = float(y.kurtosis())
        if abs(skew) < 0.5:
            status = "warning"
            msg = tr("mdl.skw.pc.shape.symmetric", skew=skew)
        else:
            status = "ok"
            msg = tr("mdl.skw.pc.shape.ok", skew=skew, kurt=kurt)
        results.append({
            "id": "target_shape",
            "label_fr": precheck_label("target_shape"),
            "status": status, "message_fr": msg,
            "details": {"skewness": round(skew, 3), "kurtosis": round(kurt, 3)},
        })

    return results


# ======================================================================
#  Ajustement de chaque famille (train complet, matrice déjà transformée)
# ======================================================================

def _fit_gamma(y, Xc):
    import statsmodels.api as sm
    model = sm.GLM(y, Xc, family=sm.families.Gamma(link=sm.families.links.Log()))
    try:
        return model.fit()
    except Exception:
        return model.fit(method="bfgs", maxiter=500)


def _fit_loglinear(y, Xc):
    """OLS sur log(y). Retourne (result, smearing) — smearing = facteur de Duan."""
    import statsmodels.api as sm
    logy = np.log(np.clip(np.asarray(y, dtype=float), 1e-12, None))
    res = sm.OLS(logy, Xc).fit()
    resid = logy - np.asarray(res.fittedvalues)
    smearing = float(np.mean(np.exp(resid)))
    return res, smearing


def _fit_quantiles(y, Xc, quantiles):
    """Un QuantReg par quantile. Retourne {tau: result}."""
    from statsmodels.regression.quantile_regression import QuantReg
    model = QuantReg(np.asarray(y, dtype=float), Xc)
    out = {}
    for tau in quantiles:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            out[float(tau)] = model.fit(q=float(tau))
    return out


# ======================================================================
#  Prédiction (train complet ou nouvelles données) selon la famille
# ======================================================================

def _predict_gamma(run, Xc):
    return np.clip(np.asarray(run["_result"].predict(Xc)), 0.0, None)


def _predict_loglinear(run, Xc):
    pred_log = np.asarray(run["_result"].predict(Xc))
    return np.clip(np.exp(pred_log) * run["_smearing"], 0.0, None)


def _predict_quantile(run, Xc, tau=None):
    """Prédiction au quantile τ (par défaut le quantile médian disponible)."""
    results = run["_quantile_results"]
    if tau is None:
        tau = 0.5 if 0.5 in results else sorted(results.keys())[len(results) // 2]
    return np.clip(np.asarray(results[float(tau)].predict(Xc)), 0.0, None)


def _predict_tweedie(run, X_raw):
    return np.clip(np.asarray(run["_pipeline"].predict(X_raw)), 0.0, None)


# ======================================================================
#  Résumés (coefficients, exp(coef), déviance, AIC/BIC, coef par quantile)
# ======================================================================

def _glm_summary(kind: str, res, feature_names, y, kind_label, exp_label, message_fr) -> dict:
    params = np.asarray(res.params)
    bse = np.asarray(res.bse)
    pvals = np.asarray(res.pvalues)
    conf = np.asarray(res.conf_int())
    labels = [tr("mdl.intercept")] + list(feature_names)
    rows = []
    for i, name in enumerate(labels):
        rows.append({
            "variable": name,
            "coefficient": float(params[i]),
            "std_error": float(bse[i]) if np.isfinite(bse[i]) else None,
            "p_value": float(pvals[i]) if np.isfinite(pvals[i]) else None,
            "exp_coef": float(np.exp(params[i])),
            "exp_ci_low": float(np.exp(conf[i][0])) if np.all(np.isfinite(conf[i])) else None,
            "exp_ci_high": float(np.exp(conf[i][1])) if np.all(np.isfinite(conf[i])) else None,
        })
    llf = float(res.llf) if hasattr(res, "llf") else None
    return {
        "kind": kind,
        "exp_label": exp_label,          # libellé de la colonne exp(coef) côté frontend
        "coefficients": rows,
        "deviance": float(res.deviance) if hasattr(res, "deviance") else None,
        "aic": float(res.aic) if hasattr(res, "aic") else None,
        "bic": float(res.bic) if hasattr(res, "bic") else None,
        "r2_adj": float(res.rsquared_adj) if hasattr(res, "rsquared_adj") else None,
        "log_likelihood": llf,
        "n_obs": int(res.nobs),
        "message_fr": message_fr,
    }


def _quantile_summary(results: dict, feature_names) -> dict:
    """Coefficients par quantile + structure « courbes » pour Recharts
    (une série par variable, x = quantile, y = coefficient)."""
    labels = [tr("mdl.intercept")] + list(feature_names)
    taus = sorted(results.keys())
    per_tau = []
    for tau in taus:
        res = results[tau]
        params = np.asarray(res.params)
        bse = np.asarray(res.bse)
        pvals = np.asarray(res.pvalues)
        conf = np.asarray(res.conf_int())
        rows = []
        for i, name in enumerate(labels):
            rows.append({
                "variable": name,
                "coefficient": float(params[i]),
                "std_error": float(bse[i]) if np.isfinite(bse[i]) else None,
                "p_value": float(pvals[i]) if np.isfinite(pvals[i]) else None,
                "ci_low": float(conf[i][0]) if np.all(np.isfinite(conf[i])) else None,
                "ci_high": float(conf[i][1]) if np.all(np.isfinite(conf[i])) else None,
            })
        per_tau.append({"tau": float(tau), "pseudo_r2": float(getattr(res, "prsquared", np.nan))
                        if np.isfinite(getattr(res, "prsquared", np.nan)) else None, "rows": rows})

    # Données « longues » pour un graphique coef = f(tau), une courbe par variable.
    curves = []
    for i, name in enumerate(labels):
        points = [{"tau": t["tau"], "coefficient": t["rows"][i]["coefficient"],
                   "ci_low": t["rows"][i]["ci_low"], "ci_high": t["rows"][i]["ci_high"]}
                  for t in per_tau]
        curves.append({"variable": name, "points": points})

    return {
        "kind": "quantile",
        "quantiles": taus,
        "per_tau": per_tau,
        "curves": curves,
        "n_obs": int(results[taus[0]].nobs),
        "message_fr": tr("mdl.skw.quantile.message"),
    }


# ======================================================================
#  Validation croisée K-Fold (train uniquement)
# ======================================================================

def _pinball_loss(y, y_pred, tau=0.5):
    diff = np.asarray(y, dtype=float) - np.asarray(y_pred, dtype=float)
    return float(np.mean(np.maximum(tau * diff, (tau - 1) * diff)))


def _cv_skewed(model_id, kind, X_train, y, numeric, categorical, params, cv_folds, quantiles=None):
    import statsmodels.api as sm
    kf = KFold(n_splits=cv_folds, shuffle=True, random_state=RANDOM_STATE)
    X_train = X_train.reset_index(drop=True)
    y = np.asarray(y, dtype=float)
    n = len(y)
    oof = np.full(n, np.nan)
    rows = []

    for tr, va in kf.split(X_train):
        Xtr, Xva = X_train.iloc[tr], X_train.iloc[va]
        ytr, yva = y[tr], y[va]

        if kind == "tweedie":
            pipe = _build_tweedie_pipeline(params, numeric, categorical)
            pipe.fit(Xtr, ytr)
            mu = np.clip(np.asarray(pipe.predict(Xva)), 0.0, None)
        else:
            pre = _econ_preprocessor(numeric, categorical).fit(Xtr)
            cols = [str(c) for c in pre.get_feature_names_out()]
            Xt_tr = pd.DataFrame(np.asarray(pre.transform(Xtr), dtype=float), columns=cols)
            keep = [c for c in Xt_tr.columns if Xt_tr[c].std() > 0]
            Xc_tr = sm.add_constant(Xt_tr[keep], has_constant="add")
            Xt_va = pd.DataFrame(np.asarray(pre.transform(Xva), dtype=float), columns=cols)[keep]
            Xc_va = sm.add_constant(Xt_va, has_constant="add").reindex(columns=Xc_tr.columns, fill_value=0.0)
            if kind == "gamma":
                res = _fit_gamma(ytr, Xc_tr)
                mu = np.clip(np.asarray(res.predict(Xc_va)), 0.0, None)
            elif kind == "loglinear":
                res, smear = _fit_loglinear(ytr, Xc_tr)
                mu = np.clip(np.exp(np.asarray(res.predict(Xc_va))) * smear, 0.0, None)
            elif kind == "quantile":
                med = 0.5 if 0.5 in quantiles else sorted(quantiles)[len(quantiles) // 2]
                res = _fit_quantiles(ytr, Xc_tr, [med])[float(med)]
                mu = np.clip(np.asarray(res.predict(Xc_va)), 0.0, None)
            else:
                raise ValueError(kind)

        oof[va] = mu
        rows.append({"mae": float(np.mean(np.abs(yva - mu))),
                     "rmse": float(np.sqrt(np.mean((yva - mu) ** 2))),
                     "pinball": _pinball_loss(yva, mu, 0.5)})

    keys = ["mae", "rmse"] if kind != "quantile" else ["pinball", "mae", "rmse"]
    metrics = {k: {"mean": float(np.mean([r[k] for r in rows])),
                   "std": float(np.std([r[k] for r in rows]))} for k in keys}
    return metrics, oof


def _build_tweedie_pipeline(params, numeric, categorical):
    p = dict(params or {})
    est = TweedieRegressor(power=float(p.get("power", 1.5)), link="log",
                           alpha=float(p.get("alpha", 0.0)), max_iter=int(p.get("max_iter", 1000)))
    return Pipeline([("preprocessor", _sk_preprocessor(numeric, categorical)), ("model", est)])


# ======================================================================
#  Entraînement (appelé par ml_utils.train_model quand submodule = "skewed_positive")
# ======================================================================

_KIND_BY_MODEL = {
    "reg_gamma": "gamma",
    "reg_loglinear": "loglinear",
    "reg_tweedie": "tweedie",
    "reg_quantile": "quantile",
}


def train_skewed_model(session_id: str, model_id: str, preset: str | None,
                       params: dict | None, cv_folds: int = 5) -> dict:
    from backend import ml_utils
    import statsmodels.api as sm

    entry = MODEL_REGISTRY[model_id]
    kind = _KIND_BY_MODEL[model_id]
    X_train, y_train, _, _, setup = ml_utils._split_frames(session_id)

    y_num = pd.to_numeric(y_train, errors="coerce")
    mask = y_num.notna()
    X_train, y_num = X_train.loc[mask], y_num.loc[mask]

    # --- Positivité : refus propre pour Gamma / log-linéaire si des zéros/négatifs ---
    if (y_num <= 0).any():
        n_bad = int((y_num <= 0).sum())
        if model_id in _STRICT_POSITIVE_MODELS:
            raise HTTPException(
                status_code=400,
                detail=tr("mdl.skw.err.strict_positive", label=model_label(model_id), n=n_bad),
            )
        if (y_num < 0).any():
            raise HTTPException(status_code=400, detail=tr("mdl.skw.err.negatives"))

    y = y_num.values.astype(float)
    if len(y) < max(20, 2 * cv_folds):
        raise HTTPException(status_code=400, detail=tr("mdl.skw.err.too_few_obs_cv"))

    effective = ml_utils.resolve_params(model_id, preset, params)
    numeric, categorical = ml_utils._feature_types(X_train)

    # --- Quantiles demandés (régression quantile) ---
    quantiles = None
    if kind == "quantile":
        quantiles = _parse_quantiles(effective.get("quantiles"))

    # --- Validation croisée ---
    metrics, oof = _cv_skewed(model_id, kind, X_train, y, numeric, categorical, effective, cv_folds, quantiles)

    # --- Baseline automatique : reg_loglinear (sauf si c'est le modèle choisi ou cible non positive) ---
    baseline_payload = None
    baseline_id = entry.get("baseline_id")
    can_baseline = baseline_id and baseline_id != model_id and not (
        baseline_id in _STRICT_POSITIVE_MODELS and (y <= 0).any())
    if can_baseline:
        b_kind = _KIND_BY_MODEL[baseline_id]
        b_params = ml_utils.resolve_params(baseline_id, "equilibre", None)
        b_metrics, _ = _cv_skewed(baseline_id, b_kind, X_train, y, numeric, categorical, b_params, cv_folds,
                                  _parse_quantiles(b_params.get("quantiles")) if b_kind == "quantile" else None)
        # n'aligner que les métriques communes (baseline log-linéaire → mae/rmse)
        baseline_payload = {"model_id": baseline_id, "label": model_label(baseline_id),
                            "metrics": {k: v for k, v in b_metrics.items() if k in metrics}}

    # --- Ajustement final sur tout le train ---
    run = {
        "run_id": str(uuid.uuid4()),
        "model_id": model_id,
        "label": model_label(model_id),
        "preset": preset or ("custom" if params else "equilibre"),
        "params": effective,
        "cv_folds": cv_folds,
        "validation_metrics": metrics,
        "baseline": baseline_payload,
        "coefficients": None,
        "summary": None,
        "is_frozen": False,
        "test_metrics": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "_skewed_kind": kind,
        "_oof": {"index": list(X_train.index), "y": [float(v) for v in y],
                 "y_pred": [float(v) for v in oof]},
        "_features": {"numeric": numeric, "categorical": categorical, "all": list(X_train.columns)},
    }

    if kind == "tweedie":
        pipe = _build_tweedie_pipeline(effective, numeric, categorical)
        pipe.fit(X_train, y)
        run["_pipeline"] = pipe
        pred = np.clip(np.asarray(pipe.predict(X_train)), 0.0, None)
        run["summary"] = {
            "kind": "tweedie",
            "power": float(effective.get("power", 1.5)),
            "message_fr": tr("mdl.skw.tweedie.message"),
        }
    else:
        pre = _econ_preprocessor(numeric, categorical).fit(X_train)
        cols = [str(c) for c in pre.get_feature_names_out()]
        Xt_full = pd.DataFrame(np.asarray(pre.transform(X_train), dtype=float), columns=cols)
        keep = [c for c in Xt_full.columns if Xt_full[c].std() > 0]
        if not keep:
            raise HTTPException(status_code=400, detail=tr("mdl.skw.err.no_features"))
        Xc = sm.add_constant(Xt_full[keep], has_constant="add")
        run["_preprocessor"] = pre
        run["_all_columns"] = cols
        run["_keep_columns"] = keep

        if kind == "gamma":
            res = _fit_gamma(y, Xc)
            run["_result"] = res
            run["summary"] = _glm_summary(
                "gamma", res, keep, y, "Gamma", tr("mdl.skw.gamma.exp_label"),
                tr("mdl.skw.gamma.message"))
        elif kind == "loglinear":
            res, smearing = _fit_loglinear(y, Xc)
            run["_result"] = res
            run["_smearing"] = smearing
            run["summary"] = _glm_summary(
                "loglinear", res, keep, y, "Log-linéaire", tr("mdl.skw.loglinear.exp_label"),
                tr("mdl.skw.loglinear.message", smearing=f"{smearing:.3f}"))
            run["summary"]["smearing"] = smearing
        elif kind == "quantile":
            results = _fit_quantiles(y, Xc, quantiles)
            run["_quantile_results"] = results
            run["summary"] = _quantile_summary(results, keep)

    runs = ml_utils.get_runs(session_id)
    runs[run["run_id"]] = run
    set_value(session_id, "modeling_runs", runs)
    return run


def _parse_quantiles(raw) -> list[float]:
    """Normalise une liste/chaine de quantiles en flottants triés dans ]0,1[."""
    if raw is None or raw == "":
        return list(_DEFAULT_QUANTILES)
    if isinstance(raw, str):
        parts = [p.strip() for p in raw.replace(";", ",").split(",") if p.strip()]
        vals = []
        for p in parts:
            try:
                vals.append(float(p))
            except ValueError:
                continue
    elif isinstance(raw, (list, tuple)):
        vals = [float(v) for v in raw]
    else:
        vals = [float(raw)]
    vals = sorted({round(v, 4) for v in vals if 0.0 < v < 1.0})
    return vals or list(_DEFAULT_QUANTILES)


# ======================================================================
#  Diagnostics (prédictions de validation out-of-fold — jamais le test)
# ======================================================================

def compute_diagnostics_skewed(session_id: str, run_id: str) -> dict:
    from backend import ml_utils
    run = ml_utils.get_run(session_id, run_id)
    y = np.asarray(run["_oof"]["y"], dtype=float)
    mu = np.asarray(run["_oof"]["y_pred"], dtype=float)
    resid = y - mu

    rvf = ml_utils._sample_points([{"fitted": float(f), "residual": float(r)} for f, r in zip(mu, resid)])
    ovp = ml_utils._sample_points([{"y": float(a), "y_pred": float(b)} for a, b in zip(y, mu)])
    lo, hi = float(min(y.min(), mu.min())), float(max(y.max(), mu.max()))

    out = {
        "run_id": run_id,
        "residuals_vs_fitted": {
            "points": rvf,
            "message_fr": tr("mdl.skw.diag.resid_vs_fitted"),
        },
        "observed_vs_predicted": {
            "points": ovp,
            "identity": {"min": lo, "max": hi},
            "message_fr": tr("mdl.skw.diag.obs_vs_pred"),
        },
    }

    # Graphique spécifique à la régression quantile : coefficients en fonction du quantile.
    if run.get("summary", {}).get("kind") == "quantile":
        out["quantile_coefficients"] = {
            "curves": run["summary"]["curves"],
            "quantiles": run["summary"]["quantiles"],
            "message_fr": tr("mdl.skw.diag.quantile_coef"),
        }
    return out


# ======================================================================
#  Transformation de nouvelles données + prédiction
# ======================================================================

def _predict_new(run: dict, X_new: pd.DataFrame) -> np.ndarray:
    import statsmodels.api as sm
    kind = run["_skewed_kind"]
    if kind == "tweedie":
        return _predict_tweedie(run, X_new)
    pre = run["_preprocessor"]
    Xt_full = pd.DataFrame(np.asarray(pre.transform(X_new), dtype=float), columns=run["_all_columns"])
    Xt = Xt_full[run["_keep_columns"]]
    Xc = sm.add_constant(Xt, has_constant="add").reindex(columns=["const"] + run["_keep_columns"], fill_value=0.0)
    if kind == "gamma":
        return _predict_gamma(run, Xc)
    if kind == "loglinear":
        return _predict_loglinear(run, Xc)
    if kind == "quantile":
        return _predict_quantile(run, Xc)
    raise ValueError(kind)


# ======================================================================
#  Évaluation finale sur le test (action unique — fige le run)
# ======================================================================

def evaluate_on_test_skewed(session_id: str, run_id: str) -> dict:
    from backend import ml_utils
    run = ml_utils.get_run(session_id, run_id)
    if run.get("is_frozen"):
        raise HTTPException(status_code=400, detail=tr("mdl.skw.err.already_frozen"))
    _, _, X_test, y_test, _ = ml_utils._split_frames(session_id)
    y_test = pd.to_numeric(y_test, errors="coerce")
    mask = y_test.notna()
    X_test, y_test = X_test.loc[mask], y_test.loc[mask]
    if len(y_test) == 0:
        raise HTTPException(status_code=400, detail=tr("mdl.skw.err.no_valid_test"))

    mu = _predict_new(run, X_test)
    y_true = y_test.values.astype(float)
    test_metrics = {
        "mae": float(np.mean(np.abs(y_true - mu))),
        "rmse": float(np.sqrt(np.mean((y_true - mu) ** 2))),
        "n_test": int(len(y_true)),
    }
    if run["_skewed_kind"] == "quantile":
        test_metrics["pinball"] = _pinball_loss(y_true, mu, 0.5)
    run["test_metrics"] = test_metrics
    run["is_frozen"] = True
    run["frozen_at"] = datetime.now(timezone.utc).isoformat()
    runs = ml_utils.get_runs(session_id)
    runs[run_id] = run
    set_value(session_id, "modeling_runs", runs)
    return run


# ======================================================================
#  Prédiction sur de nouvelles données (saisie manuelle ou fichier)
# ======================================================================

def predict_rows_skewed(run: dict, new_df: pd.DataFrame) -> pd.DataFrame:
    expected = run["_features"]["all"]
    missing = [c for c in expected if c not in new_df.columns]
    if missing:
        raise HTTPException(status_code=400,
                            detail=tr("mdl.skw.err.missing_predict_cols", names=", ".join(missing)))
    X = new_df[expected].copy()
    for col in run["_features"]["numeric"]:
        X[col] = pd.to_numeric(X[col], errors="coerce")
    mu = _predict_new(run, X)
    out = new_df.copy()
    out["prediction"] = mu
    return out


# ======================================================================
#  Rapport de résultats (HTML autonome)
# ======================================================================

def build_report_html_skewed(session_id: str, run_id: str, prechecks: list[dict] | None = None) -> str:
    from backend import ml_utils
    from backend.ml_registry import _localize_entry
    run = ml_utils.get_run(session_id, run_id)
    setup = ml_utils.get_setup(session_id)
    entry = _localize_entry(MODEL_REGISTRY[run["model_id"]])
    fmt = ml_utils._fmt
    _th = lambda k: tr(f"mdl.rep.th.{k}")
    _rs = lambda k, **kw: tr(f"mdl.repskw.{k}", **kw)

    def metric_row(name, m):
        return f"<tr><td>{name}</td><td class='num'>{fmt(m['mean'])}</td><td class='num'>± {fmt(m['std'], 3)}</td></tr>"

    val_rows = "".join(metric_row(k.upper(), m) for k, m in run["validation_metrics"].items())

    baseline_html = ""
    if run.get("baseline") and run["baseline"].get("metrics"):
        b = run["baseline"]
        b_rows = "".join(metric_row(k.upper(), m) for k, m in b["metrics"].items())
        b_label = model_label(b["model_id"]) if b.get("model_id") else b.get("label", "")
        baseline_html = (f"<h3>{tr('mdl.rep.baseline_h', label=b_label)}</h3>"
                         f"<table><tr><th>{_th('metric')}</th><th>{_th('cv')}</th><th>{_th('std')}</th></tr>{b_rows}</table>")

    s = run.get("summary") or {}
    coef_html = ""
    if s.get("kind") in ("gamma", "loglinear"):
        rows = "".join(
            f"<tr><td>{r['variable']}</td><td class='num'>{fmt(r['coefficient'])}</td>"
            f"<td class='num'>{fmt(r['std_error'])}</td><td class='num'>{fmt(r['p_value'], 3)}</td>"
            f"<td class='num'>{fmt(r['exp_coef'])}</td>"
            f"<td class='num'>[{fmt(r['exp_ci_low'])} ; {fmt(r['exp_ci_high'])}]</td></tr>"
            for r in s["coefficients"])
        coef_html = (
            f"<h2>{tr('mdl.rep.h.coefficients')}</h2>"
            f"<table><tr><th>{_th('variable')}</th><th>{_th('coefficient')}</th><th>{_th('std_error')}</th>"
            f"<th>{_th('p_value')}</th><th>{s.get('exp_label', 'exp(coef)')}</th><th>{_rs('th_ci')}</th></tr>{rows}</table>"
        )
        extras = []
        if s.get("deviance") is not None:
            extras.append(_rs("x_deviance", v=fmt(s['deviance'])))
        if s.get("aic") is not None:
            extras.append(_rs("x_aic", v=fmt(s['aic'])))
        if s.get("bic") is not None:
            extras.append(_rs("x_bic", v=fmt(s['bic'])))
        if s.get("r2_adj") is not None:
            extras.append(_rs("x_r2adj", v=fmt(s['r2_adj'])))
        if s.get("smearing") is not None:
            extras.append(_rs("x_smearing", v=fmt(s['smearing'])))
        extras.append(_rs("x_n", n=s['n_obs']))
        coef_html += f"<p class='note'>{' · '.join(extras)}. {s['message_fr']}</p>"
    elif s.get("kind") == "quantile":
        blocks = []
        for t in s["per_tau"]:
            rows = "".join(
                f"<tr><td>{r['variable']}</td><td class='num'>{fmt(r['coefficient'])}</td>"
                f"<td class='num'>{fmt(r['std_error'])}</td><td class='num'>{fmt(r['p_value'], 3)}</td></tr>"
                for r in t["rows"])
            blocks.append(
                f"<h3>{_rs('quantile_h', tau=t['tau'])}"
                + (_rs("pseudo_r2_suffix", v=fmt(t['pseudo_r2'], 3)) if t.get("pseudo_r2") is not None else "")
                + f"</h3><table><tr><th>{_th('variable')}</th><th>{_th('coefficient')}</th>"
                + f"<th>{_th('std_error')}</th><th>{_th('p_value')}</th></tr>"
                + rows + "</table>")
        coef_html = f"<h2>{_rs('quantile_coef_h')}</h2>" + "".join(blocks) + f"<p class='note'>{s['message_fr']}</p>"
    elif s.get("kind") == "tweedie":
        coef_html = (f"<h2>{_rs('tweedie_h')}</h2><p class='note'>{_rs('tweedie_power', v=fmt(s.get('power')))} "
                     f"{s['message_fr']}</p>")

    test_html = f"<p class='note'>{tr('mdl.rep.no_test')}</p>"
    if run.get("is_frozen") and run.get("test_metrics"):
        t = run["test_metrics"]
        rows = "".join(f"<tr><td>{k.replace('_', ' ').upper()}</td><td class='num'>{fmt(v)}</td></tr>"
                       for k, v in t.items() if k != "n_test")
        test_html = (f"<table><tr><th>{_th('metric')}</th><th>{_th('test_set')}</th></tr>{rows}</table>"
                     f"<p class='note'>{tr('mdl.rep.test_note', n=t['n_test'])}</p>")

    hypo_html = "".join(f"<li>{h}</li>" for h in entry["hypotheses"])
    prechecks_html = ""
    if prechecks:
        status_map = {st: tr(f"mdl.status.{st}") for st in ("ok", "warning", "error")}
        rows = "".join(
            f"<tr><td>{c['label_fr']}</td><td>{status_map.get(c['status'], c['status'])}</td><td>{c['message_fr']}</td></tr>"
            for c in prechecks)
        prechecks_html = (f"<h2>{tr('mdl.rep.h.prechecks')}</h2>"
                          f"<table><tr><th>{_th('check')}</th><th>{_th('status')}</th><th>{_th('detail')}</th></tr>{rows}</table>")

    params_html = "".join(f"<tr><td>{k}</td><td class='num'>{v}</td></tr>" for k, v in run["params"].items()) \
        or f"<tr><td colspan='2'>{tr('mdl.rep.no_hyperparams')}</td></tr>"

    generated = datetime.now(timezone.utc).strftime(tr("mdl.rep.date_fmt"))
    n_train, n_test = len(setup["train_idx"]), len(setup["test_idx"])
    label = model_label(run["model_id"])
    preset_lbl = tr("mdl.reg.preset_custom") if run["preset"] == "custom" else run["preset"]

    from backend import ml_effects
    effects_html = ml_effects.effects_report_html(run)

    return f"""<!DOCTYPE html>
<html lang="{tr('mdl.rep.lang')}">
<head>
<meta charset="utf-8">
<title>{tr('mdl.rep.title', label=label)}</title>
<style>
  body {{ font-family: Georgia, 'Times New Roman', serif; color: #1c1b19; max-width: 860px; margin: 40px auto; padding: 0 24px; line-height: 1.55; }}
  h1 {{ font-size: 24px; border-bottom: 2px solid #1c1b19; padding-bottom: 8px; }}
  h2 {{ font-size: 18px; margin-top: 32px; }}
  h3 {{ font-size: 15px; margin-top: 20px; }}
  table {{ border-collapse: collapse; width: 100%; margin: 8px 0 12px; font-size: 14px; }}
  th, td {{ border: 1px solid #c9c5bd; padding: 6px 10px; text-align: left; }}
  th {{ background: #f2f0ec; }}
  td.num {{ font-family: 'Courier New', monospace; text-align: right; }}
  .note {{ font-size: 12.5px; color: #625e57; }}
  ul {{ font-size: 14px; }}
  @media print {{ body {{ margin: 12mm; }} }}
</style>
</head>
<body>
<h1>{tr('mdl.rep.title', label=label)}</h1>
<p class="note">{tr('mdl.rep.generated', date=generated, run_id=run_id)}</p>

<h2>{tr('mdl.rep.h.configuration')}</h2>
<table>
  <tr><th>{_th('target')}</th><td>{setup['target']}</td></tr>
  <tr><th>{_th('features')}</th><td>{', '.join(setup['features'])}</td></tr>
  <tr><th>{_th('split')}</th><td>{tr('mdl.rep.split_value', n_train=n_train, n_test=n_test)}</td></tr>
  <tr><th>{_th('validation')}</th><td>{tr('mdl.rep.validation_value', folds=run['cv_folds'])}</td></tr>
  <tr><th>{_th('preset')}</th><td>{preset_lbl}</td></tr>
</table>

<h2>{tr('mdl.rep.h.assumptions')}</h2>
<ul>{hypo_html}</ul>
<p class="note">{entry['notes']}</p>

{prechecks_html}

<h2>{tr('mdl.rep.h.hyperparams')}</h2>
<table><tr><th>{_th('param')}</th><th>{_th('value')}</th></tr>{params_html}</table>

<h2>{tr('mdl.rep.h.validation')}</h2>
<table><tr><th>{_th('metric')}</th><th>{_th('mean')}</th><th>{_th('std')}</th></tr>{val_rows}</table>
{baseline_html}

{coef_html}

<h2>{tr('mdl.rep.h.test')}</h2>
{test_html}
{effects_html}

<p class="note">{tr('mdl.rep.footer')}</p>
</body>
</html>"""
