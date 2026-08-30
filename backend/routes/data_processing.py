"""
Data Processing API routes.

Thin REST layer wrapping the existing utils.data_utils functions + the new
preprocessing module (deduplication, outliers, scaling, encoding, type conversion).
"""

from __future__ import annotations
import io
from typing import List, Optional, Any, Dict

import pandas as pd
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from backend.utils.data_utils import (
    get_data_summary,
    classify_variable_types,
    get_categorical_analysis,
    recode_categorical_value,
    discretize_variable,
    process_df_missing,
    process_column_missing,
)
from backend.preprocessing import (
    inspect_duplicates,
    remove_duplicates,
    detect_outliers,
    treat_outliers,
    scale_columns,
    encode_columns,
    convert_column_type,
    build_analysis_ready,
)
from backend.session_store import (
    generate_session_id,
    get_value,
    set_value,
    drop_session,
)
from backend.serialization import clean, df_preview
from backend.i18n import tr, lang_get
from backend.demo_datasets import (
    DEMO_DATASETS,
    demo_catalog,
    demo_path,
    load_demo,
)

router = APIRouter(prefix="/api/data", tags=["data-processing"])


# ---------- helpers ----------

def _get_df(session_id: str, key: str = "processed_data") -> pd.DataFrame:
    df = get_value(session_id, key)
    if df is None:
        raise HTTPException(status_code=404, detail=tr("core.session_not_found"))
    return df


def _get_log(session_id: str) -> dict:
    log = get_value(session_id, "transform_log")
    if log is None:
        log = {"scaling": {}, "encoding": {}, "history": []}
        set_value(session_id, "transform_log", log)
    return log


def _record(session_id: str, kind: str, payload: dict) -> None:
    log = _get_log(session_id)
    log["history"].append({"kind": kind, **payload})
    if kind == "scaling":
        for col in payload.get("columns", []):
            log["scaling"][col] = payload.get("method")
    if kind == "encoding":
        for col in payload.get("columns", []):
            log["encoding"][col] = payload.get("method")
    if kind == "drop_column":
        for col in payload.get("columns", []):
            log["scaling"].pop(col, None)
            log["encoding"].pop(col, None)
    if kind == "rename_column":
        old = payload.get("old")
        new = payload.get("new")
        if old in log["scaling"]:
            log["scaling"][new] = log["scaling"].pop(old)
        if old in log["encoding"]:
            log["encoding"][new] = log["encoding"].pop(old)
    set_value(session_id, "transform_log", log)


def _parse_upload(file: UploadFile) -> pd.DataFrame:
    name = (file.filename or "").lower()
    raw = file.file.read()

    if name.endswith(".csv"):
        for enc in ("utf-8", "latin-1", "cp1252"):
            for sep in (",", ";", "\t"):
                try:
                    df = pd.read_csv(io.BytesIO(raw), encoding=enc, sep=sep)
                    if df.shape[1] > 1 and len(df) > 0:
                        return df
                except Exception:
                    continue
        return pd.read_csv(io.BytesIO(raw))

    if name.endswith((".xlsx", ".xls")):
        return pd.read_excel(io.BytesIO(raw))

    raise HTTPException(status_code=400, detail=tr("dp.unsupported_format"))


# ---------- request / response models ----------

class DemoReq(BaseModel):
    dataset_id: str
    session_id: Optional[str] = None


class RenameReq(BaseModel):
    session_id: str
    old_name: str
    new_name: str


class DropReq(BaseModel):
    session_id: str
    columns: List[str]


class RecodeReq(BaseModel):
    session_id: str
    column: str
    old_value: Any
    new_value: Any


class DiscretizeReq(BaseModel):
    session_id: str
    column: str
    method: str
    n_bins: Optional[int] = 5
    quantiles: Optional[str] = "0.25,0.5,0.75"
    breaks: Optional[str] = ""
    commit: bool = Field(False)


class ImputeReq(BaseModel):
    session_id: str
    scope: str
    method: str
    column: Optional[str] = None
    constant_value: Optional[Any] = None


class DropMissingReq(BaseModel):
    """Suppression d'observations ou de variables à cause des valeurs manquantes.

    `commit=False` (défaut) ne modifie rien : la réponse annonce seulement ce
    que la suppression coûterait. C'est volontaire, une suppression ne se
    défait pas et son coût doit être connu avant de la décider.
    """
    session_id: str
    mode: str = Field(pattern="^(rows_any|rows_subset|columns_threshold)$")
    columns: Optional[List[str]] = None   # rows_subset : colonnes qui doivent être renseignées
    threshold: float = 50.0               # columns_threshold : % de manquants au-delà duquel on retire
    commit: bool = False


class ExportReq(BaseModel):
    session_id: str
    filename: str = "donnees_nettoyees"
    format: str = "csv"


# New models — preprocessing extensions
class DedupReq(BaseModel):
    session_id: str
    subset: Optional[List[str]] = None
    keep: str = "first"


class DedupInspectReq(BaseModel):
    session_id: str
    subset: Optional[List[str]] = None


class OutlierDetectReq(BaseModel):
    session_id: str
    column: str
    method: str = "iqr"
    iqr_k: Optional[float] = None
    z_threshold: Optional[float] = None
    contamination: Optional[float] = 0.05


class OutlierTreatReq(BaseModel):
    session_id: str
    column: str
    method: str = "iqr"
    strategy: str = "clip"
    iqr_k: Optional[float] = None
    z_threshold: Optional[float] = None
    contamination: Optional[float] = 0.05


class ScaleReq(BaseModel):
    session_id: str
    columns: List[str]
    method: str = "zscore"
    in_place: bool = True


class EncodeReq(BaseModel):
    session_id: str
    columns: List[str]
    method: str = "label"
    in_place: bool = True
    ordinal_mapping: Optional[Dict[str, List[Any]]] = None


class TypeConvertReq(BaseModel):
    session_id: str
    column: str
    target: str
    datetime_format: Optional[str] = None
    boolean_true_values: Optional[List[Any]] = None


# ==================================================================
#  Upload / Overview
# ==================================================================

def _install(df: pd.DataFrame, filename: str, session_id: Optional[str]) -> dict:
    """Installe un jeu de données dans une session et renvoie la charge utile
    attendue par le frontend. Partagé par l'import de fichier et le chargement
    d'un jeu de démonstration : les deux doivent produire exactement la même
    forme de réponse, sans quoi `DataContext.ingest()` traiterait l'un des deux
    comme un cas particulier."""
    sid = session_id or generate_session_id()
    set_value(sid, "raw_data", df.copy())
    set_value(sid, "processed_data", df)
    set_value(sid, "transform_log", {"scaling": {}, "encoding": {}, "history": []})

    return {
        "session_id": sid,
        "filename": filename,
        "summary": clean(get_data_summary(df)),
        "variable_types": clean(classify_variable_types(df)),
        "preview": df_preview(df, 5),
    }


@router.post("/upload")
async def upload(file: UploadFile = File(...), session_id: Optional[str] = Form(None)):
    df = _parse_upload(file)
    return _install(df, file.filename, session_id)


@router.get("/demo-list")
def demo_list():
    """Catalogue des jeux embarqués, déjà traduit dans la langue de la requête."""
    return {"datasets": demo_catalog(lang_get())}


@router.post("/demo")
def demo_load(req: DemoReq):
    """Charge un jeu embarqué dans une session, comme le ferait un import.

    `dataset_id` est une clé du registre, jamais un chemin : un identifiant
    inconnu est refusé avant toute lecture disque.
    """
    if demo_path(req.dataset_id) is None:
        raise HTTPException(status_code=404, detail=tr("dp.demo_unknown"))
    try:
        df = load_demo(req.dataset_id)
    except Exception:
        raise HTTPException(status_code=500, detail=tr("dp.demo_read_failed"))

    entry = DEMO_DATASETS[req.dataset_id]
    payload = _install(df, entry["file"], req.session_id)
    # Marque la provenance : les exports et les rapports doivent pouvoir dire
    # que l'analyse porte sur le jeu de démonstration et non sur des données
    # apportées par l'utilisateur.
    set_value(payload["session_id"], "demo_dataset_id", req.dataset_id)
    return {**payload, "demo": True, "dataset_id": req.dataset_id}


@router.get("/summary/{session_id}")
def summary(session_id: str):
    df = _get_df(session_id)
    return {
        "summary": clean(get_data_summary(df)),
        "variable_types": clean(classify_variable_types(df)),
        "preview": df_preview(df, 5),
        "transform_log": _get_log(session_id),
    }


# ==================================================================
#  Columns
# ==================================================================

@router.post("/rename-column")
def rename_column(req: RenameReq):
    df = _get_df(req.session_id)
    if req.old_name not in df.columns:
        raise HTTPException(400, tr("dp.column_not_found", name=req.old_name))
    if not req.new_name.strip():
        raise HTTPException(400, tr("dp.invalid_new_name"))
    df = df.rename(columns={req.old_name: req.new_name})
    set_value(req.session_id, "processed_data", df)
    _record(req.session_id, "rename_column", {"old": req.old_name, "new": req.new_name})
    return {"ok": True, "columns": list(df.columns)}


@router.post("/drop-columns")
def drop_columns(req: DropReq):
    df = _get_df(req.session_id)
    missing = [c for c in req.columns if c not in df.columns]
    if missing:
        raise HTTPException(400, tr("dp.columns_not_found", names=", ".join(missing)))
    df = df.drop(columns=req.columns)
    set_value(req.session_id, "processed_data", df)
    _record(req.session_id, "drop_column", {"columns": req.columns})
    return {"ok": True, "columns": list(df.columns), "dropped": req.columns}


# ==================================================================
#  Type conversion (NEW)
# ==================================================================

@router.post("/convert-type")
def convert_type(req: TypeConvertReq):
    df = _get_df(req.session_id)
    df_new, info = convert_column_type(
        df, req.column, req.target,
        datetime_format=req.datetime_format,
        boolean_true_values=req.boolean_true_values,
    )
    set_value(req.session_id, "processed_data", df_new)
    _record(req.session_id, "convert_type", info)
    return {
        "ok": True,
        "info": info,
        "variable_types": clean(classify_variable_types(df_new)),
        "preview": df_preview(df_new, 5),
    }


# ==================================================================
#  Deduplication (NEW)
# ==================================================================

@router.post("/duplicates/inspect")
def duplicates_inspect(req: DedupInspectReq):
    df = _get_df(req.session_id)
    return clean(inspect_duplicates(df, subset=req.subset))


@router.post("/duplicates/remove")
def duplicates_remove(req: DedupReq):
    df = _get_df(req.session_id)
    df_new, removed = remove_duplicates(df, subset=req.subset, keep=req.keep)
    set_value(req.session_id, "processed_data", df_new)
    _record(req.session_id, "deduplicate", {"subset": req.subset, "keep": req.keep, "removed": removed})
    return {
        "ok": True,
        "removed": removed,
        "summary": clean(get_data_summary(df_new)),
    }


# ==================================================================
#  Categorical exploration
# ==================================================================

@router.get("/categorical/{session_id}/{column}")
def categorical(session_id: str, column: str):
    df = _get_df(session_id)
    analysis = get_categorical_analysis(df, column)
    if not analysis or "error" in (analysis or {}):
        raise HTTPException(400, (analysis or {}).get("error", tr("dp.generic_error")))
    return clean(analysis)


@router.post("/recode")
def recode(req: RecodeReq):
    df = _get_df(req.session_id)
    df = recode_categorical_value(df, req.column, req.old_value, req.new_value)
    set_value(req.session_id, "processed_data", df)
    _record(req.session_id, "recode", {"column": req.column, "old": req.old_value, "new": req.new_value})
    return {"ok": True, "analysis": clean(get_categorical_analysis(df, req.column))}


# ==================================================================
#  Discretization
# ==================================================================

@router.post("/discretize")
def discretize(req: DiscretizeReq):
    df = _get_df(req.session_id)

    kwargs = {}
    if req.method in ("equal_width", "equal_freq", "semi_auto"):
        kwargs["n_bins"] = req.n_bins or 5
    elif req.method == "quantile":
        kwargs["quantiles"] = req.quantiles or "0.25,0.5,0.75"
    elif req.method == "manual":
        kwargs["breaks"] = req.breaks or ""

    discretized, bins_info = discretize_variable(df, req.column, req.method, **kwargs)

    counts = discretized.astype(str).value_counts().sort_index()
    distribution = [{"label": str(k), "count": int(v)} for k, v in counts.items()]

    payload = {
        "ok": True,
        "bins_info": clean(bins_info),
        "distribution": distribution,
        "sample_values": clean(discretized.head(20).astype(str).tolist()),
    }

    if req.commit:
        new_col = f"{req.column}_gr"
        df[new_col] = discretized.astype(str)
        set_value(req.session_id, "processed_data", df)
        _record(req.session_id, "discretize",
                {"column": req.column, "method": req.method, "new_column": new_col})
        payload["committed_as"] = new_col
        payload["columns"] = list(df.columns)

    return payload


# ==================================================================
#  Missing values
# ==================================================================

@router.post("/impute")
def impute(req: ImputeReq):
    df = _get_df(req.session_id)
    before_missing = int(df.isnull().sum().sum())

    if req.scope == "global":
        df_new = process_df_missing(df, req.method, req.constant_value)
    elif req.scope == "column":
        if not req.column:
            raise HTTPException(400, tr("dp.column_required"))
        df_new = process_column_missing(df, req.column, req.method, req.constant_value)
    else:
        raise HTTPException(400, tr("dp.invalid_scope"))

    set_value(req.session_id, "processed_data", df_new)
    after_missing = int(df_new.isnull().sum().sum())
    _record(req.session_id, "impute", {"scope": req.scope, "method": req.method,
                                       "column": req.column, "imputed": before_missing - after_missing})
    return {
        "ok": True,
        "before_missing": before_missing,
        "after_missing": after_missing,
        "imputed": before_missing - after_missing,
        "summary": clean(get_data_summary(df_new)),
    }


#  Seuil au-delà duquel une suppression cesse d'être anodine. La littérature
#  sur les données manquantes s'accorde à peu près là-dessus : en dessous de
#  5 % d'observations perdues, l'analyse sur cas complets reste raisonnable ;
#  au-dessus, la question du mécanisme de manque ne peut plus être écartée.
LOSS_WARNING_PCT = 5.0


@router.post("/drop-missing")
def drop_missing(req: DropMissingReq):
    """Supprime des lignes ou des colonnes à cause des valeurs manquantes.

    Trois modes, qui répondent à trois situations différentes :
      - `rows_any`           : analyse sur cas complets, on ne garde que les
        observations entièrement renseignées ;
      - `rows_subset`        : on n'exige des valeurs que sur les colonnes qui
        comptent pour l'analyse envisagée (typiquement la variable à expliquer) ;
      - `columns_threshold`  : on retire les variables trop incomplètes pour
        être exploitables, plutôt que de sacrifier des observations.

    Sans `commit`, rien n'est modifié : la réponse chiffre seulement la perte.
    """
    df = _get_df(req.session_id)
    n_rows, n_cols = df.shape

    if req.mode == "rows_any":
        keep = df.notna().all(axis=1)
        new_df = df[keep]
        removed_rows, removed_cols = int(n_rows - len(new_df)), []
        label = tr("dp.drop.label_rows_any")

    elif req.mode == "rows_subset":
        cols = [c for c in (req.columns or []) if c in df.columns]
        if not cols:
            raise HTTPException(400, tr("dp.drop.choose_one_column"))
        keep = df[cols].notna().all(axis=1)
        new_df = df[keep]
        removed_rows, removed_cols = int(n_rows - len(new_df)), []
        label_key = "dp.drop.label_rows_subset_single" if len(cols) == 1 else "dp.drop.label_rows_subset_multi"
        label = tr(label_key, cols=", ".join(cols))

    else:  # columns_threshold
        if not (0.0 < req.threshold <= 100.0):
            raise HTTPException(400, tr("dp.drop.threshold_range"))
        share = df.isna().mean() * 100.0
        removed_cols = [str(c) for c in df.columns[share > req.threshold]]
        new_df = df.drop(columns=removed_cols)
        removed_rows = 0
        label = tr("dp.drop.label_columns_threshold", threshold=f"{req.threshold:g}")

    loss_pct = round(100.0 * removed_rows / max(n_rows, 1), 2)
    remaining_missing = int(new_df.isna().sum().sum())

    warnings: list[str] = []
    if len(new_df) == 0:
        warnings.append(tr("dp.drop.warn_no_rows_left"))
    elif loss_pct > LOSS_WARNING_PCT:
        warnings.append(
            tr("dp.drop.warn_high_loss", loss_pct=f"{loss_pct:g}", warning_pct=f"{LOSS_WARNING_PCT:g}")
        )
    if req.mode == "columns_threshold" and not removed_cols:
        warnings.append(tr("dp.drop.warn_no_column_above_threshold", threshold=f"{req.threshold:g}"))
    if removed_cols and len(removed_cols) == n_cols:
        warnings.append(tr("dp.drop.warn_all_columns_removed"))
    if remaining_missing and req.mode != "rows_any":
        warnings.append(tr("dp.drop.warn_remaining_missing", count=remaining_missing))

    payload = {
        "ok": True,
        "mode": req.mode,
        "committed": False,
        "rows_before": n_rows,
        "rows_after": int(len(new_df)),
        "rows_removed": removed_rows,
        "loss_pct": loss_pct,
        "columns_before": n_cols,
        "columns_after": int(new_df.shape[1]),
        "columns_removed": removed_cols,
        "remaining_missing": remaining_missing,
        "warnings": warnings,
        "message_fr": (
            tr("dp.drop.preview_rows", removed=removed_rows, total=n_rows, pct=f"{loss_pct:g}", label=label)
            if req.mode != "columns_threshold" else
            tr("dp.drop.preview_columns", count=len(removed_cols), total=n_cols,
               names=(", ".join(removed_cols) if removed_cols else tr("dp.none")), label=label)
        ),
    }

    if not req.commit:
        return clean(payload)

    if len(new_df) == 0:
        raise HTTPException(400, tr("dp.drop.refused_no_rows"))
    if removed_cols and len(removed_cols) == n_cols:
        raise HTTPException(400, tr("dp.drop.refused_all_columns"))

    set_value(req.session_id, "processed_data", new_df)
    _record(req.session_id, "drop_missing", {
        "mode": req.mode, "rows_removed": removed_rows, "columns": removed_cols,
        "threshold": req.threshold if req.mode == "columns_threshold" else None,
    })
    payload.update({
        "committed": True,
        "columns": list(new_df.columns),
        "summary": clean(get_data_summary(new_df)),
        "message_fr": (
            tr("dp.drop.committed_rows", removed=removed_rows, total=n_rows, pct=f"{loss_pct:g}", remaining=len(new_df))
            if req.mode != "columns_threshold" else
            tr("dp.drop.committed_columns", count=len(removed_cols), names=", ".join(removed_cols),
               cols_remaining=new_df.shape[1], rows_remaining=len(new_df))
        ),
    })
    return clean(payload)


@router.get("/missing-heatmap/{session_id}")
def missing_heatmap(session_id: str, max_rows: int = 500, max_cols: int = 80):
    df = _get_df(session_id)
    cols = list(df.columns)[:max_cols]
    sub = df[cols].head(max_rows)
    matrix = sub.isnull().astype(int).values.tolist()
    return {
        "columns": cols,
        "n_rows_sampled": len(sub),
        "matrix": matrix,
        "per_column_missing": {col: int(df[col].isnull().sum()) for col in df.columns},
        "per_column_pct": {col: round(float(df[col].isnull().mean() * 100), 2) for col in df.columns},
    }


# ==================================================================
#  Outliers (NEW)
# ==================================================================

@router.post("/outliers/detect")
def outliers_detect(req: OutlierDetectReq):
    df = _get_df(req.session_id)
    try:
        detection = detect_outliers(
            df, req.column, method=req.method,
            iqr_k=req.iqr_k, z_threshold=req.z_threshold,
            contamination=req.contamination or 0.05,
        )
    except ValueError as exc:
        # Les messages levés par `preprocessing` sont rédigés pour l'utilisateur :
        # sans cette conversion ils repartiraient en 500 illisible.
        raise HTTPException(400, str(exc))
    s = df[req.column].dropna()
    hist_counts, hist_edges = ([], [])
    if len(s):
        import numpy as np
        counts, edges = np.histogram(s, bins=min(30, max(5, int(np.sqrt(len(s))))))
        hist_counts = counts.tolist()
        hist_edges = edges.tolist()

    return clean({
        **detection,
        "histogram": {"counts": hist_counts, "edges": hist_edges},
        "sample_values": s.head(500).tolist(),
    })


@router.post("/outliers/treat")
def outliers_treat(req: OutlierTreatReq):
    df = _get_df(req.session_id)
    n_missing = int(df[req.column].isnull().sum()) if req.column in df.columns else 0
    try:
        detection = detect_outliers(
            df, req.column, method=req.method,
            iqr_k=req.iqr_k, z_threshold=req.z_threshold,
            contamination=req.contamination or 0.05,
        )
        df_new, n_affected = treat_outliers(df, req.column, detection, strategy=req.strategy)
    except ValueError as exc:
        raise HTTPException(400, str(exc))

    warnings: List[str] = []
    if n_missing and req.strategy in ("log", "boxcox"):
        warnings.append(tr("dp.outliers.warn_missing_after_transform", count=n_missing, column=req.column))

    set_value(req.session_id, "processed_data", df_new)
    _record(req.session_id, "outliers", {
        "column": req.column, "method": req.method, "strategy": req.strategy,
        "n_affected": n_affected,
    })
    return {
        "ok": True,
        "n_affected": n_affected,
        "strategy": req.strategy,
        "warnings": warnings,
        "summary": clean(get_data_summary(df_new)),
    }


# ==================================================================
#  Scaling (NEW)
# ==================================================================

@router.post("/scale")
def scale(req: ScaleReq):
    df = _get_df(req.session_id)
    df_new, info = scale_columns(df, req.columns, method=req.method, in_place=req.in_place)
    set_value(req.session_id, "processed_data", df_new)
    _record(req.session_id, "scaling", {"columns": info["columns_output"], "method": req.method,
                                        "in_place": req.in_place})
    return {
        "ok": True,
        "info": info,
        "preview": df_preview(df_new, 5),
    }


# ==================================================================
#  Encoding (NEW)
# ==================================================================

@router.post("/encode")
def encode(req: EncodeReq):
    df = _get_df(req.session_id)
    df_new, info = encode_columns(
        df, req.columns, method=req.method,
        ordinal_mapping=req.ordinal_mapping, in_place=req.in_place,
    )
    set_value(req.session_id, "processed_data", df_new)
    encoded_cols = list(info["mapping"].keys())
    _record(req.session_id, "encoding", {"columns": encoded_cols, "method": req.method,
                                         "in_place": req.in_place})
    return {
        "ok": True,
        "info": clean(info),
        "preview": df_preview(df_new, 5),
        "variable_types": clean(classify_variable_types(df_new)),
    }


# ==================================================================
#  Analysis-ready dataset (NEW — used by downstream modules)
# ==================================================================

@router.get("/analysis-ready/{session_id}")
def analysis_ready(session_id: str, scale_default: str = "zscore", encode_default: str = "label"):
    """Return analysis-ready version with metadata describing auto-applied transforms."""
    df = _get_df(session_id)
    log = _get_log(session_id)
    df_ready, meta = build_analysis_ready(
        df,
        user_scaling=log.get("scaling", {}),
        user_encoding=log.get("encoding", {}),
        scale_default=scale_default,
        encode_default=encode_default,
    )
    set_value(session_id, "analysis_ready_data", df_ready)
    return {
        "summary": clean(get_data_summary(df_ready)),
        "variable_types": clean(classify_variable_types(df_ready)),
        "preview": df_preview(df_ready, 5),
        "meta": meta,
    }


# ==================================================================
#  Export & cleanup
# ==================================================================

@router.post("/export")
def export(req: ExportReq):
    df = _get_df(req.session_id)
    buf = io.BytesIO()
    if req.format == "csv":
        buf.write(df.to_csv(index=False).encode("utf-8-sig"))
        media = "text/csv"
        fname = f"{req.filename}.csv"
    elif req.format == "xlsx":
        with pd.ExcelWriter(buf, engine="openpyxl") as writer:
            df.to_excel(writer, index=False, sheet_name="data")
        media = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        fname = f"{req.filename}.xlsx"
    else:
        raise HTTPException(400, tr("dp.export_unsupported_format"))
    buf.seek(0)
    return StreamingResponse(
        buf, media_type=media,
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@router.delete("/session/{session_id}")
def end_session(session_id: str):
    drop_session(session_id)
    return {"ok": True}
