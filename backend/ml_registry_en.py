"""
ISSEA Data Management — Surcouche ANGLAISE du registre des modèles.

Parade « registre source FR + surcouche EN + localisation à la lecture »
(cf. mémoire issea_i18n_fr_en.md, patron MODEL_REGISTRY de Time_Series_Studio) :
``ml_registry.py`` reste la SOURCE DE VÉRITÉ (structure, ids, listes de
prechecks/diagnostics/metrics, hyperparamètres, presets). Ce fichier ne porte
QUE les feuilles de texte traduisibles, indexées par id de modèle. Toute clé
absente ici retombe silencieusement sur le français.

`ml_registry.registry_grouped()` applique `_localize_entry()` à la lecture
quand la langue courante est l'anglais ; `ml_utils._check()` fait de même pour
les libellés de contrôles préalables via `PRECHECK_LABELS_EN`.
"""

from __future__ import annotations

# ---------------------------------------------------------------------------
# Identifiants partagés — libellés anglais.
# ---------------------------------------------------------------------------

PRECHECK_LABELS_EN = {
    "sample_size": "Sample size",
    "missing_values": "Missing values",
    "target_distribution": "Target distribution",
    "vif": "Multicollinearity (VIF)",
    "near_zero_variance": "Near-constant variables",
    "class_counts": "Counts per class",
    "separation": "Perfect separation (leakage?)",
    "count_target": "Count target",
    "overdispersion": "Overdispersion",
    "zero_share": "Share of zeros",
    "positive_target": "Strictly positive target",
    "target_shape": "Shape of the distribution",
    "scaling": "Variable scales",
    "cardinality": "Categories of the qualitative variables",
    "dimension": "Dimension relative to sample size",
    "censoring": "Share of censored observations",
    "event_count": "Number of observed events",
    "group_counts": "Counts per group",
    "events_per_variable": "Events per estimated coefficient",
    "transaction_count": "Number of transactions",
    "item_count": "Number of distinct items",
    "basket_size": "Transaction size",
}

DIAGNOSTIC_LABELS_EN = {
    "residuals_vs_fitted": "Residuals vs fitted values",
    "residuals_hist": "Histogram of residuals",
    "qq_plot": "Quantile-quantile plot (QQ plot)",
    "observed_vs_predicted": "Observed vs predicted",
    "confusion_matrix": "Confusion matrix",
    "roc_curve": "ROC curve",
    "pr_curve": "Precision-recall curve",
    "calibration_curve": "Probability calibration",
    "proba_distribution": "Probability distribution by class",
    "threshold_table": "Decision threshold",
    "roc_ovr": "One-vs-rest ROC curves",
    "class_predictions": "Predicted counts per class",
    "deviance_residuals_vs_fitted": "Deviance residuals vs fitted",
    "rootogram": "Rootogram (observed vs expected)",
    "silhouette": "Silhouette per group",
    "cluster_profiles": "Group profiles",
    "pca_projection": "Scatter projection (PCA)",
    "elbow_curve": "Elbow and silhouette curve",
    "dendrogram": "Dendrogram",
    "kdistance_curve": "k-distance curve",
    "score_distribution": "Anomaly score distribution",
    "top_anomalies": "Most atypical observations",
    "survival_curve": "Survival curve",
    "risk_table": "Subjects still at risk",
    "logrank": "Log-rank test",
    "hazard_ratios": "Hazard ratios",
    "proportional_hazards": "Proportional-hazards check",
    "baseline_survival": "Baseline survival",
    "concordance": "Concordance",
    "frequent_itemsets": "Frequent itemsets",
    "rules_table": "Association rules",
    "lift_distribution": "Lift distribution",
    "quantile_coefficients": "Coefficients by quantile",
}

METRIC_LABELS_EN = {
    "rmse": "RMSE (root mean squared error)",
    "mae": "MAE (mean absolute error)",
    "r2": "R² (explained variance)",
    "auc": "AUC (area under the ROC curve)",
    "auc_pr": "AUC-PR (area under precision-recall)",
    "f1": "F1 (balance of precision / recall)",
    "balanced_accuracy": "Balanced accuracy (mean of recalls)",
    "accuracy": "Accuracy (share of correct predictions)",
    "brier": "Brier score (quality of probabilities)",
    "log_loss": "Log-loss (quality of probabilities)",
    "f1_macro": "Macro F1 (unweighted mean of per-class F1)",
    "deviance": "Mean deviance (gap to the perfect model)",
    "pinball": "Pinball loss (quality of the median quantile)",
    "silhouette": "Silhouette (group separation)",
    "davies_bouldin": "Davies-Bouldin (lower is better)",
    "calinski_harabasz": "Calinski-Harabasz (higher is better)",
    "median_survival": "Median survival",
    "concordance": "Concordance (Harrell's C)",
    "support": "Support (frequency of the itemset)",
    "confidence": "Confidence (reliability of the rule)",
    "lift": "Lift (departure from independence)",
}

SUBMODULE_LABELS_EN = {
    "continuous": "Continuous regression",
    "anova_ancova": "ANOVA / ANCOVA",
    "count": "Count",
    "skewed_positive": "Skewed positive",
    "censored": "Censored / truncated",
    "binary": "Binary",
    "multinomial": "Multinomial (unordered)",
    "ordinal": "Ordinal",
    "clustering": "Clustering",
    "anomaly": "Anomaly detection",
    "survival": "Survival analysis",
    "association": "Association rules",
}

MODULE_LABELS_EN = {
    "regression": "Regression",
    "classification": "Classification",
    "unsupervised": "Unsupervised",
    "specialized": "Specialised models",
}


# ---------------------------------------------------------------------------
# Feuilles de texte des modèles — uniquement les champs traduisibles.
# ---------------------------------------------------------------------------

MODEL_TEXT_EN: dict[str, dict] = {

    "reg_anova_ancova": {
        "label": "ANOVA / ANCOVA (n-factor design)",
        "description": "Compares means across one or more factors (up to 5), with optional covariate(s). Extends the one-factor test on the Bivariate page to the general case.",
        "hypotheses": [
            "The target is numeric (continuous).",
            "The residuals are approximately normally distributed.",
            "Variances are homogeneous across the cells of the design (tested with Levene).",
            "Observations are independent for the between-subjects factors.",
            "For repeated-measures factors: sphericity (tested with Mauchly; Greenhouse-Geisser correction otherwise).",
            "In ANCOVA: homogeneity of the covariate slopes across categories (tested before the main table).",
        ],
        "conditions": "The right choice when you want to compare means across several categorical factors, measure their interactions, and possibly adjust for a numeric covariate (ANCOVA).",
        "limits": (
            "Supported scope: (1) 1 to 5 factors, all between-subjects, with or without "
            "covariate(s) [statsmodels]; (2) 1 to 5 factors, all repeated-measures, without "
            "a covariate [pingouin]; (3) exactly 1 between-subjects factor crossed with 1 "
            "repeated-measures factor, without a covariate [pingouin]. Any other combination "
            "(e.g. 2 between-subjects + 1 repeated, or repeated + covariate) shows an honest "
            "message rather than a shaky computation."
        ),
        "notes": (
            "Three engines depending on the design chosen at setup: OLS + anova_lm "
            "(type II if balanced, type III otherwise) for between-subjects factors and ANCOVA; "
            "pingouin rm_anova (with Greenhouse-Geisser epsilon) for repeated measures; "
            "pingouin mixed_anova for the 1×1 mixed design. Post-hoc via Holm-Bonferroni (Tukey "
            "optional on the balanced between-subjects case)."
        ),
    },

    "reg_linear": {
        "label": "Linear regression",
        "description": "The reference model: a linear relationship between the explanatory variables and the target.",
        "hypotheses": [
            "The relationship between the explanatory variables and the target is approximately linear.",
            "The errors are independent of one another.",
            "The variance of the errors is constant (homoscedasticity).",
            "The residuals are approximately normally distributed (needed for tests and intervals).",
            "No strong multicollinearity between the explanatory variables.",
            "Sensitive to outliers: check them at the Preprocessing stage.",
        ],
        "notes": "Interpretable and fast, but limited to linear relationships. Recommended starting point (it is also the reference model shown alongside the others).",
    },

    "reg_polynomial": {
        "label": "Polynomial regression",
        "description": "A linear regression enriched with powers of the variables, to capture curvature.",
        "hypotheses": [
            "Same assumptions as linear regression, applied to the polynomial terms.",
            "The relationship is curved but smooth (no abrupt breaks).",
            "The risk of overfitting grows quickly with the degree: stay at 2 or 3.",
            "Extrapolating beyond the observed values is very risky (polynomials diverge).",
            "The number of created variables explodes with the degree: avoid with many explanatory variables.",
        ],
        "notes": "Useful for a simple non-linearity visible on a scatter plot. For complex non-linearities, prefer a random forest or boosting.",
    },

    "reg_ridge": {
        "label": "Ridge regression",
        "description": "Regularised linear regression (L2 penalty): more stable coefficients when variables are correlated.",
        "hypotheses": [
            "Same core assumptions as linear regression (linearity, independence of errors).",
            "Tolerates multicollinearity: that is precisely its point.",
            "Requires standardised variables (done automatically here).",
            "Coefficients are slightly biased (shrunk toward zero) but more stable.",
            "Never sets a coefficient exactly to zero: every variable stays in the model.",
        ],
        "notes": "Recommended when the explanatory variables are correlated (high VIFs) or numerous relative to the observations.",
    },

    "reg_lasso": {
        "label": "Lasso regression",
        "description": "Regularised linear regression (L1 penalty): automatically selects the useful variables.",
        "hypotheses": [
            "Same core assumptions as linear regression.",
            "Requires standardised variables (done automatically here).",
            "Sets some coefficients exactly to zero: built-in variable selection.",
            "Unstable when variables are highly correlated: it picks one arbitrarily (prefer Elastic Net then).",
            "Assumes only a subset of the variables has a real effect (a 'sparse' solution).",
        ],
        "notes": "Ideal when you suspect few variables really matter and you want a readable model.",
    },

    "reg_elastic_net": {
        "label": "Elastic Net",
        "description": "Combines the Ridge (L2) and Lasso (L1) penalties: variable selection AND handling of correlations.",
        "hypotheses": [
            "Same core assumptions as linear regression.",
            "Requires standardised variables (done automatically here).",
            "Suited to variables that are both numerous AND correlated.",
            "Two settings to balance (alpha and the L1/L2 mix): needs a little more tuning.",
        ],
        "notes": "The most versatile compromise among regularised regressions: a good first choice when Ridge and Lasso hesitate.",
    },

    "reg_tree": {
        "label": "Decision tree",
        "description": "Splits the data into successive 'if… then…' rules. Very readable, captures non-linearities.",
        "hypotheses": [
            "No distributional assumption: accepts non-linear relationships and interactions.",
            "Insensitive to the scale of the variables (no standardisation needed).",
            "Unstable: a small change in the data can produce a very different tree.",
            "Overfits easily if its depth is not limited.",
            "Does not extrapolate: its predictions stay within the range of the values seen in training.",
        ],
        "notes": "An excellent teaching and exploratory tool, but rarely the most accurate on its own: prefer a random forest or boosting for performance.",
    },

    "reg_random_forest": {
        "label": "Random forest",
        "description": "Average of many trees built on different samples: robust and performant without fine tuning.",
        "hypotheses": [
            "No distributional assumption: captures non-linearities and interactions.",
            "Robust to outliers and noise, little sensitive to hyperparameters.",
            "Does not extrapolate beyond the values seen in training.",
            "Less interpretable than a linear model (use variable importances, phase M6).",
            "Costly in computation and memory when the number of trees is high.",
        ],
        "notes": "Often the best performance / effort ratio on tabular data. A good second model to try after linear regression.",
    },

    "reg_gradient_boosting": {
        "label": "Gradient Boosting",
        "description": "Builds the trees in sequence, each correcting the errors of the previous one. Very performant, to be tuned carefully.",
        "hypotheses": [
            "No distributional assumption: captures non-linearities and interactions.",
            "Sensitive to hyperparameters: the learning rate and the number of trees are tuned together.",
            "Can overfit if too many trees are added with a high learning rate.",
            "Does not extrapolate beyond the values seen in training.",
            "Sequential training: slower than a random forest of the same size.",
        ],
        "notes": "A performance reference on tabular data when well tuned. Always compare it to the linear baseline.",
    },

    "reg_xgboost": {
        "label": "XGBoost",
        "description": "An optimised and regularised implementation of gradient boosting, widely used in competitions and in production.",
        "hypotheses": [
            "No distributional assumption: captures non-linearities and interactions.",
            "Handles missing values in the explanatory variables natively.",
            "Prone to overfitting if too many trees with a high learning rate.",
            "Does not extrapolate beyond the values seen in training.",
            "Rather a black box: interpretation via importances / SHAP (phase M6).",
        ],
        "notes": "Requires the xgboost package. If the package is missing, the application says so clearly at training time.",
    },

    "reg_svr": {
        "label": "SVR (support vector regression)",
        "description": "Looks for a function that tolerates an epsilon error margin around the observations. Effective on small non-linear datasets.",
        "hypotheses": [
            "Strictly requires standardised variables (done automatically here).",
            "The choice of kernel (linear, RBF) strongly conditions the result.",
            "Poorly suited to large datasets (compute time in n²): above ~10,000 rows, prefer another model.",
            "Little interpretable: no directly readable coefficients with a non-linear kernel.",
            "Sensitive to the C and epsilon hyperparameters.",
        ],
        "notes": "Interesting on small to medium datasets with a smooth non-linear relationship.",
    },

    "reg_mlp": {
        "label": "Neural network (MLP)",
        "description": "Multi-layer perceptron: layers of neurons able to approximate very complex relationships.",
        "hypotheses": [
            "Strictly requires standardised variables (done automatically here).",
            "Needs many observations to generalise well: avoid on small samples.",
            "Result sensitive to random initialisation and to hyperparameters.",
            "Black box: very hard to interpret directly.",
            "On tabular data, rarely beats tree methods (forest, boosting).",
        ],
        "notes": "Best reserved for fairly large datasets. Always compare to the baseline and to tree methods.",
    },

    "reg_tobit": {
        "label": "Tobit model",
        "description": "Regression for a censored target (values capped at a threshold, e.g. zero spending).",
        "hypotheses": [
            "The target is censored at a known threshold (e.g. many exact zeros).",
            "The underlying latent process is linear with homoscedastic normal errors.",
        ],
        "notes": "Coming soon.",
    },

    "reg_heckman": {
        "label": "Heckman model",
        "description": "Correction of sample selection bias (two equations: selection then outcome).",
        "hypotheses": [
            "The observed sample results from a non-random selection mechanism.",
            "Requires at least one exclusion variable (present in the selection, absent from the outcome).",
        ],
        "notes": "Coming soon.",
    },

    "reg_poisson": {
        "label": "Poisson regression",
        "description": "The reference model for a count (number of events): assumes the variance equals the mean (equidispersion).",
        "hypotheses": [
            "The target is a count: non-negative integers (0, 1, 2, …).",
            "Equidispersion: the variance is approximately equal to the mean (to be checked in the preliminary checks).",
            "Observations independent of one another.",
            "The logarithm of the expected number of events is a linear function of the explanatory variables.",
            "No strong multicollinearity between explanatory variables.",
        ],
        "conditions": "The starting point for any count target, and the reference to compare the other models to.",
        "limits": "If the variance clearly exceeds the mean (overdispersion), Poisson underestimates the uncertainty: prefer the negative binomial.",
        "notes": "The coefficients are read as rate ratios (IRR = exp(coefficient)): an IRR of 1.2 means +20% expected events. The exposure variable (offset) is not supported yet.",
    },

    "reg_negbin": {
        "label": "Negative binomial",
        "description": "Like Poisson, but tolerates overdispersion (variance greater than the mean) thanks to an extra dispersion parameter.",
        "hypotheses": [
            "The target is a count: non-negative integers.",
            "Overdispersion allowed: the variance can exceed the mean (the most common case in practice).",
            "Observations independent of one another.",
            "The logarithm of the expected number of events is a linear function of the explanatory variables.",
        ],
        "conditions": "The right choice when the preliminary checks flag overdispersion (variance/mean ratio clearly above 1).",
        "limits": "Does not handle an excess of structural zeros: in that case, see the zero-inflated models.",
        "notes": "Provides a dispersion parameter (alpha): the larger it is, the more marked the overdispersion. Compare AIC/BIC to Poisson to confirm the gain.",
    },

    "reg_zip": {
        "label": "Zero-inflated Poisson (ZIP)",
        "description": "A Poisson paired with a mechanism that explains an excess of zeros (individuals who never generate an event).",
        "hypotheses": [
            "The target is a count with an EXCESS of zeros compared to what a Poisson would predict.",
            "Two sub-populations: one that never produces an event ('structural zeros'), and one that follows a Poisson.",
            "The count part stays equidispersed (otherwise, prefer the zero-inflated negative binomial).",
        ],
        "conditions": "Useful when the observed share of zeros clearly exceeds the share expected under Poisson (visible in the preliminary checks).",
        "limits": "The 'inflation' part is modelled by a simple constant (no explanatory variable for the excess of zeros): a deliberate simplification of this version.",
        "notes": "Separates the probability of being a 'structural zero' (inflation part, read as an odds ratio) from the expected number of events among the others (count part, read as an IRR).",
    },

    "reg_zinb": {
        "label": "Zero-inflated negative binomial (ZINB)",
        "description": "Combines overdispersion AND an excess of zeros: the most flexible model of the count submodule.",
        "hypotheses": [
            "The target is a count with both an excess of zeros AND overdispersion.",
            "Two sub-populations: the 'structural zeros' and a count part that follows a negative binomial.",
            "Independent observations.",
        ],
        "conditions": "The fallback when ZIP is not enough because the count part is itself overdispersed.",
        "limits": "A model known to be hard to estimate: it may fail to converge on small samples or with many variables. The inflation part is a simple constant here.",
        "notes": "If it fails to converge, a clear message invites you back to a simpler model. Always arbitrate via AIC/BIC rather than deviance alone.",
    },

    "reg_gamma": {
        "label": "Gamma regression",
        "description": "For a strictly positive, skewed target (incomes, spending, durations) whose variance grows with the mean.",
        "hypotheses": [
            "Strictly positive target (no zero, no negative value).",
            "Right-skewed distribution (long tail toward large values).",
            "The variance increases with the mean (heteroscedasticity typical of positive data).",
            "The logarithm of the expected value is a linear function of the explanatory variables (log link).",
        ],
        "conditions": "The classic choice in econometrics for modelling positive amounts.",
        "limits": "Refuses zeros (the log link is undefined at 0): in that case, see Tweedie or quantile regression.",
        "notes": "The coefficients are read as a multiplicative effect: exp(coefficient) multiplies the expected value of the target.",
    },

    "reg_loglinear": {
        "label": "Log-linear regression",
        "description": "An ordinary linear regression applied to the logarithm of the target, with a bias-corrected back-transformation of the predictions.",
        "hypotheses": [
            "Strictly positive target (the logarithm of 0 is undefined).",
            "After taking the log, the relationship is linear and the residuals are roughly normal.",
            "Predictions are back-transformed with exp() then corrected by Duan's smearing factor.",
        ],
        "conditions": "Simple and readable: it is the baseline of the submodule.",
        "limits": "Without Duan's correction, the predicted mean would be underestimated; this correction is applied automatically. Refuses zeros.",
        "notes": "exp(coefficient) gives the approximate multiplicative effect on the target. This is the reference model shown alongside the others.",
    },

    "reg_tweedie": {
        "label": "Tweedie regression",
        "description": "A flexible model for a positive target that may contain zeros (compound Poisson-Gamma law).",
        "hypotheses": [
            "Positive or zero target (zeros are allowed, unlike Gamma).",
            "The 'power' parameter tunes the trade-off between count (near 1) and Gamma (near 2).",
            "Read from its predictions rather than from directly interpretable coefficients.",
        ],
        "conditions": "Useful for positive amounts with many zeros (insurance claims, frequent zero spending).",
        "limits": "The choice of 'power' strongly influences the result; little interpretable in coefficients.",
        "notes": "The 'power' parameter is exposed in the advanced settings. The exposure variable (offset) is not supported.",
    },

    "reg_quantile": {
        "label": "Quantile regression",
        "description": "Models one or more quantiles of the target (the median by default) rather than its mean: robust to extreme values.",
        "hypotheses": [
            "No distributional assumption: suits highly skewed or heavy-tailed targets.",
            "Estimates the effect of the variables on a given quantile (τ), not on the mean.",
            "Several quantiles can be estimated in a single training run.",
            "Robust to outliers (especially at the median quantile).",
        ],
        "conditions": "Ideal when you care about the extremes (high incomes, long waiting times) or in the presence of outliers.",
        "limits": "Each quantile is a separate model; the quantile curves may cross on small samples.",
        "notes": "The 'pinball loss' at the median quantile serves as a quality benchmark. The plot of coefficients by quantile shows how each effect evolves along the distribution.",
    },

    "clf_logistic": {
        "label": "Logistic regression",
        "description": "The reference model in classification: interpretable through odds ratios.",
        "hypotheses": [
            "Binary target (exactly 2 categories).",
            "Linear relationship between the explanatory variables and the log-odds (logit) of the positive class.",
            "Observations independent of one another.",
            "No strong multicollinearity between explanatory variables (otherwise unstable coefficients).",
            "Sensitive to perfect separation: if a variable separates the classes perfectly, the coefficients diverge (often a sign of data leakage).",
        ],
        "conditions": "Ideal when you want a simple, fast and interpretable model, with effects expressed as odds ratios.",
        "limits": "Captures neither non-linearities nor interactions without adding them manually.",
        "notes": "Provides a full econometric summary: odds ratios, 95% confidence intervals and McFadden's pseudo-R².",
    },

    "clf_lda": {
        "label": "Linear discriminant analysis (LDA)",
        "description": "Looks for the combinations of variables that best separate the classes, assuming Gaussian distributions.",
        "hypotheses": [
            "Numeric explanatory variables that are roughly normal within each class.",
            "Equal covariance matrices from one class to another (homoscedasticity).",
            "Linear decision boundaries between classes.",
            "Sensitive to outliers.",
        ],
        "conditions": "Efficient and stable when the Gaussian assumptions are reasonable and the sample is modest.",
        "limits": "Poorly suited to numerous categorical variables or to non-linear boundaries.",
        "notes": "'Balanced' imposes uniform priors on the classes.",
    },

    "clf_naive_bayes": {
        "label": "Gaussian Naive Bayes",
        "description": "A very fast probabilistic classifier, based on the assumed independence of the variables.",
        "hypotheses": [
            "Independence of the variables conditional on the class (the 'naive' assumption).",
            "Numeric variables assumed Gaussian within each class.",
            "The independence assumption is almost always false, but the ranking often stays correct.",
        ],
        "conditions": "An excellent default choice, very fast, robust in high dimension.",
        "limits": "Probabilities often poorly calibrated: check the calibration curve before using them as is.",
        "notes": "Often serves as a second comparison point, very cheap to train.",
    },

    "clf_knn": {
        "label": "k-nearest neighbours (KNN)",
        "description": "Classifies each observation by the majority vote of its nearest neighbours.",
        "hypotheses": [
            "No distributional assumption.",
            "Requires standardised variables (done automatically here).",
            "Relies on a notion of distance: sensitive to the curse of dimensionality.",
        ],
        "conditions": "Useful when the boundary is irregular and the variables are few.",
        "limits": "Degrades with many variables and becomes costly at prediction time on large volumes. Does not provide class weighting (tune the neighbour weighting and the threshold instead).",
        "notes": "The weighting parameter replaces class weighting here.",
    },

    "clf_tree": {
        "label": "Decision tree",
        "description": "A series of 'if… then…' rules: very readable, but unstable taken alone.",
        "hypotheses": [
            "No distributional assumption: captures non-linearities and interactions.",
            "Does not extrapolate beyond the values seen in training.",
        ],
        "conditions": "Ideal for explaining a decision through simple rules.",
        "limits": "Unstable (a small change in the data changes the tree) and overfits quickly without a depth limit. A random forest is almost always preferable for performance.",
        "notes": "Best used for teaching; prefer the forest for performance.",
    },

    "clf_random_forest": {
        "label": "Random forest",
        "description": "Average of many trees: robust and performant without fine tuning.",
        "hypotheses": [
            "No distributional assumption: captures non-linearities and interactions.",
            "Robust to outliers and little sensitive to hyperparameters.",
            "Does not extrapolate beyond the observed values.",
        ],
        "conditions": "Often the best performance / effort ratio on tabular data: a good second model after logistic regression.",
        "limits": "Less interpretable (use variable importances, phase M6); probabilities sometimes need recalibration.",
        "notes": "An excellent default choice for performance.",
    },

    "clf_gradient_boosting": {
        "label": "Gradient Boosting",
        "description": "Trees built in sequence, each correcting the errors of the previous one. Very performant, to be tuned carefully.",
        "hypotheses": [
            "No distributional assumption; captures complex relationships and interactions.",
            "Sensitive to the learning rate and the depth.",
        ],
        "conditions": "Often at the best performance level when you take the time to tune it.",
        "limits": "Risk of overfitting if too many trees; slower to train and less interpretable.",
        "notes": "The 'balanced' weighting is applied via observation weights.",
    },

    "clf_xgboost": {
        "label": "XGBoost",
        "description": "An optimised variant of gradient boosting, often at the best level on tabular data.",
        "hypotheses": [
            "No distributional assumption; handles complex relationships natively.",
            "Many hyperparameters: tuning matters.",
        ],
        "conditions": "To be preferred for raw performance on medium to large datasets.",
        "limits": "Risk of overfitting; black box (use SHAP, phase M6); requires the 'xgboost' library on the server.",
        "notes": "The 'balanced' weighting is applied via observation weights.",
    },

    "clf_catboost": {
        "label": "CatBoost",
        "description": "Gradient boosting developed by Yandex, known for handling categorical variables well and needing little tuning.",
        "hypotheses": [
            "No distributional assumption; captures non-linearities and interactions.",
            "Robust by default: generally needs less tuning than XGBoost.",
            "Here, categorical variables go through the same preprocessing (one-hot) as the other "
            "models in the application, to stay consistent with the shared pipeline; CatBoost can "
            "normally handle them natively, without one-hot, but that advantage is not used here.",
        ],
        "conditions": "A very good default choice, especially with many categorical variables or little time to tune hyperparameters.",
        "limits": "Black box (use SHAP, phase M6); requires the 'catboost' library on the server.",
        "notes": "The 'balanced' weighting uses CatBoost's native setting (auto_class_weights).",
    },

    "clf_svm": {
        "label": "Support vector machine (SVM)",
        "description": "Looks for the boundary that best separates the classes, possibly in a transformed space (kernel).",
        "hypotheses": [
            "Requires standardised variables (done automatically here).",
            "The kernel (RBF or linear) strongly conditions the result.",
        ],
        "conditions": "Interesting on small to medium datasets with a smooth boundary.",
        "limits": "Poorly suited to large datasets (cost in n²); probabilities estimated by internal calibration (sometimes unstable); little interpretable with a non-linear kernel. In multiclass, it proceeds one-vs-one.",
        "notes": "The probabilities come from an internal calibration (Platt's method).",
    },

    "clf_mnlogit": {
        "label": "Multinomial logit",
        "description": "The reference econometric model for a nominal target with 3 or more categories, unordered.",
        "hypotheses": [
            "Nominal target with 3 or more categories, NOT ordered.",
            "IIA assumption (independence of irrelevant alternatives), testable with the Hausman test.",
            "About 30 observations per category recommended for stable estimates.",
            "No strong multicollinearity between explanatory variables.",
            "Each coefficient is interpreted RELATIVE to the reference category (as RRR, relative risk ratio).",
        ],
        "conditions": "The right choice when the categories have no natural order (e.g. mode of transport, chosen track).",
        "limits": "If the IIA assumption is rejected, a multinomial probit or a nested logit is needed (not provided here).",
        "notes": "Provides, per equation, the coefficients, RRR, 95% confidence intervals, likelihood-ratio test, pseudo-R², AIC and BIC. Marginal effects and the IIA test are available in the diagnostics.",
    },

    "clf_ologit": {
        "label": "Ordered logit (proportional odds)",
        "description": "An econometric model for an ORDINAL target (ranked categories).",
        "hypotheses": [
            "Ordinal target: the categories have a natural order (e.g. low < medium < high).",
            "Proportional-odds assumption: the effect of each variable is identical across all thresholds, testable with the Brant test.",
            "Sufficient counts in each category.",
            "The order of the categories must be provided at step 1 (data preparation).",
        ],
        "conditions": "The right choice when the target is an ordered scale (satisfaction, level, grade).",
        "limits": "If the proportional-odds assumption is rejected (Brant test), fall back on the multinomial logit.",
        "notes": "Provides the cumulative odds ratios and the cutpoints between categories. The Brant test is available in the diagnostics.",
    },

    "clf_gologit": {
        "label": "Generalised ordinal logit",
        "description": "A variant of the ordered logit that does NOT impose proportional odds: each variable can have a different effect depending on the threshold between categories.",
        "hypotheses": [
            "Ordinal target: the categories have a natural order (as for the classic ordered logit).",
            "NO proportional-odds assumption: a separate logistic model is estimated at each threshold.",
            "Requires more observations per category than the classic ordered logit (more parameters to estimate).",
            "The order of the categories must be provided at step 1 (data preparation).",
        ],
        "conditions": "The right choice when the Brant test rejects the proportional odds of the classic ordered logit, or to check visually whether the effect of a variable differs by threshold.",
        "limits": "Less parsimonious than the ordered logit (more coefficients to estimate, hence less stable with few observations); the cumulative probabilities are not guaranteed to be increasing by construction; the application corrects them automatically if needed.",
        "notes": "Shows a table of coefficients by threshold: compare the rows of a given variable across thresholds to judge visually whether proportional odds roughly held. Marginal effects (AME/MEM) for this model are coming in a future update.",
    },

    "uns_kmeans": {
        "label": "k-means",
        "description": "Partitions the observations into k groups around k centres, recomputed until they stabilise.",
        "hypotheses": [
            "The number of groups k is chosen by you: the method does not discover it.",
            "Groups assumed to be spherical and of comparable size: k-means splits elongated or nested groups poorly.",
            "Standardised numeric variables (done automatically here): otherwise the widest variable decides alone.",
            "Sensitive to outliers: an extreme point shifts the centre of its group.",
            "Every observation is assigned to a group, even those that clearly belong to none.",
        ],
        "notes": "The classic starting point: fast, readable, directly interpretable centres. If the resulting groups overlap (low silhouette), try hierarchical clustering or DBSCAN.",
    },

    "uns_hac": {
        "label": "Hierarchical clustering (HAC)",
        "description": "Groups the observations step by step and builds a tree that you cut at the desired height.",
        "hypotheses": [
            "The dendrogram shows the whole hierarchy: the number of groups is decided afterwards, by cutting the tree.",
            "Ward's criterion assumes groups of comparable variance; the other linkages have other biases.",
            "Standardised variables (done automatically here).",
            "A merge is final: an observation grouped badly early on stays that way to the end.",
            "Costly beyond a few thousand observations: the computation covers all pairs.",
        ],
        "notes": "The dendrogram is its real contribution: it shows the nested structure of the data and lets you justify the chosen number of groups, instead of setting it in advance.",
    },

    "uns_dbscan": {
        "label": "DBSCAN (density-based clusters)",
        "description": "Forms groups where the points are dense and leaves isolated points out of any group.",
        "hypotheses": [
            "The number of groups is not fixed in advance: it follows from the neighbourhood radius and the minimum number of neighbours.",
            "Can find groups of any shape, where k-means only finds spherical ones.",
            "Forces no observation to join a group: isolated points are classified as noise.",
            "Very sensitive to the neighbourhood radius: the k-distance curve is used to choose it.",
            "Works poorly when the groups have very different densities.",
        ],
        "notes": "Useful when you suspect groups of irregular shape, or when some observations should belong to no group. Start with the k-distance curve.",
    },

    "uns_gmm": {
        "label": "Gaussian mixture (GMM)",
        "description": "Models the data as a mixture of normal distributions: each observation has a probability of belonging to each group.",
        "hypotheses": [
            "Each group is assumed to follow a multivariate normal distribution.",
            "The number of components is chosen by you, like the k of k-means.",
            "Unlike k-means, the groups can be elongated and of different sizes.",
            "The assignment is probabilistic: an observation can sit on the boundary of two groups.",
            "Needs more observations than k-means, especially with a free covariance matrix.",
        ],
        "notes": "The soft version of k-means: worth trying when the groups look elongated or of unequal sizes on the projection.",
    },

    "uns_isolation_forest": {
        "label": "Isolation Forest",
        "description": "Spots the observations that a few random splits are enough to isolate from the rest.",
        "hypotheses": [
            "Anomalies are assumed to be rare and different from the rest: that is what makes them easy to isolate.",
            "The share of anomalies is DECLARED by you: it sets the threshold, it is not discovered.",
            "No distributional assumption: the method works on non-normal data.",
            "A flagged observation can be a perfectly real rare case, not necessarily an error.",
            "Holds up well in medium dimension, and stays fast on large volumes.",
        ],
        "notes": "The reference method for a first pass: fast, no distributional assumption, and its score reads as a degree of strangeness.",
    },

    "uns_lof": {
        "label": "Local Outlier Factor (LOF)",
        "description": "Compares the density around each observation to that of its neighbours: an observation in a sparse area amid dense areas is flagged.",
        "hypotheses": [
            "Spots LOCAL anomalies: an observation that is normal in a dense region can be aberrant in a sparse one.",
            "The number of neighbours sets the scale of observation: too small, the method sees noise; too large, it smooths everything.",
            "The share of anomalies is declared by you, as for the isolation forest.",
            "Costly on large volumes: the computation covers the neighbourhoods.",
            "Does not provide a rule applicable to new observations: the score is computed on the analysed sample.",
        ],
        "notes": "Complementary to the isolation forest: where the latter looks for globally extreme points, LOF looks for locally isolated ones. Comparing the two lists is often instructive.",
    },

    "spe_kaplan_meier": {
        "label": "Kaplan-Meier (survival curve)",
        "description": "Estimates the probability of 'not yet having experienced the event' over time, and compares the groups.",
        "hypotheses": [
            "Censoring is non-informative: subjects lost to follow-up are not lost for a reason linked to their risk.",
            "Durations are measured from a common, well-defined origin (enrolment, commissioning, diagnosis).",
            "No assumption on the shape: the curve follows the data exactly, it is a non-parametric estimator.",
            "The end of the curve rests on few subjects still at risk: its confidence interval widens sharply.",
            "Comparing groups with the log-rank test loses its relevance if the curves cross.",
        ],
        "notes": "The mandatory starting point of any survival analysis: you look at the curves and the risk table BEFORE modelling anything.",
    },

    "spe_cox": {
        "label": "Cox model (proportional hazards)",
        "description": "Measures the effect of several variables on the instantaneous risk of experiencing the event, without assuming a shape for that risk.",
        "hypotheses": [
            "PROPORTIONAL hazards: the effect of each variable is constant over time. This is the central assumption, checked after fitting.",
            "No assumption on the shape of the baseline hazard: that is what makes the model flexible (semi-parametric).",
            "Linear effect of each variable on the logarithm of the hazard.",
            "About 10 observed events per estimated coefficient: below that, the estimates are unstable.",
            "Non-informative censoring, as for Kaplan-Meier.",
            "No strong multicollinearity between the explanatory variables.",
        ],
        "notes": "The coefficients are read as hazard ratios: 1.5 means an instantaneous risk 50% higher, hence an event that occurs earlier. Never present these ratios without the check of the proportional-hazards assumption.",
    },

    "spe_apriori": {
        "label": "Association rules (Apriori)",
        "description": "Looks for the items, categories or answers that recur together, and derives measured 'if… then…' rules.",
        "hypotheses": [
            "The data describes TRANSACTIONS: each row (or group of rows) gathers items present together.",
            "A rule describes a co-occurrence, never a causality, and has no privileged reading direction.",
            "The minimum support decides everything: too low, the computation explodes; too high, you only find the obvious.",
            "Confidence alone is misleading: a very frequent item yields high confidences with no information. Lift corrects this bias.",
            "Continuous numeric variables have no category to share: discretise them at the Preprocessing stage before including them.",
        ],
        "notes": "Useful well beyond the shopping basket: concurrent symptoms, simultaneous answers to a questionnaire, equipment of the same household. Always start with the transaction preview: it avoids launching a computation on all-unique items.",
    },
}


# ---------------------------------------------------------------------------
# Hyperparamètres — libellés/aides anglais, indexés par (id de modèle, nom du champ).
# ---------------------------------------------------------------------------

HP_TEXT_EN: dict[str, dict[str, dict[str, str]]] = {
    "reg_polynomial": {
        "degree": {"label": "Polynomial degree",
                   "help": "2 = parabolas, 3 = S-shaped curves. Beyond that, the model tracks the noise."},
    },
    "reg_ridge": {
        "alpha": {"label": "Regularisation strength (alpha)",
                  "help": "The larger alpha, the more the coefficients are shrunk toward zero."},
    },
    "reg_lasso": {
        "alpha": {"label": "Regularisation strength (alpha)",
                  "help": "The larger alpha, the more coefficients are set to zero."},
        "max_iter": {"label": "Maximum iterations",
                     "help": "Increase if a non-convergence warning appears."},
    },
    "reg_elastic_net": {
        "alpha": {"label": "Regularisation strength (alpha)", "help": "Overall intensity of the penalty."},
        "l1_ratio": {"label": "Share of L1 penalty (Lasso)",
                     "help": "0 = Ridge behaviour, 1 = Lasso behaviour, 0.5 = balance."},
        "max_iter": {"label": "Maximum iterations",
                     "help": "Increase if a non-convergence warning appears."},
    },
    "reg_tree": {
        "max_depth": {"label": "Maximum depth",
                      "help": "The deeper the tree, the more it tracks the data (risk of overfitting)."},
        "min_samples_leaf": {"label": "Minimum observations per leaf",
                             "help": "A larger value smooths the predictions and limits overfitting."},
    },
    "reg_random_forest": {
        "n_estimators": {"label": "Number of trees",
                         "help": "More trees = more stable but slower. Beyond ~500, the gain becomes small."},
        "max_depth": {"label": "Maximum depth of the trees", "help": "Limiting the depth regularises the forest."},
        "min_samples_leaf": {"label": "Minimum observations per leaf", "help": "A larger value smooths the predictions."},
    },
    "reg_gradient_boosting": {
        "n_estimators": {"label": "Number of trees", "help": "To be increased as the learning rate decreases."},
        "learning_rate": {"label": "Learning rate",
                          "help": "Small = cautious learning (better, but needs more trees)."},
        "max_depth": {"label": "Depth of the trees",
                      "help": "Shallow trees (2-4) almost always suffice in boosting."},
    },
    "reg_xgboost": {
        "n_estimators": {"label": "Number of trees", "help": "To be increased as the learning rate decreases."},
        "learning_rate": {"label": "Learning rate",
                          "help": "Small = cautious learning (better, but needs more trees)."},
        "max_depth": {"label": "Depth of the trees", "help": "4 to 6 suits most datasets."},
        "subsample": {"label": "Share of observations per tree",
                      "help": "Below 1, each tree sees a subsample: regularises the model."},
    },
    "reg_svr": {
        "C": {"label": "Regularisation (C)",
              "help": "Large C = the model tracks the data; small C = a smoother model."},
        "epsilon": {"label": "Tolerance margin (epsilon)",
                    "help": "Errors smaller than epsilon are ignored during learning."},
        "kernel": {"label": "Kernel", "help": "RBF captures non-linearities; linear is faster and more readable."},
    },
    "reg_mlp": {
        "hidden_layer_size": {"label": "Neurons per hidden layer",
                              "help": "More neurons = more capacity, more risk of overfitting."},
        "n_hidden_layers": {"label": "Number of hidden layers",
                            "help": "1 or 2 layers almost always suffice on tabular data."},
        "alpha": {"label": "Regularisation (alpha)",
                  "help": "L2 penalty on the weights: increase to limit overfitting."},
        "max_iter": {"label": "Maximum iterations", "help": "Increase if a non-convergence warning appears."},
    },
    "reg_tweedie": {
        "power": {"label": "Shape parameter (power)",
                  "help": "1 = count (Poisson), 2 = Gamma. In between: a mix with possible zeros."},
        "alpha": {"label": "Regularisation (alpha)",
                  "help": "Penalises large coefficients to limit overfitting (0 = none)."},
    },
    "reg_quantile": {
        "quantiles": {"label": "Quantiles (τ) to estimate",
                      "help": "Comma-separated list, between 0 and 1. Example: 0.1,0.5,0.9 (extreme deciles + median)."},
    },
    "clf_logistic": {
        "C": {"label": "Inverse of regularisation (C)",
              "help": "Large C = little regularisation (tracks the data); small C = smoother coefficients."},
        "class_weight": {"label": "Class weighting",
                         "help": "'balanced' gives more weight to the minority class, useful in case of imbalance."},
        "max_iter": {"label": "Maximum iterations", "help": "Increase in case of a non-convergence warning."},
    },
    "clf_lda": {
        "class_weight": {"label": "Class weighting",
                         "help": "'balanced' gives more weight to the minority class, useful in case of imbalance."},
    },
    "clf_naive_bayes": {
        "class_weight": {"label": "Class weighting",
                         "help": "'balanced' gives more weight to the minority class, useful in case of imbalance."},
    },
    "clf_knn": {
        "n_neighbors": {"label": "Number of neighbours (k)",
                        "help": "Small k = jagged boundary (variance); large k = smooth boundary (bias)."},
        "weights": {"label": "Neighbour weighting",
                    "help": "'distance' gives more weight to close neighbours, also useful against imbalance."},
    },
    "clf_tree": {
        "max_depth": {"label": "Maximum depth", "help": "Limiting the depth avoids overfitting."},
        "min_samples_leaf": {"label": "Minimum observations per leaf", "help": "A larger value smooths the decisions."},
        "class_weight": {"label": "Class weighting",
                         "help": "'balanced' gives more weight to the minority class, useful in case of imbalance."},
    },
    "clf_random_forest": {
        "n_estimators": {"label": "Number of trees", "help": "More trees = more stable but slower."},
        "max_depth": {"label": "Maximum depth", "help": "Limiting the depth regularises the forest."},
        "min_samples_leaf": {"label": "Minimum observations per leaf", "help": "A larger value smooths the predictions."},
        "class_weight": {"label": "Class weighting",
                         "help": "'balanced' gives more weight to the minority class, useful in case of imbalance."},
    },
    "clf_gradient_boosting": {
        "n_estimators": {"label": "Number of trees", "help": "A sequence of corrective trees."},
        "learning_rate": {"label": "Learning rate",
                          "help": "Small = slow but more robust learning (compensate with more trees)."},
        "max_depth": {"label": "Depth of the trees", "help": "Shallow trees suffice in boosting."},
        "class_weight": {"label": "Class weighting",
                         "help": "'balanced' gives more weight to the minority class, useful in case of imbalance."},
    },
    "clf_xgboost": {
        "n_estimators": {"label": "Number of trees", "help": "A sequence of corrective trees."},
        "learning_rate": {"label": "Learning rate", "help": "Small = more robust, compensate with more trees."},
        "max_depth": {"label": "Depth of the trees", "help": "Controls the complexity of each tree."},
        "subsample": {"label": "Subsampling", "help": "Fraction of rows used per tree: < 1 regularises."},
        "class_weight": {"label": "Class weighting",
                         "help": "'balanced' gives more weight to the minority class, useful in case of imbalance."},
    },
    "clf_catboost": {
        "iterations": {"label": "Number of trees (iterations)",
                       "help": "Equivalent to the number of trees of the other boosting models."},
        "learning_rate": {"label": "Learning rate", "help": "Small = more robust, compensate with more iterations."},
        "depth": {"label": "Depth of the trees",
                  "help": "CatBoost uses symmetric trees; a moderate depth usually suffices."},
        "class_weight": {"label": "Class weighting",
                         "help": "'balanced' gives more weight to the minority class, useful in case of imbalance."},
    },
    "clf_svm": {
        "C": {"label": "Regularisation (C)",
              "help": "Large C = tracks the data; small C = a smoother boundary."},
        "kernel": {"label": "Kernel", "help": "RBF captures non-linearities; linear is faster and more readable."},
        "class_weight": {"label": "Class weighting",
                         "help": "'balanced' gives more weight to the minority class, useful in case of imbalance."},
    },
    "clf_mnlogit": {
        "reference_category": {"label": "Reference category",
                               "help": "The category used as the comparison base. Default: the most frequent one. All coefficients (RRR) are interpreted relative to it."},
    },
    "uns_kmeans": {
        "n_clusters": {"label": "Number of groups (k)",
                       "help": "To be chosen with the elbow curve and the silhouette, then validated on the profiles."},
        "n_init": {"label": "Number of random starts",
                   "help": "The algorithm restarts several times from different centres and keeps the best result."},
    },
    "uns_hac": {
        "n_clusters": {"label": "Number of groups",
                       "help": "The cut height of the tree. The dendrogram shows where to cut it."},
        "linkage": {"label": "Linkage criterion",
                    "help": "'ward' minimises within-group variance (the most common). 'complete' gives compact groups, 'average' a compromise, 'single' chain-like groups."},
    },
    "uns_dbscan": {
        "eps": {"label": "Neighbourhood radius",
                "help": "Distance below which two observations are neighbours (on standardised data). The k-distance curve gives its order of magnitude."},
        "min_samples": {"label": "Minimum number of neighbours",
                        "help": "Number of neighbours required for an area to be called dense. Common rule: twice the number of variables."},
    },
    "uns_gmm": {
        "n_clusters": {"label": "Number of components",
                       "help": "Number of normal distributions in the mixture, i.e. of groups."},
        "covariance_type": {"label": "Shape of the groups",
                            "help": "'full' lets each group take its shape (the most flexible, the most demanding). 'spherical' is close to k-means."},
    },
    "uns_isolation_forest": {
        "contamination": {"label": "Expected share of anomalies",
                          "help": "0.05 = 5% of the observations will be flagged. This setting fixes the threshold: it does not discover the 'true' number of anomalies."},
        "n_estimators": {"label": "Number of trees",
                         "help": "More trees = more stable scores, slightly longer computation."},
    },
    "uns_lof": {
        "contamination": {"label": "Expected share of anomalies",
                          "help": "Fixes the flagging threshold, exactly as for the isolation forest."},
        "n_neighbors": {"label": "Number of neighbours",
                        "help": "The scale at which density is compared. 20 suits most cases."},
    },
    "spe_kaplan_meier": {
        "confidence": {"label": "Confidence level",
                       "help": "Width of the band around the curve. 0.95 is the convention."},
    },
    "spe_cox": {
        "confidence": {"label": "Confidence level",
                       "help": "Width of the intervals around the hazard ratios."},
    },
    "spe_apriori": {
        "min_support": {"label": "Minimum support",
                        "help": "Share of transactions where the itemset must appear. 0.05 = 5%."},
        "min_confidence": {"label": "Minimum confidence",
                           "help": "Probability of finding the conclusion when the condition is present."},
        "min_lift": {"label": "Minimum lift",
                     "help": "1 = independence. Below 1, the items exclude rather than attract each other."},
        "max_size": {"label": "Maximum itemset size",
                     "help": "Number of items per itemset. The computation cost grows very fast beyond 3."},
    },
}
