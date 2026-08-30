"""
ISSEA Data Management — Registre des modèles de Machine Learning.

SOURCE DE VÉRITÉ UNIQUE pour la page Modélisation (voir 019 §2) :
une entrée par modèle, le frontend construit toute son interface dessus.
Ajouter un modèle = ajouter une entrée ici (+ sa fabrique dans ml_utils.py).

NB : ML_MODELS dans backend/constants.py est obsolète — ne plus s'en servir.
"""

from __future__ import annotations

# ---------------------------------------------------------------------------
# Identifiants partagés (contrôles, diagnostics, métriques) — libellés FR
# utilisés par le frontend pour l'affichage.
# ---------------------------------------------------------------------------

PRECHECK_LABELS = {
    "sample_size": "Taille de l'échantillon",
    "missing_values": "Valeurs manquantes",
    "target_distribution": "Distribution de la cible",
    "vif": "Multicolinéarité (VIF)",
    "near_zero_variance": "Variables quasi constantes",
    "class_counts": "Effectifs par classe",
    "separation": "Séparation parfaite (fuite ?)",
    "count_target": "Cible de comptage",
    "overdispersion": "Surdispersion",
    "zero_share": "Part de zéros",
    "positive_target": "Cible strictement positive",
    "target_shape": "Forme de la distribution",
    # Module Non supervisé : les contrôles portent sur les variables retenues,
    # puisqu'il n'y a pas de cible.
    "scaling": "Échelles des variables",
    "cardinality": "Modalités des variables qualitatives",
    "dimension": "Dimension par rapport à l'effectif",
    # Module Modèles spécialisés.
    "censoring": "Part d'observations censurées",
    "event_count": "Nombre d'événements observés",
    "group_counts": "Effectifs par groupe",
    "events_per_variable": "Événements par coefficient estimé",
    "transaction_count": "Nombre de transactions",
    "item_count": "Nombre d'articles distincts",
    "basket_size": "Taille des transactions",
}

DIAGNOSTIC_LABELS = {
    "residuals_vs_fitted": "Résidus vs valeurs ajustées",
    "residuals_hist": "Histogramme des résidus",
    "qq_plot": "Diagramme quantile-quantile (QQ-plot)",
    "observed_vs_predicted": "Observé vs prédit",
    "confusion_matrix": "Matrice de confusion",
    "roc_curve": "Courbe ROC",
    "pr_curve": "Courbe précision-rappel",
    "calibration_curve": "Calibration des probabilités",
    "proba_distribution": "Distribution des probabilités par classe",
    "threshold_table": "Seuil de décision",
    "roc_ovr": "Courbes ROC un-contre-tous",
    "class_predictions": "Effectifs prédits par classe",
    "deviance_residuals_vs_fitted": "Résidus de déviance vs ajustés",
    "rootogram": "Rootogramme (observé vs attendu)",
    # Module Non supervisé.
    "silhouette": "Silhouette par groupe",
    "cluster_profiles": "Profils des groupes",
    "pca_projection": "Projection du nuage (ACP)",
    "elbow_curve": "Courbe du coude et silhouette",
    "dendrogram": "Dendrogramme",
    "kdistance_curve": "Courbe des k-distances",
    "score_distribution": "Distribution des scores d'anomalie",
    "top_anomalies": "Observations les plus atypiques",
    # Module Modèles spécialisés.
    "survival_curve": "Courbe de survie",
    "risk_table": "Sujets encore à risque",
    "logrank": "Test du log-rank",
    "hazard_ratios": "Rapports de risque",
    "proportional_hazards": "Contrôle des risques proportionnels",
    "baseline_survival": "Survie de base",
    "concordance": "Concordance",
    "frequent_itemsets": "Combinaisons fréquentes",
    "rules_table": "Règles d'association",
    "lift_distribution": "Distribution du lift",
}

METRIC_LABELS = {
    "rmse": "RMSE (erreur quadratique moyenne)",
    "mae": "MAE (erreur absolue moyenne)",
    "r2": "R² (variance expliquée)",
    "auc": "AUC (aire sous la courbe ROC)",
    "auc_pr": "AUC-PR (aire sous précision-rappel)",
    "f1": "F1 (équilibre précision / rappel)",
    "balanced_accuracy": "Balanced accuracy (moyenne des rappels)",
    "accuracy": "Accuracy (taux de bonnes prédictions)",
    "brier": "Score de Brier (qualité des probabilités)",
    "log_loss": "Log-loss (qualité des probabilités)",
    "f1_macro": "F1 macro (moyenne non pondérée des F1 par classe)",
    "deviance": "Déviance moyenne (écart au modèle parfait)",
    "pinball": "Perte pinball (qualité du quantile médian)",
    # Non supervisé : indices de séparation des groupes, pas de généralisation.
    "silhouette": "Silhouette (séparation des groupes)",
    "davies_bouldin": "Davies-Bouldin (plus petit = mieux)",
    "calinski_harabasz": "Calinski-Harabasz (plus grand = mieux)",
    # Modèles spécialisés.
    "median_survival": "Médiane de survie",
    "concordance": "Concordance (C de Harrell)",
    "support": "Support (fréquence de la combinaison)",
    "confidence": "Confiance (fiabilité de la règle)",
    "lift": "Lift (écart à l'indépendance)",
}

# Contrôles préalables communs au sous-module « Régression continue ».
_PRECHECKS_LINEAR = ["sample_size", "missing_values", "target_distribution", "vif", "near_zero_variance"]
_PRECHECKS_TREE = ["sample_size", "missing_values", "target_distribution", "near_zero_variance"]
_DIAG_REG = ["residuals_vs_fitted", "residuals_hist", "qq_plot", "observed_vs_predicted"]
_METRICS_REG = ["rmse", "mae", "r2"]

# --- Classification -------------------------------------------------------
# Contrôles préalables : les modèles « économétriques » (logistique, multinomial,
# ordonné) ajoutent le test de séparation parfaite et le VIF ; les modèles ML
# se contentent des effectifs par classe.
_PRECHECKS_CLF_ML = ["sample_size", "missing_values", "class_counts", "near_zero_variance"]
_PRECHECKS_CLF_ECON = ["sample_size", "missing_values", "class_counts", "separation", "vif", "near_zero_variance"]
# Diagnostics : binaire (courbes ROC/PR, calibration, seuil) vs multiclasse (ROC un-contre-tous).
_DIAG_CLF_BINARY = ["confusion_matrix", "roc_curve", "pr_curve", "calibration_curve",
                    "proba_distribution", "threshold_table"]
_DIAG_CLF_MULTI = ["confusion_matrix", "roc_ovr", "class_predictions"]
# Métriques : jamais l'accuracy seule ; l'ordre reflète la priorité de lecture.
_METRICS_CLF_BINARY = ["auc", "auc_pr", "f1", "balanced_accuracy", "accuracy", "brier", "log_loss"]
_METRICS_CLF_MULTI = ["f1_macro", "balanced_accuracy", "log_loss", "accuracy"]

# Pondération des classes : levier n°2 de la hiérarchie anti-déséquilibre
# (le n°1 étant le réglage du seuil, après entraînement).
_CW = {
    "type": "choice",
    "choices": ["aucun", "équilibré"],
    "default": "aucun",
    "label_fr": "Pondération des classes",
    "help_fr": "« équilibré » donne plus de poids à la classe minoritaire, utile en cas de déséquilibre.",
}


def _hp(type_, minimum, maximum, step, default, label_fr, help_fr):
    """Petit constructeur pour un hyperparamètre du schéma."""
    return {
        "type": type_,          # "integer" | "number" | "choice"
        "min": minimum,
        "max": maximum,
        "step": step,
        "default": default,
        "label_fr": label_fr,
        "help_fr": help_fr,
    }


MODEL_REGISTRY = {

    # ======================================================================
    #  MODULE RÉGRESSION — sous-module « anova_ancova » — phase M1bis (027)
    #  Écran dédié côté frontend (AnovaDesignBuilder) : le plan est plus riche
    #  que le flux standard, d'où le marqueur "custom_ui": "anova". Les endpoints
    #  vivent sous /api/modeling/anova/* (routes/modeling_anova.py), PAS via le
    #  flux train/predict générique.
    # ======================================================================

    "reg_anova_ancova": {
        "id": "reg_anova_ancova",
        "label": "ANOVA / ANCOVA (plan à n facteurs)",
        "description": "Compare des moyennes selon un ou plusieurs facteurs (jusqu'à 5), avec covariable(s) optionnelle(s). Complète le test à un facteur de la page Bivariée pour couvrir le cas général.",
        "module": "regression",
        "submodule": "anova_ancova",
        "task": "regression",
        "engine": "mixed",  # moteur réel choisi selon la composition : statsmodels OU pingouin
        "available": True,
        "priority": 0,
        "custom_ui": "anova",  # le frontend route vers AnovaDesignBuilder (phase 2), pas SetupStep/ModelPicker
        "hypotheses": [
            "La cible est numérique (continue).",
            "Les résidus suivent approximativement une loi normale.",
            "Les variances sont homogènes entre les cellules du plan (testé par Levene).",
            "Les observations sont indépendantes pour les facteurs indépendants.",
            "Pour les facteurs à mesure répétée : sphéricité (testée par Mauchly ; correction de Greenhouse-Geisser sinon).",
            "En ANCOVA : homogénéité des pentes de la covariable entre modalités (testée avant le tableau principal).",
        ],
        "conditions": "Le bon choix quand on veut comparer des moyennes selon plusieurs facteurs catégoriels, mesurer leurs interactions, et éventuellement ajuster sur une covariable numérique (ANCOVA).",
        "limits": (
            "Périmètre pris en charge : (1) de 1 à 5 facteurs tous indépendants, avec ou sans "
            "covariable(s) [statsmodels] ; (2) de 1 à 5 facteurs tous à mesure répétée, sans "
            "covariable [pingouin] ; (3) exactement 1 facteur indépendant croisé avec 1 facteur "
            "à mesure répétée, sans covariable [pingouin]. Toute autre combinaison (ex. 2 indépendants "
            "+ 1 répété, ou répété + covariable) affiche un message honnête plutôt qu'un calcul bancal."
        ),
        # Cette entrée n'utilise PAS le flux générique (prechecks/diagnostics/metrics/hyperparams
        # standard) : elle possède son propre écran et ses propres endpoints. Les clés ci-dessous
        # restent présentes et vides pour rester compatibles avec le lecteur du registre.
        "prechecks": [],
        "diagnostics": [],
        "metrics": [],
        "hyperparams": {"schema": {}, "presets": {"rapide": {}, "equilibre": {}, "precis": {}}},
        "baseline_id": None,
        "notes": (
            "Trois moteurs selon la composition du plan choisi à la configuration : OLS + anova_lm "
            "(type II si équilibré, type III sinon) pour les facteurs indépendants et l'ANCOVA ; "
            "pingouin rm_anova (avec epsilon de Greenhouse-Geisser) pour les mesures répétées ; "
            "pingouin mixed_anova pour le plan mixte 1×1. Post-hoc par Holm-Bonferroni (Tukey en "
            "option sur le cas indépendant équilibré)."
        ),
    },

    # ======================================================================
    #  MODULE RÉGRESSION — sous-module « continuous » (cible numérique)
    # ======================================================================

    "reg_linear": {
        "id": "reg_linear",
        "label": "Régression linéaire",
        "description": "Le modèle de référence : une relation linéaire entre les variables explicatives et la cible.",
        "module": "regression",
        "submodule": "continuous",
        "task": "regression",
        "engine": "sklearn",
        "available": True,
        "hypotheses": [
            "La relation entre les explicatives et la cible est approximativement linéaire.",
            "Les erreurs sont indépendantes les unes des autres.",
            "La variance des erreurs est constante (homoscédasticité).",
            "Les résidus suivent approximativement une loi normale (nécessaire pour les tests et intervalles).",
            "Pas de multicolinéarité forte entre les variables explicatives.",
            "Sensible aux valeurs aberrantes : vérifiez-les au Prétraitement.",
        ],
        "prechecks": _PRECHECKS_LINEAR,
        "diagnostics": _DIAG_REG,
        "metrics": _METRICS_REG,
        "hyperparams": {"schema": {}, "presets": {"rapide": {}, "equilibre": {}, "precis": {}}},
        "baseline_id": "reg_linear",
        "notes": "Interprétable et rapide, mais limité aux relations linéaires. Point de départ recommandé (c'est aussi le modèle de référence affiché à côté des autres).",
    },

    "reg_polynomial": {
        "id": "reg_polynomial",
        "label": "Régression polynomiale",
        "description": "Une régression linéaire enrichie de puissances des variables, pour capter des courbures.",
        "module": "regression",
        "submodule": "continuous",
        "task": "regression",
        "engine": "sklearn",
        "available": True,
        "hypotheses": [
            "Mêmes hypothèses que la régression linéaire, appliquées aux termes polynomiaux.",
            "La relation est courbe mais régulière (pas de ruptures brutales).",
            "Le risque de surapprentissage augmente vite avec le degré : restez à 2 ou 3.",
            "Extrapoler au-delà des valeurs observées est très risqué (les polynômes divergent).",
            "Le nombre de variables créées explose avec le degré : évitez avec beaucoup d'explicatives.",
        ],
        "prechecks": _PRECHECKS_LINEAR,
        "diagnostics": _DIAG_REG,
        "metrics": _METRICS_REG,
        "hyperparams": {
            "schema": {
                "degree": _hp("integer", 2, 4, 1, 2, "Degré du polynôme",
                              "2 = paraboles, 3 = courbes en S. Au-delà, le modèle colle au bruit."),
            },
            "presets": {"rapide": {"degree": 2}, "equilibre": {"degree": 2}, "precis": {"degree": 3}},
        },
        "baseline_id": "reg_linear",
        "notes": "Utile pour une non-linéarité simple et visible sur un nuage de points. Pour des non-linéarités complexes, préférez une forêt aléatoire ou un boosting.",
    },

    "reg_ridge": {
        "id": "reg_ridge",
        "label": "Régression Ridge",
        "description": "Régression linéaire régularisée (pénalité L2) : coefficients plus stables en présence de variables corrélées.",
        "module": "regression",
        "submodule": "continuous",
        "task": "regression",
        "engine": "sklearn",
        "available": True,
        "hypotheses": [
            "Mêmes hypothèses de fond que la régression linéaire (linéarité, indépendance des erreurs).",
            "Tolère la multicolinéarité : c'est justement son intérêt.",
            "Nécessite des variables standardisées (fait automatiquement ici).",
            "Les coefficients sont légèrement biaisés (rétrécis vers zéro) mais plus stables.",
            "Ne met jamais un coefficient exactement à zéro : toutes les variables restent dans le modèle.",
        ],
        "prechecks": _PRECHECKS_LINEAR,
        "diagnostics": _DIAG_REG,
        "metrics": _METRICS_REG,
        "hyperparams": {
            "schema": {
                "alpha": _hp("number", 0.01, 100.0, 0.01, 1.0, "Force de la régularisation (alpha)",
                             "Plus alpha est grand, plus les coefficients sont rétrécis vers zéro."),
            },
            "presets": {"rapide": {"alpha": 1.0}, "equilibre": {"alpha": 1.0}, "precis": {"alpha": 0.5}},
        },
        "baseline_id": "reg_linear",
        "notes": "Recommandé quand les explicatives sont corrélées entre elles (VIF élevés) ou nombreuses par rapport aux observations.",
    },

    "reg_lasso": {
        "id": "reg_lasso",
        "label": "Régression Lasso",
        "description": "Régression linéaire régularisée (pénalité L1) : sélectionne automatiquement les variables utiles.",
        "module": "regression",
        "submodule": "continuous",
        "task": "regression",
        "engine": "sklearn",
        "available": True,
        "hypotheses": [
            "Mêmes hypothèses de fond que la régression linéaire.",
            "Nécessite des variables standardisées (fait automatiquement ici).",
            "Met certains coefficients exactement à zéro : sélection de variables intégrée.",
            "Instable si des variables sont très corrélées : il en choisit une arbitrairement (préférez alors Elastic Net).",
            "Suppose que seul un sous-ensemble des variables a un vrai effet (solution « parcimonieuse »).",
        ],
        "prechecks": _PRECHECKS_LINEAR,
        "diagnostics": _DIAG_REG,
        "metrics": _METRICS_REG,
        "hyperparams": {
            "schema": {
                "alpha": _hp("number", 0.001, 10.0, 0.001, 0.1, "Force de la régularisation (alpha)",
                             "Plus alpha est grand, plus de coefficients sont mis à zéro."),
                "max_iter": _hp("integer", 1000, 50000, 1000, 5000, "Itérations maximales",
                                "Augmentez si un avertissement de non-convergence apparaît."),
            },
            "presets": {
                "rapide": {"alpha": 0.1, "max_iter": 2000},
                "equilibre": {"alpha": 0.1, "max_iter": 5000},
                "precis": {"alpha": 0.05, "max_iter": 20000},
            },
        },
        "baseline_id": "reg_linear",
        "notes": "Idéal quand vous soupçonnez que peu de variables comptent vraiment et que vous voulez un modèle lisible.",
    },

    "reg_elastic_net": {
        "id": "reg_elastic_net",
        "label": "Elastic Net",
        "description": "Combine les pénalités Ridge (L2) et Lasso (L1) : sélection de variables ET gestion des corrélations.",
        "module": "regression",
        "submodule": "continuous",
        "task": "regression",
        "engine": "sklearn",
        "available": True,
        "hypotheses": [
            "Mêmes hypothèses de fond que la régression linéaire.",
            "Nécessite des variables standardisées (fait automatiquement ici).",
            "Adapté quand les variables sont nombreuses ET corrélées entre elles.",
            "Deux réglages à équilibrer (alpha et le mélange L1/L2) : demande un peu plus d'ajustement.",
        ],
        "prechecks": _PRECHECKS_LINEAR,
        "diagnostics": _DIAG_REG,
        "metrics": _METRICS_REG,
        "hyperparams": {
            "schema": {
                "alpha": _hp("number", 0.001, 10.0, 0.001, 0.1, "Force de la régularisation (alpha)",
                             "Intensité globale de la pénalité."),
                "l1_ratio": _hp("number", 0.0, 1.0, 0.05, 0.5, "Part de pénalité L1 (Lasso)",
                                "0 = comportement Ridge, 1 = comportement Lasso, 0.5 = équilibre."),
                "max_iter": _hp("integer", 1000, 50000, 1000, 5000, "Itérations maximales",
                                "Augmentez si un avertissement de non-convergence apparaît."),
            },
            "presets": {
                "rapide": {"alpha": 0.1, "l1_ratio": 0.5, "max_iter": 2000},
                "equilibre": {"alpha": 0.1, "l1_ratio": 0.5, "max_iter": 5000},
                "precis": {"alpha": 0.05, "l1_ratio": 0.5, "max_iter": 20000},
            },
        },
        "baseline_id": "reg_linear",
        "notes": "Le compromis le plus polyvalent des régressions régularisées : bon premier choix quand Ridge et Lasso hésitent.",
    },

    "reg_tree": {
        "id": "reg_tree",
        "label": "Arbre de décision",
        "description": "Découpe les données en règles « si… alors… » successives. Très lisible, capte les non-linéarités.",
        "module": "regression",
        "submodule": "continuous",
        "task": "regression",
        "engine": "sklearn",
        "available": True,
        "hypotheses": [
            "Aucune hypothèse de distribution : accepte relations non linéaires et interactions.",
            "Insensible à l'échelle des variables (pas besoin de standardisation).",
            "Instable : un petit changement dans les données peut produire un arbre très différent.",
            "Surapprend facilement si sa profondeur n'est pas limitée.",
            "N'extrapole pas : ses prédictions restent dans la plage des valeurs observées à l'entraînement.",
        ],
        "prechecks": _PRECHECKS_TREE,
        "diagnostics": _DIAG_REG,
        "metrics": _METRICS_REG,
        "hyperparams": {
            "schema": {
                "max_depth": _hp("integer", 2, 30, 1, 6, "Profondeur maximale",
                                 "Plus l'arbre est profond, plus il colle aux données (risque de surapprentissage)."),
                "min_samples_leaf": _hp("integer", 1, 50, 1, 5, "Observations minimales par feuille",
                                        "Une valeur plus grande lisse les prédictions et limite le surapprentissage."),
            },
            "presets": {
                "rapide": {"max_depth": 4, "min_samples_leaf": 10},
                "equilibre": {"max_depth": 6, "min_samples_leaf": 5},
                "precis": {"max_depth": 10, "min_samples_leaf": 3},
            },
        },
        "baseline_id": "reg_linear",
        "notes": "Excellent outil pédagogique et exploratoire, mais rarement le plus précis seul : préférez la forêt aléatoire ou le boosting pour la performance.",
    },

    "reg_random_forest": {
        "id": "reg_random_forest",
        "label": "Forêt aléatoire (Random Forest)",
        "description": "Moyenne de nombreux arbres construits sur des échantillons différents : robuste et performante sans réglage fin.",
        "module": "regression",
        "submodule": "continuous",
        "task": "regression",
        "engine": "sklearn",
        "available": True,
        "hypotheses": [
            "Aucune hypothèse de distribution : capte non-linéarités et interactions.",
            "Robuste aux valeurs aberrantes et au bruit, peu sensible aux hyperparamètres.",
            "N'extrapole pas au-delà des valeurs observées à l'entraînement.",
            "Moins interprétable qu'un modèle linéaire (utiliser les importances de variables, phase M6).",
            "Coûteuse en calcul et en mémoire quand le nombre d'arbres est élevé.",
        ],
        "prechecks": _PRECHECKS_TREE,
        "diagnostics": _DIAG_REG,
        "metrics": _METRICS_REG,
        "hyperparams": {
            "schema": {
                "n_estimators": _hp("integer", 50, 1000, 50, 300, "Nombre d'arbres",
                                    "Plus d'arbres = plus stable mais plus lent. Au-delà de ~500, le gain devient faible."),
                "max_depth": _hp("integer", 2, 40, 1, 12, "Profondeur maximale des arbres",
                                 "Limiter la profondeur régularise la forêt."),
                "min_samples_leaf": _hp("integer", 1, 50, 1, 2, "Observations minimales par feuille",
                                        "Une valeur plus grande lisse les prédictions."),
            },
            "presets": {
                "rapide": {"n_estimators": 100, "max_depth": 10, "min_samples_leaf": 3},
                "equilibre": {"n_estimators": 300, "max_depth": 12, "min_samples_leaf": 2},
                "precis": {"n_estimators": 600, "max_depth": 20, "min_samples_leaf": 1},
            },
        },
        "baseline_id": "reg_linear",
        "notes": "Souvent le meilleur rapport performance / effort sur données tabulaires. Bon deuxième modèle à essayer après la régression linéaire.",
    },

    "reg_gradient_boosting": {
        "id": "reg_gradient_boosting",
        "label": "Gradient Boosting",
        "description": "Construit les arbres en séquence, chacun corrigeant les erreurs du précédent. Très performant, à régler avec soin.",
        "module": "regression",
        "submodule": "continuous",
        "task": "regression",
        "engine": "sklearn",
        "available": True,
        "hypotheses": [
            "Aucune hypothèse de distribution : capte non-linéarités et interactions.",
            "Sensible aux hyperparamètres : le taux d'apprentissage et le nombre d'arbres se règlent ensemble.",
            "Peut surapprendre si l'on ajoute trop d'arbres avec un taux d'apprentissage élevé.",
            "N'extrapole pas au-delà des valeurs observées à l'entraînement.",
            "Entraînement séquentiel : plus lent qu'une forêt aléatoire à taille égale.",
        ],
        "prechecks": _PRECHECKS_TREE,
        "diagnostics": _DIAG_REG,
        "metrics": _METRICS_REG,
        "hyperparams": {
            "schema": {
                "n_estimators": _hp("integer", 50, 1000, 50, 300, "Nombre d'arbres",
                                    "À augmenter quand le taux d'apprentissage diminue."),
                "learning_rate": _hp("number", 0.01, 0.5, 0.01, 0.05, "Taux d'apprentissage",
                                     "Petit = apprentissage prudent (mieux, mais demande plus d'arbres)."),
                "max_depth": _hp("integer", 1, 10, 1, 3, "Profondeur des arbres",
                                 "Des arbres peu profonds (2-4) suffisent presque toujours en boosting."),
            },
            "presets": {
                "rapide": {"n_estimators": 100, "learning_rate": 0.1, "max_depth": 3},
                "equilibre": {"n_estimators": 300, "learning_rate": 0.05, "max_depth": 3},
                "precis": {"n_estimators": 600, "learning_rate": 0.03, "max_depth": 3},
            },
        },
        "baseline_id": "reg_linear",
        "notes": "Référence de performance sur données tabulaires quand il est bien réglé. Comparez toujours à la baseline linéaire.",
    },

    "reg_xgboost": {
        "id": "reg_xgboost",
        "label": "XGBoost",
        "description": "Implémentation optimisée et régularisée du gradient boosting, très utilisée en compétition et en production.",
        "module": "regression",
        "submodule": "continuous",
        "task": "regression",
        "engine": "sklearn",
        "available": True,
        "hypotheses": [
            "Aucune hypothèse de distribution : capte non-linéarités et interactions.",
            "Gère nativement les valeurs manquantes des explicatives.",
            "Sensible au surapprentissage si trop d'arbres avec un taux d'apprentissage élevé.",
            "N'extrapole pas au-delà des valeurs observées à l'entraînement.",
            "Boîte plutôt noire : interprétation via importances / SHAP (phase M6).",
        ],
        "prechecks": _PRECHECKS_TREE,
        "diagnostics": _DIAG_REG,
        "metrics": _METRICS_REG,
        "hyperparams": {
            "schema": {
                "n_estimators": _hp("integer", 50, 1000, 50, 300, "Nombre d'arbres",
                                    "À augmenter quand le taux d'apprentissage diminue."),
                "learning_rate": _hp("number", 0.01, 0.5, 0.01, 0.05, "Taux d'apprentissage",
                                     "Petit = apprentissage prudent (mieux, mais demande plus d'arbres)."),
                "max_depth": _hp("integer", 1, 12, 1, 4, "Profondeur des arbres",
                                 "4 à 6 convient à la plupart des jeux de données."),
                "subsample": _hp("number", 0.5, 1.0, 0.05, 0.9, "Part d'observations par arbre",
                                 "En dessous de 1, chaque arbre voit un sous-échantillon : régularise le modèle."),
            },
            "presets": {
                "rapide": {"n_estimators": 100, "learning_rate": 0.1, "max_depth": 4, "subsample": 0.9},
                "equilibre": {"n_estimators": 300, "learning_rate": 0.05, "max_depth": 4, "subsample": 0.9},
                "precis": {"n_estimators": 700, "learning_rate": 0.03, "max_depth": 5, "subsample": 0.8},
            },
        },
        "baseline_id": "reg_linear",
        "notes": "Nécessite le paquet xgboost. Si le paquet est absent, l'application l'indique clairement au moment de l'entraînement.",
    },

    "reg_svr": {
        "id": "reg_svr",
        "label": "SVR (machine à vecteurs de support)",
        "description": "Cherche une fonction qui tolère une marge d'erreur epsilon autour des observations. Efficace sur petits jeux non linéaires.",
        "module": "regression",
        "submodule": "continuous",
        "task": "regression",
        "engine": "sklearn",
        "available": True,
        "hypotheses": [
            "Nécessite impérativement des variables standardisées (fait automatiquement ici).",
            "Le choix du noyau (linéaire, RBF) conditionne fortement le résultat.",
            "Peu adapté aux grands jeux de données (temps de calcul en n²) : au-delà de ~10 000 lignes, préférez un autre modèle.",
            "Peu interprétable : pas de coefficients directement lisibles avec un noyau non linéaire.",
            "Sensible aux hyperparamètres C et epsilon.",
        ],
        "prechecks": _PRECHECKS_TREE,
        "diagnostics": _DIAG_REG,
        "metrics": _METRICS_REG,
        "hyperparams": {
            "schema": {
                "C": _hp("number", 0.1, 100.0, 0.1, 1.0, "Régularisation (C)",
                         "Grand C = le modèle colle aux données ; petit C = modèle plus lisse."),
                "epsilon": _hp("number", 0.01, 1.0, 0.01, 0.1, "Marge de tolérance (epsilon)",
                               "Erreurs plus petites qu'epsilon sont ignorées pendant l'apprentissage."),
                "kernel": {
                    "type": "choice",
                    "choices": ["rbf", "linear"],
                    "default": "rbf",
                    "label_fr": "Noyau",
                    "help_fr": "RBF capte les non-linéarités ; linéaire est plus rapide et lisible.",
                },
            },
            "presets": {
                "rapide": {"C": 1.0, "epsilon": 0.1, "kernel": "linear"},
                "equilibre": {"C": 1.0, "epsilon": 0.1, "kernel": "rbf"},
                "precis": {"C": 10.0, "epsilon": 0.05, "kernel": "rbf"},
            },
        },
        "baseline_id": "reg_linear",
        "notes": "Intéressant sur des jeux de données petits à moyens avec une relation non linéaire régulière.",
    },

    "reg_mlp": {
        "id": "reg_mlp",
        "label": "Réseau de neurones (MLP)",
        "description": "Perceptron multicouche : couches de neurones capables d'approcher des relations très complexes.",
        "module": "regression",
        "submodule": "continuous",
        "task": "regression",
        "engine": "sklearn",
        "available": True,
        "hypotheses": [
            "Nécessite impérativement des variables standardisées (fait automatiquement ici).",
            "Demande beaucoup d'observations pour bien généraliser : évitez sur de petits échantillons.",
            "Résultat sensible à l'initialisation aléatoire et aux hyperparamètres.",
            "Boîte noire : très difficile à interpréter directement.",
            "Sur données tabulaires, dépasse rarement les méthodes d'arbres (forêt, boosting).",
        ],
        "prechecks": _PRECHECKS_TREE,
        "diagnostics": _DIAG_REG,
        "metrics": _METRICS_REG,
        "hyperparams": {
            "schema": {
                "hidden_layer_size": _hp("integer", 8, 256, 8, 64, "Neurones par couche cachée",
                                         "Plus de neurones = plus de capacité, plus de risque de surapprentissage."),
                "n_hidden_layers": _hp("integer", 1, 3, 1, 1, "Nombre de couches cachées",
                                       "1 ou 2 couches suffisent presque toujours sur données tabulaires."),
                "alpha": _hp("number", 0.0001, 1.0, 0.0001, 0.001, "Régularisation (alpha)",
                             "Pénalité L2 sur les poids : augmente pour limiter le surapprentissage."),
                "max_iter": _hp("integer", 200, 3000, 100, 500, "Itérations maximales",
                                "Augmentez si un avertissement de non-convergence apparaît."),
            },
            "presets": {
                "rapide": {"hidden_layer_size": 32, "n_hidden_layers": 1, "alpha": 0.001, "max_iter": 300},
                "equilibre": {"hidden_layer_size": 64, "n_hidden_layers": 1, "alpha": 0.001, "max_iter": 500},
                "precis": {"hidden_layer_size": 128, "n_hidden_layers": 2, "alpha": 0.0005, "max_iter": 1000},
            },
        },
        "baseline_id": "reg_linear",
        "notes": "À réserver aux jeux de données assez grands. Comparez systématiquement à la baseline et aux méthodes d'arbres.",
    },

    # ------------------------------------------------------------------
    #  Sous-module « censored » — affichés mais désactivés (à venir)
    # ------------------------------------------------------------------

    "reg_tobit": {
        "id": "reg_tobit",
        "label": "Modèle Tobit",
        "description": "Régression pour cible censurée (valeurs bloquées à un seuil, ex. dépenses nulles).",
        "module": "regression",
        "submodule": "censored",
        "task": "regression",
        "engine": "statsmodels",
        "available": False,
        "hypotheses": [
            "La cible est censurée à un seuil connu (ex. beaucoup de zéros exacts).",
            "Le processus latent sous-jacent est linéaire avec erreurs normales homoscédastiques.",
        ],
        "prechecks": _PRECHECKS_LINEAR,
        "diagnostics": _DIAG_REG,
        "metrics": _METRICS_REG,
        "hyperparams": {"schema": {}, "presets": {"rapide": {}, "equilibre": {}, "precis": {}}},
        "baseline_id": "reg_linear",
        "notes": "Bientôt disponible.",
    },

    "reg_heckman": {
        "id": "reg_heckman",
        "label": "Modèle de Heckman",
        "description": "Correction du biais de sélection d'échantillon (deux équations : sélection puis résultat).",
        "module": "regression",
        "submodule": "censored",
        "task": "regression",
        "engine": "statsmodels",
        "available": False,
        "hypotheses": [
            "L'échantillon observé résulte d'un mécanisme de sélection non aléatoire.",
            "Nécessite au moins une variable d'exclusion (présente dans la sélection, absente du résultat).",
        ],
        "prechecks": _PRECHECKS_LINEAR,
        "diagnostics": _DIAG_REG,
        "metrics": _METRICS_REG,
        "hyperparams": {"schema": {}, "presets": {"rapide": {}, "equilibre": {}, "precis": {}}},
        "baseline_id": "reg_linear",
        "notes": "Bientôt disponible.",
    },

    # ======================================================================
    #  MODULE RÉGRESSION — sous-module « count » (comptage) — phase M4 (024)
    # ======================================================================
    # (Poisson, binomiale négative, zero-inflated — ajoutés par le prompt 024)

    # Contrôles, diagnostics et métriques communs au comptage.
    # (définis en variables locales pour éviter de répéter les listes)
    #   prechecks : sample_size, missing_values, count_target, overdispersion,
    #               zero_share, vif, near_zero_variance
    #   diagnostics : deviance_residuals_vs_fitted, observed_vs_predicted, rootogram
    #   metrics : deviance, mae, rmse

    "reg_poisson": {
        "id": "reg_poisson",
        "label": "Régression de Poisson",
        "description": "Le modèle de référence pour un comptage (nombre d'événements) : suppose que la variance égale la moyenne (équidispersion).",
        "module": "regression",
        "submodule": "count",
        "task": "regression",
        "engine": "statsmodels",
        "available": True,
        "priority": 0,
        "hypotheses": [
            "La cible est un comptage : des entiers non négatifs (0, 1, 2, …).",
            "Équidispersion : la variance est approximativement égale à la moyenne (à vérifier dans les contrôles préalables).",
            "Observations indépendantes les unes des autres.",
            "Le logarithme du nombre attendu d'événements est une fonction linéaire des explicatives.",
            "Pas de multicolinéarité forte entre explicatives.",
        ],
        "conditions": "Le point de départ pour toute cible de comptage, et la référence à laquelle comparer les autres modèles.",
        "limits": "Si la variance dépasse nettement la moyenne (surdispersion), le Poisson sous-estime l'incertitude : préférez la binomiale négative.",
        "prechecks": ["sample_size", "missing_values", "count_target", "overdispersion", "zero_share", "vif", "near_zero_variance"],
        "diagnostics": ["deviance_residuals_vs_fitted", "observed_vs_predicted", "rootogram"],
        "metrics": ["deviance", "mae", "rmse"],
        "hyperparams": {"schema": {}, "presets": {"rapide": {}, "equilibre": {}, "precis": {}}},
        "baseline_id": "reg_poisson",
        "notes": "Les coefficients s'interprètent en ratio de taux (IRR = exp(coefficient)) : un IRR de 1,2 signifie +20 % d'événements attendus. La variable d'exposition (offset) n'est pas prise en charge pour l'instant.",
    },

    "reg_negbin": {
        "id": "reg_negbin",
        "label": "Binomiale négative",
        "description": "Comme le Poisson, mais tolère la surdispersion (variance supérieure à la moyenne) grâce à un paramètre de dispersion supplémentaire.",
        "module": "regression",
        "submodule": "count",
        "task": "regression",
        "engine": "statsmodels",
        "available": True,
        "priority": 10,
        "hypotheses": [
            "La cible est un comptage : des entiers non négatifs.",
            "Surdispersion admise : la variance peut dépasser la moyenne (cas le plus fréquent en pratique).",
            "Observations indépendantes les unes des autres.",
            "Le logarithme du nombre attendu d'événements est une fonction linéaire des explicatives.",
        ],
        "conditions": "Le bon choix quand les contrôles préalables signalent une surdispersion (ratio variance/moyenne nettement supérieur à 1).",
        "limits": "Ne traite pas un excès de zéros structurels : dans ce cas, voyez les modèles à inflation de zéros.",
        "prechecks": ["sample_size", "missing_values", "count_target", "overdispersion", "zero_share", "vif", "near_zero_variance"],
        "diagnostics": ["deviance_residuals_vs_fitted", "observed_vs_predicted", "rootogram"],
        "metrics": ["deviance", "mae", "rmse"],
        "hyperparams": {"schema": {}, "presets": {"rapide": {}, "equilibre": {}, "precis": {}}},
        "baseline_id": "reg_poisson",
        "notes": "Fournit un paramètre de dispersion (alpha) : plus il est grand, plus la surdispersion est marquée. Comparez l'AIC/BIC au Poisson pour confirmer le gain.",
    },

    "reg_zip": {
        "id": "reg_zip",
        "label": "Poisson à inflation de zéros (ZIP)",
        "description": "Un Poisson doublé d'un mécanisme qui explique un excès de zéros (individus qui ne génèrent jamais d'événement).",
        "module": "regression",
        "submodule": "count",
        "task": "regression",
        "engine": "statsmodels",
        "available": True,
        "priority": 20,
        "hypotheses": [
            "La cible est un comptage avec un EXCÈS de zéros par rapport à ce qu'un Poisson prédirait.",
            "Deux sous-populations : celle qui ne produit jamais d'événement (« zéros structurels »), et celle qui suit un Poisson.",
            "La partie comptage reste équidispersée (sinon, préférez la binomiale négative à inflation de zéros).",
        ],
        "conditions": "Utile quand la part de zéros observée dépasse nettement la part attendue sous Poisson (visible dans les contrôles préalables).",
        "limits": "La partie « inflation » est modélisée par une simple constante (pas de variable explicative de l'excès de zéros) : simplification assumée de cette version.",
        "prechecks": ["sample_size", "missing_values", "count_target", "overdispersion", "zero_share", "vif", "near_zero_variance"],
        "diagnostics": ["deviance_residuals_vs_fitted", "observed_vs_predicted", "rootogram"],
        "metrics": ["deviance", "mae", "rmse"],
        "hyperparams": {"schema": {}, "presets": {"rapide": {}, "equilibre": {}, "precis": {}}},
        "baseline_id": "reg_poisson",
        "notes": "Sépare la probabilité d'être un « zéro structurel » (partie inflation, lue en odds ratio) du nombre d'événements attendu chez les autres (partie comptage, lue en IRR).",
    },

    "reg_zinb": {
        "id": "reg_zinb",
        "label": "Binomiale négative à inflation de zéros (ZINB)",
        "description": "Combine surdispersion ET excès de zéros : le modèle le plus flexible du sous-module comptage.",
        "module": "regression",
        "submodule": "count",
        "task": "regression",
        "engine": "statsmodels",
        "available": True,
        "priority": 30,
        "hypotheses": [
            "La cible est un comptage avec à la fois un excès de zéros ET une surdispersion.",
            "Deux sous-populations : les « zéros structurels » et une partie comptage qui suit une binomiale négative.",
            "Observations indépendantes.",
        ],
        "conditions": "Le recours quand ZIP ne suffit pas parce que la partie comptage est elle-même surdispersée.",
        "limits": "Modèle réputé difficile à estimer : il peut ne pas converger sur de petits échantillons ou avec beaucoup de variables. La partie inflation est ici une simple constante.",
        "prechecks": ["sample_size", "missing_values", "count_target", "overdispersion", "zero_share", "vif", "near_zero_variance"],
        "diagnostics": ["deviance_residuals_vs_fitted", "observed_vs_predicted", "rootogram"],
        "metrics": ["deviance", "mae", "rmse"],
        "hyperparams": {"schema": {}, "presets": {"rapide": {}, "equilibre": {}, "precis": {}}},
        "baseline_id": "reg_poisson",
        "notes": "En cas de non-convergence, un message clair invite à revenir vers un modèle plus simple. Arbitrez toujours via l'AIC/BIC plutôt que via la seule déviance.",
    },

    # ======================================================================
    #  MODULE RÉGRESSION — sous-module « skewed_positive » — phase M4 (024)
    # ======================================================================
    # (Gamma, log-linéaire, Tweedie, régression quantile — prompt 024)

    "reg_gamma": {
        "id": "reg_gamma",
        "label": "Régression Gamma",
        "description": "Pour une cible strictement positive et asymétrique (revenus, dépenses, durées) dont la variance croît avec la moyenne.",
        "module": "regression",
        "submodule": "skewed_positive",
        "task": "regression",
        "engine": "statsmodels",
        "available": True,
        "priority": 10,
        "hypotheses": [
            "Cible strictement positive (aucun zéro ni valeur négative).",
            "Distribution asymétrique à droite (queue longue vers les grandes valeurs).",
            "La variance augmente avec la moyenne (hétéroscédasticité typique des données positives).",
            "Le logarithme de la valeur attendue est une fonction linéaire des explicatives (lien log).",
        ],
        "conditions": "Le choix classique en économétrie pour modéliser des montants positifs.",
        "limits": "Refuse les zéros (le lien log est indéfini en 0) : dans ce cas, voyez Tweedie ou la régression quantile.",
        "prechecks": ["sample_size", "missing_values", "positive_target", "target_shape", "vif", "near_zero_variance"],
        "diagnostics": ["residuals_vs_fitted", "observed_vs_predicted"],
        "metrics": ["mae", "rmse"],
        "hyperparams": {"schema": {}, "presets": {"rapide": {}, "equilibre": {}, "precis": {}}},
        "baseline_id": "reg_loglinear",
        "notes": "Les coefficients se lisent en effet multiplicatif : exp(coefficient) multiplie la valeur attendue de la cible.",
    },

    "reg_loglinear": {
        "id": "reg_loglinear",
        "label": "Régression log-linéaire",
        "description": "Une régression linéaire ordinaire appliquée au logarithme de la cible, avec retransformation corrigée des prédictions.",
        "module": "regression",
        "submodule": "skewed_positive",
        "task": "regression",
        "engine": "statsmodels",
        "available": True,
        "priority": 0,
        "hypotheses": [
            "Cible strictement positive (le logarithme de 0 est indéfini).",
            "Après passage au log, la relation est linéaire et les résidus sont à peu près normaux.",
            "Les prédictions sont retransformées en exp() puis corrigées par le facteur de lissage de Duan.",
        ],
        "conditions": "Simple et lisible : c'est la référence (baseline) du sous-module.",
        "limits": "Sans la correction de Duan, la moyenne prédite serait sous-estimée ; cette correction est appliquée automatiquement. Refuse les zéros.",
        "prechecks": ["sample_size", "missing_values", "positive_target", "target_shape", "vif", "near_zero_variance"],
        "diagnostics": ["residuals_vs_fitted", "observed_vs_predicted"],
        "metrics": ["mae", "rmse"],
        "hyperparams": {"schema": {}, "presets": {"rapide": {}, "equilibre": {}, "precis": {}}},
        "baseline_id": "reg_loglinear",
        "notes": "exp(coefficient) donne l'effet multiplicatif approximatif sur la cible. C'est le modèle de référence affiché à côté des autres.",
    },

    "reg_tweedie": {
        "id": "reg_tweedie",
        "label": "Régression Tweedie",
        "description": "Modèle flexible pour une cible positive pouvant contenir des zéros (loi Poisson-Gamma composée).",
        "module": "regression",
        "submodule": "skewed_positive",
        "task": "regression",
        "engine": "sklearn",
        "available": True,
        "priority": 20,
        "hypotheses": [
            "Cible positive ou nulle (les zéros sont admis, contrairement à Gamma).",
            "Le paramètre « power » règle le compromis entre comptage (proche de 1) et Gamma (proche de 2).",
            "Se lit sur ses prédictions plutôt que sur des coefficients directement interprétables.",
        ],
        "conditions": "Utile pour des montants positifs avec beaucoup de zéros (sinistres d'assurance, dépenses nulles fréquentes).",
        "limits": "Le choix de « power » influence fortement le résultat ; peu interprétable en coefficients.",
        "prechecks": ["sample_size", "missing_values", "positive_target", "target_shape", "near_zero_variance"],
        "diagnostics": ["residuals_vs_fitted", "observed_vs_predicted"],
        "metrics": ["mae", "rmse"],
        "hyperparams": {
            "schema": {
                "power": {"type": "number", "min": 1.0, "max": 1.99, "step": 0.05, "default": 1.5,
                          "label_fr": "Paramètre de forme (power)",
                          "help_fr": "1 = comptage (Poisson), 2 = Gamma. Entre les deux : mélange avec des zéros possibles."},
                "alpha": {"type": "number", "min": 0.0, "max": 5.0, "step": 0.1, "default": 0.0,
                          "label_fr": "Régularisation (alpha)",
                          "help_fr": "Pénalise les grands coefficients pour limiter le surapprentissage (0 = aucune)."},
            },
            "presets": {
                "rapide": {"power": 1.5, "alpha": 0.0},
                "equilibre": {"power": 1.5, "alpha": 0.0},
                "precis": {"power": 1.5, "alpha": 0.1},
            },
        },
        "baseline_id": "reg_loglinear",
        "notes": "Le paramètre « power » est exposé dans les réglages avancés. La variable d'exposition (offset) n'est pas prise en charge.",
    },

    "reg_quantile": {
        "id": "reg_quantile",
        "label": "Régression quantile",
        "description": "Modélise un ou plusieurs quantiles de la cible (par défaut la médiane), plutôt que sa moyenne : robuste aux valeurs extrêmes.",
        "module": "regression",
        "submodule": "skewed_positive",
        "task": "regression",
        "engine": "statsmodels",
        "available": True,
        "priority": 30,
        "hypotheses": [
            "Aucune hypothèse de distribution : convient aux cibles très asymétriques ou à queues épaisses.",
            "Estime l'effet des variables sur un quantile donné (τ), pas sur la moyenne.",
            "Plusieurs quantiles peuvent être estimés en un seul entraînement.",
            "Robuste aux valeurs aberrantes (surtout au quantile médian).",
        ],
        "conditions": "Idéale quand on s'intéresse aux extrêmes (hauts revenus, temps d'attente longs) ou en présence de valeurs aberrantes.",
        "limits": "Chaque quantile est un modèle séparé ; les courbes de quantiles peuvent se croiser sur de petits échantillons.",
        "prechecks": ["sample_size", "missing_values", "positive_target", "target_shape", "vif", "near_zero_variance"],
        "diagnostics": ["residuals_vs_fitted", "observed_vs_predicted", "quantile_coefficients"],
        "metrics": ["pinball", "mae", "rmse"],
        "hyperparams": {
            "schema": {
                "quantiles": {"type": "text", "default": "0.1,0.5,0.9",
                              "label_fr": "Quantiles (τ) à estimer",
                              "help_fr": "Liste séparée par des virgules, entre 0 et 1. Exemple : 0.1,0.5,0.9 (déciles extrêmes + médiane)."},
            },
            "presets": {
                "rapide": {"quantiles": "0.5"},
                "equilibre": {"quantiles": "0.1,0.5,0.9"},
                "precis": {"quantiles": "0.1,0.25,0.5,0.75,0.9"},
            },
        },
        "baseline_id": "reg_loglinear",
        "notes": "La « perte pinball » au quantile médian sert de repère de qualité. Le graphique des coefficients par quantile montre comment chaque effet évolue le long de la distribution.",
    },

    # ======================================================================
    #  MODULE CLASSIFICATION — sous-module « binary » — phase M2 (022)
    # ======================================================================
    # Modèle de référence (baseline) du module : la régression logistique.
    # Les modèles « ML » sont partagés avec les sous-modules multinomial / ordinal
    # (submodule = liste) : en multiclasse, ils s'entraînent nativement.

    "clf_logistic": {
        "id": "clf_logistic",
        "label": "Régression logistique",
        "description": "Le modèle de référence en classification : interprétable via les odds ratios (rapports de cotes).",
        "module": "classification",
        "submodule": "binary",
        "task": "classification",
        "engine": "statsmodels",
        "available": True,
        "priority": 0,
        "hypotheses": [
            "Cible binaire (exactement 2 modalités).",
            "Relation linéaire entre les explicatives et le log-odds (logit) de la classe positive.",
            "Observations indépendantes les unes des autres.",
            "Pas de multicolinéarité forte entre explicatives (sinon coefficients instables).",
            "Sensible à la séparation parfaite : si une variable sépare parfaitement les classes, les coefficients divergent (souvent signe d'une fuite de données).",
        ],
        "conditions": "Idéale quand on veut un modèle simple, rapide et interprétable, avec des effets exprimés en rapports de cotes.",
        "limits": "Ne capte ni les non-linéarités ni les interactions sans les ajouter manuellement.",
        "prechecks": _PRECHECKS_CLF_ECON,
        "diagnostics": _DIAG_CLF_BINARY,
        "metrics": _METRICS_CLF_BINARY,
        "hyperparams": {
            "schema": {
                "C": _hp("number", 0.01, 100.0, 0.01, 1.0, "Inverse de la régularisation (C)",
                         "Grand C = peu de régularisation (colle aux données) ; petit C = coefficients plus lisses."),
                "class_weight": _CW,
                "max_iter": _hp("integer", 200, 5000, 100, 2000, "Itérations maximales",
                                "Augmentez en cas d'avertissement de non-convergence."),
            },
            "presets": {
                "rapide": {"C": 1.0, "class_weight": "aucun", "max_iter": 1000},
                "equilibre": {"C": 1.0, "class_weight": "aucun", "max_iter": 2000},
                "precis": {"C": 0.5, "class_weight": "aucun", "max_iter": 4000},
            },
        },
        "baseline_id": "clf_logistic",
        "notes": "Fournit un résumé économétrique complet : odds ratios, intervalles de confiance à 95 % et pseudo-R² de McFadden.",
    },

    "clf_lda": {
        "id": "clf_lda",
        "label": "Analyse discriminante linéaire (LDA)",
        "description": "Cherche les combinaisons de variables qui séparent le mieux les classes, en supposant des distributions gaussiennes.",
        "module": "classification",
        "submodule": ["binary", "multinomial"],
        "task": "classification",
        "engine": "sklearn",
        "available": True,
        "priority": 20,
        "hypotheses": [
            "Variables explicatives numériques à peu près normales dans chaque classe.",
            "Matrices de covariance égales d'une classe à l'autre (homoscédasticité).",
            "Frontières de décision linéaires entre classes.",
            "Sensible aux valeurs aberrantes.",
        ],
        "conditions": "Efficace et stable quand les hypothèses gaussiennes sont raisonnables et l'échantillon modeste.",
        "limits": "Peu adaptée aux variables catégorielles nombreuses ou aux frontières non linéaires.",
        "prechecks": _PRECHECKS_CLF_ML,
        "diagnostics": _DIAG_CLF_BINARY,
        "metrics": _METRICS_CLF_BINARY,
        "hyperparams": {
            "schema": {"class_weight": _CW},
            "presets": {
                "rapide": {"class_weight": "aucun"},
                "equilibre": {"class_weight": "aucun"},
                "precis": {"class_weight": "aucun"},
            },
        },
        "baseline_id": "clf_logistic",
        "notes": "« Équilibré » impose des a priori uniformes sur les classes.",
    },

    "clf_naive_bayes": {
        "id": "clf_naive_bayes",
        "label": "Naïve Bayes gaussien",
        "description": "Classifieur probabiliste très rapide, fondé sur l'indépendance supposée des variables.",
        "module": "classification",
        "submodule": ["binary", "multinomial"],
        "task": "classification",
        "engine": "sklearn",
        "available": True,
        "priority": 30,
        "hypotheses": [
            "Indépendance des variables conditionnellement à la classe (hypothèse « naïve »).",
            "Variables numériques supposées gaussiennes dans chaque classe.",
            "L'hypothèse d'indépendance est presque toujours fausse, mais le classement reste souvent correct.",
        ],
        "conditions": "Excellent choix par défaut, très rapide, robuste en grande dimension.",
        "limits": "Probabilités souvent mal calibrées : vérifiez la courbe de calibration avant de les utiliser telles quelles.",
        "prechecks": _PRECHECKS_CLF_ML,
        "diagnostics": _DIAG_CLF_BINARY,
        "metrics": _METRICS_CLF_BINARY,
        "hyperparams": {
            "schema": {"class_weight": _CW},
            "presets": {
                "rapide": {"class_weight": "aucun"},
                "equilibre": {"class_weight": "aucun"},
                "precis": {"class_weight": "aucun"},
            },
        },
        "baseline_id": "clf_logistic",
        "notes": "Sert souvent de deuxième point de comparaison, très bon marché à entraîner.",
    },

    "clf_knn": {
        "id": "clf_knn",
        "label": "k plus proches voisins (KNN)",
        "description": "Classe chaque observation selon la majorité de ses voisins les plus proches.",
        "module": "classification",
        "submodule": ["binary", "multinomial"],
        "task": "classification",
        "engine": "sklearn",
        "available": True,
        "priority": 40,
        "hypotheses": [
            "Aucune hypothèse de distribution.",
            "Nécessite des variables standardisées (fait automatiquement ici).",
            "Repose sur une notion de distance : sensible au fléau de la dimension.",
        ],
        "conditions": "Utile quand la frontière est irrégulière et les variables peu nombreuses.",
        "limits": "Se dégrade avec beaucoup de variables et devient coûteux en prédiction sur de gros volumes. Ne fournit pas de pondération des classes (jouez plutôt sur la pondération des voisins et le seuil).",
        "prechecks": _PRECHECKS_CLF_ML,
        "diagnostics": _DIAG_CLF_BINARY,
        "metrics": _METRICS_CLF_BINARY,
        "hyperparams": {
            "schema": {
                "n_neighbors": _hp("integer", 1, 100, 1, 15, "Nombre de voisins (k)",
                                   "Petit k = frontière découpée (variance) ; grand k = frontière lisse (biais)."),
                "weights": {
                    "type": "choice",
                    "choices": ["uniform", "distance"],
                    "default": "uniform",
                    "label_fr": "Pondération des voisins",
                    "help_fr": "« distance » donne plus de poids aux voisins proches, utile aussi contre le déséquilibre.",
                },
            },
            "presets": {
                "rapide": {"n_neighbors": 25, "weights": "uniform"},
                "equilibre": {"n_neighbors": 15, "weights": "uniform"},
                "precis": {"n_neighbors": 7, "weights": "distance"},
            },
        },
        "baseline_id": "clf_logistic",
        "notes": "Le paramètre de pondération remplace ici la pondération des classes.",
    },

    "clf_tree": {
        "id": "clf_tree",
        "label": "Arbre de décision",
        "description": "Série de règles « si… alors… » : très lisible, mais instable pris isolément.",
        "module": "classification",
        "submodule": ["binary", "multinomial"],
        "task": "classification",
        "engine": "sklearn",
        "available": True,
        "priority": 50,
        "hypotheses": [
            "Aucune hypothèse de distribution : capte non-linéarités et interactions.",
            "N'extrapole pas au-delà des valeurs observées à l'entraînement.",
        ],
        "conditions": "Idéal pour expliquer une décision par des règles simples.",
        "limits": "Instable (un petit changement de données change l'arbre) et surapprend vite sans limitation de profondeur. Une forêt aléatoire est presque toujours préférable en performance.",
        "prechecks": _PRECHECKS_CLF_ML,
        "diagnostics": _DIAG_CLF_BINARY,
        "metrics": _METRICS_CLF_BINARY,
        "hyperparams": {
            "schema": {
                "max_depth": _hp("integer", 1, 30, 1, 6, "Profondeur maximale",
                                 "Limiter la profondeur évite le surapprentissage."),
                "min_samples_leaf": _hp("integer", 1, 100, 1, 5, "Observations minimales par feuille",
                                        "Une valeur plus grande lisse les décisions."),
                "class_weight": _CW,
            },
            "presets": {
                "rapide": {"max_depth": 4, "min_samples_leaf": 10, "class_weight": "aucun"},
                "equilibre": {"max_depth": 6, "min_samples_leaf": 5, "class_weight": "aucun"},
                "precis": {"max_depth": 12, "min_samples_leaf": 2, "class_weight": "aucun"},
            },
        },
        "baseline_id": "clf_logistic",
        "notes": "À utiliser surtout pour la pédagogie ; préférez la forêt pour la performance.",
    },

    "clf_random_forest": {
        "id": "clf_random_forest",
        "label": "Forêt aléatoire (Random Forest)",
        "description": "Moyenne de nombreux arbres : robuste et performante sans réglage fin.",
        "module": "classification",
        "submodule": ["binary", "multinomial"],
        "task": "classification",
        "engine": "sklearn",
        "available": True,
        "priority": 10,
        "hypotheses": [
            "Aucune hypothèse de distribution : capte non-linéarités et interactions.",
            "Robuste aux valeurs aberrantes et peu sensible aux hyperparamètres.",
            "N'extrapole pas au-delà des valeurs observées.",
        ],
        "conditions": "Souvent le meilleur rapport performance / effort sur données tabulaires : bon deuxième modèle après la logistique.",
        "limits": "Moins interprétable (utilisez les importances de variables, phase M6) ; probabilités parfois à recalibrer.",
        "prechecks": _PRECHECKS_CLF_ML,
        "diagnostics": _DIAG_CLF_BINARY,
        "metrics": _METRICS_CLF_BINARY,
        "hyperparams": {
            "schema": {
                "n_estimators": _hp("integer", 50, 1000, 50, 300, "Nombre d'arbres",
                                    "Plus d'arbres = plus stable mais plus lent."),
                "max_depth": _hp("integer", 2, 40, 1, 12, "Profondeur maximale",
                                 "Limiter la profondeur régularise la forêt."),
                "min_samples_leaf": _hp("integer", 1, 50, 1, 2, "Observations minimales par feuille",
                                        "Une valeur plus grande lisse les prédictions."),
                "class_weight": _CW,
            },
            "presets": {
                "rapide": {"n_estimators": 100, "max_depth": 10, "min_samples_leaf": 3, "class_weight": "aucun"},
                "equilibre": {"n_estimators": 300, "max_depth": 12, "min_samples_leaf": 2, "class_weight": "aucun"},
                "precis": {"n_estimators": 600, "max_depth": 20, "min_samples_leaf": 1, "class_weight": "aucun"},
            },
        },
        "baseline_id": "clf_logistic",
        "notes": "Excellent choix par défaut pour la performance.",
    },

    "clf_gradient_boosting": {
        "id": "clf_gradient_boosting",
        "label": "Gradient Boosting",
        "description": "Arbres construits en séquence, chacun corrigeant les erreurs du précédent. Très performant, à régler avec soin.",
        "module": "classification",
        "submodule": ["binary", "multinomial"],
        "task": "classification",
        "engine": "sklearn",
        "available": True,
        "priority": 60,
        "hypotheses": [
            "Aucune hypothèse de distribution ; capte relations complexes et interactions.",
            "Sensible au taux d'apprentissage et à la profondeur.",
        ],
        "conditions": "Souvent au meilleur niveau de performance quand on prend le temps de le régler.",
        "limits": "Risque de surapprentissage si trop d'arbres ; plus lent à entraîner et moins interprétable.",
        "prechecks": _PRECHECKS_CLF_ML,
        "diagnostics": _DIAG_CLF_BINARY,
        "metrics": _METRICS_CLF_BINARY,
        "hyperparams": {
            "schema": {
                "n_estimators": _hp("integer", 50, 1000, 50, 300, "Nombre d'arbres", "Séquence d'arbres correcteurs."),
                "learning_rate": _hp("number", 0.01, 0.5, 0.01, 0.05, "Taux d'apprentissage",
                                     "Petit = apprentissage lent mais plus robuste (compensez avec plus d'arbres)."),
                "max_depth": _hp("integer", 1, 10, 1, 3, "Profondeur des arbres", "Des arbres peu profonds suffisent en boosting."),
                "class_weight": _CW,
            },
            "presets": {
                "rapide": {"n_estimators": 150, "learning_rate": 0.1, "max_depth": 3, "class_weight": "aucun"},
                "equilibre": {"n_estimators": 300, "learning_rate": 0.05, "max_depth": 3, "class_weight": "aucun"},
                "precis": {"n_estimators": 600, "learning_rate": 0.03, "max_depth": 4, "class_weight": "aucun"},
            },
        },
        "baseline_id": "clf_logistic",
        "notes": "La pondération « équilibré » est appliquée via des poids d'observations.",
    },

    "clf_xgboost": {
        "id": "clf_xgboost",
        "label": "XGBoost",
        "description": "Variante optimisée du gradient boosting, souvent au meilleur niveau sur données tabulaires.",
        "module": "classification",
        "submodule": ["binary", "multinomial"],
        "task": "classification",
        "engine": "sklearn",
        "available": True,
        "priority": 70,
        "hypotheses": [
            "Aucune hypothèse de distribution ; gère nativement des relations complexes.",
            "Nombreux hyperparamètres : le réglage compte.",
        ],
        "conditions": "À privilégier pour la performance brute sur des jeux de taille moyenne à grande.",
        "limits": "Risque de surapprentissage ; boîte noire (recourez à SHAP, phase M6) ; nécessite la bibliothèque « xgboost » côté serveur.",
        "prechecks": _PRECHECKS_CLF_ML,
        "diagnostics": _DIAG_CLF_BINARY,
        "metrics": _METRICS_CLF_BINARY,
        "hyperparams": {
            "schema": {
                "n_estimators": _hp("integer", 50, 1000, 50, 300, "Nombre d'arbres", "Séquence d'arbres correcteurs."),
                "learning_rate": _hp("number", 0.01, 0.5, 0.01, 0.05, "Taux d'apprentissage", "Petit = plus robuste, compensez par plus d'arbres."),
                "max_depth": _hp("integer", 1, 12, 1, 4, "Profondeur des arbres", "Contrôle la complexité de chaque arbre."),
                "subsample": _hp("number", 0.5, 1.0, 0.05, 0.9, "Sous-échantillonnage", "Fraction des lignes utilisée par arbre : < 1 régularise."),
                "class_weight": _CW,
            },
            "presets": {
                "rapide": {"n_estimators": 150, "learning_rate": 0.1, "max_depth": 4, "subsample": 0.9, "class_weight": "aucun"},
                "equilibre": {"n_estimators": 300, "learning_rate": 0.05, "max_depth": 4, "subsample": 0.9, "class_weight": "aucun"},
                "precis": {"n_estimators": 600, "learning_rate": 0.03, "max_depth": 6, "subsample": 0.8, "class_weight": "aucun"},
            },
        },
        "baseline_id": "clf_logistic",
        "notes": "La pondération « équilibré » est appliquée via des poids d'observations.",
    },

    "clf_catboost": {
        "id": "clf_catboost",
        "label": "CatBoost",
        "description": "Boosting de gradient développé par Yandex, réputé pour bien gérer les variables catégorielles et demander peu de réglage.",
        "module": "classification",
        "submodule": ["binary", "multinomial"],
        "task": "classification",
        "engine": "sklearn",
        "available": True,
        "priority": 75,
        "hypotheses": [
            "Aucune hypothèse de distribution ; capte non-linéarités et interactions.",
            "Robuste par défaut : demande généralement moins de réglage que XGBoost.",
            "Ici, les variables catégorielles passent par le même prétraitement (one-hot) que les autres "
            "modèles de l'application, pour rester cohérent avec le pipeline commun ; CatBoost sait "
            "normalement les gérer nativement, sans one-hot, mais cet avantage n'est pas exploité ici.",
        ],
        "conditions": "Un très bon choix par défaut, en particulier avec beaucoup de variables catégorielles ou peu de temps pour régler les hyperparamètres.",
        "limits": "Boîte noire (recourez à SHAP, phase M6) ; nécessite la bibliothèque « catboost » côté serveur.",
        "prechecks": _PRECHECKS_CLF_ML,
        "diagnostics": _DIAG_CLF_BINARY,
        "metrics": _METRICS_CLF_BINARY,
        "hyperparams": {
            "schema": {
                "iterations": _hp("integer", 50, 1500, 50, 300, "Nombre d'arbres (iterations)",
                                  "Équivalent du nombre d'arbres des autres modèles de boosting."),
                "learning_rate": _hp("number", 0.01, 0.5, 0.01, 0.05, "Taux d'apprentissage",
                                     "Petit = plus robuste, compensez par plus d'itérations."),
                "depth": _hp("integer", 2, 10, 1, 6, "Profondeur des arbres",
                             "CatBoost utilise des arbres symétriques ; une profondeur modérée suffit généralement."),
                "class_weight": _CW,
            },
            "presets": {
                "rapide": {"iterations": 150, "learning_rate": 0.1, "depth": 4, "class_weight": "aucun"},
                "equilibre": {"iterations": 300, "learning_rate": 0.05, "depth": 6, "class_weight": "aucun"},
                "precis": {"iterations": 600, "learning_rate": 0.03, "depth": 8, "class_weight": "aucun"},
            },
        },
        "baseline_id": "clf_logistic",
        "notes": "La pondération « équilibré » utilise le réglage natif de CatBoost (auto_class_weights).",
    },

    "clf_svm": {
        "id": "clf_svm",
        "label": "Machine à vecteurs de support (SVM)",
        "description": "Cherche la frontière qui sépare le mieux les classes, éventuellement dans un espace transformé (noyau).",
        "module": "classification",
        "submodule": ["binary", "multinomial"],
        "task": "classification",
        "engine": "sklearn",
        "available": True,
        "priority": 80,
        "hypotheses": [
            "Nécessite des variables standardisées (fait automatiquement ici).",
            "Le noyau (RBF ou linéaire) conditionne fortement le résultat.",
        ],
        "conditions": "Intéressant sur des jeux petits à moyens avec une frontière régulière.",
        "limits": "Peu adapté aux grands jeux (coût en n²) ; probabilités estimées par calibration interne (parfois instables) ; peu interprétable avec un noyau non linéaire. En multiclasse, il procède en un-contre-un.",
        "prechecks": _PRECHECKS_CLF_ML,
        "diagnostics": _DIAG_CLF_BINARY,
        "metrics": _METRICS_CLF_BINARY,
        "hyperparams": {
            "schema": {
                "C": _hp("number", 0.1, 100.0, 0.1, 1.0, "Régularisation (C)", "Grand C = colle aux données ; petit C = frontière plus lisse."),
                "kernel": {
                    "type": "choice",
                    "choices": ["rbf", "linear"],
                    "default": "rbf",
                    "label_fr": "Noyau",
                    "help_fr": "RBF capte les non-linéarités ; linéaire est plus rapide et lisible.",
                },
                "class_weight": _CW,
            },
            "presets": {
                "rapide": {"C": 1.0, "kernel": "linear", "class_weight": "aucun"},
                "equilibre": {"C": 1.0, "kernel": "rbf", "class_weight": "aucun"},
                "precis": {"C": 10.0, "kernel": "rbf", "class_weight": "aucun"},
            },
        },
        "baseline_id": "clf_logistic",
        "notes": "Les probabilités proviennent d'une calibration interne (méthode de Platt).",
    },

    # ======================================================================
    #  MODULE CLASSIFICATION — « multinomial » et « ordinal » — phase M3 (023)
    # ======================================================================

    "clf_mnlogit": {
        "id": "clf_mnlogit",
        "label": "Logit multinomial",
        "description": "Modèle économétrique de référence pour une cible nominale à 3 modalités ou plus, non ordonnée.",
        "module": "classification",
        "submodule": "multinomial",
        "task": "classification",
        "engine": "statsmodels",
        "available": True,
        "priority": 0,
        "hypotheses": [
            "Cible nominale à 3 modalités ou plus, NON ordonnée.",
            "Hypothèse IIA (indépendance vis-à-vis des alternatives non pertinentes), vérifiable par le test de Hausman.",
            "Environ 30 observations par modalité recommandées pour des estimations stables.",
            "Pas de multicolinéarité forte entre explicatives.",
            "Chaque coefficient s'interprète PAR RAPPORT à la modalité de référence (en RRR, rapport de risques relatifs).",
        ],
        "conditions": "Le bon choix quand les modalités n'ont pas d'ordre naturel (ex. moyen de transport, filière choisie).",
        "limits": "Si l'hypothèse IIA est rejetée, il faut un probit multinomial ou un logit emboîté (non fournis ici).",
        "prechecks": _PRECHECKS_CLF_ECON,
        "diagnostics": _DIAG_CLF_MULTI,
        "metrics": _METRICS_CLF_MULTI,
        "hyperparams": {
            "schema": {
                "reference_category": {
                    "type": "choice",
                    "choices": [],
                    "dynamic": "target_classes",
                    "default": None,
                    "label_fr": "Catégorie de référence",
                    "help_fr": "Modalité servant de base de comparaison. Par défaut : la plus fréquente. Tous les coefficients (RRR) s'interprètent par rapport à elle.",
                },
            },
            "presets": {"rapide": {}, "equilibre": {}, "precis": {}},
        },
        "baseline_id": "clf_logistic",
        "notes": "Fournit, par équation, les coefficients, RRR, intervalles de confiance à 95 %, test du rapport de vraisemblance, pseudo-R², AIC et BIC. Effets marginaux et test d'IIA disponibles dans les diagnostics.",
    },

    "clf_ologit": {
        "id": "clf_ologit",
        "label": "Logit ordonné (proportional odds)",
        "description": "Modèle économétrique pour une cible ORDINALE (modalités hiérarchisées).",
        "module": "classification",
        "submodule": "ordinal",
        "task": "classification",
        "engine": "statsmodels",
        "available": True,
        "priority": 0,
        "hypotheses": [
            "Cible ordinale : les modalités ont un ordre naturel (ex. faible < moyen < élevé).",
            "Hypothèse des cotes proportionnelles : l'effet de chaque variable est identique sur tous les seuils, vérifiable par le test de Brant.",
            "Effectifs suffisants dans chaque modalité.",
            "L'ordre des modalités doit être fourni à l'étape 1 (préparation des données).",
        ],
        "conditions": "Le bon choix quand la cible est une échelle ordonnée (satisfaction, niveau, note).",
        "limits": "Si l'hypothèse des cotes proportionnelles est rejetée (test de Brant), repliez-vous sur le logit multinomial.",
        "prechecks": _PRECHECKS_CLF_ECON,
        "diagnostics": _DIAG_CLF_MULTI,
        "metrics": _METRICS_CLF_MULTI,
        "hyperparams": {
            "schema": {},
            "presets": {"rapide": {}, "equilibre": {}, "precis": {}},
        },
        "baseline_id": "clf_logistic",
        "notes": "Fournit les odds ratios cumulés et les seuils (cutpoints) entre modalités. Le test de Brant est disponible dans les diagnostics.",
    },

    "clf_gologit": {
        "id": "clf_gologit",
        "label": "Logit ordinal généralisé",
        "description": "Variante du logit ordonné qui n'impose PAS les cotes proportionnelles : chaque variable peut avoir un effet différent selon le seuil entre modalités.",
        "module": "classification",
        "submodule": "ordinal",
        "task": "classification",
        "engine": "statsmodels",
        "available": True,
        "priority": 10,
        "hypotheses": [
            "Cible ordinale : les modalités ont un ordre naturel (comme pour le logit ordonné classique).",
            "AUCUNE hypothèse de cotes proportionnelles : un modèle logistique séparé est estimé à chaque seuil.",
            "Demande plus d'observations par modalité que le logit ordonné classique (plus de paramètres à estimer).",
            "L'ordre des modalités doit être fourni à l'étape 1 (préparation des données).",
        ],
        "conditions": "Le bon choix quand le test de Brant rejette les cotes proportionnelles du logit ordonné classique, ou pour vérifier visuellement si l'effet d'une variable diffère selon le seuil.",
        "limits": "Moins parcimonieux que le logit ordonné (plus de coefficients à estimer, donc moins stable avec peu d'observations) ; les probabilités cumulées ne sont pas garanties croissantes par construction ; l'application les corrige automatiquement si besoin.",
        "prechecks": _PRECHECKS_CLF_ECON,
        "diagnostics": _DIAG_CLF_MULTI,
        "metrics": _METRICS_CLF_MULTI,
        "hyperparams": {
            "schema": {},
            "presets": {"rapide": {}, "equilibre": {}, "precis": {}},
        },
        "baseline_id": "clf_logistic",
        "notes": "Affiche un tableau de coefficients par seuil : comparez les lignes d'une même variable entre seuils pour juger visuellement si les cotes proportionnelles tenaient à peu près. Les effets marginaux (AME/MEM) pour ce modèle arrivent dans une prochaine mise à jour.",
    },

    # ======================================================================
    #  MODULE NON SUPERVISÉ — sous-modules « clustering » et « anomaly »
    #  Écran dédié côté frontend (UnsupervisedWorkflow) : sans variable cible,
    #  il n'y a ni séparation train/test, ni métrique de généralisation, ni
    #  baseline. Le parcours en huit étapes du supervisé ne s'applique pas,
    #  d'où le marqueur "custom_ui": "unsupervised". Logique dans
    #  backend/ml_unsupervised.py, endpoints sous /api/modeling/unsupervised.
    # ======================================================================

    "uns_kmeans": {
        "id": "uns_kmeans",
        "label": "k-moyennes (k-means)",
        "description": "Partitionne les observations en k groupes autour de k centres, recalculés jusqu'à stabilisation.",
        "module": "unsupervised",
        "submodule": "clustering",
        "task": "unsupervised",
        "engine": "sklearn",
        "available": True,
        "custom_ui": "unsupervised",
        "priority": 0,
        "hypotheses": [
            "Le nombre de groupes k est choisi par vous : la méthode ne le découvre pas.",
            "Groupes supposés de forme sphérique et de taille comparable : k-moyennes découpe mal des groupes allongés ou imbriqués.",
            "Variables numériques standardisées (fait automatiquement ici) : sinon la variable la plus étendue décide seule.",
            "Sensible aux valeurs aberrantes : un point extrême déplace le centre de son groupe.",
            "Chaque observation est affectée à un groupe, même celles qui n'appartiennent nettement à aucun.",
        ],
        "prechecks": ["sample_size", "missing_values", "scaling", "near_zero_variance", "cardinality", "dimension"],
        "diagnostics": ["silhouette", "cluster_profiles", "pca_projection", "elbow_curve"],
        "metrics": ["silhouette", "davies_bouldin", "calinski_harabasz"],
        "hyperparams": {
            "schema": {
                "n_clusters": _hp("integer", 2, 15, 1, 3, "Nombre de groupes (k)",
                                  "À choisir avec la courbe du coude et la silhouette, puis à valider sur les profils."),
                "n_init": _hp("integer", 5, 50, 5, 10, "Nombre de départs aléatoires",
                              "L'algorithme repart plusieurs fois de centres différents et garde le meilleur résultat."),
            },
            "presets": {
                "rapide": {"n_clusters": 3, "n_init": 5},
                "equilibre": {"n_clusters": 3, "n_init": 10},
                "precis": {"n_clusters": 3, "n_init": 25},
            },
        },
        "notes": "Le point de départ classique : rapide, lisible, des centres directement interprétables. Si les groupes obtenus se recouvrent (silhouette faible), essayez la classification hiérarchique ou DBSCAN.",
    },

    "uns_hac": {
        "id": "uns_hac",
        "label": "Classification hiérarchique (CAH)",
        "description": "Regroupe les observations de proche en proche et construit un arbre que l'on coupe à la hauteur voulue.",
        "module": "unsupervised",
        "submodule": "clustering",
        "task": "unsupervised",
        "engine": "sklearn",
        "available": True,
        "custom_ui": "unsupervised",
        "priority": 1,
        "hypotheses": [
            "Le dendrogramme montre toute la hiérarchie : le nombre de groupes se décide après coup, en coupant l'arbre.",
            "Le critère de Ward suppose des groupes de variance comparable ; les autres liens ont d'autres biais.",
            "Variables standardisées (fait automatiquement ici).",
            "Une fusion est définitive : une observation mal regroupée au début le reste jusqu'au bout.",
            "Coûteux au-delà de quelques milliers d'observations : le calcul porte sur toutes les paires.",
        ],
        "prechecks": ["sample_size", "missing_values", "scaling", "near_zero_variance", "cardinality", "dimension"],
        "diagnostics": ["dendrogram", "silhouette", "cluster_profiles", "pca_projection"],
        "metrics": ["silhouette", "davies_bouldin", "calinski_harabasz"],
        "hyperparams": {
            "schema": {
                "n_clusters": _hp("integer", 2, 15, 1, 3, "Nombre de groupes",
                                  "Hauteur de coupe de l'arbre. Le dendrogramme montre où le couper."),
                "linkage": {
                    "type": "choice",
                    "choices": ["ward", "complete", "average", "single"],
                    "default": "ward",
                    "label_fr": "Critère de regroupement",
                    "help_fr": "« ward » minimise la variance interne (le plus courant). « complete » donne des groupes compacts, « average » un compromis, « single » des groupes en chaîne.",
                },
            },
            "presets": {
                "rapide": {"n_clusters": 3, "linkage": "ward"},
                "equilibre": {"n_clusters": 3, "linkage": "ward"},
                "precis": {"n_clusters": 4, "linkage": "ward"},
            },
        },
        "notes": "Le dendrogramme est son vrai apport : il montre la structure emboîtée des données et permet de justifier le nombre de groupes retenu, au lieu de le poser d'avance.",
    },

    "uns_dbscan": {
        "id": "uns_dbscan",
        "label": "DBSCAN (groupes de densité)",
        "description": "Forme des groupes là où les points sont denses et laisse les points isolés hors groupe.",
        "module": "unsupervised",
        "submodule": "clustering",
        "task": "unsupervised",
        "engine": "sklearn",
        "available": True,
        "custom_ui": "unsupervised",
        "priority": 2,
        "hypotheses": [
            "Le nombre de groupes n'est pas fixé d'avance : il découle du rayon de voisinage et du nombre minimum de voisins.",
            "Sait trouver des groupes de forme quelconque, là où k-moyennes n'en trouve que de sphériques.",
            "N'oblige aucune observation à rejoindre un groupe : les points isolés sont classés en bruit.",
            "Très sensible au rayon de voisinage : la courbe des k-distances sert à le choisir.",
            "Fonctionne mal quand les groupes ont des densités très différentes.",
        ],
        "prechecks": ["sample_size", "missing_values", "scaling", "near_zero_variance", "cardinality", "dimension"],
        "diagnostics": ["kdistance_curve", "silhouette", "cluster_profiles", "pca_projection"],
        "metrics": ["silhouette", "davies_bouldin", "calinski_harabasz"],
        "hyperparams": {
            "schema": {
                "eps": _hp("number", 0.1, 5.0, 0.05, 0.8, "Rayon de voisinage",
                           "Distance en dessous de laquelle deux observations sont voisines (sur données standardisées). La courbe des k-distances en donne l'ordre de grandeur."),
                "min_samples": _hp("integer", 3, 50, 1, 5, "Nombre minimum de voisins",
                                   "Nombre de voisins requis pour qu'une zone soit dite dense. Règle courante : deux fois le nombre de variables."),
            },
            "presets": {
                "rapide": {"eps": 1.0, "min_samples": 5},
                "equilibre": {"eps": 0.8, "min_samples": 5},
                "precis": {"eps": 0.6, "min_samples": 8},
            },
        },
        "notes": "Utile quand vous soupçonnez des groupes de forme irrégulière, ou quand une partie des observations ne devrait appartenir à aucun groupe. Commencez par la courbe des k-distances.",
    },

    "uns_gmm": {
        "id": "uns_gmm",
        "label": "Mélange gaussien (GMM)",
        "description": "Modélise les données comme un mélange de lois normales : chaque observation a une probabilité d'appartenir à chaque groupe.",
        "module": "unsupervised",
        "submodule": "clustering",
        "task": "unsupervised",
        "engine": "sklearn",
        "available": True,
        "custom_ui": "unsupervised",
        "priority": 3,
        "hypotheses": [
            "Chaque groupe est supposé suivre une loi normale multivariée.",
            "Le nombre de composantes est choisi par vous, comme le k de k-moyennes.",
            "Contrairement à k-moyennes, les groupes peuvent être allongés et de tailles différentes.",
            "L'affectation est probabiliste : une observation peut être à la frontière de deux groupes.",
            "Demande plus d'observations que k-moyennes, surtout avec une matrice de covariance libre.",
        ],
        "prechecks": ["sample_size", "missing_values", "scaling", "near_zero_variance", "cardinality", "dimension"],
        "diagnostics": ["silhouette", "cluster_profiles", "pca_projection"],
        "metrics": ["silhouette", "davies_bouldin", "calinski_harabasz"],
        "hyperparams": {
            "schema": {
                "n_clusters": _hp("integer", 2, 15, 1, 3, "Nombre de composantes",
                                  "Nombre de lois normales du mélange, c'est-à-dire de groupes."),
                "covariance_type": {
                    "type": "choice",
                    "choices": ["full", "tied", "diag", "spherical"],
                    "default": "full",
                    "label_fr": "Forme des groupes",
                    "help_fr": "« full » laisse chaque groupe prendre sa forme (le plus souple, le plus gourmand). « spherical » se rapproche de k-moyennes.",
                },
            },
            "presets": {
                "rapide": {"n_clusters": 3, "covariance_type": "diag"},
                "equilibre": {"n_clusters": 3, "covariance_type": "full"},
                "precis": {"n_clusters": 4, "covariance_type": "full"},
            },
        },
        "notes": "La version souple de k-moyennes : à essayer quand les groupes semblent allongés ou de tailles inégales sur la projection.",
    },

    # --- Sous-module « anomaly » ------------------------------------------

    "uns_isolation_forest": {
        "id": "uns_isolation_forest",
        "label": "Forêt d'isolement (Isolation Forest)",
        "description": "Repère les observations que quelques découpages aléatoires suffisent à isoler du reste.",
        "module": "unsupervised",
        "submodule": "anomaly",
        "task": "unsupervised",
        "engine": "sklearn",
        "available": True,
        "custom_ui": "unsupervised",
        "priority": 0,
        "hypotheses": [
            "Les anomalies sont supposées rares et différentes du reste : c'est ce qui les rend faciles à isoler.",
            "La part d'anomalies est ANNONCÉE par vous : elle fixe le seuil, elle n'est pas découverte.",
            "Aucune hypothèse de distribution : la méthode fonctionne sur des données non normales.",
            "Une observation signalée peut être un cas rare parfaitement réel, pas nécessairement une erreur.",
            "Tient bien en dimension moyenne, et reste rapide sur de gros volumes.",
        ],
        "prechecks": ["sample_size", "missing_values", "scaling", "near_zero_variance", "cardinality", "dimension"],
        "diagnostics": ["score_distribution", "pca_projection", "top_anomalies"],
        "metrics": [],
        "hyperparams": {
            "schema": {
                "contamination": _hp("number", 0.01, 0.3, 0.01, 0.05, "Part attendue d'anomalies",
                                     "0,05 = 5 % des observations seront signalées. Ce réglage fixe le seuil : il ne découvre pas le « vrai » nombre d'anomalies."),
                "n_estimators": _hp("integer", 50, 500, 50, 200, "Nombre d'arbres",
                                    "Plus d'arbres = scores plus stables, calcul un peu plus long."),
            },
            "presets": {
                "rapide": {"contamination": 0.05, "n_estimators": 100},
                "equilibre": {"contamination": 0.05, "n_estimators": 200},
                "precis": {"contamination": 0.05, "n_estimators": 400},
            },
        },
        "notes": "La méthode de référence pour un premier repérage : rapide, sans hypothèse de distribution, et son score se lit comme un degré d'étrangeté.",
    },

    "uns_lof": {
        "id": "uns_lof",
        "label": "Facteur d'aberration locale (LOF)",
        "description": "Compare la densité autour de chaque observation à celle de ses voisins : une observation en zone creuse au milieu de zones denses est signalée.",
        "module": "unsupervised",
        "submodule": "anomaly",
        "task": "unsupervised",
        "engine": "sklearn",
        "available": True,
        "custom_ui": "unsupervised",
        "priority": 1,
        "hypotheses": [
            "Repère les anomalies LOCALES : une observation normale dans une région dense peut être aberrante dans une région creuse.",
            "Le nombre de voisins fixe l'échelle d'observation : trop petit, la méthode voit du bruit ; trop grand, elle lisse tout.",
            "La part d'anomalies est annoncée par vous, comme pour la forêt d'isolement.",
            "Coûteux sur de gros volumes : le calcul porte sur les voisinages.",
            "Ne fournit pas de règle applicable à de nouvelles observations : le score se calcule sur l'échantillon analysé.",
        ],
        "prechecks": ["sample_size", "missing_values", "scaling", "near_zero_variance", "cardinality", "dimension"],
        "diagnostics": ["score_distribution", "pca_projection", "top_anomalies"],
        "metrics": [],
        "hyperparams": {
            "schema": {
                "contamination": _hp("number", 0.01, 0.3, 0.01, 0.05, "Part attendue d'anomalies",
                                     "Fixe le seuil de signalement, exactement comme pour la forêt d'isolement."),
                "n_neighbors": _hp("integer", 5, 100, 5, 20, "Nombre de voisins",
                                   "Échelle à laquelle la densité est comparée. 20 convient dans la plupart des cas."),
            },
            "presets": {
                "rapide": {"contamination": 0.05, "n_neighbors": 10},
                "equilibre": {"contamination": 0.05, "n_neighbors": 20},
                "precis": {"contamination": 0.05, "n_neighbors": 35},
            },
        },
        "notes": "Complémentaire de la forêt d'isolement : là où celle-ci cherche des points globalement extrêmes, LOF cherche des points localement isolés. Comparer les deux listes est souvent instructif.",
    },

    # ======================================================================
    #  MODULE MODÈLES SPÉCIALISÉS — sous-modules « survival » et « association »
    #  Écran dédié côté frontend (SpecializedWorkflow) : ces méthodes ne
    #  prédisent pas une cible à partir d'explicatives. La survie décrit le
    #  temps avant un événement en tenant compte des observations censurées ;
    #  les règles d'association décrivent des cooccurrences. Ni séparation
    #  train/test, ni métrique de généralisation, d'où "custom_ui".
    #  Logique dans backend/ml_survival.py et backend/ml_association.py.
    # ======================================================================

    "spe_kaplan_meier": {
        "id": "spe_kaplan_meier",
        "label": "Kaplan-Meier (courbe de survie)",
        "description": "Estime la probabilité de « ne pas encore avoir connu l'événement » au fil du temps, et compare les groupes.",
        "module": "specialized",
        "submodule": "survival",
        "task": "survival",
        "engine": "statsmodels",
        "available": True,
        "custom_ui": "specialized",
        "priority": 0,
        "hypotheses": [
            "La censure est non informative : les sujets perdus de vue ne le sont pas pour une raison liée à leur risque.",
            "Les durées sont mesurées à partir d'une origine commune et bien définie (inclusion, mise en service, diagnostic).",
            "Aucune hypothèse de forme : la courbe suit exactement les données, c'est un estimateur non paramétrique.",
            "La fin de la courbe repose sur peu de sujets encore à risque : son intervalle de confiance s'élargit fortement.",
            "La comparaison de groupes par le test du log-rank perd sa pertinence si les courbes se croisent.",
        ],
        "prechecks": ["sample_size", "censoring", "event_count", "group_counts"],
        "diagnostics": ["survival_curve", "risk_table", "logrank"],
        "metrics": ["median_survival"],
        "hyperparams": {
            "schema": {
                "confidence": _hp("number", 0.8, 0.99, 0.01, 0.95, "Niveau de confiance",
                                  "Largeur de la bande autour de la courbe. 0,95 est la convention."),
            },
            "presets": {"rapide": {"confidence": 0.95}, "equilibre": {"confidence": 0.95},
                        "precis": {"confidence": 0.99}},
        },
        "notes": "Le point de départ obligé de toute analyse de survie : on regarde les courbes et la table des sujets à risque AVANT de modéliser quoi que ce soit.",
    },

    "spe_cox": {
        "id": "spe_cox",
        "label": "Modèle de Cox (risques proportionnels)",
        "description": "Mesure l'effet de plusieurs variables sur le risque instantané de connaître l'événement, sans supposer de forme pour ce risque.",
        "module": "specialized",
        "submodule": "survival",
        "task": "survival",
        "engine": "statsmodels",
        "available": True,
        "custom_ui": "specialized",
        "priority": 1,
        "hypotheses": [
            "Risques PROPORTIONNELS : l'effet de chaque variable est constant dans le temps. C'est l'hypothèse centrale, contrôlée après ajustement.",
            "Aucune hypothèse sur la forme du risque de base : c'est ce qui fait la souplesse du modèle (semi-paramétrique).",
            "Effet linéaire de chaque variable sur le logarithme du risque.",
            "Environ 10 événements observés par coefficient estimé : en dessous, les estimations sont instables.",
            "Censure non informative, comme pour Kaplan-Meier.",
            "Pas de multicolinéarité forte entre les variables explicatives.",
        ],
        "prechecks": ["sample_size", "censoring", "event_count", "events_per_variable"],
        "diagnostics": ["hazard_ratios", "proportional_hazards", "baseline_survival", "concordance"],
        "metrics": ["concordance"],
        "hyperparams": {
            "schema": {
                "confidence": _hp("number", 0.8, 0.99, 0.01, 0.95, "Niveau de confiance",
                                  "Largeur des intervalles autour des rapports de risque."),
            },
            "presets": {"rapide": {"confidence": 0.95}, "equilibre": {"confidence": 0.95},
                        "precis": {"confidence": 0.99}},
        },
        "notes": "Les coefficients se lisent en rapports de risque (hazard ratios) : 1,5 signifie un risque instantané supérieur de 50 %, donc un événement qui survient plus tôt. Ne jamais présenter ces rapports sans le contrôle de l'hypothèse des risques proportionnels.",
    },

    "spe_apriori": {
        "id": "spe_apriori",
        "label": "Règles d'association (Apriori)",
        "description": "Cherche les articles, modalités ou réponses qui reviennent ensemble, et en tire des règles « si… alors… » mesurées.",
        "module": "specialized",
        "submodule": "association",
        "task": "association",
        "engine": "sklearn",
        "available": True,
        "custom_ui": "specialized",
        "priority": 0,
        "hypotheses": [
            "Les données décrivent des TRANSACTIONS : chaque ligne (ou groupe de lignes) rassemble des articles présents ensemble.",
            "Une règle décrit une cooccurrence, jamais une causalité, et n'a pas de sens de lecture privilégié.",
            "Le support minimum décide de tout : trop bas, le calcul explose ; trop haut, on ne trouve que l'évidence.",
            "La confiance seule trompe : un article très fréquent donne des confiances élevées sans information. Le lift corrige ce biais.",
            "Les variables numériques continues n'ont pas de modalité à partager : les discrétiser au Prétraitement avant de les inclure.",
        ],
        "prechecks": ["transaction_count", "item_count", "basket_size"],
        "diagnostics": ["frequent_itemsets", "rules_table", "lift_distribution"],
        "metrics": ["support", "confidence", "lift"],
        "hyperparams": {
            "schema": {
                "min_support": _hp("number", 0.01, 0.5, 0.01, 0.05, "Support minimum",
                                   "Part des transactions où la combinaison doit apparaître. 0,05 = 5 %."),
                "min_confidence": _hp("number", 0.1, 1.0, 0.05, 0.5, "Confiance minimale",
                                      "Probabilité de trouver la conclusion quand la condition est présente."),
                "min_lift": _hp("number", 0.5, 5.0, 0.1, 1.0, "Lift minimum",
                                "1 = indépendance. En dessous de 1, les articles s'excluent plutôt qu'ils ne s'attirent."),
                "max_size": _hp("integer", 2, 4, 1, 3, "Taille maximale des combinaisons",
                                "Nombre d'articles par combinaison. Le coût du calcul croît très vite au-delà de 3."),
            },
            "presets": {
                "rapide": {"min_support": 0.1, "min_confidence": 0.6, "min_lift": 1.0, "max_size": 2},
                "equilibre": {"min_support": 0.05, "min_confidence": 0.5, "min_lift": 1.0, "max_size": 3},
                "precis": {"min_support": 0.02, "min_confidence": 0.4, "min_lift": 1.0, "max_size": 3},
            },
        },
        "notes": "Utile bien au-delà du panier de courses : symptômes concomitants, réponses simultanées à un questionnaire, équipements d'un même ménage. Commencez toujours par l'aperçu des transactions : il évite de lancer un calcul sur des articles tous uniques.",
    },
}


# Libellés français des sous-modules (affichés par le frontend).
SUBMODULE_LABELS = {
    "continuous": "Régression continue",
    "anova_ancova": "ANOVA / ANCOVA",
    "count": "Comptage",
    "skewed_positive": "Positive asymétrique",
    "censored": "Censurée / tronquée",
    "binary": "Binaire",
    "multinomial": "Multinomiale (non ordonnée)",
    "ordinal": "Ordinale",
    "clustering": "Partitionnement (clustering)",
    "anomaly": "Détection d'anomalies",
    "survival": "Analyse de survie",
    "association": "Règles d'association",
}

MODULE_LABELS = {
    "regression": "Régression",
    "classification": "Classification",
    "unsupervised": "Non supervisé",
    "specialized": "Modèles spécialisés",
}


def _label_localized(key: str, fr_map: dict, en_attr: str, default: str | None = None) -> str:
    """Libellé d'un identifiant partagé (métrique, diagnostic, sous-module…),
    localisé à la lecture. ``en_attr`` est le nom du dict correspondant dans
    ``ml_registry_en``. Retombe sur le français puis sur ``default``/la clé."""
    from backend.i18n import lang_get

    fallback = fr_map.get(key, default if default is not None else key)
    if lang_get() != "en":
        return fallback
    from backend import ml_registry_en
    en_map = getattr(ml_registry_en, en_attr, {})
    return en_map.get(key, fr_map.get(key, default if default is not None else key))


def metric_label(key: str) -> str:
    return _label_localized(key, METRIC_LABELS, "METRIC_LABELS_EN", key.upper())


def diagnostic_label(key: str) -> str:
    return _label_localized(key, DIAGNOSTIC_LABELS, "DIAGNOSTIC_LABELS_EN")


def precheck_label(key: str) -> str:
    return _label_localized(key, PRECHECK_LABELS, "PRECHECK_LABELS_EN")


def submodule_label(key: str) -> str:
    return _label_localized(key, SUBMODULE_LABELS, "SUBMODULE_LABELS_EN")


def module_label(key: str) -> str:
    return _label_localized(key, MODULE_LABELS, "MODULE_LABELS_EN")


def model_label(model_id: str) -> str:
    """Libellé du modèle, localisé (FR par défaut, EN via la surcouche)."""
    from backend.i18n import lang_get
    entry = MODEL_REGISTRY.get(model_id, {})
    fr = entry.get("label", model_id)
    if lang_get() != "en":
        return fr
    from backend.ml_registry_en import MODEL_TEXT_EN
    return MODEL_TEXT_EN.get(model_id, {}).get("label", fr)


def _localize_entry(entry: dict) -> dict:
    """Copie localisée d'une entrée du registre selon la langue courante.

    Parade « source FR + surcouche EN + localisation à la lecture » : en
    français, l'entrée est renvoyée telle quelle ; en anglais, une copie
    profonde est faite et seules les feuilles de texte traduisibles
    (``label``, ``description``, ``conditions``, ``limits``, ``notes``,
    ``hypotheses`` et les ``label_fr``/``help_fr`` des hyperparamètres) sont
    remplacées par leur version anglaise. Les listes de prechecks/diagnostics/
    metrics, les ``choices`` (valeurs envoyées au backend), les presets et
    toute la structure restent intacts. Toute clé absente de la surcouche
    retombe sur le français.
    """
    from backend.i18n import lang_get

    if lang_get() != "en":
        return entry

    import copy
    from backend.ml_registry_en import MODEL_TEXT_EN, HP_TEXT_EN

    e = copy.deepcopy(entry)
    tx = MODEL_TEXT_EN.get(e.get("id"), {})
    for key in ("label", "description", "conditions", "limits", "notes", "hypotheses"):
        if key in tx:
            e[key] = tx[key]

    hp = HP_TEXT_EN.get(e.get("id"), {})
    schema = e.get("hyperparams", {}).get("schema", {})
    for field, spec in schema.items():
        if field in hp and isinstance(spec, dict):
            if "label" in hp[field]:
                spec["label_fr"] = hp[field]["label"]
            if "help" in hp[field]:
                spec["help_fr"] = hp[field]["help"]
    return e


def _module_label(module_id: str) -> str:
    from backend.i18n import lang_get
    if lang_get() == "en":
        from backend.ml_registry_en import MODULE_LABELS_EN
        return MODULE_LABELS_EN.get(module_id, MODULE_LABELS.get(module_id, module_id))
    return MODULE_LABELS.get(module_id, module_id)


def _submodule_label(sub_id: str) -> str:
    from backend.i18n import lang_get
    if lang_get() == "en":
        from backend.ml_registry_en import SUBMODULE_LABELS_EN
        return SUBMODULE_LABELS_EN.get(sub_id, SUBMODULE_LABELS.get(sub_id, sub_id))
    return SUBMODULE_LABELS.get(sub_id, sub_id)


def registry_grouped() -> dict:
    """Registre groupé par module puis sous-module, prêt pour le frontend.

    Un modèle peut appartenir à PLUSIEURS sous-modules (champ ``submodule`` en
    liste) : les classifieurs ML sont partagés entre binaire et multinomial.
    Dans chaque sous-module, les modèles sont triés par ``priority`` croissant
    (0 = mis en avant, ex. logistique, multinomial, ordonné).

    Localisé à la lecture (FR par défaut, EN via la surcouche
    ``ml_registry_en.py``) : c'est le SEUL point où le texte du registre est
    servi au client.
    """
    grouped: dict = {}
    for raw in MODEL_REGISTRY.values():
        entry = _localize_entry(raw)
        mod = grouped.setdefault(entry["module"], {
            "id": entry["module"],
            "label": _module_label(entry["module"]),
            "submodules": {},
        })
        subs = entry["submodule"]
        if isinstance(subs, str):
            subs = [subs]
        for sub_id in subs:
            sub = mod["submodules"].setdefault(sub_id, {
                "id": sub_id,
                "label": _submodule_label(sub_id),
                "models": [],
            })
            sub["models"].append(entry)
    # dicts → listes ordonnées (par priority puis label) pour un JSON stable
    out = {}
    for mid, mod in grouped.items():
        sub_list = []
        for sub in mod["submodules"].values():
            sub["models"] = sorted(sub["models"],
                                   key=lambda e: (e.get("priority", 100), e["label"]))
            sub_list.append(sub)
        out[mid] = {
            "id": mod["id"],
            "label": mod["label"],
            "submodules": sub_list,
        }
    return out
