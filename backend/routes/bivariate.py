"""
Bivariate analysis routes.

Wraps the existing utilities in `stats_utils.py`:
- determine_analysis_type / get_bivariate_analysis (orchestrator)
- analyze_quantitative_bivariate / analyze_mixed_bivariate / analyze_qualitative_bivariate
- calculate_effect_sizes / generate_bivariate_interpretation
- get_correlation_analysis (full numeric-matrix view)

Adds a couple of non-parametric tests (Kruskal-Wallis, Welch t) that aren't in
stats_utils.py — kept here in the route, mirroring the pattern of
`routes/univariate.py` which builds its own bins/KDE/QQ payloads.

Endpoints:
- GET  /api/bivariate/variables/{sid}        → typed variable list
- POST /api/bivariate/analyze                → full analysis for a (x, y) pair
- POST /api/bivariate/chart                  → recompute chart payload only
- POST /api/bivariate/correlation-matrix     → numeric correlation matrix
- POST /api/bivariate/export                 → XLSX workbook for the pair
"""

from __future__ import annotations
import io
from typing import List, Optional

import numpy as np
import pandas as pd
from scipy import stats as sstats
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from backend.utils.stats_utils import (
    detect_variable_type,
    validate_bivariate_variables,
    determine_analysis_type,
    get_bivariate_analysis,
    calculate_effect_sizes,
    generate_bivariate_interpretation,
    get_correlation_analysis,
)
from backend.utils.wordcloud_utils import create_bivariate_wordcloud
from backend.session_store import get_value
from backend.serialization import clean
from backend.i18n import tr

router = APIRouter(prefix="/api/bivariate", tags=["bivariate"])


# ==================================================================
# Helpers
# ==================================================================

def _get_df(session_id: str) -> pd.DataFrame:
    df = get_value(session_id, "processed_data")
    if df is None:
        raise HTTPException(status_code=404, detail=tr("biv.session_not_found"))
    return df


def _default_graph_type(analysis_type: str) -> str:
    return {
        "quant_quant": "scatter",
        "quant_qual": "boxplot",
        "qual_qual": "heatmap",
    }.get(analysis_type, "scatter")


def _available_graph_types(analysis_type: str) -> list[dict]:
    """Graph types we expose for each analysis type, in display order."""
    return {
        "quant_quant": [
            {"value": "scatter",     "label": tr("biv.graph_type.scatter")},
            {"value": "residuals",   "label": tr("biv.graph_type.residuals")},
            {"value": "density_2d",  "label": tr("biv.graph_type.density_2d")},
        ],
        "quant_qual": [
            {"value": "boxplot",     "label": tr("biv.graph_type.boxplot")},
            {"value": "violin",      "label": tr("biv.graph_type.violin")},
            {"value": "mean_bar",    "label": tr("biv.graph_type.mean_bar")},
            {"value": "strip",       "label": tr("biv.graph_type.strip")},
        ],
        "qual_qual": [
            {"value": "heatmap",      "label": tr("biv.graph_type.heatmap")},
            {"value": "grouped_bar",  "label": tr("biv.graph_type.grouped_bar")},
            {"value": "stacked_bar",  "label": tr("biv.graph_type.stacked_bar")},
            {"value": "mosaic",       "label": tr("biv.graph_type.mosaic")},
        ],
    }.get(analysis_type, [])


def _orient_quant_qual(df: pd.DataFrame, x_var: str, y_var: str) -> tuple[str, str]:
    """Return (quant_var, qual_var) regardless of the (X, Y) order.

    Mirrors the logic of `analyze_mixed_bivariate` so the chart side stays
    consistent with the stats side.
    """
    x_numeric = pd.api.types.is_numeric_dtype(df[x_var])
    y_numeric = pd.api.types.is_numeric_dtype(df[y_var])
    if x_numeric and not y_numeric:
        return x_var, y_var
    return y_var, x_var


# ==================================================================
# Chart builders — JSON payloads, frontend renders with SVG/Recharts
# ==================================================================

def _chart_quant_quant(df: pd.DataFrame, x_var: str, y_var: str, graph_type: str) -> dict:
    pair = df[[x_var, y_var]].dropna()
    pair[x_var] = pd.to_numeric(pair[x_var], errors="coerce")
    pair[y_var] = pd.to_numeric(pair[y_var], errors="coerce")
    pair = pair.dropna()
    if len(pair) < 3:
        return {"graph_type": graph_type, "empty": True, "reason": tr("biv.reason.too_few_pairs")}

    x = pair[x_var].to_numpy()
    y = pair[y_var].to_numpy()

    if graph_type == "scatter":
        # Subsample to keep payload light
        if len(pair) > 2000:
            idx = np.random.RandomState(42).choice(len(pair), 2000, replace=False)
            xs, ys = x[idx], y[idx]
        else:
            xs, ys = x, y
        slope, intercept, r, p, _ = sstats.linregress(x, y)
        x_min, x_max = float(x.min()), float(x.max())
        return {
            "graph_type": "scatter",
            "points": [{"x": float(a), "y": float(b)} for a, b in zip(xs, ys)],
            "regression": {
                "slope": float(slope),
                "intercept": float(intercept),
                "x_min": x_min, "x_max": x_max,
                "y_at_x_min": float(slope * x_min + intercept),
                "y_at_x_max": float(slope * x_max + intercept),
                "r_squared": float(r ** 2),
                "p_value": float(p),
            },
            "x_label": x_var, "y_label": y_var,
            "n": int(len(pair)),
            "n_displayed": int(len(xs)),
        }

    if graph_type == "residuals":
        slope, intercept, r, _, _ = sstats.linregress(x, y)
        y_pred = slope * x + intercept
        residuals = y - y_pred
        if len(pair) > 2000:
            idx = np.random.RandomState(42).choice(len(pair), 2000, replace=False)
            yp, rr = y_pred[idx], residuals[idx]
        else:
            yp, rr = y_pred, residuals
        return {
            "graph_type": "residuals",
            "points": [{"x": float(a), "y": float(b)} for a, b in zip(yp, rr)],
            "x_label": tr("biv.residuals.predicted_label", var=y_var),
            "y_label": tr("biv.residuals.residual_label"),
            "residuals_mean": float(residuals.mean()),
            "residuals_std": float(residuals.std(ddof=1)) if len(residuals) > 1 else 0.0,
            "n": int(len(pair)),
        }

    if graph_type == "density_2d":
        # 40x40 KDE grid; falls back to a coarser histogram if KDE fails
        try:
            kde = sstats.gaussian_kde(np.vstack([x, y]))
            grid_n = 40
            xs = np.linspace(x.min(), x.max(), grid_n)
            ys = np.linspace(y.min(), y.max(), grid_n)
            xx, yy = np.meshgrid(xs, ys)
            zz = kde(np.vstack([xx.ravel(), yy.ravel()])).reshape(grid_n, grid_n)
            return {
                "graph_type": "density_2d",
                "x_edges": [float(v) for v in xs],
                "y_edges": [float(v) for v in ys],
                "grid": [[float(v) for v in row] for row in zz],
                "z_max": float(zz.max()),
                "x_label": x_var, "y_label": y_var,
                "n": int(len(pair)),
            }
        except Exception:
            counts, x_edges, y_edges = np.histogram2d(x, y, bins=30)
            return {
                "graph_type": "density_2d",
                "x_edges": [float(v) for v in x_edges[:-1]],
                "y_edges": [float(v) for v in y_edges[:-1]],
                "grid": [[float(v) for v in row] for row in counts.T],
                "z_max": float(counts.max() if counts.size else 0.0),
                "x_label": x_var, "y_label": y_var,
                "n": int(len(pair)),
                "fallback": "histogram2d",
            }

    raise HTTPException(400, tr("biv.graph_type_unknown_quant_quant", type=graph_type))


def _group_iqr_summary(values: np.ndarray) -> dict:
    q1, median, q3 = (float(np.percentile(values, q)) for q in (25, 50, 75))
    iqr = q3 - q1
    lo_fence, hi_fence = q1 - 1.5 * iqr, q3 + 1.5 * iqr
    in_range = values[(values >= lo_fence) & (values <= hi_fence)]
    out = values[(values < lo_fence) | (values > hi_fence)]
    return {
        "min": float(values.min()),
        "max": float(values.max()),
        "q1": q1, "median": median, "q3": q3, "iqr": iqr,
        "whisker_lo": float(in_range.min()) if in_range.size else float(values.min()),
        "whisker_hi": float(in_range.max()) if in_range.size else float(values.max()),
        "outliers": [float(v) for v in out[:200].tolist()],
        "n_outliers": int(out.size),
    }


def _chart_quant_qual(df: pd.DataFrame, x_var: str, y_var: str, graph_type: str,
                      max_groups: int = 20) -> dict:
    quant_var, qual_var = _orient_quant_qual(df, x_var, y_var)
    pair = df[[quant_var, qual_var]].dropna()
    pair[quant_var] = pd.to_numeric(pair[quant_var], errors="coerce")
    pair = pair.dropna()
    if len(pair) < 3:
        return {"graph_type": graph_type, "empty": True, "reason": tr("biv.reason.too_few_pairs")}

    pair[qual_var] = pair[qual_var].astype(str)
    # Keep groups by descending size to avoid wild long tails
    counts = pair[qual_var].value_counts()
    keep = counts.head(max_groups).index.tolist()
    pair = pair[pair[qual_var].isin(keep)]

    grouped = pair.groupby(qual_var, sort=False)
    # Order groups by sorted label for stable display
    labels_sorted = sorted(grouped.groups.keys(), key=lambda s: str(s))

    if graph_type == "boxplot":
        groups = []
        for label in labels_sorted:
            vals = pair.loc[pair[qual_var] == label, quant_var].to_numpy()
            if vals.size < 1:
                continue
            entry = {"label": str(label), "n": int(vals.size)}
            if vals.size == 1:
                v = float(vals[0])
                entry.update({"min": v, "max": v, "q1": v, "median": v, "q3": v,
                              "iqr": 0.0, "whisker_lo": v, "whisker_hi": v,
                              "outliers": [], "n_outliers": 0})
            else:
                entry.update(_group_iqr_summary(vals))
            groups.append(entry)
        return {
            "graph_type": "boxplot",
            "groups": groups,
            "quant_label": quant_var,
            "qual_label": qual_var,
            "n_groups": len(groups),
        }

    if graph_type == "violin":
        groups = []
        for label in labels_sorted:
            vals = pair.loc[pair[qual_var] == label, quant_var].to_numpy()
            if vals.size < 2:
                continue
            try:
                kde = sstats.gaussian_kde(vals)
            except Exception:
                continue
            v_min, v_max = float(vals.min()), float(vals.max())
            pad = (v_max - v_min) * 0.08 if v_max > v_min else 1.0
            xs = np.linspace(v_min - pad, v_max + pad, 80)
            ys = kde(xs)
            groups.append({
                "label": str(label),
                "points": [{"x": float(a), "y": float(b)} for a, b in zip(xs, ys)],
                "min": v_min, "max": v_max,
                "q1": float(np.percentile(vals, 25)),
                "median": float(np.median(vals)),
                "q3": float(np.percentile(vals, 75)),
                "n": int(vals.size),
            })
        return {
            "graph_type": "violin",
            "groups": groups,
            "quant_label": quant_var,
            "qual_label": qual_var,
            "n_groups": len(groups),
        }

    if graph_type == "mean_bar":
        groups = []
        for label in labels_sorted:
            vals = pair.loc[pair[qual_var] == label, quant_var].to_numpy()
            if vals.size < 1:
                continue
            mean = float(vals.mean())
            n = int(vals.size)
            if n < 2:
                ci_lo, ci_hi = mean, mean
            else:
                std = float(vals.std(ddof=1))
                # Student's t critical value at 95 %
                t_crit = float(sstats.t.ppf(0.975, df=n - 1))
                margin = t_crit * std / np.sqrt(n)
                ci_lo, ci_hi = mean - margin, mean + margin
            groups.append({"label": str(label), "mean": mean, "ci_lo": ci_lo, "ci_hi": ci_hi, "n": n})
        return {
            "graph_type": "mean_bar",
            "groups": groups,
            "quant_label": quant_var,
            "qual_label": qual_var,
            "n_groups": len(groups),
        }

    if graph_type == "strip":
        groups = []
        rng = np.random.RandomState(42)
        for label in labels_sorted:
            vals = pair.loc[pair[qual_var] == label, quant_var].to_numpy()
            if vals.size < 1:
                continue
            if vals.size > 200:
                idx = rng.choice(vals.size, 200, replace=False)
                vals = vals[idx]
            groups.append({
                "label": str(label),
                "values": [float(v) for v in vals.tolist()],
                "n_total": int(pair.loc[pair[qual_var] == label, quant_var].size),
            })
        return {
            "graph_type": "strip",
            "groups": groups,
            "quant_label": quant_var,
            "qual_label": qual_var,
            "n_groups": len(groups),
        }

    raise HTTPException(400, tr("biv.graph_type_unknown_quant_qual", type=graph_type))


def _chart_qual_qual(df: pd.DataFrame, x_var: str, y_var: str, graph_type: str,
                     max_levels: int = 20) -> dict:
    pair = df[[x_var, y_var]].dropna()
    if len(pair) < 1:
        return {"graph_type": graph_type, "empty": True, "reason": tr("biv.reason.no_valid_pairs")}

    pair[x_var] = pair[x_var].astype(str)
    pair[y_var] = pair[y_var].astype(str)

    # Keep top-N modalities for each axis
    top_x = pair[x_var].value_counts().head(max_levels).index.tolist()
    top_y = pair[y_var].value_counts().head(max_levels).index.tolist()
    pair = pair[pair[x_var].isin(top_x) & pair[y_var].isin(top_y)]
    if len(pair) < 1:
        return {"graph_type": graph_type, "empty": True, "reason": tr("biv.reason.no_valid_pairs_after_filter")}

    # Sort modalities alphabetically for stable display
    rows = sorted(pair[x_var].unique().tolist())
    cols = sorted(pair[y_var].unique().tolist())
    ct = pd.crosstab(pair[x_var], pair[y_var]).reindex(index=rows, columns=cols, fill_value=0)
    counts = ct.to_numpy(dtype=float)
    grand = float(counts.sum())
    row_totals = counts.sum(axis=1)
    col_totals = counts.sum(axis=0)
    percentages = (counts / grand * 100.0) if grand > 0 else counts * 0.0

    # Expected frequencies + standardized residuals (Pearson)
    if grand > 0 and len(rows) >= 2 and len(cols) >= 2:
        try:
            chi2_stat, _, _, expected = sstats.chi2_contingency(counts)
            with np.errstate(divide="ignore", invalid="ignore"):
                residuals = np.where(expected > 0, (counts - expected) / np.sqrt(expected), 0.0)
        except Exception:
            expected = np.full_like(counts, np.nan)
            residuals = np.full_like(counts, 0.0)
    else:
        expected = np.full_like(counts, np.nan)
        residuals = np.full_like(counts, 0.0)

    base = {
        "rows": rows,
        "cols": cols,
        "x_label": x_var,
        "y_label": y_var,
        "counts": [[float(v) for v in row] for row in counts],
        "percentages": [[float(v) for v in row] for row in percentages],
        "row_totals": [float(v) for v in row_totals],
        "col_totals": [float(v) for v in col_totals],
        "grand_total": grand,
    }

    if graph_type == "heatmap":
        base.update({
            "graph_type": "heatmap",
            "expected": [[None if not np.isfinite(v) else float(v) for v in row] for row in expected],
            "residuals": [[float(v) for v in row] for row in residuals],
        })
        return base

    if graph_type == "stacked_bar":
        base["graph_type"] = "stacked_bar"
        return base

    if graph_type == "mosaic":
        base["graph_type"] = "mosaic"
        return base

    if graph_type == "grouped_bar":
        # Effectifs BRUTS côte à côte. Les trois autres figures du croisement
        # répondent à d'autres questions : le tableau croisé donne le détail
        # chiffré, les barres empilées ramènent chaque modalité à 100 % pour
        # comparer des compositions, la mosaïque pondère par les effectifs.
        # Aucune ne permet de comparer directement combien d'observations
        # tombent dans chaque case, ce qui est pourtant la lecture la plus
        # immédiate d'un tableau de contingence.
        base["graph_type"] = "grouped_bar"
        return base

    raise HTTPException(400, tr("biv.graph_type_unknown_qual_qual", type=graph_type))


def _build_chart(df: pd.DataFrame, x_var: str, y_var: str,
                 analysis_type: str, graph_type: str) -> dict:
    if analysis_type == "quant_quant":
        return _chart_quant_quant(df, x_var, y_var, graph_type)
    if analysis_type == "quant_qual":
        return _chart_quant_qual(df, x_var, y_var, graph_type)
    if analysis_type == "qual_qual":
        return _chart_qual_qual(df, x_var, y_var, graph_type)
    return {"graph_type": graph_type, "empty": True, "reason": tr("biv.analysis_type_unknown")}


# ==================================================================
# Non-parametric complements (in-route, not in stats_utils.py)
# ==================================================================

def _enrich_quant_qual(df: pd.DataFrame, x_var: str, y_var: str, statistics: dict) -> dict:
    """Add Kruskal-Wallis and (if 2 groups) Welch t-test on top of the ANOVA."""
    quant_var, qual_var = _orient_quant_qual(df, x_var, y_var)
    pair = df[[quant_var, qual_var]].dropna()
    pair[quant_var] = pd.to_numeric(pair[quant_var], errors="coerce")
    pair = pair.dropna()
    if len(pair) < 3:
        return statistics

    groups = [g[quant_var].to_numpy() for _, g in pair.groupby(qual_var, sort=False)
              if len(g) >= 1]
    if len(groups) >= 2:
        try:
            h_stat, h_p = sstats.kruskal(*groups)
            statistics["kruskal_h"] = float(h_stat)
            statistics["kruskal_p"] = float(h_p)
        except Exception:
            pass

    if len(groups) == 2 and all(g.size >= 2 for g in groups):
        try:
            t_stat, t_p = sstats.ttest_ind(groups[0], groups[1], equal_var=False)
            statistics["welch_t"] = float(t_stat)
            statistics["welch_p"] = float(t_p)
        except Exception:
            pass

    return statistics


# ==================================================================
# Request models
# ==================================================================

class AnalyzeReq(BaseModel):
    session_id: str
    x: str
    y: str
    stats_options: Optional[List[str]] = None  # forwarded to stats_utils


class ChartReq(BaseModel):
    session_id: str
    x: str
    y: str
    graph_type: str


class CorrelationReq(BaseModel):
    session_id: str
    variables: Optional[List[str]] = None        # default = all numeric
    method: str = "pearson"                      # 'pearson' | 'spearman' | 'kendall'


class ExportReq(BaseModel):
    session_id: str
    x: str
    y: str
    filename: str = "analyse_bivariee"

class WordcloudReq(BaseModel):
    session_id: str
    text_variable: str
    quant_variable: str
    mode: str = "categorical"   # 'categorical' | 'text'
    estimator: str = "mean"     # 'mean' | 'median'
    theme: str = "light"        # 'light' | 'dark' (couleurs lisibles)
    max_words: int = 120

# ==================================================================
# Routes
# ==================================================================

@router.get("/variables/{session_id}")
def list_variables(session_id: str):
    """Typed column list, identical shape to /api/univariate/variables."""
    df = _get_df(session_id)
    variables = []
    for col in df.columns:
        s = df[col]
        variables.append({
            "name": str(col),
            "type": detect_variable_type(s),
            "missing_count": int(s.isnull().sum()),
            "missing_pct": round(float(s.isnull().mean() * 100), 2),
            "unique_count": int(s.nunique(dropna=True)),
            "dtype": str(s.dtype),
        })
    return {"variables": variables, "n": len(variables)}


@router.post("/analyze")
def analyze(req: AnalyzeReq):
    """Full bivariate analysis for a single (x, y) pair."""
    df = _get_df(req.session_id)
    if req.x not in df.columns or req.y not in df.columns:
        raise HTTPException(400, tr("biv.variable_not_found"))
    if req.x == req.y:
        raise HTTPException(400, tr("biv.select_two_different"))

    validation = validate_bivariate_variables(df, req.x, req.y)
    if not validation["valid"]:
        raise HTTPException(400, validation["message"])

    # Default stats options chosen to maximize useful output without being noisy
    analysis_type = determine_analysis_type(df, req.x, req.y)
    if req.stats_options is None:
        defaults = {
            "quant_quant": ["correlation", "regression", "normality"],
            "quant_qual":  ["anova", "variance_equality", "normality"],
            "qual_qual":   ["independence", "association", "fisher"],
        }
        stats_options = defaults.get(analysis_type, [])
    else:
        stats_options = req.stats_options

    analysis = get_bivariate_analysis(
        df, req.x, req.y,
        analysis_type=analysis_type,
        stats_options=stats_options,
    )
    if "error" in analysis:
        raise HTTPException(400, analysis["error"])

    statistics = analysis.get("statistics", {})

    # Inject KW + Welch on top of ANOVA where applicable
    if analysis_type == "quant_qual":
        statistics = _enrich_quant_qual(df, req.x, req.y, statistics)

    effect_sizes = calculate_effect_sizes(analysis_type, statistics)
    interpretation = generate_bivariate_interpretation(analysis)

    default_graph = _default_graph_type(analysis_type)
    chart_data = _build_chart(df, req.x, req.y, analysis_type, default_graph)

    payload = {
        "x": req.x,
        "y": req.y,
        "analysis_type": analysis_type,
        "n_obs": int(analysis.get("n_obs", 0)),
        "complete_cases": int(analysis.get("complete_cases", 0)),
        "missing_x": int(analysis.get("missing_x", 0)),
        "missing_y": int(analysis.get("missing_y", 0)),
        "stats_options": stats_options,
        "statistics": statistics,
        "effect_sizes": effect_sizes,
        "interpretation": interpretation,
        # Contingency / expected only relevant for qual_qual; keep small
        "contingency_table": analysis.get("contingency_table"),
        "expected_frequencies": analysis.get("expected_frequencies"),
        "graph_type": default_graph,
        "available_graph_types": _available_graph_types(analysis_type),
        "chart_data": chart_data,
    }
    return clean(payload)


@router.post("/chart")
def chart(req: ChartReq):
    """Recompute just the chart payload for a (x, y, graph_type) tuple."""
    df = _get_df(req.session_id)
    if req.x not in df.columns or req.y not in df.columns:
        raise HTTPException(400, tr("biv.variable_not_found"))
    analysis_type = determine_analysis_type(df, req.x, req.y)
    data = _build_chart(df, req.x, req.y, analysis_type, req.graph_type)
    return clean({
        "x": req.x, "y": req.y,
        "analysis_type": analysis_type,
        "chart_data": data,
    })


@router.post("/correlation-matrix")
def correlation_matrix(req: CorrelationReq):
    """Numeric correlation matrix + ranked strong/weak pairs."""
    df = _get_df(req.session_id)
    if req.method not in ("pearson", "spearman", "kendall"):
        raise HTTPException(400, tr("biv.method_unknown", method=req.method))

    sub = df
    if req.variables:
        missing = [v for v in req.variables if v not in df.columns]
        if missing:
            raise HTTPException(400, tr("biv.variables_not_found", names=missing))
        sub = df[req.variables]

    result = get_correlation_analysis(sub, method=req.method)
    if "error" in result and result.get("correlation_matrix") is None:
        raise HTTPException(400, result["error"])

    matrix_df = result.get("correlation_matrix")
    if matrix_df is None:
        labels: list[str] = []
        matrix: list[list[float | None]] = []
    else:
        # Replace NaNs with None so the front can render gaps cleanly
        clean_df = matrix_df.where(pd.notna(matrix_df), None)
        labels = [str(c) for c in matrix_df.columns]
        matrix = [
            [None if v is None else float(v) for v in row]
            for row in clean_df.to_numpy().tolist()
        ]

    return clean({
        "method": req.method,
        "labels": labels,
        "matrix": matrix,
        "strong_correlations": result.get("strong_correlations", []),
        "weak_correlations": result.get("weak_correlations", []),
        "numeric_variables": result.get("numeric_variables", []),
        "n_variables": len(labels),
    })


@router.post("/export")
def export(req: ExportReq):
    """Excel workbook for the analyzed pair: summary + analysis-type-specific sheet."""
    df = _get_df(req.session_id)
    if req.x not in df.columns or req.y not in df.columns:
        raise HTTPException(400, tr("biv.variable_not_found"))
    validation = validate_bivariate_variables(df, req.x, req.y)
    if not validation["valid"]:
        raise HTTPException(400, validation["message"])

    analysis_type = determine_analysis_type(df, req.x, req.y)
    analysis = get_bivariate_analysis(df, req.x, req.y, analysis_type=analysis_type)
    if "error" in analysis:
        raise HTTPException(400, analysis["error"])
    statistics = analysis.get("statistics", {})
    if analysis_type == "quant_qual":
        statistics = _enrich_quant_qual(df, req.x, req.y, statistics)
    effect_sizes = calculate_effect_sizes(analysis_type, statistics)
    interpretation = generate_bivariate_interpretation(analysis)

    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:

        # ---- Sheet: Résumé ----
        summary_rows = [
            (tr("biv.export.row_variable_x"), req.x),
            (tr("biv.export.row_variable_y"), req.y),
            (tr("biv.export.row_analysis_type"), analysis_type),
            (tr("biv.export.row_total_obs"), analysis.get("n_obs")),
            (tr("biv.export.row_complete_cases"), analysis.get("complete_cases")),
            (tr("biv.export.row_missing_x"), analysis.get("missing_x")),
            (tr("biv.export.row_missing_y"), analysis.get("missing_y")),
        ]
        pd.DataFrame(summary_rows, columns=[tr("biv.export.col_indicator"), tr("biv.export.col_value")]).to_excel(
            writer, sheet_name=tr("biv.export.sheet_summary"), index=False)

        # ---- Sheet: Tests ----
        skip = {"group_stats", "quant_variable", "qual_variable"}
        test_rows = [(k, v) for k, v in statistics.items() if k not in skip]
        pd.DataFrame(test_rows, columns=[tr("biv.export.col_statistic"), tr("biv.export.col_value")]).to_excel(
            writer, sheet_name=tr("biv.export.sheet_tests"), index=False)

        # ---- Sheet: Tailles d'effet ----
        if effect_sizes:
            pd.DataFrame(list(effect_sizes.items()),
                         columns=[tr("biv.export.col_measure"), tr("biv.export.col_interpretation")]).to_excel(
                writer, sheet_name=tr("biv.export.sheet_effect_sizes"), index=False)

        # ---- Sheet: Interprétation ----
        if interpretation:
            recos = interpretation.get("recommendations", []) or []
            interp_rows = [
                (tr("biv.export.row_summary"), interpretation.get("summary", "")),
                (tr("biv.export.row_significance"), interpretation.get("statistical_significance", "")),
                (tr("biv.export.row_effect_size"), interpretation.get("effect_size", "")),
            ] + [(tr("biv.export.row_reco", num=i + 1), r) for i, r in enumerate(recos)]
            pd.DataFrame(interp_rows, columns=[tr("biv.export.col_section"), tr("biv.export.col_text")]).to_excel(
                writer, sheet_name=tr("biv.export.sheet_interpretation"), index=False)

        # ---- Type-specific sheet ----
        if analysis_type == "qual_qual":
            ct = analysis.get("contingency_table")
            if ct:
                pd.DataFrame(ct).to_excel(writer, sheet_name=tr("biv.export.sheet_contingency"))
            ef = analysis.get("expected_frequencies")
            if ef:
                pd.DataFrame(ef).to_excel(writer, sheet_name=tr("biv.export.sheet_expected"))

        elif analysis_type == "quant_qual":
            group_stats = statistics.get("group_stats") or {}
            if group_stats:
                rows = []
                for label, gs in group_stats.items():
                    rows.append({
                        tr("biv.export.col_group"): label,
                        tr("biv.export.col_n"): gs.get("count"),
                        tr("biv.export.col_mean"): gs.get("mean"),
                        tr("biv.export.col_std"): gs.get("std"),
                        tr("biv.export.col_min"): gs.get("min"),
                        tr("biv.export.col_q1"): gs.get("q1"),
                        tr("biv.export.col_median"): gs.get("median"),
                        tr("biv.export.col_q3"): gs.get("q3"),
                        tr("biv.export.col_max"): gs.get("max"),
                    })
                pd.DataFrame(rows).to_excel(writer, sheet_name=tr("biv.export.sheet_groups"), index=False)

        elif analysis_type == "quant_quant":
            pair = df[[req.x, req.y]].dropna()
            pair[req.x] = pd.to_numeric(pair[req.x], errors="coerce")
            pair[req.y] = pd.to_numeric(pair[req.y], errors="coerce")
            pair = pair.dropna()
            if len(pair):
                slope = statistics.get("slope")
                intercept = statistics.get("intercept")
                if slope is not None and intercept is not None:
                    y_pred = slope * pair[req.x] + intercept
                    out = pd.DataFrame({
                        req.x: pair[req.x].values,
                        req.y: pair[req.y].values,
                        tr("biv.export.col_y_predicted"): y_pred.values,
                        tr("biv.export.col_residual"): (pair[req.y] - y_pred).values,
                    })
                    out.to_excel(writer, sheet_name=tr("biv.export.sheet_regression"), index=False)

    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{req.filename}.xlsx"'},
    )

@router.post("/wordcloud")
def wordcloud(req: WordcloudReq):
    """Nuage de mots bivarié : chaque mot pondéré par une variable quantitative."""
    df = _get_df(req.session_id)
    if req.text_variable not in df.columns or req.quant_variable not in df.columns:
        raise HTTPException(400, tr("biv.variable_not_found"))
    if not pd.api.types.is_numeric_dtype(df[req.quant_variable]):
        raise HTTPException(400, tr("biv.quant_weight_required"))
    if req.mode not in ("categorical", "text"):
        raise HTTPException(400, tr("biv.mode_unknown", mode=req.mode))
    result = create_bivariate_wordcloud(
        df,
        text_variable=req.text_variable,
        quant_variable=req.quant_variable,
        mode=req.mode,
        estimator=req.estimator,
        theme=req.theme,
        max_words=req.max_words,
    )
    return clean(result)