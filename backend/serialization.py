"""Utilities to make pandas/numpy objects JSON-safe."""

import math
import numpy as np
import pandas as pd


def clean(v):
    """Recursively convert numpy/pandas scalars to JSON-safe Python types."""
    if v is None:
        return None
    if isinstance(v, (np.integer,)):
        return int(v)
    if isinstance(v, (np.floating,)):
        f = float(v)
        if math.isnan(f) or math.isinf(f):
            return None
        return f
    if isinstance(v, (np.bool_,)):
        return bool(v)
    if isinstance(v, (pd.Timestamp,)):
        return v.isoformat()
    if isinstance(v, (np.ndarray,)):
        return [clean(x) for x in v.tolist()]
    if isinstance(v, dict):
        return {str(k): clean(val) for k, val in v.items()}
    if isinstance(v, (list, tuple)):
        return [clean(x) for x in v]
    if isinstance(v, float):
        if math.isnan(v) or math.isinf(v):
            return None
        return v
    return v


def df_preview(df: pd.DataFrame, n: int = 5) -> dict:
    """Return a JSON-safe preview of the first n rows + column list."""
    head = df.head(n).where(pd.notna(df.head(n)), None)
    rows = []
    for _, row in head.iterrows():
        rows.append({col: clean(row[col]) for col in df.columns})
    return {
        "columns": list(df.columns),
        "rows": rows,
    }
