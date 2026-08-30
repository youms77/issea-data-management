"""
Nuage de mots pondéré par une variable quantitative (analyse bivariée).

Extrait de l'ancien `plot_utils.py`, un module hérité de 3 768 lignes dont
c'était la SEULE fonction encore appelée. Le reste construisait des figures
Plotly côté serveur, avec des polices blanches et une palette Bootstrap en dur,
pour une interface qui n'existe plus : l'application dessine désormais ses
graphiques dans le navigateur.

Effet de bord bienvenu : `plotly` disparaît des dépendances du serveur.
"""

from wordcloud import WordCloud

from backend.i18n import tr

_FR_STOPWORDS = {
    "le","la","les","un","une","des","de","du","d","l","et","ou","a","au","aux",
    "en","dans","sur","sous","par","pour","avec","sans","ce","cet","cette","ces",
    "que","qui","quoi","dont","ne","pas","plus","moins","tres","trop","est","sont",
    "etre","ete","avoir","ai","as","ont","je","tu","il","elle","on","nous","vous",
    "ils","elles","mon","ma","mes","ton","ta","tes","son","sa","ses","leur","leurs",
    "se","si","mais","donc","car","comme","aussi","alors","meme","tout","tous",
    "toute","toutes","y","c","s","n","j","m","t","qu","au","aux","ça","cela",
}

def _wc_color_func(theme):
    """Couleurs dans la famille bleue de l'accent, lisibles selon le thème."""
    import colorsys, random
    def f(word, font_size, position, orientation, random_state=None, **kw):
        h = random.uniform(0.55, 0.66)              # bleus
        s = random.uniform(0.45, 0.70)
        light = 0.35 if theme == "light" else 0.72  # foncé sur clair, clair sur sombre
        r, g, b = colorsys.hls_to_rgb(h, light, s)
        return "rgb(%d,%d,%d)" % (int(r * 255), int(g * 255), int(b * 255))
    return f

def _tokenize_fr(text):
    import re
    tokens = re.findall(r"[a-zàâäéèêëïîôöùûüçœ]+", str(text).lower())
    return [t for t in tokens if len(t) >= 3 and t not in _FR_STOPWORDS]

def create_bivariate_wordcloud(df, text_variable, quant_variable,
                               mode="categorical", estimator="mean",
                               theme="light", max_words=120, min_freq=2):
    """Nuage de mots pondéré par une variable quantitative.

    mode="categorical" : chaque modalité de `text_variable` est un mot,
        dimensionné par la moyenne/médiane de `quant_variable` du groupe.
    mode="text" : le texte libre est découpé en mots ; chaque mot est
        dimensionné par la moyenne/médiane de `quant_variable` sur les lignes
        où il apparaît.

    Renvoie : {image, n_words, value_range, mode, estimator}.
    """
    import pandas as pd
    import numpy as np
    import io, base64

    agg = "median" if estimator == "median" else "mean"

    pair = df[[text_variable, quant_variable]].copy()
    pair[quant_variable] = pd.to_numeric(pair[quant_variable], errors="coerce")
    pair = pair.dropna(subset=[quant_variable])

    weights_raw = {}
    if mode == "text":
        buckets = {}
        for _, row in pair.iterrows():
            val = float(row[quant_variable])
            for tok in set(_tokenize_fr(row[text_variable])):
                buckets.setdefault(tok, []).append(val)
        for tok, vals in buckets.items():
            if len(vals) < min_freq:
                continue
            weights_raw[tok] = float(np.median(vals) if agg == "median" else np.mean(vals))
    else:
        pair[text_variable] = pair[text_variable].astype(str)
        grouped = pair.groupby(text_variable)[quant_variable].agg(agg)
        weights_raw = {str(k): float(v) for k, v in grouped.items()}

    if not weights_raw:
        return {"image": None, "n_words": 0, "value_range": None,
                "mode": mode, "estimator": estimator,
                "message": tr("biv.wordcloud.no_usable_word")}

    # WordCloud exige des poids strictement positifs : on décale en préservant l'ordre.
    vmin = min(weights_raw.values())
    vmax = max(weights_raw.values())
    span = (vmax - vmin) or 1.0
    freqs = {w: ((v - vmin) / span) * 0.99 + 0.01 for w, v in weights_raw.items()}

    wc = WordCloud(
        width=1600, height=800,
        background_color=None, mode="RGBA",   # fond transparent → OK clair ET sombre
        max_words=int(max_words),
        prefer_horizontal=0.9,
        relative_scaling=0.5,
        color_func=_wc_color_func(theme),
    ).generate_from_frequencies(freqs)

    buf = io.BytesIO()
    wc.to_image().save(buf, format="PNG")
    buf.seek(0)
    b64 = base64.b64encode(buf.read()).decode("ascii")

    return {
        "image": "data:image/png;base64," + b64,
        "n_words": len(freqs),
        "value_range": [round(vmin, 3), round(vmax, 3)],
        "mode": mode,
        "estimator": estimator,
    }

