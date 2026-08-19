"""
Constants used throughout the DATA Management App.
Mirror of the original constants.py from the Dash project.
"""

# Page routes (frontend-defined now, kept for reference)
ROUTES = {
    "HOME": "/",
    "DATA_PROCESSING": "/data-processing",
    "UNIVARIATE_STATS": "/univariate",
    "BIVARIATE_STATS": "/bivariate",
    "MULTIVARIATE_STATS": "/multivariate",
    "MODELING_ANALYSIS": "/modeling",
    "QUICK_START": "/guide",
}

DATA_TYPES = {
    "NUMERIC": ["int64", "float64", "int32", "float32"],
    "CATEGORICAL": ["object", "category", "bool"],
    "DATETIME": ["datetime64[ns]", "timedelta64[ns]"],
}

STATISTICAL_TESTS = {
    "NORMALITY": ["shapiro", "anderson", "kolmogorov"],
    "CORRELATION": ["pearson", "spearman", "kendall"],
    "INDEPENDENCE": ["chi2", "fisher_exact"],
    "MEANS": ["ttest", "mannwhitney", "anova", "kruskal"],
}

IMPUTATION_METHODS = {
    "mean": "Moyenne",
    "median": "Médiane",
    "mode": "Mode",
    "constant": "Valeur constante",
    "knn": "K-Nearest Neighbors",
}

IMPUTATION_METHODS_DETAILED = {
    "NUMERIC": {
        "mean": "Moyenne",
        "median": "Médiane",
        "mode": "Mode",
        "constant": "Valeur constante",
        "knn": "K-Nearest Neighbors",
    },
    "CATEGORICAL": {
        "mode": "Mode",
        "constant": "Valeur constante",
        "knn": "K-Nearest Neighbors",
    },
}

DISCRETIZATION_METHODS = {
    "equal_width": "Largeur égale",
    "equal_freq": "Fréquence égale",
    "quantile": "Quantiles",
    "semi_auto": "Semi-automatique",
    "manual": "Manuelle",
}

DISCRETIZATION_METHODS_DESCRIPTION = {
    "equal_width": (
        "Divise l'étendue de la variable en intervalles de largeur égale. "
        "Chaque intervalle couvre une portion identique de la plage de valeurs, "
        "mais peut contenir un nombre inégal d'observations."
    ),
    "equal_freq": (
        "Aussi appelée discrétisation par effectif égal. "
        "Chaque intervalle contient approximativement le même nombre d'observations, "
        "mais la largeur des intervalles peut varier."
    ),
    "quantile": (
        "Utilise les quantiles spécifiés pour diviser la distribution. "
        "Cela permet de personnaliser la coupure selon la distribution réelle des données."
    ),
    "manual": (
        "Permet à l'utilisateur de spécifier manuellement les seuils de discrétisation. "
        "Offre une flexibilité maximale mais nécessite une bonne connaissance des données."
    ),
    "semi_auto": (
        "Utilise la méthode de Jenks (Natural Breaks) pour trouver les seuils naturels. "
        "Cette méthode optimise la variance intra-groupe et maximise la variance inter-groupe."
    ),
}

EXPORT_FORMATS = {
    "csv": "CSV",
    "xlsx": "Excel",
    "json": "JSON",
}

CHART_TYPES = {
    "UNIVARIATE_NUMERIC": ["histogram", "boxplot", "violin", "density"],
    "UNIVARIATE_CATEGORICAL": ["bar", "pie", "treemap"],
    "NUMERIC_NUMERIC": ["scatter", "line", "hexbin"],
    "NUMERIC_CATEGORICAL": ["boxplot", "violin", "strip"],
    "CATEGORICAL_CATEGORICAL": ["mosaic", "heatmap", "stacked_bar"],
}

# ---------- NEW: preprocessing constants ----------

OUTLIER_DETECTION_METHODS = {
    "iqr": "Intervalle inter-quartile (IQR)",
    "zscore": "Z-score",
    "iforest": "Isolation Forest",
}

OUTLIER_DETECTION_DESCRIPTION = {
    "iqr": (
        "Une observation est considérée comme outlier si elle sort de l'intervalle "
        "[Q1 - k·IQR, Q3 + k·IQR] où IQR = Q3 - Q1. Méthode non paramétrique, robuste, "
        "par défaut k = 1.5."
    ),
    "zscore": (
        "Une observation est considérée comme outlier si |z| > seuil, où z est le score "
        "standardisé (x - moyenne) / écart-type. Sensible aux distributions non normales."
    ),
    "iforest": (
        "Isolation Forest : isole les observations anormales par partitionnement aléatoire. "
        "Méthode non supervisée, adaptée aux données multivariées."
    ),
}

OUTLIER_TREATMENT_METHODS = {
    "drop": "Supprimer les lignes",
    "clip": "Winsoriser (borner aux limites)",
    "nan": "Remplacer par NaN",
    "log": "Transformation logarithmique",
    "boxcox": "Transformation de Box-Cox",
}

SCALING_METHODS = {
    "minmax": "Min-Max (0 à 1)",
    "zscore": "Z-score (standardisation)",
    "robust": "Robust (médiane + IQR)",
}

SCALING_METHODS_DESCRIPTION = {
    "minmax": (
        "Rescale les valeurs dans l'intervalle [0, 1]. "
        "Préserve la forme de la distribution. Sensible aux outliers."
    ),
    "zscore": (
        "Centre (moyenne = 0) et réduit (écart-type = 1) la variable. "
        "Standard pour ACP, régression linéaire, réseaux de neurones."
    ),
    "robust": (
        "Utilise la médiane et l'IQR au lieu de la moyenne et de l'écart-type. "
        "Recommandé en présence d'outliers."
    ),
}

ENCODING_METHODS = {
    "label": "Label Encoding",
    "onehot": "One-Hot Encoding",
    "ordinal": "Ordinal Encoding",
}

ENCODING_METHODS_DESCRIPTION = {
    "label": (
        "Assigne un entier unique à chaque modalité (0, 1, 2, …). "
        "Adapté aux arbres de décision. À éviter en régression linéaire sur variables nominales."
    ),
    "onehot": (
        "Crée une colonne binaire par modalité. Adapté aux variables nominales de faible cardinalité. "
        "Peut faire exploser le nombre de colonnes si les modalités sont nombreuses."
    ),
    "ordinal": (
        "Comme Label Encoding, mais avec un ordre explicite défini par l'utilisateur. "
        "Utilisez-le pour les variables ordinales (ex. Bas, Moyen, Haut)."
    ),
}

TYPE_CONVERSIONS = {
    "to_numeric": "Numérique",
    "to_datetime": "Date/Heure",
    "to_category": "Catégorielle",
    "to_string": "Texte (chaîne)",
    "to_boolean": "Booléenne",
}

DEDUPLICATE_STRATEGIES = {
    "first": "Garder la première occurrence",
    "last": "Garder la dernière occurrence",
}

SIGNIFICANCE_LEVELS = {
    0.001: "***",
    0.01: "**",
    0.05: "*",
    0.1: ".",
}

VARIABLE_THRESHOLDS = {
    "categorical_max_unique": 20,
    "quantitative_min_unique": 10,
    "unique_ratio_categorical": 0.05,
    "unique_count_categorical": 50,
    "datetime_keywords": ["date", "time", "timestamp", "jour", "mois", "annee", "heure"],
}

# Obsolète — le catalogue des modèles vit désormais dans backend/ml_registry.py
ML_MODELS = {
    "REGRESSION": {
        "linear": "Régression Linéaire",
        "ridge": "Ridge Regression",
        "lasso": "Lasso Regression",
        "elastic_net": "Elastic Net",
        "decision_tree": "Arbre de Décision",
        "random_forest": "Random Forest",
        "gradient_boosting": "Gradient Boosting",
        "xgboost": "XGBoost",
    },
    "CLASSIFICATION": {
        "logistic": "Régression Logistique",
        "decision_tree": "Arbre de Décision",
        "random_forest": "Random Forest",
        "gradient_boosting": "Gradient Boosting",
        "xgboost": "XGBoost",
        "svm": "Support Vector Machine",
        "naive_bayes": "Naive Bayes",
        "knn": "K-Nearest Neighbors",
    },
}

MULTIVARIATE_METHODS = {
    "PCA": "Analyse en Composantes Principales",
    "CFA": "Analyse Factorielle des Correspondances",
    "MCA": "Analyse des Correspondances Multiples",
}

UPLOAD_CONFIG = {
    "max_file_size": 100 * 1024 * 1024,
    "allowed_extensions": [".csv", ".xlsx", ".xls"],
}

DEFAULTS = {
    "BINS_AUTO": 10,
    "TRAIN_SIZE": 0.8,
    "RANDOM_STATE": 42,
    "K_NEIGHBORS": 5,
    "MAX_ITERATIONS": 1000,
    "TOLERANCE": 1e-4,
    "IQR_MULTIPLIER": 1.5,
    "ZSCORE_THRESHOLD": 3.0,
}
