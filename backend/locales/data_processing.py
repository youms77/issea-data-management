"""Messages du module Prétraitement (backend/routes/data_processing.py)."""

MSG_DATA_PROCESSING: dict[str, dict[str, str]] = {
    "dp.demo_unknown": {
        "fr": "Jeu de démonstration inconnu.",
        "en": "Unknown demo dataset.",
    },
    "dp.demo_read_failed": {
        "fr": "Le jeu de démonstration n'a pas pu être lu.",
        "en": "The demo dataset could not be read.",
    },
    "dp.unsupported_format": {
        "fr": "Format non supporté. CSV ou XLSX uniquement.",
        "en": "Unsupported format. CSV or XLSX only.",
    },
    "dp.column_not_found": {
        "fr": "Colonne '{name}' introuvable",
        "en": "Column '{name}' not found",
    },
    "dp.invalid_new_name": {
        "fr": "Nouveau nom invalide",
        "en": "Invalid new name",
    },
    "dp.columns_not_found": {
        "fr": "Colonnes introuvables : {names}",
        "en": "Columns not found: {names}",
    },
    "dp.generic_error": {
        "fr": "Erreur",
        "en": "Error",
    },
    "dp.column_required": {
        "fr": "Colonne requise",
        "en": "Column required",
    },
    "dp.invalid_scope": {
        "fr": "scope invalide",
        "en": "invalid scope",
    },
    "dp.export_unsupported_format": {
        "fr": "Format non supporté",
        "en": "Unsupported format",
    },
    "dp.drop.label_rows_any": {
        "fr": "lignes comportant au moins une valeur manquante",
        "en": "rows with at least one missing value",
    },
    "dp.drop.choose_one_column": {
        "fr": "Choisissez au moins une colonne qui doit être renseignée.",
        "en": "Choose at least one column that must be filled in.",
    },
    "dp.drop.label_rows_subset_single": {
        "fr": "lignes dont {cols} est vide",
        "en": "rows where {cols} is empty",
    },
    "dp.drop.label_rows_subset_multi": {
        "fr": "lignes dont {cols} ne sont pas tous renseignés",
        "en": "rows where {cols} are not all filled in",
    },
    "dp.drop.threshold_range": {
        "fr": "Le seuil doit être un pourcentage compris entre 0 et 100.",
        "en": "The threshold must be a percentage between 0 and 100.",
    },
    "dp.drop.label_columns_threshold": {
        "fr": "colonnes comptant plus de {threshold} % de valeurs manquantes",
        "en": "columns with more than {threshold}% missing values",
    },
    "dp.drop.warn_no_rows_left": {
        "fr": "Cette suppression ne laisserait aucune observation. Aucune ligne du tableau "
              "n'est entièrement renseignée : visez des colonnes précises, ou retirez "
              "d'abord les variables les plus incomplètes.",
        "en": "This deletion would leave no observation. No row in the table is fully "
              "filled in: target specific columns, or first remove the most incomplete "
              "variables.",
    },
    "dp.drop.warn_high_loss": {
        "fr": "{loss_pct} % des observations seraient perdues, au-delà du seuil usuel de "
              "{warning_pct} %. À ce niveau, la suppression n'est sans biais que si les "
              "valeurs manquent indépendamment de ce que vous étudiez. Vérifiez sur la carte "
              "ci-dessus si les manques se concentrent sur un profil particulier : dans ce cas, "
              "supprimer ces observations revient à écarter une partie de la population.",
        "en": "{loss_pct}% of observations would be lost, above the usual {warning_pct}% "
              "threshold. At this level, the deletion stays unbiased only if the values are "
              "missing independently of what you're studying. Check the map above to see "
              "whether the gaps cluster on a specific profile: if so, removing these "
              "observations amounts to excluding part of the population.",
    },
    "dp.drop.warn_no_column_above_threshold": {
        "fr": "Aucune colonne ne dépasse {threshold} % de valeurs manquantes : rien ne serait "
              "supprimé. Baissez le seuil pour en retirer.",
        "en": "No column exceeds {threshold}% missing values: nothing would be removed. "
              "Lower the threshold to remove some.",
    },
    "dp.drop.warn_all_columns_removed": {
        "fr": "Ce seuil retirerait toutes les colonnes du tableau.",
        "en": "This threshold would remove every column in the table.",
    },
    "dp.drop.warn_remaining_missing": {
        "fr": "{count} valeur(s) manquante(s) subsisteraient ailleurs dans le tableau. Les "
              "analyses descriptives les écartent variable par variable.",
        "en": "{count} missing value(s) would remain elsewhere in the table. Descriptive "
              "analyses exclude them variable by variable.",
    },
    "dp.drop.preview_rows": {
        "fr": "{removed} ligne(s) seraient supprimée(s) sur {total} ({pct} %), parmi les {label}.",
        "en": "{removed} row(s) would be removed out of {total} ({pct}%), among the {label}.",
    },
    "dp.drop.preview_columns": {
        "fr": "{count} colonne(s) seraient supprimée(s) sur {total} : {names}. Les {label} sont "
              "visées ; aucune observation n'est perdue.",
        "en": "{count} column(s) would be removed out of {total}: {names}. The {label} are "
              "targeted; no observation is lost.",
    },
    "dp.drop.refused_no_rows": {
        "fr": "Suppression refusée : elle ne laisserait aucune observation.",
        "en": "Deletion refused: it would leave no observation.",
    },
    "dp.drop.refused_all_columns": {
        "fr": "Suppression refusée : elle retirerait toutes les colonnes.",
        "en": "Deletion refused: it would remove every column.",
    },
    "dp.drop.committed_rows": {
        "fr": "{removed} ligne(s) supprimée(s) sur {total} ({pct} %). Il reste {remaining} observation(s).",
        "en": "{removed} row(s) removed out of {total} ({pct}%). {remaining} observation(s) remain.",
    },
    "dp.drop.committed_columns": {
        "fr": "{count} colonne(s) supprimée(s) : {names}. Il reste {cols_remaining} variable(s) "
              "et {rows_remaining} observation(s).",
        "en": "{count} column(s) removed: {names}. {cols_remaining} variable(s) and "
              "{rows_remaining} observation(s) remain.",
    },
    "dp.outliers.warn_missing_after_transform": {
        "fr": "{count} valeur(s) manquante(s) présente(s) dans « {column} » : elles restent "
              "manquantes après transformation. Traitez-les via Gestion des valeurs manquantes "
              "si votre analyse les exige.",
        "en": "{count} missing value(s) present in \"{column}\": they remain missing after the "
              "transformation. Handle them via Missing Values if your analysis requires it.",
    },
    "dp.none": {
        "fr": "aucune",
        "en": "none",
    },
    # backend/preprocessing.py — messages remontés tels quels via
    # `except ValueError as exc: raise HTTPException(400, str(exc))`
    "dp.keep_invalid": {
        "fr": "keep doit être 'first' ou 'last'",
        "en": "keep must be 'first' or 'last'",
    },
    "dp.column_not_numeric": {
        "fr": "Colonne '{name}' non numérique",
        "en": "Column '{name}' is not numeric",
    },
    "dp.method_not_supported": {
        "fr": "Méthode '{method}' non supportée",
        "en": "Method '{method}' not supported",
    },
    "dp.strategy_invalid": {
        "fr": "strategy doit être l'une de : drop, clip, nan, log, boxcox",
        "en": "strategy must be one of: drop, clip, nan, log, boxcox",
    },
    "dp.outliers.no_usable_value": {
        "fr": "La colonne « {column} » ne contient aucune valeur exploitable : toutes les "
              "observations sont manquantes.",
        "en": "Column \"{column}\" contains no usable value: all observations are missing.",
    },
    "dp.outliers.log_negative": {
        "fr": "Transformation impossible : la colonne « {column} » contient {count} valeur(s) "
              "négative(s), alors que log(x + 1) exige des valeurs ≥ 0. Traitez d'abord ces "
              "valeurs (winsorisation ou remplacement par NaN), ou choisissez une autre stratégie.",
        "en": "Transformation impossible: column \"{column}\" contains {count} negative value(s), "
              "while log(x + 1) requires values ≥ 0. Handle these values first (winsorizing or "
              "replacing with NaN), or choose another strategy.",
    },
    "dp.outliers.boxcox_nonpositive": {
        "fr": "Transformation impossible : la colonne « {column} » contient {count} valeur(s) "
              "négative(s) ou nulle(s), alors que Box-Cox exige des valeurs strictement positives "
              "(> 0). Utilisez la transformation logarithmique, qui accepte les zéros.",
        "en": "Transformation impossible: column \"{column}\" contains {count} negative or zero "
              "value(s), while Box-Cox requires strictly positive values (> 0). Use the "
              "logarithmic transform instead, which accepts zeros.",
    },
    "dp.outliers.boxcox_constant": {
        "fr": "Transformation impossible : la colonne « {column} » est constante, Box-Cox ne peut "
              "pas estimer de paramètre sur une valeur unique.",
        "en": "Transformation impossible: column \"{column}\" is constant, Box-Cox cannot "
              "estimate a parameter on a single value.",
    },
    "dp.outliers.clip_needs_bounds": {
        "fr": "La winsorization nécessite des bornes (IQR ou Z-score)",
        "en": "Winsorizing requires bounds (IQR or Z-score)",
    },
    "dp.no_column_selected": {
        "fr": "Aucune colonne sélectionnée",
        "en": "No column selected",
    },
    "dp.columns_not_numeric": {
        "fr": "Colonnes non numériques : {names}",
        "en": "Non-numeric columns: {names}",
    },
    "dp.onehot_cardinality": {
        "fr": "Colonne '{column}' a {card} modalités (> {max}). One-Hot déconseillé : préférez "
              "Label ou un regroupement préalable.",
        "en": "Column '{column}' has {card} categories (> {max}). One-Hot is not recommended: "
              "prefer Label encoding or grouping the categories first.",
    },
    "dp.ordinal_mapping_required": {
        "fr": "ordinal_mapping requis pour l'encodage ordinal",
        "en": "ordinal_mapping is required for ordinal encoding",
    },
    "dp.ordinal_order_missing": {
        "fr": "Ordre manquant pour '{column}'",
        "en": "Missing order for '{column}'",
    },
    "dp.target_not_supported": {
        "fr": "Cible '{target}' non supportée",
        "en": "Target '{target}' not supported",
    },
}
