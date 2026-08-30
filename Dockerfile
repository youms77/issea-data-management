# =============================================================================
# ISSEA Data Management, image unique servant le frontend ET l'API
#
# Un seul conteneur, une seule origine : le backend FastAPI sert les fichiers
# compilés du frontend et répond sur /api. Pas de CORS, pas de reverse proxy,
# une seule URL à communiquer. Cible : Hugging Face Spaces, sdk docker.
# =============================================================================

# -----------------------------------------------------------------------------
# Étape 1, frontend. Node ne sert qu'à produire dist/, il ne suit pas en prod.
# -----------------------------------------------------------------------------
FROM node:22-slim AS frontend

WORKDIR /build

# Le verrou n'est PAS copié, et c'est délibéré : celui du dépôt a été produit
# sous Windows, sans les variantes Linux de rollup. Avec lui, `npm ci` comme
# `npm install` échouent sur un runner Ubuntu sur
# « Cannot find module @rollup/rollup-linux-x64-gnu ». Résoudre à neuf coûte
# quelques dizaines de secondes de construction et fonctionne partout.
COPY package.json ./
RUN npm install --no-audit --no-fund

COPY index.html vite.config.js tailwind.config.js postcss.config.js ./
COPY public/ ./public/
COPY src/ ./src/

RUN npm run build

# -----------------------------------------------------------------------------
# Étape 2, dépendances Python. Les compilateurs vivent ICI et ne sont jamais
# copiés dans l'image finale : si une roue manque pour cp312, le paquet se
# construit quand même, sans alourdir ce qui tourne.
# -----------------------------------------------------------------------------
FROM python:3.12-slim AS pydeps

RUN apt-get update \
 && apt-get install -y --no-install-recommends build-essential gfortran \
 && rm -rf /var/lib/apt/lists/*

RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

COPY backend/requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir --upgrade pip \
 && pip install --no-cache-dir -r /tmp/requirements.txt

# -----------------------------------------------------------------------------
# Étape 3, image finale.
# -----------------------------------------------------------------------------
FROM python:3.12-slim

# libgomp1 : OpenMP, exigé à l'exécution par xgboost, catboost et une partie
# de scikit-learn. Absent de python:slim, et son absence ne se voit qu'au
# premier import, donc en pleine requête plutôt qu'à la construction.
RUN apt-get update \
 && apt-get install -y --no-install-recommends libgomp1 \
 && rm -rf /var/lib/apt/lists/*

# Hugging Face Spaces exécute le conteneur sous un utilisateur non privilégié
# d'UID 1000. On le crée explicitement pour que les chemins et les droits
# soient les mêmes ici et là-bas.
RUN useradd -m -u 1000 app

# Le système de fichiers de l'image n'est pas inscriptible par `app` : tout ce
# qui réclame un cache (matplotlib, numba, pip) est renvoyé vers /tmp, seul
# emplacement inscriptible garanti sur Spaces.
ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    HOME=/home/app \
    MPLCONFIGDIR=/tmp/matplotlib \
    NUMBA_CACHE_DIR=/tmp/numba \
    XDG_CACHE_HOME=/tmp/.cache \
    PORT=7860

COPY --from=pydeps /opt/venv /opt/venv

WORKDIR /app

# L'ordre suit la fréquence de changement : le backend bouge plus souvent que
# le frontend compilé, donc il vient en dernier pour préserver le cache.
COPY --from=frontend /build/dist ./dist
COPY backend/ ./backend/

RUN chown -R app:app /app
USER app

EXPOSE 7860

# Vérification interne : l'orchestrateur peut redémarrer le conteneur si
# l'application cesse de répondre, plutôt que de servir des erreurs.
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD python -c "import urllib.request,os,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:'+os.environ.get('PORT','7860')+'/api/health', timeout=4).status==200 else 1)"

# `sh -c` pour que $PORT soit développé : Spaces impose le port par
# l'environnement, et la forme exec seule ne fait aucune substitution.
CMD ["sh", "-c", "exec uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-7860} --workers 1"]
