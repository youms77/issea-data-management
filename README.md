[Version française](README.fr.md)

# ISSEA Data Management

**A no-code statistics platform. Import a dataset, and get from raw file to interpreted model without writing a line of code.**

Built for students, researchers and analysts who know their statistics but should not have to
fight a programming language to apply it. Ten cleaning steps, univariate and bivariate
description, three factor-analysis methods, 44 models across regression, classification,
clustering and specialised families, plus an AI assistant that reads the results back in plain
language. Everything runs in the browser, in French or in English.

<!-- Live demo: add the Google Cloud Run URL here once deployed. -->

```bash
git clone https://github.com/youms77/issea-data-management.git
```

---

## Table of contents

- [What it does](#what-it-does)
- [Try it without your own data](#try-it-without-your-own-data)
- [Quick start](#quick-start)
- [Methodological guardrails](#methodological-guardrails)
- [The AI assistant](#the-ai-assistant)
- [Architecture](#architecture)
- [API surface](#api-surface)
- [Internationalization](#internationalization)
- [Tech stack](#tech-stack)
- [Deployment](#deployment)
- [Project status](#project-status)
- [License](#license)

---

## What it does

| Module | What you get |
|---|---|
| **Processing** | Ten steps, one continuous flow: import (CSV/XLSX, separator and encoding auto-detected), overview and duplicates, column management, forced type conversion, categorical exploration and recoding, discretization (five methods including Jenks natural breaks), missing values (heatmap, imputation, informed deletion), outliers (IQR, Z-score, Isolation Forest), preparation (scaling and encoding), export. |
| **Univariate** | Per-variable description with the right treatment for each type: quantitative (central tendency, dispersion, shape, normality tests), qualitative (frequency tables, distributions), textual (token statistics, word clouds). Histograms, boxplots, and a variable comparator. |
| **Bivariate** | Every pair type handled explicitly: quantitative × quantitative (correlation, regression, normality), quantitative × qualitative (ANOVA, variance equality), qualitative × qualitative (chi-square, association measures). Correlation matrices, weighted word clouds, and Excel export. |
| **Multivariate** | PCA, correspondence analysis (CA) and multiple correspondence analysis (MCA), each with an adequacy check before the analysis runs: KMO and Bartlett for PCA, chi-square independence for CA, modality diagnostics for MCA. Scree plots, correlation circles, cos² quality, Cronbach's alpha per axis, and k-means grouping of modalities. |
| **Modelling** | Four modules driven by a single registry rather than forty screens. **Regression**: continuous (11 models), ANOVA/ANCOVA, count, skewed positive, censored (Tobit, Heckman). **Classification**: binary, multinomial, ordinal. **Unsupervised**: clustering and anomaly detection. **Specialised**: survival analysis and association rules. Eight freely navigable steps per model, from setup to prediction and export. |
| **Guide** | A walkthrough of the whole journey for a first-time user. |

## Try it without your own data

The import screen offers a built-in demo dataset, one click, no file needed. It is also what
the public demonstration runs on.

**IMDb, 5,000 movies.** 5,043 films released between 1916 and 2016: 16 numeric columns,
4 categorical, 8 textual. It asks a question the data actually has to settle, namely what
separates a well-rated film from a profitable one, and it ships close to raw so the cleaning
steps have real work to do: 2,700 missing cells, 45 duplicate rows, heavy-tailed distributions,
and a subtle trap where some budgets are recorded in local currency rather than dollars.

Full dataset card: [`backend/demo/imdb_5000_movies.md`](backend/demo/imdb_5000_movies.md).

Adding another demo dataset means dropping a CSV into `backend/demo/` and adding one entry to
`DEMO_DATASETS` in [`backend/demo_datasets.py`](backend/demo_datasets.py). No frontend change.

## Quick start

Two processes: a FastAPI backend on port 8000, a Vite dev server on port 5173. Vite proxies
`/api` to the backend, so from the browser everything is same-origin and CORS never comes up.

### Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
cd ..
uvicorn backend.main:app --reload --port 8000
```

Health check at `http://localhost:8000/api/health`, interactive API docs at
`http://localhost:8000/docs`.

### Frontend

```bash
npm install
npm run dev
```

Then open `http://localhost:5173`.

### Production build

```bash
npm run build
npm run preview
```

### Configuration

| File | Variable | Purpose |
|---|---|---|
| `.env` | `VITE_API_URL` | Only needed if the backend is not reachable through the Vite proxy. Leave unset for same-origin. |
| `backend/.env` | `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_BASE_URL`, `LLM_TIMEOUT_SECONDS` | AI assistant. See [The AI assistant](#the-ai-assistant). |

Copy `.env.example` and `backend/.env.example` and fill them in. Neither `.env` is tracked.

The Vite proxy target can be overridden with `API_TARGET`, which makes it possible to run a
second stack in parallel against a different backend.

## Methodological guardrails

The platform is opinionated where being unopinionated would let a user produce a confident
wrong answer. These rules are not configurable.

**The test set is set aside at step 1 and stays invisible.** It is only touched when the user
explicitly clicks *evaluate on the test set*, an irreversible action that freezes the model.
Every validation metric shown before that comes from cross-validation on the training set
alone.

**Scaling and encoding happen inside a scikit-learn pipeline**, never before the train/test
split. Data leakage is prevented structurally rather than by discipline.

**A baseline is trained automatically on every run**, so a model's performance is always read
against something.

**Accuracy is never shown alone.** Binary classification reports AUC, AUC-PR, F1, balanced
accuracy, accuracy, Brier score and log loss, in that order. The decision threshold can be
tuned, but only on validation, and it locks the moment the model is frozen: you do not tune a
threshold after seeing the test set.

**Deletion is quoted before it is done.** The missing-values step answers "what would this
cost?" before it answers "do it", because a deletion does not undo.

**Out-of-scope is stated, not approximated.** An ANOVA design the engine cannot handle
correctly returns an explicit explanation of why, instead of a plausible-looking table.

**Effect measures come with their caveats attached.** Permutation importance, partial
dependence and SHAP values say which variables help the model predict. They do not say the
direction or the strength of a real-world effect, and association is not causation. Both
warnings appear in the interface and in the exported report.

**No AI interpretation on the modelling page.** The assistant explains descriptive results. It
does not narrate a model's coefficients.

## The AI assistant

An interpretation card on the univariate, bivariate and multivariate pages turns a table of
statistics into a paragraph of plain language, in the interface language.

It is provider-agnostic: any OpenAI-compatible endpoint works. Groq is the recommended default
(free tier, fast), Hugging Face Inference is a drop-in alternative, and a self-hosted server
works too. The API key lives in `backend/.env` and never reaches the frontend.

```bash
# backend/.env
LLM_PROVIDER=groq          # groq | huggingface | openai_compatible
LLM_API_KEY=...
LLM_MODEL=openai/gpt-oss-120b
```

`LLM_BASE_URL` is only required for `openai_compatible`. Without configuration the card
degrades gracefully: it says the assistant is unavailable rather than inventing text.

Interpretations stream token by token via `POST /api/ai/interpret/stream`.

### Surviving a retired model

Providers retire model identifiers without warning. Groq decommissioned
`llama-3.3-70b-versatile` on 16 August 2026, and the assistant stayed silent until someone
edited a config file by hand. On an unattended public instance that outage would last weeks.

So the client keeps an ordered list of candidates and walks it. When a provider answers that a
model no longer exists, the next one is tried and the visitor sees nothing. Set
`LLM_MODEL_FALLBACKS` to impose your own order; leave it empty and a built-in list per provider
takes over. The switch fires **only** on a model-gone error. A rejected key or an exhausted
quota does not trigger it, because retrying under a different name would only delay the honest
message.

### Quotas on a public instance

On the public demo the assistant runs on the maintainer's own API key, so it is capped:

| Cap | Value | Variable |
|---|---|---|
| Per visitor IP, sliding hour | 30 interpretations | `AI_RATE_PER_IP_HOUR` |
| Whole instance, sliding day | 500 interpretations | `AI_RATE_PER_DAY` |

The instance cap is the real safety net. The per-IP one spreads usage between visitors, but it
is defeatable: behind a hosting proxy the client address is read from `X-Forwarded-For`, which
a determined client can forge. That is a deliberate trade-off, not an oversight, and the
instance cap bounds the spend regardless.

When a cap is reached the assistant says so in the interface language and **every statistical
analysis stays available**, because the platform computes them itself and never asks a language
model for a number. Set `AI_RATE_LIMIT=off` to disable both caps in local development.
Current counters are visible on `GET /api/health`.

## Architecture

```
issea-data-app/
├── backend/
│   ├── main.py                 FastAPI app, CORS, language middleware
│   ├── session_store.py        In-memory session store (4 h TTL)
│   ├── serialization.py        numpy/pandas to JSON-safe structures
│   ├── i18n.py                 Request-scoped language via ContextVar
│   ├── locales/                Bilingual message catalogues, one per domain
│   ├── demo_datasets.py        Demo dataset registry
│   ├── demo/                   The demo CSV and its dataset card
│   ├── preprocessing.py        Deduplication, outliers, scaling, encoding, type conversion
│   ├── ml_registry.py          The model catalogue: 44 entries with assumptions and presets
│   ├── ml_utils.py             Locked split, pipeline, training, diagnostics, HTML report
│   ├── ml_classification.py    Binary, multinomial and ordinal logic
│   ├── ml_anova.py             ANOVA/ANCOVA engine (statsmodels + pingouin)
│   ├── ml_count.py             Poisson, negative binomial, zero-inflated
│   ├── ml_skewed.py            Gamma, inverse Gaussian, log-normal
│   ├── ml_survival.py          Kaplan-Meier, Cox
│   ├── ml_association.py       Association rule mining
│   ├── ml_unsupervised.py      Clustering and anomaly detection
│   ├── ml_effects.py           Permutation importance, PDP, SHAP
│   ├── ml_compare.py           Model comparison
│   ├── ml_jobs.py              Async training jobs with progress and cancellation
│   ├── ai/llm_client.py        Provider-agnostic LLM client
│   ├── routes/                 One router per module
│   └── utils/                  data_utils, stats_utils, wordcloud_utils, cache_utils
│
└── src/
    ├── App.jsx  main.jsx  index.css
    ├── context/                Theme, data session, language
    ├── i18n/                   fr/ and en/ JSON namespaces
    ├── lib/                    api.js, chartTheme, plotly, format, seriesColors
    ├── components/
    │   ├── ui.jsx              Button, Card, Badge, Tabs, Modal, Toast, and friends
    │   ├── charts/             Plotly and Recharts wrappers by module
    │   ├── data-processing/    The ten steps, plus the demo-dataset entry point
    │   ├── univariate/  bivariate/  multivariate/  modeling/
    │   └── shared/
    └── pages/                  Home, DataProcessing, Univariate, Bivariate,
                                Multivariate, Modeling, Guide, About
```

**Session model.** Uploading a dataset creates a server-side session (4-hour TTL) holding the
raw frame, the working frame and a transform log. The browser keeps only the session id in
`localStorage` and rehydrates on load. Nothing is written to disk until the user exports.

**The registry pattern.** `GET /api/modeling/registry` returns every model with its
assumptions, hyperparameters and speed/accuracy presets. The modelling page builds itself from
that response, so adding a model is a backend-only change.

**The analysis-ready pipeline.** `GET /api/data/analysis-ready/{sid}` produces a fully usable
frame on demand: variables the user already transformed are preserved as-is and traced in the
transform log, the rest are auto-completed (Z-score, label encoding). The response labels what
was user-applied and what was auto-applied, and downstream modules surface that distinction.
PCA deliberately does not use it, because PCA needs the user's own scaling choice.

## API surface

All routers are mounted in `backend/main.py`; `http://localhost:8000/docs` is authoritative.

| Prefix | Covers |
|---|---|
| `/api/data` | Upload, demo datasets, summary, columns, types, duplicates, recoding, discretization, missing values, outliers, scaling, encoding, analysis-ready, export |
| `/api/univariate` | Variables, analysis, charts, export |
| `/api/bivariate` | Variables, analysis, charts, correlation matrix, word cloud, export |
| `/api/multivariate` | `pca`, `ca`, `mca`, each with `adequacy`, `run` and `export` |
| `/api/modeling` | Registry, setup, prechecks, training (sync and async), diagnostics, test evaluation, threshold, marginal effects, IIA and Brant tests, effects, comparison, tuning, ANOVA, unsupervised, survival, association, prediction, export |
| `/api/ai` | `interpret` and `interpret/stream` |

## Internationalization

French and English throughout, switchable at runtime with no reload.

The frontend uses `i18next` with one JSON namespace per module under `src/i18n/{fr,en}/`. The
backend carries its own catalogues in `backend/locales/`, one module per functional domain,
each a flat `{"key": {"fr": ..., "en": ...}}` map.

Language travels as an `Accept-Language` header injected once in `src/lib/api.js`, and is read
back by a pure ASGI middleware into a `ContextVar`. That detail matters: Starlette's
`BaseHTTPMiddleware` runs the inner app in a separate anyio task, so a `ContextVar` set there
does not reach the route handler. A pure ASGI middleware runs in the same task, and the value
propagates correctly, including into the threadpool that serves synchronous handlers.

Numbers are formatted against the active locale rather than hard-coded to `fr-FR`.

## Tech stack

**Frontend.** React 18, Vite, Tailwind CSS, Framer Motion, React Router, i18next. Plotly and
Recharts for charts, TanStack Table for grids, Lucide for icons.

**Backend.** FastAPI, pandas, NumPy, SciPy, scikit-learn, statsmodels, pingouin, XGBoost,
CatBoost, SHAP, prince (PCA/CA/MCA), factor-analyzer (KMO, Bartlett), mapclassify (Jenks),
wordcloud, openpyxl.

**Design.** Light mode drawing on Vercel's warm neutrals, dark mode on Linear's. A single blue
accent used sparingly. Geist for the interface, JetBrains Mono for every statistic, with
tabular figures so columns of numbers line up.

## Deployment

One container serves both the compiled frontend and the API on the same origin: no CORS, no
reverse proxy, one URL. `backend/main.py` mounts `dist/` **only if the directory exists**, so
local development is untouched; when it does not, Vite serves the frontend and proxies `/api`.

The image is built by GitHub Actions on every push to `main`
([`.github/workflows/docker.yml`](.github/workflows/docker.yml)) and published to
`ghcr.io/youms77/issea-data-management:latest`. The workflow does not stop at building: it
starts the image, waits for `/api/health`, and fails if the frontend is missing from it.

The [`Dockerfile`](Dockerfile) has three stages. Node compiles the frontend; a Python stage
carrying the compilers installs the dependencies into a virtualenv; the final image receives
only that virtualenv, `dist/` and `backend/`, so neither Node nor a toolchain ships to
production. The npm lockfile is deliberately not copied: it was produced on Windows and lacks
the Linux rollup binaries, which breaks both `npm ci` and `npm install` on a Linux runner.

Hosting is Google Cloud Run, which pulls the image above directly from `ghcr.io` — no
intermediate registry, no rebuild on the host's side. Chosen over Hugging Face Spaces (a Docker
Space requires a paid PRO plan) and over Render or Koyeb (both cap the free tier at 512 MB of
RAM, too little for a stack that loads pandas, scikit-learn, catboost, xgboost, shap and
statsmodels at import time). Scale-to-zero keeps the bill at zero between visits. See
[`deploy/cloudrun/`](deploy/cloudrun/) for the exact procedure, budget alert included.

## Project status

All six modules are functional end to end, backend and frontend. What remains is polish rather
than construction:

- A few multivariate charts are still to be delivered: the individual cloud with confidence
  ellipses, the contingency table with row and column profiles, and the biplot.
- Supplementary variables in PCA are deferred.
- Number formatting is locale-aware in the main paths; a final sweep across every screen is
  pending.

## Author

Joël Youmbi Billong, fourth-year statistical engineering student at ISSEA (Institut
Sous-régional de Statistique et d'Économie Appliquée), Yaoundé.

## License

MIT. See [LICENSE](LICENSE).

The bundled demo dataset is redistributed from a public Kaggle dataset for teaching and
demonstration purposes; see its [dataset card](backend/demo/imdb_5000_movies.md) for
provenance.
