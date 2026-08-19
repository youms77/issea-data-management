"""
ISSEA Data Management — Analyse multivariée (ACP · AFC · ACM).
Phase B1 : ACP. AFC/ACM ajoutées ici même aux phases suivantes.
"""

from __future__ import annotations
import io
from typing import List, Optional, Union

import pandas as pd
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from backend.utils.stats_utils import (
    detect_variable_type,
    get_pca_adequacy, get_pca_analysis,
    get_ca_adequacy, get_ca_analysis,
    get_mca_adequacy, get_mca_analysis,
    attach_individual_groups, cluster_records_by_coords,
)
from backend.session_store import get_value
from backend.serialization import clean

router = APIRouter(prefix="/api/multivariate", tags=["multivariate"])


def _get_df(session_id: str) -> pd.DataFrame:
    df = get_value(session_id, "processed_data")
    if df is None:
        raise HTTPException(status_code=404, detail="Session ou données introuvables")
    return df


@router.get("/variables/{session_id}")
def list_variables(session_id: str):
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


# ==================================================================
# ACP
# ==================================================================

class PCAAdequacyReq(BaseModel):
    session_id: str
    columns: List[str]


class PCARunReq(BaseModel):
    session_id: str
    columns: List[str]
    n_components: Union[int, str] = "auto"
    scale: str = "reduced"
    color_by: Optional[str] = None        # ← nouveau (facultatif)


class PCAExportReq(BaseModel):
    session_id: str
    columns: List[str]
    n_components: Union[int, str] = "auto"
    scale: str = "reduced"
    filename: str = "analyse_acp"


@router.post("/pca/adequacy")
def pca_adequacy(req: PCAAdequacyReq):
    df = _get_df(req.session_id)
    result = get_pca_adequacy(df, req.columns)
    if "error" in result:
        raise HTTPException(400, result["error"])
    return clean(result)


@router.post("/pca/run")
def pca_run(req: PCARunReq):
    df = _get_df(req.session_id)
    result = get_pca_analysis(df, req.columns, n_components=req.n_components, scale=req.scale)
    if "error" in result:
        raise HTTPException(400, result["error"])
    if req.color_by:                      
        result = attach_individual_groups(result, df, req.color_by)
        if "error" in result:
            raise HTTPException(400, result["error"])
    return clean(result)


@router.post("/pca/export")
def pca_export(req: PCAExportReq):
    df = _get_df(req.session_id)
    result = get_pca_analysis(df, req.columns, n_components=req.n_components, scale=req.scale)
    if "error" in result:
        raise HTTPException(400, result["error"])

    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        pd.DataFrame([
            ("Variables", ", ".join(result["columns"])),
            ("Mise à l'échelle", result["scale"]),
            ("Observations", result["n_obs"]),
            ("Composantes retenues", result["n_components"]),
        ], columns=["Indicateur", "Valeur"]).to_excel(writer, sheet_name="Résumé", index=False)

        pd.DataFrame({
            "Axe": result["axes"],
            "Valeur propre": result["eigenvalues"],
            "% variance": result["variance_pct"],
            "% cumulé": result["cumulative_variance_pct"],
        }).to_excel(writer, sheet_name="Valeurs propres", index=False)

        pd.DataFrame(result["loadings"]).to_excel(writer, sheet_name="Loadings", index=False)
        pd.DataFrame(result["variable_contributions"]).to_excel(writer, sheet_name="Contrib. variables", index=False)
        pd.DataFrame(result["variable_cos2"]).to_excel(writer, sheet_name="Cos2 variables", index=False)
        pd.DataFrame(result["individuals"]).to_excel(writer, sheet_name="Coordonnées individus", index=False)

    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{req.filename}.xlsx"'},
    )


# ==================================================================
# AFC
# ==================================================================

class CAAdequacyReq(BaseModel):
    session_id: str
    x: str
    y: str


class CARunReq(BaseModel):
    session_id: str
    x: str
    y: str
    n_clusters: Optional[int] = None       


class CAExportReq(BaseModel):
    session_id: str
    x: str
    y: str
    filename: str = "analyse_afc"


@router.post("/ca/adequacy")
def ca_adequacy(req: CAAdequacyReq):
    df = _get_df(req.session_id)
    result = get_ca_adequacy(df, req.x, req.y)
    if "error" in result:
        raise HTTPException(400, result["error"])
    return clean(result)


@router.post("/ca/run")
def ca_run(req: CARunReq):
    df = _get_df(req.session_id)
    result = get_ca_analysis(df, req.x, req.y)
    if "error" in result:
        raise HTTPException(400, result["error"])
    if req.n_clusters and req.n_clusters >= 2:     # ← nouveau : regroupe les modalités
        combined = (
            [{**r, "kind": "ligne"} for r in result["row_coordinates"]]
            + [{**r, "kind": "colonne"} for r in result["col_coordinates"]]
        )
        combined, meta = cluster_records_by_coords(combined, result["axes"], req.n_clusters)
        result["modality_clusters"] = combined
        result["n_clusters"] = meta.get("n_clusters")
    return clean(result)


@router.post("/ca/export")
def ca_export(req: CAExportReq):
    df = _get_df(req.session_id)
    result = get_ca_analysis(df, req.x, req.y)
    if "error" in result:
        raise HTTPException(400, result["error"])

    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        pd.DataFrame([
            ("Variable lignes (X)", result["x"]),
            ("Variable colonnes (Y)", result["y"]),
            ("Observations", result["n_obs"]),
            ("Inertie totale", result["total_inertia"]),
        ], columns=["Indicateur", "Valeur"]).to_excel(writer, sheet_name="Résumé", index=False)

        pd.DataFrame({
            "Axe": result["axes"],
            "Valeur propre": result["eigenvalues"],
            "% variance": result["variance_pct"],
            "% cumulé": result["cumulative_variance_pct"],
        }).to_excel(writer, sheet_name="Inertie", index=False)

        pd.DataFrame(result["row_coordinates"]).to_excel(writer, sheet_name="Coord. lignes", index=False)
        pd.DataFrame(result["col_coordinates"]).to_excel(writer, sheet_name="Coord. colonnes", index=False)
        pd.DataFrame(result["row_contributions"]).to_excel(writer, sheet_name="Contrib. lignes", index=False)
        pd.DataFrame(result["col_contributions"]).to_excel(writer, sheet_name="Contrib. colonnes", index=False)
        pd.DataFrame(result["contingency_table"]).to_excel(writer, sheet_name="Contingence", index=False)

    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{req.filename}.xlsx"'},
    )


# ==================================================================
# ACM
# ==================================================================

class MCAAdequacyReq(BaseModel):
    session_id: str
    columns: List[str]


class MCARunReq(BaseModel):
    session_id: str
    columns: List[str]
    n_components: Union[int, str] = "auto"
    n_clusters: Optional[int] = None       # ← nouveau


class MCAExportReq(BaseModel):
    session_id: str
    columns: List[str]
    n_components: Union[int, str] = "auto"
    filename: str = "analyse_acm"


@router.post("/mca/adequacy")
def mca_adequacy(req: MCAAdequacyReq):
    df = _get_df(req.session_id)
    result = get_mca_adequacy(df, req.columns)
    if "error" in result:
        raise HTTPException(400, result["error"])
    return clean(result)


@router.post("/mca/run")
def mca_run(req: MCARunReq):
    df = _get_df(req.session_id)
    result = get_mca_analysis(df, req.columns, n_components=req.n_components)
    if "error" in result:
        raise HTTPException(400, result["error"])
    if req.n_clusters and req.n_clusters >= 2:     # ← nouveau
        mods, meta = cluster_records_by_coords(list(result["modalities"]), result["axes"], req.n_clusters)
        result["modalities"] = mods
        result["n_clusters"] = meta.get("n_clusters")
    return clean(result)


@router.post("/mca/export")
def mca_export(req: MCAExportReq):
    df = _get_df(req.session_id)
    result = get_mca_analysis(df, req.columns, n_components=req.n_components)
    if "error" in result:
        raise HTTPException(400, result["error"])

    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        pd.DataFrame([
            ("Variables", ", ".join(result["columns"])),
            ("Observations", result["n_obs"]),
            ("Composantes retenues", result["n_components"]),
        ], columns=["Indicateur", "Valeur"]).to_excel(writer, sheet_name="Résumé", index=False)

        pd.DataFrame({
            "Axe": result["axes"],
            "Valeur propre (brute)": result["eigenvalues"],
            "Valeur propre (Benzécri)": result["eigenvalues_benzecri"],
            "% variance (Benzécri)": result["variance_pct_benzecri"],
        }).to_excel(writer, sheet_name="Valeurs propres", index=False)

        pd.DataFrame(result["cronbach_alpha"]).to_excel(writer, sheet_name="Alpha de Cronbach", index=False)
        pd.DataFrame(result["modalities"]).to_excel(writer, sheet_name="Coord. modalités", index=False)
        pd.DataFrame(result["modalities_contributions"]).to_excel(writer, sheet_name="Contrib. modalités", index=False)
        pd.DataFrame(result["individuals"]).to_excel(writer, sheet_name="Coord. individus", index=False)

    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{req.filename}.xlsx"'},
    )
