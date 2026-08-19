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
from backend.ml_registry import MODEL_REGISTRY, PRECHECK_LABELS
from backend.session_store import get_value, set_value

RANDOM_STATE = DEFAULTS.get("RANDOM_STATE", 42)

# Ordres d'affichage des métriques — JAMAIS l'accuracy en tête (garde-fou 019).
METRIC_ORDER_BINARY = ["auc", "auc_pr", "f1", "balanced_accuracy", "accuracy", "brier", "log_loss"]
METRIC_ORDER_MULTI = ["f1_macro", "balanced_accuracy", "log_loss", "accuracy"]

METRICS_NOTE_BINARY = (
    "Les métriques sont présentées de la plus robuste à la plus fragile. "
    "Sur des classes déséquilibrées, privilégiez l'AUC-PR, le F1 et la balanced accuracy ; "
    "l'accuracy seule est trompeuse (un modèle naïf peut l'atteindre en prédisant toujours la classe majoritaire). "
    "Le Brier et la log-loss mesurent la qualité des probabilités (plus petit = mieux)."
)
METRICS_NOTE_MULTI = (
    "Privilégiez le F1 macro (moyenne non pondérée sur les classes) et la balanced accuracy, "
    "surtout si les classes sont déséquilibrées. La log-loss mesure la qualité des probabilités "
    "(plus petit = mieux). L'accuracy seule peut masquer une classe minoritaire mal prédite."
)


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
            raise HTTPException(status_code=400,
                                detail=f"La catégorie de référence « {ref} » est absente des données d'entraînement.")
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
                                detail="Modalités absentes de l'ordre fourni : " + ", ".join(missing))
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
                                detail="Modalités absentes de l'ordre fourni : " + ", ".join(missing))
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
            raise HTTPException(status_code=400,
                                detail="Le paquet « xgboost » n'est pas installé sur le serveur. "
                                       "Installez-le (pip install xgboost) puis relancez le backend.")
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
            raise HTTPException(status_code=400,
                                detail="Le paquet « catboost » n'est pas installé sur le serveur. "
                                       "Installez-le (pip install catboost) puis relancez le backend.")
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
    raise HTTPException(status_code=400, detail=f"Classifieur inconnu ou non branché : {model_id}")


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
                            detail=f"La classe la plus rare ne compte que {min_count} observation(s) d'entraînement : "
                                   f"impossible de stratifier {cv_folds} blocs. Réduisez le nombre de blocs ou revoyez la cible.")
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
        labels = ["(constante)"] + keep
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
            "message_fr": (f"Modèle estimé pour P(cible = « {positive} »). Un odds ratio > 1 augmente la cote de "
                           f"« {positive} », < 1 la diminue. Le pseudo-R² de McFadden se lit sur sa propre échelle "
                           "(0,2 à 0,4 = bon ajustement) : il ne se compare pas au R² d'une régression linéaire."),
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

    labels = ["(constante)"] + feature_names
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
        "message_fr": (f"Catégorie de référence : « {reference} ». Chaque coefficient s'interprète sur le "
                       f"log-odds de la modalité RELATIVEMENT à « {reference} », jamais comme un effet direct "
                       "sur la probabilité. Le RRR = exp(coefficient) est le multiplicateur du risque relatif : "
                       "RRR > 1 augmente la probabilité relative de la modalité par rapport à la référence."),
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
        "message_fr": ("Un odds ratio > 1 pousse la cible vers les modalités HAUTES de l'ordre choisi "
                       f"({' < '.join(order)}), < 1 vers les basses, sous l'hypothèse des cotes "
                       "proportionnelles (mêmes pentes pour tous les seuils), à vérifier avec le test de Brant."),
    }

def _gologit_summary(clf: GeneralizedOrderedLogitClassifier, feature_names: list[str], y_train: pd.Series) -> dict:
    """Un tableau de coefficients par seuil — pour comparer visuellement si une
    variable respecte ou non les cotes proportionnelles (comparer ses lignes
    d'un seuil à l'autre : si elles sont proches, l'hypothèse tenait à peu près)."""
    labels = ["(constante)"] + feature_names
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
        "message_fr": ("Un modèle logistique séparé est estimé à chaque seuil, sans imposer les cotes "
                       "proportionnelles : chaque variable peut donc avoir un coefficient différent selon "
                       "le seuil. Comparez les lignes d'une même variable entre seuils : si elles sont "
                       "proches, l'hypothèse des cotes proportionnelles tenait à peu près pour cette "
                       "variable ; si elles diffèrent nettement (ou changent de signe), le logit ordonné "
                       "classique la modéliserait mal. Les probabilités cumulées sont, par construction, "
                       "forcées à rester croissantes d'un seuil à l'autre."),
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
        raise HTTPException(status_code=400,
                            detail=f"Le sous-module Binaire attend une cible à exactement 2 modalités "
                                   f"(ici : {n_classes}). Utilisez le sous-module Multinomiale ou Ordinale.")
    if submodule in ("multinomial", "ordinal") and n_classes < 3:
        raise HTTPException(status_code=400,
                            detail="Ce sous-module attend une cible à 3 modalités ou plus. "
                                   "Pour 2 modalités, utilisez le sous-module Binaire.")
    if model_id == "clf_mnlogit" and n_classes < 3:
        raise HTTPException(status_code=400, detail="Le logit multinomial requiert une cible à 3 modalités ou plus.")
    if model_id == "clf_ologit" and not setup.get("class_order"):
        raise HTTPException(status_code=400,
                            detail="Le logit ordonné requiert l'ordre des modalités, à fournir à l'étape 1 (préparation des données).")
    if model_id == "clf_gologit" and not setup.get("class_order"):
        raise HTTPException(status_code=400,
                            detail="Le logit ordinal généralisé requiert l'ordre des modalités, à fournir à l'étape 1 (préparation des données).")
    
    if len(y_train) < max(20, 2 * cv_folds):
        raise HTTPException(status_code=400, detail="Trop peu d'observations d'entraînement valides pour une validation croisée fiable.")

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
        "threshold_source": "défaut (0,5)" if n_classes == 2 else None,
        "validation_metrics": metrics,
        "metrics_order": METRIC_ORDER_BINARY if n_classes == 2 else METRIC_ORDER_MULTI,
        "metrics_note_fr": METRICS_NOTE_BINARY if n_classes == 2 else METRICS_NOTE_MULTI,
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

IMBALANCE_HIERARCHY_FR = (
    "Classes déséquilibrées. Corrigez dans cet ordre (du moins invasif au plus invasif) : "
    "1) ajustez le SEUIL de décision après entraînement (carte « Seuil de décision » des diagnostics) ; "
    "2) passez le paramètre « Pondération des classes » à « équilibré » ; "
    "3) le rééchantillonnage (type SMOTE) est un dernier recours, non proposé ici, "
    "car il impose de recalibrer les probabilités ensuite."
)


def classification_prechecks(wanted: list[str], X_train: pd.DataFrame, y_train: pd.Series) -> list[dict]:
    """Contrôles class_counts et separation (le reste vient de ml_utils)."""
    results = []
    y = y_train.dropna().astype(str)

    if "class_counts" in wanted:
        vc = y.value_counts()
        counts = [{"label": str(k), "count": int(v)} for k, v in vc.items()]
        ratio = float(vc.max() / vc.min()) if vc.min() > 0 else None
        small = [c["label"] for c in counts if c["count"] < 30]
        msgs, status = [], "ok"
        if small:
            status = "warning"
            msgs.append("Classes avec moins de 30 observations d'entraînement : " + ", ".join(small)
                        + ". Les estimations sur ces classes seront fragiles.")
        if ratio is not None and ratio >= 3:
            status = "warning"
            msgs.append(f"Déséquilibre marqué (ratio majoritaire/minoritaire = {ratio:.1f}). " + IMBALANCE_HIERARCHY_FR)
        if not msgs:
            msgs.append(f"Effectifs par classe suffisants et équilibre acceptable (ratio = {ratio:.1f}).")
        results.append({
            "id": "class_counts",
            "label_fr": PRECHECK_LABELS.get("class_counts", "Effectifs par classe"),
            "status": status,
            "message_fr": " ".join(msgs),
            "details": {"classes": counts, "imbalance_ratio": round(ratio, 2) if ratio else None,
                        "recommendation_fr": IMBALANCE_HIERARCHY_FR if (ratio or 0) >= 3 else None},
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
                        suspects.append({"variable": str(col), "type": "numérique",
                                         "detail": "les deux classes ne se recouvrent pas du tout sur cette variable"})
            else:
                tab = pd.crosstab(s.astype(str), y)
                pure = tab[(tab.gt(0).sum(axis=1) == 1) & (tab.sum(axis=1) >= 5)]
                if len(pure) > 0 and len(pure) == len(tab):
                    suspects.append({"variable": str(col), "type": "catégorielle",
                                     "detail": "chaque modalité correspond à une seule classe de la cible"})
        if suspects:
            status = "warning"
            msg = ("Séparation parfaite possible : " + ", ".join(s["variable"] for s in suspects)
                   + ". Une variable qui prédit parfaitement la classe est souvent le signe d'une FUITE "
                     "d'information (variable construite à partir de la cible, ou connue seulement après coup). "
                     "Vérifiez sa définition avant de l'utiliser : un modèle parfait grâce à une fuite ne "
                     "prédit rien en conditions réelles, et le logit peut ne pas converger.")
        else:
            status, msg = "ok", "Aucune variable ne semble prédire parfaitement la classe à elle seule."
        results.append({
            "id": "separation",
            "label_fr": PRECHECK_LABELS.get("separation", "Séparation parfaite (fuite ?)"),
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
            "message_fr": (f"Matrice de confusion au seuil {threshold:.2f} (classe positive : « {positive} »). "
                           "Lignes = classes réelles, colonnes = classes prédites. La diagonale porte les bonnes "
                           "prédictions ; hors diagonale, les faux positifs et faux négatifs, dont les coûts respectifs "
                           "guident le choix du seuil."),
        },
        "roc_curve": {
            "points": roc_points, "auc": auc, "youden": youden,
            "message_fr": ("Courbe ROC : taux de vrais positifs contre taux de faux positifs pour tous les seuils. "
                           f"AUC = {auc:.3f} (0,5 = hasard, 1 = parfait). Le point de Youden maximise "
                           "sensibilité + spécificité − 1 : un bon seuil de départ quand les deux erreurs coûtent pareil."),
        },
        "pr_curve": {
            "points": pr_points, "auc_pr": auc_pr,
            "message_fr": (f"Courbe précision-rappel (AUC-PR = {auc_pr:.3f}). Plus informative que la ROC quand la "
                           f"classe « {positive} » est rare : elle montre le compromis entre attraper les vrais cas "
                           "(rappel) et éviter les fausses alertes (précision)."),
        },
        "calibration_curve": {
            "points": calib, "brier": brier,
            "message_fr": (f"Calibration : probabilité prédite (déciles) contre fréquence observée. Des points proches "
                           f"de la diagonale = probabilités fiables. Score de Brier = {brier:.4f} (plus petit = mieux)."),
        },
        "proba_distribution": {
            "bins": dist, "classes": [negative, positive],
            "message_fr": ("Distribution des probabilités prédites, séparée par classe réelle. Deux bosses bien "
                           "séparées = classes discernables ; un fort recouvrement = le seuil ne pourra pas tout résoudre."),
        },
        "threshold_table": {
            "rows": rows, "youden_threshold": youden["threshold"],
            "message_fr": ("Pour chaque seuil : précision, rappel, F1 et indice de Youden, calculés sur la VALIDATION "
                           "(jamais le test). Abaisser le seuil attrape plus de positifs mais multiplie les fausses alertes."),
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
            "message_fr": ("Matrice de confusion K×K (validation) : lignes = classes réelles, colonnes = classes "
                           "prédites (au maximum de probabilité). Repérez les paires de classes souvent confondues : "
                           "c'est là que le modèle manque d'information discriminante."),
        },
        "class_predictions": {
            "predicted": pred_counts, "actual": actual_counts,
            "message_fr": "Effectifs prédits contre effectifs réels par classe : un déficit systématique sur une classe signale qu'elle est « absorbée » par les autres.",
        },
        "roc_ovr": {
            "curves": roc_ovr,
            "message_fr": ("Courbes ROC un-contre-tous : chaque classe contre toutes les autres, avec son AUC et son "
                           "seuil de Youden propre. Une classe à faible AUC est mal séparée du reste."),
        },
        "metrics": {
            "values": metrics, "order": METRIC_ORDER_MULTI,
            "imbalance_ratio": round(ratio, 2) if ratio else None,
            "message_fr": METRICS_NOTE_MULTI,
        },
    }


# ======================================================================
#  Seuil de décision (validation uniquement ; refusé si le run est figé)
# ======================================================================

def set_threshold(session_id: str, run_id: str, threshold: float) -> dict:
    from backend import ml_utils
    run = ml_utils.get_run(session_id, run_id)
    if run.get("task") != "classification" or run.get("n_classes") != 2:
        raise HTTPException(status_code=400, detail="Le seuil de décision ne s'applique qu'à la classification binaire.")
    if run.get("is_frozen"):
        raise HTTPException(status_code=400,
                            detail="Ce modèle est figé (déjà évalué sur le jeu de test) : son seuil est verrouillé. "
                                   "On ne règle jamais le seuil après avoir vu le test : entraînez un nouveau modèle.")
    if not (0.0 < threshold < 1.0):
        raise HTTPException(status_code=400, detail="Le seuil doit être strictement compris entre 0 et 1.")
    run["threshold"] = float(threshold)
    run["threshold_source"] = "choisi sur la validation"
    runs = ml_utils.get_runs(session_id)
    runs[run_id] = run
    set_value(session_id, "modeling_runs", runs)
    return {"run_id": run_id, "threshold": run["threshold"],
            "threshold_source": run["threshold_source"],
            "message_fr": f"Seuil de décision fixé à {threshold:.2f} (réglé sur la validation, jamais sur le test)."}


# ======================================================================
#  Effets marginaux (MNLogit : get_margeff ; logit ordonné : numérique + delta)
# ======================================================================

def marginal_effects(session_id: str, run_id: str, at: str = "average") -> dict:
    from backend import ml_utils
    from scipy import stats as sps
    run = ml_utils.get_run(session_id, run_id)
    if run["model_id"] not in ("clf_mnlogit", "clf_ologit"):
        raise HTTPException(status_code=400,
                            detail="Les effets marginaux sont disponibles pour le logit multinomial et le logit ordonné.")
    if at not in ("mean", "average"):
        raise HTTPException(status_code=400, detail="Le paramètre « at » doit valoir « mean » (MEM) ou « average » (AME).")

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

    kind = "AME (effets marginaux moyens)" if at == "average" else "MEM (effets marginaux au point moyen)"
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
            "message_fr": ("Contrôle de cohérence : pour chaque variable, la somme des effets sur toutes les "
                           "modalités doit être ≈ 0 (les probabilités somment à 1). "
                           + ("Vérifié." if max_dev < 1e-4 else "Écart détecté : résultats à prendre avec prudence.")),
        },
        "message_fr": ("Lecture : « une hausse d'une unité de X modifie P(Y = k) de [effet en points de pourcentage], "
                       "toutes choses égales par ailleurs ». Pour une indicatrice issue d'une variable catégorielle, "
                       "l'effet se lit par rapport à la modalité omise. À la différence des coefficients, les effets "
                       "marginaux se lisent DIRECTEMENT en probabilité, pour chaque modalité de la cible."),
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
        raise HTTPException(status_code=400, detail="Le test d'IIA de Hausman s'applique au logit multinomial.")
    pipeline = run["_pipeline"]
    clf = pipeline.named_steps["model"]
    classes = [str(c) for c in clf.classes_]  # référence en premier
    reference = classes[0]
    dropped = str(dropped_category)
    if dropped == reference:
        raise HTTPException(status_code=400,
                            detail=f"On ne peut pas retirer la catégorie de référence « {reference} ». "
                                   "Testez les autres modalités (ou changez de référence et réentraînez).")
    if dropped not in classes:
        raise HTTPException(status_code=400, detail=f"Modalité inconnue : « {dropped} ». Modalités : " + ", ".join(classes))
    if len(classes) <= 3:
        note_small = " (avec 3 modalités, retirer une catégorie laisse un logit binaire : le test reste calculable mais peu de coefficients sont comparés)."
    else:
        note_small = ""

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
        verdict = ("Statistique de Hausman négative : cela peut arriver (la différence des matrices de covariance "
                   "n'est pas définie positive) et suggère généralement que l'IIA n'est PAS rejetée.")
        conclusion = "iia_non_rejetee"
    elif p_value is not None and p_value > 0.05:
        verdict = (f"p = {p_value:.4f} > 0,05 : on ne rejette pas l'hypothèse d'IIA. Les rapports de probabilités "
                   "entre modalités semblent insensibles au retrait de cette alternative. Le logit multinomial paraît approprié.")
        conclusion = "iia_non_rejetee"
    else:
        verdict = (f"p = {p_value:.4f} ≤ 0,05 : l'hypothèse d'IIA est rejetée pour cette modalité. Les alternatives "
                   "ne semblent pas indépendantes. Envisagez un autre modèle (probit multinomial, logit emboîté) "
                   "et interprétez le logit multinomial avec prudence.")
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
        "message_fr": ("Test d'IIA de Hausman : on réestime le modèle sans la modalité « " + dropped + " » et l'on "
                       "compare les coefficients communs : H = (b_r − b_f)' [V_r − V_f]⁻¹ (b_r − b_f) "
                       "(pseudo-inverse utilisée" + (", la différence de covariances n'étant pas définie positive" if not_pd else "")
                       + "). " + verdict + note_small
                       + " Recommandation : testez chaque modalité tour à tour."),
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
        raise HTTPException(status_code=400, detail="Le test de Brant s'applique au logit ordonné.")
    pipeline = run["_pipeline"]
    clf = pipeline.named_steps["model"]
    order = [str(c) for c in clf.classes_]
    K = len(order)
    if K < 3:
        raise HTTPException(status_code=400, detail="Le test de Brant requiert au moins 3 modalités ordonnées.")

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
            raise HTTPException(status_code=400,
                                detail="Une des découpes cumulées ne contient qu'une seule classe : le test de Brant ne peut pas être calculé (effectifs insuffisants sur une modalité extrême).")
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
        verdict = (f"p = {global_p:.4f} > 0,05 : l'hypothèse des pentes parallèles (cotes proportionnelles) n'est pas "
                   "rejetée : le logit ordonné paraît approprié pour ces données.")
        conclusion = "parallelisme_non_rejete"
    else:
        verdict = (f"p = {global_p:.4f} ≤ 0,05 : l'hypothèse des cotes proportionnelles est douteuse : au moins une "
                   "variable n'a pas le même effet sur tous les seuils. En repli, le logit MULTINOMIAL (qui ne "
                   "suppose aucun ordre) est une alternative raisonnable ; regardez les p-values par variable pour "
                   "identifier les responsables.")
        conclusion = "parallelisme_rejete"

    payload = {
        "run_id": run_id,
        "class_order": order,
        "global": {"statistic": global_stat, "df": global_df, "p_value": global_p},
        "per_variable": per_variable,
        "conclusion": conclusion,
        "message_fr": ("Test de Brant : on estime K−1 régressions logistiques binaires cumulées (Y au-delà de chaque "
                       "seuil) et l'on teste, par une statistique de Wald, que chaque variable a le MÊME coefficient "
                       "dans toutes les équations. " + verdict),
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
        raise HTTPException(status_code=400,
                            detail="Ce modèle est déjà figé : il a été évalué sur le jeu de test. "
                                   "Pour continuer à expérimenter, entraînez un nouveau modèle (on n'optimise jamais sur le test).")
    _, _, X_test, y_test, _ = ml_utils._split_frames(session_id)
    mask = y_test.notna()
    X_test, y_test = X_test.loc[mask], y_test.loc[mask].astype(str)
    if len(y_test) == 0:
        raise HTTPException(status_code=400, detail="Le jeu de test ne contient aucune observation valide.")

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
                            detail="Colonnes manquantes dans les données à prédire : " + ", ".join(missing))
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
    entry = MODEL_REGISTRY[run["model_id"]]
    diag = compute_diagnostics_classification(session_id, run_id)
    tno = {"n": 0}

    def title(txt):
        tno["n"] += 1
        return f"<p class='tabtitle'>Tableau {tno['n']} : {txt}</p>"

    def metric_rows(metrics):
        labels = {"auc": "AUC (ROC)", "auc_pr": "AUC-PR", "f1": "F1", "balanced_accuracy": "Balanced accuracy",
                  "accuracy": "Accuracy", "brier": "Brier", "log_loss": "Log-loss",
                  "f1_macro": "F1 macro"}
        rows = ""
        for k, m in metrics.items():
            if not isinstance(m, dict) or "mean" not in m:
                continue
            rows += (f"<tr><td>{labels.get(k, k.upper())}</td><td class='num'>{_fmt(m['mean'])}</td>"
                     f"<td class='num'>± {_fmt(m['std'], 3)}</td></tr>")
        return rows

    # --- Validation & baseline ---
    val_html = title("Performance en validation croisée (jeu d'entraînement)") + \
        f"<table><tr><th>Métrique</th><th>Moyenne</th><th>Écart-type</th></tr>{metric_rows(run['validation_metrics'])}</table>" + \
        f"<p class='note'>{run.get('metrics_note_fr', '')}</p>"
    if run.get("baseline"):
        b = run["baseline"]
        val_html += title(f"Modèle de référence (baseline) : {b['label']}") + \
            f"<table><tr><th>Métrique</th><th>Moyenne</th><th>Écart-type</th></tr>{metric_rows(b['metrics'])}</table>"

    # --- Matrice de confusion (validation, seuil courant) ---
    cm = diag["confusion_matrix"]
    classes = cm["classes"]
    head = "".join(f"<th>Prédit : {c}</th>" for c in classes)
    body = ""
    for actual in classes:
        cells = ""
        for predicted in classes:
            cell = next(x for x in cm["cells"] if x["actual"] == actual and x["predicted"] == predicted)
            cells += f"<td class='num'>{cell['count']} <span class='note'>({cell['pct']} %)</span></td>"
        body += f"<tr><th>Réel : {actual}</th>{cells}</tr>"
    seuil_txt = ""
    if run["n_classes"] == 2:
        seuil_txt = (f" au seuil de décision {float(run['threshold']):.2f} ({run.get('threshold_source')}), "
                     f"classe positive : « {run['positive_class']} »")
    conf_html = title("Matrice de confusion (validation" + seuil_txt + ")") + \
        f"<table><tr><th></th>{head}</tr>{body}</table>"

    # --- Discrimination & calibration (binaire) / ROC OvR (multiclasse) ---
    disc_html = ""
    if run["n_classes"] == 2:
        roc, pr, cal, tt = diag["roc_curve"], diag["pr_curve"], diag["calibration_curve"], diag["threshold_table"]
        disc_html += title("Discrimination et calibration (validation)")
        disc_html += ("<table><tr><th>Indicateur</th><th>Valeur</th></tr>"
                      f"<tr><td>AUC (ROC)</td><td class='num'>{_fmt(roc['auc'])}</td></tr>"
                      f"<tr><td>AUC-PR</td><td class='num'>{_fmt(pr['auc_pr'])}</td></tr>"
                      f"<tr><td>Score de Brier</td><td class='num'>{_fmt(cal['brier'])}</td></tr>"
                      f"<tr><td>Seuil de Youden (validation)</td><td class='num'>{_fmt(roc['youden']['threshold'], 3)}</td></tr>"
                      f"<tr><td>Seuil retenu</td><td class='num'>{_fmt(run['threshold'], 3)} ({run.get('threshold_source')})</td></tr>"
                      "</table>")
        cal_rows = "".join(f"<tr><td class='num'>{_fmt(c['predicted_mean'], 3)}</td>"
                           f"<td class='num'>{_fmt(c['observed_rate'], 3)}</td><td class='num'>{c['count']}</td></tr>"
                           for c in cal["points"])
        disc_html += title("Calibration par déciles de probabilité prédite") + \
            f"<table><tr><th>Probabilité prédite (moyenne)</th><th>Fréquence observée</th><th>Effectif</th></tr>{cal_rows}</table>" + \
            f"<p class='note'>{cal['message_fr']}</p>"
    else:
        rows = "".join(f"<tr><td>{c['class']}</td><td class='num'>{_fmt(c['auc'])}</td>"
                       f"<td class='num'>{_fmt(c['youden']['threshold'], 3)}</td></tr>"
                       for c in diag["roc_ovr"]["curves"])
        disc_html += title("Courbes ROC un-contre-tous : AUC et seuil de Youden par classe") + \
            f"<table><tr><th>Classe</th><th>AUC</th><th>Seuil de Youden</th></tr>{rows}</table>" + \
            f"<p class='note'>{diag['roc_ovr']['message_fr']}</p>"

    # --- Estimation économétrique ---
    est_html = ""
    s = run.get("summary")
    if s and s.get("kind") == "logit":
        rows = "".join(
            f"<tr><td>{r['variable']}</td><td class='num'>{_fmt(r['coefficient'])}</td>"
            f"<td class='num'>{_fmt(r['std_error'])}</td><td class='num'>{_fmt(r['p_value'], 3)}{_stars(r['p_value'])}</td>"
            f"<td class='num'>{_fmt(r['odds_ratio'])}</td><td class='num'>[{_fmt(r['or_ci_low'])} ; {_fmt(r['or_ci_high'])}]</td></tr>"
            for r in s["coefficients"])
        est_html = "<h2>Estimation : régression logistique</h2>" + \
            title(f"Coefficients, p-values et odds ratios (classe positive : « {s['positive_class']} »)") + \
            ("<table><tr><th>Variable</th><th>Coef.</th><th>Erreur-type</th><th>p-value</th><th>Odds ratio</th><th>IC 95 %</th></tr>"
             f"{rows}</table>"
             f"<p class='note'>Pseudo-R² de McFadden = {_fmt(s['pseudo_r2'], 3)} · test LR : p = {_fmt(s['llr_pvalue'], 3)} · "
             f"n = {s['n_obs']}. {s['message_fr']} Significativité : * p&lt;0,10 ; ** p&lt;0,05 ; *** p&lt;0,01.</p>")
    elif s and s.get("kind") == "mnlogit":
        est_html = "<h2>Estimation : logit multinomial</h2>" + \
            f"<p><strong>Catégorie de référence : « {s['reference']} »</strong>, rappelée pour chaque équation.</p>"
        for eq in s["equations"]:
            rows = "".join(
                f"<tr><td>{r['variable']}</td><td class='num'>{_fmt(r['coefficient'])}</td>"
                f"<td class='num'>{_fmt(r['std_error'])}</td><td class='num'>{_fmt(r['p_value'], 3)}{_stars(r['p_value'])}</td>"
                f"<td class='num'>{_fmt(r['rrr'])}</td><td class='num'>[{_fmt(r['rrr_ci_low'])} ; {_fmt(r['rrr_ci_high'])}]</td></tr>"
                for r in eq["rows"])
            est_html += title(f"Équation « {eq['category']} » contre « {s['reference']} » (référence)") + \
                ("<table><tr><th>Variable</th><th>Coef.</th><th>Erreur-type</th><th>p-value</th><th>RRR</th><th>IC 95 %</th></tr>"
                 f"{rows}</table>")
        est_html += (f"<p class='note'>Log-vraisemblance = {_fmt(s['log_likelihood'])} · LR χ² = {_fmt(s['llr'])} "
                     f"(p = {_fmt(s['llr_pvalue'], 3)}) · pseudo-R² de McFadden = {_fmt(s['pseudo_r2'], 3)} · "
                     f"AIC = {_fmt(s['aic'])} · BIC = {_fmt(s['bic'])} · n = {s['n_obs']}. {s['message_fr']} "
                     "Significativité : * p&lt;0,10 ; ** p&lt;0,05 ; *** p&lt;0,01.</p>")
    elif s and s.get("kind") == "gologit":
        est_html = "<h2>Estimation : logit ordinal généralisé</h2>" + \
            f"<p><strong>Ordre des modalités : {' &lt; '.join(s['class_order'])}</strong>. Un modèle logistique séparé est estimé par seuil, sans hypothèse de cotes proportionnelles.</p>"
        for t in s["thresholds"]:
            rows = "".join(
                f"<tr><td>{r['variable']}</td><td class='num'>{_fmt(r['coefficient'])}</td>"
                f"<td class='num'>{_fmt(r['std_error'])}</td><td class='num'>{_fmt(r['p_value'], 3)}{_stars(r['p_value'])}</td>"
                f"<td class='num'>{_fmt(r['odds_ratio'])}</td><td class='num'>[{_fmt(r['or_ci_low'])} ; {_fmt(r['or_ci_high'])}]</td></tr>"
                for r in t["rows"])
            est_html += title(f"Seuil « {t['label']} »") + \
                ("<table><tr><th>Variable</th><th>Coef.</th><th>Erreur-type</th><th>p-value</th><th>Odds ratio</th><th>IC 95 %</th></tr>"
                 f"{rows}</table>"
                 f"<p class='note'>Pseudo-R² de McFadden = {_fmt(t['pseudo_r2'], 3)} · AIC = {_fmt(t['aic'])} · "
                 f"BIC = {_fmt(t['bic'])} · n = {t['n_obs']}.</p>")
        est_html += f"<p class='note'>{s['message_fr']} Significativité : * p&lt;0,10 ; ** p&lt;0,05 ; *** p&lt;0,01.</p>"

    # --- Effets marginaux (si calculés) ---
    me_html = ""
    me = run.get("marginal_effects")
    if me:
        rows = "".join(
            f"<tr><td>{r['variable']}</td><td>{r['category']}</td><td class='num'>{_fmt(r['effect_pp'], 3)}</td>"
            f"<td class='num'>{_fmt(r['std_error'])}</td><td class='num'>{_fmt(r['p_value'], 3)}{_stars(r['p_value'])}</td></tr>"
            for r in me["effects"])
        me_html = "<h2>Effets marginaux</h2>" + \
            title(me["kind_fr"] + " : effet sur P(Y = k), en points de pourcentage") + \
            ("<table><tr><th>Variable</th><th>Modalité de la cible</th><th>Effet (pp)</th><th>Erreur-type</th><th>p-value</th></tr>"
             f"{rows}</table>"
             f"<p class='note'>{me['message_fr']} {me['coherence_check']['message_fr']}</p>")

    # --- Robustesse (IIA / Brant) ---
    rob_html = ""
    if run.get("iia_tests"):
        rows = "".join(
            f"<tr><td>{t['dropped_category']}</td><td class='num'>{_fmt(t['statistic'])}</td>"
            f"<td class='num'>{t['df']}</td><td class='num'>{_fmt(t['p_value'], 4)}</td>"
            f"<td>{'IIA non rejetée' if t['conclusion'] == 'iia_non_rejetee' else 'IIA rejetée'}</td></tr>"
            for t in run["iia_tests"])
        rob_html += "<h2>Robustesse : test d'IIA de Hausman</h2>" + \
            title("Statistique de Hausman par modalité retirée") + \
            f"<table><tr><th>Modalité retirée</th><th>Statistique</th><th>ddl</th><th>p-value</th><th>Lecture</th></tr>{rows}</table>" + \
            "<p class='note'>Une statistique négative peut survenir et suggère généralement que l'IIA n'est pas rejetée.</p>"
    if run.get("brant_test"):
        bt = run["brant_test"]
        rows = "".join(
            f"<tr><td>{r['variable']}</td><td class='num'>{_fmt(r['statistic'])}</td>"
            f"<td class='num'>{r['df']}</td><td class='num'>{_fmt(r['p_value'], 4)}</td>"
            f"<td>{'pentes parallèles' if r['parallel_ok'] else 'écart aux pentes parallèles'}</td></tr>"
            for r in bt["per_variable"])
        rob_html += "<h2>Robustesse : test de Brant (cotes proportionnelles)</h2>" + \
            title("Test global et par variable") + \
            ("<table><tr><th>Variable</th><th>Statistique de Wald</th><th>ddl</th><th>p-value</th><th>Lecture</th></tr>"
             f"<tr><th>GLOBAL</th><td class='num'>{_fmt(bt['global']['statistic'])}</td>"
             f"<td class='num'>{bt['global']['df']}</td><td class='num'>{_fmt(bt['global']['p_value'], 4)}</td>"
             f"<td>{'non rejeté' if bt['conclusion'] == 'parallelisme_non_rejete' else 'REJETÉ'}</td></tr>{rows}</table>"
             f"<p class='note'>{bt['message_fr']}</p>")

    # --- Test final ---
    test_html = "<p class='note'>Ce modèle n'a pas été évalué sur le jeu de test.</p>"
    if run.get("is_frozen") and run.get("test_metrics"):
        t = dict(run["test_metrics"])
        n_test = t.pop("n_test", None)
        t.pop("confusion", None)
        thr = t.pop("threshold_used", None)
        rows = "".join(f"<tr><td>{k.replace('_', ' ').upper()}</td><td class='num'>{_fmt(v)}</td></tr>"
                       for k, v in t.items() if not isinstance(v, dict))
        extra = f"<p class='note'>Seuil de décision appliqué : {_fmt(thr, 3)}. </p>" if thr is not None else ""
        test_html = title("Évaluation finale (jeu de test, réalisée une seule fois)") + \
            f"<table><tr><th>Métrique</th><th>Jeu de test</th></tr>{rows}</table>" + extra + \
            f"<p class='note'>Évaluation réalisée une seule fois, sur {n_test} observations de test ; le modèle est figé.</p>"

    hypo_html = "".join(f"<li>{h}</li>" for h in entry["hypotheses"])
    prechecks_html = ""
    if prechecks:
        status_fr = {"ok": "OK", "warning": "Attention", "error": "Problème"}
        rows = "".join(
            f"<tr><td>{c['label_fr']}</td><td>{status_fr.get(c['status'], c['status'])}</td><td>{c['message_fr']}</td></tr>"
            for c in prechecks)
        prechecks_html = "<h2>Contrôles préalables</h2>" + title("Contrôles préalables (jeu d'entraînement)") + \
            f"<table><tr><th>Contrôle</th><th>Statut</th><th>Détail</th></tr>{rows}</table>"

    params_html = "".join(f"<tr><td>{k}</td><td class='num'>{v}</td></tr>" for k, v in run["params"].items()) \
        or "<tr><td colspan='2'>Aucun hyperparamètre (réglages par défaut).</td></tr>"
    generated = datetime.now(timezone.utc).strftime("%d/%m/%Y %H:%M UTC")
    n_train, n_test = len(setup["train_idx"]), len(setup["test_idx"])
    from backend import ml_effects
    effects_html = ml_effects.effects_report_html(run)
    extra_cfg = ""
    if run.get("reference_category"):
        extra_cfg += f"<tr><th>Catégorie de référence</th><td>{run['reference_category']}</td></tr>"
    if run.get("class_order"):
        extra_cfg += f"<tr><th>Ordre des modalités</th><td>{' &lt; '.join(run['class_order'])}</td></tr>"
    if run.get("positive_class"):
        extra_cfg += f"<tr><th>Classe positive</th><td>{run['positive_class']} (classe minoritaire du train)</td></tr>"

    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>Rapport de résultats : {entry['label']}</title>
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
<h1>Rapport de résultats : {entry['label']}</h1>
<p class="note">ISSEA Data Management · généré le {generated} · identifiant du modèle entraîné : {run_id}</p>

<h2>Configuration</h2>
<table>
  <tr><th>Variable cible</th><td>{setup['target']}</td></tr>
  <tr><th>Variables explicatives</th><td>{', '.join(setup['features'])}</td></tr>
  <tr><th>Séparation train / test</th><td>{n_train} observations d'entraînement · {n_test} observations de test</td></tr>
  <tr><th>Validation</th><td>Validation croisée STRATIFIÉE à {run['cv_folds']} blocs sur le jeu d'entraînement</td></tr>
  <tr><th>Préréglage</th><td>{run['preset']}</td></tr>
  {extra_cfg}
</table>

<h2>Hypothèses et conditions du modèle</h2>
<ul>{hypo_html}</ul>
<p class="note">{entry['notes']}</p>

{prechecks_html}

<h2>Hyperparamètres effectifs</h2>
<table><tr><th>Paramètre</th><th>Valeur</th></tr>{params_html}</table>

<h2>Évaluation prédictive (validation)</h2>
{val_html}
{conf_html}
{disc_html}

{est_html}
{me_html}
{rob_html}

<h2>Évaluation finale sur le jeu de test</h2>
{test_html}
{effects_html}

<p class="note">Rapport généré automatiquement à partir des seuls résultats calculés par l'application.</p>
</body>
</html>"""
