"""Messages du module Analyse bivariée (backend/routes/bivariate.py,
backend/utils/stats_utils.py — section bivariée)."""

MSG_BIVARIATE: dict[str, dict[str, str]] = {
    # ---- routes/bivariate.py ----
    "biv.session_not_found": {
        "fr": "Session ou données introuvables",
        "en": "Session or data not found",
    },
    "biv.variable_not_found": {
        "fr": "Variable introuvable",
        "en": "Variable not found",
    },
    "biv.select_two_different": {
        "fr": "Sélectionnez deux variables différentes",
        "en": "Select two different variables",
    },
    "biv.graph_type_unknown_quant_quant": {
        "fr": "graph_type '{type}' inconnu pour quant×quant",
        "en": "graph_type '{type}' unknown for quant×quant",
    },
    "biv.graph_type_unknown_quant_qual": {
        "fr": "graph_type '{type}' inconnu pour quant×qual",
        "en": "graph_type '{type}' unknown for quant×qual",
    },
    "biv.graph_type_unknown_qual_qual": {
        "fr": "graph_type '{type}' inconnu pour qual×qual",
        "en": "graph_type '{type}' unknown for qual×qual",
    },
    "biv.reason.too_few_pairs": {
        "fr": "Moins de 3 paires valides",
        "en": "Fewer than 3 valid pairs",
    },
    "biv.reason.no_valid_pairs": {
        "fr": "Aucune paire valide",
        "en": "No valid pairs",
    },
    "biv.reason.no_valid_pairs_after_filter": {
        "fr": "Aucune paire valide après filtrage",
        "en": "No valid pairs after filtering",
    },
    "biv.analysis_type_unknown": {
        "fr": "Type d'analyse inconnu",
        "en": "Unknown analysis type",
    },
    "biv.method_unknown": {
        "fr": "Méthode '{method}' inconnue",
        "en": "Unknown method '{method}'",
    },
    "biv.variables_not_found": {
        "fr": "Variables introuvables: {names}",
        "en": "Variables not found: {names}",
    },
    "biv.mode_unknown": {
        "fr": "Mode '{mode}' inconnu",
        "en": "Unknown mode '{mode}'",
    },
    "biv.quant_weight_required": {
        "fr": "La variable de pondération doit être quantitative",
        "en": "The weighting variable must be quantitative",
    },
    "biv.graph_type.scatter": {"fr": "Nuage + régression", "en": "Scatter + regression"},
    "biv.graph_type.residuals": {"fr": "Résidus de régression", "en": "Regression residuals"},
    "biv.graph_type.density_2d": {"fr": "Densité 2D", "en": "2D density"},
    "biv.graph_type.boxplot": {"fr": "Boîtes par groupe", "en": "Boxes by group"},
    "biv.graph_type.violin": {"fr": "Violons par groupe", "en": "Violins by group"},
    "biv.graph_type.mean_bar": {"fr": "Moyennes (IC 95 %)", "en": "Means (95% CI)"},
    "biv.graph_type.strip": {"fr": "Strip plot", "en": "Strip plot"},
    "biv.graph_type.heatmap": {"fr": "Heatmap de contingence", "en": "Contingency heatmap"},
    "biv.graph_type.grouped_bar": {"fr": "Barres groupées", "en": "Grouped bars"},
    "biv.graph_type.stacked_bar": {"fr": "Barres empilées", "en": "Stacked bars"},
    "biv.graph_type.mosaic": {"fr": "Mosaïque", "en": "Mosaic"},
    "biv.residuals.predicted_label": {"fr": "Prédit ({var})", "en": "Predicted ({var})"},
    "biv.residuals.residual_label": {"fr": "Résidu", "en": "Residual"},
    "biv.wordcloud.no_usable_word": {
        "fr": "Aucun mot exploitable pour cette combinaison.",
        "en": "No usable word for this combination.",
    },
    # ---- Export Excel ----
    "biv.export.sheet_summary": {"fr": "Résumé", "en": "Summary"},
    "biv.export.col_indicator": {"fr": "Indicateur", "en": "Indicator"},
    "biv.export.col_value": {"fr": "Valeur", "en": "Value"},
    "biv.export.row_variable_x": {"fr": "Variable X", "en": "Variable X"},
    "biv.export.row_variable_y": {"fr": "Variable Y", "en": "Variable Y"},
    "biv.export.row_analysis_type": {"fr": "Type d'analyse", "en": "Analysis type"},
    "biv.export.row_total_obs": {"fr": "Observations totales", "en": "Total observations"},
    "biv.export.row_complete_cases": {"fr": "Cas complets", "en": "Complete cases"},
    "biv.export.row_missing_x": {"fr": "Manquants X", "en": "Missing X"},
    "biv.export.row_missing_y": {"fr": "Manquants Y", "en": "Missing Y"},
    "biv.export.sheet_tests": {"fr": "Tests", "en": "Tests"},
    "biv.export.col_statistic": {"fr": "Statistique", "en": "Statistic"},
    "biv.export.sheet_effect_sizes": {"fr": "Tailles d'effet", "en": "Effect sizes"},
    "biv.export.col_measure": {"fr": "Mesure", "en": "Measure"},
    "biv.export.col_interpretation": {"fr": "Interprétation", "en": "Interpretation"},
    "biv.export.sheet_interpretation": {"fr": "Interprétation", "en": "Interpretation"},
    "biv.export.col_section": {"fr": "Section", "en": "Section"},
    "biv.export.col_text": {"fr": "Texte", "en": "Text"},
    "biv.export.row_summary": {"fr": "Synthèse", "en": "Summary"},
    "biv.export.row_significance": {"fr": "Significativité", "en": "Significance"},
    "biv.export.row_effect_size": {"fr": "Taille d'effet", "en": "Effect size"},
    "biv.export.row_reco": {"fr": "Reco {num}", "en": "Reco {num}"},
    "biv.export.sheet_contingency": {"fr": "Contingence", "en": "Contingency"},
    "biv.export.sheet_expected": {"fr": "Effectifs attendus", "en": "Expected counts"},
    "biv.export.sheet_groups": {"fr": "Groupes", "en": "Groups"},
    "biv.export.col_group": {"fr": "Groupe", "en": "Group"},
    "biv.export.col_n": {"fr": "N", "en": "N"},
    "biv.export.col_mean": {"fr": "Moyenne", "en": "Mean"},
    "biv.export.col_std": {"fr": "Écart-type", "en": "Std deviation"},
    "biv.export.col_min": {"fr": "Min", "en": "Min"},
    "biv.export.col_q1": {"fr": "Q1", "en": "Q1"},
    "biv.export.col_median": {"fr": "Médiane", "en": "Median"},
    "biv.export.col_q3": {"fr": "Q3", "en": "Q3"},
    "biv.export.col_max": {"fr": "Max", "en": "Max"},
    "biv.export.sheet_regression": {"fr": "Régression", "en": "Regression"},
    "biv.export.col_y_predicted": {"fr": "y_prédit", "en": "y_predicted"},
    "biv.export.col_residual": {"fr": "résidu", "en": "residual"},

    # ---- stats_utils.py — section bivariée ----
    "biv.strength.very_strong": {"fr": "très forte", "en": "very strong"},
    "biv.strength.strong": {"fr": "forte", "en": "strong"},
    "biv.strength.moderate": {"fr": "modérée", "en": "moderate"},
    "biv.strength.weak": {"fr": "faible", "en": "weak"},
    "biv.strength.very_weak": {"fr": "très faible", "en": "very weak"},
    "biv.correlation.need_two_numeric": {
        "fr": "Au moins 2 variables numériques nécessaires pour l'analyse de corrélation",
        "en": "At least 2 numeric variables are needed for the correlation analysis",
    },
    "biv.validate.not_found": {
        "fr": "Variable '{name}' non trouvée",
        "en": "Variable '{name}' not found",
    },
    "biv.validate.empty_dataframe": {"fr": "DataFrame vide", "en": "Empty DataFrame"},
    "biv.validate.not_enough_pairs": {
        "fr": "Pas assez de paires valides (seulement {count})",
        "en": "Not enough valid pairs (only {count})",
    },
    "biv.validate.constant": {
        "fr": "Variable '{name}' est constante",
        "en": "Variable '{name}' is constant",
    },
    "biv.validate.ok": {"fr": "Variables valides", "en": "Valid variables"},
    "biv.validate.error": {
        "fr": "Erreur de validation: {error}",
        "en": "Validation error: {error}",
    },
    "biv.analysis.error": {
        "fr": "Erreur lors de l'analyse: {error}",
        "en": "Error during analysis: {error}",
    },
    "biv.analysis.error_quantitative": {
        "fr": "Erreur analyse quantitative: {error}",
        "en": "Quantitative analysis error: {error}",
    },
    "biv.analysis.error_mixed": {
        "fr": "Erreur analyse mixte: {error}",
        "en": "Mixed analysis error: {error}",
    },
    "biv.analysis.error_qualitative": {
        "fr": "Erreur analyse qualitative: {error}",
        "en": "Qualitative analysis error: {error}",
    },
    "biv.symmetry_note": {
        "fr": "Test de symétrie disponible pour données appariées",
        "en": "Symmetry test available for paired data",
    },
    "biv.effect.negligible": {"fr": "Négligeable", "en": "Negligible"},
    "biv.effect.weak": {"fr": "Faible", "en": "Weak"},
    "biv.effect.moderate": {"fr": "Modérée", "en": "Moderate"},
    "biv.effect.strong": {"fr": "Forte", "en": "Strong"},
    "biv.effect.small": {"fr": "Petit effet", "en": "Small effect"},
    "biv.effect.medium": {"fr": "Effet modéré", "en": "Medium effect"},
    "biv.effect.large": {"fr": "Grand effet", "en": "Large effect"},
    "biv.effect.association_negligible": {"fr": "Association négligeable", "en": "Negligible association"},
    "biv.effect.association_weak": {"fr": "Association faible", "en": "Weak association"},
    "biv.effect.association_moderate": {"fr": "Association modérée", "en": "Moderate association"},
    "biv.effect.association_strong": {"fr": "Association forte", "en": "Strong association"},
    "biv.effect.error": {
        "fr": "Erreur calcul tailles d'effet: {error}",
        "en": "Effect size computation error: {error}",
    },
    "biv.interp.correlation_intro": {
        "fr": "Analyse de corrélation entre {x} et {y}. ",
        "en": "Correlation analysis between {x} and {y}. ",
    },
    "biv.interp.positive": {"fr": "positive", "en": "positive"},
    "biv.interp.negative": {"fr": "négative", "en": "negative"},
    "biv.interp.correlation_significant": {
        "fr": "Corrélation {direction} significative (r = {r}, p = {p}).",
        "en": "Significant {direction} correlation (r = {r}, p = {p}).",
    },
    "biv.interp.correlation_sig_note": {
        "fr": "La corrélation est statistiquement significative (p < 0.05).",
        "en": "The correlation is statistically significant (p < 0.05).",
    },
    "biv.interp.correlation_not_significant": {
        "fr": "Pas de corrélation significative détectée (r = {r}, p = {p}).",
        "en": "No significant correlation detected (r = {r}, p = {p}).",
    },
    "biv.interp.correlation_not_sig_note": {
        "fr": "La corrélation n'est pas statistiquement significative (p ≥ 0.05).",
        "en": "The correlation is not statistically significant (p ≥ 0.05).",
    },
    "biv.interp.quant_variable_default": {"fr": "variable quantitative", "en": "quantitative variable"},
    "biv.interp.qual_variable_default": {"fr": "variable qualitative", "en": "qualitative variable"},
    "biv.interp.anova_intro": {
        "fr": "Analyse de variance de {quant} selon {qual}. ",
        "en": "Analysis of variance of {quant} by {qual}. ",
    },
    "biv.interp.anova_significant": {
        "fr": "Différences significatives entre groupes (F = {f}, p = {p}).",
        "en": "Significant differences between groups (F = {f}, p = {p}).",
    },
    "biv.interp.anova_sig_note": {
        "fr": "Les différences entre groupes sont statistiquement significatives.",
        "en": "The differences between groups are statistically significant.",
    },
    "biv.interp.anova_not_significant": {
        "fr": "Pas de différences significatives entre groupes (F = {f}, p = {p}).",
        "en": "No significant differences between groups (F = {f}, p = {p}).",
    },
    "biv.interp.anova_not_sig_note": {
        "fr": "Les différences entre groupes ne sont pas statistiquement significatives.",
        "en": "The differences between groups are not statistically significant.",
    },
    "biv.interp.chi2_intro": {
        "fr": "Test d'indépendance entre {x} et {y}. ",
        "en": "Independence test between {x} and {y}. ",
    },
    "biv.interp.chi2_significant": {
        "fr": "Les variables sont dépendantes (χ² = {chi2}, p = {p}).",
        "en": "The variables are dependent (χ² = {chi2}, p = {p}).",
    },
    "biv.interp.chi2_sig_note": {
        "fr": "Les variables ne sont pas indépendantes (association significative).",
        "en": "The variables are not independent (significant association).",
    },
    "biv.interp.chi2_not_significant": {
        "fr": "Les variables semblent indépendantes (χ² = {chi2}, p = {p}).",
        "en": "The variables appear independent (χ² = {chi2}, p = {p}).",
    },
    "biv.interp.chi2_not_sig_note": {
        "fr": "Aucune association significative détectée entre les variables.",
        "en": "No significant association detected between the variables.",
    },
    "biv.interp.error": {
        "fr": "Erreur génération interprétation: {error}",
        "en": "Interpretation generation error: {error}",
    },
    "biv.reco.missing_data": {
        "fr": "Attention: {pct}% de données manquantes. Considérez l'imputation.",
        "en": "Warning: {pct}% of data is missing. Consider imputation.",
    },
    "biv.reco.small_sample": {
        "fr": "Échantillon petit (n < 30). Interprétez les corrélations avec prudence.",
        "en": "Small sample (n < 30). Interpret correlations with caution.",
    },
    "biv.reco.non_normal": {
        "fr": "Variables non-normales détectées. Considérez la corrélation de Spearman.",
        "en": "Non-normal variables detected. Consider the Spearman correlation.",
    },
    "biv.reco.low_r_squared": {
        "fr": "Faible variance expliquée. Explorez d'autres variables ou relations non-linéaires.",
        "en": "Low variance explained. Explore other variables or non-linear relationships.",
    },
    "biv.reco.small_groups": {
        "fr": "Certains groupes ont moins de 5 observations. Résultats à interpréter avec prudence.",
        "en": "Some groups have fewer than 5 observations. Interpret results with caution.",
    },
    "biv.reco.unequal_variances": {
        "fr": "Variances inégales détectées. Considérez le test de Welch ou une transformation.",
        "en": "Unequal variances detected. Consider the Welch test or a transformation.",
    },
    "biv.reco.low_freq_cells": {
        "fr": "Plus de 20% des cellules ont des effectifs < 5. Considérez le test exact de Fisher ou regroupez les modalités.",
        "en": "More than 20% of cells have counts < 5. Consider Fisher's exact test or group categories together.",
    },
    "biv.reco.two_by_two": {
        "fr": "Tableau 2×2 détecté. Le test exact de Fisher est disponible.",
        "en": "2×2 table detected. Fisher's exact test is available.",
    },
    "biv.reco.error": {
        "fr": "Erreur génération recommandations: {error}",
        "en": "Recommendation generation error: {error}",
    },
}
