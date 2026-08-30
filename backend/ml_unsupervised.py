"""
ISSEA Data Management — Module Non supervisé (clustering et détection d'anomalies).

Quatrième module de la page Modélisation (019 §1). Il ne suit PAS le parcours
supervisé et ne réutilise ni ``modeling_setup`` ni les « runs » : sans variable
cible, il n'y a ni jeu de test à protéger, ni métrique de généralisation à
mesurer, ni baseline à battre. Toutes les observations servent à l'analyse, et
c'est la bonne façon de faire : un partitionnement décrit les données dont on
dispose, il ne prédit rien.

Ce que le module produit, à chaque fois :
  - une affectation par observation (groupe, ou score d'anomalie) ;
  - des indices de qualité honnêtes (silhouette, Davies-Bouldin,
    Calinski-Harabasz), assortis d'une lecture en français ;
  - un PROFIL de chaque groupe sur les variables d'origine, qui est la seule
    chose réellement interprétable pour l'utilisateur ;
  - une projection en deux dimensions (ACP) pour voir la forme des groupes ;
  - de quoi choisir le nombre de groupes (coude et silhouette, dendrogramme,
    courbe des k-distances) plutôt que de le poser au hasard.

Le prétraitement (imputation, standardisation, indicatrices) vit dans un
Pipeline scikit-learn, comme partout ailleurs dans l'application. La
standardisation n'est pas optionnelle ici : ces algorithmes raisonnent en
distances, et une variable exprimée en francs écraserait une variable exprimée
en années.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

import numpy as np
import pandas as pd
from fastapi import HTTPException

from sklearn.cluster import DBSCAN, AgglomerativeClustering, KMeans
from sklearn.decomposition import PCA
from sklearn.ensemble import IsolationForest
from sklearn.metrics import calinski_harabasz_score, davies_bouldin_score, silhouette_samples, silhouette_score
from sklearn.mixture import GaussianMixture
from sklearn.neighbors import LocalOutlierFactor, NearestNeighbors
from sklearn.pipeline import Pipeline

from backend import ml_utils
from backend.i18n import tr
from backend.ml_registry import MODEL_REGISTRY, model_label, precheck_label
from backend.session_store import get_value, set_value

RANDOM_STATE = ml_utils.RANDOM_STATE

# Au-delà, on échantillonne pour la projection et pour la silhouette : ces deux
# calculs sont quadratiques et bloqueraient l'interface sans rien apporter.
MAX_POINTS_PROJECTION = 2000
MAX_POINTS_SILHOUETTE = 5000
MAX_ONEHOT_MODALITIES = 15


# ======================================================================
#  Données et prétraitement
# ======================================================================

def _frame(session_id: str, features: list[str]) -> tuple[pd.DataFrame, list[str]]:
    """Sous-tableau des variables retenues, lignes complètement vides écartées."""
    df = ml_utils.get_modeling_df(session_id)
    if not features:
        raise HTTPException(status_code=400, detail=tr("mdl.uns.err.min_two_features"))
    missing = [c for c in features if c not in df.columns]
    if missing:
        raise HTTPException(
            status_code=400,
            detail=tr("mdl.uns.err.features_absent", names=", ".join(missing)),
        )
    if len(features) < 2:
        raise HTTPException(status_code=400, detail=tr("mdl.uns.err.need_two_for_partition"))

    X = df[features].copy()
    kept = X.dropna(how="all").index
    X = X.loc[kept]
    if len(X) < 10:
        raise HTTPException(status_code=400,
                            detail=tr("mdl.uns.err.too_few_obs", n=len(X)))
    return X, list(kept)


def _preprocessor(numeric: list[str], categorical: list[str]):
    """Imputation + standardisation (numérique) et indicatrices (catégoriel).

    Identique en esprit au prétraitement supervisé, à une différence près : ici
    la standardisation est indispensable, pas seulement utile.
    """
    from sklearn.compose import ColumnTransformer
    from sklearn.impute import SimpleImputer
    from sklearn.preprocessing import OneHotEncoder, StandardScaler

    transformers = []
    if numeric:
        transformers.append(("num", Pipeline([
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]), numeric))
    if categorical:
        transformers.append(("cat", Pipeline([
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
        ]), categorical))
    if not transformers:
        raise HTTPException(status_code=400, detail=tr("mdl.uns.err.no_usable_variable"))
    return ColumnTransformer(transformers, remainder="drop", verbose_feature_names_out=False)


def _design_matrix(X: pd.DataFrame):
    """Matrice numérique standardisée + noms de colonnes après transformation."""
    numeric, categorical = ml_utils._feature_types(X)
    pre = _preprocessor(numeric, categorical)
    Z = np.asarray(pre.fit_transform(X), dtype=float)
    names = [str(n) for n in pre.get_feature_names_out()]
    return Z, names, numeric, categorical


# ======================================================================
#  Contrôles préalables
# ======================================================================

def run_prechecks(session_id: str, model_id: str, features: list[str]) -> dict:
    entry = MODEL_REGISTRY.get(model_id)
    if entry is None:
        raise HTTPException(status_code=400, detail=tr("mdl.unknown_model", model_id=model_id))

    X, kept = _frame(session_id, features)
    numeric, categorical = ml_utils._feature_types(X)
    n = len(X)
    checks = []

    def add(check_id, status, message):
        checks.append({"id": check_id,
                       "label_fr": precheck_label(check_id),
                       "status": status, "message_fr": message})

    # --- Effectif ---
    if n < 50:
        add("sample_size", "warning", tr("mdl.uns.pc.sample_size.warning", n=n))
    else:
        add("sample_size", "ok", tr("mdl.uns.pc.sample_size.ok", n=n))

    # --- Valeurs manquantes ---
    miss = X.isna().mean()
    heavy = [f"{c} ({miss[c] * 100:.0f} %)" for c in X.columns if miss[c] > 0.2]
    if heavy:
        add("missing_values", "warning", tr("mdl.uns.pc.missing.warning", vars=", ".join(heavy)))
    elif miss.sum() > 0:
        add("missing_values", "ok",
            tr("mdl.uns.pc.missing.ok_some", n=int(X.isna().sum().sum())))
    else:
        add("missing_values", "ok", tr("mdl.uns.pc.missing.ok_none"))

    # --- Échelles : la raison d'être de la standardisation ---
    if numeric:
        spreads = {c: float(pd.to_numeric(X[c], errors="coerce").std(skipna=True) or 0.0) for c in numeric}
        positives = [v for v in spreads.values() if v > 0]
        if len(positives) >= 2 and max(positives) / min(positives) > 100:
            add("scaling", "ok", tr("mdl.uns.pc.scaling.wide"))
        else:
            add("scaling", "ok", tr("mdl.uns.pc.scaling.ok"))

    # --- Variables quasi constantes ---
    flat = [c for c in numeric if float(pd.to_numeric(X[c], errors="coerce").std(skipna=True) or 0.0) == 0.0]
    flat += [c for c in categorical if X[c].nunique(dropna=True) <= 1]
    if flat:
        add("near_zero_variance", "warning", tr("mdl.uns.pc.nzv.warning", vars=", ".join(flat)))
    else:
        add("near_zero_variance", "ok", tr("mdl.uns.pc.nzv.ok"))

    # --- Cardinalité des variables qualitatives ---
    if categorical:
        big = [f"{c} ({int(X[c].nunique(dropna=True))} modalités)"
               for c in categorical if X[c].nunique(dropna=True) > MAX_ONEHOT_MODALITIES]
        if big:
            add("cardinality", "warning",
                tr("mdl.uns.pc.cardinality.warning_big", vars=", ".join(big), max=MAX_ONEHOT_MODALITIES))
        elif model_id == "uns_dbscan":
            # Piège classique : entre deux modalités différentes, la distance
            # induite par les indicatrices vaut √2, souvent bien plus que le
            # rayon de voisinage. DBSCAN se met alors à séparer par modalité.
            add("cardinality", "warning",
                tr("mdl.uns.pc.cardinality.warning_dbscan", n=len(categorical)))
        else:
            add("cardinality", "ok",
                tr("mdl.uns.pc.cardinality.ok", n=len(categorical)))

    # --- Dimension par rapport à l'effectif ---
    Z, names, _, _ = _design_matrix(X)
    if Z.shape[1] > n / 5:
        add("dimension", "warning", tr("mdl.uns.pc.dimension.warning", cols=Z.shape[1], n=n))
    else:
        add("dimension", "ok", tr("mdl.uns.pc.dimension.ok", cols=Z.shape[1], n=n))

    status = "error" if any(c["status"] == "error" for c in checks) else \
        ("warning" if any(c["status"] == "warning" for c in checks) else "ok")

    return {"model_id": model_id, "n_obs": n, "n_columns": int(Z.shape[1]),
            "numeric": numeric, "categorical": categorical,
            "checks": checks, "status": status}


# ======================================================================
#  Choix du nombre de groupes
# ======================================================================

def suggest_k(session_id: str, features: list[str], model_id: str = "uns_kmeans",
              k_min: int = 2, k_max: int = 10) -> dict:
    """Courbe du coude (inertie) et courbe de silhouette, pour k de k_min à k_max.

    Deux critères plutôt qu'un : le coude repère où l'ajout d'un groupe cesse de
    payer, la silhouette mesure si les groupes sont réellement séparés. Quand
    ils se contredisent, c'est en soi une information, et elle est dite.
    """
    if not (2 <= k_min < k_max <= 15):
        raise HTTPException(status_code=400, detail=tr("mdl.uns.err.k_range"))

    X, kept = _frame(session_id, features)
    Z, _, _, _ = _design_matrix(X)
    n = Z.shape[0]
    k_max = min(k_max, max(2, n - 1))

    Zs, idx_sample = _subsample(Z, MAX_POINTS_SILHOUETTE)

    curve = []
    for k in range(k_min, k_max + 1):
        if model_id == "uns_hac":
            model = AgglomerativeClustering(n_clusters=k, linkage="ward")
            labels = model.fit_predict(Z)
            inertia = _within_inertia(Z, labels)
        else:
            model = KMeans(n_clusters=k, n_init=10, random_state=RANDOM_STATE)
            labels = model.fit_predict(Z)
            inertia = float(model.inertia_)
        sil = None
        labels_s = labels[idx_sample]
        if len(np.unique(labels_s)) > 1:
            sil = float(silhouette_score(Zs, labels_s))
        curve.append({"k": int(k), "inertia": float(inertia), "silhouette": sil})

    best_sil = max((c for c in curve if c["silhouette"] is not None),
                   key=lambda c: c["silhouette"], default=None)
    elbow_k = _elbow(curve)

    if best_sil and elbow_k and best_sil["k"] != elbow_k:
        message = tr("mdl.uns.k.diverge", elbow=elbow_k, sil_k=best_sil["k"], sil=best_sil["silhouette"])
    elif best_sil:
        message = tr("mdl.uns.k.converge", sil_k=best_sil["k"], sil=best_sil["silhouette"])
    else:
        message = tr("mdl.uns.k.failed")

    return {
        "curve": curve,
        "suggested_elbow": elbow_k,
        "suggested_silhouette": best_sil["k"] if best_sil else None,
        "n_obs": int(n),
        "message_fr": message,
        "note_fr": tr("mdl.uns.k.note"),
    }


def _within_inertia(Z: np.ndarray, labels: np.ndarray) -> float:
    """Somme des distances au carré au centre de chaque groupe (inertie intra)."""
    total = 0.0
    for lab in np.unique(labels):
        pts = Z[labels == lab]
        if len(pts) == 0:
            continue
        total += float(((pts - pts.mean(axis=0)) ** 2).sum())
    return total


def _elbow(curve: list[dict]) -> int | None:
    """Coude par la méthode de la corde : point le plus éloigné du segment
    reliant le premier au dernier point de la courbe d'inertie."""
    pts = [(c["k"], c["inertia"]) for c in curve if c["inertia"] is not None]
    if len(pts) < 3:
        return None
    (x1, y1), (x2, y2) = pts[0], pts[-1]
    span_y = max(abs(y1 - y2), 1e-12)
    best_k, best_d = None, -1.0
    for x, y in pts[1:-1]:
        # Distance normalisée au segment (l'inertie et k n'ont pas la même échelle).
        t = (x - x1) / max(x2 - x1, 1e-12)
        y_line = y1 + t * (y2 - y1)
        d = abs(y - y_line) / span_y
        if d > best_d:
            best_k, best_d = int(x), d
    return best_k


def kdistance_curve(session_id: str, features: list[str], min_samples: int = 5) -> dict:
    """Courbe des k-distances, pour choisir le rayon de voisinage de DBSCAN.

    On trie la distance de chaque point à son k-ième voisin : le décrochage de
    la courbe donne un ordre de grandeur raisonnable pour epsilon.
    """
    X, _ = _frame(session_id, features)
    Z, _, _, _ = _design_matrix(X)
    k = max(2, int(min_samples))
    if k >= len(Z):
        raise HTTPException(status_code=400, detail=tr("mdl.uns.err.min_samples_gt_obs"))

    nn = NearestNeighbors(n_neighbors=k).fit(Z)
    distances, _ = nn.kneighbors(Z)
    kdist = np.sort(distances[:, -1])

    # Une courbe de 200 points suffit à lire le décrochage.
    idx = np.linspace(0, len(kdist) - 1, min(200, len(kdist))).astype(int)
    points = [{"rank": int(i), "distance": float(kdist[i])} for i in idx]

    # Le coude de la courbe (méthode de la corde, comme pour l'inertie) est la
    # règle classique d'Ester : c'est là que la distance au k-ième voisin se met
    # à grimper, donc là où l'on quitte les zones denses. Un simple quantile
    # découperait au contraire à l'intérieur des groupes bien séparés.
    knee = _kdistance_knee(kdist)
    share_noise = 100.0 * float(np.mean(kdist > knee))

    return {
        "points": points,
        "suggested_eps": round(float(knee), 3),
        "min_samples": k,
        "expected_noise_share": round(share_noise, 1),
        "message_fr": tr("mdl.uns.kdist.message", knee=knee, share=share_noise),
    }


def _kdistance_knee(kdist: np.ndarray) -> float:
    """Coude de la courbe des k-distances triée.

    Deux garde-fous combinés. La méthode de la corde repère le début de la
    remontée, mais elle tombe souvent un peu trop bas : un rayon trop petit
    fait éclater des groupes réels en plusieurs morceaux, ce qui est une
    erreur bien plus trompeuse qu'un rayon un peu large, lequel se contente
    d'absorber quelques points isolés. On retient donc la plus généreuse des
    deux valeurs : le coude, ou le 95ᵉ centile (environ 5 % de bruit attendu).
    """
    n = len(kdist)
    if n < 3:
        return float(np.max(kdist))
    x = np.arange(n, dtype=float) / (n - 1)
    span = float(kdist[-1] - kdist[0])
    y = (kdist - kdist[0]) / (span if abs(span) > 1e-12 else 1.0)
    # Distance verticale à la corde reliant le premier au dernier point.
    knee = float(kdist[int(np.argmax(np.abs(y - x)))])
    return max(knee, float(np.percentile(kdist, 95)))


# ======================================================================
#  Partitionnement
# ======================================================================

def _make_clusterer(model_id: str, params: dict):
    p = dict(params or {})
    if model_id == "uns_kmeans":
        return KMeans(n_clusters=int(p.get("n_clusters", 3)),
                      n_init=int(p.get("n_init", 10)),
                      random_state=RANDOM_STATE)
    if model_id == "uns_hac":
        return AgglomerativeClustering(n_clusters=int(p.get("n_clusters", 3)),
                                       linkage=str(p.get("linkage", "ward")))
    if model_id == "uns_dbscan":
        return DBSCAN(eps=float(p.get("eps", 0.8)),
                      min_samples=int(p.get("min_samples", 5)))
    if model_id == "uns_gmm":
        return GaussianMixture(n_components=int(p.get("n_clusters", 3)),
                               covariance_type=str(p.get("covariance_type", "full")),
                               random_state=RANDOM_STATE)
    raise HTTPException(status_code=400, detail=tr("mdl.uns.err.unknown_partition_model", model_id=model_id))


def fit_clustering(session_id: str, model_id: str, features: list[str], params: dict | None = None) -> dict:
    entry = MODEL_REGISTRY.get(model_id)
    if entry is None or entry.get("module") != "unsupervised":
        raise HTTPException(status_code=400, detail=tr("mdl.uns.err.model_outside_module", model_id=model_id))
    if not entry.get("available", False):
        raise HTTPException(status_code=400, detail=tr("mdl.uns.err.model_unavailable", label=model_label(model_id)))

    effective = ml_utils.resolve_params(model_id, "equilibre", params)
    X, kept = _frame(session_id, features)
    Z, col_names, numeric, categorical = _design_matrix(X)

    model = _make_clusterer(model_id, effective)
    labels = np.asarray(model.fit_predict(Z) if hasattr(model, "fit_predict") else model.fit(Z).predict(Z))

    unique = [int(u) for u in np.unique(labels)]
    real = [u for u in unique if u >= 0]          # -1 = bruit chez DBSCAN
    n_noise = int(np.sum(labels < 0))

    if len(real) < 1:
        raise HTTPException(status_code=400, detail=tr("mdl.uns.err.all_noise"))

    quality = _cluster_quality(Z, labels)
    profiles = _cluster_profiles(X, labels, numeric, categorical)
    projection = _projection(Z, labels, kept)
    sizes = _cluster_sizes(labels, len(labels))

    result = {
        "run_id": str(uuid.uuid4()),
        "kind": "clustering",
        "model_id": model_id,
        "label": model_label(model_id),
        "params": effective,
        "features": list(X.columns),
        "n_obs": int(len(X)),
        "n_columns": int(Z.shape[1]),
        "n_clusters": len(real),
        "n_noise": n_noise,
        "sizes": sizes,
        "quality": quality,
        "profiles": profiles,
        "projection": projection,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "message_fr": _clustering_message(model_id, len(real), n_noise, len(X), quality),
    }
    if model_id == "uns_hac":
        result["dendrogram"] = _dendrogram(Z)
    if model_id == "uns_kmeans":
        result["centroids"] = _centroids(X, labels, numeric)

    _store(session_id, result, labels, kept)
    return result


def _cluster_sizes(labels: np.ndarray, total: int) -> list[dict]:
    out = []
    for lab in sorted(set(int(x) for x in labels)):
        count = int(np.sum(labels == lab))
        out.append({
            "cluster": lab,
            "label_fr": tr("mdl.uns.noise_out") if lab < 0 else tr("mdl.uns.group", n=lab + 1),
            "count": count,
            "share": round(100.0 * count / max(total, 1), 1),
        })
    return out


def _cluster_quality(Z: np.ndarray, labels: np.ndarray) -> dict:
    """Silhouette (globale et par groupe), Davies-Bouldin, Calinski-Harabasz.

    Les points de bruit de DBSCAN sont exclus : ils ne forment pas un groupe et
    les inclure fausserait tous les indices.
    """
    mask = labels >= 0
    Zc, lc = Z[mask], labels[mask]
    if len(np.unique(lc)) < 2:
        return {"silhouette": None, "davies_bouldin": None, "calinski_harabasz": None,
                "per_cluster": [], "verdict_fr": tr("mdl.uns.quality.single_group")}

    Zs, idx = _subsample(Zc, MAX_POINTS_SILHOUETTE)
    ls = lc[idx]
    sil_global = float(silhouette_score(Zs, ls)) if len(np.unique(ls)) > 1 else None

    per_cluster = []
    if sil_global is not None:
        samples = silhouette_samples(Zs, ls)
        for lab in sorted(set(int(x) for x in ls)):
            vals = samples[ls == lab]
            per_cluster.append({"cluster": int(lab),
                                "label_fr": tr("mdl.uns.group", n=int(lab) + 1),
                                "silhouette": float(np.mean(vals)),
                                "count": int(len(vals))})

    try:
        db = float(davies_bouldin_score(Zc, lc))
        ch = float(calinski_harabasz_score(Zc, lc))
    except ValueError:
        db = ch = None

    return {"silhouette": sil_global, "davies_bouldin": db, "calinski_harabasz": ch,
            "per_cluster": per_cluster, "verdict_fr": _silhouette_verdict(sil_global)}


def _silhouette_verdict(sil: float | None) -> str:
    if sil is None:
        return tr("mdl.uns.verdict.none")
    if sil >= 0.5:
        return tr("mdl.uns.verdict.strong", sil=sil)
    if sil >= 0.25:
        return tr("mdl.uns.verdict.plausible", sil=sil)
    if sil >= 0:
        return tr("mdl.uns.verdict.weak", sil=sil)
    return tr("mdl.uns.verdict.negative", sil=sil)


def _cluster_profiles(X: pd.DataFrame, labels: np.ndarray, numeric: list[str],
                      categorical: list[str]) -> dict:
    """Portrait de chaque groupe sur les variables D'ORIGINE.

    C'est la partie réellement interprétable : les coordonnées standardisées ne
    parlent à personne, les moyennes en unités réelles si. L'écart au niveau
    d'ensemble est donné en écarts-types, pour repérer d'un coup d'œil ce qui
    caractérise un groupe.
    """
    clusters = sorted({int(x) for x in labels if x >= 0})

    numeric_rows = []
    for col in numeric:
        s = pd.to_numeric(X[col], errors="coerce")
        overall_mean = float(s.mean()) if s.notna().any() else None
        overall_std = float(s.std()) if s.notna().any() else None
        row = {"variable": col, "overall_mean": overall_mean, "by_cluster": []}
        for lab in clusters:
            vals = s[labels == lab]
            mean = float(vals.mean()) if vals.notna().any() else None
            z = None
            if mean is not None and overall_mean is not None and overall_std and overall_std > 0:
                z = float((mean - overall_mean) / overall_std)
            row["by_cluster"].append({"cluster": lab, "mean": mean, "z": z,
                                      "median": float(vals.median()) if vals.notna().any() else None})
        numeric_rows.append(row)

    categorical_rows = []
    for col in categorical:
        s = X[col].astype(str)
        overall = s.value_counts(normalize=True)
        modalities = [str(m) for m in overall.head(8).index]
        row = {"variable": col, "modalities": modalities,
               "overall_share": [round(100.0 * float(overall.get(m, 0.0)), 1) for m in modalities],
               "by_cluster": []}
        for lab in clusters:
            vals = s[labels == lab]
            share = vals.value_counts(normalize=True)
            row["by_cluster"].append({
                "cluster": lab,
                "top_modality": str(share.idxmax()) if len(share) else None,
                "shares": [round(100.0 * float(share.get(m, 0.0)), 1) for m in modalities],
            })
        categorical_rows.append(row)

    highlights = _profile_highlights(numeric_rows, clusters)

    return {
        "clusters": clusters,
        "numeric": numeric_rows,
        "categorical": categorical_rows,
        "highlights": highlights,
        "note_fr": tr("mdl.uns.profiles.note"),
    }


def _profile_highlights(numeric_rows: list[dict], clusters: list[int]) -> list[dict]:
    """Pour chaque groupe, les variables qui l'écartent le plus de l'ensemble."""
    out = []
    for lab in clusters:
        scored = []
        for row in numeric_rows:
            cell = next((c for c in row["by_cluster"] if c["cluster"] == lab), None)
            if cell and cell.get("z") is not None:
                scored.append((abs(cell["z"]), row["variable"], cell["z"]))
        scored.sort(reverse=True)
        traits = [{"variable": name, "z": z,
                   "direction": tr("mdl.uns.highlight.above") if z > 0 else tr("mdl.uns.highlight.below")}
                  for _, name, z in scored[:3] if abs(z) >= 0.3]
        if traits:
            joined = ", ".join(
                tr("mdl.uns.highlight.trait", variable=tt["variable"], direction=tt["direction"])
                for tt in traits)
            phrase = tr("mdl.uns.highlight.phrase", n=lab + 1, traits=joined)
        else:
            phrase = tr("mdl.uns.highlight.none", n=lab + 1)
        out.append({"cluster": lab, "traits": traits, "message_fr": phrase})
    return out


def _centroids(X: pd.DataFrame, labels: np.ndarray, numeric: list[str]) -> list[dict]:
    """Centres des groupes, en unités d'origine (k-means uniquement)."""
    rows = []
    for lab in sorted({int(x) for x in labels if x >= 0}):
        values = {}
        for col in numeric:
            s = pd.to_numeric(X[col], errors="coerce")[labels == lab]
            values[col] = float(s.mean()) if s.notna().any() else None
        rows.append({"cluster": lab, "label_fr": tr("mdl.uns.group", n=lab + 1), "values": values})
    return rows


def _dendrogram(Z: np.ndarray, max_leaves: int = 20) -> dict | None:
    """Dendrogramme tronqué aux dernières fusions, prêt à tracer en SVG.

    Un dendrogramme complet sur plusieurs centaines d'observations est
    illisible : on ne garde que les dernières fusions, celles qui décident du
    nombre de groupes.
    """
    try:
        from scipy.cluster.hierarchy import dendrogram, linkage
    except ImportError:
        return None
    if len(Z) > 3000:
        Z = _subsample(Z, 3000)[0]
    try:
        link = linkage(Z, method="ward")
        data = dendrogram(link, truncate_mode="lastp", p=max_leaves, no_plot=True)
    except Exception:
        return None

    heights = [float(h) for h in np.sort(link[:, 2])[::-1][:15]]
    gaps = [round(heights[i] - heights[i + 1], 4) for i in range(len(heights) - 1)]
    suggested = int(np.argmax(gaps) + 2) if gaps else None

    return {
        "icoord": [[float(v) for v in seg] for seg in data["icoord"]],
        "dcoord": [[float(v) for v in seg] for seg in data["dcoord"]],
        "labels": [str(l) for l in data["ivl"]],
        "merge_heights": heights,
        "suggested_clusters": suggested,
        "message_fr": (tr("mdl.uns.dendro.with_suggestion", n=suggested) if suggested
                       else tr("mdl.uns.dendro.plain")),
    }


# ======================================================================
#  Détection d'anomalies
# ======================================================================

def fit_anomaly(session_id: str, model_id: str, features: list[str], params: dict | None = None) -> dict:
    entry = MODEL_REGISTRY.get(model_id)
    if entry is None or entry.get("module") != "unsupervised":
        raise HTTPException(status_code=400, detail=tr("mdl.uns.err.model_outside_module", model_id=model_id))

    effective = ml_utils.resolve_params(model_id, "equilibre", params)
    contamination = float(effective.get("contamination", 0.05))
    if not (0.001 <= contamination <= 0.4):
        raise HTTPException(status_code=400, detail=tr("mdl.uns.err.contamination_range"))

    X, kept = _frame(session_id, features)
    Z, _, numeric, categorical = _design_matrix(X)

    if model_id == "uns_isolation_forest":
        model = IsolationForest(n_estimators=int(effective.get("n_estimators", 200)),
                                contamination=contamination,
                                random_state=RANDOM_STATE, n_jobs=-1)
        flags = model.fit_predict(Z)
        scores = -np.asarray(model.score_samples(Z))     # plus grand = plus anormal
    elif model_id == "uns_lof":
        model = LocalOutlierFactor(n_neighbors=int(effective.get("n_neighbors", 20)),
                                   contamination=contamination)
        flags = model.fit_predict(Z)
        scores = -np.asarray(model.negative_outlier_factor_)
    else:
        raise HTTPException(status_code=400, detail=tr("mdl.uns.err.unknown_detection_model", model_id=model_id))

    is_anomaly = flags < 0
    n_anom = int(np.sum(is_anomaly))
    threshold = float(np.min(scores[is_anomaly])) if n_anom else None

    # Histogramme des scores, avec le seuil retenu : l'utilisateur voit si la
    # coupure tombe dans un creux (anomalies nettes) ou en plein tas (arbitraire).
    counts, edges = np.histogram(scores, bins=30)
    histogram = [{"center": float((edges[i] + edges[i + 1]) / 2), "count": int(counts[i])}
                 for i in range(len(counts))]

    order = np.argsort(-scores)[:25]
    top = []
    for pos in order:
        row = {"index": _jsonable_index(kept[int(pos)]),
               "score": float(scores[pos]),
               "is_anomaly": bool(is_anomaly[pos]),
               "values": {}}
        for col in X.columns:
            value = X.iloc[int(pos)][col]
            row["values"][col] = _jsonable_value(value)
        top.append(row)

    projection = _projection(Z, np.where(is_anomaly, 1, 0), kept,
                             label_names={0: tr("mdl.uns.proj.normal"), 1: tr("mdl.uns.proj.anomaly")})

    result = {
        "run_id": str(uuid.uuid4()),
        "kind": "anomaly",
        "model_id": model_id,
        "label": model_label(model_id),
        "params": effective,
        "features": list(X.columns),
        "n_obs": int(len(X)),
        "n_anomalies": n_anom,
        "share": round(100.0 * n_anom / max(len(X), 1), 2),
        "threshold": threshold,
        "histogram": histogram,
        "top_anomalies": top,
        "projection": projection,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "message_fr": tr("mdl.uns.anomaly.message", n_anom=n_anom, n=len(X),
                         share=100.0 * n_anom / max(len(X), 1)),
        "note_fr": tr("mdl.uns.anomaly.note"),
    }

    _store(session_id, result, np.where(is_anomaly, 1, 0), kept, scores=scores)
    return result


# ======================================================================
#  Projection en deux dimensions
# ======================================================================

def _projection(Z: np.ndarray, labels: np.ndarray, index: list, label_names: dict | None = None) -> dict:
    """Nuage des observations sur les deux premiers axes d'une ACP.

    Cette projection sert à VOIR la forme des groupes, pas à les définir : deux
    groupes distincts peuvent se superposer à l'écran si leur différence porte
    sur un axe non représenté. La part de variance affichée dit à quel point on
    peut se fier à l'image.
    """
    if Z.shape[1] < 2:
        return {"available": False, "message_fr": tr("mdl.uns.err.projection_need_two_cols")}

    pca = PCA(n_components=2, random_state=RANDOM_STATE)
    coords = pca.fit_transform(Z)
    ratio = [float(v) for v in pca.explained_variance_ratio_]

    Zc, idx = _subsample(coords, MAX_POINTS_PROJECTION)
    points = [{"x": float(Zc[i, 0]), "y": float(Zc[i, 1]),
               "cluster": int(labels[idx[i]]),
               "index": _jsonable_index(index[idx[i]])}
              for i in range(len(idx))]

    total = 100.0 * (ratio[0] + ratio[1])
    if total >= 70:
        reliability = tr("mdl.uns.proj.reliable")
    elif total >= 40:
        reliability = tr("mdl.uns.proj.partial")
    else:
        reliability = tr("mdl.uns.proj.weak")

    return {
        "available": True,
        "points": points,
        "n_shown": len(points),
        "n_total": int(Z.shape[0]),
        "explained_variance": [round(100.0 * r, 1) for r in ratio],
        "label_names": {str(k): v for k, v in (label_names or {}).items()},
        "message_fr": tr("mdl.uns.proj.message", a1=100.0 * ratio[0], a2=100.0 * ratio[1],
                         total=total, reliability=reliability),
    }


def _subsample(A: np.ndarray, cap: int):
    """Échantillon régulier d'une matrice, avec les indices retenus."""
    n = A.shape[0]
    if n <= cap:
        return A, np.arange(n)
    idx = np.linspace(0, n - 1, cap).astype(int)
    return A[idx], idx


# ======================================================================
#  Mémoire de session et export
# ======================================================================

def _store(session_id: str, result: dict, labels: np.ndarray, index: list, scores=None) -> None:
    """Conserve l'affectation pour l'export, séparément du résultat public."""
    set_value(session_id, "unsupervised_result", result)
    set_value(session_id, "unsupervised_assignment", {
        "run_id": result["run_id"],
        "kind": result["kind"],
        "index": list(index),
        "labels": [int(v) for v in labels],
        "scores": [float(s) for s in scores] if scores is not None else None,
    })


def get_result(session_id: str) -> dict | None:
    result = get_value(session_id, "unsupervised_result")
    if result and result.get("model_id"):
        # Le libellé du modèle est relocalisé à la lecture ; les autres textes
        # (message_fr, verdict_fr, profils…) restent figés dans la langue de
        # calcul — même session = même langue en pratique.
        result = {**result, "label": model_label(result["model_id"])}
    return result


def export_assignment(session_id: str) -> pd.DataFrame:
    """Données d'origine augmentées de la colonne de groupe (ou d'anomalie)."""
    assignment = get_value(session_id, "unsupervised_assignment")
    result = get_result(session_id)
    if not assignment or not result:
        raise HTTPException(status_code=400, detail=tr("mdl.uns.err.nothing_to_export"))

    df = ml_utils.get_modeling_df(session_id)
    index = [i for i in assignment["index"] if i in df.index]
    if len(index) != len(assignment["index"]):
        raise HTTPException(status_code=400, detail=tr("mdl.uns.err.data_changed"))

    out = df.loc[index].copy()
    labels = assignment["labels"]
    if assignment["kind"] == "clustering":
        noise = tr("mdl.uns.export.noise")
        out[tr("mdl.uns.export.col_group")] = [
            noise if v < 0 else tr("mdl.uns.group", n=v + 1) for v in labels]
    else:
        yes, no = tr("mdl.uns.export.yes"), tr("mdl.uns.export.no")
        out[tr("mdl.uns.export.col_anomaly")] = [yes if v == 1 else no for v in labels]
        if assignment.get("scores"):
            out[tr("mdl.uns.export.col_score")] = [round(float(s), 5) for s in assignment["scores"]]
    return out


def _jsonable_index(value):
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating,)):
        return float(value)
    return str(value) if not isinstance(value, (int, float, str)) else value


def _jsonable_value(value):
    if value is None or (isinstance(value, float) and not np.isfinite(value)):
        return None
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating,)):
        return float(value) if np.isfinite(value) else None
    if pd.isna(value):
        return None
    if isinstance(value, (int, float, str, bool)):
        return value
    return str(value)


def _clustering_message(model_id: str, n_clusters: int, n_noise: int, n_obs: int, quality: dict) -> str:
    parts = [tr("mdl.uns.clustering.formed", k=n_clusters, n=n_obs)]
    if model_id == "uns_dbscan":
        share = 100.0 * n_noise / max(n_obs, 1)
        parts.append(tr("mdl.uns.clustering.noise", n_noise=n_noise, share=share))
        if share > 40:
            parts.append(tr("mdl.uns.clustering.noise_high"))
    parts.append(quality.get("verdict_fr", ""))
    parts.append(tr("mdl.uns.clustering.read_profiles"))
    return " ".join(p for p in parts if p)
