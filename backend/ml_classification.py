"""
ISSEA Data Management — Classification supervisée (page Modélisation, phases M2 & M3).

Séparé de ml_utils.py pour garder chaque fichier lisible :
- M2 (prompt 022) : classification binaire — 9 classifieurs, CV stratifiée,
  métriques ordonnées (jamais l'accuracy seule), déséquilibre (hiérarchie :
  seuil → pondération → rééchantillonnage), matrice de confusion, ROC/PR,
  calibration, réglage du seuil de décision (validation, jamais le test).
- M3 (prompt 023) : logit multinomial (statsmodels MNLogit — RRR, effets
  marginaux AME/MEM, test d'IIA de Hausman) et logit ordonné (OrderedModel —
  odds ratios, cutpoints, test de Brant), + classifieurs ML multiclasses.

Toutes les transformations vivent DANS des pipelines sklearn ajustés sur le
train uniquement (anti-fuite). Les modèles statsmodels utilisent une matrice
de plan « économétrique » dédiée : imputation + one-hot AVEC suppression de la
première modalité (piège des variables muettes) et SANS standardisation, pour
des coefficients interprétables en unités d'origine.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

import numpy as np
import pandas as pd
from fastapi import HTTPException

from sklearn.base import BaseEstimator, ClassifierMixin, clone
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.model_selection import StratifiedKFold
from sklearn.linear_model import LogisticRegression
from sklearn.discriminant_analysis import LinearDiscriminantAnalysis
from sklearn.naive_bayes import GaussianNB
from sklearn.neighbors import KNeighborsClassifier
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier
from sklearn.svm import SVC
from sklearn.utils.class_weight import compute_sample_weight
from sklearn.metrics import (
    roc_auc_score, average_precision_score, f1_score, balanced_accuracy_score,
    accuracy_score, brier_score_loss, log_loss, confusion_matrix as sk_confusion,
    roc_curve as sk_roc_curve, precision_recall_curve,
)

from backend.constants import DEFAULTS
from backend.i18n import tr
from backend.ml_registry import (
    MODEL_REGISTRY, _localize_entry, metric_label, model_label, precheck_label,
)
from backend.session_store import get_value, set_value

RANDOM_STATE = DEFAULTS.get("RANDOM_STATE", 42)

# Ordres d'affichage des métriques — JAMAIS l'accuracy en tête (garde-fou 019).
METRIC_ORDER_BINARY = ["auc", "auc_pr", "f1", "balanced_accuracy", "accuracy", "brier", "log_loss"]
METRIC_ORDER_MULTI = ["f1_macro", "balanced_accuracy", "log_loss", "accuracy"]

def _metrics_note_binary() -> str:
    return tr("mdl.clf.metrics_note_binary")


def _metrics_note_multi() -> str:
    return tr("mdl.clf.metrics_note_multi")


def _intercept_label() -> str:
    return tr("mdl.intercept")


# ======================================================================
#  Wrappers sklearn-compatibles
# ======================================================================

class MetaClassifier(BaseEstimator, ClassifierMixin):
    """Enveloppe générique : encodage des étiquettes en entiers (requis par
    XGBoost) et/ou pondération « équilibrée » via sample_weight au fit
    (pour les estimateurs sans paramètre class_weight : gradient boosting,
    XGBoost, naïve Bayes)."""

    def __init__(self, estimator=None, balanced=False, encode_labels=False):
        self.estimator = estimator
        self.balanced = balanced
        self.encode_labels = encode_labels

    def fit(self, X, y):
        y = np.asarray(y)
        self.classes_ = np.unique(y)
        y_fit = np.searchsorted(self.classes_, y) if self.encode_labels else y
        est = clone(self.estimator)
        if self.balanced:
            w = compute_sample_weight("balanced", y)
            est.fit(X, y_fit, sample_weight=w)
        else:
            est.fit(X, y_fit)
        self.estimator_ = est
        return self

    def predict_proba(self, X):
        return self.estimator_.predict_proba(X)

    def predict(self, X):
        proba = self.predict_proba(X)
        return self.classes_[np.argmax(proba, axis=1)]


class MNLogitClassifier(BaseEstimator, ClassifierMixin):
    """Logit multinomial statsmodels, présenté comme un classifieur sklearn
    (pour réutiliser la même mécanique de validation croisée stratifiée).
    La catégorie de référence est TOUJOURS la première de classes_."""

    def __init__(self, reference=None, maxiter=300):
        self.reference = reference
        self.maxiter = maxiter

    def fit(self, X, y):
        import statsmodels.api as sm
        y = pd.Series(np.asarray(y)).astype(str)
        cats = sorted(y.unique())
        ref = str(self.reference) if self.reference is not None else y.value_counts().idxmax()
        if ref not in cats:
            raise HTTPException(status_code=400, detail=tr("mdl.clf.ref_absent", ref=ref))
        ordered = [ref] + [c for c in cats if c != ref]
        self.classes_ = np.array(ordered)
        codes = pd.Categorical(y, categories=ordered).codes
        Xc = np.column_stack([np.ones(len(y)), np.asarray(X, dtype=float)])
        try:
            self.result_ = sm.MNLogit(codes, Xc).fit(method="newton", maxiter=self.maxiter, disp=0)
        except Exception:
            self.result_ = sm.MNLogit(codes, Xc).fit(method="bfgs", maxiter=self.maxiter * 2, disp=0)
        return self

    def predict_proba(self, X):
        Xc = np.column_stack([np.ones(len(X)), np.asarray(X, dtype=float)])
        return np.asarray(self.result_.predict(Xc))

    def predict(self, X):
        return self.classes_[np.argmax(self.predict_proba(X), axis=1)]


class OrderedLogitClassifier(BaseEstimator, ClassifierMixin):
    """Logit ordonné statsmodels (OrderedModel, distr='logit'), avec ordre
    explicite des modalités fourni par l'utilisateur. classes_ suit cet ordre."""

    def __init__(self, class_order=None, maxiter=500):
        self.class_order = class_order
        self.maxiter = maxiter

    def fit(self, X, y):
        from statsmodels.miscmodels.ordinal_model import OrderedModel
        y = pd.Series(np.asarray(y)).astype(str)
        order = [str(c) for c in (self.class_order or sorted(y.unique()))]
        missing = sorted(set(y.unique()) - set(order))
        if missing:
            raise HTTPException(status_code=400,
                                detail=tr("mdl.clf.order_missing", names=", ".join(missing)))
        self.classes_ = np.array(order)
        yo = pd.Series(pd.Categorical(y, categories=order, ordered=True))
        Xdf = pd.DataFrame(np.asarray(X, dtype=float))
        self.result_ = OrderedModel(yo, Xdf, distr="logit").fit(method="bfgs", maxiter=self.maxiter, disp=0)
        self._n_exog = Xdf.shape[1]
        return self

    def predict_proba(self, X):
        Xdf = pd.DataFrame(np.asarray(X, dtype=float))
        return np.asarray(self.result_.predict(Xdf))

    def predict(self, X):
        return self.classes_[np.argmax(self.predict_proba(X), axis=1)]

class GeneralizedOrderedLogitClassifier(BaseEstimator, ClassifierMixin):
    """Logit ordinal généralisé (« gologit » non contraint) : un modèle logistique
    binaire distinct est estimé à CHAQUE seuil cumulatif (Y > seuil_k vs Y <= seuil_k),
    ce qui laisse le coefficient de chaque variable varier librement selon le seuil —
    contrairement au logit ordonné classique qui impose l'hypothèse des cotes
    proportionnelles (même coefficient à tous les seuils, cf. test de Brant).
    classes_ suit l'ordre fourni par l'utilisateur (class_order)."""

    def __init__(self, class_order=None, maxiter=200):
        self.class_order = class_order
        self.maxiter = maxiter

    def fit(self, X, y):
        import statsmodels.api as sm
        y = pd.Series(np.asarray(y)).astype(str)
        order = [str(c) for c in (self.class_order or sorted(y.unique()))]
        missing = sorted(set(y.unique()) - set(order))
        if missing:
            raise HTTPException(status_code=400,
                                detail=tr("mdl.clf.order_missing", names=", ".join(missing)))
        self.classes_ = np.array(order)
        K = len(order)
        Xc = np.column_stack([np.ones(len(y)), np.asarray(X, dtype=float)])
        rank = pd.Categorical(y, categories=order, ordered=True).codes  # 0..K-1

        self.results_ = []          # un résultat statsmodels par seuil (K-1 seuils)
        self.thresholds_ = []       # libellés "cat_k | cat_k+1"
        for k in range(K - 1):
            y_bin = (rank > k).astype(float)   # P(Y > seuil_k)
            try:
                res = sm.Logit(y_bin, Xc).fit(method="newton", maxiter=self.maxiter, disp=0)
            except Exception:
                res = sm.Logit(y_bin, Xc).fit(method="bfgs", maxiter=self.maxiter * 2, disp=0)
            self.results_.append(res)
            self.thresholds_.append(f"{order[k]} | {order[k + 1]}")
        self._n_exog = Xc.shape[1] - 1
        return self

    def _cum_probs(self, X):
        """P(Y <= seuil_k) pour chaque seuil, forcées croissantes (aucune garantie
        théorique sans la contrainte des cotes proportionnelles — on la rétablit ici)."""
        Xc = np.column_stack([np.ones(len(X)), np.asarray(X, dtype=float)])
        p_gt = np.column_stack([res.predict(Xc) for res in self.results_])  # P(Y > seuil_k)
        cdf = 1.0 - p_gt
        cdf = np.maximum.accumulate(cdf, axis=1)
        return np.clip(cdf, 0.0, 1.0)

    def predict_proba(self, X):
        cdf = self._cum_probs(X)
        n = cdf.shape[0]
        full = np.column_stack([np.zeros(n), cdf, np.ones(n)])
        probs = np.clip(np.diff(full, axis=1), 0.0, None)
        return probs / probs.sum(axis=1, keepdims=True)

    def predict(self, X):
        return self.classes_[np.argmax(self.predict_proba(X), axis=1)]
    
# ======================================================================
#  Fabriques : estimateurs & pipelines
# ======================================================================

def _make_classifier(model_id: str, params: dict):
    p = dict(params or {})
    # « équilibré » (avec ou sans accent) → pondération inverse des effectifs de classe.
    cw = "balanced" if str(p.get("class_weight", "")).strip().lower() in ("equilibre", "équilibré", "balanced") else None

    if model_id == "clf_logistic":
        return LogisticRegression(C=float(p.get("C", 1.0)), class_weight=cw,
                                  max_iter=int(p.get("max_iter", 2000)), random_state=RANDOM_STATE)
    if model_id == "clf_lda":
        # « équilibré » = a priori uniformes sur les classes (chaque classe pèse pareil
        # dans la règle de décision) ; sinon on laisse LDA estimer les a priori sur le train.
        if cw:
            return _LDAUniformPriors()
        return LinearDiscriminantAnalysis()
    if model_id == "clf_naive_bayes":
        return MetaClassifier(GaussianNB(), balanced=bool(cw))
    if model_id == "clf_knn":
        return KNeighborsClassifier(n_neighbors=int(p.get("n_neighbors", 15)),
                                    weights=str(p.get("weights", "uniform")))
    if model_id == "clf_tree":
        return DecisionTreeClassifier(max_depth=int(p.get("max_depth", 6)),
                                      min_samples_leaf=int(p.get("min_samples_leaf", 5)),
                                      class_weight=cw, random_state=RANDOM_STATE)
    if model_id == "clf_random_forest":
        return RandomForestClassifier(n_estimators=int(p.get("n_estimators", 300)),
                                      max_depth=int(p.get("max_depth", 12)),
                                      min_samples_leaf=int(p.get("min_samples_leaf", 2)),
                                      class_weight=cw, random_state=RANDOM_STATE, n_jobs=-1)
    if model_id == "clf_gradient_boosting":
        base = GradientBoostingClassifier(n_estimators=int(p.get("n_estimators", 300)),
                                          learning_rate=float(p.get("learning_rate", 0.05)),
                                          max_depth=int(p.get("max_depth", 3)),
                                          random_state=RANDOM_STATE)
        return MetaClassifier(base, balanced=bool(cw))
    if model_id == "clf_xgboost":
        try:
            from xgboost import XGBClassifier
        except ImportError:
            raise HTTPException(status_code=400, detail=tr("mdl.clf.xgboost_missing"))
        base = XGBClassifier(n_estimators=int(p.get("n_estimators", 300)),
                             learning_rate=float(p.get("learning_rate", 0.05)),
                             max_depth=int(p.get("max_depth", 4)),
                             subsample=float(p.get("subsample", 0.9)),
                             random_state=RANDOM_STATE, n_jobs=-1, verbosity=0,
                             eval_metric="logloss")
        # XGBoost exige des étiquettes entières → encodage dans l'enveloppe
        return MetaClassifier(base, balanced=bool(cw), encode_labels=True)
    if model_id == "clf_catboost":
        try:
            from catboost import CatBoostClassifier
        except ImportError:
            raise HTTPException(status_code=400, detail=tr("mdl.clf.catboost_missing"))
        return CatBoostClassifier(iterations=int(p.get("iterations", 300)),
                                  learning_rate=float(p.get("learning_rate", 0.05)),
                                  depth=int(p.get("depth", 6)),
                                  auto_class_weights=("Balanced" if cw else None),
                                  random_state=RANDOM_STATE, verbose=False,
                                  allow_writing_files=False)
    if model_id == "clf_svm":
        return SVC(C=float(p.get("C", 1.0)), kernel=str(p.get("kernel", "rbf")),
                   class_weight=cw, probability=True, random_state=RANDOM_STATE)
    if model_id == "clf_mnlogit":
        return MNLogitClassifier(reference=p.get("reference_category") or None)
    if model_id == "clf_ologit":
        return OrderedLogitClassifier(class_order=p.get("_class_order"))
    if model_id == "clf_gologit":
        return GeneralizedOrderedLogitClassifier(class_order=p.get("_class_order"))
    raise HTTPException(status_code=400, detail=tr("mdl.clf.unknown_classifier", model_id=model_id))


class _LDAUniformPriors(BaseEstimator, ClassifierMixin):
    """LDA avec a priori uniformes (variante « équilibré » de class_weight)."""

    def fit(self, X, y):
        y = np.asarray(y)
        self.classes_ = np.unique(y)
        k = len(self.classes_)
        self.estimator_ = LinearDiscriminantAnalysis(priors=np.full(k, 1.0 / k)).fit(X, y)
        return self

    def predict_proba(self, X):
        return self.estimator_.predict_proba(X)

    def predict(self, X):
        return self.classes_[np.argmax(self.predict_proba(X), axis=1)]


def _sk_preprocessor(numeric_cols, categorical_cols) -> ColumnTransformer:
    """Prétraitement des classifieurs ML : imputation + standardisation (num),
    imputation + one-hot complet (cat) — identique à la régression M1."""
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


def _econ_preprocessor(numeric_cols, categorical_cols) -> ColumnTransformer:
    """Matrice de plan « économétrique » (statsmodels) : imputation, PAS de
    standardisation (coefficients en unités d'origine), one-hot avec drop de
    la première modalité (évite la colinéarité parfaite avec la constante)."""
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


def build_clf_pipeline(model_id: str, params: dict, numeric_cols, categorical_cols) -> Pipeline:
    entry = MODEL_REGISTRY[model_id]
    pre = _econ_preprocessor(numeric_cols, categorical_cols) if entry["engine"] == "statsmodels" \
        else _sk_preprocessor(numeric_cols, categorical_cols)
    return Pipeline([("preprocessor", pre), ("model", _make_classifier(model_id, params))])


def _pre_feature_names(fitted_pipeline: Pipeline) -> list[str]:
    return [str(n) for n in fitted_pipeline.named_steps["preprocessor"].get_feature_names_out()]


# ======================================================================
#  Validation croisée stratifiée : métriques par pli + probabilités OOF
# ======================================================================

def _positive_class(y: pd.Series) -> str:
    """Classe positive = la classe minoritaire du train (la plus utile à
    surveiller en cas de déséquilibre). Rappelée dans toutes les réponses."""
    return str(y.value_counts().idxmin())


def _binary_fold_metrics(y01: np.ndarray, p_pos: np.ndarray) -> dict:
    p_clip = np.clip(p_pos, 1e-12, 1 - 1e-12)
    y_hat = (p_pos >= 0.5).astype(int)
    single = len(np.unique(y01)) < 2
    return {
        "auc": None if single else float(roc_auc_score(y01, p_pos)),
        "auc_pr": None if single else float(average_precision_score(y01, p_pos)),
        "f1": float(f1_score(y01, y_hat, zero_division=0)),
        "balanced_accuracy": float(balanced_accuracy_score(y01, y_hat)),
        "accuracy": float(accuracy_score(y01, y_hat)),
        "brier": float(brier_score_loss(y01, p_pos)),
        "log_loss": float(log_loss(y01, np.column_stack([1 - p_clip, p_clip]), labels=[0, 1])),
    }


def _multi_fold_metrics(y_true: np.ndarray, proba: np.ndarray, classes: list[str]) -> dict:
    y_hat = np.asarray(classes)[np.argmax(proba, axis=1)]
    p_clip = np.clip(proba, 1e-12, 1 - 1e-12)
    p_clip = p_clip / p_clip.sum(axis=1, keepdims=True)
    return {
        "f1_macro": float(f1_score(y_true, y_hat, average="macro", zero_division=0)),
        "balanced_accuracy": float(balanced_accuracy_score(y_true, y_hat)),
        "log_loss": float(log_loss(y_true, p_clip, labels=classes)),
        "accuracy": float(accuracy_score(y_true, y_hat)),
    }


def _stratified_cv(pipeline: Pipeline, X: pd.DataFrame, y: pd.Series, cv_folds: int,
                   classes: list[str], positive: str | None):
    """Un seul passage : métriques par pli (moyenne ± écart-type) ET
    probabilités out-of-fold alignées sur `classes`."""
    min_count = int(y.value_counts().min())
    if min_count < cv_folds:
        raise HTTPException(status_code=400,
                            detail=tr("mdl.clf.rare_class_folds", n=min_count, folds=cv_folds))
    skf = StratifiedKFold(n_splits=cv_folds, shuffle=True, random_state=RANDOM_STATE)
    oof = np.zeros((len(y), len(classes)))
    fold_metrics = []
    Xv, yv = X.reset_index(drop=True), y.reset_index(drop=True)
    for tr, va in skf.split(Xv, yv):
        est = clone(pipeline).fit(Xv.iloc[tr], yv.iloc[tr])
        proba = np.asarray(est.predict_proba(Xv.iloc[va]))
        est_classes = [str(c) for c in est.named_steps["model"].classes_]
        aligned = np.zeros((len(va), len(classes)))
        for j, c in enumerate(est_classes):
            aligned[:, classes.index(c)] = proba[:, j]
        oof[va] = aligned
        y_fold = yv.iloc[va].astype(str).values
        if positive is not None:
            y01 = (y_fold == positive).astype(int)
            fold_metrics.append(_binary_fold_metrics(y01, aligned[:, classes.index(positive)]))
        else:
            fold_metrics.append(_multi_fold_metrics(y_fold, aligned, classes))
    order = METRIC_ORDER_BINARY if positive is not None else METRIC_ORDER_MULTI
    metrics = {}
    for key in order:
        vals = [m[key] for m in fold_metrics if m[key] is not None]
        metrics[key] = {"mean": float(np.mean(vals)), "std": float(np.std(vals))} if vals else {"mean": None, "std": None}
    return metrics, oof


# ======================================================================
#  Résumés statsmodels (logit binaire, MNLogit, logit ordonné)
# ======================================================================

def _null_log_likelihood(y: pd.Series) -> float:
    """Log-vraisemblance du modèle « intercepts seuls » : Σ n_k ln(n_k/n)."""
    counts = y.value_counts().values.astype(float)
    n = counts.sum()
    return float(np.sum(counts * np.log(counts / n)))


def _logit_summary(X_train: pd.DataFrame, y01: pd.Series, numeric, categorical, positive: str) -> dict | None:
    """Résumé économétrique du logit binaire (statsmodels Logit) sur le train :
    coefficients, p-values, odds ratios avec IC 95 %, pseudo-R² de McFadden."""
    try:
        import statsmodels.api as sm
        pre = _econ_preprocessor(numeric, categorical).fit(X_train)
        Xt = pd.DataFrame(np.asarray(pre.transform(X_train), dtype=float),
                          columns=[str(n) for n in pre.get_feature_names_out()])
        keep = [c for c in Xt.columns if Xt[c].std() > 0]
        Xt = sm.add_constant(Xt[keep], has_constant="add")
        res = sm.Logit(np.asarray(y01, dtype=float), Xt.values).fit(disp=0, maxiter=200)
        labels = [_intercept_label()] + keep
        conf = res.conf_int()
        rows = []
        for i, name in enumerate(labels):
            rows.append({
                "variable": name,
                "coefficient": float(res.params[i]),
                "std_error": float(res.bse[i]),
                "p_value": float(res.pvalues[i]),
                "odds_ratio": float(np.exp(res.params[i])),
                "or_ci_low": float(np.exp(conf[i][0])),
                "or_ci_high": float(np.exp(conf[i][1])),
            })
        return {
            "kind": "logit",
            "positive_class": positive,
            "coefficients": rows,
            "pseudo_r2": float(res.prsquared),
            "llr_pvalue": float(res.llr_pvalue),
            "n_obs": int(res.nobs),
            "message_fr": tr("mdl.clf.summary.logit", positive=positive),
        }
    except Exception:
        return None


def _mnlogit_summary(res, feature_names: list[str], classes: list[str], y_train: pd.Series) -> dict:
    """Résumé par équation (chaque modalité vs la référence = classes[0])."""
    params = np.asarray(res.params)           # (k_exog, K-1)
    bse = np.asarray(res.bse)
    pvals = np.asarray(res.pvalues)
    conf = np.asarray(res.conf_int())          # selon la version : (K-1, k_exog, 2) ou aplatie
    k_exog = params.shape[0]

    def _ci(i: int, j: int) -> tuple[float, float]:
        # i = variable (0..k_exog-1), j = équation / modalité (0..K-2)
        if conf.ndim == 3:                      # forme (K-1, k_exog, 2)
            return float(conf[j, i, 0]), float(conf[j, i, 1])
        lo, hi = conf[j * k_exog + i]           # forme aplatie, ordre équation-major
        return float(lo), float(hi)

    labels = [_intercept_label()] + feature_names
    reference = classes[0]
    equations = []
    for j, cat in enumerate(classes[1:]):
        rows = []
        for i in range(k_exog):
            lo, hi = _ci(i, j)
            rows.append({
                "variable": labels[i],
                "coefficient": float(params[i, j]),
                "std_error": float(bse[i, j]),
                "p_value": float(pvals[i, j]),
                "rrr": float(np.exp(params[i, j])),
                "rrr_ci_low": float(np.exp(lo)),
                "rrr_ci_high": float(np.exp(hi)),
            })
        equations.append({"category": cat, "vs_reference": reference, "rows": rows})
    ll0 = _null_log_likelihood(y_train.astype(str))
    llf = float(res.llf)
    return {
        "kind": "mnlogit",
        "reference": reference,
        "equations": equations,
        "log_likelihood": llf,
        "llr": float(2 * (llf - ll0)),
        "llr_pvalue": float(res.llr_pvalue) if getattr(res, "llr_pvalue", None) is not None else None,
        "pseudo_r2": float(1 - llf / ll0) if ll0 != 0 else None,
        "aic": float(res.aic),
        "bic": float(res.bic),
        "n_obs": int(res.nobs),
        "message_fr": tr("mdl.clf.summary.mnlogit", reference=reference),
    }


def _ologit_summary(clf: OrderedLogitClassifier, feature_names: list[str], y_train: pd.Series) -> dict:
    res = clf.result_
    n_exog = clf._n_exog
    params = np.asarray(res.params)
    bse = np.asarray(res.bse)
    pvals = np.asarray(res.pvalues)
    conf = np.asarray(res.conf_int())
    rows = []
    for i in range(n_exog):
        rows.append({
            "variable": feature_names[i],
            "coefficient": float(params[i]),
            "std_error": float(bse[i]),
            "p_value": float(pvals[i]),
            "odds_ratio": float(np.exp(params[i])),
            "or_ci_low": float(np.exp(conf[i][0])),
            "or_ci_high": float(np.exp(conf[i][1])),
        })
    order = [str(c) for c in clf.classes_]
    cuts = res.model.transform_threshold_params(params)[1:-1]  # seuils réels (sans ±inf)
    cutpoints = [{"between": f"{order[k]} | {order[k + 1]}", "value": float(cuts[k])}
                 for k in range(len(order) - 1)]
    ll0 = _null_log_likelihood(y_train.astype(str))
    llf = float(res.llf)
    return {
        "kind": "ologit",
        "class_order": order,
        "coefficients": rows,
        "cutpoints": cutpoints,
        "pseudo_r2": float(1 - llf / ll0) if ll0 != 0 else None,
        "log_likelihood": llf,
        "aic": float(res.aic),
        "bic": float(res.bic),
        "n_obs": int(res.nobs),
        "message_fr": tr("mdl.clf.summary.ologit", order=" < ".join(order)),
    }

def _gologit_summary(clf: GeneralizedOrderedLogitClassifier, feature_names: list[str], y_train: pd.Series) -> dict:
    """Un tableau de coefficients par seuil — pour comparer visuellement si une
    variable respecte ou non les cotes proportionnelles (comparer ses lignes
    d'un seuil à l'autre : si elles sont proches, l'hypothèse tenait à peu près)."""
    labels = [_intercept_label()] + feature_names
    thresholds = []
    for res, label in zip(clf.results_, clf.thresholds_):
        params = np.asarray(res.params)
        bse = np.asarray(res.bse)
        pvals = np.asarray(res.pvalues)
        conf = np.asarray(res.conf_int())
        rows = []
        for i, name in enumerate(labels):
            rows.append({
                "variable": name,
                "coefficient": float(params[i]),
                "std_error": float(bse[i]),
                "p_value": float(pvals[i]),
                "odds_ratio": float(np.exp(params[i])),
                "or_ci_low": float(np.exp(conf[i][0])),
                "or_ci_high": float(np.exp(conf[i][1])),
            })
        ll0 = _null_log_likelihood(pd.Series(res.model.endog))
        llf = float(res.llf)
        thresholds.append({
            "label": label,
            "rows": rows,
            "log_likelihood": llf,
            "pseudo_r2": float(1 - llf / ll0) if ll0 != 0 else None,
            "aic": float(res.aic),
            "bic": float(res.bic),
            "n_obs": int(res.nobs),
        })
    order = [str(c) for c in clf.classes_]
    return {
        "kind": "gologit",
        "class_order": order,
        "thresholds": thresholds,
        "message_fr": tr("mdl.clf.summary.gologit"),
    }

# ======================================================================
#  Entraînement (appelé par ml_utils.train_model quand task = classification)
# ======================================================================

def train_classifier(session_id: str, model_id: str, preset: str | None,
                     params: dict | None, cv_folds: int = 5) -> dict:
    from backend import ml_utils  # import local pour éviter la boucle d'imports

    entry = MODEL_REGISTRY[model_id]
    X_train, y_train, _, _, setup = ml_utils._split_frames(session_id)
    submodule = setup.get("submodule") or "binary"

    mask = y_train.notna()
    X_train, y_train = X_train.loc[mask], y_train.loc[mask].astype(str)
    n_classes = int(y_train.nunique())

    # --- Cohérence sous-module / cible / modèle ---
    if submodule == "binary" and n_classes != 2:
        raise HTTPException(status_code=400, detail=tr("mdl.clf.binary_needs_2", n=n_classes))
    if submodule in ("multinomial", "ordinal") and n_classes < 3:
        raise HTTPException(status_code=400, detail=tr("mdl.clf.needs_3plus"))
    if model_id == "clf_mnlogit" and n_classes < 3:
        raise HTTPException(status_code=400, detail=tr("mdl.clf.mnlogit_needs_3plus"))
    if model_id == "clf_ologit" and not setup.get("class_order"):
        raise HTTPException(status_code=400, detail=tr("mdl.clf.ologit_needs_order"))
    if model_id == "clf_gologit" and not setup.get("class_order"):
        raise HTTPException(status_code=400, detail=tr("mdl.clf.gologit_needs_order"))

    if len(y_train) < max(20, 2 * cv_folds):
        raise HTTPException(status_code=400, detail=tr("mdl.clf.too_few_obs_cv"))

    effective = ml_utils.resolve_params(model_id, preset, params)
    if model_id in ("clf_ologit", "clf_gologit"):
        effective = {**effective, "_class_order": setup.get("class_order")}
    if model_id == "clf_mnlogit" and not effective.get("reference_category"):
        effective["reference_category"] = str(y_train.value_counts().idxmax())

    numeric, categorical = ml_utils._feature_types(X_train)
    classes = [str(c) for c in sorted(y_train.unique())]
    if model_id in ("clf_ologit", "clf_gologit"):
        classes = [str(c) for c in setup["class_order"]]
    positive = _positive_class(y_train) if n_classes == 2 else None

    pipeline = build_clf_pipeline(model_id, effective, numeric, categorical)
    metrics, oof = _stratified_cv(pipeline, X_train, y_train, cv_folds, classes, positive)
    pipeline.fit(X_train, y_train)

    # --- Baseline automatique : logistique régularisée L2 (mêmes plis) ---
    baseline_payload = None
    baseline_id = entry.get("baseline_id")
    if baseline_id and baseline_id != model_id:
        b_entry = MODEL_REGISTRY[baseline_id]
        b_params = ml_utils.resolve_params(baseline_id, "equilibre", None)
        b_pipe = build_clf_pipeline(baseline_id, b_params, numeric, categorical)
        b_metrics, _ = _stratified_cv(b_pipe, X_train, y_train, cv_folds, classes, positive)
        baseline_payload = {"model_id": baseline_id, "label": b_entry["label"], "metrics": b_metrics}

    # --- Résumés économétriques ---
    summary = None
    if model_id == "clf_logistic" and n_classes == 2:
        y01 = (y_train == positive).astype(int)
        summary = _logit_summary(X_train, y01, numeric, categorical, positive)
    elif model_id == "clf_mnlogit":
        clf = pipeline.named_steps["model"]
        summary = _mnlogit_summary(clf.result_, _pre_feature_names(pipeline),
                                   [str(c) for c in clf.classes_], y_train)
        classes_ref_first = [str(c) for c in clf.classes_]
    elif model_id == "clf_ologit":
        summary = _ologit_summary(pipeline.named_steps["model"], _pre_feature_names(pipeline), y_train)
    elif model_id == "clf_gologit":
        summary = _gologit_summary(pipeline.named_steps["model"], _pre_feature_names(pipeline), y_train)

    run_id = str(uuid.uuid4())
    run = {
        "run_id": run_id,
        "model_id": model_id,
        "label": entry["label"],
        "task": "classification",
        "submodule": submodule,
        "preset": preset or ("personnalisé" if params else "equilibre"),
        "params": {k: v for k, v in effective.items() if not k.startswith("_")},
        "cv_folds": cv_folds,
        "classes": classes,
        "n_classes": n_classes,
        "positive_class": positive,
        "reference_category": effective.get("reference_category") if model_id == "clf_mnlogit" else None,
        "class_order": setup.get("class_order") if submodule == "ordinal" else None,
        "threshold": 0.5 if n_classes == 2 else None,
        "threshold_source": "default" if n_classes == 2 else None,
        "validation_metrics": metrics,
        "metrics_order": METRIC_ORDER_BINARY if n_classes == 2 else METRIC_ORDER_MULTI,
        "metrics_note_fr": _metrics_note_binary() if n_classes == 2 else _metrics_note_multi(),
        "baseline": baseline_payload,
        "coefficients": None,
        "summary": summary,
        "is_frozen": False,
        "test_metrics": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        # Objets internes (jamais sérialisés)
        "_pipeline": pipeline,
        "_oof": {"index": list(X_train.index), "y": [str(v) for v in y_train.values],
                 "proba": oof.tolist(), "classes": classes},
        "_features": {"numeric": numeric, "categorical": categorical, "all": list(X_train.columns)},
    }
    runs = ml_utils.get_runs(session_id)
    runs[run_id] = run
    set_value(session_id, "modeling_runs", runs)
    return run


# ======================================================================
#  Contrôles préalables propres à la classification
# ======================================================================

def classification_prechecks(wanted: list[str], X_train: pd.DataFrame, y_train: pd.Series) -> list[dict]:
    """Contrôles class_counts et separation (le reste vient de ml_utils)."""
    results = []
    y = y_train.dropna().astype(str)

    if "class_counts" in wanted:
        vc = y.value_counts()
        counts = [{"label": str(k), "count": int(v)} for k, v in vc.items()]
        ratio = float(vc.max() / vc.min()) if vc.min() > 0 else None
        small = [c["label"] for c in counts if c["count"] < 30]
        hierarchy = tr("mdl.clf.imbalance_hierarchy")
        msgs, status = [], "ok"
        if small:
            status = "warning"
            msgs.append(tr("mdl.clf.pc.small_classes", names=", ".join(small)))
        if ratio is not None and ratio >= 3:
            status = "warning"
            msgs.append(tr("mdl.clf.pc.imbalance", ratio=f"{ratio:.1f}", hierarchy=hierarchy))
        if not msgs:
            msgs.append(tr("mdl.clf.pc.counts_ok", ratio=f"{ratio:.1f}"))
        results.append({
            "id": "class_counts",
            "label_fr": precheck_label("class_counts"),
            "status": status,
            "message_fr": " ".join(msgs),
            "details": {"classes": counts, "imbalance_ratio": round(ratio, 2) if ratio else None,
                        "recommendation_fr": hierarchy if (ratio or 0) >= 3 else None},
        })

    if "separation" in wanted:
        suspects = []
        classes = sorted(y.unique())
        for col in X_train.columns:
            s = X_train[col]
            if pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s):
                if len(classes) == 2:
                    a = pd.to_numeric(s[y == classes[0]], errors="coerce").dropna()
                    b = pd.to_numeric(s[y == classes[1]], errors="coerce").dropna()
                    if len(a) >= 5 and len(b) >= 5 and (a.max() < b.min() or b.max() < a.min()):
                        suspects.append({"variable": str(col), "type": tr("mdl.feature_type.numeric"),
                                         "detail": tr("mdl.clf.pc.sep_numeric_detail")})
            else:
                tab = pd.crosstab(s.astype(str), y)
                pure = tab[(tab.gt(0).sum(axis=1) == 1) & (tab.sum(axis=1) >= 5)]
                if len(pure) > 0 and len(pure) == len(tab):
                    suspects.append({"variable": str(col), "type": tr("mdl.feature_type.categorical"),
                                     "detail": tr("mdl.clf.pc.sep_categorical_detail")})
        if suspects:
            status = "warning"
            msg = tr("mdl.clf.pc.separation_warn", names=", ".join(s["variable"] for s in suspects))
        else:
            status, msg = "ok", tr("mdl.clf.pc.separation_ok")
        results.append({
            "id": "separation",
            "label_fr": precheck_label("separation"),
            "status": status,
            "message_fr": msg,
            "details": {"per_variable": suspects},
        })

    return results


# ======================================================================
#  Diagnostics (probabilités de validation out-of-fold — jamais le test)
# ======================================================================

def _confusion_payload(y: np.ndarray, y_hat: np.ndarray, classes: list[str]) -> dict:
    mat = sk_confusion(y, y_hat, labels=classes)
    total = mat.sum() or 1
    cells = []
    for i, actual in enumerate(classes):
        for j, predicted in enumerate(classes):
            cells.append({"actual": actual, "predicted": predicted,
                          "count": int(mat[i, j]), "pct": round(100.0 * mat[i, j] / total, 1)})
    return {"classes": classes, "cells": cells, "n": int(total)}


def _downsample_curve(points: list[dict], cap: int = 200) -> list[dict]:
    if len(points) <= cap:
        return points
    idx = np.linspace(0, len(points) - 1, cap).astype(int)
    return [points[i] for i in idx]


def _youden_from_roc(fpr, tpr, thresholds):
    j = tpr - fpr
    k = int(np.argmax(j))
    thr = float(thresholds[k])
    if not np.isfinite(thr):
        thr = 1.0
    return {"threshold": round(min(max(thr, 0.0), 1.0), 4), "j": float(j[k]),
            "tpr": float(tpr[k]), "fpr": float(fpr[k])}


def compute_diagnostics_classification(session_id: str, run_id: str) -> dict:
    from backend import ml_utils
    run = ml_utils.get_run(session_id, run_id)
    oof = run["_oof"]
    classes = oof["classes"]
    y = np.asarray(oof["y"])
    proba = np.asarray(oof["proba"], dtype=float)

    if run["n_classes"] == 2:
        return _binary_diagnostics(run, y, proba, classes)
    return _multiclass_diagnostics(run, y, proba, classes)


def _binary_diagnostics(run: dict, y: np.ndarray, proba: np.ndarray, classes: list[str]) -> dict:
    positive = run["positive_class"]
    p_pos = proba[:, classes.index(positive)]
    y01 = (y == positive).astype(int)
    threshold = float(run.get("threshold") or 0.5)
    negative = [c for c in classes if c != positive][0]

    y_hat = np.where(p_pos >= threshold, positive, negative)
    confusion = _confusion_payload(y, y_hat, [negative, positive])

    fpr, tpr, thr = sk_roc_curve(y01, p_pos)
    auc = float(roc_auc_score(y01, p_pos))
    roc_points = _downsample_curve([{"fpr": float(a), "tpr": float(b)} for a, b in zip(fpr, tpr)])
    youden = _youden_from_roc(fpr, tpr, thr)

    prec, rec, _ = precision_recall_curve(y01, p_pos)
    auc_pr = float(average_precision_score(y01, p_pos))
    pr_points = _downsample_curve([{"recall": float(r), "precision": float(p)} for p, r in zip(prec, rec)])

    # Calibration par déciles de probabilité prédite
    df = pd.DataFrame({"p": p_pos, "y": y01})
    try:
        df["bin"] = pd.qcut(df["p"], q=10, duplicates="drop")
    except ValueError:
        df["bin"] = pd.cut(df["p"], bins=10)
    calib = [{"predicted_mean": float(g["p"].mean()), "observed_rate": float(g["y"].mean()), "count": int(len(g))}
             for _, g in df.groupby("bin", observed=True) if len(g) > 0]
    brier = float(brier_score_loss(y01, p_pos))

    # Distribution des probabilités par classe réelle
    edges = np.linspace(0, 1, 21)
    dist = []
    for i in range(20):
        lo, hi = edges[i], edges[i + 1]
        in_bin = (p_pos >= lo) & (p_pos < hi if i < 19 else p_pos <= hi)
        dist.append({"bin": f"{lo:.2f}–{hi:.2f}", "center": float((lo + hi) / 2),
                     positive: int(np.sum(in_bin & (y01 == 1))),
                     negative: int(np.sum(in_bin & (y01 == 0)))})

    # Table des seuils
    rows = []
    for t in np.arange(0.05, 0.951, 0.05):
        pred = (p_pos >= t).astype(int)
        tp = int(np.sum((pred == 1) & (y01 == 1)))
        fp = int(np.sum((pred == 1) & (y01 == 0)))
        fn = int(np.sum((pred == 0) & (y01 == 1)))
        tn = int(np.sum((pred == 0) & (y01 == 0)))
        precision = tp / (tp + fp) if tp + fp else 0.0
        recall = tp / (tp + fn) if tp + fn else 0.0
        spec = tn / (tn + fp) if tn + fp else 0.0
        f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
        rows.append({"threshold": round(float(t), 2), "precision": round(precision, 4),
                     "recall": round(recall, 4), "f1": round(f1, 4),
                     "youden_j": round(recall + spec - 1, 4)})

    return {
        "run_id": run["run_id"],
        "task": "classification",
        "n_classes": 2,
        "positive_class": positive,
        "threshold": threshold,
        "threshold_source": run.get("threshold_source"),
        "is_frozen": bool(run.get("is_frozen")),
        "confusion_matrix": {
            **confusion,
            "positive_class": positive,
            "message_fr": tr("mdl.clf.diag.confusion_binary", threshold=f"{threshold:.2f}", positive=positive),
        },
        "roc_curve": {
            "points": roc_points, "auc": auc, "youden": youden,
            "message_fr": tr("mdl.clf.diag.roc", auc=f"{auc:.3f}"),
        },
        "pr_curve": {
            "points": pr_points, "auc_pr": auc_pr,
            "message_fr": tr("mdl.clf.diag.pr", auc=f"{auc_pr:.3f}", positive=positive),
        },
        "calibration_curve": {
            "points": calib, "brier": brier,
            "message_fr": tr("mdl.clf.diag.calibration", brier=f"{brier:.4f}"),
        },
        "proba_distribution": {
            "bins": dist, "classes": [negative, positive],
            "message_fr": tr("mdl.clf.diag.proba_dist"),
        },
        "threshold_table": {
            "rows": rows, "youden_threshold": youden["threshold"],
            "message_fr": tr("mdl.clf.diag.threshold_table"),
        },
    }


def _multiclass_diagnostics(run: dict, y: np.ndarray, proba: np.ndarray, classes: list[str]) -> dict:
    y_hat = np.asarray(classes)[np.argmax(proba, axis=1)]
    confusion = _confusion_payload(y, y_hat, classes)
    pred_counts = [{"label": c, "count": int(np.sum(y_hat == c))} for c in classes]
    actual_counts = [{"label": c, "count": int(np.sum(y == c))} for c in classes]

    roc_ovr = []
    for j, c in enumerate(classes):
        y01 = (y == c).astype(int)
        if y01.sum() in (0, len(y01)):
            continue
        fpr, tpr, thr = sk_roc_curve(y01, proba[:, j])
        roc_ovr.append({
            "class": c,
            "auc": float(roc_auc_score(y01, proba[:, j])),
            "points": _downsample_curve([{"fpr": float(a), "tpr": float(b)} for a, b in zip(fpr, tpr)]),
            "youden": _youden_from_roc(fpr, tpr, thr),
        })

    metrics = _multi_fold_metrics(y, proba, classes)
    vc = pd.Series(y).value_counts()
    ratio = float(vc.max() / vc.min()) if vc.min() > 0 else None

    return {
        "run_id": run["run_id"],
        "task": "classification",
        "n_classes": len(classes),
        "is_frozen": bool(run.get("is_frozen")),
        "confusion_matrix": {
            **confusion,
            "message_fr": tr("mdl.clf.diag.confusion_multi"),
        },
        "class_predictions": {
            "predicted": pred_counts, "actual": actual_counts,
            "message_fr": tr("mdl.clf.diag.class_predictions"),
        },
        "roc_ovr": {
            "curves": roc_ovr,
            "message_fr": tr("mdl.clf.diag.roc_ovr"),
        },
        "metrics": {
            "values": metrics, "order": METRIC_ORDER_MULTI,
            "imbalance_ratio": round(ratio, 2) if ratio else None,
            "message_fr": _metrics_note_multi(),
        },
    }


# ======================================================================
#  Seuil de décision (validation uniquement ; refusé si le run est figé)
# ======================================================================

def set_threshold(session_id: str, run_id: str, threshold: float) -> dict:
    from backend import ml_utils
    run = ml_utils.get_run(session_id, run_id)
    if run.get("task") != "classification" or run.get("n_classes") != 2:
        raise HTTPException(status_code=400, detail=tr("mdl.clf.threshold.binary_only"))
    if run.get("is_frozen"):
        raise HTTPException(status_code=400, detail=tr("mdl.clf.threshold.locked"))
    if not (0.0 < threshold < 1.0):
        raise HTTPException(status_code=400, detail=tr("mdl.clf.threshold.range"))
    run["threshold"] = float(threshold)
    run["threshold_source"] = "validation"
    runs = ml_utils.get_runs(session_id)
    runs[run_id] = run
    set_value(session_id, "modeling_runs", runs)
    return {"run_id": run_id, "threshold": run["threshold"],
            "threshold_source": run["threshold_source"],
            "message_fr": tr("mdl.clf.threshold.set_msg", threshold=f"{threshold:.2f}")}


# ======================================================================
#  Effets marginaux (MNLogit : get_margeff ; logit ordonné : numérique + delta)
# ======================================================================

def marginal_effects(session_id: str, run_id: str, at: str = "average") -> dict:
    from backend import ml_utils
    from scipy import stats as sps
    run = ml_utils.get_run(session_id, run_id)
    if run["model_id"] not in ("clf_mnlogit", "clf_ologit"):
        raise HTTPException(status_code=400,
                            detail=tr("mdl.clf.me.wrong_model"))
    if at not in ("mean", "average"):
        raise HTTPException(status_code=400, detail=tr("mdl.clf.me.bad_at"))

    pipeline = run["_pipeline"]
    clf = pipeline.named_steps["model"]
    classes = [str(c) for c in clf.classes_]
    names = _pre_feature_names(pipeline)

    if run["model_id"] == "clf_mnlogit":
        me = clf.result_.get_margeff(at="mean" if at == "mean" else "overall", method="dydx")
        eff, se, pv = np.asarray(me.margeff), np.asarray(me.margeff_se), np.asarray(me.pvalues)
    else:
        eff, se, pv = _ologit_margeff(clf, run, at)

    table, checks = [], []
    for i, var in enumerate(names):
        row_sum = float(np.sum(eff[i, :]))
        checks.append({"variable": var, "sum_over_classes": round(row_sum, 8)})
        for j, cat in enumerate(classes):
            table.append({
                "variable": var,
                "category": cat,
                "effect": float(eff[i, j]),
                "effect_pp": round(float(eff[i, j]) * 100, 3),
                "std_error": float(se[i, j]) if se is not None else None,
                "p_value": float(pv[i, j]) if pv is not None else None,
            })
    max_dev = max((abs(c["sum_over_classes"]) for c in checks), default=0.0)

    kind = tr("mdl.clf.me.kind_ame") if at == "average" else tr("mdl.clf.me.kind_mem")
    verdict = tr("mdl.clf.me.coherence_ok") if max_dev < 1e-4 else tr("mdl.clf.me.coherence_gap")
    payload = {
        "run_id": run_id,
        "model_id": run["model_id"],
        "at": at,
        "kind_fr": kind,
        "classes": classes,
        "reference": classes[0] if run["model_id"] == "clf_mnlogit" else None,
        "effects": table,
        "coherence_check": {
            "sums_by_variable": checks,
            "max_abs_deviation": max_dev,
            "ok": bool(max_dev < 1e-4),
            "message_fr": tr("mdl.clf.me.coherence", verdict=verdict),
        },
        "message_fr": tr("mdl.clf.me.reading"),
    }
    run["marginal_effects"] = {k: v for k, v in payload.items() if k != "run_id"}
    _save_run(session_id, run)
    return payload


def _ologit_margeff(clf: OrderedLogitClassifier, run: dict, at: str):
    """Effets marginaux du logit ordonné : dérivées numériques des probabilités
    prédites (AME : moyenne sur le train ; MEM : au point moyen), avec
    erreurs-types par méthode delta (jacobien numérique × covariance des paramètres)."""
    from scipy import stats as sps
    res = clf.result_
    model = res.model
    X = np.asarray(model.exog, dtype=float)
    Xbase = X.mean(axis=0, keepdims=True) if at == "mean" else X
    theta = np.asarray(res.params, dtype=float)
    n_exog = clf._n_exog
    K = len(clf.classes_)

    def probs(theta_v, Xm):
        beta, thr_params = theta_v[:n_exog], theta_v[n_exog:]
        cuts = np.concatenate([[thr_params[0]], thr_params[0] + np.cumsum(np.exp(thr_params[1:]))])
        xb = Xm @ beta
        cdf = np.column_stack([1.0 / (1.0 + np.exp(-(c - xb))) for c in cuts])
        cdf = np.column_stack([np.zeros(len(xb)), cdf, np.ones(len(xb))])
        return np.diff(cdf, axis=1)  # (n, K)

    def margeff_vec(theta_v):
        out = np.zeros((n_exog, K))
        for m in range(n_exog):
            h = max(1e-5, 1e-4 * (np.std(X[:, m]) or 1.0))
            Xp, Xm_ = Xbase.copy(), Xbase.copy()
            Xp[:, m] += h
            Xm_[:, m] -= h
            out[m, :] = ((probs(theta_v, Xp) - probs(theta_v, Xm_)) / (2 * h)).mean(axis=0)
        return out

    eff = margeff_vec(theta)
    # Méthode delta : jacobien des effets par rapport aux paramètres
    cov = np.asarray(res.cov_params(), dtype=float)
    J = np.zeros((n_exog * K, len(theta)))
    for q in range(len(theta)):
        hq = max(1e-6, 1e-5 * abs(theta[q]))
        tp, tm = theta.copy(), theta.copy()
        tp[q] += hq
        tm[q] -= hq
        J[:, q] = ((margeff_vec(tp) - margeff_vec(tm)) / (2 * hq)).ravel()
    var = np.clip(np.einsum("ij,jk,ik->i", J, cov, J), 0, None)
    se = np.sqrt(var).reshape(n_exog, K)
    with np.errstate(divide="ignore", invalid="ignore"):
        z = np.where(se > 0, eff / se, 0.0)
    pv = 2 * sps.norm.sf(np.abs(z))
    return eff, se, pv


# ======================================================================
#  Test d'IIA de Hausman (logit multinomial)
# ======================================================================

def iia_hausman_test(session_id: str, run_id: str, dropped_category: str) -> dict:
    from backend import ml_utils
    from scipy import stats as sps
    import statsmodels.api as sm

    run = ml_utils.get_run(session_id, run_id)
    if run["model_id"] != "clf_mnlogit":
        raise HTTPException(status_code=400, detail=tr("mdl.clf.iia.wrong_model"))
    pipeline = run["_pipeline"]
    clf = pipeline.named_steps["model"]
    classes = [str(c) for c in clf.classes_]  # référence en premier
    reference = classes[0]
    dropped = str(dropped_category)
    if dropped == reference:
        raise HTTPException(status_code=400, detail=tr("mdl.clf.iia.cannot_drop_ref", reference=reference))
    if dropped not in classes:
        raise HTTPException(status_code=400,
                            detail=tr("mdl.clf.iia.unknown_category", dropped=dropped, classes=", ".join(classes)))
    note_small = tr("mdl.clf.iia.note_small") if len(classes) <= 3 else ""

    # Données d'entraînement, transformées par le préprocesseur DÉJÀ ajusté
    X_train, y_train, _, _, _ = ml_utils._split_frames(session_id)
    mask = y_train.notna()
    X_train, y_train = X_train.loc[mask], y_train.loc[mask].astype(str)
    Xt = np.asarray(pipeline.named_steps["preprocessor"].transform(X_train), dtype=float)
    Xc = np.column_stack([np.ones(len(Xt)), Xt])
    k_exog = Xc.shape[1]

    # Modèle complet (déjà estimé)
    res_f = clf.result_
    params_f = np.asarray(res_f.params)      # (k_exog, K-1), colonnes = classes[1:]
    cov_f = np.asarray(res_f.cov_params())   # ordre colonne (équation par équation)

    # Modèle restreint : mêmes données SANS la modalité retirée, même référence
    keep = (y_train != dropped).values
    y_r = y_train[keep]
    ordered_r = [reference] + [c for c in classes[1:] if c != dropped]
    codes_r = pd.Categorical(y_r, categories=ordered_r).codes
    try:
        res_r = sm.MNLogit(codes_r, Xc[keep]).fit(method="newton", maxiter=300, disp=0)
    except Exception:
        res_r = sm.MNLogit(codes_r, Xc[keep]).fit(method="bfgs", maxiter=600, disp=0)
    params_r = np.asarray(res_r.params)
    cov_r = np.asarray(res_r.cov_params())

    # Coefficients communs : équations des modalités restantes (hors référence)
    common = [c for c in classes[1:] if c != dropped]
    idx_f = []
    for c in common:
        j = classes[1:].index(c)
        idx_f.extend(range(j * k_exog, (j + 1) * k_exog))
    idx_r = []
    for c in common:
        j = ordered_r[1:].index(c)
        idx_r.extend(range(j * k_exog, (j + 1) * k_exog))

    b_f = params_f.ravel(order="F")[idx_f]
    b_r = params_r.ravel(order="F")[idx_r]
    V = cov_r[np.ix_(idx_r, idx_r)] - cov_f[np.ix_(idx_f, idx_f)]
    diff = b_r - b_f

    eigvals = np.linalg.eigvalsh((V + V.T) / 2)
    not_pd = bool(eigvals.min() < -1e-10)
    Vinv = np.linalg.pinv(V)
    H = float(diff @ Vinv @ diff)
    df = int(len(diff))
    p_value = float(sps.chi2.sf(H, df)) if H >= 0 else None

    if H < 0:
        verdict = tr("mdl.clf.iia.verdict_negative")
        conclusion = "iia_non_rejetee"
    elif p_value is not None and p_value > 0.05:
        verdict = tr("mdl.clf.iia.verdict_not_rejected", p=f"{p_value:.4f}")
        conclusion = "iia_non_rejetee"
    else:
        verdict = tr("mdl.clf.iia.verdict_rejected", p=f"{p_value:.4f}")
        conclusion = "iia_rejetee"

    payload = {
        "run_id": run_id,
        "dropped_category": dropped,
        "reference": reference,
        "statistic": H,
        "df": df,
        "p_value": p_value,
        "used_pseudo_inverse": True,
        "cov_difference_not_positive_definite": not_pd,
        "conclusion": conclusion,
        "message_fr": tr("mdl.clf.iia.message", dropped=dropped, verdict=verdict, note_small=note_small,
                         pd_note=tr("mdl.clf.iia.pd_note") if not_pd else ""),
        "testable_categories": [c for c in classes if c != reference],
    }
    tests = run.get("iia_tests") or []
    tests = [t for t in tests if t.get("dropped_category") != dropped]
    tests.append({k: v for k, v in payload.items() if k != "run_id"})
    run["iia_tests"] = tests
    _save_run(session_id, run)
    return payload


# ======================================================================
#  Test de Brant (logit ordonné — hypothèse des pentes parallèles)
# ======================================================================

def brant_test(session_id: str, run_id: str) -> dict:
    from backend import ml_utils
    from scipy import stats as sps
    import statsmodels.api as sm

    run = ml_utils.get_run(session_id, run_id)
    if run["model_id"] != "clf_ologit":
        raise HTTPException(status_code=400, detail=tr("mdl.clf.brant.wrong_model"))
    pipeline = run["_pipeline"]
    clf = pipeline.named_steps["model"]
    order = [str(c) for c in clf.classes_]
    K = len(order)
    if K < 3:
        raise HTTPException(status_code=400, detail=tr("mdl.clf.brant.needs_3"))

    X_train, y_train, _, _, _ = ml_utils._split_frames(session_id)
    mask = y_train.notna()
    X_train, y_train = X_train.loc[mask], y_train.loc[mask].astype(str)
    Xt = np.asarray(pipeline.named_steps["preprocessor"].transform(X_train), dtype=float)
    names = _pre_feature_names(pipeline)
    Xc = np.column_stack([np.ones(len(Xt)), Xt])
    p = Xt.shape[1]
    rank = pd.Categorical(y_train, categories=order, ordered=True).codes.astype(int)

    # K-1 régressions logistiques binaires cumulées : P(Y > c_j)
    betas, pis = [], []
    for j in range(K - 1):
        z = (rank > j).astype(float)
        if z.sum() == 0 or z.sum() == len(z):
            raise HTTPException(status_code=400, detail=tr("mdl.clf.brant.degenerate_cut"))
        res_j = sm.Logit(z, Xc).fit(disp=0, maxiter=200)
        betas.append(np.asarray(res_j.params))
        pis.append(np.asarray(res_j.predict(Xc)))

    # Covariances croisées entre équations (Brant, 1990)
    n_par = p + 1
    V = np.zeros(((K - 1) * n_par, (K - 1) * n_par))
    XtX_inv = []
    for j in range(K - 1):
        Wjj = pis[j] * (1 - pis[j])
        XtX_inv.append(np.linalg.pinv(Xc.T @ (Xc * Wjj[:, None])))
    for j in range(K - 1):
        for l in range(j, K - 1):
            # j <= l  →  P(Y>c_j) ≥ P(Y>c_l) : W_jl = diag(π_l − π_j π_l)
            Wjl = pis[l] - pis[j] * pis[l]
            block = XtX_inv[j] @ (Xc.T @ (Xc * Wjl[:, None])) @ XtX_inv[l]
            V[j * n_par:(j + 1) * n_par, l * n_par:(l + 1) * n_par] = block
            V[l * n_par:(l + 1) * n_par, j * n_par:(j + 1) * n_par] = block.T

    beta_all = np.concatenate(betas)

    def wald(var_indices: list[int]):
        """Wald pour l'égalité des coefficients des variables `var_indices`
        (positions SANS la constante) à travers les K-1 équations."""
        rows = []
        for j in range(1, K - 1):
            for m in var_indices:
                row = np.zeros((K - 1) * n_par)
                row[0 * n_par + 1 + m] = 1.0
                row[j * n_par + 1 + m] = -1.0
                rows.append(row)
        D = np.vstack(rows)
        d = D @ beta_all
        stat = float(d @ np.linalg.pinv(D @ V @ D.T) @ d)
        df = int(D.shape[0])
        return stat, df, float(sps.chi2.sf(stat, df))

    global_stat, global_df, global_p = wald(list(range(p)))
    per_variable = []
    for m, name in enumerate(names):
        s, d, pv = wald([m])
        per_variable.append({"variable": name, "statistic": s, "df": d, "p_value": pv,
                             "parallel_ok": bool(pv > 0.05)})

    if global_p > 0.05:
        verdict = tr("mdl.clf.brant.verdict_not_rejected", p=f"{global_p:.4f}")
        conclusion = "parallelisme_non_rejete"
    else:
        verdict = tr("mdl.clf.brant.verdict_rejected", p=f"{global_p:.4f}")
        conclusion = "parallelisme_rejete"

    payload = {
        "run_id": run_id,
        "class_order": order,
        "global": {"statistic": global_stat, "df": global_df, "p_value": global_p},
        "per_variable": per_variable,
        "conclusion": conclusion,
        "message_fr": tr("mdl.clf.brant.message", verdict=verdict),
    }
    run["brant_test"] = {k: v for k, v in payload.items() if k != "run_id"}
    _save_run(session_id, run)
    return payload


# ======================================================================
#  Évaluation finale sur le test / prédiction / rapport
# ======================================================================

def _save_run(session_id: str, run: dict):
    from backend import ml_utils
    runs = ml_utils.get_runs(session_id)
    runs[run["run_id"]] = run
    set_value(session_id, "modeling_runs", runs)


def evaluate_on_test_classification(session_id: str, run_id: str) -> dict:
    from backend import ml_utils
    run = ml_utils.get_run(session_id, run_id)
    if run.get("is_frozen"):
        raise HTTPException(status_code=400, detail=tr("mdl.clf.eval.already_frozen"))
    _, _, X_test, y_test, _ = ml_utils._split_frames(session_id)
    mask = y_test.notna()
    X_test, y_test = X_test.loc[mask], y_test.loc[mask].astype(str)
    if len(y_test) == 0:
        raise HTTPException(status_code=400, detail=tr("mdl.clf.eval.empty_test"))

    classes = run["classes"]
    pipeline = run["_pipeline"]
    proba_raw = np.asarray(pipeline.predict_proba(X_test))
    est_classes = [str(c) for c in pipeline.named_steps["model"].classes_]
    proba = np.zeros((len(X_test), len(classes)))
    for j, c in enumerate(est_classes):
        proba[:, classes.index(c)] = proba_raw[:, j]
    y_true = y_test.values

    if run["n_classes"] == 2:
        positive = run["positive_class"]
        negative = [c for c in classes if c != positive][0]
        threshold = float(run.get("threshold") or 0.5)
        p_pos = proba[:, classes.index(positive)]
        y01 = (y_true == positive).astype(int)
        m = _binary_fold_metrics(y01, p_pos)
        y_hat = np.where(p_pos >= threshold, positive, negative)
        m["f1"] = float(f1_score(y01, (y_hat == positive).astype(int), zero_division=0))
        m["balanced_accuracy"] = float(balanced_accuracy_score(y01, (y_hat == positive).astype(int)))
        m["accuracy"] = float(accuracy_score(y_true, y_hat))
        test_metrics = {k: m[k] for k in METRIC_ORDER_BINARY}
        test_metrics["threshold_used"] = threshold
        test_metrics["confusion"] = _confusion_payload(y_true, y_hat, [negative, positive])
    else:
        test_metrics = _multi_fold_metrics(y_true, proba, classes)
        y_hat = np.asarray(classes)[np.argmax(proba, axis=1)]
        test_metrics["confusion"] = _confusion_payload(y_true, y_hat, classes)
    test_metrics["n_test"] = int(len(y_true))

    run["test_metrics"] = test_metrics
    run["is_frozen"] = True
    run["frozen_at"] = datetime.now(timezone.utc).isoformat()
    _save_run(session_id, run)
    return run


def predict_rows_classification(run: dict, new_df: pd.DataFrame) -> pd.DataFrame:
    expected = run["_features"]["all"]
    missing = [c for c in expected if c not in new_df.columns]
    if missing:
        raise HTTPException(status_code=400,
                            detail=tr("mdl.clf.predict.missing_columns", names=", ".join(missing)))
    X = new_df[expected].copy()
    for col in run["_features"]["numeric"]:
        X[col] = pd.to_numeric(X[col], errors="coerce")
    classes = run["classes"]
    pipeline = run["_pipeline"]
    proba_raw = np.asarray(pipeline.predict_proba(X))
    est_classes = [str(c) for c in pipeline.named_steps["model"].classes_]
    proba = np.zeros((len(X), len(classes)))
    for j, c in enumerate(est_classes):
        proba[:, classes.index(c)] = proba_raw[:, j]

    out = new_df.copy()
    if run["n_classes"] == 2:
        positive = run["positive_class"]
        negative = [c for c in classes if c != positive][0]
        threshold = float(run.get("threshold") or 0.5)
        p_pos = proba[:, classes.index(positive)]
        out["prediction"] = np.where(p_pos >= threshold, positive, negative)
    else:
        out["prediction"] = np.asarray(classes)[np.argmax(proba, axis=1)]
    for j, c in enumerate(classes):
        out[f"proba_{c}"] = np.round(proba[:, j], 4)
    return out


# ======================================================================
#  Rapport de résultats — classification (structure académique)
# ======================================================================

def _fmt(v, digits=4):
    if v is None:
        return "n. d."
    try:
        return f"{float(v):.{digits}g}"
    except (TypeError, ValueError):
        return str(v)


def _stars(p):
    if p is None:
        return ""
    return "***" if p < 0.01 else ("**" if p < 0.05 else ("*" if p < 0.1 else ""))


def build_report_html_classification(session_id: str, run_id: str,
                                     prechecks: list[dict] | None = None) -> str:
    from backend import ml_utils
    run = ml_utils.get_run(session_id, run_id)
    setup = ml_utils.get_setup(session_id)
    entry = _localize_entry(MODEL_REGISTRY[run["model_id"]])
    diag = compute_diagnostics_classification(session_id, run_id)
    tno = {"n": 0}
    _th = lambda k: tr(f"mdl.rep.th.{k}")
    _sig = tr("mdl.repc.significance")

    def title(txt):
        tno["n"] += 1
        return f"<p class='tabtitle'>{tr('mdl.repc.table_prefix', n=tno['n'], txt=txt)}</p>"

    def metric_rows(metrics):
        rows = ""
        for k, m in metrics.items():
            if not isinstance(m, dict) or "mean" not in m:
                continue
            rows += (f"<tr><td>{metric_label(k)}</td><td class='num'>{_fmt(m['mean'])}</td>"
                     f"<td class='num'>± {_fmt(m['std'], 3)}</td></tr>")
        return rows

    _metric_head = f"<tr><th>{_th('metric')}</th><th>{_th('mean')}</th><th>{_th('std')}</th></tr>"

    # --- Validation & baseline ---
    val_html = title(tr("mdl.repc.val_title")) + \
        f"<table>{_metric_head}{metric_rows(run['validation_metrics'])}</table>" + \
        f"<p class='note'>{run.get('metrics_note_fr', '')}</p>"
    if run.get("baseline"):
        b = run["baseline"]
        b_label = model_label(b["model_id"]) if b.get("model_id") else b.get("label", "")
        val_html += title(tr("mdl.rep.baseline_h", label=b_label)) + \
            f"<table>{_metric_head}{metric_rows(b['metrics'])}</table>"

    # --- Matrice de confusion (validation, seuil courant) ---
    cm = diag["confusion_matrix"]
    classes = cm["classes"]
    head = "".join(f"<th>{tr('mdl.repc.predicted_col', c=c)}</th>" for c in classes)
    body = ""
    for actual in classes:
        cells = ""
        for predicted in classes:
            cell = next(x for x in cm["cells"] if x["actual"] == actual and x["predicted"] == predicted)
            cells += f"<td class='num'>{cell['count']} <span class='note'>({cell['pct']} %)</span></td>"
        body += f"<tr><th>{tr('mdl.repc.actual_col', c=actual)}</th>{cells}</tr>"
    seuil_txt = ""
    if run["n_classes"] == 2:
        src = tr(f"mdl.clf.threshold_{'validation' if run.get('threshold_source') == 'validation' else 'default'}")
        seuil_txt = tr("mdl.repc.confusion_threshold", threshold=f"{float(run['threshold']):.2f}",
                       source=src, positive=run["positive_class"])
    conf_html = title(tr("mdl.repc.confusion_title", seuil=seuil_txt)) + \
        f"<table><tr><th></th>{head}</tr>{body}</table>"

    # --- Discrimination & calibration (binaire) / ROC OvR (multiclasse) ---
    disc_html = ""
    if run["n_classes"] == 2:
        roc, pr, cal = diag["roc_curve"], diag["pr_curve"], diag["calibration_curve"]
        src = tr(f"mdl.clf.threshold_{'validation' if run.get('threshold_source') == 'validation' else 'default'}")
        disc_html += title(tr("mdl.repc.disc_title"))
        disc_html += (f"<table><tr><th>{tr('mdl.repc.th.indicator')}</th><th>{_th('value')}</th></tr>"
                      f"<tr><td>AUC (ROC)</td><td class='num'>{_fmt(roc['auc'])}</td></tr>"
                      f"<tr><td>AUC-PR</td><td class='num'>{_fmt(pr['auc_pr'])}</td></tr>"
                      f"<tr><td>{tr('mdl.repc.brier')}</td><td class='num'>{_fmt(cal['brier'])}</td></tr>"
                      f"<tr><td>{tr('mdl.repc.youden_val')}</td><td class='num'>{_fmt(roc['youden']['threshold'], 3)}</td></tr>"
                      f"<tr><td>{tr('mdl.repc.threshold_kept')}</td><td class='num'>{_fmt(run['threshold'], 3)} ({src})</td></tr>"
                      "</table>")
        cal_rows = "".join(f"<tr><td class='num'>{_fmt(c['predicted_mean'], 3)}</td>"
                           f"<td class='num'>{_fmt(c['observed_rate'], 3)}</td><td class='num'>{c['count']}</td></tr>"
                           for c in cal["points"])
        disc_html += title(tr("mdl.repc.calib_title")) + \
            (f"<table><tr><th>{tr('mdl.repc.th.pred_proba_mean')}</th><th>{tr('mdl.repc.th.observed_freq')}</th>"
             f"<th>{tr('mdl.repc.th.count')}</th></tr>{cal_rows}</table>") + \
            f"<p class='note'>{cal['message_fr']}</p>"
    else:
        rows = "".join(f"<tr><td>{c['class']}</td><td class='num'>{_fmt(c['auc'])}</td>"
                       f"<td class='num'>{_fmt(c['youden']['threshold'], 3)}</td></tr>"
                       for c in diag["roc_ovr"]["curves"])
        disc_html += title(tr("mdl.repc.roc_ovr_title")) + \
            (f"<table><tr><th>{tr('mdl.repc.th.class')}</th><th>AUC</th><th>{tr('mdl.repc.th.youden')}</th></tr>{rows}</table>") + \
            f"<p class='note'>{diag['roc_ovr']['message_fr']}</p>"

    # --- Estimation économétrique ---
    est_html = ""
    _c4 = f"<tr><th>{_th('variable')}</th><th>Coef.</th><th>{_th('std_error')}</th><th>{_th('p_value')}</th>"
    s = run.get("summary")
    if s and s.get("kind") == "logit":
        rows = "".join(
            f"<tr><td>{r['variable']}</td><td class='num'>{_fmt(r['coefficient'])}</td>"
            f"<td class='num'>{_fmt(r['std_error'])}</td><td class='num'>{_fmt(r['p_value'], 3)}{_stars(r['p_value'])}</td>"
            f"<td class='num'>{_fmt(r['odds_ratio'])}</td><td class='num'>[{_fmt(r['or_ci_low'])} ; {_fmt(r['or_ci_high'])}]</td></tr>"
            for r in s["coefficients"])
        note = tr("mdl.repc.logit_note", r2=_fmt(s['pseudo_r2'], 3), p=_fmt(s['llr_pvalue'], 3),
                  n=s['n_obs'], msg=s['message_fr'])
        est_html = f"<h2>{tr('mdl.repc.est_logit_h')}</h2>" + \
            title(tr("mdl.repc.est_logit_title", positive=s["positive_class"])) + \
            (f"<table>{_c4}<th>Odds ratio</th><th>IC 95 %</th></tr>{rows}</table>"
             f"<p class='note'>{note}{_sig}</p>")
    elif s and s.get("kind") == "mnlogit":
        est_html = f"<h2>{tr('mdl.repc.est_mnlogit_h')}</h2>" + \
            f"<p><strong>{tr('mdl.repc.mnlogit_ref', ref=s['reference'])}</strong>{tr('mdl.repc.mnlogit_ref_suffix')}</p>"
        for eq in s["equations"]:
            rows = "".join(
                f"<tr><td>{r['variable']}</td><td class='num'>{_fmt(r['coefficient'])}</td>"
                f"<td class='num'>{_fmt(r['std_error'])}</td><td class='num'>{_fmt(r['p_value'], 3)}{_stars(r['p_value'])}</td>"
                f"<td class='num'>{_fmt(r['rrr'])}</td><td class='num'>[{_fmt(r['rrr_ci_low'])} ; {_fmt(r['rrr_ci_high'])}]</td></tr>"
                for r in eq["rows"])
            est_html += title(tr("mdl.repc.mnlogit_eq_title", cat=eq["category"], ref=s["reference"])) + \
                (f"<table>{_c4}<th>RRR</th><th>IC 95 %</th></tr>{rows}</table>")
        note = tr("mdl.repc.mnlogit_note", ll=_fmt(s['log_likelihood']), lr=_fmt(s['llr']),
                  p=_fmt(s['llr_pvalue'], 3), r2=_fmt(s['pseudo_r2'], 3), aic=_fmt(s['aic']),
                  bic=_fmt(s['bic']), n=s['n_obs'], msg=s['message_fr'])
        est_html += f"<p class='note'>{note}{_sig}</p>"
    elif s and s.get("kind") == "gologit":
        est_html = f"<h2>{tr('mdl.repc.est_gologit_h')}</h2>" + \
            f"<p><strong>{tr('mdl.repc.gologit_order', order=' &lt; '.join(s['class_order']))}</strong>{tr('mdl.repc.gologit_order_suffix')}</p>"
        for th in s["thresholds"]:
            rows = "".join(
                f"<tr><td>{r['variable']}</td><td class='num'>{_fmt(r['coefficient'])}</td>"
                f"<td class='num'>{_fmt(r['std_error'])}</td><td class='num'>{_fmt(r['p_value'], 3)}{_stars(r['p_value'])}</td>"
                f"<td class='num'>{_fmt(r['odds_ratio'])}</td><td class='num'>[{_fmt(r['or_ci_low'])} ; {_fmt(r['or_ci_high'])}]</td></tr>"
                for r in th["rows"])
            est_html += title(tr("mdl.repc.gologit_thr_title", label=th["label"])) + \
                (f"<table>{_c4}<th>Odds ratio</th><th>IC 95 %</th></tr>{rows}</table>"
                 f"<p class='note'>{tr('mdl.repc.gologit_thr_note', r2=_fmt(th['pseudo_r2'], 3), aic=_fmt(th['aic']), bic=_fmt(th['bic']), n=th['n_obs'])}</p>")
        est_html += f"<p class='note'>{s['message_fr']} {_sig}</p>"

    # --- Effets marginaux (si calculés) ---
    me_html = ""
    me = run.get("marginal_effects")
    if me:
        rows = "".join(
            f"<tr><td>{r['variable']}</td><td>{r['category']}</td><td class='num'>{_fmt(r['effect_pp'], 3)}</td>"
            f"<td class='num'>{_fmt(r['std_error'])}</td><td class='num'>{_fmt(r['p_value'], 3)}{_stars(r['p_value'])}</td></tr>"
            for r in me["effects"])
        me_html = f"<h2>{tr('mdl.repc.me_h')}</h2>" + \
            title(tr("mdl.repc.me_title", kind=me["kind_fr"])) + \
            (f"<table><tr><th>{_th('variable')}</th><th>{tr('mdl.repc.th.target_category')}</th><th>Effet (pp)</th>"
             f"<th>{_th('std_error')}</th><th>{_th('p_value')}</th></tr>"
             f"{rows}</table>"
             f"<p class='note'>{me['message_fr']} {me['coherence_check']['message_fr']}</p>")

    # --- Robustesse (IIA / Brant) ---
    rob_html = ""
    if run.get("iia_tests"):
        rows = "".join(
            f"<tr><td>{it['dropped_category']}</td><td class='num'>{_fmt(it['statistic'])}</td>"
            f"<td class='num'>{it['df']}</td><td class='num'>{_fmt(it['p_value'], 4)}</td>"
            f"<td>{tr('mdl.repc.iia_not_rejected') if it['conclusion'] == 'iia_non_rejetee' else tr('mdl.repc.iia_rejected')}</td></tr>"
            for it in run["iia_tests"])
        rob_html += f"<h2>{tr('mdl.repc.rob_iia_h')}</h2>" + \
            title(tr("mdl.repc.rob_iia_title")) + \
            (f"<table><tr><th>{tr('mdl.repc.th.removed_category')}</th><th>{tr('mdl.repc.th.statistic')}</th>"
             f"<th>{tr('mdl.repc.th.df')}</th><th>{_th('p_value')}</th><th>{tr('mdl.repc.th.reading')}</th></tr>{rows}</table>") + \
            f"<p class='note'>{tr('mdl.repc.iia_note')}</p>"
    if run.get("brant_test"):
        bt = run["brant_test"]
        rows = "".join(
            f"<tr><td>{r['variable']}</td><td class='num'>{_fmt(r['statistic'])}</td>"
            f"<td class='num'>{r['df']}</td><td class='num'>{_fmt(r['p_value'], 4)}</td>"
            f"<td>{tr('mdl.repc.brant_parallel') if r['parallel_ok'] else tr('mdl.repc.brant_gap')}</td></tr>"
            for r in bt["per_variable"])
        gverdict = tr('mdl.repc.brant_not_rejected') if bt["conclusion"] == "parallelisme_non_rejete" else tr('mdl.repc.brant_rejected')
        rob_html += f"<h2>{tr('mdl.repc.rob_brant_h')}</h2>" + \
            title(tr("mdl.repc.rob_brant_title")) + \
            (f"<table><tr><th>{_th('variable')}</th><th>{tr('mdl.repc.th.wald_statistic')}</th><th>{tr('mdl.repc.th.df')}</th>"
             f"<th>{_th('p_value')}</th><th>{tr('mdl.repc.th.reading')}</th></tr>"
             f"<tr><th>{tr('mdl.repc.brant_global')}</th><td class='num'>{_fmt(bt['global']['statistic'])}</td>"
             f"<td class='num'>{bt['global']['df']}</td><td class='num'>{_fmt(bt['global']['p_value'], 4)}</td>"
             f"<td>{gverdict}</td></tr>{rows}</table>"
             f"<p class='note'>{bt['message_fr']}</p>")

    # --- Test final ---
    test_html = f"<p class='note'>{tr('mdl.reg.no_test') if False else tr('mdl.rep.no_test')}</p>"
    if run.get("is_frozen") and run.get("test_metrics"):
        tm = dict(run["test_metrics"])
        n_test_obs = tm.pop("n_test", None)
        tm.pop("confusion", None)
        thr = tm.pop("threshold_used", None)
        rows = "".join(f"<tr><td>{k.replace('_', ' ').upper()}</td><td class='num'>{_fmt(v)}</td></tr>"
                       for k, v in tm.items() if not isinstance(v, dict))
        extra = f"<p class='note'>{tr('mdl.repc.test_threshold', v=_fmt(thr, 3))}</p>" if thr is not None else ""
        test_html = title(tr("mdl.repc.test_title")) + \
            f"<table><tr><th>{_th('metric')}</th><th>{_th('test_set')}</th></tr>{rows}</table>" + extra + \
            f"<p class='note'>{tr('mdl.repc.test_note', n=n_test_obs)}</p>"

    hypo_html = "".join(f"<li>{h}</li>" for h in entry["hypotheses"])
    prechecks_html = ""
    if prechecks:
        status_map = {sk: tr(f"mdl.status.{sk}") for sk in ("ok", "warning", "error")}
        rows = "".join(
            f"<tr><td>{c['label_fr']}</td><td>{status_map.get(c['status'], c['status'])}</td><td>{c['message_fr']}</td></tr>"
            for c in prechecks)
        prechecks_html = f"<h2>{tr('mdl.rep.h.prechecks')}</h2>" + title(tr("mdl.repc.prechecks_title")) + \
            f"<table><tr><th>{_th('check')}</th><th>{_th('status')}</th><th>{_th('detail')}</th></tr>{rows}</table>"

    params_html = "".join(f"<tr><td>{k}</td><td class='num'>{v}</td></tr>" for k, v in run["params"].items()) \
        or f"<tr><td colspan='2'>{tr('mdl.rep.no_hyperparams')}</td></tr>"
    generated = datetime.now(timezone.utc).strftime(tr("mdl.rep.date_fmt"))
    n_train, n_test = len(setup["train_idx"]), len(setup["test_idx"])
    label = model_label(run["model_id"])
    preset_lbl = tr("mdl.reg.preset_custom") if run["preset"] == "custom" else run["preset"]
    from backend import ml_effects
    effects_html = ml_effects.effects_report_html(run)
    extra_cfg = ""
    if run.get("reference_category"):
        extra_cfg += f"<tr><th>{tr('mdl.repc.th.reference_category')}</th><td>{run['reference_category']}</td></tr>"
    if run.get("class_order"):
        extra_cfg += f"<tr><th>{tr('mdl.repc.th.category_order')}</th><td>{' &lt; '.join(run['class_order'])}</td></tr>"
    if run.get("positive_class"):
        extra_cfg += (f"<tr><th>{tr('mdl.repc.th.positive_class')}</th>"
                      f"<td>{tr('mdl.repc.positive_class_value', c=run['positive_class'])}</td></tr>")

    return f"""<!DOCTYPE html>
<html lang="{tr('mdl.rep.lang')}">
<head>
<meta charset="utf-8">
<title>{tr('mdl.rep.title', label=label)}</title>
<style>
  body {{ font-family: Georgia, 'Times New Roman', serif; color: #1c1b19; max-width: 860px; margin: 40px auto; padding: 0 24px; line-height: 1.55; }}
  h1 {{ font-size: 24px; border-bottom: 2px solid #1c1b19; padding-bottom: 8px; }}
  h2 {{ font-size: 18px; margin-top: 32px; }}
  table {{ border-collapse: collapse; width: 100%; margin: 8px 0 12px; font-size: 14px; }}
  th, td {{ border: 1px solid #c9c5bd; padding: 6px 10px; text-align: left; }}
  th {{ background: #f2f0ec; }}
  td.num {{ font-family: 'Courier New', monospace; text-align: right; }}
  .note {{ font-size: 12.5px; color: #625e57; }}
  .tabtitle {{ font-size: 13px; font-weight: bold; margin: 18px 0 2px; }}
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
  <tr><th>{_th('validation')}</th><td>{tr('mdl.repc.validation_stratified', folds=run['cv_folds'])}</td></tr>
  <tr><th>{_th('preset')}</th><td>{preset_lbl}</td></tr>
  {extra_cfg}
</table>

<h2>{tr('mdl.rep.h.assumptions')}</h2>
<ul>{hypo_html}</ul>
<p class="note">{entry['notes']}</p>

{prechecks_html}

<h2>{tr('mdl.rep.h.hyperparams')}</h2>
<table><tr><th>{_th('param')}</th><th>{_th('value')}</th></tr>{params_html}</table>

<h2>{tr('mdl.repc.pred_eval_h')}</h2>
{val_html}
{conf_html}
{disc_html}

{est_html}
{me_html}
{rob_html}

<h2>{tr('mdl.rep.h.test')}</h2>
{test_html}
{effects_html}

<p class="note">{tr('mdl.rep.footer')}</p>
</body>
</html>"""
