"""
ISSEA Data Management — Règles d'association (module Modèles spécialisés).

« Quels articles se retrouvent ensemble dans le même panier ? » La méthode
d'origine (Agrawal, 1993) s'applique bien au-delà du commerce : symptômes
concomitants, réponses simultanées à un questionnaire, équipements possédés
par un même ménage.

Deux formats d'entrée sont acceptés, parce que les deux existent réellement :
  - **format long** : une ligne par article, avec une colonne d'identifiant de
    transaction et une colonne d'article ;
  - **format large** : une ligne par observation, chaque colonne retenue
    apportant ses modalités comme articles (``diplome=supérieur``), les
    colonnes booléennes n'apportant que leur nom quand elles valent vrai.

L'algorithme Apriori est implémenté ici plutôt qu'importé : il tient en une
quarantaine de lignes, et il évite d'ajouter une dépendance à l'application
pour une seule page.

Garde-fous : le nombre de combinaisons croît de façon exponentielle avec la
taille des itemsets. Un support minimum trop bas fait exploser le calcul sans
rien apprendre d'utile. Les bornes sont donc explicites, annoncées, et le
message dit quoi faire quand elles sont atteintes.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from itertools import combinations

import numpy as np
import pandas as pd
from fastapi import HTTPException

from backend import ml_utils
from backend.session_store import get_value, set_value

MAX_ITEMS = 200            # articles distincts retenus (les plus fréquents)
MAX_ITEMSET_SIZE = 4       # taille maximale d'un itemset
MAX_CANDIDATES = 200_000   # garde-fou dur contre l'explosion combinatoire
MAX_RULES = 500


# ======================================================================
#  Construction des transactions
# ======================================================================

def build_transactions(session_id: str, layout: str, transaction_col: str | None = None,
                       item_col: str | None = None, columns: list[str] | None = None):
    """Liste de transactions (ensembles d'articles) à partir des données de session."""
    df = ml_utils.get_modeling_df(session_id)

    if layout == "long":
        if not transaction_col or not item_col:
            raise HTTPException(
                status_code=400,
                detail="Le format long demande deux colonnes : l'identifiant de transaction et l'article.",
            )
        for col in (transaction_col, item_col):
            if col not in df.columns:
                raise HTTPException(status_code=400, detail=f"La colonne « {col} » n'existe pas dans les données.")
        sub = df[[transaction_col, item_col]].dropna()
        sub[item_col] = sub[item_col].astype(str)
        grouped = sub.groupby(transaction_col)[item_col].apply(lambda s: frozenset(s.unique()))
        transactions = [t for t in grouped.tolist() if len(t) > 0]

    elif layout == "wide":
        if not columns:
            raise HTTPException(status_code=400,
                                detail="Choisissez au moins deux colonnes à transformer en articles.")
        missing = [c for c in columns if c not in df.columns]
        if missing:
            raise HTTPException(status_code=400,
                                detail="Colonnes absentes : " + ", ".join(missing))
        if len(columns) < 2:
            raise HTTPException(status_code=400,
                                detail="Une règle relie au moins deux articles : retenez au moins deux colonnes.")
        transactions = []
        for _, row in df[columns].iterrows():
            items = set()
            for col in columns:
                value = row[col]
                if pd.isna(value):
                    continue
                if isinstance(value, (bool, np.bool_)):
                    if bool(value):
                        items.add(str(col))
                elif pd.api.types.is_number(value) and not isinstance(value, str):
                    # Une variable numérique continue n'a pas de modalité à
                    # partager : chaque valeur serait un article unique, donc
                    # sans support. On ne garde que les entiers de faible
                    # cardinalité (codes, notes), traités comme des modalités.
                    items.add(f"{col} = {value:g}" if float(value).is_integer() else f"{col} = {value:.3g}")
                else:
                    items.add(f"{col} = {value}")
            if items:
                transactions.append(frozenset(items))
    else:
        raise HTTPException(status_code=400, detail="Format inconnu : utilisez « long » ou « wide ».")

    if len(transactions) < 5:
        raise HTTPException(
            status_code=400,
            detail=f"Seulement {len(transactions)} transaction(s) exploitable(s) : trop peu pour dégager "
                   "une régularité. Vérifiez le format et les colonnes retenues.",
        )
    return transactions


def preview_transactions(session_id: str, layout: str, transaction_col: str | None = None,
                         item_col: str | None = None, columns: list[str] | None = None) -> dict:
    """Aperçu des transactions et des articles, AVANT de lancer la recherche.

    L'objectif est d'éviter la mauvaise surprise classique : lancer Apriori sur
    une variable continue transformée en des milliers d'articles uniques.
    """
    transactions = build_transactions(session_id, layout, transaction_col, item_col, columns)
    counts = _item_counts(transactions)
    n = len(transactions)
    sizes = np.array([len(t) for t in transactions], dtype=float)

    top = sorted(counts.items(), key=lambda kv: -kv[1])[:25]
    rare = sum(1 for c in counts.values() if c / n < 0.01)

    warnings = []
    if len(counts) > MAX_ITEMS:
        warnings.append(
            f"{len(counts)} articles distincts, au-delà de la limite de {MAX_ITEMS}. Seuls les "
            f"{MAX_ITEMS} plus fréquents seront retenus. Si ce nombre vient d'une variable "
            "continue transformée en articles, retirez-la : chaque valeur y forme un article unique, "
            "sans aucun support."
        )
    if rare > 0.8 * len(counts):
        warnings.append(
            f"{rare} articles sur {len(counts)} apparaissent dans moins de 1 % des transactions. "
            "Avec un support minimum raisonnable, ils disparaîtront tous ; c'est normal, et c'est "
            "même le but de la méthode."
        )
    if float(np.mean(sizes)) < 2:
        warnings.append(
            f"Les transactions contiennent en moyenne {np.mean(sizes):.1f} article(s). Une règle "
            "relie au moins deux articles : avec des paniers aussi courts, peu de règles apparaîtront."
        )

    return {
        "n_transactions": int(n),
        "n_items": int(len(counts)),
        "mean_items": float(np.mean(sizes)),
        "max_items": int(np.max(sizes)),
        "top_items": [{"item": k, "count": int(v), "support": round(v / n, 4)} for k, v in top],
        "warnings": warnings,
        "suggested_min_support": _suggest_support(n, counts),
        "message_fr": (
            f"{n} transaction(s), {len(counts)} article(s) distinct(s), {np.mean(sizes):.1f} article(s) "
            "par transaction en moyenne. Le support minimum décide de tout : trop haut, on ne trouve "
            "que l'évidence ; trop bas, le calcul explose et sort des coïncidences."
        ),
    }


def _item_counts(transactions) -> dict:
    counts: dict = {}
    for t in transactions:
        for item in t:
            counts[item] = counts.get(item, 0) + 1
    return counts


def _suggest_support(n: int, counts: dict) -> float:
    """Support minimum de départ : celui qui garde une trentaine d'articles.

    Ce n'est pas une valeur optimale (il n'y en a pas), c'est un point de
    départ qui donne un résultat lisible au premier essai.
    """
    supports = sorted((c / n for c in counts.values()), reverse=True)
    if not supports:
        return 0.1
    target = supports[min(29, len(supports) - 1)]
    return float(min(0.5, max(0.01, round(target, 3))))


# ======================================================================
#  Apriori
# ======================================================================

def _frequent_itemsets(transactions, min_support: float, max_size: int):
    """Itemsets fréquents par niveaux (principe d'Apriori).

    Le principe est simple et c'est ce qui rend l'algorithme praticable : si un
    ensemble d'articles est fréquent, tous ses sous-ensembles le sont aussi.
    On ne construit donc les candidats de taille k qu'à partir des itemsets
    fréquents de taille k-1.
    """
    n = len(transactions)
    threshold = min_support * n

    counts = _item_counts(transactions)
    # On plafonne le vocabulaire aux articles les plus fréquents : c'est ce qui
    # borne réellement le coût, la suite étant combinatoire dans ce vocabulaire.
    kept = sorted(counts.items(), key=lambda kv: -kv[1])[:MAX_ITEMS]
    level = {frozenset([item]): count for item, count in kept if count >= threshold}

    if not level:
        return {}, 0

    all_frequent = dict(level)
    candidates_seen = len(level)

    for size in range(2, max_size + 1):
        previous = list(level.keys())
        if len(previous) < 2:
            break

        candidates = set()
        for a, b in combinations(previous, 2):
            union = a | b
            if len(union) != size:
                continue
            # Élagage : tout sous-ensemble de taille size-1 doit être fréquent.
            if all(frozenset(sub) in level for sub in combinations(union, size - 1)):
                candidates.add(union)

        candidates_seen += len(candidates)
        if candidates_seen > MAX_CANDIDATES:
            raise HTTPException(
                status_code=400,
                detail=f"La recherche a dépassé {MAX_CANDIDATES} combinaisons candidates. Le support "
                       "minimum est trop bas pour ces données : remontez-le, ou réduisez la taille "
                       "maximale des combinaisons.",
            )
        if not candidates:
            break

        level = {}
        for candidate in candidates:
            count = sum(1 for t in transactions if candidate <= t)
            if count >= threshold:
                level[candidate] = count
        if not level:
            break
        all_frequent.update(level)

    return all_frequent, candidates_seen


def mine_rules(session_id: str, layout: str, min_support: float = 0.05, min_confidence: float = 0.5,
               min_lift: float = 1.0, max_size: int = 3,
               transaction_col: str | None = None, item_col: str | None = None,
               columns: list[str] | None = None) -> dict:
    if not (0.001 <= min_support <= 0.9):
        raise HTTPException(status_code=400,
                            detail="Le support minimum doit rester entre 0,1 % et 90 %.")
    if not (0.0 < min_confidence <= 1.0):
        raise HTTPException(status_code=400,
                            detail="La confiance minimale doit être comprise entre 0 et 1.")
    if not (2 <= max_size <= MAX_ITEMSET_SIZE):
        raise HTTPException(status_code=400,
                            detail=f"La taille maximale des combinaisons doit être entre 2 et {MAX_ITEMSET_SIZE}.")

    transactions = build_transactions(session_id, layout, transaction_col, item_col, columns)
    n = len(transactions)

    frequent, candidates_seen = _frequent_itemsets(transactions, min_support, max_size)
    if not frequent:
        raise HTTPException(
            status_code=400,
            detail=f"Aucun article n'atteint le support minimum de {100 * min_support:.1f} %. "
                   "Baissez-le : sur des données très dispersées, un seuil de quelques pour cent "
                   "est souvent nécessaire.",
        )

    support = {items: count / n for items, count in frequent.items()}

    rules = []
    for items, items_support in support.items():
        if len(items) < 2:
            continue
        for size in range(1, len(items)):
            for antecedent in combinations(sorted(items), size):
                ante = frozenset(antecedent)
                cons = items - ante
                ante_support = support.get(ante)
                cons_support = support.get(cons)
                if not ante_support or not cons_support:
                    continue
                confidence = items_support / ante_support
                if confidence < min_confidence:
                    continue
                lift = confidence / cons_support
                if lift < min_lift:
                    continue
                leverage = items_support - ante_support * cons_support
                conviction = (float("inf") if confidence >= 1.0
                              else (1 - cons_support) / (1 - confidence))
                rules.append({
                    "antecedent": sorted(ante),
                    "consequent": sorted(cons),
                    "support": float(items_support),
                    "confidence": float(confidence),
                    "lift": float(lift),
                    "leverage": float(leverage),
                    "conviction": None if not np.isfinite(conviction) else float(conviction),
                    "count": int(frequent[items]),
                    "reading_fr": _rule_reading(sorted(ante), sorted(cons), items_support, confidence, lift),
                })

    rules.sort(key=lambda r: (-r["lift"], -r["confidence"]))
    truncated = len(rules) > MAX_RULES
    rules = rules[:MAX_RULES]

    itemsets = [
        {"items": sorted(items), "size": len(items), "support": float(s), "count": int(frequent[items])}
        for items, s in sorted(support.items(), key=lambda kv: -kv[1])
        if len(items) >= 1
    ][:200]

    result = {
        "run_id": str(uuid.uuid4()),
        "kind": "association",
        "layout": layout,
        "n_transactions": int(n),
        "n_itemsets": int(len(support)),
        "n_rules": int(len(rules)),
        "truncated": truncated,
        "params": {
            "min_support": min_support,
            "min_confidence": min_confidence,
            "min_lift": min_lift,
            "max_size": max_size,
        },
        "itemsets": itemsets,
        "rules": rules,
        "size_distribution": _size_distribution(support),
        "created_at": datetime.now(timezone.utc).isoformat(),
        "message_fr": _rules_message(len(rules), len(support), n, min_support, truncated),
        "note_fr": (
            "Le LIFT est la mesure qui compte. Une confiance élevée peut n'être qu'un effet de "
            "fréquence : si un article figure dans 90 % des transactions, presque toutes les règles "
            "qui le concluent auront 90 % de confiance sans rien apprendre. Le lift corrige cela en "
            "comparant la confiance à ce que donnerait le hasard : au-dessus de 1, les articles "
            "apparaissent ensemble plus souvent que s'ils étaient indépendants ; à 1, ils sont "
            "indépendants ; en dessous, ils s'excluent plutôt."
        ),
        "causality_note_fr": (
            "Une règle d'association n'établit aucune causalité et n'a pas de sens de lecture "
            "privilégié : « A vers B » et « B vers A » décrivent la même cooccurrence, avec des "
            "confiances différentes. Le lift, lui, est identique dans les deux sens."
        ),
    }
    set_value(session_id, "association_result", result)
    return result


def _size_distribution(support: dict) -> list[dict]:
    counts: dict = {}
    for items in support:
        counts[len(items)] = counts.get(len(items), 0) + 1
    return [{"size": k, "count": v} for k, v in sorted(counts.items())]


def _pct(value: float, digits: int = 1) -> str:
    """Pourcentage arrondi au demi supérieur.

    Python arrondit au pair le plus proche (18,25 devient 18,2), le navigateur
    arrondit au supérieur (18,3). Sans cette fonction, le même support
    s'afficherait différemment dans la phrase et dans le tableau, côte à côte
    sur le même écran.
    """
    from decimal import ROUND_HALF_UP, Decimal
    quantum = Decimal(1).scaleb(-digits)
    return str(Decimal(100 * value).quantize(quantum, rounding=ROUND_HALF_UP))


def _rule_reading(ante: list[str], cons: list[str], support: float, confidence: float, lift: float) -> str:
    left = " et ".join(ante)
    right = " et ".join(cons)
    base = (f"Dans {_pct(support)} % des transactions on trouve « {left} » avec « {right} ». "
            f"Quand « {left} » est présent, « {right} » l'est aussi {_pct(confidence, 0)} % du temps")
    if lift >= 1.05:
        return base + f", soit {lift:.2f} fois plus souvent que si les deux étaient indépendants."
    if lift <= 0.95:
        return base + f", soit moins souvent que le hasard ne le voudrait (lift = {lift:.2f})."
    return base + ", ce qui correspond à peu près au hasard : la règle n'apprend rien."


def _rules_message(n_rules: int, n_itemsets: int, n: int, min_support: float, truncated: bool) -> str:
    parts = [f"{n_itemsets} combinaison(s) fréquente(s) et {n_rules} règle(s) retenue(s) sur "
             f"{n} transaction(s), au seuil de support de {100 * min_support:.1f} %."]
    if n_rules == 0:
        parts.append("Aucune règle ne franchit les seuils demandés. Baissez la confiance minimale "
                     "avant de toucher au support : c'est elle qui filtre le plus fort.")
    elif truncated:
        parts.append(f"Seules les {MAX_RULES} meilleures règles (par lift) sont affichées. Remontez "
                     "les seuils pour obtenir une liste que l'on peut réellement lire.")
    if n < 100:
        parts.append(f"Attention, {n} transactions seulement : sur si peu de cas, une règle peut "
                     "reposer sur une poignée de coïncidences.")
    return " ".join(parts)


# ======================================================================
#  Mémoire de session
# ======================================================================

def get_result(session_id: str) -> dict | None:
    return get_value(session_id, "association_result")


def export_rules(session_id: str) -> pd.DataFrame:
    result = get_result(session_id)
    if not result or not result.get("rules"):
        raise HTTPException(status_code=400,
                            detail="Aucune règle à exporter : lancez d'abord une recherche.")
    rows = []
    for r in result["rules"]:
        rows.append({
            "si": " et ".join(r["antecedent"]),
            "alors": " et ".join(r["consequent"]),
            "support": round(r["support"], 5),
            "confiance": round(r["confidence"], 5),
            "lift": round(r["lift"], 5),
            "leverage": round(r["leverage"], 5),
            "conviction": None if r["conviction"] is None else round(r["conviction"], 5),
            "transactions": r["count"],
        })
    return pd.DataFrame(rows)
