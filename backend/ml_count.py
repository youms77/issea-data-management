"""
ISSEA Data Management — Régression de comptage (page Modélisation).

Sous-module « count » du module Régression (019 §1, prompt 024, phase M4-1) :
Poisson, binomiale négative, Poisson à inflation de zéros (ZIP), binomiale
négative à inflation de zéros (ZINB).

Fichier isolé de ml_utils.py pour les mêmes raisons que ml_classification.py
(019 §2) : aiguillé par import paresseux depuis ml_utils.py, jamais importé
au niveau module par ml_utils (on évite ainsi toute boucle d'import).

Méthodologie :
- Matrice de plan « économétrique » : imputation, PAS de standardisation,
  one-hot avec suppression de la première modalité — mêmes conventions que
  ml_classification._econ_preprocessor (coefficients en unités d'origine).
- Validation croisée K-Fold (non stratifiée : cible numérique) sur le TRAIN
  uniquement. Métriques : déviance moyenne, MAE, RMSE (jamais le test).
- Résumé complet sur le train entier : coefficients, erreurs-types,
  p-values, IRR = ratio de taux (exp(coefficient)) avec IC à 95 %,
  déviance, AIC, BIC, log-vraisemblance ; test de surdispersion
  post-estimation (Cameron-Trivedi) pour le Poisson.
- La « déviance » affichée est calculée par rapport au modèle SATURÉ DE
  POISSON pour les quatre modèles : ce choix délibéré donne un repère
  comparatif commun (les déviances « propres » à chaque famille ne sont
  pas directement comparables entre elles). Pour arbitrer entre les
  quatre modèles, l'AIC et le BIC (fondés sur la vraisemblance exacte de
  chaque modèle) sont les critères à privilégier.
- Offset / variable d'exposition : HORS PÉRIMÈTRE (voir notes du registre).
- La partie « inflation » des modèles ZIP/ZINB est modélisée par une
  simple CONSTANTE (pas de covariable expliquant l'excès de zéros) :
  une simplification assumée et documentée, pas un choix caché.
- ZINB est un modèle réputé difficile à faire converger : l'ajustement
  essaie plusieurs optimiseurs en cascade, et s'amorce à partir d'un ZIP
  déjà ajusté (point de départ plus stable) avant d'ajouter le paramètre
  de dispersion.
"""

from __future__ import annotations

import uuid
import warnings
from datetime import datetime, timezone

import numpy as np
import pandas as pd
from fastapi import HTTPException
from scipy.special import gammaln

from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder
from sklearn.model_selection import KFold

from backend.constants import DEFAULTS
from backend.ml_registry import MODEL_REGISTRY, PRECHECK_LABELS
from backend.session_store import get_value, set_value

RANDOM_STATE = DEFAULTS.get("RANDOM_STATE", 42)

_KIND_BY_MODEL = {
    "reg_poisson": "poisson",
    "reg_negbin": "negbin",
    "reg_zip": "zip",
    "reg_zinb": "zinb",
}
_KIND_LABELS = {
    "poisson": "Poisson",
    "negbin": "binomiale négative",
    "zip": "Poisson à inflation de zéros",
    "zinb": "binomiale négative à inflation de zéros",
}


# ======================================================================
#  Prétraitement — matrice de plan économétrique (identique à la classif.)
# ======================================================================

def _econ_preprocessor(numeric_cols, categorical_cols) -> ColumnTransformer:
    """Imputation, PAS de standardisation, one-hot avec suppression de la
    première modalité (coefficients interprétables en unités d'origine)."""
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


# ======================================================================
#  Vraisemblance de Poisson (utilisée pour une déviance comparable entre
#  les quatre modèles — voir note en tête de fichier)
# ======================================================================

def _poisson_loglik_terms(y: np.ndarray, mu: np.ndarray) -> np.ndarray:
    mu = np.clip(np.asarray(mu, dtype=float), 1e-10, None)
    y = np.asarray(y, dtype=float)
    return y * np.log(mu) - mu - gammaln(y + 1)


def _poisson_saturated_loglik_terms(y: np.ndarray) -> np.ndarray:
    y = np.asarray(y, dtype=float)
    term = np.where(y > 0, y * np.log(np.where(y > 0, y, 1.0)), 0.0)
    return term - y - gammaln(y + 1)


def _mean_deviance(y: np.ndarray, mu: np.ndarray) -> float:
    """Déviance MOYENNE (par observation), référence = modèle saturé de
    Poisson — voir note méthodologique en tête de fichier."""
    sat = _poisson_saturated_loglik_terms(y)
    fit = _poisson_loglik_terms(y, mu)
    return float(np.mean(2.0 * (sat - fit)))


# ======================================================================
#  Ajustement des quatre modèles (statsmodels) — cascade d'optimiseurs
#  robuste pour les modèles à vraisemblance maximisée (negbin, ZIP, ZINB)
# ======================================================================

_DISCRETE_FIT_ATTEMPTS = [
    dict(disp=0, maxiter=200),
    dict(method="bfgs", maxiter=500, disp=0),
    dict(method="lbfgs", maxiter=1000, disp=0),
    dict(method="nm", maxiter=3000, disp=0),
]


def _safe_fit_discrete(model, start_params=None):
    """Essaie plusieurs optimiseurs ; retient le premier résultat à la fois
    fini (log-vraisemblance) ET dont les erreurs-types sont calculables.
    À défaut, retourne le meilleur résultat fini trouvé (avec erreurs-types
    éventuellement indisponibles) plutôt que d'échouer silencieusement."""
    best = None
    for kw in _DISCRETE_FIT_ATTEMPTS:
        call_kw = dict(kw)
        if start_params is not None:
            call_kw["start_params"] = start_params
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                res = model.fit(**call_kw)
        except Exception:
            continue
        if not np.isfinite(res.llf):
            continue
        if np.all(np.isfinite(np.asarray(res.bse))):
            return res
        if best is None:
            best = res
    if best is not None:
        return best
    raise HTTPException(
        status_code=400,
        detail="L'estimation n'a pas convergé sur ces données pour ce modèle. "
               "Essayez avec moins de variables explicatives, davantage d'observations, "
               "ou un modèle plus simple (Poisson, binomiale négative) avant les versions à inflation de zéros.",
    )


def _fit_count_model(kind: str, y: np.ndarray, Xc: pd.DataFrame):
    """Ajuste le modèle demandé. Renvoie (result, exog_infl) — exog_infl
    est None sauf pour ZIP/ZINB (nécessaire ensuite pour predict())."""
    import statsmodels.api as sm

    if kind == "poisson":
        model = sm.GLM(y, Xc, family=sm.families.Poisson())
        try:
            res = model.fit()
        except Exception:
            try:
                res = model.fit(method="bfgs", maxiter=500, disp=0)
            except Exception as exc:
                raise HTTPException(
                    status_code=400,
                    detail="L'estimation n'a pas convergé sur ces données. "
                           "Vérifiez la cible et les variables explicatives choisies.",
                ) from exc
        return res, None

    if kind == "negbin":
        model = sm.NegativeBinomial(y, Xc, loglike_method="nb2")
        return _safe_fit_discrete(model), None

    if kind in ("zip", "zinb"):
        from statsmodels.discrete.count_model import ZeroInflatedPoisson, ZeroInflatedNegativeBinomialP
        exog_infl = pd.DataFrame({"infl_const": np.ones(len(y))},
                                 index=Xc.index if hasattr(Xc, "index") else None)
        if kind == "zip":
            model = ZeroInflatedPoisson(y, Xc, exog_infl=exog_infl, inflation="logit")
            res = _safe_fit_discrete(model)
        else:
            # Amorçage : un ZIP déjà ajusté est un point de départ bien plus
            # stable pour la binomiale négative à inflation de zéros, qui
            # peine souvent à converger depuis des valeurs par défaut.
            start = None
            try:
                zip_model = ZeroInflatedPoisson(y, Xc, exog_infl=exog_infl, inflation="logit")
                zip_res = _safe_fit_discrete(zip_model)
                start = np.concatenate([np.asarray(zip_res.params), [1.0]])
            except HTTPException:
                start = None
            model = ZeroInflatedNegativeBinomialP(y, Xc, exog_infl=exog_infl, inflation="logit")
            res = _safe_fit_discrete(model, start_params=start)
        return res, exog_infl

    raise ValueError(f"kind inconnu : {kind}")


def _predict_mu_fitted(kind: str, res, Xc: pd.DataFrame, exog_infl: pd.DataFrame | None) -> np.ndarray:
    if kind in ("zip", "zinb"):
        return np.clip(np.asarray(res.predict(Xc, exog_infl=exog_infl)), 0.0, None)
    return np.clip(np.asarray(res.predict(Xc)), 0.0, None)


# ======================================================================
#  Validation croisée K-Fold (train uniquement, jamais le test)
# ======================================================================

def _cv_count(kind: str, Xt: pd.DataFrame, y: np.ndarray, cv_folds: int):
    """K-Fold non stratifié : ajuste un nouveau modèle par pli, calcule
    déviance / MAE / RMSE sur le pli de validation, et renvoie aussi les
    prédictions out-of-fold (pour les diagnostics)."""
    import statsmodels.api as sm

    kf = KFold(n_splits=cv_folds, shuffle=True, random_state=RANDOM_STATE)
    Xt = Xt.reset_index(drop=True)
    yv = np.asarray(y, dtype=float)
    n = len(yv)
    oof = np.full(n, np.nan)
    fold_rows = []

    for tr, va in kf.split(Xt):
        Xc_tr = sm.add_constant(Xt.iloc[tr], has_constant="add")
        Xc_va = sm.add_constant(Xt.iloc[va], has_constant="add").reindex(columns=Xc_tr.columns, fill_value=0.0)
        res, _exog_infl_tr = _fit_count_model(kind, yv[tr], Xc_tr)
        exog_infl_va = pd.DataFrame({"infl_const": np.ones(len(va))}) if kind in ("zip", "zinb") else None
        mu = _predict_mu_fitted(kind, res, Xc_va, exog_infl_va)
        mu = np.clip(mu, 1e-6, None)
        oof[va] = mu
        fold_rows.append({
            "deviance": _mean_deviance(yv[va], mu),
            "mae": float(np.mean(np.abs(yv[va] - mu))),
            "rmse": float(np.sqrt(np.mean((yv[va] - mu) ** 2))),
        })

    metrics = {}
    for key in ("deviance", "mae", "rmse"):
        vals = [r[key] for r in fold_rows]
        metrics[key] = {"mean": float(np.mean(vals)), "std": float(np.std(vals))}
    return metrics, oof


# ======================================================================
#  Résumé complet (coefficients, IRR, dispersion, AIC/BIC) — train entier
# ======================================================================

def _humanize_param_name(name: str) -> str:
    if name == "const":
        return "(constante)"
    if name == "alpha":
        return "Dispersion (alpha)"
    if isinstance(name, str) and name.startswith("inflate_"):
        base = name[len("inflate_"):]
        base = "(constante)" if base == "infl_const" else base
        return f"Inflation : {base}"
    return str(name)


def _param_group(name: str) -> str:
    if name == "alpha":
        return "dispersion"
    if isinstance(name, str) and name.startswith("inflate_"):
        return "inflation"
    return "main"


def _dispersion_test(y: np.ndarray, mu: np.ndarray) -> dict:
    """Test de surdispersion de Cameron & Trivedi (1990) : régression
    auxiliaire de ((y-mu)² - y) / mu sur mu (sans constante). Un coefficient
    significativement positif indique une surdispersion (préférer la
    binomiale négative au Poisson)."""
    import statsmodels.api as sm
    y = np.asarray(y, dtype=float)
    mu_safe = np.clip(np.asarray(mu, dtype=float), 1e-6, None)
    z = ((y - mu_safe) ** 2 - y) / mu_safe
    try:
        aux = sm.OLS(z, mu_safe).fit()
        coef, se, pval = float(aux.params[0]), float(aux.bse[0]), float(aux.pvalues[0])
    except Exception:
        return {"coefficient": None, "std_error": None, "p_value": None,
                "conclusion": "indetermine", "message_fr": "Le test de surdispersion n'a pas pu être calculé sur ces données."}
    if pval < 0.05 and coef > 0:
        conclusion = "surdispersion_detectee"
        msg = ("Le test de Cameron-Trivedi détecte une surdispersion significative "
               "(coefficient positif, p < 0,05) : la binomiale négative est préférable au Poisson.")
    else:
        conclusion = "pas_de_surdispersion"
        msg = "Le test de Cameron-Trivedi ne détecte pas de surdispersion significative : le Poisson est adapté."
    return {"coefficient": coef, "std_error": se, "p_value": pval, "conclusion": conclusion, "message_fr": msg}


def _build_count_summary(kind: str, res, exog_infl, y: np.ndarray, Xc: pd.DataFrame) -> dict | None:
    try:
        names = list(getattr(res.model, "exog_names", []))
        params = np.asarray(res.params)
        if len(names) != len(params):
            # Garde-fou : si l'ordre attendu diffère, on retombe sur des
            # libellés génériques plutôt que de mal étiqueter un coefficient.
            names = [f"paramètre {i + 1}" for i in range(len(params))]
        bse = np.asarray(res.bse)
        pvals = np.asarray(res.pvalues)
        conf = np.asarray(res.conf_int())

        main_rows, infl_rows, alpha_value = [], [], None
        for i, raw_name in enumerate(names):
            group = _param_group(raw_name)
            if group == "dispersion":
                alpha_value = float(params[i])
                continue
            row = {
                "variable": _humanize_param_name(raw_name),
                "coefficient": float(params[i]),
                "std_error": float(bse[i]) if np.isfinite(bse[i]) else None,
                "p_value": float(pvals[i]) if np.isfinite(pvals[i]) else None,
                "rate_ratio": float(np.exp(params[i])),
                "irr_ci_low": float(np.exp(conf[i][0])) if np.all(np.isfinite(conf[i])) else None,
                "irr_ci_high": float(np.exp(conf[i][1])) if np.all(np.isfinite(conf[i])) else None,
            }
            (infl_rows if group == "inflation" else main_rows).append(row)

        mu_hat = _predict_mu_fitted(kind, res, Xc, exog_infl)
        deviance = float(np.sum(2.0 * (_poisson_saturated_loglik_terms(y) - _poisson_loglik_terms(y, mu_hat))))
        llf = float(res.llf)
        k = len(params)
        n = len(y)
        aic = float(-2 * llf + 2 * k)
        bic = float(-2 * llf + k * np.log(n))

        overdispersion_test = _dispersion_test(y, mu_hat) if kind == "poisson" else None

        infl_note = (" Les coefficients d'inflation s'interprètent comme des odds ratios : probabilité "
                     "d'appartenir au groupe des « zéros structurels » (jamais d'événement)."
                     if infl_rows else "")

        return {
            "kind": kind,
            "kind_label_fr": _KIND_LABELS[kind],
            "coefficients": main_rows,
            "inflation_coefficients": infl_rows or None,
            "alpha": alpha_value,
            "deviance": deviance,
            "aic": aic,
            "bic": bic,
            "log_likelihood": llf,
            "n_obs": int(n),
            "overdispersion_test": overdispersion_test,
            "message_fr": (
                f"Modèle {_KIND_LABELS[kind]} estimé sur {n} observations. "
                "Un IRR (ratio de taux) > 1 augmente le nombre attendu d'événements, < 1 le diminue."
                + infl_note +
                " La déviance est calculée par rapport au modèle saturé de Poisson (repère comparatif commun "
                "aux quatre modèles de comptage) ; pour arbitrer entre eux, privilégiez l'AIC et le BIC, fondés "
                "sur la vraisemblance exacte de chaque modèle (plus petit = meilleur)."
            ),
        }
    except Exception:
        return None


# ======================================================================
#  Contrôles préalables propres au comptage
# ======================================================================

def count_prechecks(wanted: list[str], X_train: pd.DataFrame, y_train: pd.Series) -> list[dict]:
    results = []
    y_num = pd.to_numeric(y_train, errors="coerce")
    y = y_num.dropna()

    if "count_target" in wanted:
        is_int_like = bool(np.allclose(y, np.round(y))) if len(y) else True
        is_nonneg = bool((y >= 0).all()) if len(y) else True
        n_bad = int(y_num.isna().sum())
        if not is_int_like or not is_nonneg:
            status = "error"
            problems = []
            if not is_nonneg:
                problems.append("elle contient des valeurs négatives")
            if not is_int_like:
                problems.append("elle contient des valeurs non entières")
            msg = ("La cible ne ressemble pas à un comptage (entiers non négatifs) : "
                   + " et ".join(problems) + ". Utilisez la régression continue standard, ou le "
                     "sous-module « Positive asymétrique » si la cible est strictement positive et continue.")
        else:
            status, msg = "ok", "La cible est bien un comptage : des entiers non négatifs (nombre d'événements)."
        if n_bad:
            msg += f" ({n_bad} valeur(s) non numérique(s) écartée(s) pour ce contrôle.)"
        results.append({
            "id": "count_target",
            "label_fr": PRECHECK_LABELS.get("count_target", "Cible de comptage"),
            "status": status, "message_fr": msg,
            "details": {"is_integer_like": is_int_like, "is_nonneg": is_nonneg},
        })

    if "overdispersion" in wanted and len(y) > 1:
        mean_y = float(y.mean())
        var_y = float(y.var(ddof=1))
        ratio = (var_y / mean_y) if mean_y > 0 else None
        if ratio is None:
            status, msg = "warning", "Moyenne nulle ou négative : impossible de calculer le ratio variance/moyenne."
        elif ratio <= 1.5:
            status = "ok"
            msg = (f"Variance ≈ moyenne (ratio variance/moyenne = {ratio:.2f}) : équidispersion, le Poisson "
                   "est adapté. Règle de décision : ratio proche de 1 → Poisson ; nettement supérieur à 1 → "
                   "binomiale négative.")
        else:
            status = "warning"
            msg = (f"Variance nettement supérieure à la moyenne (ratio = {ratio:.2f}) : surdispersion. "
                   "Règle de décision : ratio proche de 1 → Poisson ; nettement supérieur à 1 → binomiale "
                   "négative (recommandée ici).")
        results.append({
            "id": "overdispersion",
            "label_fr": PRECHECK_LABELS.get("overdispersion", "Surdispersion"),
            "status": status, "message_fr": msg,
            "details": {"mean": mean_y, "variance": var_y, "ratio": round(ratio, 3) if ratio is not None else None},
        })

    if "zero_share" in wanted and len(y) > 0:
        mean_y = float(y.mean())
        observed_zero_share = float((y == 0).mean())
        expected_zero_share = float(np.exp(-mean_y)) if mean_y >= 0 else None
        excess = observed_zero_share - (expected_zero_share or 0.0)
        if expected_zero_share is not None and excess > 0.10:
            status = "warning"
            msg = (f"Part de zéros observée = {observed_zero_share * 100:.1f} % contre "
                   f"{expected_zero_share * 100:.1f} % attendus sous Poisson : excès marqué de zéros. "
                   "Envisagez un modèle à inflation de zéros (ZIP, ou binomiale négative à inflation de zéros).")
        else:
            status = "ok"
            msg = (f"Part de zéros observée = {observed_zero_share * 100:.1f} % contre "
                   f"{(expected_zero_share or 0) * 100:.1f} % attendus sous Poisson : pas d'excès marqué.")
        results.append({
            "id": "zero_share",
            "label_fr": PRECHECK_LABELS.get("zero_share", "Part de zéros"),
            "status": status, "message_fr": msg,
            "details": {"observed_pct": round(observed_zero_share * 100, 1),
                        "expected_pct": round((expected_zero_share or 0) * 100, 1)},
        })

    return results


# ======================================================================
#  Entraînement (appelé par ml_utils.train_model quand submodule = "count")
# ======================================================================

def train_count_model(session_id: str, model_id: str, preset: str | None,
                      params: dict | None, cv_folds: int = 5) -> dict:
    from backend import ml_utils  # import paresseux : évite la boucle d'import
    import statsmodels.api as sm

    entry = MODEL_REGISTRY[model_id]
    kind = _KIND_BY_MODEL[model_id]
    X_train, y_train, _, _, setup = ml_utils._split_frames(session_id)

    y_num = pd.to_numeric(y_train, errors="coerce")
    mask = y_num.notna()
    X_train, y_num = X_train.loc[mask], y_num.loc[mask]

    if len(y_num) and (not np.allclose(y_num, np.round(y_num)) or (y_num < 0).any()):
        raise HTTPException(
            status_code=400,
            detail="La régression de comptage exige une cible entière et non négative (nombre "
                   "d'événements). Vérifiez la variable choisie, ou revenez à la régression continue "
                   "standard / positive asymétrique.",
        )
    y_train_num = y_num.round().astype(float)

    if len(y_train_num) < max(20, 2 * cv_folds):
        raise HTTPException(status_code=400,
                            detail="Trop peu d'observations d'entraînement valides pour une validation croisée fiable.")

    effective = ml_utils.resolve_params(model_id, preset, params)
    numeric, categorical = ml_utils._feature_types(X_train)

    pre = _econ_preprocessor(numeric, categorical).fit(X_train)
    all_cols = [str(c) for c in pre.get_feature_names_out()]
    Xt_full = pd.DataFrame(np.asarray(pre.transform(X_train), dtype=float), columns=all_cols)
    keep = [c for c in Xt_full.columns if Xt_full[c].std() > 0]
    if not keep:
        raise HTTPException(status_code=400,
                            detail="Aucune variable explicative exploitable après prétraitement (toutes quasi constantes).")
    Xt = Xt_full[keep].reset_index(drop=True)

    # --- Validation croisée (K-Fold non stratifié, sur le train uniquement) ---
    metrics, oof = _cv_count(kind, Xt, y_train_num.values, cv_folds)

    # --- Ajustement final sur tout le train ---
    Xc = sm.add_constant(Xt, has_constant="add")
    res, exog_infl = _fit_count_model(kind, y_train_num.values, Xc)

    # --- Baseline automatique : reg_poisson (sauf si c'est déjà le modèle choisi) ---
    baseline_payload = None
    baseline_id = entry.get("baseline_id")
    if baseline_id and baseline_id != model_id:
        b_metrics, _ = _cv_count(_KIND_BY_MODEL[baseline_id], Xt, y_train_num.values, cv_folds)
        baseline_payload = {"model_id": baseline_id, "label": MODEL_REGISTRY[baseline_id]["label"], "metrics": b_metrics}

    summary = _build_count_summary(kind, res, exog_infl, y_train_num.values, Xc)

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
        "coefficients": None,
        "summary": summary,
        "is_frozen": False,
        "test_metrics": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        # --- objets internes (jamais sérialisés en JSON — public_run() les retire) ---
        "_count_kind": kind,
        "_preprocessor": pre,
        "_all_columns": all_cols,
        "_keep_columns": keep,
        "_result": res,
        "_oof": {"index": list(X_train.index), "y": [float(v) for v in y_train_num.values],
                 "y_pred": [float(v) for v in oof]},
        "_features": {"numeric": numeric, "categorical": categorical, "all": list(X_train.columns)},
    }
    runs = ml_utils.get_runs(session_id)
    runs[run_id] = run
    set_value(session_id, "modeling_runs", runs)
    return run


# ======================================================================
#  Diagnostics (prédictions de validation out-of-fold — jamais le test)
# ======================================================================

def compute_diagnostics_count(session_id: str, run_id: str) -> dict:
    from backend import ml_utils
    from scipy.stats import poisson as sp_poisson

    run = ml_utils.get_run(session_id, run_id)
    y = np.asarray(run["_oof"]["y"], dtype=float)
    mu = np.asarray(run["_oof"]["y_pred"], dtype=float)

    dev_terms = 2.0 * (_poisson_saturated_loglik_terms(y) - _poisson_loglik_terms(y, mu))
    dev_resid = np.sign(y - mu) * np.sqrt(np.clip(dev_terms, 0, None))

    rvf = ml_utils._sample_points([{"fitted": float(f), "residual": float(r)} for f, r in zip(mu, dev_resid)])
    ovp = ml_utils._sample_points([{"y": float(a), "y_pred": float(b)} for a, b in zip(y, mu)])
    lo, hi = float(min(y.min(), mu.min())), float(max(y.max(), mu.max()))

    # --- Rootogramme simplifié : effectifs observés vs attendus (sous Poisson) par valeur de comptage ---
    kmax = int(min(20, max(float(y.max()) if len(y) else 0, 5)))
    obs_counts = [int((y == k).sum()) for k in range(kmax + 1)]
    exp_counts = [float(sp_poisson.pmf(k, mu).sum()) for k in range(kmax + 1)]
    rootogram = [{"count": k, "observed": obs_counts[k], "expected": round(exp_counts[k], 1)}
                for k in range(kmax + 1)]

    return {
        "run_id": run_id,
        "deviance_residuals_vs_fitted": {
            "points": rvf,
            "message_fr": "Les résidus de déviance doivent former un nuage sans structure autour de zéro. "
                          "Un motif en éventail ou une courbure suggère un modèle mal spécifié (essayez la "
                          "binomiale négative, ou une version à inflation de zéros).",
        },
        "observed_vs_predicted": {
            "points": ovp,
            "identity": {"min": lo, "max": hi},
            "message_fr": "Plus les points sont proches de la diagonale y = x, meilleures sont les prédictions.",
        },
        "rootogram": {
            "bars": rootogram,
            "message_fr": "Comparaison des effectifs observés et attendus (sous Poisson, moyenne des "
                          "probabilités prédites) pour chaque valeur de comptage. Un grand écart au "
                          "voisinage de 0 signale un excès de zéros non capté par le modèle : envisagez "
                          "une version à inflation de zéros.",
        },
    }


# ======================================================================
#  Transformation de nouvelles données (test, prédiction) — mêmes règles
# ======================================================================

def _transform_new(run: dict, X_new: pd.DataFrame) -> pd.DataFrame:
    pre = run["_preprocessor"]
    Xt_full = pd.DataFrame(np.asarray(pre.transform(X_new), dtype=float), columns=run["_all_columns"])
    return Xt_full[run["_keep_columns"]].reset_index(drop=True)


def _predict_mu_new(run: dict, Xt: pd.DataFrame) -> np.ndarray:
    import statsmodels.api as sm
    Xc = sm.add_constant(Xt, has_constant="add").reindex(columns=["const"] + run["_keep_columns"], fill_value=0.0)
    exog_infl = pd.DataFrame({"infl_const": np.ones(len(Xc))}) if run["_count_kind"] in ("zip", "zinb") else None
    return _predict_mu_fitted(run["_count_kind"], run["_result"], Xc, exog_infl)


# ======================================================================
#  Évaluation finale sur le jeu de test (action unique — fige le run)
# ======================================================================

def evaluate_on_test_count(session_id: str, run_id: str) -> dict:
    from backend import ml_utils
    run = ml_utils.get_run(session_id, run_id)
    if run.get("is_frozen"):
        raise HTTPException(
            status_code=400,
            detail="Ce modèle est déjà figé : il a été évalué sur le jeu de test. "
                   "Pour continuer à expérimenter, entraînez un nouveau modèle (on n'optimise jamais sur le test).",
        )
    _, _, X_test, y_test, _ = ml_utils._split_frames(session_id)
    y_test = pd.to_numeric(y_test, errors="coerce")
    mask = y_test.notna()
    X_test, y_test = X_test.loc[mask], y_test.loc[mask]
    if len(y_test) == 0:
        raise HTTPException(status_code=400, detail="Le jeu de test ne contient aucune observation valide.")

    Xt_new = _transform_new(run, X_test)
    mu = _predict_mu_new(run, Xt_new)
    y_true = y_test.values.astype(float)

    run["test_metrics"] = {
        "deviance": _mean_deviance(y_true, mu),
        "mae": float(np.mean(np.abs(y_true - mu))),
        "rmse": float(np.sqrt(np.mean((y_true - mu) ** 2))),
        "n_test": int(len(y_true)),
    }
    run["is_frozen"] = True
    run["frozen_at"] = datetime.now(timezone.utc).isoformat()
    runs = ml_utils.get_runs(session_id)
    runs[run_id] = run
    set_value(session_id, "modeling_runs", runs)
    return run


# ======================================================================
#  Prédiction sur de nouvelles données (saisie manuelle ou fichier)
# ======================================================================

def predict_rows_count(run: dict, new_df: pd.DataFrame) -> pd.DataFrame:
    expected = run["_features"]["all"]
    missing = [c for c in expected if c not in new_df.columns]
    if missing:
        raise HTTPException(status_code=400,
                            detail="Colonnes manquantes dans les données à prédire : " + ", ".join(missing))
    X = new_df[expected].copy()
    for col in run["_features"]["numeric"]:
        X[col] = pd.to_numeric(X[col], errors="coerce")
    Xt = _transform_new(run, X)
    mu = _predict_mu_new(run, Xt)
    out = new_df.copy()
    out["prediction"] = mu
    return out


# ======================================================================
#  Rapport de résultats (HTML autonome, imprimable en PDF)
# ======================================================================

def build_report_html_count(session_id: str, run_id: str, prechecks: list[dict] | None = None) -> str:
    from backend import ml_utils
    run = ml_utils.get_run(session_id, run_id)
    setup = ml_utils.get_setup(session_id)
    entry = MODEL_REGISTRY[run["model_id"]]
    fmt = ml_utils._fmt

    def metric_row(name, m):
        return f"<tr><td>{name}</td><td class='num'>{fmt(m['mean'])}</td><td class='num'>± {fmt(m['std'], 3)}</td></tr>"

    val_rows = "".join(metric_row(k.upper(), m) for k, m in run["validation_metrics"].items())

    baseline_html = ""
    if run.get("baseline"):
        b = run["baseline"]
        b_rows = "".join(metric_row(k.upper(), m) for k, m in b["metrics"].items())
        baseline_html = (
            f"<h3>Modèle de référence (baseline) : {b['label']}</h3>"
            f"<table><tr><th>Métrique</th><th>Validation croisée</th><th>Écart-type</th></tr>{b_rows}</table>"
        )

    s = run.get("summary")
    coef_html = ""
    if s:
        rows = "".join(
            f"<tr><td>{r['variable']}</td><td class='num'>{fmt(r['coefficient'])}</td>"
            f"<td class='num'>{fmt(r['std_error'])}</td><td class='num'>{fmt(r['p_value'], 3)}</td>"
            f"<td class='num'>{fmt(r['rate_ratio'])}</td>"
            f"<td class='num'>[{fmt(r['irr_ci_low'])} ; {fmt(r['irr_ci_high'])}]</td></tr>"
            for r in s["coefficients"])
        coef_html = (
            "<h2>Coefficients estimés</h2>"
            "<table><tr><th>Variable</th><th>Coef.</th><th>Erreur-type</th><th>p-value</th>"
            f"<th>IRR (ratio de taux)</th><th>IC 95 %</th></tr>{rows}</table>"
        )
        if s.get("inflation_coefficients"):
            irows = "".join(
                f"<tr><td>{r['variable']}</td><td class='num'>{fmt(r['coefficient'])}</td>"
                f"<td class='num'>{fmt(r['std_error'])}</td><td class='num'>{fmt(r['p_value'], 3)}</td>"
                f"<td class='num'>{fmt(r['rate_ratio'])}</td></tr>"
                for r in s["inflation_coefficients"])
            coef_html += (
                "<h3>Partie « inflation » (probabilité de zéro structurel)</h3>"
                f"<table><tr><th>Variable</th><th>Coef.</th><th>Erreur-type</th><th>p-value</th>"
                f"<th>Odds ratio</th></tr>{irows}</table>"
            )
        if s.get("alpha") is not None:
            coef_html += f"<p class='note'>Paramètre de dispersion estimé (alpha) = {fmt(s['alpha'])}.</p>"
        coef_html += (
            f"<p class='note'>Déviance = {fmt(s['deviance'])} (repère Poisson) · "
            f"AIC = {fmt(s['aic'])} · BIC = {fmt(s['bic'])} · "
            f"log-vraisemblance = {fmt(s['log_likelihood'])} · n = {s['n_obs']}. {s['message_fr']}</p>"
        )
        if s.get("overdispersion_test"):
            t = s["overdispersion_test"]
            coef_html += (
                f"<p class='note'>Test de surdispersion de Cameron-Trivedi : coefficient = {fmt(t['coefficient'])}, "
                f"p = {fmt(t['p_value'], 3)}. {t['message_fr']}</p>"
            )

    test_html = "<p class='note'>Ce modèle n'a pas été évalué sur le jeu de test.</p>"
    if run.get("is_frozen") and run.get("test_metrics"):
        t = run["test_metrics"]
        test_html = (
            "<table><tr><th>Métrique</th><th>Jeu de test</th></tr>"
            f"<tr><td>Déviance</td><td class='num'>{fmt(t['deviance'])}</td></tr>"
            f"<tr><td>MAE</td><td class='num'>{fmt(t['mae'])}</td></tr>"
            f"<tr><td>RMSE</td><td class='num'>{fmt(t['rmse'])}</td></tr></table>"
            f"<p class='note'>Évaluation réalisée une seule fois, sur {t['n_test']} observations de test.</p>"
        )

    hypo_html = "".join(f"<li>{h}</li>" for h in entry["hypotheses"])
    prechecks_html = ""
    if prechecks:
        status_fr = {"ok": "OK", "warning": "Attention", "error": "Problème"}
        rows = "".join(
            f"<tr><td>{c['label_fr']}</td><td>{status_fr.get(c['status'], c['status'])}</td><td>{c['message_fr']}</td></tr>"
            for c in prechecks)
        prechecks_html = (
            "<h2>Contrôles préalables</h2>"
            f"<table><tr><th>Contrôle</th><th>Statut</th><th>Détail</th></tr>{rows}</table>"
        )

    params_html = "".join(f"<tr><td>{k}</td><td class='num'>{v}</td></tr>" for k, v in run["params"].items()) \
        or "<tr><td colspan='2'>Aucun hyperparamètre (réglages par défaut).</td></tr>"

    generated = datetime.now(timezone.utc).strftime("%d/%m/%Y %H:%M UTC")
    n_train, n_test = len(setup["train_idx"]), len(setup["test_idx"])

    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>Rapport de résultats : {entry['label']}</title>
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

{coef_html}

<h2>Évaluation finale sur le jeu de test</h2>
{test_html}

<p class="note">Rapport généré automatiquement à partir des seuls résultats calculés par l'application ; aucun chiffre n'est estimé ou inventé.</p>
</body>
</html>"""
