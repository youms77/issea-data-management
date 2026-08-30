"""Messages du module Modélisation (backend/ml_utils.py — contrôles préalables).

Préfixe : ``mdl.``. Les gabarits utilisent ``str.format`` (accolades nommées) ;
les spécificateurs de format (``{ratio:.0f}``, ``{skew:.2f}``) sont conservés
dans les gabarits, les valeurs numériques sont passées telles quelles à ``tr()``.

Le registre des modèles (labels, hypothèses, notes, hyperparamètres) n'est PAS
ici : il suit la parade « surcouche EN » dans ``backend/ml_registry_en.py``.
"""

MSG_MODELING: dict[str, dict[str, str]] = {
    "mdl.sample_size.warning": {
        "fr": "{n} observations pour {p} variables (ratio {ratio:.0f}). En dessous de 10 observations par variable, les estimations deviennent instables.",
        "en": "{n} observations for {p} variables (ratio {ratio:.0f}). Below 10 observations per variable, the estimates become unstable.",
    },
    "mdl.sample_size.ok": {
        "fr": "{n} observations d'entraînement pour {p} variables (ratio {ratio:.0f}) : suffisant.",
        "en": "{n} training observations for {p} variables (ratio {ratio:.0f}): sufficient.",
    },
    "mdl.missing.warning": {
        "fr": "Jusqu'à {max_pct:.0f} % de valeurs manquantes sur certaines variables. Elles seront imputées automatiquement (médiane / mode), mais un traitement au Prétraitement serait préférable.",
        "en": "Up to {max_pct:.0f}% missing values on some variables. They will be imputed automatically (median / mode), but handling them at the Preprocessing stage would be preferable.",
    },
    "mdl.missing.ok_some": {
        "fr": "Quelques valeurs manquantes : elles seront imputées automatiquement dans le pipeline.",
        "en": "A few missing values: they will be imputed automatically in the pipeline.",
    },
    "mdl.missing.ok_none": {
        "fr": "Aucune valeur manquante dans les variables retenues.",
        "en": "No missing values in the selected variables.",
    },
    "mdl.target_dist.count_like": {
        "fr": "La cible ressemble à un comptage (entiers positifs, peu de valeurs distinctes) : envisagez le sous-module « Comptage » (Poisson, binomiale négative) quand il sera disponible.",
        "en": "The target looks like a count (positive integers, few distinct values): consider the “Count” submodule (Poisson, negative binomial) when it becomes available.",
    },
    "mdl.target_dist.skewed": {
        "fr": "La cible est très asymétrique (asymétrie = {skew:.2f}) : envisagez le sous-module « Positive asymétrique » ou une transformation (log) au Prétraitement.",
        "en": "The target is highly skewed (skewness = {skew:.2f}): consider the “Skewed positive” submodule or a (log) transformation at the Preprocessing stage.",
    },
    "mdl.target_dist.ok": {
        "fr": "Distribution de la cible sans anomalie majeure (asymétrie = {skew:.2f}).",
        "en": "Target distribution with no major anomaly (skewness = {skew:.2f}).",
    },
    "mdl.vif.ok": {
        "fr": "Pas de multicolinéarité préoccupante entre les explicatives numériques.",
        "en": "No concerning multicollinearity between the numeric explanatory variables.",
    },
    "mdl.vif.high": {
        "fr": "VIF > 10 sur au moins une variable : multicolinéarité forte. Les coefficients d'un modèle linéaire deviennent instables ; Ridge ou Elastic Net y sont robustes.",
        "en": "VIF > 10 on at least one variable: strong multicollinearity. The coefficients of a linear model become unstable; Ridge or Elastic Net are robust to it.",
    },
    "mdl.vif.moderate": {
        "fr": "VIF entre 5 et 10 sur certaines variables : multicolinéarité à surveiller.",
        "en": "VIF between 5 and 10 on some variables: multicollinearity to keep an eye on.",
    },
    "mdl.vif.failed": {
        "fr": "Le VIF n'a pas pu être calculé sur ces données (variables insuffisantes ou dégénérées).",
        "en": "The VIF could not be computed on this data (insufficient or degenerate variables).",
    },
    "mdl.vif.not_applicable": {
        "fr": "Moins de deux explicatives numériques : le VIF ne s'applique pas.",
        "en": "Fewer than two numeric explanatory variables: the VIF does not apply.",
    },
    "mdl.nzv.warning": {
        "fr": "Certaines variables sont quasi constantes : elles n'apportent presque aucune information et peuvent être retirées.",
        "en": "Some variables are near-constant: they carry almost no information and can be removed.",
    },
    "mdl.nzv.ok": {
        "fr": "Aucune variable quasi constante parmi les explicatives.",
        "en": "No near-constant variable among the explanatory variables.",
    },
    "mdl.unknown_model": {
        "fr": "Modèle inconnu : {model_id}",
        "en": "Unknown model: {model_id}",
    },

    # ------------------------------------------------------------------
    #  Comparaison & réglage (ml_compare.py)
    # ------------------------------------------------------------------
    "mdl.cmp.baseline_note": {
        "fr": "La dernière ligne est le modèle de référence (baseline) : un modèle simple réentraîné sur les mêmes blocs de validation à chaque entraînement. Un modèle qui ne le dépasse pas nettement ne justifie pas sa complexité.",
        "en": "The last row is the reference model (baseline): a simple model retrained on the same validation folds at every training run. A model that does not clearly beat it does not justify its complexity.",
    },
    "mdl.cmp.select_at_least_one": {
        "fr": "Sélectionnez au moins un modèle à comparer.",
        "en": "Select at least one model to compare.",
    },
    "mdl.cmp.run_gone": {
        "fr": "Un des modèles sélectionnés n'existe plus dans cette session.",
        "en": "One of the selected models no longer exists in this session.",
    },
    "mdl.cmp.different_targets": {
        "fr": "Ces modèles ne prédisent pas la même variable cible ({targets}) : leurs métriques ne sont pas comparables.",
        "en": "These models do not predict the same target variable ({targets}): their metrics are not comparable.",
    },
    "mdl.cmp.different_families": {
        "fr": "Ces modèles n'appartiennent pas à la même famille ({names}) : ils ne se mesurent pas avec les mêmes métriques. Comparez-les famille par famille.",
        "en": "These models do not belong to the same family ({names}): they are not measured with the same metrics. Compare them family by family.",
    },
    "mdl.cmp.warn_folds": {
        "fr": "Ces modèles n'ont pas été validés sur le même nombre de blocs ({folds}) : les écarts observés tiennent en partie au découpage, pas seulement aux modèles. Réentraînez-les avec le même nombre de blocs pour une comparaison stricte.",
        "en": "These models were not validated on the same number of folds ({folds}): the observed differences are partly due to the split, not only to the models. Retrain them with the same number of folds for a strict comparison.",
    },
    "mdl.cmp.warn_baselines": {
        "fr": "Les modèles comparés n'ont pas tous la même référence : la baseline affichée est celle du modèle le plus récent.",
        "en": "The compared models do not all share the same reference: the baseline shown is that of the most recent model.",
    },
    "mdl.cmp.warn_no_frozen": {
        "fr": "Aucun de ces modèles n'a encore été mesuré sur le jeu de test : la comparaison porte uniquement sur la validation croisée, ce qui est la bonne façon de procéder à ce stade.",
        "en": "None of these models has been measured on the test set yet: the comparison is based on cross-validation only, which is the right way to proceed at this stage.",
    },
    "mdl.cmp.note": {
        "fr": "Toutes les valeurs proviennent de la validation croisée sur le jeu d'entraînement. Le jeu de test n'intervient qu'une seule fois, à la toute fin, sur le modèle retenu.",
        "en": "All values come from cross-validation on the training set. The test set is used only once, at the very end, on the chosen model.",
    },
    "mdl.tune.model_unavailable": {
        "fr": "Le modèle « {label} » n'est pas encore disponible.",
        "en": "The model “{label}” is not available yet.",
    },
    "mdl.tune.econometric": {
        "fr": "« {label} » est un modèle économétrique : ses coefficients sont estimés par maximum de vraisemblance, il n'y a pas d'hyperparamètre à régler par validation croisée. Comparez-le aux autres modèles plutôt que de le régler.",
        "en": "“{label}” is an econometric model: its coefficients are estimated by maximum likelihood, there is no hyperparameter to tune by cross-validation. Compare it to the other models rather than tuning it.",
    },
    "mdl.tune.family_specific": {
        "fr": "« {label} » suit un chemin d'entraînement spécifique à sa famille : le réglage automatique n'est pas proposé pour ce modèle.",
        "en": "“{label}” follows a training path specific to its family: automatic tuning is not offered for this model.",
    },
    "mdl.tune.no_hyperparams": {
        "fr": "« {label} » n'a aucun hyperparamètre à régler : ses résultats ne dépendent que des données et du découpage.",
        "en": "“{label}” has no hyperparameter to tune: its results depend only on the data and the split.",
    },
    "mdl.tune.no_param_space": {
        "fr": "Aucun hyperparamètre à explorer pour ce modèle avec les bornes du registre.",
        "en": "No hyperparameter to explore for this model within the registry bounds.",
    },
    "mdl.tune.unknown_search": {
        "fr": "Type de recherche inconnu : utilisez « grid » ou « random ».",
        "en": "Unknown search type: use “grid” or “random”.",
    },
    "mdl.tune.folds_range": {
        "fr": "Le nombre de blocs de validation croisée doit être entre 3 et 10.",
        "en": "The number of cross-validation folds must be between 3 and 10.",
    },
    "mdl.tune.grid_over_limit": {
        "fr": "La recherche exhaustive demanderait {n_grid} combinaisons × {folds} blocs = {total} ajustements, au-delà de la limite de {limit}. Choisissez la recherche aléatoire, ou réduisez le nombre de blocs.",
        "en": "An exhaustive search would require {n_grid} combinations × {folds} folds = {total} fits, above the limit of {limit}. Choose random search, or reduce the number of folds.",
    },
    "mdl.tune.random_over_limit": {
        "fr": "{n} essais × {folds} blocs = {total} ajustements, au-delà de la limite de {limit}. Réduisez le nombre d'essais ou de blocs.",
        "en": "{n} trials × {folds} folds = {total} fits, above the limit of {limit}. Reduce the number of trials or folds.",
    },
    "mdl.tune.too_costly": {
        "fr": "Recherche trop coûteuse : {total} ajustements, au-delà de la limite de {limit}. Réduisez le nombre d'essais ou de blocs, ou passez en recherche aléatoire.",
        "en": "Search too costly: {total} fits, above the limit of {limit}. Reduce the number of trials or folds, or switch to random search.",
    },
    "mdl.tune.estimate_msg": {
        "fr": "{n} combinaison(s) seront essayées, chacune validée sur {folds} blocs, soit {total} ajustements. La recherche se fait uniquement sur le jeu d'entraînement : le jeu de test reste intact.",
        "en": "{n} combination(s) will be tried, each validated on {folds} folds, i.e. {total} fits. The search runs only on the training set: the test set stays intact.",
    },
    "mdl.tune.task_mismatch": {
        "fr": "Ce modèle ne correspond pas au type de problème configuré à l'étape 1.",
        "en": "This model does not match the problem type configured at step 1.",
    },
    "mdl.tune.too_few_obs": {
        "fr": "Trop peu d'observations d'entraînement valides pour une recherche fiable.",
        "en": "Too few valid training observations for a reliable search.",
    },
    "mdl.tune.rare_class_folds": {
        "fr": "La classe la plus rare ne compte que {n} observation(s) d'entraînement : impossible de stratifier {folds} blocs. Réduisez le nombre de blocs.",
        "en": "The rarest class has only {n} training observation(s): {folds} stratified folds are not possible. Reduce the number of folds.",
    },
    "mdl.tune.scoring_auc": {"fr": "AUC (ROC)", "en": "AUC (ROC)"},
    "mdl.tune.scoring_f1_macro": {"fr": "F1 macro", "en": "Macro F1"},
    "mdl.tune.scoring_rmse": {"fr": "RMSE", "en": "RMSE"},
    "mdl.tune.search_failed": {
        "fr": "La recherche a échoué ({error}). Essayez avec moins d'essais, un autre modèle, ou vérifiez les variables retenues à l'étape 1.",
        "en": "The search failed ({error}). Try with fewer trials, another model, or check the variables selected at step 1.",
    },
    "mdl.tune.no_combination": {
        "fr": "Aucune combinaison n'a pu être évaluée : les réglages explorés ne conviennent pas à ces données. Essayez un autre modèle ou revoyez les variables de l'étape 1.",
        "en": "No combination could be evaluated: the explored settings do not suit this data. Try another model or review the variables from step 1.",
    },
    "mdl.tune.preset_tuned": {"fr": "réglé", "en": "tuned"},
    "mdl.tune.search_grid": {
        "fr": "recherche exhaustive (grille)",
        "en": "exhaustive search (grid)",
    },
    "mdl.tune.search_random": {"fr": "recherche aléatoire", "en": "random search"},
    "mdl.tune.result_msg": {
        "fr": "Meilleurs réglages retenus par {search} sur {n} combinaison(s), évaluées en validation croisée à {folds} blocs sur le jeu d'entraînement. Le modèle réglé a ensuite été entraîné normalement : il apparaît dans la liste, à côté des autres, avec sa propre baseline. Le jeu de test n'a pas été touché.",
        "en": "Best settings selected by {search} over {n} combination(s), evaluated by {folds}-fold cross-validation on the training set. The tuned model was then trained normally: it appears in the list, alongside the others, with its own baseline. The test set was not touched.",
    },
    "mdl.tune.no_param_to_explore": {
        "fr": "Aucun hyperparamètre à explorer pour ce modèle avec les bornes du registre.",
        "en": "No hyperparameter to explore for this model within the registry bounds.",
    },
    "mdl.run.not_found": {
        "fr": "Modèle entraîné introuvable pour cette session.",
        "en": "Trained model not found for this session.",
    },
    "mdl.run.this_model": {"fr": "ce modèle", "en": "this model"},
    "mdl.run.deleted_msg": {
        "fr": "« {label} » a été retiré de la liste. Les autres modèles ne sont pas affectés.",
        "en": "“{label}” has been removed from the list. The other models are not affected.",
    },

    # ------------------------------------------------------------------
    #  Classification (ml_classification.py)
    # ------------------------------------------------------------------
    "mdl.intercept": {"fr": "(constante)", "en": "(constant)"},
    "mdl.status.ok": {"fr": "OK", "en": "OK"},
    "mdl.status.warning": {"fr": "Attention", "en": "Warning"},
    "mdl.status.error": {"fr": "Problème", "en": "Problem"},
    "mdl.feature_type.numeric": {"fr": "numérique", "en": "numeric"},
    "mdl.feature_type.categorical": {"fr": "catégorielle", "en": "categorical"},

    "mdl.clf.metrics_note_binary": {
        "fr": "Les métriques sont présentées de la plus robuste à la plus fragile. Sur des classes déséquilibrées, privilégiez l'AUC-PR, le F1 et la balanced accuracy ; l'accuracy seule est trompeuse (un modèle naïf peut l'atteindre en prédisant toujours la classe majoritaire). Le Brier et la log-loss mesurent la qualité des probabilités (plus petit = mieux).",
        "en": "The metrics are shown from the most robust to the most fragile. On imbalanced classes, favour AUC-PR, F1 and balanced accuracy; accuracy alone is misleading (a naive model can reach it by always predicting the majority class). Brier and log-loss measure the quality of the probabilities (lower is better).",
    },
    "mdl.clf.metrics_note_multi": {
        "fr": "Privilégiez le F1 macro (moyenne non pondérée sur les classes) et la balanced accuracy, surtout si les classes sont déséquilibrées. La log-loss mesure la qualité des probabilités (plus petit = mieux). L'accuracy seule peut masquer une classe minoritaire mal prédite.",
        "en": "Favour macro F1 (unweighted mean across classes) and balanced accuracy, especially if the classes are imbalanced. Log-loss measures the quality of the probabilities (lower is better). Accuracy alone can hide a poorly-predicted minority class.",
    },
    "mdl.clf.imbalance_hierarchy": {
        "fr": "Classes déséquilibrées. Corrigez dans cet ordre (du moins invasif au plus invasif) : 1) ajustez le SEUIL de décision après entraînement (carte « Seuil de décision » des diagnostics) ; 2) passez le paramètre « Pondération des classes » à « équilibré » ; 3) le rééchantillonnage (type SMOTE) est un dernier recours, non proposé ici, car il impose de recalibrer les probabilités ensuite.",
        "en": "Imbalanced classes. Address these in order (from least to most invasive): 1) adjust the decision THRESHOLD after training (the “Decision threshold” card in the diagnostics); 2) set the “Class weighting” parameter to “balanced”; 3) resampling (e.g. SMOTE) is a last resort, not offered here, as it then requires recalibrating the probabilities.",
    },

    # -- HTTPException (classification) --
    "mdl.clf.ref_absent": {
        "fr": "La catégorie de référence « {ref} » est absente des données d'entraînement.",
        "en": "The reference category “{ref}” is absent from the training data.",
    },
    "mdl.clf.order_missing": {
        "fr": "Modalités absentes de l'ordre fourni : {names}",
        "en": "Categories missing from the provided order: {names}",
    },
    "mdl.clf.xgboost_missing": {
        "fr": "Le paquet « xgboost » n'est pas installé sur le serveur. Installez-le (pip install xgboost) puis relancez le backend.",
        "en": "The “xgboost” package is not installed on the server. Install it (pip install xgboost) then restart the backend.",
    },
    "mdl.clf.catboost_missing": {
        "fr": "Le paquet « catboost » n'est pas installé sur le serveur. Installez-le (pip install catboost) puis relancez le backend.",
        "en": "The “catboost” package is not installed on the server. Install it (pip install catboost) then restart the backend.",
    },
    "mdl.clf.unknown_classifier": {
        "fr": "Classifieur inconnu ou non branché : {model_id}",
        "en": "Unknown or unwired classifier: {model_id}",
    },
    "mdl.clf.rare_class_folds": {
        "fr": "La classe la plus rare ne compte que {n} observation(s) d'entraînement : impossible de stratifier {folds} blocs. Réduisez le nombre de blocs ou revoyez la cible.",
        "en": "The rarest class has only {n} training observation(s): {folds} stratified folds are not possible. Reduce the number of folds or review the target.",
    },
    "mdl.clf.binary_needs_2": {
        "fr": "Le sous-module Binaire attend une cible à exactement 2 modalités (ici : {n}). Utilisez le sous-module Multinomiale ou Ordinale.",
        "en": "The Binary submodule expects a target with exactly 2 categories (here: {n}). Use the Multinomial or Ordinal submodule.",
    },
    "mdl.clf.needs_3plus": {
        "fr": "Ce sous-module attend une cible à 3 modalités ou plus. Pour 2 modalités, utilisez le sous-module Binaire.",
        "en": "This submodule expects a target with 3 or more categories. For 2 categories, use the Binary submodule.",
    },
    "mdl.clf.mnlogit_needs_3plus": {
        "fr": "Le logit multinomial requiert une cible à 3 modalités ou plus.",
        "en": "The multinomial logit requires a target with 3 or more categories.",
    },
    "mdl.clf.ologit_needs_order": {
        "fr": "Le logit ordonné requiert l'ordre des modalités, à fournir à l'étape 1 (préparation des données).",
        "en": "The ordered logit requires the category order, to be provided at step 1 (data preparation).",
    },
    "mdl.clf.gologit_needs_order": {
        "fr": "Le logit ordinal généralisé requiert l'ordre des modalités, à fournir à l'étape 1 (préparation des données).",
        "en": "The generalised ordinal logit requires the category order, to be provided at step 1 (data preparation).",
    },
    "mdl.clf.too_few_obs_cv": {
        "fr": "Trop peu d'observations d'entraînement valides pour une validation croisée fiable.",
        "en": "Too few valid training observations for a reliable cross-validation.",
    },

    # -- Résumés économétriques --
    "mdl.clf.summary.logit": {
        "fr": "Modèle estimé pour P(cible = « {positive} »). Un odds ratio > 1 augmente la cote de « {positive} », < 1 la diminue. Le pseudo-R² de McFadden se lit sur sa propre échelle (0,2 à 0,4 = bon ajustement) : il ne se compare pas au R² d'une régression linéaire.",
        "en": "Model estimated for P(target = “{positive}”). An odds ratio > 1 raises the odds of “{positive}”, < 1 lowers them. McFadden's pseudo-R² is read on its own scale (0.2 to 0.4 = good fit): it is not comparable to the R² of a linear regression.",
    },
    "mdl.clf.summary.mnlogit": {
        "fr": "Catégorie de référence : « {reference} ». Chaque coefficient s'interprète sur le log-odds de la modalité RELATIVEMENT à « {reference} », jamais comme un effet direct sur la probabilité. Le RRR = exp(coefficient) est le multiplicateur du risque relatif : RRR > 1 augmente la probabilité relative de la modalité par rapport à la référence.",
        "en": "Reference category: “{reference}”. Each coefficient is interpreted on the log-odds of the category RELATIVE to “{reference}”, never as a direct effect on the probability. The RRR = exp(coefficient) is the relative-risk multiplier: RRR > 1 raises the relative probability of the category compared to the reference.",
    },
    "mdl.clf.summary.ologit": {
        "fr": "Un odds ratio > 1 pousse la cible vers les modalités HAUTES de l'ordre choisi ({order}), < 1 vers les basses, sous l'hypothèse des cotes proportionnelles (mêmes pentes pour tous les seuils), à vérifier avec le test de Brant.",
        "en": "An odds ratio > 1 pushes the target towards the HIGH categories of the chosen order ({order}), < 1 towards the low ones, under the proportional-odds assumption (same slopes for all thresholds), to be checked with the Brant test.",
    },
    "mdl.clf.summary.gologit": {
        "fr": "Un modèle logistique séparé est estimé à chaque seuil, sans imposer les cotes proportionnelles : chaque variable peut donc avoir un coefficient différent selon le seuil. Comparez les lignes d'une même variable entre seuils : si elles sont proches, l'hypothèse des cotes proportionnelles tenait à peu près pour cette variable ; si elles diffèrent nettement (ou changent de signe), le logit ordonné classique la modéliserait mal. Les probabilités cumulées sont, par construction, forcées à rester croissantes d'un seuil à l'autre.",
        "en": "A separate logistic model is estimated at each threshold, without imposing proportional odds: each variable can therefore have a different coefficient depending on the threshold. Compare the rows of a given variable across thresholds: if they are close, the proportional-odds assumption roughly held for that variable; if they differ markedly (or change sign), the classic ordered logit would model it poorly. The cumulative probabilities are, by construction, forced to stay increasing from one threshold to the next.",
    },
    "mdl.clf.threshold_default": {"fr": "défaut (0,5)", "en": "default (0.5)"},
    "mdl.clf.threshold_validation": {"fr": "choisi sur la validation", "en": "chosen on validation"},

    # -- Prechecks classification --
    "mdl.clf.pc.small_classes": {
        "fr": "Classes avec moins de 30 observations d'entraînement : {names}. Les estimations sur ces classes seront fragiles.",
        "en": "Classes with fewer than 30 training observations: {names}. Estimates for these classes will be fragile.",
    },
    "mdl.clf.pc.imbalance": {
        "fr": "Déséquilibre marqué (ratio majoritaire/minoritaire = {ratio}). {hierarchy}",
        "en": "Marked imbalance (majority/minority ratio = {ratio}). {hierarchy}",
    },
    "mdl.clf.pc.counts_ok": {
        "fr": "Effectifs par classe suffisants et équilibre acceptable (ratio = {ratio}).",
        "en": "Sufficient counts per class and acceptable balance (ratio = {ratio}).",
    },
    "mdl.clf.pc.sep_numeric_detail": {
        "fr": "les deux classes ne se recouvrent pas du tout sur cette variable",
        "en": "the two classes do not overlap at all on this variable",
    },
    "mdl.clf.pc.sep_categorical_detail": {
        "fr": "chaque modalité correspond à une seule classe de la cible",
        "en": "each category maps to a single class of the target",
    },
    "mdl.clf.pc.separation_warn": {
        "fr": "Séparation parfaite possible : {names}. Une variable qui prédit parfaitement la classe est souvent le signe d'une FUITE d'information (variable construite à partir de la cible, ou connue seulement après coup). Vérifiez sa définition avant de l'utiliser : un modèle parfait grâce à une fuite ne prédit rien en conditions réelles, et le logit peut ne pas converger.",
        "en": "Possible perfect separation: {names}. A variable that predicts the class perfectly is often a sign of information LEAKAGE (a variable built from the target, or known only after the fact). Check its definition before using it: a model that is perfect thanks to a leak predicts nothing in real conditions, and the logit may fail to converge.",
    },
    "mdl.clf.pc.separation_ok": {
        "fr": "Aucune variable ne semble prédire parfaitement la classe à elle seule.",
        "en": "No variable seems to predict the class perfectly on its own.",
    },

    # -- Diagnostics classification --
    "mdl.clf.diag.confusion_binary": {
        "fr": "Matrice de confusion au seuil {threshold} (classe positive : « {positive} »). Lignes = classes réelles, colonnes = classes prédites. La diagonale porte les bonnes prédictions ; hors diagonale, les faux positifs et faux négatifs, dont les coûts respectifs guident le choix du seuil.",
        "en": "Confusion matrix at threshold {threshold} (positive class: “{positive}”). Rows = actual classes, columns = predicted classes. The diagonal holds the correct predictions; off the diagonal, the false positives and false negatives, whose respective costs guide the choice of threshold.",
    },
    "mdl.clf.diag.roc": {
        "fr": "Courbe ROC : taux de vrais positifs contre taux de faux positifs pour tous les seuils. AUC = {auc} (0,5 = hasard, 1 = parfait). Le point de Youden maximise sensibilité + spécificité − 1 : un bon seuil de départ quand les deux erreurs coûtent pareil.",
        "en": "ROC curve: true positive rate against false positive rate for all thresholds. AUC = {auc} (0.5 = chance, 1 = perfect). The Youden point maximises sensitivity + specificity − 1: a good starting threshold when both errors cost the same.",
    },
    "mdl.clf.diag.pr": {
        "fr": "Courbe précision-rappel (AUC-PR = {auc}). Plus informative que la ROC quand la classe « {positive} » est rare : elle montre le compromis entre attraper les vrais cas (rappel) et éviter les fausses alertes (précision).",
        "en": "Precision-recall curve (AUC-PR = {auc}). More informative than the ROC when the class “{positive}” is rare: it shows the trade-off between catching the true cases (recall) and avoiding false alarms (precision).",
    },
    "mdl.clf.diag.calibration": {
        "fr": "Calibration : probabilité prédite (déciles) contre fréquence observée. Des points proches de la diagonale = probabilités fiables. Score de Brier = {brier} (plus petit = mieux).",
        "en": "Calibration: predicted probability (deciles) against observed frequency. Points close to the diagonal = reliable probabilities. Brier score = {brier} (lower is better).",
    },
    "mdl.clf.diag.proba_dist": {
        "fr": "Distribution des probabilités prédites, séparée par classe réelle. Deux bosses bien séparées = classes discernables ; un fort recouvrement = le seuil ne pourra pas tout résoudre.",
        "en": "Distribution of the predicted probabilities, split by actual class. Two well-separated humps = distinguishable classes; heavy overlap = the threshold cannot resolve everything.",
    },
    "mdl.clf.diag.threshold_table": {
        "fr": "Pour chaque seuil : précision, rappel, F1 et indice de Youden, calculés sur la VALIDATION (jamais le test). Abaisser le seuil attrape plus de positifs mais multiplie les fausses alertes.",
        "en": "For each threshold: precision, recall, F1 and Youden index, computed on VALIDATION (never the test). Lowering the threshold catches more positives but multiplies false alarms.",
    },
    "mdl.clf.diag.confusion_multi": {
        "fr": "Matrice de confusion K×K (validation) : lignes = classes réelles, colonnes = classes prédites (au maximum de probabilité). Repérez les paires de classes souvent confondues : c'est là que le modèle manque d'information discriminante.",
        "en": "K×K confusion matrix (validation): rows = actual classes, columns = predicted classes (at the maximum probability). Spot the pairs of classes that are often confused: that is where the model lacks discriminating information.",
    },
    "mdl.clf.diag.class_predictions": {
        "fr": "Effectifs prédits contre effectifs réels par classe : un déficit systématique sur une classe signale qu'elle est « absorbée » par les autres.",
        "en": "Predicted vs actual counts per class: a systematic deficit on a class signals that it is being “absorbed” by the others.",
    },
    "mdl.clf.diag.roc_ovr": {
        "fr": "Courbes ROC un-contre-tous : chaque classe contre toutes les autres, avec son AUC et son seuil de Youden propre. Une classe à faible AUC est mal séparée du reste.",
        "en": "One-vs-rest ROC curves: each class against all the others, with its own AUC and Youden threshold. A class with low AUC is poorly separated from the rest.",
    },

    # -- Seuil de décision --
    "mdl.clf.threshold.binary_only": {
        "fr": "Le seuil de décision ne s'applique qu'à la classification binaire.",
        "en": "The decision threshold only applies to binary classification.",
    },
    "mdl.clf.threshold.locked": {
        "fr": "Ce modèle est figé (déjà évalué sur le jeu de test) : son seuil est verrouillé. On ne règle jamais le seuil après avoir vu le test : entraînez un nouveau modèle.",
        "en": "This model is frozen (already evaluated on the test set): its threshold is locked. You never tune the threshold after seeing the test: train a new model.",
    },
    "mdl.clf.threshold.range": {
        "fr": "Le seuil doit être strictement compris entre 0 et 1.",
        "en": "The threshold must be strictly between 0 and 1.",
    },
    "mdl.clf.threshold.set_msg": {
        "fr": "Seuil de décision fixé à {threshold} (réglé sur la validation, jamais sur le test).",
        "en": "Decision threshold set to {threshold} (tuned on validation, never on the test).",
    },

    # -- Effets marginaux --
    "mdl.clf.me.wrong_model": {
        "fr": "Les effets marginaux sont disponibles pour le logit multinomial et le logit ordonné.",
        "en": "Marginal effects are available for the multinomial logit and the ordered logit.",
    },
    "mdl.clf.me.bad_at": {
        "fr": "Le paramètre « at » doit valoir « mean » (MEM) ou « average » (AME).",
        "en": "The “at” parameter must be “mean” (MEM) or “average” (AME).",
    },
    "mdl.clf.me.kind_ame": {"fr": "AME (effets marginaux moyens)", "en": "AME (average marginal effects)"},
    "mdl.clf.me.kind_mem": {"fr": "MEM (effets marginaux au point moyen)", "en": "MEM (marginal effects at the mean)"},
    "mdl.clf.me.coherence": {
        "fr": "Contrôle de cohérence : pour chaque variable, la somme des effets sur toutes les modalités doit être ≈ 0 (les probabilités somment à 1). {verdict}",
        "en": "Consistency check: for each variable, the sum of the effects over all categories must be ≈ 0 (the probabilities sum to 1). {verdict}",
    },
    "mdl.clf.me.coherence_ok": {"fr": "Vérifié.", "en": "Verified."},
    "mdl.clf.me.coherence_gap": {
        "fr": "Écart détecté : résultats à prendre avec prudence.",
        "en": "Gap detected: treat the results with caution.",
    },
    "mdl.clf.me.reading": {
        "fr": "Lecture : « une hausse d'une unité de X modifie P(Y = k) de [effet en points de pourcentage], toutes choses égales par ailleurs ». Pour une indicatrice issue d'une variable catégorielle, l'effet se lit par rapport à la modalité omise. À la différence des coefficients, les effets marginaux se lisent DIRECTEMENT en probabilité, pour chaque modalité de la cible.",
        "en": "Reading: “a one-unit increase in X changes P(Y = k) by [effect in percentage points], all else equal”. For an indicator derived from a categorical variable, the effect is read relative to the omitted category. Unlike the coefficients, marginal effects are read DIRECTLY as probabilities, for each category of the target.",
    },

    # -- Test d'IIA de Hausman --
    "mdl.clf.iia.wrong_model": {
        "fr": "Le test d'IIA de Hausman s'applique au logit multinomial.",
        "en": "The Hausman IIA test applies to the multinomial logit.",
    },
    "mdl.clf.iia.cannot_drop_ref": {
        "fr": "On ne peut pas retirer la catégorie de référence « {reference} ». Testez les autres modalités (ou changez de référence et réentraînez).",
        "en": "The reference category “{reference}” cannot be removed. Test the other categories (or change the reference and retrain).",
    },
    "mdl.clf.iia.unknown_category": {
        "fr": "Modalité inconnue : « {dropped} ». Modalités : {classes}",
        "en": "Unknown category: “{dropped}”. Categories: {classes}",
    },
    "mdl.clf.iia.note_small": {
        "fr": " (avec 3 modalités, retirer une catégorie laisse un logit binaire : le test reste calculable mais peu de coefficients sont comparés).",
        "en": " (with 3 categories, removing one leaves a binary logit: the test is still computable but few coefficients are compared).",
    },
    "mdl.clf.iia.verdict_negative": {
        "fr": "Statistique de Hausman négative : cela peut arriver (la différence des matrices de covariance n'est pas définie positive) et suggère généralement que l'IIA n'est PAS rejetée.",
        "en": "Negative Hausman statistic: this can happen (the difference of the covariance matrices is not positive definite) and generally suggests that IIA is NOT rejected.",
    },
    "mdl.clf.iia.verdict_not_rejected": {
        "fr": "p = {p} > 0,05 : on ne rejette pas l'hypothèse d'IIA. Les rapports de probabilités entre modalités semblent insensibles au retrait de cette alternative. Le logit multinomial paraît approprié.",
        "en": "p = {p} > 0.05: the IIA assumption is not rejected. The probability ratios between categories seem insensitive to removing this alternative. The multinomial logit appears appropriate.",
    },
    "mdl.clf.iia.verdict_rejected": {
        "fr": "p = {p} ≤ 0,05 : l'hypothèse d'IIA est rejetée pour cette modalité. Les alternatives ne semblent pas indépendantes. Envisagez un autre modèle (probit multinomial, logit emboîté) et interprétez le logit multinomial avec prudence.",
        "en": "p = {p} ≤ 0.05: the IIA assumption is rejected for this category. The alternatives do not seem independent. Consider another model (multinomial probit, nested logit) and interpret the multinomial logit with caution.",
    },
    "mdl.clf.iia.message": {
        "fr": "Test d'IIA de Hausman : on réestime le modèle sans la modalité « {dropped} » et l'on compare les coefficients communs : H = (b_r − b_f)' [V_r − V_f]⁻¹ (b_r − b_f) (pseudo-inverse utilisée{pd_note}). {verdict}{note_small} Recommandation : testez chaque modalité tour à tour.",
        "en": "Hausman IIA test: the model is re-estimated without the category “{dropped}” and the shared coefficients are compared: H = (b_r − b_f)' [V_r − V_f]⁻¹ (b_r − b_f) (pseudo-inverse used{pd_note}). {verdict}{note_small} Recommendation: test each category in turn.",
    },
    "mdl.clf.iia.pd_note": {
        "fr": ", la différence de covariances n'étant pas définie positive",
        "en": ", as the covariance difference is not positive definite",
    },

    # -- Test de Brant --
    "mdl.clf.brant.wrong_model": {
        "fr": "Le test de Brant s'applique au logit ordonné.",
        "en": "The Brant test applies to the ordered logit.",
    },
    "mdl.clf.brant.needs_3": {
        "fr": "Le test de Brant requiert au moins 3 modalités ordonnées.",
        "en": "The Brant test requires at least 3 ordered categories.",
    },
    "mdl.clf.brant.degenerate_cut": {
        "fr": "Une des découpes cumulées ne contient qu'une seule classe : le test de Brant ne peut pas être calculé (effectifs insuffisants sur une modalité extrême).",
        "en": "One of the cumulative splits contains only a single class: the Brant test cannot be computed (insufficient counts on an extreme category).",
    },
    "mdl.clf.brant.verdict_not_rejected": {
        "fr": "p = {p} > 0,05 : l'hypothèse des pentes parallèles (cotes proportionnelles) n'est pas rejetée : le logit ordonné paraît approprié pour ces données.",
        "en": "p = {p} > 0.05: the parallel-slopes (proportional-odds) assumption is not rejected: the ordered logit appears appropriate for this data.",
    },
    "mdl.clf.brant.verdict_rejected": {
        "fr": "p = {p} ≤ 0,05 : l'hypothèse des cotes proportionnelles est douteuse : au moins une variable n'a pas le même effet sur tous les seuils. En repli, le logit MULTINOMIAL (qui ne suppose aucun ordre) est une alternative raisonnable ; regardez les p-values par variable pour identifier les responsables.",
        "en": "p = {p} ≤ 0.05: the proportional-odds assumption is doubtful: at least one variable does not have the same effect across all thresholds. As a fallback, the MULTINOMIAL logit (which assumes no order) is a reasonable alternative; look at the per-variable p-values to identify the culprits.",
    },
    "mdl.clf.brant.message": {
        "fr": "Test de Brant : on estime K−1 régressions logistiques binaires cumulées (Y au-delà de chaque seuil) et l'on teste, par une statistique de Wald, que chaque variable a le MÊME coefficient dans toutes les équations. {verdict}",
        "en": "Brant test: K−1 cumulative binary logistic regressions are estimated (Y beyond each threshold) and a Wald statistic tests that each variable has the SAME coefficient in every equation. {verdict}",
    },

    # -- Évaluation test / prédiction --
    "mdl.clf.eval.already_frozen": {
        "fr": "Ce modèle est déjà figé : il a été évalué sur le jeu de test. Pour continuer à expérimenter, entraînez un nouveau modèle (on n'optimise jamais sur le test).",
        "en": "This model is already frozen: it has been evaluated on the test set. To keep experimenting, train a new model (you never optimise on the test).",
    },
    "mdl.clf.eval.empty_test": {
        "fr": "Le jeu de test ne contient aucune observation valide.",
        "en": "The test set contains no valid observations.",
    },
    "mdl.clf.predict.missing_columns": {
        "fr": "Colonnes manquantes dans les données à prédire : {names}",
        "en": "Missing columns in the data to predict: {names}",
    },
    "mdl.eval.frozen_msg": {
        "fr": "Modèle figé : le jeu de test a été utilisé une seule fois. Pour continuer à expérimenter, entraînez un nouveau modèle.",
        "en": "Model frozen: the test set was used once. To keep experimenting, train a new model.",
    },

    # ------------------------------------------------------------------
    #  Régression — chemin d'entraînement générique (ml_utils.py)
    # ------------------------------------------------------------------
    "mdl.reg.task_mismatch": {
        "fr": "Ce modèle ne correspond pas au type de problème configuré à l'étape 1.",
        "en": "This model does not match the problem type configured at step 1.",
    },
    "mdl.reg.model_unavailable": {
        "fr": "Le modèle « {label} » n'est pas encore disponible.",
        "en": "The model “{label}” is not available yet.",
    },
    "mdl.reg.too_few_obs_cv": {
        "fr": "Trop peu d'observations d'entraînement valides pour une validation croisée fiable.",
        "en": "Too few valid training observations for a reliable cross-validation.",
    },
    "mdl.reg.already_frozen": {
        "fr": "Ce modèle est déjà figé : il a été évalué sur le jeu de test. Pour continuer à expérimenter, entraînez un nouveau modèle (on n'optimise jamais sur le test).",
        "en": "This model is already frozen: it has been evaluated on the test set. To keep experimenting, train a new model (you never optimise on the test).",
    },
    "mdl.reg.empty_test": {
        "fr": "Le jeu de test ne contient aucune observation valide.",
        "en": "The test set contains no valid observations.",
    },
    "mdl.reg.missing_columns": {
        "fr": "Colonnes manquantes dans les données à prédire : {names}",
        "en": "Missing columns in the data to predict: {names}",
    },
    "mdl.reg.preset_custom": {"fr": "personnalisé", "en": "custom"},
    "mdl.est.too_small": {
        "fr": "Base trop petite pour que l'estimation soit utile : l'entraînement sera de toute façon quasi instantané.",
        "en": "The dataset is too small for the estimate to be useful: training will be near-instant anyway.",
    },
    "mdl.est.unreliable": {
        "fr": "Impossible de fournir une estimation fiable pour ces réglages : lancez l'entraînement pour voir directement le résultat (vous pourrez l'annuler à tout moment).",
        "en": "Cannot provide a reliable estimate for these settings: start the training to see the result directly (you can cancel it at any time).",
    },
    "mdl.est.approx": {
        "fr": "Estimation approximative, fondée sur un essai à petite échelle : le temps réel peut varier selon la charge du serveur et les réglages choisis.",
        "en": "Rough estimate, based on a small-scale trial: the real time can vary with server load and the chosen settings.",
    },
    "mdl.reg.diag.residuals_vs_fitted": {
        "fr": "Les points doivent former un nuage sans structure autour de zéro. Des résidus en éventail suggèrent une variance non constante ; une courbe suggère une relation non linéaire manquée.",
        "en": "The points should form a structureless cloud around zero. Fan-shaped residuals suggest non-constant variance; a curve suggests a missed non-linear relationship.",
    },
    "mdl.reg.diag.residuals_hist": {
        "fr": "Un histogramme approximativement symétrique et centré sur zéro est attendu. Une forte asymétrie ou des queues épaisses peuvent affaiblir les tests du modèle linéaire.",
        "en": "An approximately symmetric histogram centred on zero is expected. Strong skew or heavy tails can weaken the linear model's tests.",
    },
    "mdl.reg.diag.qq_plot": {
        "fr": "Si les résidus suivent une loi normale, les points s'alignent sur la diagonale. Des écarts aux extrémités signalent des valeurs extrêmes ou des queues épaisses.",
        "en": "If the residuals are normally distributed, the points line up on the diagonal. Deviations at the ends signal extreme values or heavy tails.",
    },
    "mdl.reg.diag.observed_vs_predicted": {
        "fr": "Plus les points sont proches de la diagonale y = x, meilleures sont les prédictions. Un aplatissement horizontal indique que le modèle prédit mal les valeurs extrêmes.",
        "en": "The closer the points are to the y = x diagonal, the better the predictions. A horizontal flattening indicates that the model predicts extreme values poorly.",
    },

    # ------------------------------------------------------------------
    #  Session / setup (ml_utils.py — étape 1)
    # ------------------------------------------------------------------
    "mdl.session.not_found": {
        "fr": "Session ou données introuvables. Importez d'abord un fichier au Prétraitement.",
        "en": "Session or data not found. Import a file at the Preprocessing stage first.",
    },
    "mdl.session.no_setup": {
        "fr": "Aucune configuration : préparez d'abord les données à l'étape 1.",
        "en": "No configuration: prepare the data at step 1 first.",
    },
    "mdl.session.run_not_found": {
        "fr": "Modèle entraîné introuvable pour cette session.",
        "en": "Trained model not found for this session.",
    },
    "mdl.session.columns_absent": {
        "fr": "Colonnes absentes des données actuelles : {names}",
        "en": "Columns absent from the current data: {names}",
    },
    "mdl.setup.target_absent": {
        "fr": "La variable cible « {target} » n'existe pas dans les données.",
        "en": "The target variable “{target}” does not exist in the data.",
    },
    "mdl.setup.features_absent": {
        "fr": "Variables explicatives introuvables : {names}",
        "en": "Explanatory variables not found: {names}",
    },
    "mdl.setup.no_features": {
        "fr": "Choisissez au moins une variable explicative.",
        "en": "Choose at least one explanatory variable.",
    },
    "mdl.setup.warn_missing_target": {
        "fr": "{n} observation(s) sans valeur de cible seront écartées.",
        "en": "{n} observation(s) with no target value will be dropped.",
    },
    "mdl.setup.warn_non_numeric_target": {
        "fr": "{n} valeur(s) de cible non numériques seront écartées.",
        "en": "{n} non-numeric target value(s) will be dropped.",
    },
    "mdl.setup.target_constant": {
        "fr": "La cible est constante : rien à modéliser.",
        "en": "The target is constant: nothing to model.",
    },
    "mdl.setup.target_single_class": {
        "fr": "La cible n'a qu'une seule modalité : rien à classer.",
        "en": "The target has only one category: nothing to classify.",
    },
    "mdl.setup.binary_needs_2": {
        "fr": "La classification binaire attend exactement 2 modalités, or la cible en a {n}. Choisissez le sous-module « Multinomiale » ou « Ordinale ».",
        "en": "Binary classification expects exactly 2 categories, but the target has {n}. Choose the “Multinomial” or “Ordinal” submodule.",
    },
    "mdl.setup.needs_3plus": {
        "fr": "Ce sous-module attend au moins 3 modalités, or la cible en a {n}. Choisissez le sous-module « Binaire ».",
        "en": "This submodule expects at least 3 categories, but the target has {n}. Choose the “Binary” submodule.",
    },
    "mdl.setup.ordinal_needs_order": {
        "fr": "La classification ordinale exige l'ordre des modalités (du plus petit au plus grand).",
        "en": "Ordinal classification requires the category order (from smallest to largest).",
    },
    "mdl.setup.order_absent": {
        "fr": "absentes de l'ordre : {names}",
        "en": "missing from the order: {names}",
    },
    "mdl.setup.order_unknown": {
        "fr": "inconnues dans les données : {names}",
        "en": "unknown in the data: {names}",
    },
    "mdl.setup.order_mismatch": {
        "fr": "L'ordre des modalités doit couvrir exactement les modalités présentes ({parts}).",
        "en": "The category order must cover exactly the categories present ({parts}).",
    },
    "mdl.setup.warn_config_changed": {
        "fr": "La configuration a changé : les modèles entraînés précédemment ont été supprimés.",
        "en": "The configuration has changed: previously trained models have been removed.",
    },
    "mdl.setup.warn_small_classes": {
        "fr": "Classes avec moins de 30 observations d'entraînement : {names}",
        "en": "Classes with fewer than 30 training observations: {names}",
    },

    # ------------------------------------------------------------------
    #  Effets & interprétation (ml_effects.py — étape 7)
    # ------------------------------------------------------------------
    "mdl.eff.guardrail": {
        "fr": "Ces mesures indiquent quelles variables aident le modèle à prédire. Elles ne donnent ni le sens ni la force d'un effet, et n'établissent pas de lien de cause à effet.",
        "en": "These measures indicate which variables help the model predict. They give neither the direction nor the strength of an effect, and do not establish a cause-and-effect link.",
    },
    "mdl.eff.unknown_kind": {
        "fr": "Type de calcul inconnu : {kind}.",
        "en": "Unknown computation type: {kind}.",
    },
    "mdl.eff.no_new_predictions": {
        "fr": "Ce modèle entraîné ne permet pas de nouvelles prédictions.",
        "en": "This trained model does not support new predictions.",
    },
    "mdl.eff.no_probabilities": {
        "fr": "Ce modèle n'expose pas de probabilités : la dépendance partielle n'est pas disponible.",
        "en": "This model does not expose probabilities: partial dependence is not available.",
    },
    "mdl.eff.unknown_target_class": {
        "fr": "Modalité inconnue de la cible : « {klass} ».",
        "en": "Unknown target category: “{klass}”.",
    },
    "mdl.eff.pdp.bad_feature_count": {
        "fr": "Choisissez une ou deux variables pour la dépendance partielle.",
        "en": "Choose one or two variables for the partial dependence.",
    },
    "mdl.eff.pdp.feature_not_in_model": {
        "fr": "La variable « {feature} » ne fait pas partie du modèle.",
        "en": "The variable “{feature}” is not part of the model.",
    },
    "mdl.eff.shap_missing": {
        "fr": "Le paquet « shap » n'est pas installé sur le serveur. Installez-le (pip install shap) puis relancez le backend.",
        "en": "The “shap” package is not installed on the server. Install it (pip install shap) then restart the backend.",
    },
    "mdl.eff.perm.metric_balanced_accuracy": {
        "fr": "baisse de la balanced accuracy quand la variable est permutée",
        "en": "drop in balanced accuracy when the variable is permuted",
    },
    "mdl.eff.perm.metric_mae": {
        "fr": "hausse de la MAE quand la variable est permutée",
        "en": "rise in MAE when the variable is permuted",
    },
    "mdl.eff.perm.metric_rmse": {
        "fr": "hausse du RMSE quand la variable est permutée",
        "en": "rise in RMSE when the variable is permuted",
    },
    "mdl.eff.perm.eval_holdout": {
        "fr": "Mesurée sur un pli de validation dédié : une copie du modèle est ré-entraînée sur 75 % du jeu d'entraînement, puis chaque variable est permutée sur les 25 % restants. Le jeu de test n'est jamais utilisé.",
        "en": "Measured on a dedicated validation fold: a copy of the model is retrained on 75% of the training set, then each variable is permuted on the remaining 25%. The test set is never used.",
    },
    "mdl.eff.perm.eval_full_train": {
        "fr": "Mesurée sur le jeu d'entraînement complet, avec le modèle déjà ajusté.",
        "en": "Measured on the full training set, with the model already fitted.",
    },
    "mdl.eff.perm.warning": {
        "fr": "Ce modèle ne peut pas être ré-ajusté sur un pli interne : l'importance est mesurée sur les données qui ont servi à l'entraîner. Si le modèle surapprend, ces importances peuvent être un peu flattées.",
        "en": "This model cannot be refitted on an internal fold: importance is measured on the data used to train it. If the model overfits, these importances may be slightly flattered.",
    },
    "mdl.eff.perm.message": {
        "fr": "Chaque variable est mélangée aléatoirement (ses valeurs sont permutées entre les observations) : plus la performance se dégrade, plus le modèle s'appuyait sur elle. Les variables catégorielles sont permutées en bloc (toutes leurs modalités ensemble). {guardrail}",
        "en": "Each variable is shuffled at random (its values are permuted across observations): the more performance degrades, the more the model relied on it. Categorical variables are permuted as a block (all their categories together). {guardrail}",
    },
    "mdl.eff.pdp.y_label_class": {
        "fr": "Probabilité moyenne prédite de « {klass} »",
        "en": "Mean predicted probability of “{klass}”",
    },
    "mdl.eff.pdp.y_label_mean": {
        "fr": "Prédiction moyenne",
        "en": "Mean prediction",
    },
    "mdl.eff.pdp.message": {
        "fr": "La courbe montre la prédiction moyenne du modèle quand on fixe la variable à chaque valeur de la grille, toutes les autres variables restant telles qu'observées. C'est une description du MODÈLE, pas des données. {guardrail}",
        "en": "The curve shows the model's mean prediction when the variable is fixed at each grid value, all other variables kept as observed. This describes the MODEL, not the data. {guardrail}",
    },
    "mdl.eff.shap.explainer_unavailable": {
        "fr": "Expliqueur non disponible pour ce modèle : utilisez l'importance par permutation.",
        "en": "Explainer not available for this model: use permutation importance.",
    },
    "mdl.eff.shap.econometric": {
        "fr": "Les valeurs de Shapley ne sont pas proposées pour ce modèle économétrique : ses coefficients (et, selon le modèle, ses effets marginaux, RRR ou IRR) sont déjà directement interprétables. L'importance par permutation reste disponible ci-dessus.",
        "en": "Shapley values are not offered for this econometric model: its coefficients (and, depending on the model, its marginal effects, RRR or IRR) are already directly interpretable. Permutation importance remains available above.",
    },
    "mdl.eff.shap.not_tree_or_linear": {
        "fr": "Expliqueur SHAP non disponible pour ce modèle (il n'est ni à base d'arbres, ni linéaire) : utilisez l'importance par permutation, qui fonctionne pour tous les modèles.",
        "en": "SHAP explainer not available for this model (it is neither tree-based nor linear): use permutation importance, which works for every model.",
    },
    "mdl.eff.shap.grouping_failed": {
        "fr": "Le regroupement des indicatrices par variable d'origine n'a pas pu être établi pour ce modèle : utilisez l'importance par permutation.",
        "en": "Grouping the indicator columns by original variable could not be established for this model: use permutation importance.",
    },
    "mdl.eff.shap.compute_failed": {
        "fr": "Le calcul SHAP a échoué sur ce modèle ({error}) : utilisez l'importance par permutation.",
        "en": "The SHAP computation failed on this model ({error}): use permutation importance.",
    },
    "mdl.eff.shap.message": {
        "fr": "Pour chaque observation, la valeur de Shapley d'une variable mesure sa contribution à la prédiction, par rapport à la prédiction moyenne. L'importance globale est la moyenne des contributions en valeur absolue (indicatrices one-hot regroupées par variable d'origine). {guardrail}",
        "en": "For each observation, a variable's Shapley value measures its contribution to the prediction, relative to the mean prediction. Global importance is the mean of the contributions in absolute value (one-hot indicators grouped by original variable). {guardrail}",
    },
    "mdl.eff.report.importance_title": {
        "fr": "Importance des variables (étape 7)",
        "en": "Variable importance (step 7)",
    },
    "mdl.eff.report.perm_title": {
        "fr": "Importance par permutation",
        "en": "Permutation importance",
    },
    "mdl.eff.report.perm_col": {
        "fr": "Importance ({label})",
        "en": "Importance ({label})",
    },
    "mdl.eff.report.col_variable": {"fr": "Variable", "en": "Variable"},
    "mdl.eff.report.col_std": {"fr": "Écart-type", "en": "Std deviation"},
    "mdl.eff.report.shap_title": {
        "fr": "Importance globale SHAP (moyenne des |valeurs de Shapley|)",
        "en": "Global SHAP importance (mean of |Shapley values|)",
    },
    "mdl.eff.report.col_importance": {"fr": "Importance", "en": "Importance"},
    "mdl.eff.report.shap_note": {
        "fr": "Calculée sur {n} observations du jeu d'entraînement{extra} ; indicatrices one-hot regroupées par variable d'origine.",
        "en": "Computed on {n} training observations{extra}; one-hot indicators grouped by original variable.",
    },
    "mdl.eff.report.shap_class_extra": {
        "fr": " · classe expliquée : {klass}",
        "en": " · explained class: {klass}",
    },

    # ------------------------------------------------------------------
    #  Rapport HTML d'export (ml_utils.build_report_html + ml_classification)
    # ------------------------------------------------------------------
    "mdl.rep.lang": {"fr": "fr", "en": "en"},
    "mdl.rep.title": {
        "fr": "Rapport de résultats : {label}",
        "en": "Results report: {label}",
    },
    "mdl.rep.generated": {
        "fr": "ISSEA Data Management · généré le {date} · identifiant du modèle entraîné : {run_id}",
        "en": "ISSEA Data Management · generated on {date} · trained-model id: {run_id}",
    },
    "mdl.rep.date_fmt": {"fr": "%d/%m/%Y %H:%M UTC", "en": "%Y-%m-%d %H:%M UTC"},
    "mdl.rep.footer": {
        "fr": "Rapport généré automatiquement à partir des seuls résultats calculés par l'application.",
        "en": "Report generated automatically from the results computed by the application only.",
    },
    "mdl.rep.h.configuration": {"fr": "Configuration", "en": "Configuration"},
    "mdl.rep.h.assumptions": {"fr": "Hypothèses et conditions du modèle", "en": "Model assumptions and conditions"},
    "mdl.rep.h.prechecks": {"fr": "Contrôles préalables", "en": "Preliminary checks"},
    "mdl.rep.h.hyperparams": {"fr": "Hyperparamètres effectifs", "en": "Effective hyperparameters"},
    "mdl.rep.h.validation": {
        "fr": "Performance en validation (jeu d'entraînement, validation croisée)",
        "en": "Validation performance (training set, cross-validation)",
    },
    "mdl.rep.h.test": {"fr": "Évaluation finale sur le jeu de test", "en": "Final evaluation on the test set"},
    "mdl.rep.h.coefficients_ols": {
        "fr": "Coefficients estimés (moindres carrés ordinaires)",
        "en": "Estimated coefficients (ordinary least squares)",
    },
    "mdl.rep.h.coefficients": {"fr": "Coefficients estimés", "en": "Estimated coefficients"},
    "mdl.rep.th.target": {"fr": "Variable cible", "en": "Target variable"},
    "mdl.rep.th.features": {"fr": "Variables explicatives", "en": "Explanatory variables"},
    "mdl.rep.th.split": {"fr": "Séparation train / test", "en": "Train / test split"},
    "mdl.rep.split_value": {
        "fr": "{n_train} observations d'entraînement · {n_test} observations de test",
        "en": "{n_train} training observations · {n_test} test observations",
    },
    "mdl.rep.th.validation": {"fr": "Validation", "en": "Validation"},
    "mdl.rep.validation_value": {
        "fr": "Validation croisée à {folds} blocs sur le jeu d'entraînement",
        "en": "{folds}-fold cross-validation on the training set",
    },
    "mdl.rep.th.preset": {"fr": "Préréglage", "en": "Preset"},
    "mdl.rep.th.metric": {"fr": "Métrique", "en": "Metric"},
    "mdl.rep.th.mean": {"fr": "Moyenne", "en": "Mean"},
    "mdl.rep.th.std": {"fr": "Écart-type", "en": "Std deviation"},
    "mdl.rep.th.cv": {"fr": "Validation croisée", "en": "Cross-validation"},
    "mdl.rep.th.test_set": {"fr": "Jeu de test", "en": "Test set"},
    "mdl.rep.th.variable": {"fr": "Variable", "en": "Variable"},
    "mdl.rep.th.coefficient": {"fr": "Coefficient", "en": "Coefficient"},
    "mdl.rep.th.std_error": {"fr": "Erreur-type", "en": "Std error"},
    "mdl.rep.th.p_value": {"fr": "p-value", "en": "p-value"},
    "mdl.rep.th.param": {"fr": "Paramètre", "en": "Parameter"},
    "mdl.rep.th.value": {"fr": "Valeur", "en": "Value"},
    "mdl.rep.th.check": {"fr": "Contrôle", "en": "Check"},
    "mdl.rep.th.status": {"fr": "Statut", "en": "Status"},
    "mdl.rep.th.detail": {"fr": "Détail", "en": "Detail"},
    "mdl.rep.baseline_h": {
        "fr": "Modèle de référence (baseline) : {label}",
        "en": "Reference model (baseline): {label}",
    },
    "mdl.rep.baseline_note": {
        "fr": "La baseline est entraînée automatiquement sur les mêmes données et les mêmes découpages, pour situer la performance du modèle choisi.",
        "en": "The baseline is trained automatically on the same data and the same splits, to put the chosen model's performance in context.",
    },
    "mdl.rep.no_test": {
        "fr": "Ce modèle n'a pas été évalué sur le jeu de test.",
        "en": "This model has not been evaluated on the test set.",
    },
    "mdl.rep.test_note": {
        "fr": "Évaluation finale réalisée une seule fois, sur {n} observations de test.",
        "en": "Final evaluation carried out once, on {n} test observations.",
    },
    "mdl.rep.no_hyperparams": {
        "fr": "Aucun hyperparamètre (réglages par défaut).",
        "en": "No hyperparameter (default settings).",
    },
    "mdl.rep.ols_note": {
        "fr": "R² ajusté = {r2adj} · Statistique F = {f} (p = {p}) · n = {n}",
        "en": "Adjusted R² = {r2adj} · F statistic = {f} (p = {p}) · n = {n}",
    },

    # -- Rapport HTML classification (ml_classification.build_report_html_classification) --
    "mdl.repc.table_prefix": {"fr": "Tableau {n} : {txt}", "en": "Table {n}: {txt}"},
    "mdl.repc.significance": {
        "fr": "Significativité : * p&lt;0,10 ; ** p&lt;0,05 ; *** p&lt;0,01.",
        "en": "Significance: * p&lt;0.10; ** p&lt;0.05; *** p&lt;0.01.",
    },
    "mdl.repc.val_title": {
        "fr": "Performance en validation croisée (jeu d'entraînement)",
        "en": "Cross-validation performance (training set)",
    },
    "mdl.repc.predicted_col": {"fr": "Prédit : {c}", "en": "Predicted: {c}"},
    "mdl.repc.actual_col": {"fr": "Réel : {c}", "en": "Actual: {c}"},
    "mdl.repc.confusion_title": {"fr": "Matrice de confusion (validation{seuil})", "en": "Confusion matrix (validation{seuil})"},
    "mdl.repc.confusion_threshold": {
        "fr": " au seuil de décision {threshold} ({source}), classe positive : « {positive} »",
        "en": " at decision threshold {threshold} ({source}), positive class: “{positive}”",
    },
    "mdl.repc.disc_title": {
        "fr": "Discrimination et calibration (validation)",
        "en": "Discrimination and calibration (validation)",
    },
    "mdl.repc.th.indicator": {"fr": "Indicateur", "en": "Indicator"},
    "mdl.repc.brier": {"fr": "Score de Brier", "en": "Brier score"},
    "mdl.repc.youden_val": {"fr": "Seuil de Youden (validation)", "en": "Youden threshold (validation)"},
    "mdl.repc.threshold_kept": {"fr": "Seuil retenu", "en": "Threshold kept"},
    "mdl.repc.calib_title": {
        "fr": "Calibration par déciles de probabilité prédite",
        "en": "Calibration by deciles of predicted probability",
    },
    "mdl.repc.th.pred_proba_mean": {"fr": "Probabilité prédite (moyenne)", "en": "Predicted probability (mean)"},
    "mdl.repc.th.observed_freq": {"fr": "Fréquence observée", "en": "Observed frequency"},
    "mdl.repc.th.count": {"fr": "Effectif", "en": "Count"},
    "mdl.repc.roc_ovr_title": {
        "fr": "Courbes ROC un-contre-tous : AUC et seuil de Youden par classe",
        "en": "One-vs-rest ROC curves: AUC and Youden threshold per class",
    },
    "mdl.repc.th.class": {"fr": "Classe", "en": "Class"},
    "mdl.repc.th.youden": {"fr": "Seuil de Youden", "en": "Youden threshold"},
    "mdl.repc.est_logit_h": {"fr": "Estimation : régression logistique", "en": "Estimation: logistic regression"},
    "mdl.repc.est_logit_title": {
        "fr": "Coefficients, p-values et odds ratios (classe positive : « {positive} »)",
        "en": "Coefficients, p-values and odds ratios (positive class: “{positive}”)",
    },
    "mdl.repc.logit_note": {
        "fr": "Pseudo-R² de McFadden = {r2} · test LR : p = {p} · n = {n}. {msg} ",
        "en": "McFadden's pseudo-R² = {r2} · LR test: p = {p} · n = {n}. {msg} ",
    },
    "mdl.repc.est_mnlogit_h": {"fr": "Estimation : logit multinomial", "en": "Estimation: multinomial logit"},
    "mdl.repc.mnlogit_ref": {
        "fr": "Catégorie de référence : « {ref} »",
        "en": "Reference category: “{ref}”",
    },
    "mdl.repc.mnlogit_ref_suffix": {"fr": ", rappelée pour chaque équation.", "en": ", repeated for every equation."},
    "mdl.repc.mnlogit_eq_title": {
        "fr": "Équation « {cat} » contre « {ref} » (référence)",
        "en": "Equation “{cat}” vs “{ref}” (reference)",
    },
    "mdl.repc.mnlogit_note": {
        "fr": "Log-vraisemblance = {ll} · LR χ² = {lr} (p = {p}) · pseudo-R² de McFadden = {r2} · AIC = {aic} · BIC = {bic} · n = {n}. {msg} ",
        "en": "Log-likelihood = {ll} · LR χ² = {lr} (p = {p}) · McFadden's pseudo-R² = {r2} · AIC = {aic} · BIC = {bic} · n = {n}. {msg} ",
    },
    "mdl.repc.est_gologit_h": {"fr": "Estimation : logit ordinal généralisé", "en": "Estimation: generalised ordinal logit"},
    "mdl.repc.gologit_order": {
        "fr": "Ordre des modalités : {order}",
        "en": "Category order: {order}",
    },
    "mdl.repc.gologit_order_suffix": {
        "fr": ". Un modèle logistique séparé est estimé par seuil, sans hypothèse de cotes proportionnelles.",
        "en": ". A separate logistic model is estimated per threshold, with no proportional-odds assumption.",
    },
    "mdl.repc.gologit_thr_title": {"fr": "Seuil « {label} »", "en": "Threshold “{label}”"},
    "mdl.repc.gologit_thr_note": {
        "fr": "Pseudo-R² de McFadden = {r2} · AIC = {aic} · BIC = {bic} · n = {n}.",
        "en": "McFadden's pseudo-R² = {r2} · AIC = {aic} · BIC = {bic} · n = {n}.",
    },
    "mdl.repc.me_h": {"fr": "Effets marginaux", "en": "Marginal effects"},
    "mdl.repc.me_title": {
        "fr": "{kind} : effet sur P(Y = k), en points de pourcentage",
        "en": "{kind}: effect on P(Y = k), in percentage points",
    },
    "mdl.repc.th.target_category": {"fr": "Modalité de la cible", "en": "Target category"},
    "mdl.repc.rob_iia_h": {"fr": "Robustesse : test d'IIA de Hausman", "en": "Robustness: Hausman IIA test"},
    "mdl.repc.rob_iia_title": {
        "fr": "Statistique de Hausman par modalité retirée",
        "en": "Hausman statistic per removed category",
    },
    "mdl.repc.th.removed_category": {"fr": "Modalité retirée", "en": "Removed category"},
    "mdl.repc.th.statistic": {"fr": "Statistique", "en": "Statistic"},
    "mdl.repc.th.wald_statistic": {"fr": "Statistique de Wald", "en": "Wald statistic"},
    "mdl.repc.th.df": {"fr": "ddl", "en": "df"},
    "mdl.repc.th.reading": {"fr": "Lecture", "en": "Reading"},
    "mdl.repc.iia_not_rejected": {"fr": "IIA non rejetée", "en": "IIA not rejected"},
    "mdl.repc.iia_rejected": {"fr": "IIA rejetée", "en": "IIA rejected"},
    "mdl.repc.iia_note": {
        "fr": "Une statistique négative peut survenir et suggère généralement que l'IIA n'est pas rejetée.",
        "en": "A negative statistic can occur and generally suggests that IIA is not rejected.",
    },
    "mdl.repc.rob_brant_h": {
        "fr": "Robustesse : test de Brant (cotes proportionnelles)",
        "en": "Robustness: Brant test (proportional odds)",
    },
    "mdl.repc.rob_brant_title": {"fr": "Test global et par variable", "en": "Global and per-variable test"},
    "mdl.repc.brant_global": {"fr": "GLOBAL", "en": "GLOBAL"},
    "mdl.repc.brant_not_rejected": {"fr": "non rejeté", "en": "not rejected"},
    "mdl.repc.brant_rejected": {"fr": "REJETÉ", "en": "REJECTED"},
    "mdl.repc.brant_parallel": {"fr": "pentes parallèles", "en": "parallel slopes"},
    "mdl.repc.brant_gap": {"fr": "écart aux pentes parallèles", "en": "departure from parallel slopes"},
    "mdl.repc.test_title": {
        "fr": "Évaluation finale (jeu de test, réalisée une seule fois)",
        "en": "Final evaluation (test set, carried out once)",
    },
    "mdl.repc.test_threshold": {
        "fr": "Seuil de décision appliqué : {v}. ",
        "en": "Decision threshold applied: {v}. ",
    },
    "mdl.repc.test_note": {
        "fr": "Évaluation réalisée une seule fois, sur {n} observations de test ; le modèle est figé.",
        "en": "Evaluation carried out once, on {n} test observations; the model is frozen.",
    },
    "mdl.repc.prechecks_title": {
        "fr": "Contrôles préalables (jeu d'entraînement)",
        "en": "Preliminary checks (training set)",
    },
    "mdl.repc.validation_stratified": {
        "fr": "Validation croisée STRATIFIÉE à {folds} blocs sur le jeu d'entraînement",
        "en": "STRATIFIED {folds}-fold cross-validation on the training set",
    },
    "mdl.repc.th.reference_category": {"fr": "Catégorie de référence", "en": "Reference category"},
    "mdl.repc.th.category_order": {"fr": "Ordre des modalités", "en": "Category order"},
    "mdl.repc.th.positive_class": {"fr": "Classe positive", "en": "Positive class"},
    "mdl.repc.positive_class_value": {
        "fr": "{c} (classe minoritaire du train)",
        "en": "{c} (minority class of the training set)",
    },
    "mdl.repc.pred_eval_h": {"fr": "Évaluation prédictive (validation)", "en": "Predictive evaluation (validation)"},
    "mdl.export.html_only": {
        "fr": "Seul le format HTML est disponible pour l'instant.",
        "en": "Only HTML format is available for now.",
    },

    # ------------------------------------------------------------------
    #  ANOVA / ANCOVA (backend/ml_anova.py) : prefixe mdl.anv.
    # ------------------------------------------------------------------
    "mdl.anv.scope_note": {
        "fr": "Compositions prises en charge : (1) de 1 à 5 facteurs tous indépendants, avec ou sans covariable(s) ; (2) de 1 à 5 facteurs tous à mesure répétée, sans covariable ; (3) exactement 1 facteur indépendant croisé avec 1 facteur à mesure répétée, sans covariable.",
        "en": "Supported designs: (1) from 1 to 5 all-independent factors, with or without covariate(s); (2) from 1 to 5 all repeated-measures factors, without covariate; (3) exactly 1 independent factor crossed with 1 repeated-measures factor, without covariate.",
    },
    "mdl.anv.pingouin_missing": {
        "fr": "Le paquet « pingouin » n'est pas installé sur le serveur. Il est nécessaire pour les plans à mesure répétée et les plans mixtes. Installez-le (pip install pingouin) puis relancez le backend.",
        "en": "The “pingouin” package is not installed on the server. It is required for repeated-measures and mixed designs. Install it (pip install pingouin) then restart the backend.",
    },
    "mdl.anv.no_data": {
        "fr": "Session ou données introuvables. Importez d'abord un fichier au Prétraitement.",
        "en": "Session or data not found. Import a file at the Preprocessing stage first.",
    },
    "mdl.anv.source.residual": {"fr": "Résidu", "en": "Residual"},
    "mdl.anv.source.intercept": {"fr": "Constante", "en": "Intercept"},
    "mdl.anv.interaction": {"fr": "Interaction", "en": "Interaction"},
    "mdl.anv.mix_unsupported": {
        "fr": "Le plan choisi combine {n_indep} facteur(s) indépendant(s) et {n_rep} facteur(s) à mesure répétée. Seul le cas « exactement 1 indépendant croisé avec 1 répété » est pris en charge pour les plans mixtes : au-delà, l'estimation demande un modèle à effets mixtes (variances de sujet imbriquées) qui sort du cadre de ce module. {scope}",
        "en": "The chosen design combines {n_indep} independent factor(s) and {n_rep} repeated-measures factor(s). Only the “exactly 1 independent crossed with 1 repeated” case is supported for mixed designs: beyond that, estimation requires a mixed-effects model (nested subject variances) that is out of scope for this module. {scope}",
    },
    "mdl.anv.target_missing": {
        "fr": "La variable cible « {target} » n'existe pas dans les données.",
        "en": "The target variable “{target}” does not exist in the data.",
    },
    "mdl.anv.target_not_numeric": {
        "fr": "La cible « {target} » doit être numérique pour une ANOVA/ANCOVA.",
        "en": "The target “{target}” must be numeric for an ANOVA/ANCOVA.",
    },
    "mdl.anv.factor_count": {
        "fr": "Choisissez de 1 à {max} facteur(s).",
        "en": "Choose from 1 to {max} factor(s).",
    },
    "mdl.anv.factor_missing": {
        "fr": "Le facteur « {name} » n'existe pas dans les données.",
        "en": "The factor “{name}” does not exist in the data.",
    },
    "mdl.anv.factor_type_invalid": {
        "fr": "Type de facteur invalide pour « {name} » (indépendant / répété attendu).",
        "en": "Invalid factor type for “{name}” (independent / repeated expected).",
    },
    "mdl.anv.factor_too_few_modalities": {
        "fr": "Le facteur « {name} » doit avoir au moins 2 modalités (il en a {n}).",
        "en": "The factor “{name}” must have at least 2 categories (it has {n}).",
    },
    "mdl.anv.factor_duplicate": {
        "fr": "Un même facteur est sélectionné plusieurs fois.",
        "en": "The same factor is selected more than once.",
    },
    "mdl.anv.cov_missing": {
        "fr": "La covariable « {cov} » n'existe pas dans les données.",
        "en": "The covariate “{cov}” does not exist in the data.",
    },
    "mdl.anv.cov_not_numeric": {
        "fr": "La covariable « {cov} » doit être numérique.",
        "en": "The covariate “{cov}” must be numeric.",
    },
    "mdl.anv.cov_conflict": {
        "fr": "La covariable « {cov} » ne peut pas être aussi la cible ou un facteur.",
        "en": "The covariate “{cov}” cannot also be the target or a factor.",
    },
    "mdl.anv.rm_ancova_unsupported": {
        "fr": "Le plan combine au moins un facteur à mesure répétée avec une ou plusieurs covariable(s). L'ANCOVA à mesure répétée n'est pas prise en charge ici : elle suppose une modélisation de la covariance intra-sujet qui dépasse le cadre de ce module. Retirez la (les) covariable(s) ou repassez tous les facteurs en indépendants. {scope}",
        "en": "The design combines at least one repeated-measures factor with one or more covariate(s). Repeated-measures ANCOVA is not supported here: it requires modelling the within-subject covariance, which is out of scope for this module. Remove the covariate(s) or set all factors back to independent. {scope}",
    },
    "mdl.anv.subject_required": {
        "fr": "Un identifiant d'individu (colonne sujet) est obligatoire pour un plan à mesure répétée.",
        "en": "A subject identifier (subject column) is required for a repeated-measures design.",
    },
    "mdl.anv.subject_missing": {
        "fr": "La colonne sujet « {subject} » n'existe pas dans les données.",
        "en": "The subject column “{subject}” does not exist in the data.",
    },
    "mdl.anv.warn_small_cells": {
        "fr": "{count} cellule(s) comptent moins de {threshold} observations : les tests restent calculés, mais leur puissance et leur fiabilité en pâtissent.",
        "en": "{count} cell(s) have fewer than {threshold} observations: the tests are still computed, but their power and reliability suffer.",
    },
    "mdl.anv.warn_empty_cells": {
        "fr": "{count} cellule(s) sont vides (aucune observation pour cette combinaison de modalités).",
        "en": "{count} cell(s) are empty (no observation for this combination of categories).",
    },
    "mdl.anv.warn_unbalanced": {
        "fr": "Le plan est déséquilibré (effectifs inégaux entre cellules) : la décomposition de type III sera utilisée à l'entraînement.",
        "en": "The design is unbalanced (unequal cell sizes): a type III decomposition will be used at training.",
    },
    "mdl.anv.comp.independent": {"fr": "Facteurs indépendants", "en": "Independent factors"},
    "mdl.anv.comp.repeated": {"fr": "Mesures répétées", "en": "Repeated measures"},
    "mdl.anv.comp.mixed_1x1": {
        "fr": "Plan mixte (1 indépendant croisé avec 1 répété)",
        "en": "Mixed design (1 independent crossed with 1 repeated)",
    },
    "mdl.anv.comp.unsupported": {"fr": "Composition non prise en charge", "en": "Unsupported composition"},
    "mdl.anv.no_design": {
        "fr": "Aucun plan validé : construisez d'abord le plan (étape de configuration).",
        "en": "No validated design: build the design first (configuration step).",
    },
    "mdl.anv.too_few_obs": {
        "fr": "Trop peu d'observations complètes pour ajuster le modèle.",
        "en": "Too few complete observations to fit the model.",
    },
    "mdl.anv.type2_note": {
        "fr": "Décomposition de type II (plan équilibré).",
        "en": "Type II decomposition (balanced design).",
    },
    "mdl.anv.type3_note": {
        "fr": "Décomposition de type III (plan déséquilibré : effectifs inégaux entre cellules).",
        "en": "Type III decomposition (unbalanced design: unequal cell sizes).",
    },
    "mdl.anv.eta_partial": {"fr": "partiel", "en": "partial"},
    "mdl.anv.eta_generalized": {"fr": "généralisé", "en": "generalized"},
    "mdl.anv.slopes_sig": {
        "fr": "Au moins une interaction facteur × covariable est significative : les pentes de la covariable diffèrent selon les modalités du facteur. L'ANCOVA standard (pentes communes) devient alors difficile à interpréter, car les effets ajustés dépendent de la valeur de la covariable. Ce résultat n'est pas caché : à prendre comme une limite d'interprétation.",
        "en": "At least one factor × covariate interaction is significant: the covariate slopes differ across factor categories. Standard ANCOVA (common slopes) then becomes hard to interpret, because the adjusted effects depend on the covariate value. This result is not hidden: treat it as a limit on interpretation.",
    },
    "mdl.anv.slopes_ok": {
        "fr": "Aucune interaction facteur × covariable n'est significative : l'hypothèse de pentes communes est plausible, l'ANCOVA standard est appropriée.",
        "en": "No factor × covariate interaction is significant: the common-slopes assumption is plausible, standard ANCOVA is appropriate.",
    },
    "mdl.anv.type_repeated": {"fr": "Mesures répétées", "en": "Repeated measures"},
    "mdl.anv.repeated_note": {
        "fr": "Chaque effet est testé à p non corrigée ET à p corrigée par Greenhouse-Geisser. Si la sphéricité est rejetée, privilégiez la version corrigée.",
        "en": "Each effect is tested with an uncorrected p AND a Greenhouse-Geisser corrected p. If sphericity is rejected, favour the corrected version.",
    },
    "mdl.anv.rm_failed": {
        "fr": "Le calcul en mesures répétées a échoué : vérifiez que chaque individu (colonne sujet) possède bien une observation pour chaque combinaison de modalités des facteurs. Détail technique : {error}",
        "en": "The repeated-measures computation failed: check that each individual (subject column) has one observation for every combination of factor categories. Technical detail: {error}",
    },
    "mdl.anv.type_mixed": {"fr": "Plan mixte", "en": "Mixed design"},
    "mdl.anv.mixed_note": {
        "fr": "L'effet inter-sujets (facteur indépendant), l'effet intra-sujets (facteur répété) et leur interaction sont testés. L'epsilon de Greenhouse-Geisser accompagne l'effet répété.",
        "en": "The between-subjects effect (independent factor), the within-subjects effect (repeated factor) and their interaction are tested. The Greenhouse-Geisser epsilon accompanies the repeated effect.",
    },
    "mdl.anv.mixed_failed": {
        "fr": "Le calcul du plan mixte a échoué : vérifiez que chaque individu appartient à UNE seule modalité du facteur indépendant et possède une observation pour chaque modalité du facteur répété. Détail technique : {error}",
        "en": "The mixed-design computation failed: check that each individual belongs to ONE category of the independent factor and has one observation for every category of the repeated factor. Technical detail: {error}",
    },
    "mdl.anv.spher_na": {
        "fr": "La sphéricité ne s'applique pas ici (facteur répété à 2 modalités seulement) : aucune correction n'est nécessaire.",
        "en": "Sphericity does not apply here (repeated factor with only 2 categories): no correction is needed.",
    },
    "mdl.anv.spher_failed": {
        "fr": "La sphéricité n'a pas pu être testée sur ces données ({error}).",
        "en": "Sphericity could not be tested on this data ({error}).",
    },
    "mdl.anv.spher_ok": {
        "fr": "Sphéricité respectée (test de Mauchly, W = {w:.3f}, p = {p:.3f}). La lecture de la p non corrigée est appropriée.",
        "en": "Sphericity holds (Mauchly's test, W = {w:.3f}, p = {p:.3f}). Reading the uncorrected p is appropriate.",
    },
    "mdl.anv.spher_rejected": {
        "fr": "Sphéricité rejetée (test de Mauchly, W = {w:.3f}, p = {p:.3f}). Privilégiez la p corrigée par Greenhouse-Geisser.",
        "en": "Sphericity rejected (Mauchly's test, W = {w:.3f}, p = {p:.3f}). Favour the Greenhouse-Geisser corrected p.",
    },
    "mdl.anv.comp_unsupported": {
        "fr": "La composition du plan n'est pas prise en charge.",
        "en": "The design composition is not supported.",
    },
    "mdl.anv.no_result": {
        "fr": "Aucun modèle entraîné : lancez d'abord l'entraînement.",
        "en": "No trained model: run the training first.",
    },
    "mdl.anv.diag.levene_label": {
        "fr": "Homogénéité des variances (Levene)",
        "en": "Homogeneity of variances (Levene)",
    },
    "mdl.anv.diag.levene_warning": {
        "fr": "Test de Levene significatif (p = {p:.3f}) : les variances diffèrent entre cellules (hétéroscédasticité). Les tests F restent lisibles mais à interpréter avec prudence ; un plan équilibré atténue ce problème.",
        "en": "Levene's test is significant (p = {p:.3f}): variances differ across cells (heteroscedasticity). The F tests remain readable but should be interpreted with caution; a balanced design mitigates this issue.",
    },
    "mdl.anv.diag.levene_ok": {
        "fr": "Test de Levene non significatif (p = {p:.3f}) : l'hypothèse d'égalité des variances entre cellules est plausible.",
        "en": "Levene's test is not significant (p = {p:.3f}): the assumption of equal variances across cells is plausible.",
    },
    "mdl.anv.diag.levene_failed": {
        "fr": "Test de Levene impossible ({error}).",
        "en": "Levene's test could not be run ({error}).",
    },
    "mdl.anv.diag.shapiro_global_label": {
        "fr": "Normalité des résidus (Shapiro-Wilk global)",
        "en": "Normality of residuals (global Shapiro-Wilk)",
    },
    "mdl.anv.diag.shapiro_global_warning": {
        "fr": "Test de Shapiro-Wilk global significatif (p = {p:.3f}) : les résidus s'écartent de la normalité. Avec un échantillon suffisant, l'ANOVA reste robuste (théorème central limite) ; inspectez aussi le QQ-plot.",
        "en": "The global Shapiro-Wilk test is significant (p = {p:.3f}): the residuals depart from normality. With a large enough sample, ANOVA remains robust (central limit theorem); also inspect the Q-Q plot.",
    },
    "mdl.anv.diag.shapiro_global_ok": {
        "fr": "Test de Shapiro-Wilk global non significatif (p = {p:.3f}) : la normalité des résidus est plausible.",
        "en": "The global Shapiro-Wilk test is not significant (p = {p:.3f}): normality of the residuals is plausible.",
    },
    "mdl.anv.diag.shapiro_global_failed": {
        "fr": "Test de Shapiro impossible ({error}).",
        "en": "Shapiro's test could not be run ({error}).",
    },
    "mdl.anv.diag.shapiro_cells_label": {
        "fr": "Normalité des résidus par cellule",
        "en": "Normality of residuals by cell",
    },
    "mdl.anv.diag.shapiro_cells_ok": {
        "fr": "Aucune cellule ne rejette la normalité.",
        "en": "No cell rejects normality.",
    },
    "mdl.anv.diag.shapiro_cells_warning": {
        "fr": "{n_bad} cellule(s) sur {total} rejettent la normalité (p < 0,05).",
        "en": "{n_bad} of {total} cell(s) reject normality (p < 0.05).",
    },
    "mdl.anv.diag.sphericity_label": {"fr": "Sphéricité (Mauchly)", "en": "Sphericity (Mauchly)"},
    "mdl.anv.posthoc.factor_not_in_plan": {
        "fr": "Le facteur « {factor} » ne fait pas partie du plan.",
        "en": "The factor “{factor}” is not part of the design.",
    },
    "mdl.anv.posthoc.tukey_restricted": {
        "fr": "Le test de Tukey n'est proposé que pour un facteur indépendant sur plan équilibré. Utilisez la correction de Holm-Bonferroni pour les autres cas.",
        "en": "Tukey's test is only offered for an independent factor on a balanced design. Use the Holm-Bonferroni correction for other cases.",
    },

    # ==================================================================
    #  Module Non supervisé (ml_unsupervised.py) — préfixe mdl.uns.
    # ==================================================================
    "mdl.uns.err.min_two_features": {
        "fr": "Choisissez au moins deux variables à analyser.",
        "en": "Choose at least two variables to analyse.",
    },
    "mdl.uns.err.features_absent": {
        "fr": "Variables absentes des données actuelles : {names}. Revoyez la sélection des variables.",
        "en": "Variables missing from the current data: {names}. Review the variable selection.",
    },
    "mdl.uns.err.need_two_for_partition": {
        "fr": "Un partitionnement demande au moins deux variables : avec une seule, un simple découpage en classes (Prétraitement) suffit.",
        "en": "Clustering requires at least two variables: with only one, a simple split into classes (Preprocessing) is enough.",
    },
    "mdl.uns.err.too_few_obs": {
        "fr": "Trop peu d'observations exploitables ({n}) pour un partitionnement.",
        "en": "Too few usable observations ({n}) for clustering.",
    },
    "mdl.uns.err.no_usable_variable": {
        "fr": "Aucune variable exploitable dans la sélection.",
        "en": "No usable variable in the selection.",
    },
    "mdl.uns.err.k_range": {
        "fr": "L'intervalle de k doit rester entre 2 et 15, avec un minimum inférieur au maximum.",
        "en": "The k range must stay between 2 and 15, with a minimum lower than the maximum.",
    },
    "mdl.uns.err.min_samples_gt_obs": {
        "fr": "Le nombre minimum de voisins dépasse le nombre d'observations.",
        "en": "The minimum number of neighbours exceeds the number of observations.",
    },
    "mdl.uns.err.unknown_partition_model": {
        "fr": "Modèle de partitionnement inconnu : {model_id}",
        "en": "Unknown clustering model: {model_id}",
    },
    "mdl.uns.err.unknown_detection_model": {
        "fr": "Modèle de détection inconnu : {model_id}",
        "en": "Unknown detection model: {model_id}",
    },
    "mdl.uns.err.model_outside_module": {
        "fr": "Modèle inconnu ou hors du module Non supervisé : {model_id}",
        "en": "Unknown model, or outside the Unsupervised module: {model_id}",
    },
    "mdl.uns.err.model_unavailable": {
        "fr": "Le modèle « {label} » n'est pas encore disponible.",
        "en": "The “{label}” model is not available yet.",
    },
    "mdl.uns.err.all_noise": {
        "fr": "Aucun groupe n'a pu être formé : tous les points ont été classés en bruit. Augmentez le rayon de voisinage ou baissez le nombre minimum de voisins.",
        "en": "No group could be formed: every point was classified as noise. Increase the neighbourhood radius or lower the minimum number of neighbours.",
    },
    "mdl.uns.err.contamination_range": {
        "fr": "La part attendue d'anomalies doit rester entre 0,1 % et 40 %.",
        "en": "The expected share of anomalies must stay between 0.1% and 40%.",
    },
    "mdl.uns.err.projection_need_two_cols": {
        "fr": "Il faut au moins deux colonnes pour projeter le nuage.",
        "en": "At least two columns are needed to project the scatter.",
    },
    "mdl.uns.err.nothing_to_export": {
        "fr": "Aucun résultat non supervisé à exporter : lancez d'abord une analyse.",
        "en": "No unsupervised result to export: run an analysis first.",
    },
    "mdl.uns.err.data_changed": {
        "fr": "Les données ont changé depuis le calcul : relancez l'analyse avant d'exporter.",
        "en": "The data has changed since the computation: rerun the analysis before exporting.",
    },

    # --- Contrôles préalables ---
    "mdl.uns.pc.sample_size.warning": {
        "fr": "{n} observations : un partitionnement sur si peu de lignes donne des groupes instables (ils changent d'une exécution à l'autre). Les résultats sont à lire comme une exploration.",
        "en": "{n} observations: clustering on so few rows yields unstable groups (they change from one run to the next). Read the results as an exploration.",
    },
    "mdl.uns.pc.sample_size.ok": {
        "fr": "{n} observations retenues pour l'analyse.",
        "en": "{n} observations kept for the analysis.",
    },
    "mdl.uns.pc.missing.warning": {
        "fr": "Variables très incomplètes : {vars}. Les valeurs manquantes sont remplacées par la médiane ou la modalité la plus fréquente, ce qui rapproche artificiellement ces observations du centre. Traitez-les au Prétraitement si possible.",
        "en": "Very incomplete variables: {vars}. Missing values are replaced by the median or the most frequent category, which artificially pulls these observations towards the centre. Handle them at the Preprocessing stage if possible.",
    },
    "mdl.uns.pc.missing.ok_some": {
        "fr": "{n} valeur(s) manquante(s) au total, imputées dans le pipeline.",
        "en": "{n} missing value(s) in total, imputed in the pipeline.",
    },
    "mdl.uns.pc.missing.ok_none": {
        "fr": "Aucune valeur manquante dans la sélection.",
        "en": "No missing value in the selection.",
    },
    "mdl.uns.pc.scaling.wide": {
        "fr": "Les variables ont des ordres de grandeur très différents. Elles sont automatiquement standardisées avant le calcul des distances : sans cela, la variable la plus étendue déciderait à elle seule des groupes.",
        "en": "The variables have very different orders of magnitude. They are standardised automatically before the distances are computed: without that, the widest variable would decide the groups on its own.",
    },
    "mdl.uns.pc.scaling.ok": {
        "fr": "Variables numériques standardisées avant le calcul des distances.",
        "en": "Numeric variables standardised before the distances are computed.",
    },
    "mdl.uns.pc.nzv.warning": {
        "fr": "Variables constantes, sans information pour distinguer des groupes : {vars}. Retirez-les de la sélection.",
        "en": "Constant variables, with no information to tell groups apart: {vars}. Remove them from the selection.",
    },
    "mdl.uns.pc.nzv.ok": {
        "fr": "Aucune variable constante dans la sélection.",
        "en": "No constant variable in the selection.",
    },
    "mdl.uns.pc.cardinality.warning_big": {
        "fr": "Variables qualitatives à nombreuses modalités : {vars}. Chaque modalité devient une colonne indicatrice ; au-delà de {max}, ces colonnes pèsent plus lourd que les variables numériques dans la distance. Regroupez les modalités au Prétraitement ou retirez la variable.",
        "en": "Qualitative variables with many categories: {vars}. Each category becomes a dummy column; beyond {max}, these columns weigh more than the numeric variables in the distance. Merge the categories at the Preprocessing stage or remove the variable.",
    },
    "mdl.uns.pc.cardinality.warning_dbscan": {
        "fr": "{n} variable(s) qualitative(s) dans la sélection. Deux observations de modalités différentes sont séparées d'une distance fixe (environ 1,4) par les indicatrices, souvent supérieure au rayon de voisinage : DBSCAN risque alors de découper des groupes par modalité plutôt que par densité. Sur une méthode de densité, préférez des variables numériques, ou augmentez le rayon.",
        "en": "{n} qualitative variable(s) in the selection. Two observations with different categories are separated by a fixed distance (about 1.4) through the dummies, often larger than the neighbourhood radius: DBSCAN may then split groups by category rather than by density. On a density method, prefer numeric variables, or increase the radius.",
    },
    "mdl.uns.pc.cardinality.ok": {
        "fr": "{n} variable(s) qualitative(s), transformée(s) en indicatrices.",
        "en": "{n} qualitative variable(s), turned into dummies.",
    },
    "mdl.uns.pc.dimension.warning": {
        "fr": "{cols} colonnes après transformation pour {n} observations. En grande dimension, toutes les distances se ressemblent et les groupes perdent leur sens. Réduisez le nombre de variables, ou regroupez les modalités des variables qualitatives.",
        "en": "{cols} columns after transformation for {n} observations. In high dimension, all distances look alike and the groups lose their meaning. Reduce the number of variables, or merge the categories of the qualitative variables.",
    },
    "mdl.uns.pc.dimension.ok": {
        "fr": "{cols} colonnes après transformation, pour {n} observations.",
        "en": "{cols} columns after transformation, for {n} observations.",
    },

    # --- Choix du nombre de groupes ---
    "mdl.uns.k.diverge": {
        "fr": "Le coude de l'inertie suggère {elbow} groupes, la silhouette en préfère {sil_k} (silhouette = {sil:.2f}). Les deux critères ne disent pas la même chose : essayez les deux valeurs et retenez celle dont les profils de groupes se racontent le mieux. Aucun critère automatique ne remplace cette lecture.",
        "en": "The elbow of the inertia suggests {elbow} groups, the silhouette prefers {sil_k} (silhouette = {sil:.2f}). The two criteria disagree: try both values and keep the one whose group profiles tell the clearest story. No automatic criterion replaces that reading.",
    },
    "mdl.uns.k.converge": {
        "fr": "Les deux critères convergent vers {sil_k} groupes (silhouette = {sil:.2f}). Vérifiez tout de même que les profils obtenus se distinguent réellement.",
        "en": "Both criteria converge on {sil_k} groups (silhouette = {sil:.2f}). Still check that the resulting profiles really stand apart.",
    },
    "mdl.uns.k.failed": {
        "fr": "Les indices n'ont pas pu être calculés sur cette sélection. Essayez avec davantage d'observations ou moins de variables.",
        "en": "The indices could not be computed on this selection. Try with more observations or fewer variables.",
    },
    "mdl.uns.k.note": {
        "fr": "L'inertie mesure la compacité des groupes : elle baisse mécaniquement quand k augmente, le « coude » est l'endroit où cette baisse ralentit nettement. La silhouette varie de -1 à 1 : au-dessus de 0,5 les groupes sont nets, entre 0,25 et 0,5 ils sont plausibles, en dessous ils se recouvrent largement.",
        "en": "The inertia measures how compact the groups are: it decreases mechanically as k grows, and the “elbow” is where that decrease clearly slows down. The silhouette ranges from -1 to 1: above 0.5 the groups are clear-cut, between 0.25 and 0.5 they are plausible, below that they overlap heavily.",
    },
    "mdl.uns.kdist.message": {
        "fr": "Le décrochage de cette courbe donne un ordre de grandeur pour le rayon de voisinage. Une valeur autour de {knee:.2f} laisserait environ {share:.0f} % des points hors des zones denses, donc classés en bruit. Montez le rayon pour moins de bruit et des groupes plus larges, baissez-le pour l'inverse : c'est le réglage qui décide de tout, essayez-en plusieurs.",
        "en": "Where this curve takes off gives an order of magnitude for the neighbourhood radius. A value around {knee:.2f} would leave about {share:.0f}% of the points outside the dense areas, hence classified as noise. Raise the radius for less noise and wider groups, lower it for the opposite: this is the setting that decides everything, try several.",
    },

    # --- Groupes, qualité, profils ---
    "mdl.uns.group": {"fr": "Groupe {n}", "en": "Group {n}"},
    "mdl.uns.noise_out": {"fr": "Bruit (hors groupe)", "en": "Noise (out of group)"},
    "mdl.uns.quality.single_group": {
        "fr": "Un seul groupe formé : les indices de séparation n'ont pas de sens ici.",
        "en": "Only one group formed: the separation indices are meaningless here.",
    },
    "mdl.uns.verdict.none": {
        "fr": "La silhouette n'a pas pu être calculée sur cette partition.",
        "en": "The silhouette could not be computed on this partition.",
    },
    "mdl.uns.verdict.strong": {
        "fr": "Silhouette = {sil:.2f} : les groupes sont nettement séparés. Chaque observation ressemble bien plus à son groupe qu'au groupe voisin.",
        "en": "Silhouette = {sil:.2f}: the groups are clearly separated. Each observation resembles its own group far more than the neighbouring one.",
    },
    "mdl.uns.verdict.plausible": {
        "fr": "Silhouette = {sil:.2f} : structure plausible mais imparfaite. Les groupes existent, avec des zones de recouvrement. Regardez les profils avant de conclure.",
        "en": "Silhouette = {sil:.2f}: plausible but imperfect structure. The groups exist, with areas of overlap. Look at the profiles before concluding.",
    },
    "mdl.uns.verdict.weak": {
        "fr": "Silhouette = {sil:.2f} : les groupes se recouvrent largement. Le partitionnement découpe un nuage continu plutôt qu'il ne révèle des groupes naturels. C'est parfois utile (segmenter pour agir), mais ne présentez pas ces groupes comme une découverte.",
        "en": "Silhouette = {sil:.2f}: the groups overlap heavily. The clustering cuts up a continuous cloud rather than revealing natural groups. That is sometimes useful (segmenting to act), but do not present these groups as a discovery.",
    },
    "mdl.uns.verdict.negative": {
        "fr": "Silhouette = {sil:.2f}, négative : beaucoup d'observations sont plus proches d'un autre groupe que du leur. Cette partition n'est pas exploitable, changez de nombre de groupes ou de variables.",
        "en": "Silhouette = {sil:.2f}, negative: many observations are closer to another group than to their own. This partition is not usable; change the number of groups or the variables.",
    },
    "mdl.uns.profiles.note": {
        "fr": "Les moyennes sont exprimées dans les unités d'origine. L'écart au niveau d'ensemble est donné en écarts-types : au-delà de 0,5 en valeur absolue, la variable distingue vraiment le groupe.",
        "en": "The means are expressed in the original units. The gap to the overall level is given in standard deviations: beyond 0.5 in absolute value, the variable really sets the group apart.",
    },
    "mdl.uns.highlight.above": {"fr": "au-dessus", "en": "above"},
    "mdl.uns.highlight.below": {"fr": "en dessous", "en": "below"},
    "mdl.uns.highlight.trait": {
        "fr": "{variable} nettement {direction} de la moyenne",
        "en": "{variable} clearly {direction} the mean",
    },
    "mdl.uns.highlight.phrase": {
        "fr": "Groupe {n} : {traits}.",
        "en": "Group {n}: {traits}.",
    },
    "mdl.uns.highlight.none": {
        "fr": "Groupe {n} : aucune variable numérique ne l'écarte nettement de l'ensemble ; il se distingue peut-être par ses variables qualitatives.",
        "en": "Group {n}: no numeric variable clearly sets it apart from the whole; it may stand out through its qualitative variables.",
    },
    "mdl.uns.dendro.with_suggestion": {
        "fr": "Chaque barre horizontale est une fusion de deux groupes ; sa hauteur est la distance à laquelle elle a lieu. Coupez l'arbre là où un grand saut vertical sépare deux fusions : c'est le signe que l'on réunit des groupes qui n'ont plus grand-chose en commun. Ici, le plus grand saut suggère {n} groupes.",
        "en": "Each horizontal bar is a merge of two groups; its height is the distance at which it happens. Cut the tree where a large vertical jump separates two merges: that is the sign that groups with little in common are being joined. Here, the largest jump suggests {n} groups.",
    },
    "mdl.uns.dendro.plain": {
        "fr": "Coupez l'arbre là où un grand saut vertical sépare deux fusions.",
        "en": "Cut the tree where a large vertical jump separates two merges.",
    },

    # --- Projection ---
    "mdl.uns.proj.reliable": {
        "fr": "Les deux axes portent l'essentiel de l'information : l'image est fidèle.",
        "en": "The two axes carry most of the information: the picture is faithful.",
    },
    "mdl.uns.proj.partial": {
        "fr": "Les deux axes ne portent qu'une partie de l'information : des groupes qui se chevauchent à l'écran peuvent être bien séparés dans l'espace complet.",
        "en": "The two axes carry only part of the information: groups that overlap on screen can be well separated in the full space.",
    },
    "mdl.uns.proj.weak": {
        "fr": "Les deux axes portent peu d'information : cette image est indicative, ne jugez pas la qualité des groupes dessus. Fiez-vous à la silhouette et aux profils.",
        "en": "The two axes carry little information: this picture is indicative, do not judge the quality of the groups on it. Rely on the silhouette and the profiles.",
    },
    "mdl.uns.proj.message": {
        "fr": "Axe 1 : {a1:.1f} % de l'information, axe 2 : {a2:.1f} %, soit {total:.1f} % à eux deux. {reliability}",
        "en": "Axis 1: {a1:.1f}% of the information, axis 2: {a2:.1f}%, i.e. {total:.1f}% for the two. {reliability}",
    },
    "mdl.uns.proj.normal": {"fr": "Normal", "en": "Normal"},
    "mdl.uns.proj.anomaly": {"fr": "Anomalie", "en": "Anomaly"},

    # --- Messages de résultat ---
    "mdl.uns.clustering.formed": {
        "fr": "{k} groupe(s) formé(s) sur {n} observations.",
        "en": "{k} group(s) formed out of {n} observations.",
    },
    "mdl.uns.clustering.noise": {
        "fr": "{n_noise} observation(s) classée(s) en bruit ({share:.1f} %), c'est-à-dire hors de toute zone dense. C'est une réponse honnête de la méthode, pas un échec : DBSCAN n'oblige aucun point à rejoindre un groupe.",
        "en": "{n_noise} observation(s) classified as noise ({share:.1f}%), i.e. outside any dense area. This is an honest answer from the method, not a failure: DBSCAN forces no point to join a group.",
    },
    "mdl.uns.clustering.noise_high": {
        "fr": "Une part de bruit aussi élevée signale un rayon de voisinage trop petit : augmentez-le pour retrouver une structure.",
        "en": "Such a high share of noise signals a neighbourhood radius that is too small: increase it to recover a structure.",
    },
    "mdl.uns.clustering.read_profiles": {
        "fr": "Les groupes n'ont de sens que par leurs profils : lisez le tableau des profils avant de leur donner un nom.",
        "en": "Groups only make sense through their profiles: read the profile table before naming them.",
    },
    "mdl.uns.anomaly.message": {
        "fr": "{n_anom} observation(s) signalée(s) sur {n}, soit {share:.1f} %. Ce nombre découle directement de la part d'anomalies que vous avez annoncée : l'algorithme classe les observations de la plus atypique à la moins atypique, puis coupe à la proportion demandée. Il ne découvre pas un nombre « vrai » d'anomalies. Regardez la distribution des scores : si la coupure tombe dans un creux, la séparation est nette ; si elle tombe au milieu d'un tas, elle est arbitraire.",
        "en": "{n_anom} observation(s) flagged out of {n}, i.e. {share:.1f}%. This number follows directly from the share of anomalies you declared: the algorithm ranks the observations from the most to the least atypical, then cuts at the requested proportion. It does not discover a “true” number of anomalies. Look at the score distribution: if the cut falls in a dip, the separation is clear; if it falls in the middle of a heap, it is arbitrary.",
    },
    "mdl.uns.anomaly.note": {
        "fr": "Une observation signalée n'est pas forcément une erreur : ce peut être un cas rare mais parfaitement réel. Vérifiez-la avant de la corriger ou de l'écarter.",
        "en": "A flagged observation is not necessarily an error: it may be a rare but perfectly real case. Check it before correcting or discarding it.",
    },

    # --- Export CSV ---
    "mdl.uns.export.col_group": {"fr": "groupe", "en": "group"},
    "mdl.uns.export.col_anomaly": {"fr": "anomalie", "en": "anomaly"},
    "mdl.uns.export.col_score": {"fr": "score_anomalie", "en": "anomaly_score"},
    "mdl.uns.export.noise": {"fr": "Bruit", "en": "Noise"},
    "mdl.uns.export.yes": {"fr": "oui", "en": "yes"},
    "mdl.uns.export.no": {"fr": "non", "en": "no"},

    # ==================================================================
    #  Modèles spécialisés — analyse de survie (ml_survival.py)
    # ==================================================================
    "mdl.surv.err.missing_vars": {
        "fr": "Variables absentes des données actuelles : {names}. Revoyez la sélection des variables.",
        "en": "Variables missing from the current data: {names}. Review the variable selection.",
    },
    "mdl.surv.err.too_few_obs": {
        "fr": "Trop peu d'observations exploitables ({n}) : vérifiez que la durée est bien numérique et positive, et que l'indicateur d'événement est renseigné.",
        "en": "Too few usable observations ({n}): check that the duration is numeric and positive, and that the event indicator is filled in.",
    },
    "mdl.surv.err.no_events": {
        "fr": "Aucun événement observé dans ces données : toutes les observations sont censurées. Une courbe de survie ne peut alors rien estimer. Vérifiez la variable d'événement et la modalité qui la définit.",
        "en": "No event observed in this data: every observation is censored. A survival curve then cannot estimate anything. Check the event variable and the category that defines it.",
    },
    "mdl.surv.err.too_many_groups": {
        "fr": "La variable de groupe a {k} modalités, au-delà de la limite de {max}. Au-delà, les courbes se superposent et deviennent illisibles ; regroupez les modalités au Prétraitement.",
        "en": "The group variable has {k} categories, beyond the limit of {max}. Past that, the curves overlap and become unreadable; merge the categories in Preprocessing.",
    },
    "mdl.surv.err.not_binary_indicator": {
        "fr": "La variable « {name} » n'est pas un indicateur 0/1. Précisez quelle modalité correspond à l'événement observé (par exemple « décès », « panne », « oui »).",
        "en": "The variable “{name}” is not a 0/1 indicator. Specify which category corresponds to the observed event (for example “death”, “failure”, “yes”).",
    },
    "mdl.surv.err.event_var_absent": {
        "fr": "La variable « {name} » n'existe pas dans les données.",
        "en": "The variable “{name}” does not exist in the data.",
    },
    "mdl.surv.event.auto": {
        "fr": "Cette variable est déjà un indicateur 0/1 : 1 signifie que l'événement a été observé, 0 que l'observation est censurée.",
        "en": "This variable is already a 0/1 indicator: 1 means the event was observed, 0 that the observation is censored.",
    },
    "mdl.surv.event.needs_choice": {
        "fr": "Indiquez la modalité qui signale que l'événement s'est produit. Toutes les autres seront traitées comme des observations censurées, c'est-à-dire encore en cours de suivi à la fin de l'observation.",
        "en": "Indicate the category that signals the event occurred. All others will be treated as censored observations, i.e. still under follow-up at the end of the observation.",
    },
    "mdl.surv.km.group_all": {"fr": "Ensemble", "en": "Overall"},
    "mdl.surv.km.note": {
        "fr": "La courbe descend d'une marche à chaque événement observé ; les petits repères signalent les observations censurées, encore en cours de suivi au moment où on les perd de vue. Plus on va vers la droite, moins il reste de sujets à risque : la fin de la courbe repose sur peu de monde et son intervalle de confiance s'élargit. Ne commentez jamais la queue d'une courbe sans regarder le nombre de sujets restants.",
        "en": "The curve steps down at each observed event; the small ticks mark censored observations, still under follow-up when they are lost to view. The further right you go, the fewer subjects remain at risk: the end of the curve rests on few people and its confidence interval widens. Never comment on the tail of a curve without looking at the number of remaining subjects.",
    },
    "mdl.surv.km.median_reached": {
        "fr": "Médiane de survie : {value}. La moitié des sujets a connu l'événement avant cette durée.",
        "en": "Median survival: {value}. Half of the subjects experienced the event before this duration.",
    },
    "mdl.surv.km.median_not_reached": {
        "fr": "La médiane de survie n'est pas atteinte : à la fin du suivi, plus de la moitié des sujets n'avait pas encore connu l'événement. Ce n'est pas une lacune du calcul, c'est une information sur la durée d'observation.",
        "en": "The median survival is not reached: at the end of follow-up, more than half of the subjects had not yet experienced the event. This is not a gap in the calculation, it is information about the observation period.",
    },
    "mdl.surv.km.msg.head": {
        "fr": "{n} observations, {n_events} événement(s) observé(s) et {n_censored} observation(s) censurée(s) ({share:.1f} %).",
        "en": "{n} observations, {n_events} observed event(s) and {n_censored} censored observation(s) ({share:.1f}%).",
    },
    "mdl.surv.km.msg.censoring_high": {
        "fr": "La censure est très forte : l'essentiel de la courbe repose sur peu d'événements, et les estimations tardives sont fragiles.",
        "en": "Censoring is very heavy: most of the curve rests on few events, and late estimates are fragile.",
    },
    "mdl.surv.km.msg.censoring_low": {
        "fr": "La censure est faible : presque tous les sujets ont connu l'événement pendant le suivi.",
        "en": "Censoring is light: almost all subjects experienced the event during follow-up.",
    },
    "mdl.surv.km.msg.median_unreached": {
        "fr": "Médiane non atteinte pour : {names}. Le suivi s'est arrêté avant que la moitié des sujets ait connu l'événement.",
        "en": "Median not reached for: {names}. Follow-up stopped before half of the subjects had experienced the event.",
    },
    "mdl.surv.km.msg.group_hint": {
        "fr": "Les écarts entre courbes se jugent avec le test du log-rank, pas à l'œil : deux courbes qui se croisent peuvent parfaitement ne pas différer.",
        "en": "Differences between curves are judged with the log-rank test, not by eye: two curves that cross may perfectly well not differ.",
    },
    "mdl.surv.logrank.err.needs_group": {
        "fr": "Le test du log-rank compare des groupes : choisissez une variable de groupe.",
        "en": "The log-rank test compares groups: choose a group variable.",
    },
    "mdl.surv.logrank.err.single_group": {
        "fr": "La variable de groupe ne compte qu'une seule modalité : il n'y a rien à comparer.",
        "en": "The group variable has only one category: there is nothing to compare.",
    },
    "mdl.surv.logrank.verdict.head": {
        "fr": "Test du log-rank : khi-deux = {chisq:.3f}, {ddl} degré(s) de liberté, p = {p:.4g}. ",
        "en": "Log-rank test: chi-square = {chisq:.3f}, {ddl} degree(s) of freedom, p = {p:.4g}. ",
    },
    "mdl.surv.logrank.verdict.diff": {
        "fr": "Les courbes de survie diffèrent significativement entre groupes : la durée avant l'événement dépend du groupe.",
        "en": "The survival curves differ significantly between groups: the time to the event depends on the group.",
    },
    "mdl.surv.logrank.verdict.nodiff": {
        "fr": "Rien ne permet de conclure à une différence entre les courbes. Cela ne prouve pas qu'elles sont identiques : avec peu d'événements, le test manque de puissance.",
        "en": "Nothing supports concluding that the curves differ. This does not prove they are identical: with few events, the test lacks power.",
    },
    "mdl.surv.logrank.note": {
        "fr": "Le log-rank compare les courbes sur TOUTE leur longueur, en pondérant chaque instant par le nombre de sujets encore à risque. Il perd sa pertinence quand les courbes se croisent : l'avance prise par un groupe au début compense alors son retard ensuite, et le test ne voit rien.",
        "en": "The log-rank test compares the curves over their WHOLE length, weighting each moment by the number of subjects still at risk. It loses relevance when the curves cross: the lead one group takes early then offsets its later lag, and the test sees nothing.",
    },
    "mdl.surv.cox.err.no_covariates": {
        "fr": "Choisissez au moins une variable explicative pour le modèle de Cox.",
        "en": "Choose at least one explanatory variable for the Cox model.",
    },
    "mdl.surv.cox.err.too_few_obs": {
        "fr": "Trop peu d'observations complètes pour ajuster un modèle de Cox.",
        "en": "Too few complete observations to fit a Cox model.",
    },
    "mdl.surv.cox.err.constant_covariates": {
        "fr": "Toutes les variables explicatives retenues sont constantes : rien à estimer.",
        "en": "All selected explanatory variables are constant: nothing to estimate.",
    },
    "mdl.surv.cox.err.fit_failed": {
        "fr": "L'ajustement du modèle de Cox a échoué ({error}). Vérifiez les variables retenues : une variable qui prédit parfaitement l'événement, ou deux variables redondantes, empêchent l'estimation.",
        "en": "Fitting the Cox model failed ({error}). Check the selected variables: a variable that perfectly predicts the event, or two redundant variables, prevent estimation.",
    },
    "mdl.surv.cox.warn.events_per_var": {
        "fr": "{n_events} événement(s) pour {n_vars} coefficient(s) estimé(s), soit {ratio:.1f} par coefficient. En dessous d'une dizaine, les coefficients sont instables et leurs intervalles trompeusement étroits. Retirez des variables ou interprétez avec beaucoup de prudence.",
        "en": "{n_events} event(s) for {n_vars} estimated coefficient(s), i.e. {ratio:.1f} per coefficient. Below about ten, the coefficients are unstable and their intervals deceptively narrow. Remove variables or interpret with great caution.",
    },
    "mdl.surv.cox.warn.dropped": {
        "fr": "{n} observation(s) écartée(s) faute de durée ou d'événement exploitable.",
        "en": "{n} observation(s) dropped for lack of a usable duration or event.",
    },
    "mdl.surv.cox.message": {
        "fr": "Modèle de Cox ajusté sur {n} observations et {n_events} événement(s). Un rapport de risque supérieur à 1 signale un risque instantané plus élevé, donc un événement qui survient plus tôt ; inférieur à 1, l'inverse. Le modèle ne suppose aucune forme particulière pour le risque de base : il ne suppose que sa PROPORTIONNALITÉ entre individus, hypothèse contrôlée ci-dessous.",
        "en": "Cox model fitted on {n} observations and {n_events} event(s). A hazard ratio above 1 signals a higher instantaneous risk, hence an event that occurs earlier; below 1, the opposite. The model assumes no particular shape for the baseline hazard: it only assumes its PROPORTIONALITY between individuals, an assumption checked below.",
    },
    "mdl.surv.cox.concordance_note": {
        "fr": "Concordance = {value:.3f}. C'est la part des paires d'individus dont le modèle classe correctement l'ordre de survenue. 0,5 correspond au hasard ; au-delà de 0,7, le modèle ordonne utilement les risques.",
        "en": "Concordance = {value:.3f}. This is the share of pairs of individuals for which the model correctly orders the time of occurrence. 0.5 is chance; above 0.7, the model usefully ranks the risks.",
    },
    "mdl.surv.cox.hr.not_significant": {
        "fr": "Rapport de risque estimé à {hr:.3g}, sans différence statistiquement établie (p > 0,05) : cette variable n'a pas d'effet démontré ici.",
        "en": "Hazard ratio estimated at {hr:.3g}, with no statistically established difference (p > 0.05): this variable has no demonstrated effect here.",
    },
    "mdl.surv.cox.hr.for_modality": {
        "fr": "pour cette modalité, comparée à la modalité de référence",
        "en": "for this category, compared with the reference category",
    },
    "mdl.surv.cox.hr.per_unit": {"fr": "pour une unité de plus", "en": "per additional unit"},
    "mdl.surv.cox.hr.increase": {
        "fr": "Risque multiplié par {hr:.3g} {when} : l'événement survient plus tôt.",
        "en": "Risk multiplied by {hr:.3g} {when}: the event occurs earlier.",
    },
    "mdl.surv.cox.hr.decrease": {
        "fr": "Risque multiplié par {hr:.3g} {when}, soit une baisse de {drop:.0f} % : l'événement survient plus tard.",
        "en": "Risk multiplied by {hr:.3g} {when}, i.e. a drop of {drop:.0f}%: the event occurs later.",
    },
    "mdl.surv.ph.err.not_computable": {
        "fr": "Le contrôle des risques proportionnels n'a pas pu être calculé sur ce modèle.",
        "en": "The proportional-hazards check could not be computed on this model.",
    },
    "mdl.surv.ph.err.too_few_events": {
        "fr": "Trop peu d'événements pour contrôler l'hypothèse des risques proportionnels.",
        "en": "Too few events to check the proportional-hazards assumption.",
    },
    "mdl.surv.ph.err.same_instant": {
        "fr": "Tous les événements surviennent au même instant : le contrôle est sans objet.",
        "en": "All events occur at the same instant: the check is moot.",
    },
    "mdl.surv.ph.doubt": {
        "fr": "Hypothèse des risques proportionnels mise en doute pour : {names}. L'effet de ces variables change au cours du temps, et le rapport de risque unique affiché en fait une moyenne trompeuse. Deux issues honnêtes : stratifier l'analyse sur ces variables, ou présenter des courbes de Kaplan-Meier séparées plutôt qu'un coefficient de Cox.",
        "en": "The proportional-hazards assumption is in doubt for: {names}. The effect of these variables changes over time, and the single hazard ratio shown turns it into a misleading average. Two honest options: stratify the analysis on these variables, or present separate Kaplan-Meier curves rather than a Cox coefficient.",
    },
    "mdl.surv.ph.ok": {
        "fr": "Aucune variable ne montre de tendance temporelle dans ses résidus : l'hypothèse des risques proportionnels tient à peu près, les rapports de risque sont interprétables tels quels.",
        "en": "No variable shows a time trend in its residuals: the proportional-hazards assumption roughly holds, the hazard ratios are interpretable as they stand.",
    },
    "mdl.surv.ph.note": {
        "fr": "Test de Grambsch-Therneau : les résidus de Schoenfeld, remis à l'échelle, sont confrontés au rang des temps d'événement. Une corrélation positive signale un effet qui se renforce avec le temps, négative un effet qui s'estompe. Le seuil de 5 % s'applique variable par variable.",
        "en": "Grambsch-Therneau test: the scaled Schoenfeld residuals are compared with the rank of the event times. A positive correlation signals an effect that strengthens over time, a negative one an effect that fades. The 5% threshold applies variable by variable.",
    },

    # ==================================================================
    #  Modèles spécialisés — règles d'association (ml_association.py)
    # ==================================================================
    "mdl.assoc.item_join": {"fr": " et ", "en": " and "},
    "mdl.assoc.err.long_needs_two_cols": {
        "fr": "Le format long demande deux colonnes : l'identifiant de transaction et l'article.",
        "en": "The long format needs two columns: the transaction id and the item.",
    },
    "mdl.assoc.err.col_absent": {
        "fr": "La colonne « {col} » n'existe pas dans les données.",
        "en": "The column “{col}” does not exist in the data.",
    },
    "mdl.assoc.err.wide_needs_cols": {
        "fr": "Choisissez au moins deux colonnes à transformer en articles.",
        "en": "Choose at least two columns to turn into items.",
    },
    "mdl.assoc.err.cols_absent": {"fr": "Colonnes absentes : {names}", "en": "Missing columns: {names}"},
    "mdl.assoc.err.wide_needs_two": {
        "fr": "Une règle relie au moins deux articles : retenez au moins deux colonnes.",
        "en": "A rule links at least two items: keep at least two columns.",
    },
    "mdl.assoc.err.unknown_layout": {
        "fr": "Format inconnu : utilisez « long » ou « wide ».",
        "en": "Unknown format: use “long” or “wide”.",
    },
    "mdl.assoc.err.too_few_transactions": {
        "fr": "Seulement {n} transaction(s) exploitable(s) : trop peu pour dégager une régularité. Vérifiez le format et les colonnes retenues.",
        "en": "Only {n} usable transaction(s): too few to reveal a pattern. Check the format and the selected columns.",
    },
    "mdl.assoc.err.too_many_candidates": {
        "fr": "La recherche a dépassé {max} combinaisons candidates. Le support minimum est trop bas pour ces données : remontez-le, ou réduisez la taille maximale des combinaisons.",
        "en": "The search exceeded {max} candidate itemsets. The minimum support is too low for this data: raise it, or reduce the maximum itemset size.",
    },
    "mdl.assoc.err.support_range": {
        "fr": "Le support minimum doit rester entre 0,1 % et 90 %.",
        "en": "The minimum support must stay between 0.1% and 90%.",
    },
    "mdl.assoc.err.confidence_range": {
        "fr": "La confiance minimale doit être comprise entre 0 et 1.",
        "en": "The minimum confidence must be between 0 and 1.",
    },
    "mdl.assoc.err.max_size_range": {
        "fr": "La taille maximale des combinaisons doit être entre 2 et {max}.",
        "en": "The maximum itemset size must be between 2 and {max}.",
    },
    "mdl.assoc.err.no_frequent": {
        "fr": "Aucun article n'atteint le support minimum de {support:.1f} %. Baissez-le : sur des données très dispersées, un seuil de quelques pour cent est souvent nécessaire.",
        "en": "No item reaches the minimum support of {support:.1f}%. Lower it: on very sparse data, a threshold of a few percent is often needed.",
    },
    "mdl.assoc.err.nothing_to_export": {
        "fr": "Aucune règle à exporter : lancez d'abord une recherche.",
        "en": "No rule to export: run a search first.",
    },
    "mdl.assoc.warn.many_items": {
        "fr": "{n} articles distincts, au-delà de la limite de {max}. Seuls les {max} plus fréquents seront retenus. Si ce nombre vient d'une variable continue transformée en articles, retirez-la : chaque valeur y forme un article unique, sans aucun support.",
        "en": "{n} distinct items, beyond the limit of {max}. Only the {max} most frequent will be kept. If this number comes from a continuous variable turned into items, remove it: each value forms a unique item, with no support at all.",
    },
    "mdl.assoc.warn.many_rare": {
        "fr": "{rare} articles sur {total} apparaissent dans moins de 1 % des transactions. Avec un support minimum raisonnable, ils disparaîtront tous ; c'est normal, et c'est même le but de la méthode.",
        "en": "{rare} of {total} items appear in fewer than 1% of transactions. With a reasonable minimum support they will all disappear; this is normal, and is in fact the point of the method.",
    },
    "mdl.assoc.warn.short_baskets": {
        "fr": "Les transactions contiennent en moyenne {mean:.1f} article(s). Une règle relie au moins deux articles : avec des paniers aussi courts, peu de règles apparaîtront.",
        "en": "Transactions contain {mean:.1f} item(s) on average. A rule links at least two items: with baskets this short, few rules will appear.",
    },
    "mdl.assoc.preview.message": {
        "fr": "{n} transaction(s), {n_items} article(s) distinct(s), {mean:.1f} article(s) par transaction en moyenne. Le support minimum décide de tout : trop haut, on ne trouve que l'évidence ; trop bas, le calcul explose et sort des coïncidences.",
        "en": "{n} transaction(s), {n_items} distinct item(s), {mean:.1f} item(s) per transaction on average. The minimum support decides everything: too high, you only find the obvious; too low, the computation blows up and returns coincidences.",
    },
    "mdl.assoc.reading.base": {
        "fr": "Dans {support} % des transactions on trouve « {left} » avec « {right} ». Quand « {left} » est présent, « {right} » l'est aussi {confidence} % du temps",
        "en": "In {support}% of transactions “{left}” is found together with “{right}”. When “{left}” is present, “{right}” is too {confidence}% of the time",
    },
    "mdl.assoc.reading.lift_high": {
        "fr": ", soit {lift:.2f} fois plus souvent que si les deux étaient indépendants.",
        "en": ", i.e. {lift:.2f} times more often than if the two were independent.",
    },
    "mdl.assoc.reading.lift_low": {
        "fr": ", soit moins souvent que le hasard ne le voudrait (lift = {lift:.2f}).",
        "en": ", i.e. less often than chance would have it (lift = {lift:.2f}).",
    },
    "mdl.assoc.reading.lift_neutral": {
        "fr": ", ce qui correspond à peu près au hasard : la règle n'apprend rien.",
        "en": ", which is about what chance would give: the rule teaches nothing.",
    },
    "mdl.assoc.msg.head": {
        "fr": "{n_itemsets} combinaison(s) fréquente(s) et {n_rules} règle(s) retenue(s) sur {n} transaction(s), au seuil de support de {support:.1f} %.",
        "en": "{n_itemsets} frequent itemset(s) and {n_rules} rule(s) kept over {n} transaction(s), at a support threshold of {support:.1f}%.",
    },
    "mdl.assoc.msg.none": {
        "fr": "Aucune règle ne franchit les seuils demandés. Baissez la confiance minimale avant de toucher au support : c'est elle qui filtre le plus fort.",
        "en": "No rule clears the requested thresholds. Lower the minimum confidence before touching the support: it is what filters the hardest.",
    },
    "mdl.assoc.msg.truncated": {
        "fr": "Seules les {max} meilleures règles (par lift) sont affichées. Remontez les seuils pour obtenir une liste que l'on peut réellement lire.",
        "en": "Only the {max} best rules (by lift) are shown. Raise the thresholds to get a list you can actually read.",
    },
    "mdl.assoc.msg.few": {
        "fr": "Attention, {n} transactions seulement : sur si peu de cas, une règle peut reposer sur une poignée de coïncidences.",
        "en": "Careful, only {n} transactions: on so few cases, a rule may rest on a handful of coincidences.",
    },
    "mdl.assoc.note": {
        "fr": "Le LIFT est la mesure qui compte. Une confiance élevée peut n'être qu'un effet de fréquence : si un article figure dans 90 % des transactions, presque toutes les règles qui le concluent auront 90 % de confiance sans rien apprendre. Le lift corrige cela en comparant la confiance à ce que donnerait le hasard : au-dessus de 1, les articles apparaissent ensemble plus souvent que s'ils étaient indépendants ; à 1, ils sont indépendants ; en dessous, ils s'excluent plutôt.",
        "en": "LIFT is the measure that matters. A high confidence may be nothing but a frequency effect: if an item appears in 90% of transactions, almost every rule concluding it will have 90% confidence without teaching anything. Lift corrects this by comparing the confidence with what chance would give: above 1, the items appear together more often than if they were independent; at 1, they are independent; below, they rather exclude each other.",
    },
    "mdl.assoc.causality_note": {
        "fr": "Une règle d'association n'établit aucune causalité et n'a pas de sens de lecture privilégié : « A vers B » et « B vers A » décrivent la même cooccurrence, avec des confiances différentes. Le lift, lui, est identique dans les deux sens.",
        "en": "An association rule establishes no causality and has no preferred reading direction: “A to B” and “B to A” describe the same co-occurrence, with different confidences. Lift, on the other hand, is identical in both directions.",
    },
    "mdl.assoc.export.if": {"fr": "si", "en": "if"},
    "mdl.assoc.export.then": {"fr": "alors", "en": "then"},
    "mdl.assoc.export.support": {"fr": "support", "en": "support"},
    "mdl.assoc.export.confidence": {"fr": "confiance", "en": "confidence"},
    "mdl.assoc.export.transactions": {"fr": "transactions", "en": "transactions"},

    # ==================================================================
    #  Régression de comptage (ml_count.py)
    # ==================================================================
    "mdl.cnt.kind.poisson": {"fr": "Poisson", "en": "Poisson"},
    "mdl.cnt.kind.negbin": {"fr": "binomiale négative", "en": "negative binomial"},
    "mdl.cnt.kind.zip": {"fr": "Poisson à inflation de zéros", "en": "zero-inflated Poisson"},
    "mdl.cnt.kind.zinb": {
        "fr": "binomiale négative à inflation de zéros",
        "en": "zero-inflated negative binomial",
    },
    "mdl.cnt.err.no_convergence_model": {
        "fr": "L'estimation n'a pas convergé sur ces données pour ce modèle. Essayez avec moins de variables explicatives, davantage d'observations, ou un modèle plus simple (Poisson, binomiale négative) avant les versions à inflation de zéros.",
        "en": "Estimation did not converge on this data for this model. Try fewer explanatory variables, more observations, or a simpler model (Poisson, negative binomial) before the zero-inflated versions.",
    },
    "mdl.cnt.err.no_convergence": {
        "fr": "L'estimation n'a pas convergé sur ces données. Vérifiez la cible et les variables explicatives choisies.",
        "en": "Estimation did not converge on this data. Check the target and the chosen explanatory variables.",
    },
    "mdl.cnt.err.target_not_count": {
        "fr": "La régression de comptage exige une cible entière et non négative (nombre d'événements). Vérifiez la variable choisie, ou revenez à la régression continue standard / positive asymétrique.",
        "en": "Count regression requires a non-negative integer target (number of events). Check the chosen variable, or switch back to standard / skewed-positive continuous regression.",
    },
    "mdl.cnt.err.too_few_obs_cv": {
        "fr": "Trop peu d'observations d'entraînement valides pour une validation croisée fiable.",
        "en": "Too few valid training observations for a reliable cross-validation.",
    },
    "mdl.cnt.err.no_features": {
        "fr": "Aucune variable explicative exploitable après prétraitement (toutes quasi constantes).",
        "en": "No usable explanatory variable after preprocessing (all near-constant).",
    },
    "mdl.cnt.err.already_frozen": {
        "fr": "Ce modèle est déjà figé : il a été évalué sur le jeu de test. Pour continuer à expérimenter, entraînez un nouveau modèle (on n'optimise jamais sur le test).",
        "en": "This model is already frozen: it has been evaluated on the test set. To keep experimenting, train a new model (never optimise on the test set).",
    },
    "mdl.cnt.err.no_valid_test": {
        "fr": "Le jeu de test ne contient aucune observation valide.",
        "en": "The test set contains no valid observation.",
    },
    "mdl.cnt.err.missing_predict_cols": {
        "fr": "Colonnes manquantes dans les données à prédire : {names}",
        "en": "Missing columns in the data to predict: {names}",
    },
    "mdl.cnt.param.dispersion": {"fr": "Dispersion (alpha)", "en": "Dispersion (alpha)"},
    "mdl.cnt.param.inflation": {"fr": "Inflation : {base}", "en": "Inflation: {base}"},
    "mdl.cnt.disp.not_computable": {
        "fr": "Le test de surdispersion n'a pas pu être calculé sur ces données.",
        "en": "The overdispersion test could not be computed on this data.",
    },
    "mdl.cnt.disp.detected": {
        "fr": "Le test de Cameron-Trivedi détecte une surdispersion significative (coefficient positif, p < 0,05) : la binomiale négative est préférable au Poisson.",
        "en": "The Cameron-Trivedi test detects significant overdispersion (positive coefficient, p < 0.05): the negative binomial is preferable to Poisson.",
    },
    "mdl.cnt.disp.none": {
        "fr": "Le test de Cameron-Trivedi ne détecte pas de surdispersion significative : le Poisson est adapté.",
        "en": "The Cameron-Trivedi test detects no significant overdispersion: Poisson is suitable.",
    },
    "mdl.cnt.summary.infl_note": {
        "fr": "Les coefficients d'inflation s'interprètent comme des odds ratios : probabilité d'appartenir au groupe des « zéros structurels » (jamais d'événement).",
        "en": "The inflation coefficients are read as odds ratios: the probability of belonging to the group of “structural zeros” (never an event).",
    },
    "mdl.cnt.summary.message": {
        "fr": "Modèle {kind} estimé sur {n} observations. Un IRR (ratio de taux) > 1 augmente le nombre attendu d'événements, < 1 le diminue.",
        "en": "A {kind} model estimated on {n} observations. An IRR (rate ratio) > 1 increases the expected number of events, < 1 decreases it.",
    },
    "mdl.cnt.summary.deviance_note": {
        "fr": "La déviance est calculée par rapport au modèle saturé de Poisson (repère comparatif commun aux quatre modèles de comptage) ; pour arbitrer entre eux, privilégiez l'AIC et le BIC, fondés sur la vraisemblance exacte de chaque modèle (plus petit = meilleur).",
        "en": "The deviance is computed against the saturated Poisson model (a common comparison benchmark for the four count models); to arbitrate between them, favour AIC and BIC, based on each model's exact likelihood (smaller = better).",
    },
    "mdl.cnt.pc.and": {"fr": " et ", "en": " and "},
    "mdl.cnt.pc.target.negatives": {
        "fr": "elle contient des valeurs négatives",
        "en": "it contains negative values",
    },
    "mdl.cnt.pc.target.non_integers": {
        "fr": "elle contient des valeurs non entières",
        "en": "it contains non-integer values",
    },
    "mdl.cnt.pc.target.error": {
        "fr": "La cible ne ressemble pas à un comptage (entiers non négatifs) : {problems}. Utilisez la régression continue standard, ou le sous-module « Positive asymétrique » si la cible est strictement positive et continue.",
        "en": "The target does not look like a count (non-negative integers): {problems}. Use standard continuous regression, or the “Skewed positive” submodule if the target is strictly positive and continuous.",
    },
    "mdl.cnt.pc.target.ok": {
        "fr": "La cible est bien un comptage : des entiers non négatifs (nombre d'événements).",
        "en": "The target is indeed a count: non-negative integers (number of events).",
    },
    "mdl.cnt.pc.target.dropped": {
        "fr": "({n} valeur(s) non numérique(s) écartée(s) pour ce contrôle.)",
        "en": "({n} non-numeric value(s) dropped for this check.)",
    },
    "mdl.cnt.pc.overdisp.no_ratio": {
        "fr": "Moyenne nulle ou négative : impossible de calculer le ratio variance/moyenne.",
        "en": "Zero or negative mean: the variance/mean ratio cannot be computed.",
    },
    "mdl.cnt.pc.overdisp.ok": {
        "fr": "Variance ≈ moyenne (ratio variance/moyenne = {ratio:.2f}) : équidispersion, le Poisson est adapté. Règle de décision : ratio proche de 1 → Poisson ; nettement supérieur à 1 → binomiale négative.",
        "en": "Variance ≈ mean (variance/mean ratio = {ratio:.2f}): equidispersion, Poisson is suitable. Decision rule: ratio near 1 → Poisson; clearly above 1 → negative binomial.",
    },
    "mdl.cnt.pc.overdisp.warning": {
        "fr": "Variance nettement supérieure à la moyenne (ratio = {ratio:.2f}) : surdispersion. Règle de décision : ratio proche de 1 → Poisson ; nettement supérieur à 1 → binomiale négative (recommandée ici).",
        "en": "Variance clearly above the mean (ratio = {ratio:.2f}): overdispersion. Decision rule: ratio near 1 → Poisson; clearly above 1 → negative binomial (recommended here).",
    },
    "mdl.cnt.pc.zeros.warning": {
        "fr": "Part de zéros observée = {observed:.1f} % contre {expected:.1f} % attendus sous Poisson : excès marqué de zéros. Envisagez un modèle à inflation de zéros (ZIP, ou binomiale négative à inflation de zéros).",
        "en": "Observed share of zeros = {observed:.1f}% against {expected:.1f}% expected under Poisson: marked excess of zeros. Consider a zero-inflated model (ZIP, or zero-inflated negative binomial).",
    },
    "mdl.cnt.pc.zeros.ok": {
        "fr": "Part de zéros observée = {observed:.1f} % contre {expected:.1f} % attendus sous Poisson : pas d'excès marqué.",
        "en": "Observed share of zeros = {observed:.1f}% against {expected:.1f}% expected under Poisson: no marked excess.",
    },
    "mdl.cnt.diag.resid_vs_fitted": {
        "fr": "Les résidus de déviance doivent former un nuage sans structure autour de zéro. Un motif en éventail ou une courbure suggère un modèle mal spécifié (essayez la binomiale négative, ou une version à inflation de zéros).",
        "en": "The deviance residuals should form a structureless cloud around zero. A fan shape or a curvature suggests a misspecified model (try the negative binomial, or a zero-inflated version).",
    },
    "mdl.cnt.diag.obs_vs_pred": {
        "fr": "Plus les points sont proches de la diagonale y = x, meilleures sont les prédictions.",
        "en": "The closer the points to the y = x diagonal, the better the predictions.",
    },
    "mdl.cnt.diag.rootogram": {
        "fr": "Comparaison des effectifs observés et attendus (sous Poisson, moyenne des probabilités prédites) pour chaque valeur de comptage. Un grand écart au voisinage de 0 signale un excès de zéros non capté par le modèle : envisagez une version à inflation de zéros.",
        "en": "Comparison of observed and expected counts (under Poisson, mean of the predicted probabilities) for each count value. A large gap near 0 signals an excess of zeros not captured by the model: consider a zero-inflated version.",
    },
    "mdl.repcnt.th_irr": {"fr": "IRR (ratio de taux)", "en": "IRR (rate ratio)"},
    "mdl.repcnt.th_ci": {"fr": "IC 95 %", "en": "95% CI"},
    "mdl.repcnt.th_odds": {"fr": "Odds ratio", "en": "Odds ratio"},
    "mdl.repcnt.inflation_h": {
        "fr": "Partie « inflation » (probabilité de zéro structurel)",
        "en": "“Inflation” part (probability of a structural zero)",
    },
    "mdl.repcnt.alpha_note": {
        "fr": "Paramètre de dispersion estimé (alpha) = {value}.",
        "en": "Estimated dispersion parameter (alpha) = {value}.",
    },
    "mdl.repcnt.fit_line": {
        "fr": "Déviance = {deviance} (repère Poisson) · AIC = {aic} · BIC = {bic} · log-vraisemblance = {llf} · n = {n}.",
        "en": "Deviance = {deviance} (Poisson benchmark) · AIC = {aic} · BIC = {bic} · log-likelihood = {llf} · n = {n}.",
    },
    "mdl.repcnt.overdisp_line": {
        "fr": "Test de surdispersion de Cameron-Trivedi : coefficient = {coef}, p = {p}.",
        "en": "Cameron-Trivedi overdispersion test: coefficient = {coef}, p = {p}.",
    },
    "mdl.repcnt.deviance": {"fr": "Déviance", "en": "Deviance"},

    # ==================================================================
    #  Régression positive asymétrique (ml_skewed.py)
    # ==================================================================
    "mdl.skw.quantile.message": {
        "fr": "Chaque quantile est estimé séparément. Un coefficient qui change nettement d'un quantile à l'autre indique que la variable agit différemment sur les petites et les grandes valeurs de la cible (par exemple, un effet plus fort dans le haut de la distribution). La régression quantile ne suppose aucune loi particulière et résiste bien aux valeurs extrêmes.",
        "en": "Each quantile is estimated separately. A coefficient that changes markedly from one quantile to another means the variable acts differently on the small and the large values of the target (for example, a stronger effect in the upper part of the distribution). Quantile regression assumes no particular distribution and is robust to extreme values.",
    },
    "mdl.skw.tweedie.message": {
        "fr": "Tweedie modélise une cible positive pouvant contenir des zéros (loi Poisson-Gamma composée). Le paramètre « power » règle la forme : proche de 1 = surtout des comptages, proche de 2 = surtout du Gamma. Ce modèle se lit sur ses prédictions plutôt que sur des coefficients directement interprétables.",
        "en": "Tweedie models a positive target that may contain zeros (compound Poisson-Gamma law). The “power” parameter tunes the shape: near 1 = mostly counts, near 2 = mostly Gamma. This model is read from its predictions rather than from directly interpretable coefficients.",
    },
    "mdl.skw.gamma.exp_label": {"fr": "Ratio multiplicatif", "en": "Multiplicative ratio"},
    "mdl.skw.gamma.message": {
        "fr": "Un exp(coefficient) > 1 multiplie la valeur attendue de la cible ; < 1 la réduit. Le modèle Gamma suppose une cible strictement positive dont la variance croît avec la moyenne.",
        "en": "An exp(coefficient) > 1 multiplies the expected value of the target; < 1 reduces it. The Gamma model assumes a strictly positive target whose variance grows with the mean.",
    },
    "mdl.skw.loglinear.exp_label": {"fr": "Effet multiplicatif approx.", "en": "Approx. multiplicative effect"},
    "mdl.skw.loglinear.message": {
        "fr": "Modèle OLS sur log(cible). exp(coefficient) donne l'effet multiplicatif approximatif sur la cible. Les prédictions sont retransformées en exp() PUIS corrigées par le facteur de lissage de Duan ({smearing}), qui évite de sous-estimer systématiquement la moyenne.",
        "en": "OLS model on log(target). exp(coefficient) gives the approximate multiplicative effect on the target. Predictions are back-transformed with exp() THEN corrected by Duan's smearing factor ({smearing}), which avoids systematically underestimating the mean.",
    },
    "mdl.skw.pc.positive.negatives": {
        "fr": "La cible contient des valeurs négatives : les modèles de ce sous-module supposent une cible positive. Utilisez la régression continue standard.",
        "en": "The target contains negative values: the models of this submodule assume a positive target. Use standard continuous regression.",
    },
    "mdl.skw.pc.positive.zeros": {
        "fr": "La cible contient {n} zéro(s) ({share:.1f} %). Les modèles Gamma et log-linéaire exigent des valeurs strictement positives (le logarithme de 0 est indéfini) : ils seront refusés. Tweedie et la régression quantile acceptent les zéros.",
        "en": "The target contains {n} zero(s) ({share:.1f}%). The Gamma and log-linear models require strictly positive values (the logarithm of 0 is undefined): they will be refused. Tweedie and quantile regression accept zeros.",
    },
    "mdl.skw.pc.positive.ok": {
        "fr": "La cible est strictement positive : compatible avec tous les modèles du sous-module.",
        "en": "The target is strictly positive: compatible with every model of the submodule.",
    },
    "mdl.skw.pc.shape.symmetric": {
        "fr": "La cible est à peu près symétrique (asymétrie = {skew:.2f}) : la régression continue standard suffit probablement. Ce sous-module vise les distributions nettement asymétriques à droite (revenus, dépenses, durées…).",
        "en": "The target is roughly symmetric (skewness = {skew:.2f}): standard continuous regression is probably enough. This submodule targets clearly right-skewed distributions (incomes, spending, durations, etc.).",
    },
    "mdl.skw.pc.shape.ok": {
        "fr": "La cible est asymétrique (asymétrie = {skew:.2f}, aplatissement = {kurt:.2f}) : un modèle de ce sous-module est pertinent.",
        "en": "The target is skewed (skewness = {skew:.2f}, kurtosis = {kurt:.2f}): a model from this submodule is relevant.",
    },
    "mdl.skw.err.strict_positive": {
        "fr": "Le modèle « {label} » exige une cible strictement positive, or {n} valeur(s) sont nulles ou négatives (le logarithme de 0 est indéfini). Choisissez le modèle Tweedie ou la régression quantile (qui acceptent les zéros), ou revenez à la régression continue standard.",
        "en": "The model “{label}” requires a strictly positive target, yet {n} value(s) are zero or negative (the logarithm of 0 is undefined). Choose the Tweedie model or quantile regression (which accept zeros), or switch back to standard continuous regression.",
    },
    "mdl.skw.err.negatives": {
        "fr": "La cible contient des valeurs négatives : ce sous-module suppose une cible positive.",
        "en": "The target contains negative values: this submodule assumes a positive target.",
    },
    "mdl.skw.err.too_few_obs_cv": {
        "fr": "Trop peu d'observations d'entraînement valides pour une validation croisée fiable.",
        "en": "Too few valid training observations for a reliable cross-validation.",
    },
    "mdl.skw.err.no_features": {
        "fr": "Aucune variable explicative exploitable après prétraitement (toutes quasi constantes).",
        "en": "No usable explanatory variable after preprocessing (all near-constant).",
    },
    "mdl.skw.err.already_frozen": {
        "fr": "Ce modèle est déjà figé : il a été évalué sur le jeu de test. Pour continuer à expérimenter, entraînez un nouveau modèle.",
        "en": "This model is already frozen: it has been evaluated on the test set. To keep experimenting, train a new model.",
    },
    "mdl.skw.err.no_valid_test": {
        "fr": "Le jeu de test ne contient aucune observation valide.",
        "en": "The test set contains no valid observation.",
    },
    "mdl.skw.err.missing_predict_cols": {
        "fr": "Colonnes manquantes dans les données à prédire : {names}",
        "en": "Missing columns in the data to predict: {names}",
    },
    "mdl.skw.diag.resid_vs_fitted": {
        "fr": "Les résidus doivent former un nuage sans structure autour de zéro. Une forme en éventail (résidus qui s'écartent quand la prédiction grandit) est fréquente sur données positives asymétriques et justifie ce sous-module plutôt qu'une régression linéaire classique.",
        "en": "The residuals should form a structureless cloud around zero. A fan shape (residuals that spread out as the prediction grows) is common on skewed positive data and justifies this submodule rather than a classic linear regression.",
    },
    "mdl.skw.diag.obs_vs_pred": {
        "fr": "Plus les points sont proches de la diagonale y = x, meilleures sont les prédictions.",
        "en": "The closer the points to the y = x diagonal, the better the predictions.",
    },
    "mdl.skw.diag.quantile_coef": {
        "fr": "Chaque courbe suit un coefficient à mesure que le quantile augmente. Une courbe nettement croissante ou décroissante révèle un effet qui varie selon qu'on s'intéresse aux petites ou aux grandes valeurs de la cible.",
        "en": "Each curve tracks one coefficient as the quantile increases. A clearly rising or falling curve reveals an effect that varies depending on whether you look at the small or the large values of the target.",
    },
    "mdl.repskw.th_ci": {"fr": "IC 95 %", "en": "95% CI"},
    "mdl.repskw.x_deviance": {"fr": "Déviance = {v}", "en": "Deviance = {v}"},
    "mdl.repskw.x_aic": {"fr": "AIC = {v}", "en": "AIC = {v}"},
    "mdl.repskw.x_bic": {"fr": "BIC = {v}", "en": "BIC = {v}"},
    "mdl.repskw.x_r2adj": {"fr": "R² ajusté (sur log) = {v}", "en": "Adjusted R² (on log) = {v}"},
    "mdl.repskw.x_smearing": {"fr": "facteur de Duan = {v}", "en": "Duan factor = {v}"},
    "mdl.repskw.x_n": {"fr": "n = {n}", "en": "n = {n}"},
    "mdl.repskw.quantile_h": {"fr": "Quantile τ = {tau}", "en": "Quantile τ = {tau}"},
    "mdl.repskw.pseudo_r2_suffix": {"fr": " · pseudo-R² = {v}", "en": " · pseudo-R² = {v}"},
    "mdl.repskw.quantile_coef_h": {"fr": "Coefficients par quantile", "en": "Coefficients by quantile"},
    "mdl.repskw.tweedie_h": {"fr": "Modèle Tweedie", "en": "Tweedie model"},
    "mdl.repskw.tweedie_power": {"fr": "Paramètre « power » = {v}.", "en": "“power” parameter = {v}."},
}
