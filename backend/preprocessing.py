"""
Extended preprocessing operations.

Handles the 5 additional bricks not present in the original Dash app:
- Deduplication
- Outlier detection & treatment
- Normalization / standardization
- Categorical encoding
- Type conversion

Plus an `build_analysis_ready` helper that auto-fills missing user
transformations so downstream modules (PCA, modeling) never block.
"""

from __future__ import annotations
from typing import Any

import numpy as np
import pandas as pd
from sklearn.preprocessing import (
    MinMaxScaler,
    StandardScaler,
    RobustScaler,
    LabelEncoder,
    OneHotEncoder,
)
from sklearn.ensemble import IsolationForest
from scipy.stats import boxcox
from backend.constants import DEFAULTS


# ==================================================================
# Deduplication
# ==================================================================

def inspect_duplicates(df: pd.DataFrame, subset: list[str] | None = None) -> dict:
    """Summarize duplicates without mutating df."""
    mask = df.duplicated(subset=subset, keep=False)
    n_dup_rows = int(mask.sum())
    n_dup_groups = int(df[mask].duplicated(subset=subset, keep="first").sum() == 0 and 0 or
                       df[mask].groupby(list(subset or df.columns.tolist())).ngroups)
    preview_rows = []
    if n_dup_rows:
        sample = df[mask].head(10)
        for idx, row in sample.iterrows():
            preview_rows.append({"_row": int(idx), **{c: _safe(row[c]) for c in sample.columns}})
    return {
        "n_duplicate_rows": n_dup_rows,
        "n_duplicate_groups": n_dup_groups,
        "preview": preview_rows,
        "subset": subset or list(df.columns),
    }


def remove_duplicates(
    df: pd.DataFrame,
    subset: list[str] | None = None,
    keep: str = "first",
) -> tuple[pd.DataFrame, int]:
    """Return (deduped_df, n_removed)."""
    if keep not in ("first", "last"):
        raise ValueError("keep doit être 'first' ou 'last'")
    before = len(df)
    out = df.drop_duplicates(subset=subset, keep=keep).reset_index(drop=True)
    return out, before - len(out)


# ==================================================================
# Outlier detection & treatment
# ==================================================================

def detect_outliers(
    df: pd.DataFrame,
    column: str,
    method: str = "iqr",
    iqr_k: float = None,
    z_threshold: float = None,
    contamination: float = 0.05,
) -> dict:
    """Detect outliers on a single numeric column. Returns mask + bounds + stats."""
    if column not in df.columns:
        raise ValueError(f"Colonne '{column}' introuvable")
    s = df[column]
    if not pd.api.types.is_numeric_dtype(s):
        raise ValueError(f"Colonne '{column}' non numérique")

    clean = s.dropna()
    n = len(clean)
    if n == 0:
        return {"method": method, "n_outliers": 0, "indices": [], "bounds": None, "stats": {}}

    if method == "iqr":
        k = iqr_k if iqr_k is not None else DEFAULTS["IQR_MULTIPLIER"]
        q1, q3 = np.percentile(clean, [25, 75])
        iqr = q3 - q1
        lo, hi = q1 - k * iqr, q3 + k * iqr
        mask = (s < lo) | (s > hi)
        bounds = {"lower": float(lo), "upper": float(hi)}
        stats = {"q1": float(q1), "q3": float(q3), "iqr": float(iqr), "k": float(k)}

    elif method == "zscore":
        thr = z_threshold if z_threshold is not None else DEFAULTS["ZSCORE_THRESHOLD"]
        mu, sd = clean.mean(), clean.std(ddof=0)
        if sd == 0:
            return {"method": "zscore", "n_outliers": 0, "indices": [], "bounds": None,
                    "stats": {"mean": float(mu), "std": 0.0, "threshold": float(thr)}}
        z = (s - mu) / sd
        mask = z.abs() > thr
        lo, hi = float(mu - thr * sd), float(mu + thr * sd)
        bounds = {"lower": lo, "upper": hi}
        stats = {"mean": float(mu), "std": float(sd), "threshold": float(thr)}

    elif method == "iforest":
        # Univariate iforest — works but multivariate is richer. Still useful as option.
        X = clean.values.reshape(-1, 1)
        iso = IsolationForest(contamination=contamination, random_state=DEFAULTS["RANDOM_STATE"])
        pred = iso.fit_predict(X)  # -1 = outlier, 1 = inlier
        mask = pd.Series(False, index=s.index)
        mask.loc[clean.index[pred == -1]] = True
        bounds = None
        stats = {"contamination": float(contamination)}
    else:
        raise ValueError(f"Méthode '{method}' non supportée")

    indices = df.index[mask.fillna(False)].tolist()
    return {
        "method": method,
        "column": column,
        "n_total": int(n),
        "n_outliers": int(len(indices)),
        "pct": round(len(indices) / n * 100, 2) if n else 0.0,
        "indices": [int(i) for i in indices[:50]],  # cap for payload
        "bounds": bounds,
        "stats": stats,
    }


def treat_outliers(
    df: pd.DataFrame,
    column: str,
    detection: dict,
    strategy: str = "clip",
) -> tuple[pd.DataFrame, int]:
    """Apply a treatment strategy to outliers detected with detect_outliers result."""
    if strategy not in ("drop", "clip", "nan", "log", "boxcox"):
        raise ValueError("strategy ∈ {drop, clip, nan, log, boxcox}")

    if strategy in ("log", "boxcox"):
        out = df.copy()
        col_data = out[column]
        non_null = col_data.notna()
        n_valid = int(non_null.sum())

        if n_valid == 0:
            raise ValueError(
                f"La colonne « {column} » ne contient aucune valeur exploitable : "
                "toutes les observations sont manquantes."
            )

        # Le calcul se fait toujours en float64 : la colonne d'origine peut être
        # entière, et une colonne entière refuse d'accueillir un résultat décimal.
        values = col_data[non_null].astype("float64")

        if strategy == "log":
            if (values < 0).any():
                n_neg = int((values < 0).sum())
                raise ValueError(
                    f"Transformation impossible : la colonne « {column} » contient "
                    f"{n_neg} valeur(s) négative(s), alors que log(x + 1) exige des "
                    "valeurs ≥ 0. Traitez d'abord ces valeurs (winsorisation ou "
                    "remplacement par NaN), ou choisissez une autre stratégie."
                )
            transformed = np.log1p(values)

        else:  # boxcox
            if (values <= 0).any():
                n_bad = int((values <= 0).sum())
                raise ValueError(
                    f"Transformation impossible : la colonne « {column} » contient "
                    f"{n_bad} valeur(s) négative(s) ou nulle(s), alors que Box-Cox exige "
                    "des valeurs strictement positives (> 0). Utilisez la transformation "
                    "logarithmique, qui accepte les zéros."
                )
            if values.nunique() < 2:
                raise ValueError(
                    f"Transformation impossible : la colonne « {column} » est constante, "
                    "Box-Cox ne peut pas estimer de paramètre sur une valeur unique."
                )
            transformed, _lambda = boxcox(values)

        # On remplace la colonne entière plutôt que d'écrire dans les seules lignes
        # non manquantes : le dtype résultant est franchement float64, sans conflit
        # avec le dtype d'origine.
        result = pd.Series(np.nan, index=out.index, dtype="float64")
        result.loc[non_null] = np.asarray(transformed, dtype="float64")
        out[column] = result

        return out, n_valid

    s = df[column]
    if detection["method"] in ("iqr", "zscore"):
        lo = detection["bounds"]["lower"]
        hi = detection["bounds"]["upper"]
        mask = (s < lo) | (s > hi)
    else:
        # For iforest, re-run to get a full mask
        full = detect_outliers(df, column, method=detection["method"],
                               contamination=detection["stats"].get("contamination", 0.05))
        idx_set = set(full["indices"])
        mask = df.index.to_series().isin(idx_set)

    n_affected = int(mask.fillna(False).sum())
    if n_affected == 0:
        return df, 0

    out = df.copy()
    if strategy == "drop":
        out = out.loc[~mask.fillna(False)].reset_index(drop=True)
    elif strategy == "clip":
        if detection["bounds"] is None:
            raise ValueError("La winsorization nécessite des bornes (IQR ou Z-score)")
        out[column] = out[column].clip(lower=detection["bounds"]["lower"],
                                       upper=detection["bounds"]["upper"])
    elif strategy == "nan":
        out.loc[mask.fillna(False), column] = np.nan
    return out, n_affected


# ==================================================================
# Normalization / Standardization
# ==================================================================

SCALER_BUILDERS = {
    "minmax": MinMaxScaler,
    "zscore": StandardScaler,
    "robust": RobustScaler,
}


def scale_columns(
    df: pd.DataFrame,
    columns: list[str],
    method: str = "zscore",
    in_place: bool = True,
) -> tuple[pd.DataFrame, dict]:
    """
    Scale selected numeric columns.

    - in_place=True  : replace columns in-place
    - in_place=False : create new columns named {col}_scaled
    """
    if method not in SCALER_BUILDERS:
        raise ValueError(f"Méthode '{method}' non supportée")
    if not columns:
        raise ValueError("Aucune colonne sélectionnée")

    out = df.copy()
    bad = [c for c in columns if c not in out.columns]
    if bad:
        raise ValueError(f"Colonnes introuvables: {bad}")
    non_num = [c for c in columns if not pd.api.types.is_numeric_dtype(out[c])]
    if non_num:
        raise ValueError(f"Colonnes non numériques: {non_num}")

    scaler = SCALER_BUILDERS[method]()
    # Handle NaN: scale on non-NaN rows only, keep NaN where they are.
    # Cast to float64 to handle pandas nullable int types (Int64) from label encoding.
    target_cols = columns if in_place else [f"{c}_scaled" for c in columns]
    data = out[columns].astype("float64").copy()
    mask_nan = data.isna()
    data_filled = data.fillna(data.mean(numeric_only=True))  # temp fill for fit
    scaled = scaler.fit_transform(data_filled)
    scaled_df = pd.DataFrame(scaled, columns=target_cols, index=out.index)
    # Re-inject NaN
    for i, src in enumerate(columns):
        scaled_df.iloc[:, i] = scaled_df.iloc[:, i].mask(mask_nan[src])

    if in_place:
        # Drop original int/Int64 columns before re-assigning floats
        for c in columns:
            out[c] = scaled_df[c].astype("float64")
    else:
        for new_c in target_cols:
            out[new_c] = scaled_df[new_c].astype("float64")

    info = {
        "method": method,
        "columns_input": columns,
        "columns_output": target_cols,
        "in_place": in_place,
    }
    return out, info


# ==================================================================
# Categorical encoding
# ==================================================================

def encode_columns(
    df: pd.DataFrame,
    columns: list[str],
    method: str = "label",
    ordinal_mapping: dict[str, list[Any]] | None = None,
    in_place: bool = True,
    max_onehot_cardinality: int = 50,
) -> tuple[pd.DataFrame, dict]:
    """
    Encode categorical columns.

    - label    : integer id per modality
    - onehot   : one column per modality (guarded by max_onehot_cardinality)
    - ordinal  : user-defined order via ordinal_mapping {col: [v1, v2, ...]}
    """
    if method not in ("label", "onehot", "ordinal"):
        raise ValueError(f"Méthode '{method}' non supportée")
    if not columns:
        raise ValueError("Aucune colonne sélectionnée")

    out = df.copy()
    bad = [c for c in columns if c not in out.columns]
    if bad:
        raise ValueError(f"Colonnes introuvables: {bad}")

    encoded_map = {}

    if method == "label":
        for c in columns:
            le = LabelEncoder()
            mask = out[c].notna()
            vals = out.loc[mask, c].astype(str)
            encoded = le.fit_transform(vals)
            target = c if in_place else f"{c}_enc"
            # Build a fresh numeric series (Int64 supports NaN)
            new_series = pd.Series([pd.NA] * len(out), dtype="Int64", index=out.index)
            new_series.loc[mask] = encoded
            out[target] = new_series
            encoded_map[c] = {
                "target": target,
                "classes": [str(x) for x in le.classes_],
            }

    elif method == "onehot":
        new_cols_all = []
        for c in columns:
            card = out[c].nunique(dropna=True)
            if card > max_onehot_cardinality:
                raise ValueError(
                    f"Colonne '{c}' a {card} modalités (> {max_onehot_cardinality}). "
                    f"One-Hot déconseillé : préférez Label ou un regroupement préalable."
                )
            dummies = pd.get_dummies(out[c].astype(str), prefix=c, dtype=int, dummy_na=False)
            # Put back NaN rows as 0 across all new columns
            out = pd.concat([out, dummies], axis=1)
            if in_place:
                out = out.drop(columns=[c])
            new_cols_all.extend(dummies.columns.tolist())
            encoded_map[c] = {
                "targets": dummies.columns.tolist(),
                "classes": dummies.columns.str.replace(f"{c}_", "", n=1).tolist(),
            }

    elif method == "ordinal":
        if not ordinal_mapping:
            raise ValueError("ordinal_mapping requis pour l'encodage ordinal")
        for c in columns:
            order = ordinal_mapping.get(c)
            if not order:
                raise ValueError(f"Ordre manquant pour '{c}'")
            mapping = {str(v): i for i, v in enumerate(order)}
            series = out[c].astype(str).map(mapping)
            target = c if in_place else f"{c}_enc"
            out[target] = series
            encoded_map[c] = {"target": target, "order": [str(x) for x in order]}

    info = {
        "method": method,
        "in_place": in_place,
        "mapping": encoded_map,
    }
    return out, info


# ==================================================================
# Type conversion
# ==================================================================

def convert_column_type(
    df: pd.DataFrame,
    column: str,
    target: str,
    datetime_format: str | None = None,
    boolean_true_values: list[Any] | None = None,
) -> tuple[pd.DataFrame, dict]:
    """
    Convert a column to a target dtype.

    target ∈ {to_numeric, to_datetime, to_category, to_string, to_boolean}
    """
    if column not in df.columns:
        raise ValueError(f"Colonne '{column}' introuvable")

    out = df.copy()
    before_dtype = str(out[column].dtype)
    nan_before = int(out[column].isna().sum())

    if target == "to_numeric":
        out[column] = pd.to_numeric(out[column], errors="coerce")
    elif target == "to_datetime":
        if datetime_format:
            out[column] = pd.to_datetime(out[column], format=datetime_format, errors="coerce")
        else:
            out[column] = pd.to_datetime(out[column], errors="coerce", infer_datetime_format=True)
    elif target == "to_category":
        out[column] = out[column].astype("category")
    elif target == "to_string":
        out[column] = out[column].astype("string")
    elif target == "to_boolean":
        truthy = {str(v).strip().lower() for v in (boolean_true_values or
                                                    ["true", "1", "yes", "oui", "vrai", "y"])}
        out[column] = out[column].apply(
            lambda v: True if (pd.notna(v) and str(v).strip().lower() in truthy)
            else (False if pd.notna(v) else np.nan)
        ).astype("boolean")
    else:
        raise ValueError(f"Cible '{target}' non supportée")

    nan_after = int(out[column].isna().sum())
    coerced = nan_after - nan_before
    return out, {
        "column": column,
        "target": target,
        "before_dtype": before_dtype,
        "after_dtype": str(out[column].dtype),
        "coerced_to_nan": coerced,
    }


# ==================================================================
# Build "analysis-ready" dataset
# ==================================================================

def build_analysis_ready(
    df: pd.DataFrame,
    user_scaling: dict | None = None,
    user_encoding: dict | None = None,
    scale_default: str = "zscore",
    encode_default: str = "label",
) -> tuple[pd.DataFrame, dict]:
    """
    Produce an analysis-ready DataFrame:
    - every numeric column is scaled
    - every categorical column is encoded

    For columns the user has already transformed (tracked via user_scaling /
    user_encoding dicts), the existing data is kept. For the rest, a default
    transformation is applied AUTOMATICALLY, and logged in the returned metadata
    so the frontend can warn the user.
    """
    user_scaling = user_scaling or {}   # {col: method}
    user_encoding = user_encoding or {} # {col: method}

    out = df.copy()

    numeric_cols = out.select_dtypes(include=[np.number]).columns.tolist()
    bool_cols = out.select_dtypes(include=["bool", "boolean"]).columns.tolist()
    cat_cols = out.select_dtypes(include=["object", "category"]).columns.tolist()

    auto_scaled, auto_encoded = [], []

    # 1) Auto-encode categoricals NOT already transformed by the user
    to_auto_encode = [c for c in cat_cols if c not in user_encoding]
    if to_auto_encode:
        out, _ = encode_columns(out, to_auto_encode, method=encode_default, in_place=True)
        auto_encoded = list(to_auto_encode)

    # 2) Auto-scale numeric columns (after encoding) not already scaled
    numeric_cols_after = out.select_dtypes(include=[np.number]).columns.tolist()
    # Exclude bool — scaling booleans is weird
    numeric_cols_after = [c for c in numeric_cols_after if c not in bool_cols]
    to_auto_scale = [c for c in numeric_cols_after if c not in user_scaling]
    if to_auto_scale:
        # Fill NaN temporarily with median for scaling; re-inject afterwards is handled inside scale_columns
        out, _ = scale_columns(out, to_auto_scale, method=scale_default, in_place=True)
        auto_scaled = list(to_auto_scale)

    meta = {
        "user_applied": {
            "scaling": user_scaling,
            "encoding": user_encoding,
        },
        "auto_applied": {
            "scaling": {c: scale_default for c in auto_scaled},
            "encoding": {c: encode_default for c in auto_encoded},
        },
        "defaults": {"scaling": scale_default, "encoding": encode_default},
    }
    return out, meta


# ==================================================================
# Helpers
# ==================================================================

def _safe(v):
    """Make a single value JSON-safe."""
    if v is None:
        return None
    if isinstance(v, float):
        if np.isnan(v) or np.isinf(v):
            return None
        return v
    if isinstance(v, (np.integer,)):
        return int(v)
    if isinstance(v, (np.floating,)):
        f = float(v)
        return None if np.isnan(f) or np.isinf(f) else f
    if isinstance(v, (np.bool_,)):
        return bool(v)
    if isinstance(v, pd.Timestamp):
        return v.isoformat()
    return v
