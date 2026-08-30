"""
Univariate analysis routes.

Wraps the existing utilities in `stats_utils.py` (get_quantitative_statistics,
get_qualitative_statistics) and produces chart-ready data for the frontend
to render with Recharts.

Three endpoints:
- GET  /api/univariate/variables/{sid}   → typed list for the picker
- POST /api/univariate/analyze           → stats + default chart for each variable
- POST /api/univariate/chart             → recompute chart data for a (var, graph_type)
- POST /api/univariate/export            → Excel workbook of the analysis
"""

from __future__ import annotations
import io
import re
from typing import List

import numpy as np
import pandas as pd
from scipy import stats as sstats
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from backend.utils.stats_utils import (
    detect_univariate_variable_type,
    get_quantitative_statistics,
    get_qualitative_statistics,
    get_textual_statistics,
)
from backend.session_store import get_value
from backend.serialization import clean
from backend.i18n import tr

router = APIRouter(prefix="/api/univariate", tags=["univariate"])


# ==================================================================
# helpers
# ==================================================================

def _get_df(session_id: str) -> pd.DataFrame:
    df = get_value(session_id, "processed_data")
    if df is None:
        raise HTTPException(status_code=404, detail=tr("core.session_not_found"))
    return df


def _sturges(n: int) -> int:
    """Default bin count — Sturges, clamped."""
    if n <= 1:
        return 1
    return min(60, max(10, int(np.ceil(np.log2(n) + 1))))


def _default_graph_type(var_type: str) -> str:
    if var_type == "quantitative":
        return "histogram"
    if var_type == "texte":
        return "wordcloud"
    return "bar"


def _build_quant_chart(series: pd.Series, graph_type: str) -> dict:
    s = pd.to_numeric(series, errors="coerce").dropna()
    if len(s) == 0:
        return {"graph_type": graph_type, "empty": True, "reason": tr("uv.reason.no_numeric_value")}

    if graph_type == "histogram":
        counts, edges = np.histogram(s, bins=_sturges(len(s)))
        bins = []
        for i in range(len(counts)):
            bins.append({
                "bin_start": float(edges[i]),
                "bin_end": float(edges[i + 1]),
                "bin_mid": float((edges[i] + edges[i + 1]) / 2),
                "count": int(counts[i]),
                "label": f"{edges[i]:.2f}",
            })
        return {"graph_type": "histogram", "bins": bins, "n": int(len(s))}

    if graph_type == "boxplot":
        q1, median, q3 = [float(s.quantile(q)) for q in (0.25, 0.5, 0.75)]
        iqr = q3 - q1
        lo_fence, hi_fence = q1 - 1.5 * iqr, q3 + 1.5 * iqr
        in_range = s[(s >= lo_fence) & (s <= hi_fence)]
        whisker_lo = float(in_range.min()) if len(in_range) else float(s.min())
        whisker_hi = float(in_range.max()) if len(in_range) else float(s.max())
        outliers = [float(v) for v in s[(s < lo_fence) | (s > hi_fence)].tolist()]
        return {
            "graph_type": "boxplot",
            "q1": q1, "median": median, "q3": q3, "iqr": iqr,
            "whisker_lo": whisker_lo, "whisker_hi": whisker_hi,
            "min": float(s.min()), "max": float(s.max()),
            "outliers": outliers[:300],
            "n_outliers": len(outliers),
            "n": int(len(s)),
        }

    if graph_type in ("violin", "density"):
        try:
            kde = sstats.gaussian_kde(s)
        except Exception:
            return {"graph_type": graph_type, "empty": True, "reason": tr("uv.reason.zero_variance")}
        x_min, x_max = float(s.min()), float(s.max())
        pad = (x_max - x_min) * 0.08 if x_max > x_min else 1.0
        xs = np.linspace(x_min - pad, x_max + pad, 180)
        ys = kde(xs)
        points = [{"x": float(x), "y": float(y)} for x, y in zip(xs, ys)]
        result = {"graph_type": graph_type, "points": points, "n": int(len(s))}
        if graph_type == "violin":
            result.update({
                "q1": float(s.quantile(0.25)),
                "median": float(s.quantile(0.5)),
                "q3": float(s.quantile(0.75)),
                "min": float(s.min()), "max": float(s.max()),
            })
        return result

    if graph_type == "qq_plot":
        if len(s) < 3:
            return {"graph_type": "qq_plot", "empty": True, "reason": tr("uv.reason.too_few_observations")}
        (theoretical, sample), (slope, intercept, r) = sstats.probplot(s, dist="norm")
        # Sub-sample heavy sets for rendering
        if len(theoretical) > 500:
            idx = np.linspace(0, len(theoretical) - 1, 500).astype(int)
            theoretical = theoretical[idx]
            sample = sample[idx]
        points = [{"theoretical": float(t), "sample": float(v)}
                  for t, v in zip(theoretical, sample)]
        t_min, t_max = float(theoretical.min()), float(theoretical.max())
        return {
            "graph_type": "qq_plot",
            "points": points,
            "ref_line": {
                "x1": t_min, "y1": slope * t_min + intercept,
                "x2": t_max, "y2": slope * t_max + intercept,
            },
            "r_squared": float(r ** 2),
            "n": int(len(s)),
        }

    if graph_type == "ecdf":
        # Fonction de répartition empirique : F(x) = part des observations
        # inférieures ou égales à x. Elle répond à une question qu'aucune autre
        # figure ne traite ici, « quelle proportion se trouve en dessous de
        # telle valeur », et permet de lire médiane, quartiles et centiles
        # directement sur le tracé.
        values = np.sort(s.values.astype(float))
        n = len(values)
        proportions = np.arange(1, n + 1, dtype=float) / n

        # Aux valeurs répétées, on ne garde que le dernier palier : la courbe
        # est en escalier, un même x ne peut pas avoir deux ordonnées.
        keep = np.append(values[1:] != values[:-1], True)
        values, proportions = values[keep], proportions[keep]

        if len(values) > 600:
            idx = np.unique(np.append(np.linspace(0, len(values) - 1, 600).astype(int), len(values) - 1))
            values, proportions = values[idx], proportions[idx]

        points = [{"x": float(x), "p": float(p)} for x, p in zip(values, proportions)]
        quartiles = [
            {"label": tr("uv.quartile_q1"), "value": float(s.quantile(0.25)), "p": 0.25},
            {"label": tr("uv.quartile_median"), "value": float(s.quantile(0.5)), "p": 0.5},
            {"label": tr("uv.quartile_q3"), "value": float(s.quantile(0.75)), "p": 0.75},
        ]
        return {
            "graph_type": "ecdf",
            "points": points,
            "quartiles": quartiles,
            "min": float(s.min()), "max": float(s.max()),
            "n": int(len(s)),
        }

    raise HTTPException(400, tr("uv.graph_type_unknown_quant", type=graph_type))


def _build_qual_chart(series: pd.Series, graph_type: str, top_n: int = 20) -> dict:
    vc = series.dropna().astype(str).value_counts()
    if len(vc) == 0:
        return {"graph_type": graph_type, "empty": True, "reason": tr("uv.reason.empty_column")}
    total = int(vc.sum())
    head = vc.head(top_n)

    categories = [{
        "label": str(label),
        "count": int(count),
        "percentage": round(float(count) / total * 100, 2),
    } for label, count in head.items()]

    if len(vc) > top_n:
        other_count = int(vc.iloc[top_n:].sum())
        categories.append({
            "label": tr("uv.other_categories", count=len(vc) - top_n),
            "count": other_count,
            "percentage": round(other_count / total * 100, 2),
            "is_other": True,
        })

    if graph_type in ("bar", "pie", "donut", "treemap"):
        return {
            "graph_type": graph_type,
            "categories": categories,
            "total": total,
            "n_unique": int(len(vc)),
        }

    if graph_type == "pareto":
        # Barres triées par effectif décroissant, plus la courbe des effectifs
        # cumulés. Le diagramme répond à « combien de modalités suffisent à
        # couvrir l'essentiel », question qu'un diagramme en barres ordinaire
        # laisse à l'estimation visuelle.
        #
        # Le regroupement « Autres » du diagramme en barres n'a pas de sens ici :
        # il fausserait le cumul en plaçant d'un coup une masse à la fin. On
        # reprend donc TOUTES les modalités, triées.
        ordered = vc.sort_values(ascending=False)
        counts = ordered.values.astype(float)
        cumulative = np.cumsum(counts) / total * 100.0

        rows = [{
            "label": str(label),
            "count": int(count),
            "percentage": round(float(count) / total * 100, 2),
            "cumulative": round(float(cum), 2),
            "rank": i + 1,
        } for i, (label, count, cum) in enumerate(zip(ordered.index, counts, cumulative))]

        # Nombre de modalités nécessaires pour atteindre 80 % des observations,
        # le repère usuel du diagramme.
        n_for_80 = int(np.searchsorted(cumulative, 80.0) + 1)
        n_for_80 = min(n_for_80, len(rows))

        return {
            "graph_type": "pareto",
            "rows": rows[:60],
            "truncated": len(rows) > 60,
            "total": total,
            "n_unique": int(len(vc)),
            "n_for_80": n_for_80,
            "share_of_modalities_for_80": round(100.0 * n_for_80 / max(len(rows), 1), 1),
        }

    raise HTTPException(400, tr("uv.graph_type_unknown_qual", type=graph_type))

# Mots vides français les plus courants — on les retire avant de compter les
# mots d'un texte libre, pour ne pas remplir le nuage de "de", "la", "et"...
_FRENCH_STOPWORDS = {
    "le", "la", "les", "un", "une", "des", "de", "du", "au", "aux", "et",
    "ou", "où", "que", "qui", "quoi", "dont", "à", "en", "dans", "sur",
    "sous", "pour", "par", "avec", "sans", "ce", "cet", "cette", "ces",
    "il", "elle", "ils", "elles", "on", "nous", "vous", "je", "tu", "se",
    "son", "sa", "ses", "leur", "leurs", "mon", "ma", "mes", "ton", "ta",
    "tes", "notre", "votre", "est", "sont", "être", "avoir", "a", "ont",
    "été", "fait", "faire", "plus", "moins", "très", "bien", "aussi",
    "comme", "donc", "mais", "ne", "pas", "y", "si", "tout", "tous",
    "toute", "toutes", "car", "ni",
}


def _tokenize_words(texts, min_length=3):
    """Découpe une liste de textes en mots, en écartant la ponctuation,
    les mots vides français et les mots trop courts (< min_length)."""
    counts: dict[str, int] = {}
    for text in texts:
        for raw in re.split(r"[^\w']+", str(text).lower()):
            word = raw.strip("'-")
            if len(word) < min_length or word in _FRENCH_STOPWORDS or word.isdigit():
                continue
            counts[word] = counts.get(word, 0) + 1
    return counts


def _build_wordcloud_chart(series: pd.Series, top_n: int = 100) -> dict:
    """
    Construit un nuage de mots pour les variables de type 'texte'.

    Deux cas, détectés automatiquement :
      - modalités courtes mais trop nombreuses (ex. pays) → chaque valeur
        distincte devient un "mot" du nuage, pondéré par son effectif ;
      - texte libre (ex. commentaires) → le texte de chaque ligne est
        découpé en mots, comptés sur l'ensemble de la colonne.
    """
    non_null = series.dropna().astype(str)
    if len(non_null) == 0:
        return {"graph_type": "wordcloud", "empty": True, "reason": tr("uv.reason.empty_column")}

    avg_length = non_null.str.len().mean()
    unique_ratio = non_null.nunique() / len(non_null)
    is_free_text = avg_length > 25 and unique_ratio > 0.3

    if is_free_text:
        counts = _tokenize_words(non_null.tolist())
        mode = "tokens"
    else:
        counts = non_null.value_counts().to_dict()
        mode = "categories"

    if not counts:
        return {"graph_type": "wordcloud", "empty": True, "reason": tr("uv.reason.no_usable_word")}

    total = sum(counts.values())
    top_items = sorted(counts.items(), key=lambda kv: kv[1], reverse=True)[:top_n]
    words = [
        {
            "text": str(word),
            "count": int(count),
            "percentage": round(float(count) / total * 100, 2),
        }
        for word, count in top_items
    ]

    return {
        "graph_type": "wordcloud",
        "words": words,
        "total": int(total),
        "n_unique": int(len(counts)),
        "mode": mode,
    }


def _build_chart(series: pd.Series, var_type: str, graph_type: str) -> dict:
    if var_type == "quantitative":
        return _build_quant_chart(series, graph_type)
    if var_type == "texte":
        return _build_wordcloud_chart(series)
    return _build_qual_chart(series, graph_type)


# ==================================================================
# request models
# ==================================================================

class AnalyzeReq(BaseModel):
    session_id: str
    variables: List[str]


class ChartReq(BaseModel):
    session_id: str
    variable: str
    graph_type: str


class ExportReq(BaseModel):
    session_id: str
    variables: List[str]
    filename: str = "analyse_univariee"


# ==================================================================
# routes
# ==================================================================

@router.get("/variables/{session_id}")
def list_variables(session_id: str):
    """Return typed column list for the variable picker."""
    df = _get_df(session_id)
    variables = []
    for col in df.columns:
        s = df[col]
        variables.append({
            "name": str(col),
            "type": detect_univariate_variable_type(s),
            "missing_count": int(s.isnull().sum()),
            "missing_pct": round(float(s.isnull().mean() * 100), 2),
            "unique_count": int(s.nunique(dropna=True)),
            "dtype": str(s.dtype),
        })
    return {"variables": variables, "n": len(variables)}


@router.post("/analyze")
def analyze(req: AnalyzeReq):
    """Batch-analyze a set of variables — stats + default chart."""
    df = _get_df(req.session_id)
    missing = [v for v in req.variables if v not in df.columns]
    if missing:
        raise HTTPException(400, tr("uv.variables_not_found", names=", ".join(missing)))
    if not req.variables:
        raise HTTPException(400, tr("uv.no_variable_selected"))

    results = {}
    counts = {"quantitative": 0, "qualitative": 0, "texte": 0}
    for var in req.variables:
        s = df[var]
        vt = detect_univariate_variable_type(s)
        counts[vt] = counts.get(vt, 0) + 1

        if vt == "quantitative":
            stats_data = get_quantitative_statistics(s)
        elif vt == "texte":
            stats_data = get_textual_statistics(s)
        else:
            stats_data = get_qualitative_statistics(s)
        # Drop bulky fields we don't need on the client (the chart carries them)
        if vt == "qualitative" and isinstance(stats_data, dict):
            stats_data.pop("value_counts", None)
            stats_data.pop("frequencies", None)

        default = _default_graph_type(vt)
        chart_data = _build_chart(s, vt, default)

        results[var] = {
            "type": vt,
            "statistics": clean(stats_data),
            "chart_data": clean(chart_data),
            "graph_type": default,
        }

    return {
        "results": results,
        "summary": {
            "n_variables": len(req.variables),
            "n_quantitative": counts["quantitative"],
            "n_qualitative": counts["qualitative"],
            "n_texte": counts["texte"],
        },
    }


@router.post("/chart")
def chart(req: ChartReq):
    """Recompute just the chart payload for a single (variable, graph_type)."""
    df = _get_df(req.session_id)
    if req.variable not in df.columns:
        raise HTTPException(400, tr("uv.variable_not_found", name=req.variable))
    s = df[req.variable]
    vt = detect_univariate_variable_type(s)
    data = _build_chart(s, vt, req.graph_type)
    return {"variable": req.variable, "type": vt, "chart_data": clean(data)}


@router.post("/export")
def export(req: ExportReq):
    """Excel workbook: summary sheet + one sheet per variable."""
    df = _get_df(req.session_id)
    missing = [v for v in req.variables if v not in df.columns]
    if missing:
        raise HTTPException(400, tr("uv.variables_not_found", names=", ".join(missing)))

    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        # ---- Summary ----
        rows = []
        for var in req.variables:
            s = df[var]
            vt = detect_univariate_variable_type(s)
            if vt == "quantitative":
                stats_data = get_quantitative_statistics(s)
            elif vt == "texte":
                stats_data = get_textual_statistics(s)
            else:
                stats_data = get_qualitative_statistics(s)

            if vt == "quantitative":
                rows.append({
                    tr("uv.export.col_variable"): var,
                    tr("uv.export.col_type"): "quantitative",
                    tr("uv.export.col_n"): stats_data.get("count"),
                    tr("uv.export.col_missing_pct"): round(float(stats_data.get("missing_percentage", 0) or 0), 2),
                    tr("uv.export.col_mean"): stats_data.get("mean"),
                    tr("uv.export.col_median"): stats_data.get("median"),
                    tr("uv.export.col_std"): stats_data.get("std"),
                    tr("uv.export.col_min"): stats_data.get("min"),
                    tr("uv.export.col_max"): stats_data.get("max"),
                    tr("uv.export.col_q1"): stats_data.get("q1"),
                    tr("uv.export.col_q3"): stats_data.get("q3"),
                    tr("uv.export.col_skewness"): stats_data.get("skewness"),
                    tr("uv.export.col_kurtosis"): stats_data.get("kurtosis"),
                })
            elif vt == "texte":
                rows.append({
                    tr("uv.export.col_variable"): var,
                    tr("uv.export.col_type"): "texte",
                    tr("uv.export.col_n"): stats_data.get("count"),
                    tr("uv.export.col_missing_pct"): round(float(stats_data.get("missing_percentage", 0) or 0), 2),
                    tr("uv.export.col_unique_count"): stats_data.get("unique_count"),
                    tr("uv.export.col_unique_pct"): stats_data.get("unique_percentage"),
                    tr("uv.export.col_avg_length"): stats_data.get("avg_length"),
                    tr("uv.export.col_avg_word_count"): stats_data.get("avg_word_count"),
                })
            else:
                rows.append({
                    tr("uv.export.col_variable"): var,
                    tr("uv.export.col_type"): "qualitative",
                    tr("uv.export.col_n"): stats_data.get("count"),
                    tr("uv.export.col_missing_pct"): round(float(stats_data.get("missing_percentage", 0) or 0), 2),
                    tr("uv.export.col_modalities"): stats_data.get("unique_count"),
                    tr("uv.export.col_mode"): stats_data.get("mode"),
                    tr("uv.export.col_mode_frequency"): stats_data.get("mode_frequency"),
                    tr("uv.export.col_concentration_pct"): round(float(stats_data.get("concentration", 0) or 0), 2),
                    tr("uv.export.col_entropy"): stats_data.get("entropy"),
                    tr("uv.export.col_gini"): stats_data.get("gini_index"),
                })
        pd.DataFrame(rows).to_excel(writer, sheet_name=tr("uv.export.sheet_summary"), index=False)

        # ---- One sheet per variable ----
        used = set()
        for var in req.variables:
            s = df[var]
            vt = detect_univariate_variable_type(s)
            sheet = str(var).replace("/", "_").replace("\\", "_")[:28] or "var"
            base = sheet
            i = 2
            while sheet in used:
                sheet = f"{base}_{i}"[:31]
                i += 1
            used.add(sheet)

            if vt == "quantitative":
                sc = pd.to_numeric(s, errors="coerce").dropna()
                if len(sc):
                    percentiles = [0.01, 0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95, 0.99]
                    data_rows = [{tr("uv.export.col_percentile"): f"P{int(p*100)}",
                                  tr("uv.export.col_value"): float(sc.quantile(p))}
                                 for p in percentiles]
                    pd.DataFrame(data_rows).to_excel(writer, sheet_name=sheet, index=False)
                else:
                    pd.DataFrame({tr("uv.export.col_info"): [tr("uv.export.no_numeric_data")]}).to_excel(
                        writer, sheet_name=sheet, index=False)
            else:
                vc = s.dropna().astype(str).value_counts().head(50)
                total = int(vc.sum()) or 1
                pd.DataFrame({
                    tr("uv.export.col_category"): vc.index,
                    tr("uv.export.col_count"): vc.values,
                    tr("uv.export.col_frequency_pct"): [round(v / total * 100, 2) for v in vc.values],
                }).to_excel(writer, sheet_name=sheet, index=False)

    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{req.filename}.xlsx"'},
    )
