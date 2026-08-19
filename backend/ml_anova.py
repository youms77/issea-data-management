"""
ISSEA Data Management — Moteur ANOVA / ANCOVA (plan à n facteurs).

Sous-module de « Régression » (cible toujours continue). Voir le prompt 027 et
CLAUDE.md. Complète le test à un facteur déjà présent sur la page Bivariée
(inchangé) : ici on couvre le cas général — plusieurs facteurs, indépendants
et/ou à mesure répétée, avec covariable(s) optionnelle(s).

Périmètre exact pris en charge (au-delà : message honnête, jamais de calcul
bancal) :

    | Composition choisie                              | Moteur              |
    |--------------------------------------------------|---------------------|
    | 1 à 5 facteurs INDÉPENDANTS, 0+ covariable(s)    | statsmodels OLS     |
    | 1 à 5 facteurs À MESURE RÉPÉTÉE, 0 covariable    | pingouin rm_anova   |
    | exactement 1 indépendant × 1 répété, 0 covariable| pingouin mixed_anova|
    | tout autre mélange                               | NON disponible      |

Ce module ne modifie AUCUN endpoint existant : il expose quatre fonctions
appelées par des routes dédiées (/api/modeling/anova/...). Toutes les sorties
passent par serialization.clean().

Import paresseux de pingouin : si le paquet n'est pas installé, un message
clair est renvoyé au lieu d'une erreur technique.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
from fastapi import HTTPException
from scipy import stats as sstats

from backend.session_store import get_value, set_value
from backend.serialization import clean

# Clés de session (isolées du reste de la modélisation).
_DESIGN_KEY = "anova_design"
_RESULT_KEY = "anova_result"

MAX_FACTORS = 5
MIN_CELL_WARN = 5  # avertissement (jamais blocage) sous 5 observations par cellule

# Rappel du tableau de périmètre, réutilisé dans les messages « non disponible ».
_SCOPE_NOTE = (
    "Compositions prises en charge : (1) de 1 à 5 facteurs tous indépendants, "
    "avec ou sans covariable(s) ; (2) de 1 à 5 facteurs tous à mesure répétée, "
    "sans covariable ; (3) exactement 1 facteur indépendant croisé avec "
    "1 facteur à mesure répétée, sans covariable."
)


# ======================================================================
#  Import paresseux de pingouin
# ======================================================================

def _import_pingouin():
    try:
        import pingouin as pg  # noqa: WPS433 (import local voulu)
        return pg
    except ImportError:
        raise HTTPException(
            status_code=400,
            detail=(
                "Le paquet « pingouin » n'est pas installé sur le serveur. Il est "
                "nécessaire pour les plans à mesure répétée et les plans mixtes. "
                "Installez-le (pip install pingouin) puis relancez le backend."
            ),
        )


# ======================================================================
#  Accès aux données
# ======================================================================

def _get_df(session_id: str) -> pd.DataFrame:
    df = get_value(session_id, "processed_data")
    if df is None:
        raise HTTPException(
            status_code=404,
            detail="Session ou données introuvables. Importez d'abord un fichier au Prétraitement.",
        )
    return df


# ======================================================================
#  Petites aides communes
# ======================================================================

def _is_numeric(series: pd.Series) -> bool:
    return pd.api.types.is_numeric_dtype(series.dropna().convert_dtypes())


def _pretty_source(name: str) -> str:
    """« C(F1):C(F2) » → « F1 × F2 » ; « cov » reste « cov »."""
    name = str(name).strip()
    if name in ("Residual", "Résidu", "Residuals"):
        return "Résidu"
    if name == "Intercept":
        return "Constante"
    parts = name.split(":")
    cleaned = []
    for part in parts:
        part = part.strip()
        if part.startswith("C(") and part.endswith(")"):
            part = part[2:-1]
        cleaned.append(part)
    return " × ".join(cleaned)


def _t_ci(mean: float, sem: float, n: int):
    """Intervalle de confiance à 95 % de la moyenne (loi de Student)."""
    if n is None or n < 2 or sem is None or not np.isfinite(sem) or sem == 0:
        return None, None
    tcrit = float(sstats.t.ppf(0.975, df=n - 1))
    return mean - tcrit * sem, mean + tcrit * sem


def _cell_stats(df: pd.DataFrame, target: str, factor_names: list[str]) -> list[dict]:
    """Moyenne, effectif et IC 95 % par cellule (croisement de tous les facteurs)."""
    rows = []
    grouped = df.groupby(factor_names, observed=True)[target]
    for keys, values in grouped:
        if not isinstance(keys, tuple):
            keys = (keys,)
        v = pd.to_numeric(values, errors="coerce").dropna()
        n = int(len(v))
        mean = float(v.mean()) if n else None
        std = float(v.std(ddof=1)) if n > 1 else None
        sem = (std / np.sqrt(n)) if (std is not None and n) else None
        ci_low, ci_high = _t_ci(mean, sem, n) if mean is not None else (None, None)
        rows.append({
            "cell": {fac: str(k) for fac, k in zip(factor_names, keys)},
            "n": n,
            "mean": mean,
            "std": std,
            "ci_low": ci_low,
            "ci_high": ci_high,
        })
    return rows


def _is_balanced(cell_rows: list[dict]) -> bool:
    counts = [c["n"] for c in cell_rows if c["n"] > 0]
    return len(set(counts)) <= 1 and len(counts) > 0


def _partial_eta2(ss_effect: float, ss_resid: float | None) -> float | None:
    if ss_resid is None or (ss_effect + ss_resid) == 0:
        return None
    return float(ss_effect / (ss_effect + ss_resid))


# ======================================================================
#  1) Détection de la composition
# ======================================================================

def _detect_composition(factors: list[dict]) -> tuple[str, str]:
    """Renvoie (composition, message_fr).

    composition ∈ {"independent", "repeated", "mixed_1x1", "unsupported"}.
    """
    indep = [f for f in factors if f["type"] == "independent"]
    rep = [f for f in factors if f["type"] == "repeated"]

    if rep and not indep:
        return "repeated", ""
    if indep and not rep:
        return "independent", ""
    if len(indep) == 1 and len(rep) == 1:
        return "mixed_1x1", ""

    # Mélange non pris en charge : on explique PRÉCISÉMENT lequel.
    detail = (
        f"Le plan choisi combine {len(indep)} facteur(s) indépendant(s) et "
        f"{len(rep)} facteur(s) à mesure répétée. Seul le cas « exactement "
        "1 indépendant × 1 répété » est pris en charge pour les plans mixtes : "
        "au-delà, l'estimation demande un modèle à effets mixtes (variances de "
        "sujet imbriquées) qui sort du cadre de ce module. "
        + _SCOPE_NOTE
    )
    return "unsupported", detail


# ======================================================================
#  2) Construction / validation du plan  — POST /anova/design
# ======================================================================

def build_design(session_id: str, target: str, factors: list[dict],
                 covariates: list[str] | None, subject_id: str | None) -> dict:
    df = _get_df(session_id)
    covariates = list(covariates or [])
    factors = list(factors or [])

    # --- Validations élémentaires -------------------------------------
    if target not in df.columns:
        raise HTTPException(status_code=400, detail=f"La variable cible « {target} » n'existe pas dans les données.")
    if not _is_numeric(df[target]):
        raise HTTPException(status_code=400, detail=f"La cible « {target} » doit être numérique pour une ANOVA/ANCOVA.")
    if not (1 <= len(factors) <= MAX_FACTORS):
        raise HTTPException(status_code=400, detail=f"Choisissez de 1 à {MAX_FACTORS} facteur(s).")

    factor_names = []
    for f in factors:
        name, ftype = f.get("name"), f.get("type")
        if name not in df.columns:
            raise HTTPException(status_code=400, detail=f"Le facteur « {name} » n'existe pas dans les données.")
        if ftype not in ("independent", "repeated"):
            raise HTTPException(status_code=400, detail=f"Type de facteur invalide pour « {name} » (indépendant / répété attendu).")
        n_mod = int(df[name].dropna().nunique())
        if n_mod < 2:
            raise HTTPException(status_code=400, detail=f"Le facteur « {name} » doit avoir au moins 2 modalités (il en a {n_mod}).")
        factor_names.append(name)

    if len(set(factor_names)) != len(factor_names):
        raise HTTPException(status_code=400, detail="Un même facteur est sélectionné plusieurs fois.")

    for cov in covariates:
        if cov not in df.columns:
            raise HTTPException(status_code=400, detail=f"La covariable « {cov} » n'existe pas dans les données.")
        if not _is_numeric(df[cov]):
            raise HTTPException(status_code=400, detail=f"La covariable « {cov} » doit être numérique.")
        if cov in factor_names or cov == target:
            raise HTTPException(status_code=400, detail=f"La covariable « {cov} » ne peut pas être aussi la cible ou un facteur.")

    has_repeated = any(f["type"] == "repeated" for f in factors)
    composition, msg = _detect_composition(factors)

    # --- Covariable + facteur répété = hors périmètre -----------------
    if has_repeated and covariates:
        return clean({
            "available": False,
            "composition": "unsupported",
            "message_fr": (
                "Le plan combine au moins un facteur à mesure répétée avec une ou "
                "plusieurs covariable(s). L'ANCOVA à mesure répétée n'est pas prise "
                "en charge ici : elle suppose une modélisation de la covariance "
                "intra-sujet qui dépasse le cadre de ce module. Retirez la (les) "
                "covariable(s) ou repassez tous les facteurs en indépendants. " + _SCOPE_NOTE
            ),
        })

    if composition == "unsupported":
        return clean({"available": False, "composition": "unsupported", "message_fr": msg})

    # --- Sujet obligatoire dès qu'un facteur est répété ---------------
    if has_repeated:
        if not subject_id:
            raise HTTPException(
                status_code=400,
                detail="Un identifiant d'individu (colonne sujet) est obligatoire pour un plan à mesure répétée.",
            )
        if subject_id not in df.columns:
            raise HTTPException(status_code=400, detail=f"La colonne sujet « {subject_id} » n'existe pas dans les données.")

    # --- Effectifs par cellule (croisement de tous les facteurs) ------
    work_cols = [target, *factor_names, *covariates]
    if has_repeated:
        work_cols.append(subject_id)
    sub = df[work_cols].dropna(subset=[target, *factor_names])
    cell_rows = _cell_stats(sub, target, factor_names)

    warnings = []
    small_cells = [c for c in cell_rows if 0 < c["n"] < MIN_CELL_WARN]
    if small_cells:
        warnings.append(
            f"{len(small_cells)} cellule(s) comptent moins de {MIN_CELL_WARN} observations : "
            "les tests restent calculés, mais leur puissance et leur fiabilité en pâtissent."
        )
    empty_cells = [c for c in cell_rows if c["n"] == 0]
    if empty_cells:
        warnings.append(f"{len(empty_cells)} cellule(s) sont vides (aucune observation pour cette combinaison de modalités).")
    balanced = _is_balanced(cell_rows)
    if composition == "independent" and not balanced:
        warnings.append(
            "Le plan est déséquilibré (effectifs inégaux entre cellules) : la décomposition "
            "de type III sera utilisée à l'entraînement."
        )

    design = {
        "target": target,
        "factors": [{"name": f["name"], "type": f["type"]} for f in factors],
        "factor_names": factor_names,
        "covariates": covariates,
        "subject_id": subject_id if has_repeated else None,
        "composition": composition,
        "balanced": balanced,
    }
    set_value(session_id, _DESIGN_KEY, design)
    # Un nouveau plan invalide l'ancien résultat.
    set_value(session_id, _RESULT_KEY, None)

    return clean({
        "available": True,
        "composition": composition,
        "composition_label": _COMPOSITION_LABELS[composition],
        "target": target,
        "factors": design["factors"],
        "covariates": covariates,
        "subject_id": design["subject_id"],
        "balanced": balanced,
        "cells": cell_rows,
        "modalities": {fac: [str(m) for m in sorted(sub[fac].dropna().unique().tolist(), key=str)]
                       for fac in factor_names},
        "warnings": warnings,
    })


_COMPOSITION_LABELS = {
    "independent": "Facteurs indépendants",
    "repeated": "Mesures répétées",
    "mixed_1x1": "Plan mixte (1 indépendant × 1 répété)",
    "unsupported": "Composition non prise en charge",
}


# ======================================================================
#  3) Entraînement  — POST /anova/train
# ======================================================================

def _get_design(session_id: str) -> dict:
    design = get_value(session_id, _DESIGN_KEY)
    if not design:
        raise HTTPException(status_code=400, detail="Aucun plan validé : construisez d'abord le plan (étape de configuration).")
    return design


def _interaction_chart(cell_rows: list[dict], factor_names: list[str]) -> dict | None:
    """Données pour le graphique d'interaction Recharts.

    X = modalités du 1er facteur ; une série par modalité du 2e facteur (s'il
    existe). Chaque point : moyenne + demi-longueur de l'IC (barre d'erreur).
    """
    if not factor_names:
        return None
    f1 = factor_names[0]
    f2 = factor_names[1] if len(factor_names) >= 2 else None
    x_levels = sorted({c["cell"][f1] for c in cell_rows}, key=str)
    series_levels = sorted({c["cell"][f2] for c in cell_rows}, key=str) if f2 else [None]

    data = []
    for xl in x_levels:
        point = {"x": xl}
        for sl in series_levels:
            match = [c for c in cell_rows
                     if c["cell"][f1] == xl and (f2 is None or c["cell"][f2] == sl)]
            if match:
                m = match[0]
                key = sl if sl is not None else "moyenne"
                point[str(key)] = m["mean"]
                if m["ci_low"] is not None and m["mean"] is not None:
                    point[f"{key}__err"] = abs(m["mean"] - m["ci_low"])
        data.append(point)

    return {
        "x_factor": f1,
        "series_factor": f2,
        "series": [str(s) if s is not None else "moyenne" for s in series_levels],
        "data": data,
    }


def _train_independent(df: pd.DataFrame, design: dict) -> dict:
    """OLS + anova_lm (type II si équilibré, type III sinon). ANCOVA si covariables."""
    import statsmodels.formula.api as smf
    from statsmodels.stats.anova import anova_lm

    target = design["target"]
    factor_names = design["factor_names"]
    covariates = design["covariates"]

    work = df[[target, *factor_names, *covariates]].dropna()
    if len(work) < len(factor_names) + len(covariates) + 2:
        raise HTTPException(status_code=400, detail="Trop peu d'observations complètes pour ajuster le modèle.")

    # Formule : croisement complet des facteurs + covariables en additif.
    factor_term = "*".join(f"C(Q('{f}'))" for f in factor_names)
    cov_term = "".join(f" + Q('{c}')" for c in covariates)
    formula = f"Q('{target}') ~ {factor_term}{cov_term}"

    model = smf.ols(formula, data=work).fit()
    typ = 2 if design["balanced"] else 3
    table = anova_lm(model, typ=typ)
    ss_resid = float(table.loc["Residual", "sum_sq"]) if "Residual" in table.index else None

    anova_rows = []
    for src in table.index:
        if src in ("Residual", "Intercept"):
            continue
        ss = float(table.loc[src, "sum_sq"])
        dfn = float(table.loc[src, "df"])
        F = table.loc[src, "F"]
        p = table.loc[src, "PR(>F)"]
        anova_rows.append({
            "source": _map_source_label(src, factor_names, covariates),
            "df": dfn,
            "df_resid": float(model.df_resid),
            "sum_sq": ss,
            "F": float(F) if pd.notna(F) else None,
            "p_value": float(p) if pd.notna(p) else None,
            "p_corrected": None,
            "eta2": _partial_eta2(ss, ss_resid),
            "eta2_kind": "partiel",
            "significant": bool(pd.notna(p) and p < 0.05),
        })

    # --- Test d'homogénéité des pentes (ANCOVA uniquement) ------------
    slopes = None
    if covariates:
        slopes = _slopes_homogeneity(work, target, factor_names, covariates)

    # Résidus pour les diagnostics.
    fitted = model.fittedvalues
    resid = model.resid
    cell_rows = _cell_stats(work, target, factor_names)

    return {
        "engine": "statsmodels",
        "anova_type": f"Type {'II' if typ == 2 else 'III'}",
        "anova_type_note": (
            "Décomposition de type II (plan équilibré)." if typ == 2 else
            "Décomposition de type III (plan déséquilibré : effectifs inégaux entre cellules)."
        ),
        "anova_table": anova_rows,
        "slopes_homogeneity": slopes,
        "cells": cell_rows,
        "interaction_chart": _interaction_chart(cell_rows, factor_names),
        "model_r2": float(model.rsquared),
        "n_obs": int(model.nobs),
        "residuals_vs_fitted": [
            {"fitted": float(f), "residual": float(r)}
            for f, r in zip(fitted.tolist(), resid.tolist())
        ],
        "qq_plot": _qq_points(resid.to_numpy()),
        "_resid_by_cell": _resid_by_cell(work, target, factor_names, resid),
        "sphericity": None,
    }


def _map_source_label(src: str, factor_names: list[str], covariates: list[str]) -> str:
    """Rend lisibles les libellés patsy Q('...') → nom brut, C(Q('F')):Q('c') → F × c."""
    label = str(src)
    for name in [*factor_names, *covariates]:
        label = label.replace(f"C(Q('{name}'))", name).replace(f"Q('{name}')", name)
    return _pretty_source(label)


def _slopes_homogeneity(work: pd.DataFrame, target: str, factor_names: list[str],
                        covariates: list[str]) -> dict:
    """Ajoute les termes facteur × covariable et teste s'ils sont significatifs."""
    import statsmodels.formula.api as smf
    from statsmodels.stats.anova import anova_lm

    factor_term = "*".join(f"C(Q('{f}'))" for f in factor_names)
    cov_term = "".join(f" + Q('{c}')" for c in covariates)
    inter_terms = "".join(f" + C(Q('{f}')):Q('{c}')" for f in factor_names for c in covariates)
    formula = f"Q('{target}') ~ {factor_term}{cov_term}{inter_terms}"

    model = smf.ols(formula, data=work).fit()
    table = anova_lm(model, typ=2)

    rows, any_sig = [], False
    for src in table.index:
        if src in ("Residual", "Intercept"):
            continue
        # On ne garde que les interactions facteur × covariable.
        is_inter = any((f"C(Q('{f}'))" in str(src) or f"Q('{f}')" in str(src))
                       and (f"Q('{c}')" in str(src))
                       for f in factor_names for c in covariates) and ":" in str(src)
        if not is_inter:
            continue
        F = table.loc[src, "F"]
        p = table.loc[src, "PR(>F)"]
        sig = bool(pd.notna(p) and p < 0.05)
        any_sig = any_sig or sig
        rows.append({
            "source": _map_source_label(src, factor_names, covariates),
            "df": float(table.loc[src, "df"]),
            "F": float(F) if pd.notna(F) else None,
            "p_value": float(p) if pd.notna(p) else None,
            "significant": sig,
        })

    if any_sig:
        status = "warning"
        verdict = (
            "Au moins une interaction facteur × covariable est significative : les pentes "
            "de la covariable diffèrent selon les modalités du facteur. L'ANCOVA standard "
            "(pentes communes) devient alors difficile à interpréter, car les effets ajustés "
            "dépendent de la valeur de la covariable. Ce résultat n'est pas caché : à "
            "prendre comme une limite d'interprétation."
        )
    else:
        status = "ok"
        verdict = (
            "Aucune interaction facteur × covariable n'est significative : l'hypothèse de "
            "pentes communes est plausible, l'ANCOVA standard est appropriée."
        )
    return {"status": status, "verdict_fr": verdict, "terms": rows}


def _resid_by_cell(work, target, factor_names, resid) -> list[dict]:
    tmp = work[factor_names].copy()
    tmp["_resid"] = np.asarray(resid, dtype=float)
    out = []
    for keys, grp in tmp.groupby(factor_names, observed=True):
        if not isinstance(keys, tuple):
            keys = (keys,)
        out.append({
            "cell": {fac: str(k) for fac, k in zip(factor_names, keys)},
            "residuals": [float(x) for x in grp["_resid"].tolist()],
        })
    return out


def _qq_points(resid: np.ndarray) -> list[dict]:
    r = np.sort(np.asarray(resid, dtype=float))
    r = r[np.isfinite(r)]
    n = len(r)
    if n < 3:
        return []
    probs = (np.arange(1, n + 1) - 0.5) / n
    theo = sstats.norm.ppf(probs)
    # Standardisation des résidus pour comparer à une normale centrée réduite.
    std = r.std(ddof=1) or 1.0
    z = (r - r.mean()) / std
    return [{"theoretical": float(t), "sample": float(s)} for t, s in zip(theo, z)]


def _rows_from_pingouin(table: pd.DataFrame, eng: str) -> tuple[list[dict], list[dict]]:
    """Normalise la sortie rm_anova / mixed_anova vers notre schéma commun.

    Les noms de colonnes diffèrent : rm_anova → ddof1/ddof2, ng2 (eta² généralisé) ;
    mixed_anova → DF1/DF2, np2 (eta² partiel). Vérifié sur pingouin 0.6.x.
    """
    df1_col = "ddof1" if "ddof1" in table.columns else "DF1"
    df2_col = "ddof2" if "ddof2" in table.columns else "DF2"
    eta_col = "ng2" if "ng2" in table.columns else ("np2" if "np2" in table.columns else None)
    eta_kind = "généralisé" if eta_col == "ng2" else "partiel"
    has_gg = "p_GG_corr" in table.columns

    rows, sphericity_notes = [], []
    for _, r in table.iterrows():
        src = str(r["Source"])
        p_unc = r.get("p_unc")
        p_gg = r.get("p_GG_corr") if has_gg else None
        eps = r.get("eps")
        row = {
            "source": _pretty_interaction(src),
            "df1": float(r[df1_col]) if pd.notna(r[df1_col]) else None,
            "df2": float(r[df2_col]) if pd.notna(r[df2_col]) else None,
            "sum_sq": float(r["SS"]) if "SS" in table.columns and pd.notna(r["SS"]) else None,
            "F": float(r["F"]) if pd.notna(r["F"]) else None,
            "p_value": float(p_unc) if pd.notna(p_unc) else None,
            "p_corrected": float(p_gg) if (p_gg is not None and pd.notna(p_gg)) else None,
            "eta2": float(r[eta_col]) if (eta_col and pd.notna(r[eta_col])) else None,
            "eta2_kind": eta_kind,
            "epsilon_gg": float(eps) if (eps is not None and pd.notna(eps)) else None,
            "significant": bool(pd.notna(p_unc) and p_unc < 0.05),
        }
        rows.append(row)
    return rows, sphericity_notes


def _pretty_interaction(src: str) -> str:
    """rm_anova/mixed_anova : « A * B » ou « Interaction » → « A × B »."""
    s = str(src).strip()
    if s.lower() == "interaction":
        return "Interaction"
    return s.replace(" * ", " × ")


def _train_repeated(df: pd.DataFrame, design: dict) -> dict:
    pg = _import_pingouin()
    target = design["target"]
    factor_names = design["factor_names"]
    subject = design["subject_id"]

    work = df[[target, *factor_names, subject]].dropna()
    try:
        table = pg.rm_anova(data=work, dv=target, within=factor_names,
                            subject=subject, detailed=True)
    except Exception as e:  # structure de données inadaptée aux mesures répétées
        raise HTTPException(
            status_code=400,
            detail=(
                "Le calcul en mesures répétées a échoué : vérifiez que chaque individu "
                "(colonne sujet) possède bien une observation pour chaque combinaison de "
                f"modalités des facteurs. Détail technique : {e}"
            ),
        )
    rows, _ = _rows_from_pingouin(table, "rm")

    # Sphéricité : nécessaire dès qu'un facteur répété a > 2 modalités.
    sphericity = _sphericity_block(pg, work, target, factor_names, subject)

    cell_rows = _cell_stats(work, target, factor_names)
    # Résidus « intra-cellule » (y - moyenne de cellule) pour un contrôle de normalité.
    resid_info = _within_cell_residuals(work, target, factor_names)

    return {
        "engine": "pingouin (rm_anova)",
        "anova_type": "Mesures répétées",
        "anova_type_note": (
            "Chaque effet est testé à p non corrigée ET à p corrigée par Greenhouse-Geisser. "
            "Si la sphéricité est rejetée, privilégiez la version corrigée."
        ),
        "anova_table": rows,
        "slopes_homogeneity": None,
        "cells": cell_rows,
        "interaction_chart": _interaction_chart(cell_rows, factor_names),
        "sphericity": sphericity,
        "n_obs": int(len(work)),
        "residuals_vs_fitted": resid_info["rvf"],
        "qq_plot": _qq_points(resid_info["resid"]),
        "_resid_by_cell": resid_info["by_cell"],
    }


def _train_mixed(df: pd.DataFrame, design: dict) -> dict:
    pg = _import_pingouin()
    target = design["target"]
    between = next(f["name"] for f in design["factors"] if f["type"] == "independent")
    within = next(f["name"] for f in design["factors"] if f["type"] == "repeated")
    subject = design["subject_id"]
    factor_names = design["factor_names"]

    work = df[[target, between, within, subject]].dropna()
    try:
        table = pg.mixed_anova(data=work, dv=target, within=within,
                               between=between, subject=subject)
    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=(
                "Le calcul du plan mixte a échoué : vérifiez que chaque individu appartient "
                "à UNE seule modalité du facteur indépendant et possède une observation pour "
                f"chaque modalité du facteur répété. Détail technique : {e}"
            ),
        )
    rows, _ = _rows_from_pingouin(table, "mixed")
    sphericity = _sphericity_block(pg, work, target, [within], subject)

    cell_rows = _cell_stats(work, target, factor_names)
    resid_info = _within_cell_residuals(work, target, factor_names)

    return {
        "engine": "pingouin (mixed_anova)",
        "anova_type": "Plan mixte",
        "anova_type_note": (
            "L'effet inter-sujets (facteur indépendant), l'effet intra-sujets (facteur répété) "
            "et leur interaction sont testés. L'epsilon de Greenhouse-Geisser accompagne "
            "l'effet répété."
        ),
        "anova_table": rows,
        "slopes_homogeneity": None,
        "cells": cell_rows,
        "interaction_chart": _interaction_chart(cell_rows, factor_names),
        "sphericity": sphericity,
        "n_obs": int(len(work)),
        "residuals_vs_fitted": resid_info["rvf"],
        "qq_plot": _qq_points(resid_info["resid"]),
        "_resid_by_cell": resid_info["by_cell"],
    }


def _sphericity_block(pg, work, target, within_factors, subject) -> dict:
    """Test de sphéricité (Mauchly) — pertinent si un facteur répété a > 2 modalités."""
    needs = any(work[f].dropna().nunique() > 2 for f in within_factors) or len(within_factors) > 1
    if not needs:
        return {
            "applicable": False,
            "status": "ok",
            "message_fr": (
                "La sphéricité ne s'applique pas ici (facteur répété à 2 modalités seulement) : "
                "aucune correction n'est nécessaire."
            ),
        }
    try:
        res = pg.sphericity(data=work, dv=target, within=within_factors, subject=subject)
        spher = bool(res.spher)
        pval = float(res.pval) if res.pval is not None else None
        W = float(res.W) if res.W is not None else None
    except Exception as e:
        return {"applicable": True, "status": "warning",
                "message_fr": f"La sphéricité n'a pas pu être testée sur ces données ({e})."}
    if spher:
        status, msg = "ok", (
            f"Sphéricité respectée (test de Mauchly, W = {W:.3f}, p = {pval:.3f}). "
            "La lecture de la p non corrigée est appropriée."
        )
    else:
        status, msg = "warning", (
            f"Sphéricité rejetée (test de Mauchly, W = {W:.3f}, p = {pval:.3f}). "
            "Privilégiez la p corrigée par Greenhouse-Geisser."
        )
    return {"applicable": True, "status": status, "spherical": spher,
            "W": W, "p_value": pval, "message_fr": msg}


def _within_cell_residuals(work, target, factor_names) -> dict:
    """Résidus = y − moyenne de cellule (contrôle de normalité pour les plans pingouin)."""
    y = pd.to_numeric(work[target], errors="coerce")
    means = work.groupby(factor_names, observed=True)[target].transform("mean")
    resid = (y - means).to_numpy(dtype=float)
    rvf = [{"fitted": float(m), "residual": float(r)}
           for m, r in zip(np.asarray(means, dtype=float), resid) if np.isfinite(r)]
    by_cell = _resid_by_cell(work, target, factor_names, resid)
    return {"resid": resid[np.isfinite(resid)], "rvf": rvf, "by_cell": by_cell}


def train_anova(session_id: str) -> dict:
    design = _get_design(session_id)
    if design["composition"] == "unsupported":
        raise HTTPException(status_code=400, detail="La composition du plan n'est pas prise en charge.")
    df = _get_df(session_id)

    if design["composition"] == "independent":
        result = _train_independent(df, design)
    elif design["composition"] == "repeated":
        result = _train_repeated(df, design)
    else:  # mixed_1x1
        result = _train_mixed(df, design)

    result["composition"] = design["composition"]
    result["composition_label"] = _COMPOSITION_LABELS[design["composition"]]
    result["target"] = design["target"]
    result["factors"] = design["factors"]
    result["covariates"] = design["covariates"]

    set_value(session_id, _RESULT_KEY, result)
    # On ne renvoie pas les champs internes (préfixés _).
    public = {k: v for k, v in result.items() if not k.startswith("_")}
    return clean(public)


# ======================================================================
#  4) Diagnostics  — POST /anova/diagnostics
# ======================================================================

def _get_result(session_id: str) -> dict:
    result = get_value(session_id, _RESULT_KEY)
    if not result:
        raise HTTPException(status_code=400, detail="Aucun modèle entraîné : lancez d'abord l'entraînement.")
    return result


def anova_diagnostics(session_id: str) -> dict:
    design = _get_design(session_id)
    result = _get_result(session_id)
    diagnostics = []

    # --- Homogénéité des variances (Levene sur les résidus par cellule) ---
    by_cell = result.get("_resid_by_cell", [])
    groups = [np.asarray(c["residuals"], dtype=float) for c in by_cell if len(c["residuals"]) >= 2]
    if len(groups) >= 2:
        try:
            stat, p = sstats.levene(*groups, center="median")
            if p < 0.05:
                status, msg = "warning", (
                    f"Test de Levene significatif (p = {p:.3f}) : les variances diffèrent "
                    "entre cellules (hétéroscédasticité). Les tests F restent lisibles mais "
                    "à interpréter avec prudence ; un plan équilibré atténue ce problème."
                )
            else:
                status, msg = "ok", (
                    f"Test de Levene non significatif (p = {p:.3f}) : l'hypothèse d'égalité "
                    "des variances entre cellules est plausible."
                )
            diagnostics.append({"id": "levene", "label_fr": "Homogénéité des variances (Levene)",
                                "status": status, "message_fr": msg,
                                "details": {"statistic": float(stat), "p_value": float(p)}})
        except Exception as e:
            diagnostics.append({"id": "levene", "label_fr": "Homogénéité des variances (Levene)",
                                "status": "warning", "message_fr": f"Test de Levene impossible ({e}).",
                                "details": {}})

    # --- Normalité des résidus (Shapiro global + par cellule) ---
    all_resid = np.concatenate(groups) if groups else np.array([])
    if len(all_resid) >= 3:
        try:
            w, p = sstats.shapiro(all_resid[:5000])  # borne : Shapiro sature au-delà
            if p < 0.05:
                status, msg = "warning", (
                    f"Test de Shapiro-Wilk global significatif (p = {p:.3f}) : les résidus "
                    "s'écartent de la normalité. Avec un échantillon suffisant, l'ANOVA reste "
                    "robuste (théorème central limite) ; inspectez aussi le QQ-plot."
                )
            else:
                status, msg = "ok", (
                    f"Test de Shapiro-Wilk global non significatif (p = {p:.3f}) : la normalité "
                    "des résidus est plausible."
                )
            diagnostics.append({"id": "shapiro_global", "label_fr": "Normalité des résidus (Shapiro-Wilk global)",
                                "status": status, "message_fr": msg,
                                "details": {"statistic": float(w), "p_value": float(p)}})
        except Exception as e:
            diagnostics.append({"id": "shapiro_global", "label_fr": "Normalité des résidus (Shapiro-Wilk global)",
                                "status": "warning", "message_fr": f"Test de Shapiro impossible ({e}).",
                                "details": {}})

    per_cell = []
    for c in by_cell:
        r = np.asarray(c["residuals"], dtype=float)
        if len(r) >= 3:
            try:
                w, p = sstats.shapiro(r[:5000])
                per_cell.append({"cell": c["cell"], "statistic": float(w), "p_value": float(p),
                                 "normal": bool(p >= 0.05)})
            except Exception:
                pass
    if per_cell:
        n_bad = sum(1 for x in per_cell if not x["normal"])
        status = "ok" if n_bad == 0 else "warning"
        msg = ("Aucune cellule ne rejette la normalité." if n_bad == 0
               else f"{n_bad} cellule(s) sur {len(per_cell)} rejettent la normalité (p < 0,05).")
        diagnostics.append({"id": "shapiro_cells", "label_fr": "Normalité des résidus par cellule",
                            "status": status, "message_fr": msg, "details": {"per_cell": per_cell}})

    # --- Sphéricité (déjà obtenue à l'entraînement, on ne recalcule pas) ---
    sph = result.get("sphericity")
    if sph and sph.get("applicable") is not False:
        diagnostics.append({"id": "sphericity", "label_fr": "Sphéricité (Mauchly)",
                            "status": sph.get("status", "ok"),
                            "message_fr": sph.get("message_fr", ""), "details": sph})

    return clean({
        "composition": design["composition"],
        "diagnostics": diagnostics,
        "residuals_vs_fitted": result.get("residuals_vs_fitted", []),
        "qq_plot": result.get("qq_plot", []),
    })


# ======================================================================
#  5) Comparaisons post-hoc  — POST /anova/posthoc
# ======================================================================

def anova_posthoc(session_id: str, factor: str, method: str | None = None) -> dict:
    pg = _import_pingouin()
    design = _get_design(session_id)
    df = _get_df(session_id)
    target = design["target"]
    factor_names = design["factor_names"]

    if factor not in factor_names:
        raise HTTPException(status_code=400, detail=f"Le facteur « {factor} » ne fait pas partie du plan.")

    ftype = next(f["type"] for f in design["factors"] if f["name"] == factor)
    method = (method or "holm").lower()

    cols = [target, factor]
    if ftype == "repeated" and design["subject_id"]:
        cols.append(design["subject_id"])
    work = df[cols].dropna()

    # Tukey : seulement pour un facteur indépendant sur plan équilibré.
    if method == "tukey":
        if ftype != "independent" or not design["balanced"]:
            raise HTTPException(
                status_code=400,
                detail="Le test de Tukey n'est proposé que pour un facteur indépendant sur plan équilibré. "
                       "Utilisez la correction de Holm-Bonferroni pour les autres cas.",
            )
        tk = pg.pairwise_tukey(data=work, dv=target, between=factor)
        pairs = [{
            "a": str(r["A"]), "b": str(r["B"]),
            "mean_a": float(r["mean_A"]), "mean_b": float(r["mean_B"]),
            "diff": float(r["diff"]), "se": float(r["se"]),
            "p_value": float(r["p_tukey"]),
            "effect_size": float(r["hedges"]) if pd.notna(r["hedges"]) else None,
            "significant": bool(r["p_tukey"] < 0.05),
        } for _, r in tk.iterrows()]
        correction = "Tukey HSD"
    else:
        is_paired = (ftype == "repeated")
        kwargs = {"data": work, "dv": target, "padjust": "holm"}
        if is_paired:
            kwargs.update({"within": factor, "subject": design["subject_id"]})
        else:
            kwargs.update({"between": factor})
        pw = pg.pairwise_tests(**kwargs)
        p_col = "p_corr" if "p_corr" in pw.columns else "p_unc"
        pairs = [{
            "a": str(r["A"]), "b": str(r["B"]),
            "T": float(r["T"]) if pd.notna(r["T"]) else None,
            "dof": float(r["dof"]) if pd.notna(r["dof"]) else None,
            "p_uncorrected": float(r["p_unc"]) if pd.notna(r["p_unc"]) else None,
            "p_value": float(r[p_col]) if pd.notna(r[p_col]) else None,
            "effect_size": float(r["hedges"]) if ("hedges" in pw.columns and pd.notna(r["hedges"])) else None,
            "significant": bool(pd.notna(r[p_col]) and r[p_col] < 0.05),
        } for _, r in pw.iterrows()]
        correction = "Holm-Bonferroni"

    return clean({
        "factor": factor,
        "factor_type": ftype,
        "correction": correction,
        "pairs": pairs,
    })
