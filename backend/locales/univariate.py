"""Messages du module Analyse univariée (backend/routes/univariate.py)."""

MSG_UNIVARIATE: dict[str, dict[str, str]] = {
    "uv.variables_not_found": {
        "fr": "Variables introuvables : {names}",
        "en": "Variables not found: {names}",
    },
    "uv.no_variable_selected": {
        "fr": "Aucune variable sélectionnée",
        "en": "No variable selected",
    },
    "uv.variable_not_found": {
        "fr": "Variable '{name}' introuvable",
        "en": "Variable '{name}' not found",
    },
    "uv.graph_type_unknown_quant": {
        "fr": "graph_type '{type}' inconnu pour quantitatif",
        "en": "graph_type '{type}' unknown for quantitative",
    },
    "uv.graph_type_unknown_qual": {
        "fr": "graph_type '{type}' inconnu pour qualitatif",
        "en": "graph_type '{type}' unknown for qualitative",
    },
    "uv.reason.no_numeric_value": {
        "fr": "Aucune valeur numérique",
        "en": "No numeric value",
    },
    "uv.reason.zero_variance": {
        "fr": "Variance nulle",
        "en": "Zero variance",
    },
    "uv.reason.too_few_observations": {
        "fr": "Trop peu d'observations",
        "en": "Too few observations",
    },
    "uv.reason.empty_column": {
        "fr": "Colonne vide",
        "en": "Empty column",
    },
    "uv.reason.no_usable_word": {
        "fr": "Aucun mot exploitable",
        "en": "No usable word",
    },
    "uv.other_categories": {
        "fr": "Autres ({count} modalités)",
        "en": "Other ({count} categories)",
    },
    "uv.quartile_q1": {"fr": "Q1", "en": "Q1"},
    "uv.quartile_median": {"fr": "Médiane", "en": "Median"},
    "uv.quartile_q3": {"fr": "Q3", "en": "Q3"},
    # ---- Export Excel ----
    "uv.export.sheet_summary": {"fr": "Résumé", "en": "Summary"},
    "uv.export.col_variable": {"fr": "Variable", "en": "Variable"},
    "uv.export.col_type": {"fr": "Type", "en": "Type"},
    "uv.export.col_n": {"fr": "N", "en": "N"},
    "uv.export.col_missing_pct": {"fr": "Manquants %", "en": "Missing %"},
    "uv.export.col_mean": {"fr": "Moyenne", "en": "Mean"},
    "uv.export.col_median": {"fr": "Médiane", "en": "Median"},
    "uv.export.col_std": {"fr": "Écart-type", "en": "Std deviation"},
    "uv.export.col_min": {"fr": "Min", "en": "Min"},
    "uv.export.col_max": {"fr": "Max", "en": "Max"},
    "uv.export.col_q1": {"fr": "Q1", "en": "Q1"},
    "uv.export.col_q3": {"fr": "Q3", "en": "Q3"},
    "uv.export.col_skewness": {"fr": "Asymétrie", "en": "Skewness"},
    "uv.export.col_kurtosis": {"fr": "Aplatissement", "en": "Kurtosis"},
    "uv.export.col_unique_count": {"fr": "Modalités distinctes", "en": "Distinct categories"},
    "uv.export.col_unique_pct": {"fr": "% valeurs uniques", "en": "% unique values"},
    "uv.export.col_avg_length": {"fr": "Longueur moyenne", "en": "Average length"},
    "uv.export.col_avg_word_count": {"fr": "Mots par valeur (moy.)", "en": "Words per value (avg.)"},
    "uv.export.col_modalities": {"fr": "Modalités", "en": "Categories"},
    "uv.export.col_mode": {"fr": "Mode", "en": "Mode"},
    "uv.export.col_mode_frequency": {"fr": "Fréquence mode", "en": "Mode frequency"},
    "uv.export.col_concentration_pct": {"fr": "Concentration %", "en": "Concentration %"},
    "uv.export.col_entropy": {"fr": "Entropie", "en": "Entropy"},
    "uv.export.col_gini": {"fr": "Indice de Gini", "en": "Gini index"},
    "uv.export.no_numeric_data": {"fr": "Aucune donnée numérique", "en": "No numeric data"},
    "uv.export.col_info": {"fr": "Info", "en": "Info"},
    "uv.export.col_percentile": {"fr": "Percentile", "en": "Percentile"},
    "uv.export.col_value": {"fr": "Valeur", "en": "Value"},
    "uv.export.col_category": {"fr": "Modalité", "en": "Category"},
    "uv.export.col_count": {"fr": "Effectif", "en": "Count"},
    "uv.export.col_frequency_pct": {"fr": "Fréquence %", "en": "Frequency %"},
}
