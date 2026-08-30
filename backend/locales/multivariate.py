# -*- coding: utf-8 -*-
"""Messages du module Analyse multivariée (backend/routes/multivariate.py
et section ACP/AFC/ACM de backend/utils/stats_utils.py)."""

MSG_MULTIVARIATE: dict[str, dict[str, str]] = {
    "mv.session_not_found": {
        "fr": "Session ou données introuvables",
        "en": "Session or data not found",
    },
    "mv.valid": {"fr": "Variables valides", "en": "Valid variables"},
    "mv.validation_error": {
        "fr": "Erreur de validation : {error}",
        "en": "Validation error: {error}",
    },
    "mv.adequacy_error": {
        "fr": "Erreur lors du calcul d'adéquation : {error}",
        "en": "Adequacy computation failed: {error}",
    },
    "mv.color_var_not_found": {
        "fr": "Variable de coloration '{name}' introuvable",
        "en": "Colouring variable '{name}' not found",
    },
    "mv.not_enough_points": {
        "fr": "Pas assez de points à regrouper",
        "en": "Not enough points to cluster",
    },
    # ---- ACP ----
    "mv.pca.vars_not_found": {
        "fr": "Variable(s) introuvable(s) : {names}",
        "en": "Variable(s) not found: {names}",
    },
    "mv.pca.need_two_quant": {
        "fr": "Sélectionnez au moins 2 variables quantitatives",
        "en": "Select at least 2 quantitative variables",
    },
    "mv.pca.non_numeric": {
        "fr": "Variable(s) non quantitative(s) : {names}",
        "en": "Non-quantitative variable(s): {names}",
    },
    "mv.pca.not_enough_obs": {
        "fr": "Pas assez d'observations complètes (voir Traitement > Valeurs manquantes)",
        "en": "Not enough complete observations (see Processing > Missing values)",
    },
    "mv.pca.constant_vars": {
        "fr": "Variable(s) constante(s), sans variance : {names}",
        "en": "Constant variable(s), with no variance: {names}",
    },
    "mv.pca.scale_param": {
        "fr": "Le paramètre d'échelle doit être 'reduced' ou 'raw'",
        "en": "The scale parameter must be 'reduced' or 'raw'",
    },
    "mv.pca.not_enough_for_pca": {
        "fr": "Pas assez d'observations ou de variables pour une ACP",
        "en": "Not enough observations or variables for a PCA",
    },
    "mv.pca.error": {
        "fr": "Erreur lors de l'ACP : {error}",
        "en": "PCA failed: {error}",
    },
    # ---- AFC ----
    "mv.ca.var_not_found": {
        "fr": "Variable '{name}' introuvable",
        "en": "Variable '{name}' not found",
    },
    "mv.ca.pick_two_different": {
        "fr": "Sélectionnez deux variables différentes",
        "en": "Select two different variables",
    },
    "mv.ca.not_categorical": {
        "fr": "'{name}' n'est pas une variable catégorielle",
        "en": "'{name}' is not a categorical variable",
    },
    "mv.ca.not_enough_obs": {
        "fr": "Pas assez d'observations complètes",
        "en": "Not enough complete observations",
    },
    "mv.ca.degenerate_table": {
        "fr": "Tableau de contingence dégénéré (une seule ligne ou colonne après nettoyage)",
        "en": "Degenerate contingency table (a single row or column after cleaning)",
    },
    "mv.ca.singleton_modalities": {
        "fr": "Modalité(s) n'apparaissant qu'une fois : {names}",
        "en": "Category (categories) appearing only once: {names}",
    },
    "mv.ca.error": {
        "fr": "Erreur lors de l'AFC : {error}",
        "en": "CA failed: {error}",
    },
    # ---- ACM ----
    "mv.mca.need_two_qual": {
        "fr": "Sélectionnez au moins 2 variables catégorielles",
        "en": "Select at least 2 categorical variables",
    },
    "mv.mca.non_qual": {
        "fr": "Variable(s) non catégorielle(s) : {names}",
        "en": "Non-categorical variable(s): {names}",
    },
    "mv.mca.single_modality": {
        "fr": "Variable(s) à une seule modalité après nettoyage : {names}",
        "en": "Variable(s) with a single category after cleaning: {names}",
    },
    "mv.mca.error": {
        "fr": "Erreur lors de l'ACM : {error}",
        "en": "MCA failed: {error}",
    },
    # ---- Export Excel ----
    "mv.export.col_indicator": {"fr": "Indicateur", "en": "Indicator"},
    "mv.export.col_value": {"fr": "Valeur", "en": "Value"},
    "mv.export.sheet_summary": {"fr": "Résumé", "en": "Summary"},
    "mv.export.row_variables": {"fr": "Variables", "en": "Variables"},
    "mv.export.row_scaling": {"fr": "Mise à l'échelle", "en": "Scaling"},
    "mv.export.row_observations": {"fr": "Observations", "en": "Observations"},
    "mv.export.row_components": {"fr": "Composantes retenues", "en": "Components kept"},
    "mv.export.sheet_eigenvalues": {"fr": "Valeurs propres", "en": "Eigenvalues"},
    "mv.export.col_axis": {"fr": "Axe", "en": "Axis"},
    "mv.export.col_eigenvalue": {"fr": "Valeur propre", "en": "Eigenvalue"},
    "mv.export.col_variance_pct": {"fr": "% variance", "en": "% variance"},
    "mv.export.col_cumulative_pct": {"fr": "% cumulé", "en": "% cumulative"},
    "mv.export.sheet_loadings": {"fr": "Loadings", "en": "Loadings"},
    "mv.export.sheet_var_contrib": {"fr": "Contrib. variables", "en": "Variable contrib."},
    "mv.export.sheet_var_cos2": {"fr": "Cos2 variables", "en": "Variable cos2"},
    "mv.export.sheet_ind_coords": {"fr": "Coordonnées individus", "en": "Individual coordinates"},
    "mv.export.row_row_var": {"fr": "Variable lignes (X)", "en": "Row variable (X)"},
    "mv.export.row_col_var": {"fr": "Variable colonnes (Y)", "en": "Column variable (Y)"},
    "mv.export.row_total_inertia": {"fr": "Inertie totale", "en": "Total inertia"},
    "mv.export.sheet_inertia": {"fr": "Inertie", "en": "Inertia"},
    "mv.export.sheet_row_coords": {"fr": "Coord. lignes", "en": "Row coord."},
    "mv.export.sheet_col_coords": {"fr": "Coord. colonnes", "en": "Column coord."},
    "mv.export.sheet_row_contrib": {"fr": "Contrib. lignes", "en": "Row contrib."},
    "mv.export.sheet_col_contrib": {"fr": "Contrib. colonnes", "en": "Column contrib."},
    "mv.export.sheet_contingency": {"fr": "Contingence", "en": "Contingency"},
    "mv.export.col_eigenvalue_raw": {"fr": "Valeur propre (brute)", "en": "Eigenvalue (raw)"},
    "mv.export.col_eigenvalue_benzecri": {"fr": "Valeur propre (Benzécri)", "en": "Eigenvalue (Benzécri)"},
    "mv.export.col_variance_pct_benzecri": {"fr": "% variance (Benzécri)", "en": "% variance (Benzécri)"},
    "mv.export.sheet_cronbach": {"fr": "Alpha de Cronbach", "en": "Cronbach's alpha"},
    "mv.export.sheet_mod_coords": {"fr": "Coord. modalités", "en": "Category coord."},
    "mv.export.sheet_mod_contrib": {"fr": "Contrib. modalités", "en": "Category contrib."},
    "mv.export.sheet_ind_coords_mca": {"fr": "Coord. individus", "en": "Individual coord."},
}
