"""
ISSEA Data Management — Analyse de survie (module Modèles spécialisés).

L'analyse de survie répond à une question que ni la régression ni la
classification ne savent traiter correctement : « combien de temps avant que
l'événement se produise ? », quand une partie des observations n'a PAS encore
connu l'événement à la fin du suivi. Ces observations sont dites *censurées* :
on ne connaît pas leur durée exacte, seulement qu'elle dépasse la durée
observée. Les jeter biaiserait le résultat vers le bas, les traiter comme des
durées complètes le biaiserait aussi. Les méthodes ci-dessous les utilisent
pour ce qu'elles apprennent réellement.

Trois services :
  - ``kaplan_meier`` : courbe de survie estimée, globale ou par groupe, avec
    intervalles de confiance, médiane de survie et sujets encore à risque ;
  - ``logrank``      : comparaison des courbes de plusieurs groupes ;
  - ``cox_model``    : modèle à risques proportionnels (rapports de risque),
    assorti du contrôle de son hypothèse centrale.

Moteur : ``statsmodels.duration`` (déjà utilisé ailleurs dans l'application).
Aucune nouvelle dépendance.

Ce module ne partage rien avec le parcours supervisé : pas de
``modeling_setup``, pas de séparation train/test. Une analyse de survie décrit
et explique une cohorte observée, elle ne se juge pas sur un jeu réservé.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

import numpy as np
import pandas as pd
from fastapi import HTTPException

from backend import ml_utils
from backend.session_store import get_value, set_value

# Au-delà, la courbe est ré-échantillonnée : 400 points suffisent à la lire, et
# un millier de paliers rendrait le graphique illisible autant que lourd.
MAX_CURVE_POINTS = 400
MAX_GROUPS = 8


# ======================================================================
#  Préparation des données
# ======================================================================

def _prepare(session_id: str, duration: str, event: str, event_value=None,
             group: str | None = None, covariates: list[str] | None = None):
    """Tableau (durée, événement 0/1, groupe éventuel, covariables) nettoyé.

    L'indicateur d'événement est accepté sous les formes courantes : 0/1,
    booléen, ou texte, auquel cas la modalité qui compte pour l'événement est
    précisée par l'utilisateur. Rien n'est deviné en silence.
    """
    df = ml_utils.get_modeling_df(session_id)

    needed = [duration, event] + ([group] if group else []) + list(covariates or [])
    missing = [c for c in needed if c not in df.columns]
    if missing:
        raise HTTPException(
            status_code=400,
            detail="Variables absentes des données actuelles : " + ", ".join(missing)
                   + ". Revoyez la sélection des variables.",
        )

    out = pd.DataFrame(index=df.index)
    out["_duree"] = pd.to_numeric(df[duration], errors="coerce")

    raw_event = df[event]
    out["_evenement"] = _coerce_event(raw_event, event_value, event)

    if group:
        out["_groupe"] = df[group].astype(str)
    for col in covariates or []:
        out[col] = df[col]

    before = len(out)
    out = out.dropna(subset=["_duree", "_evenement"])
    out = out[out["_duree"] >= 0]
    dropped = before - len(out)

    if len(out) < 10:
        raise HTTPException(
            status_code=400,
            detail=f"Trop peu d'observations exploitables ({len(out)}) : vérifiez que la durée est "
                   "bien numérique et positive, et que l'indicateur d'événement est renseigné.",
        )
    if int(out["_evenement"].sum()) == 0:
        raise HTTPException(
            status_code=400,
            detail="Aucun événement observé dans ces données : toutes les observations sont censurées. "
                   "Une courbe de survie ne peut alors rien estimer. Vérifiez la variable d'événement "
                   "et la modalité qui la définit.",
        )
    if group and out["_groupe"].nunique() > MAX_GROUPS:
        raise HTTPException(
            status_code=400,
            detail=f"La variable de groupe a {out['_groupe'].nunique()} modalités, au-delà de la limite "
                   f"de {MAX_GROUPS}. Au-delà, les courbes se superposent et deviennent illisibles ; "
                   "regroupez les modalités au Prétraitement.",
        )
    return out, dropped


def _coerce_event(series: pd.Series, event_value, name: str) -> pd.Series:
    """Indicateur d'événement ramené à 0 (censuré) / 1 (événement observé)."""
    if event_value is not None and str(event_value) != "":
        return (series.astype(str) == str(event_value)).astype(float)

    if pd.api.types.is_bool_dtype(series):
        return series.astype(float)

    numeric = pd.to_numeric(series, errors="coerce")
    values = set(numeric.dropna().unique())
    if numeric.notna().any() and values <= {0.0, 1.0}:
        return numeric

    raise HTTPException(
        status_code=400,
        detail=f"La variable « {name} » n'est pas un indicateur 0/1. Précisez quelle modalité "
               "correspond à l'événement observé (par exemple « décès », « panne », « oui »).",
    )


def event_options(session_id: str, event: str) -> dict:
    """Modalités possibles de la variable d'événement, pour le formulaire."""
    df = ml_utils.get_modeling_df(session_id)
    if event not in df.columns:
        raise HTTPException(status_code=400, detail=f"La variable « {event} » n'existe pas dans les données.")
    counts = df[event].astype(str).value_counts()

    # Attention au piège de l'ensemble vide : sur une variable « oui / non »,
    # la conversion numérique ne produit que des valeurs manquantes, et
    # l'ensemble obtenu est vide, donc inclus dans {0, 1}. Il faut donc exiger
    # qu'au moins une valeur numérique ait survécu à la conversion, sans quoi
    # toute variable textuelle passerait pour un indicateur 0/1 déjà prêt.
    numeric = pd.to_numeric(df[event], errors="coerce")
    auto = bool(
        pd.api.types.is_bool_dtype(df[event])
        or (numeric.notna().any() and set(numeric.dropna().unique()) <= {0.0, 1.0})
    )
    return {
        "variable": event,
        "needs_choice": not auto,
        "modalities": [{"label": str(k), "count": int(v)} for k, v in counts.head(20).items()],
        "message_fr": ("Cette variable est déjà un indicateur 0/1 : 1 signifie que l'événement a été "
                       "observé, 0 que l'observation est censurée."
                       if auto else
                       "Indiquez la modalité qui signale que l'événement s'est produit. Toutes les "
                       "autres seront traitées comme des observations censurées, c'est-à-dire encore "
                       "en cours de suivi à la fin de l'observation."),
    }


# ======================================================================
#  Kaplan-Meier
# ======================================================================

def kaplan_meier(session_id: str, duration: str, event: str, event_value=None,
                 group: str | None = None, confidence: float = 0.95) -> dict:
    from statsmodels.duration.survfunc import SurvfuncRight

    data, dropped = _prepare(session_id, duration, event, event_value, group)
    z = float(abs(_norm_ppf((1 + confidence) / 2)))

    curves = []
    if group:
        for name, sub in data.groupby("_groupe", sort=True):
            curves.append(_km_curve(SurvfuncRight, sub, str(name), z))
    else:
        curves.append(_km_curve(SurvfuncRight, data, "Ensemble", z))

    n_events = int(data["_evenement"].sum())
    n_censored = int(len(data) - n_events)

    result = {
        "run_id": str(uuid.uuid4()),
        "kind": "survival_km",
        "duration": duration,
        "event": event,
        "event_value": event_value,
        "group": group,
        "confidence": confidence,
        "n_obs": int(len(data)),
        "n_events": n_events,
        "n_censored": n_censored,
        "censoring_share": round(100.0 * n_censored / max(len(data), 1), 1),
        "n_dropped": int(dropped),
        "curves": curves,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "message_fr": _km_message(len(data), n_events, n_censored, curves, group),
        "note_fr": (
            "La courbe descend d'une marche à chaque événement observé ; les petits repères "
            "signalent les observations censurées, encore en cours de suivi au moment où on les "
            "perd de vue. Plus on va vers la droite, moins il reste de sujets à risque : la fin de "
            "la courbe repose sur peu de monde et son intervalle de confiance s'élargit. Ne "
            "commentez jamais la queue d'une courbe sans regarder le nombre de sujets restants."
        ),
    }

    if group and len(curves) > 1:
        result["logrank"] = logrank(session_id, duration, event, event_value, group, _data=data)

    set_value(session_id, "survival_result", result)
    return result


def _km_curve(SurvfuncRight, sub: pd.DataFrame, name: str, z: float) -> dict:
    sf = SurvfuncRight(sub["_duree"].values, sub["_evenement"].values)

    times = np.asarray(sf.surv_times, dtype=float)
    prob = np.asarray(sf.surv_prob, dtype=float)
    se = np.asarray(sf.surv_prob_se, dtype=float)
    n_risk = np.asarray(sf.n_risk, dtype=float)
    n_events = np.asarray(sf.n_events, dtype=float)

    # Intervalle sur l'échelle log(-log) : il reste dans [0, 1], là où
    # l'intervalle direct produit des bornes impossibles près de 0 et de 1.
    low, high = _loglog_ci(prob, se, z)

    points = [{"time": 0.0, "survival": 1.0, "ci_low": 1.0, "ci_high": 1.0,
               "n_risk": float(len(sub)), "n_events": 0.0}]
    idx = _thin(len(times), MAX_CURVE_POINTS)
    for i in idx:
        points.append({
            "time": float(times[i]),
            "survival": float(prob[i]),
            "ci_low": float(low[i]),
            "ci_high": float(high[i]),
            "n_risk": float(n_risk[i]),
            "n_events": float(n_events[i]),
        })

    median = None
    try:
        value = float(sf.quantile(0.5))
        median = value if np.isfinite(value) else None
    except Exception:
        median = None

    return {
        "name": name,
        "n_obs": int(len(sub)),
        "n_events": int(sub["_evenement"].sum()),
        "n_censored": int(len(sub) - sub["_evenement"].sum()),
        "median_survival": median,
        "points": points,
        "risk_table": _risk_table(times, n_risk, n_events, float(len(sub))),
        "censoring_marks": _censoring_marks(sub, times, prob),
        "median_note_fr": (
            f"Médiane de survie : {median:.4g}. La moitié des sujets a connu l'événement avant cette durée."
            if median is not None else
            "La médiane de survie n'est pas atteinte : à la fin du suivi, plus de la moitié des sujets "
            "n'avait pas encore connu l'événement. Ce n'est pas une lacune du calcul, c'est une "
            "information sur la durée d'observation."
        ),
    }


def _loglog_ci(prob: np.ndarray, se: np.ndarray, z: float):
    """Intervalle de confiance sur l'échelle log(-log), borné dans [0, 1]."""
    with np.errstate(divide="ignore", invalid="ignore"):
        safe = np.clip(prob, 1e-12, 1 - 1e-12)
        log_s = np.log(safe)
        # Erreur-type de log(-log S), obtenue par la méthode delta.
        se_ll = se / np.abs(safe * log_s)
        theta = np.exp(z * se_ll)
        low = safe ** theta
        high = safe ** (1.0 / theta)
    low = np.where(np.isfinite(low), low, prob)
    high = np.where(np.isfinite(high), high, prob)
    return np.clip(low, 0.0, 1.0), np.clip(high, 0.0, 1.0)


def _risk_table(times, n_risk, n_events, n_start: float) -> list[dict]:
    """Sujets encore à risque à quelques instants régulièrement espacés.

    C'est le complément indispensable de la courbe : sans lui, on commente une
    chute spectaculaire qui ne repose que sur trois personnes.
    """
    if len(times) == 0:
        return [{"time": 0.0, "n_risk": n_start, "n_events_cum": 0.0}]
    t_max = float(times[-1])
    marks = np.linspace(0.0, t_max, 6)
    cum = np.cumsum(n_events)
    rows = []
    for t in marks:
        pos = int(np.searchsorted(times, t, side="right")) - 1
        rows.append({
            "time": float(t),
            "n_risk": float(n_start if pos < 0 else n_risk[pos]),
            "n_events_cum": float(0.0 if pos < 0 else cum[pos]),
        })
    return rows


def _censoring_marks(sub: pd.DataFrame, times: np.ndarray, prob: np.ndarray) -> list[dict]:
    """Positions des observations censurées, à porter sur la courbe."""
    censored = np.sort(sub.loc[sub["_evenement"] == 0, "_duree"].values.astype(float))
    if len(censored) == 0 or len(times) == 0:
        return []
    keep = censored[_thin(len(censored), 120)]
    marks = []
    for t in keep:
        pos = int(np.searchsorted(times, t, side="right")) - 1
        marks.append({"time": float(t), "survival": float(1.0 if pos < 0 else prob[pos])})
    return marks


def _thin(n: int, cap: int) -> np.ndarray:
    if n <= cap:
        return np.arange(n)
    return np.unique(np.linspace(0, n - 1, cap).astype(int))


def _km_message(n: int, n_events: int, n_censored: int, curves: list[dict], group: str | None) -> str:
    share = 100.0 * n_censored / max(n, 1)
    parts = [f"{n} observations, {n_events} événement(s) observé(s) et {n_censored} observation(s) "
             f"censurée(s) ({share:.1f} %)."]
    if share > 70:
        parts.append("La censure est très forte : l'essentiel de la courbe repose sur peu d'événements, "
                     "et les estimations tardives sont fragiles.")
    elif share < 5:
        parts.append("La censure est faible : presque tous les sujets ont connu l'événement pendant "
                     "le suivi.")
    unreached = [c["name"] for c in curves if c["median_survival"] is None]
    if unreached:
        parts.append("Médiane non atteinte pour : " + ", ".join(unreached)
                     + ". Le suivi s'est arrêté avant que la moitié des sujets ait connu l'événement.")
    if group:
        parts.append("Les écarts entre courbes se jugent avec le test du log-rank, pas à l'œil : "
                     "deux courbes qui se croisent peuvent parfaitement ne pas différer.")
    return " ".join(parts)


# ======================================================================
#  Test du log-rank
# ======================================================================

def logrank(session_id: str, duration: str, event: str, event_value=None,
            group: str | None = None, _data: pd.DataFrame | None = None) -> dict:
    from statsmodels.duration.survfunc import survdiff

    if not group:
        raise HTTPException(status_code=400,
                            detail="Le test du log-rank compare des groupes : choisissez une variable de groupe.")
    data = _data if _data is not None else _prepare(session_id, duration, event, event_value, group)[0]
    groups = sorted(data["_groupe"].unique())
    if len(groups) < 2:
        raise HTTPException(status_code=400,
                            detail="La variable de groupe ne compte qu'une seule modalité : il n'y a rien à comparer.")

    chisq, p_value = survdiff(data["_duree"].values, data["_evenement"].values, data["_groupe"].values)
    ddl = len(groups) - 1

    # Comparaisons deux à deux, corrigées par Holm-Bonferroni : sans correction,
    # multiplier les tests fait apparaître des différences qui n'existent pas.
    pairwise = []
    if len(groups) > 2:
        raw = []
        for i in range(len(groups)):
            for j in range(i + 1, len(groups)):
                sub = data[data["_groupe"].isin([groups[i], groups[j]])]
                try:
                    c, p = survdiff(sub["_duree"].values, sub["_evenement"].values, sub["_groupe"].values)
                except Exception:
                    continue
                raw.append({"group_a": groups[i], "group_b": groups[j],
                            "chisq": float(c), "p_value": float(p)})
        pairwise = _holm(raw)

    return {
        "chisq": float(chisq),
        "df": int(ddl),
        "p_value": float(p_value),
        "groups": [str(g) for g in groups],
        "pairwise": pairwise,
        "verdict_fr": (
            f"Test du log-rank : khi-deux = {chisq:.3f}, {ddl} degré(s) de liberté, p = {p_value:.4g}. "
            + ("Les courbes de survie diffèrent significativement entre groupes : la durée avant "
               "l'événement dépend du groupe."
               if p_value <= 0.05 else
               "Rien ne permet de conclure à une différence entre les courbes. Cela ne prouve pas "
               "qu'elles sont identiques : avec peu d'événements, le test manque de puissance.")
        ),
        "note_fr": ("Le log-rank compare les courbes sur TOUTE leur longueur, en pondérant chaque "
                    "instant par le nombre de sujets encore à risque. Il perd sa pertinence quand "
                    "les courbes se croisent : l'avance prise par un groupe au début compense alors "
                    "son retard ensuite, et le test ne voit rien."),
    }


def _holm(rows: list[dict]) -> list[dict]:
    """Correction de Holm-Bonferroni sur une série de comparaisons."""
    ordered = sorted(rows, key=lambda r: r["p_value"])
    m = len(ordered)
    previous = 0.0
    for rank, row in enumerate(ordered):
        adjusted = min(1.0, (m - rank) * row["p_value"])
        adjusted = max(adjusted, previous)   # monotonie imposée par la méthode
        previous = adjusted
        row["p_value_adjusted"] = float(adjusted)
        row["significant"] = bool(adjusted <= 0.05)
    return ordered


# ======================================================================
#  Modèle de Cox à risques proportionnels
# ======================================================================

def cox_model(session_id: str, duration: str, event: str, covariates: list[str],
              event_value=None, confidence: float = 0.95) -> dict:
    from statsmodels.duration.hazard_regression import PHReg

    if not covariates:
        raise HTTPException(status_code=400,
                            detail="Choisissez au moins une variable explicative pour le modèle de Cox.")

    data, dropped = _prepare(session_id, duration, event, event_value, None, covariates)
    data = data.dropna(subset=covariates)
    if len(data) < 20:
        raise HTTPException(status_code=400,
                            detail="Trop peu d'observations complètes pour ajuster un modèle de Cox.")

    n_events = int(data["_evenement"].sum())
    # Règle d'usage largement documentée : environ 10 événements par variable
    # estimée. En dessous, les coefficients sont instables, on avertit sans bloquer.
    design = pd.get_dummies(data[covariates], drop_first=True, dtype=float)
    design = design.loc[:, design.std() > 0]
    if design.shape[1] == 0:
        raise HTTPException(status_code=400,
                            detail="Toutes les variables explicatives retenues sont constantes : rien à estimer.")

    try:
        res = PHReg(data["_duree"].values, design.values,
                    status=data["_evenement"].values, ties="efron").fit()
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail=f"L'ajustement du modèle de Cox a échoué ({type(exc).__name__}). Vérifiez les "
                   "variables retenues : une variable qui prédit parfaitement l'événement, ou deux "
                   "variables redondantes, empêchent l'estimation.",
        )

    z = float(abs(_norm_ppf((1 + confidence) / 2)))
    names = list(design.columns)
    rows = []
    for i, name in enumerate(names):
        coef = float(res.params[i])
        se = float(res.bse[i])
        # Une colonne indicatrice ne se lit pas « pour une unité de plus » mais
        # « pour cette modalité plutôt que la référence » : la phrase change.
        is_indicator = set(np.unique(design[name].values)) <= {0.0, 1.0}
        rows.append({
            "variable": name,
            "coefficient": coef,
            "std_error": se,
            "hazard_ratio": float(np.exp(coef)),
            "hr_ci_low": float(np.exp(coef - z * se)),
            "hr_ci_high": float(np.exp(coef + z * se)),
            "z_value": float(res.tvalues[i]),
            "p_value": float(res.pvalues[i]),
            "is_indicator": bool(is_indicator),
            "reading_fr": _hr_reading(name, float(np.exp(coef)), float(res.pvalues[i]), is_indicator),
        })

    ph = _proportional_hazards_check(res, data["_duree"].values, data["_evenement"].values, names)
    concordance = _concordance(data["_duree"].values, data["_evenement"].values,
                               np.asarray(design.values, dtype=float) @ np.asarray(res.params, dtype=float))
    baseline = _baseline_survival(res)

    events_per_var = n_events / max(len(names), 1)
    warnings = []
    if events_per_var < 10:
        warnings.append(
            f"{n_events} événement(s) pour {len(names)} coefficient(s) estimé(s), soit "
            f"{events_per_var:.1f} par coefficient. En dessous d'une dizaine, les coefficients sont "
            "instables et leurs intervalles trompeusement étroits. Retirez des variables ou "
            "interprétez avec beaucoup de prudence."
        )
    if dropped:
        warnings.append(f"{dropped} observation(s) écartée(s) faute de durée ou d'événement exploitable.")

    result = {
        "run_id": str(uuid.uuid4()),
        "kind": "survival_cox",
        "duration": duration,
        "event": event,
        "covariates": covariates,
        "n_obs": int(len(data)),
        "n_events": n_events,
        "n_censored": int(len(data) - n_events),
        "coefficients": rows,
        "log_likelihood": float(res.llf),
        "concordance": concordance,
        "proportional_hazards": ph,
        "baseline_survival": baseline,
        "warnings": warnings,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "message_fr": (
            f"Modèle de Cox ajusté sur {len(data)} observations et {n_events} événement(s). "
            "Un rapport de risque supérieur à 1 signale un risque instantané plus élevé, donc un "
            "événement qui survient plus tôt ; inférieur à 1, l'inverse. Le modèle ne suppose "
            "aucune forme particulière pour le risque de base : il ne suppose que sa "
            "PROPORTIONNALITÉ entre individus, hypothèse contrôlée ci-dessous."
        ),
        "concordance_note_fr": (
            f"Concordance = {concordance:.3f}. C'est la part des paires d'individus dont le modèle "
            "classe correctement l'ordre de survenue. 0,5 correspond au hasard ; au-delà de 0,7, "
            "le modèle ordonne utilement les risques."
        ) if concordance is not None else None,
    }
    set_value(session_id, "survival_cox_result", result)
    return result


def _hr_reading(name: str, hr: float, p_value: float, is_indicator: bool = False) -> str:
    if p_value > 0.05:
        return (f"Rapport de risque estimé à {hr:.3g}, sans différence statistiquement établie "
                "(p > 0,05) : cette variable n'a pas d'effet démontré ici.")
    quand = ("pour cette modalité, comparée à la modalité de référence" if is_indicator
             else "pour une unité de plus")
    if hr > 1:
        return (f"Risque multiplié par {hr:.3g} {quand} : l'événement survient plus tôt.")
    return (f"Risque multiplié par {hr:.3g} {quand}, soit une baisse de {100 * (1 - hr):.0f} % : "
            "l'événement survient plus tard.")


def _proportional_hazards_check(res, times: np.ndarray, status: np.ndarray, names: list[str]) -> dict:
    """Contrôle de l'hypothèse des risques proportionnels (Grambsch-Therneau, 1994).

    Si l'effet d'une variable est constant dans le temps, ses résidus de
    Schoenfeld ne doivent montrer aucune tendance chronologique.

    Les résidus BRUTS ne conviennent pas pour ce test : leur variance dépend de
    la composition du groupe à risque, qui change au cours du suivi. Sur une
    variable binaire dont un groupe se vide plus vite, cela suffit à fabriquer
    une corrélation de rang avec le temps alors que l'hypothèse est
    parfaitement respectée. Les résidus sont donc remis à l'échelle par la
    matrice de covariance des coefficients, comme dans la formulation d'origine,
    avant d'être confrontés au rang des temps d'événement.
    """
    try:
        resid = np.asarray(res.schoenfeld_residuals, dtype=float)
        cov = np.asarray(res.cov_params(), dtype=float)
    except Exception:
        return {"available": False,
                "message_fr": "Le contrôle des risques proportionnels n'a pas pu être calculé sur ce modèle."}

    from scipy import stats

    if resid.ndim == 1:
        resid = resid.reshape(-1, 1)
    keep = np.isfinite(resid).all(axis=1)
    raw = resid[keep]                    # une ligne par événement, en ordre de données
    event_times = np.asarray(times, dtype=float)[np.asarray(status, dtype=float) == 1]
    if len(raw) != len(event_times) or len(raw) < 10:
        return {"available": False,
                "message_fr": "Trop peu d'événements pour contrôler l'hypothèse des risques proportionnels."}

    d = float(len(raw))
    # Transformation du temps : le RANG des temps d'événement. Moins sensible
    # aux durées extrêmes que le temps brut, et c'est un choix courant.
    g = stats.rankdata(event_times)
    g = g - g.mean()
    sum_g2 = float(np.sum(g ** 2))
    if sum_g2 <= 0:
        return {"available": False,
                "message_fr": "Tous les événements surviennent au même instant : le contrôle est sans objet."}

    # Résidus mis à l'échelle : leur moyenne estime l'effet au temps considéré.
    scaled = raw @ cov * d + np.asarray(res.params, dtype=float)

    # Test de score de l'hypothèse « effet constant » contre « effet linéaire en
    # g(t) ». Sous cette hypothèse, U = Σ (g − ḡ)·résidu a pour variance
    # Σ(g − ḡ)² × information / d, d'où une statistique de khi-deux à 1 degré
    # de liberté par variable.
    information = np.linalg.pinv(cov)

    rows = []
    for j, name in enumerate(names):
        info_jj = float(information[j, j])
        if info_jj <= 0:
            continue
        u = float(np.sum(g * raw[:, j]))
        statistic = d * u ** 2 / (sum_g2 * info_jj)
        p_value = float(stats.chi2.sf(statistic, 1))
        column = scaled[:, j]
        rho = float(np.corrcoef(g, column)[0, 1]) if np.std(column) > 0 else 0.0
        rows.append({
            "variable": name,
            "rho": rho if np.isfinite(rho) else None,
            "chisq": statistic,
            "p_value": p_value,
            "ok": bool(p_value > 0.05),
        })

    if not rows:
        return {"available": False,
                "message_fr": "Trop peu d'événements pour contrôler l'hypothèse des risques proportionnels."}

    bad = [r["variable"] for r in rows if r["p_value"] is not None and r["p_value"] <= 0.05]
    return {
        "available": True,
        "per_variable": rows,
        "status": "warning" if bad else "ok",
        "message_fr": (
            "Hypothèse des risques proportionnels mise en doute pour : " + ", ".join(bad)
            + ". L'effet de ces variables change au cours du temps, et le rapport de risque unique "
              "affiché en fait une moyenne trompeuse. Deux issues honnêtes : stratifier l'analyse "
              "sur ces variables, ou présenter des courbes de Kaplan-Meier séparées plutôt qu'un "
              "coefficient de Cox."
            if bad else
            "Aucune variable ne montre de tendance temporelle dans ses résidus : l'hypothèse des "
            "risques proportionnels tient à peu près, les rapports de risque sont interprétables "
            "tels quels."
        ),
        "note_fr": ("Test de Grambsch-Therneau : les résidus de Schoenfeld, remis à l'échelle, sont "
                    "confrontés au rang des temps d'événement. Une corrélation positive signale un "
                    "effet qui se renforce avec le temps, négative un effet qui s'estompe. Le seuil "
                    "de 5 % s'applique variable par variable."),
    }


def _concordance(times: np.ndarray, status: np.ndarray, risk: np.ndarray) -> float | None:
    """Indice de concordance (C de Harrell), calculé sur les paires comparables.

    Le calcul est quadratique : au-delà de 3000 observations on l'estime sur un
    échantillon plutôt que de faire attendre l'utilisateur une minute pour la
    troisième décimale.
    """
    t = np.asarray(times, dtype=float)
    d = np.asarray(status, dtype=float)
    r = np.asarray(risk, dtype=float)
    if len(t) > 3000:
        idx = np.linspace(0, len(t) - 1, 3000).astype(int)
        t, d, r = t[idx], d[idx], r[idx]

    concordant = discordant = tied = 0
    order = np.argsort(t)
    t, d, r = t[order], d[order], r[order]
    for i in range(len(t)):
        if d[i] != 1:
            continue
        later = t > t[i]
        if not np.any(later):
            continue
        ri = r[i]
        rj = r[later]
        concordant += int(np.sum(rj < ri))
        discordant += int(np.sum(rj > ri))
        tied += int(np.sum(rj == ri))
    total = concordant + discordant + tied
    if total == 0:
        return None
    return float((concordant + 0.5 * tied) / total)


def _baseline_survival(res) -> list[dict]:
    """Courbe de survie de base (individu aux covariables moyennes)."""
    try:
        bch = res.baseline_cumulative_hazard[0]
        times = np.asarray(bch[0], dtype=float)
        cum_hazard = np.asarray(bch[2], dtype=float)
    except Exception:
        return []
    survival = np.exp(-cum_hazard)
    idx = _thin(len(times), MAX_CURVE_POINTS)
    points = [{"time": 0.0, "survival": 1.0}]
    points += [{"time": float(times[i]), "survival": float(np.clip(survival[i], 0.0, 1.0))} for i in idx]
    return points


def _norm_ppf(p: float) -> float:
    from scipy import stats
    return float(stats.norm.ppf(p))


# ======================================================================
#  Mémoire de session
# ======================================================================

def get_results(session_id: str) -> dict:
    return {
        "kaplan_meier": get_value(session_id, "survival_result"),
        "cox": get_value(session_id, "survival_cox_result"),
    }
