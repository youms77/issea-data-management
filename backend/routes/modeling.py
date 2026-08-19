"""
ISSEA Data Management — Routeur de la page Modélisation.

Préfixe : /api/modeling — voir 019 §2 et prompts 020/021.
La logique vit dans backend/ml_utils.py ; le registre dans backend/ml_registry.py.
Aucun endpoint existant n'est modifié.
"""

from __future__ import annotations

import io
from typing import Any, Dict, List, Optional

import pandas as pd
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import HTMLResponse, StreamingResponse
from pydantic import BaseModel, Field

from backend.constants import DEFAULTS
from backend.ml_registry import registry_grouped, MODEL_REGISTRY
from backend import ml_utils, ml_anova
from backend.serialization import clean

router = APIRouter(prefix="/api/modeling", tags=["modeling"])


# ======================================================================
#  Registre
# ======================================================================

@router.get("/registry")
def registry():
    """Registre des modèles, groupé par module puis sous-module (le frontend construit son interface dessus)."""
    return clean({"modules": registry_grouped()})


# ======================================================================
#  Configuration & split verrouillé
# ======================================================================

class SetupReq(BaseModel):
    session_id: str
    task: str = Field(pattern="^(regression|classification)$")
    target: str
    features: List[str]
    train_size: float = DEFAULTS.get("TRAIN_SIZE", 0.8)
    stratify: Optional[bool] = None  # défaut : true si classification
    submodule: Optional[str] = None       # "binary" | "multinomial" | "ordinal" (classification)
    class_order: Optional[List[str]] = None  # ordre des modalités (logit ordonné)


@router.post("/setup")
def setup(req: SetupReq):
    if not (0.5 <= req.train_size <= 0.95):
        raise HTTPException(status_code=400, detail="La part d'entraînement doit être comprise entre 50 % et 95 %.")
    stratify = req.stratify if req.stratify is not None else (req.task == "classification")
    result = ml_utils.create_or_reuse_setup(
        req.session_id, req.task, req.target, req.features, req.train_size, stratify,
        submodule=req.submodule, class_order=req.class_order,
    )
    return clean(result)


# ======================================================================
#  Runs (modèles entraînés de la session)
# ======================================================================

@router.get("/runs")
def runs(session_id: str):
    """Modèles entraînés de la session, enrichis pour la comparaison (M5) :
    paramètres, blocs de validation, AIC/BIC quand le moteur est statsmodels,
    marqueurs « figé » et « réglé ». La baseline de la configuration courante
    est renvoyée à part, dans le champ `baseline`."""
    from backend import ml_compare
    return clean(ml_compare.list_runs(session_id))


@router.delete("/runs/{run_id}")
def delete_run(run_id: str, session_id: str):
    """Retire un modèle de la session. Les modèles figés sont supprimables :
    supprimer n'est pas modifier."""
    from backend import ml_compare
    return clean(ml_compare.delete_run(session_id, run_id))


# ======================================================================
#  Contrôles préalables
# ======================================================================

class PrechecksReq(BaseModel):
    session_id: str
    model_id: str


@router.post("/prechecks")
def prechecks(req: PrechecksReq):
    checks = ml_utils.run_prechecks(req.session_id, req.model_id)
    return clean({"model_id": req.model_id, "checks": checks})


# ======================================================================
#  Entraînement
# ======================================================================

class TrainReq(BaseModel):
    session_id: str
    model_id: str
    preset: Optional[str] = None          # "rapide" | "equilibre" | "precis"
    params: Optional[Dict[str, Any]] = None
    cv_folds: int = 5


@router.post("/train")
def train(req: TrainReq):
    if not (3 <= req.cv_folds <= 10):
        raise HTTPException(status_code=400, detail="Le nombre de blocs de validation croisée doit être entre 3 et 10.")
    run = ml_utils.train_model(req.session_id, req.model_id, req.preset, req.params, req.cv_folds)
    return clean(ml_utils.public_run(run))

class TrainEstimateReq(BaseModel):
    session_id: str
    model_id: str
    preset: Optional[str] = None
    params: Optional[Dict[str, Any]] = None
    cv_folds: int = 5


@router.post("/train/estimate")
def train_estimate(req: TrainEstimateReq):
    return clean(ml_utils.estimate_training_time(req.session_id, req.model_id, req.preset, req.params, req.cv_folds))


@router.get("/train/capabilities")
def train_capabilities():
    from backend import ml_jobs
    return {"cancellable": ml_jobs.fork_available()}


class TrainAsyncReq(BaseModel):
    session_id: str
    model_id: str
    preset: Optional[str] = None
    params: Optional[Dict[str, Any]] = None
    cv_folds: int = 5
    estimated_seconds: Optional[float] = None


@router.post("/train/async")
def train_async(req: TrainAsyncReq):
    if not (3 <= req.cv_folds <= 10):
        raise HTTPException(status_code=400, detail="Le nombre de blocs de validation croisée doit être entre 3 et 10.")
    from backend import ml_jobs
    try:
        job_id = ml_jobs.start_job(req.session_id, req.model_id, req.preset, req.params,
                                   req.cv_folds, req.estimated_seconds)
    except RuntimeError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return {"job_id": job_id}


@router.get("/train/status/{job_id}")
def train_status(job_id: str):
    from backend import ml_jobs
    try:
        status = ml_jobs.poll_job(job_id)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))
    if status["status"] == "done":
        run = ml_jobs.take_result(job_id)
        status["run"] = ml_utils.public_run(run)
    return clean(status)


@router.post("/train/cancel/{job_id}")
def train_cancel(job_id: str):
    from backend import ml_jobs
    try:
        return clean(ml_jobs.cancel_job(job_id))
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))
    
# ======================================================================
#  Diagnostics (prédictions de validation out-of-fold)
# ======================================================================

class RunReq(BaseModel):
    session_id: str
    run_id: str


@router.post("/diagnostics")
def diagnostics(req: RunReq):
    return clean(ml_utils.compute_diagnostics(req.session_id, req.run_id))


# ======================================================================
#  Évaluation finale sur le jeu de test (action unique — fige le run)
# ======================================================================

@router.post("/evaluate-test")
def evaluate_test(req: RunReq):
    run = ml_utils.evaluate_on_test(req.session_id, req.run_id)
    payload = ml_utils.public_run(run)
    payload["message_fr"] = ("Modèle figé : le jeu de test a été utilisé une seule fois. "
                             "Pour continuer à expérimenter, entraînez un nouveau modèle.")
    return clean(payload)


# ======================================================================
#  Classification — actions spécifiques (M2/M3)
# ======================================================================

class SetThresholdReq(BaseModel):
    session_id: str
    run_id: str
    threshold: float


@router.post("/set-threshold")
def set_threshold(req: SetThresholdReq):
    """Règle le seuil de décision d'un modèle binaire (sur la validation, jamais après le test)."""
    from backend import ml_classification
    return clean(ml_classification.set_threshold(req.session_id, req.run_id, req.threshold))


class MarginalEffectsReq(BaseModel):
    session_id: str
    run_id: str
    at: str = "average"        # "average" (AME) | "mean" (MEM)


@router.post("/marginal-effects")
def marginal_effects(req: MarginalEffectsReq):
    """Effets marginaux d'un logit multinomial ou ordonné (lecture directe en probabilité)."""
    from backend import ml_classification
    return clean(ml_classification.marginal_effects(req.session_id, req.run_id, req.at))


class IIAReq(BaseModel):
    session_id: str
    run_id: str
    dropped_category: str


@router.post("/iia-test")
def iia_test(req: IIAReq):
    """Test d'IIA de Hausman pour le logit multinomial (à lancer modalité par modalité)."""
    from backend import ml_classification
    return clean(ml_classification.iia_hausman_test(req.session_id, req.run_id, req.dropped_category))


@router.post("/brant-test")
def brant_test(req: RunReq):
    """Test de Brant (hypothèse des cotes proportionnelles) pour le logit ordonné."""
    from backend import ml_classification
    return clean(ml_classification.brant_test(req.session_id, req.run_id))


# ----------------------------------------------------------------------
#  Étape 7 — Effets & interprétation avancés (permutation, PDP, SHAP)
# ----------------------------------------------------------------------
class EffectsReq(BaseModel):
    session_id: str
    run_id: str
    kind: str                                   # "permutation_importance" | "pdp" | "shap"
    features: list[str] | None = None           # PDP : 1 variable (1D) ou 2 (2D)
    target_class: str | None = None             # classification : modalité expliquée
    max_samples: int = 500                      # SHAP : taille de l'échantillon expliqué
    n_repeats: int = 10                         # permutation : nombre de répétitions


@router.post("/effects")
def effects(req: EffectsReq):
    """Importance par permutation, dépendance partielle (PDP) ou valeurs de Shapley (SHAP).

    Résultats mis en cache par (run, type, options) : un second appel identique est instantané.
    Rien n'est jamais calculé sur le jeu de test ; l'importance par permutation utilise, quand
    c'est possible, un pli de validation dédié refait à part (jamais le test).
    """
    from backend import ml_effects  # import paresseux : shap n'est chargé qu'à l'usage
    return clean(ml_effects.compute_effects(
        req.session_id, req.run_id, req.kind,
        features=req.features,
        target_class=req.target_class,
        max_samples=req.max_samples,
        n_repeats=req.n_repeats,
    ))

# ======================================================================
#  Étape 6 — Comparaison & amélioration (M5, prompt 025)
#  Logique dans backend/ml_compare.py. Aucun de ces chemins ne touche au jeu
#  de test : la comparaison et la recherche d'hyperparamètres se font sur la
#  validation croisée du train, et les métriques de test ne sont recopiées que
#  pour les modèles que l'utilisateur a lui-même figés.
# ======================================================================

class CompareReq(BaseModel):
    session_id: str
    run_ids: List[str]


@router.post("/compare")
def compare(req: CompareReq):
    """Tableau aligné des modèles sélectionnés (mêmes métriques, meilleure valeur
    repérée par colonne), baseline incluse. Refuse une sélection dont les modèles
    ne portent pas sur la même cible ou la même famille."""
    from backend import ml_compare
    return clean(ml_compare.compare_runs(req.session_id, req.run_ids))


class TuneReq(BaseModel):
    session_id: str
    model_id: str
    search: str = Field(default="random", pattern="^(grid|random)$")
    n_iter: int = 20
    cv_folds: int = 5
    param_space: Optional[Dict[str, List[Any]]] = None


@router.post("/tune/estimate")
def tune_estimate(req: TuneReq):
    """Nombre d'ajustements prévus et durée estimée, à annoncer AVANT de lancer
    la recherche (available=false et message honnête si elle est trop coûteuse)."""
    from backend import ml_compare
    return clean(ml_compare.estimate_tuning(req.session_id, req.model_id, req.search,
                                            req.n_iter, req.cv_folds, req.param_space))


@router.post("/tune")
def tune(req: TuneReq):
    """Recherche d'hyperparamètres par validation croisée sur le train, puis
    création d'un nouveau modèle entraîné avec les meilleurs réglages."""
    if not (1 <= req.n_iter <= 200):
        raise HTTPException(status_code=400, detail="Le nombre d'essais doit être compris entre 1 et 200.")
    from backend import ml_compare
    return clean(ml_compare.tune_model(req.session_id, req.model_id, req.search,
                                       req.n_iter, req.cv_folds, req.param_space))


# ======================================================================
#  ANOVA / ANCOVA — plan à n facteurs (M1bis, prompt 027)
#  Logique dans backend/ml_anova.py (moteur autonome : statsmodels + pingouin).
#  Ne réutilise PAS SetupReq/TrainReq/RunReq : le plan ANOVA a sa propre forme
#  (facteurs + covariables + sujet) et aucune notion de split train/test ou de
#  "run" figé — c'est une analyse inférentielle, pas un modèle qu'on évalue
#  sur un jeu de test. ml_anova renvoie déjà des dicts nettoyés (clean()
#  appliqué en interne) : pas besoin de ré-envelopper ici.
# ======================================================================

class AnovaFactorSpec(BaseModel):
    name: str
    type: str = Field(pattern="^(independent|repeated)$")


class AnovaDesignReq(BaseModel):
    session_id: str
    target: str
    factors: List[AnovaFactorSpec]
    covariates: List[str] = Field(default_factory=list)
    subject_id: Optional[str] = None


class AnovaSessionReq(BaseModel):
    session_id: str


class AnovaPosthocReq(BaseModel):
    session_id: str
    factor: str
    method: Optional[str] = "holm"      # "holm" (défaut) | "tukey"


@router.post("/anova/design")
def anova_design(req: AnovaDesignReq):
    """Valide la composition du plan et renvoie les effectifs par cellule, ou
    un message honnête si la composition n'est pas prise en charge (jamais de
    plantage : available=false plutôt qu'une erreur)."""
    factors = [f.model_dump() for f in req.factors]
    return ml_anova.build_design(req.session_id, req.target, factors, req.covariates, req.subject_id)


@router.post("/anova/train")
def anova_train(req: AnovaSessionReq):
    """Ajuste le modèle (statsmodels ou pingouin selon la composition) et
    renvoie le tableau ANOVA/ANCOVA, les moyennes par cellule et les données
    du graphique d'interaction."""
    return ml_anova.train_anova(req.session_id)


@router.post("/anova/diagnostics")
def anova_diagnostics(req: AnovaSessionReq):
    """Levene, Shapiro (global et par cellule), sphéricité, résidus vs
    ajustés et QQ-plot."""
    return ml_anova.anova_diagnostics(req.session_id)


@router.post("/anova/posthoc")
def anova_posthoc(req: AnovaPosthocReq):
    """Comparaisons par paires pour un facteur (Holm-Bonferroni par défaut ;
    Tukey proposé uniquement pour un facteur indépendant sur plan équilibré)."""
    return ml_anova.anova_posthoc(req.session_id, req.factor, req.method)


# ======================================================================
#  Module Non supervisé — partitionnement et détection d'anomalies
#  Logique dans backend/ml_unsupervised.py. Ce module ne partage RIEN avec le
#  parcours supervisé : pas de `modeling_setup`, pas de séparation train/test,
#  pas de « run » figé. Sans variable cible, il n'y a rien à généraliser ni à
#  protéger d'une fuite : toutes les observations servent à décrire les données.
# ======================================================================

class UnsupervisedReq(BaseModel):
    session_id: str
    model_id: str
    features: List[str]
    params: Optional[Dict[str, Any]] = None


class UnsupervisedKReq(BaseModel):
    session_id: str
    features: List[str]
    model_id: str = "uns_kmeans"
    k_min: int = 2
    k_max: int = 10


class UnsupervisedEpsReq(BaseModel):
    session_id: str
    features: List[str]
    min_samples: int = 5


@router.post("/unsupervised/prechecks")
def unsupervised_prechecks(req: UnsupervisedReq):
    """Contrôles sur les variables retenues : effectif, valeurs manquantes,
    échelles, variables constantes, cardinalité, dimension."""
    from backend import ml_unsupervised
    return clean(ml_unsupervised.run_prechecks(req.session_id, req.model_id, req.features))


@router.post("/unsupervised/suggest-k")
def unsupervised_suggest_k(req: UnsupervisedKReq):
    """Courbe du coude (inertie) et courbe de silhouette, pour choisir le
    nombre de groupes sur deux critères plutôt qu'au jugé."""
    from backend import ml_unsupervised
    return clean(ml_unsupervised.suggest_k(req.session_id, req.features, req.model_id,
                                           req.k_min, req.k_max))


@router.post("/unsupervised/kdistance")
def unsupervised_kdistance(req: UnsupervisedEpsReq):
    """Courbe des k-distances, pour choisir le rayon de voisinage de DBSCAN."""
    from backend import ml_unsupervised
    return clean(ml_unsupervised.kdistance_curve(req.session_id, req.features, req.min_samples))


@router.post("/unsupervised/fit")
def unsupervised_fit(req: UnsupervisedReq):
    """Lance le partitionnement ou la détection d'anomalies selon le
    sous-module du modèle demandé, et renvoie l'ensemble des résultats
    (affectation, indices de qualité, profils, projection)."""
    from backend import ml_unsupervised
    entry = MODEL_REGISTRY.get(req.model_id)
    if entry is None or entry.get("module") != "unsupervised":
        raise HTTPException(status_code=400,
                            detail=f"Modèle inconnu ou hors du module Non supervisé : {req.model_id}")
    if entry.get("submodule") == "anomaly":
        return clean(ml_unsupervised.fit_anomaly(req.session_id, req.model_id, req.features, req.params))
    return clean(ml_unsupervised.fit_clustering(req.session_id, req.model_id, req.features, req.params))


@router.get("/unsupervised/result")
def unsupervised_result(session_id: str):
    """Dernier résultat non supervisé de la session (pour retrouver l'écran
    après un aller-retour dans la page)."""
    from backend import ml_unsupervised
    return clean({"result": ml_unsupervised.get_result(session_id)})


@router.get("/unsupervised/export")
def unsupervised_export(session_id: str):
    """Données d'origine augmentées de la colonne de groupe (ou d'anomalie), en CSV."""
    from backend import ml_unsupervised
    out = ml_unsupervised.export_assignment(session_id)
    buf = io.StringIO()
    out.to_csv(buf, index=False)
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=groupes.csv"},
    )


# ======================================================================
#  Module Modèles spécialisés — survie et règles d'association
#  Logique dans backend/ml_survival.py et backend/ml_association.py. Comme le
#  module Non supervisé, ces méthodes n'ont ni cible à prédire, ni séparation
#  train/test : elles décrivent et expliquent la cohorte observée.
# ======================================================================

class SurvivalBaseReq(BaseModel):
    session_id: str
    duration: str
    event: str
    event_value: Optional[str] = None


class SurvivalKMReq(SurvivalBaseReq):
    group: Optional[str] = None
    confidence: float = 0.95


class SurvivalCoxReq(SurvivalBaseReq):
    covariates: List[str]
    confidence: float = 0.95


@router.get("/survival/event-options")
def survival_event_options(session_id: str, event: str):
    """Modalités de la variable d'événement, pour savoir laquelle signale
    l'événement observé (le reste étant traité comme censuré)."""
    from backend import ml_survival
    return clean(ml_survival.event_options(session_id, event))


@router.post("/survival/kaplan-meier")
def survival_kaplan_meier(req: SurvivalKMReq):
    """Courbe de survie estimée, globale ou par groupe, avec intervalles de
    confiance, médiane, table des sujets à risque et test du log-rank."""
    from backend import ml_survival
    return clean(ml_survival.kaplan_meier(req.session_id, req.duration, req.event,
                                          req.event_value, req.group, req.confidence))


@router.post("/survival/cox")
def survival_cox(req: SurvivalCoxReq):
    """Modèle de Cox : rapports de risque, concordance, contrôle de
    l'hypothèse des risques proportionnels."""
    from backend import ml_survival
    return clean(ml_survival.cox_model(req.session_id, req.duration, req.event,
                                       req.covariates, req.event_value, req.confidence))


@router.get("/survival/results")
def survival_results(session_id: str):
    """Derniers résultats de survie de la session."""
    from backend import ml_survival
    return clean(ml_survival.get_results(session_id))


class AssociationPreviewReq(BaseModel):
    session_id: str
    layout: str = Field(default="wide", pattern="^(long|wide)$")
    transaction_col: Optional[str] = None
    item_col: Optional[str] = None
    columns: Optional[List[str]] = None


class AssociationMineReq(AssociationPreviewReq):
    min_support: float = 0.05
    min_confidence: float = 0.5
    min_lift: float = 1.0
    max_size: int = 3


@router.post("/association/preview")
def association_preview(req: AssociationPreviewReq):
    """Aperçu des transactions et des articles avant de lancer la recherche :
    évite de miner des données où chaque valeur forme un article unique."""
    from backend import ml_association
    return clean(ml_association.preview_transactions(req.session_id, req.layout,
                                                     req.transaction_col, req.item_col, req.columns))


@router.post("/association/mine")
def association_mine(req: AssociationMineReq):
    """Combinaisons fréquentes (Apriori) puis règles avec support, confiance,
    lift, leverage et conviction."""
    from backend import ml_association
    return clean(ml_association.mine_rules(
        req.session_id, req.layout, req.min_support, req.min_confidence,
        req.min_lift, req.max_size, req.transaction_col, req.item_col, req.columns,
    ))


@router.get("/association/result")
def association_result(session_id: str):
    """Dernier résultat de règles d'association de la session."""
    from backend import ml_association
    return clean({"result": ml_association.get_result(session_id)})


@router.get("/association/export")
def association_export(session_id: str):
    """Règles trouvées, en CSV."""
    from backend import ml_association
    out = ml_association.export_rules(session_id)
    buf = io.StringIO()
    out.to_csv(buf, index=False)
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=regles_association.csv"},
    )


# ======================================================================
#  Prédiction — saisie manuelle (JSON) ou fichier (CSV / Excel)
# ======================================================================

class PredictReq(BaseModel):
    session_id: str
    run_id: str
    rows: List[Dict[str, Any]]
    as_csv: bool = False


def _predictions_response(out: pd.DataFrame, as_csv: bool):
    if as_csv:
        buf = io.StringIO()
        out.to_csv(buf, index=False)
        buf.seek(0)
        return StreamingResponse(
            iter([buf.getvalue()]),
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=predictions.csv"},
        )
    preview = out.where(pd.notna(out), None)
    return clean({
        "n": int(len(out)),
        "columns": [str(c) for c in out.columns],
        "rows": preview.to_dict(orient="records"),
    })


@router.post("/predict")
def predict(req: PredictReq):
    if not req.rows:
        raise HTTPException(status_code=400, detail="Aucune ligne à prédire.")
    new_df = pd.DataFrame(req.rows)
    out = ml_utils.predict_rows(req.session_id, req.run_id, new_df)
    return _predictions_response(out, req.as_csv)


@router.post("/predict-file")
async def predict_file(
    session_id: str = Form(...),
    run_id: str = Form(...),
    as_csv: bool = Form(False),
    file: UploadFile = File(...),
):
    name = (file.filename or "").lower()
    content = await file.read()
    try:
        if name.endswith(".csv"):
            new_df = pd.read_csv(io.BytesIO(content))
        elif name.endswith((".xlsx", ".xls")):
            new_df = pd.read_excel(io.BytesIO(content))
        else:
            raise HTTPException(status_code=400, detail="Format non pris en charge : utilisez un fichier CSV ou Excel (.xlsx).")
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=400, detail="Le fichier n'a pas pu être lu. Vérifiez son format et son encodage.")
    out = ml_utils.predict_rows(session_id, run_id, new_df)
    return _predictions_response(out, as_csv)


# ======================================================================
#  Export — rapport de résultats (HTML autonome)
# ======================================================================

class ExportReq(BaseModel):
    session_id: str
    run_id: str
    format: str = "html"
    include_prechecks: bool = True


@router.post("/export")
def export(req: ExportReq):
    if req.format != "html":
        raise HTTPException(status_code=400, detail="Seul le format HTML est disponible pour l'instant.")
    prechecks_data = None
    if req.include_prechecks:
        run = ml_utils.get_run(req.session_id, req.run_id)
        try:
            prechecks_data = ml_utils.run_prechecks(req.session_id, run["model_id"])
        except HTTPException:
            prechecks_data = None
    html = ml_utils.build_report_html(req.session_id, req.run_id, prechecks_data)
    return HTMLResponse(
        content=html,
        headers={"Content-Disposition": "attachment; filename=rapport_modele.html"},
    )
