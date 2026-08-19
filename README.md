# ISSEA · Data Management — React Edition

Réécriture React + FastAPI de la plateforme d'analyse statistique de l'ISSEA (Institut Sous-Régional de Statistique et d'Économie Appliquée) — anciennement une application Dash.

## Présentation

ISSEA Data Management est une plateforme d'analyse statistique **no-code**, dans l'esprit de SPSS : importer un jeu de données et obtenir n'importe quel résultat — nettoyage, visualisation, tests, modèles — en quelques clics, sans écrire une ligne de code.

Elle s'adresse en priorité aux **étudiants et chercheurs en data science** de l'ISSEA, ainsi qu'aux enseignants et professionnels souhaitant produire des analyses fiables sans jongler entre plusieurs outils.

Le projet ne se limite pas à exécuter des calculs statistiques : chaque résultat important est destiné à être accompagné d'une **interprétation en langage naturel**, générée par un assistant IA intégré. L'objectif est de transformer des données en compréhension, pas seulement en tableaux et graphiques — de l'import du fichier jusqu'à l'interprétation finale, sans quitter l'application.

> Documentation complète de la vision produit : [`001_Product_Vision.md`](./001_Product_Vision.md) · principes d'expérience utilisateur : [`002_UX_Principles.md`](./002_UX_Principles.md)

- **Frontend** : React 18 + Vite + Tailwind CSS + Framer Motion + Recharts
- **Backend** : FastAPI qui wrappe les utilitaires Python existants (`data_utils.py`, `stats_utils.py`, `plot_utils.py`) — aucune logique statistique n'a été réécrite lors du passage depuis Dash.
- **Analyse factorielle** (ACP / AFC / ACM) : bibliothèque [`prince`](https://pypi.org/project/prince/) ; indice KMO et test de Bartlett via [`factor_analyzer`](https://pypi.org/project/factor-analyzer/) ; regroupement de modalités via `scikit-learn` (k-means, déjà présent).

## Démarrage rapide

### Backend (port 8000)

```bash
cd backend
python -m venv venv
source venv/bin/activate          # Windows : venv\Scripts\activate
pip install -r requirements.txt
cd ..
uvicorn backend.main:app --reload --port 8000
```

Health check : http://localhost:8000/api/health
Docs auto (Swagger) : http://localhost:8000/docs

### Frontend (port 5173)

```bash
npm install
cp .env.example .env              # personnalisable si le backend tourne ailleurs
npm run dev
```

Puis http://localhost:5173

### Build de production

```bash
npm run build                     # génère dist/
npm run preview                   # prévisualise sur :4173
```

## Architecture

```
issea-data-app/
├── backend/
│   ├── main.py                    # FastAPI app + CORS
│   ├── session_store.py           # Stockage en mémoire (TTL 4h) — remplace flask-caching
│   ├── serialization.py           # numpy/pandas → JSON safe
│   ├── __init__.py
│   ├── constants.py
│   ├── preprocessing.py
│   ├── requirements.txt
│   ├── ml_registry.py             # 🔶 Modélisation — catalogue des modèles (id, hypothèses, hyperparamètres, préréglages)
│   ├── ml_utils.py                # 🔶 Modélisation — split verrouillé, pipeline sklearn, entraînement, diagnostics, prédiction, rapport
│   ├── ml_anova.py                # 🔶 Modélisation — moteur ANOVA/ANCOVA (M1bis) : statsmodels + pingouin, écran & endpoints dédiés
│   ├── ml_effects.py              # 🔶 Modélisation — étape 7 : importance par permutation, PDP, valeurs de Shapley (SHAP)
│   ├── routes/
│   │   ├── data_processing.py     # endpoints REST — Traitement
│   │   ├── univariate.py
│   │   ├── bivariate.py
│   │   ├── multivariate.py        # ACP · AFC · ACM + adéquation + export
│   │   ├── ai.py                  # interprétation LLM (univariée/bivariée/multivariée)
│   │   └── modeling.py            # 🔶 à brancher dans main.py — préfixe /api/modeling (voir section dédiée)
│   └── utils/                     # data_utils / stats_utils / plot_utils (réutilisés tels quels)
│       └── stats_utils.py         # + fonctions ACP/AFC/ACM, adéquation, Cronbach, regroupement de modalités
│
├── src/
│   ├── main.jsx · App.jsx · index.css
│   ├── context/
│   │   ├── ThemeContext.jsx       # clair / sombre, variables CSS, persistance localStorage
│   │   └── DataContext.jsx        # session_id + summary + columns partagés entre sections
│   ├── lib/api.js                 # wrapper fetch pour tous les endpoints (dont la section `modeling`)
│   ├── components/
│   │   ├── Navbar, Hero, Modules, Stats, Features, CTA, Footer   # site vitrine (accueil)
│   │   ├── AppLayout.jsx, AppTopbar.jsx, Sidebar.jsx, PageShell.jsx  # coquille de l'app (sidebar repliable + navbar de sections)
│   │   ├── nav.js                 # mapping pages ↔ sections (2 niveaux de navigation)
│   │   ├── ui.jsx                 # primitives : Button, Card, Badge, Skeleton, Tooltip, Tabs, Modal, Toast…
│   │   ├── data-processing/       # 11 composants (Traitement, restylé)
│   │   ├── univariate/            # Sidebar, AnalysisSummary, charts, Comparator, VariableCard, VariablePicker…
│   │   ├── bivariate/             # Sidebar, AnalysisCard, charts, CorrelationMatrixSection, PairPicker…
│   │   ├── multivariate/          # ✅ page assemblée (voir section dédiée)
│   │   │   └── charts/
│   │   │       ├── ScreePlot.jsx          # ✅ tracé d'effondrement (ACP/AFC/ACM)
│   │   │       ├── Cos2Quality.jsx        # ✅ qualité de représentation (barres cos²)
│   │   │       └── CorrelationCircle.jsx  # ✅ cercle de corrélation (ACP)
│   │   ├── modeling/               # 🔶 Régression fonctionnelle (voir section dédiée)
│   │   │   ├── StepNav.jsx · SetupStep.jsx · ModelPicker.jsx (+ HypothesesCard)
│   │   │   ├── PrechecksPanel.jsx · TrainPanel.jsx · DiagnosticsPanel.jsx
│   │   │   └── PredictPanel.jsx · ExportPanel.jsx
│   │   └── shared/
│   │       └── InterpretationCard.jsx     # ⏳ généralisation prévue de univariate/Interpretation.jsx
│   └── pages/
│       ├── Home.jsx               # ✅ restylé
│       ├── DataProcessing.jsx     # ✅ restylé
│       ├── Univariate.jsx         # 🔶 fonctionnel — restylage visuel en cours
│       ├── Bivariate.jsx          # 🔶 fonctionnel — restylage visuel en cours (patron de page de référence)
│       ├── Multivariate.jsx       # 🔶 fonctionnel — 3 méthodes branchées, quelques graphiques restent à livrer
│       └── Modeling.jsx           # 🔶 module Régression fonctionnel de bout en bout ; 3 autres modules à venir
```

## Workflow de la page Traitement (10 étapes)

1. **Import** — CSV ou XLSX, jusqu'à 100 Mo. Détection automatique de séparateurs et encodages.
2. **Aperçu & Doublons** — métriques clés, répartition des types, missing par colonne, inspection et suppression des doublons.
3. **Colonnes** — renommer / supprimer.
4. **Types** *(nouveau)* — conversion forcée : `to_numeric` · `to_datetime` (avec format) · `to_category` · `to_string` · `to_boolean` (avec valeurs truthy personnalisables).
5. **Catégorielles** — distribution top 20, table d'effectifs, recodage de modalités.
6. **Discrétisation** — cinq méthodes : largeur égale · fréquence égale · quantiles · Natural Breaks (Jenks) · manuel.
7. **Manquants** — heatmap + imputation globale/colonne : mean · median · mode · constante · KNN.
8. **Outliers** *(nouveau)* — détection : IQR · Z-score · Isolation Forest. Traitement : winsorization · NaN · suppression.
9. **Préparation** *(nouveau)* — normalisation (Z-score · Min-Max · Robust) et encodage (Label · One-Hot · Ordinal avec éditeur d'ordre). **Facultatif** : si rien n'est fait, les modules aval (ACP, modélisation) généreront automatiquement une version « prête pour l'analyse » et le signaleront à l'utilisateur.
10. **Export** — CSV ou XLSX, puis enchaînement vers le module suivant.

### Pipeline « analysis-ready »

Un endpoint dédié `GET /api/data/analysis-ready/{sid}` produit à la demande une version
totalement exploitable par la modélisation :

- **Variables déjà transformées par l'utilisateur** : préservées telles quelles, tracées dans `transform_log`.
- **Autres variables** : auto-complétées (Z-score par défaut + Label Encoding par défaut).
- Les métadonnées retournées listent clairement ce qui est « user-applied » vs « auto-applied ».
  Les modules aval doivent afficher un bandeau d'information quand des transformations automatiques ont été appliquées.
- **Non utilisé par l'ACP** : l'ACP a besoin des colonnes choisies par l'utilisateur avec SON PROPRE
  paramètre de mise à l'échelle (réduite ou non) — ce pipeline reste réservé à la Modélisation.

## Module Analyse multivariée — ACP · AFC · ACM

Backend complet (`backend/routes/multivariate.py`, préfixe `/api/multivariate`) :

| Méthode | Adéquation | Analyse complète | Export |
|---|---|---|---|
| **ACP** | `POST /pca/adequacy` — KMO (global + par variable) + test de Bartlett | `POST /pca/run` — variance par axe, loadings, coordonnées individus, contributions, cos² | `POST /pca/export` |
| **AFC** | `POST /ca/adequacy` — test du χ² d'indépendance | `POST /ca/run` — inertie par axe, coordonnées/contributions/cos² lignes et colonnes | `POST /ca/export` |
| **ACM** | `POST /mca/adequacy` — modalités par variable, alertes | `POST /mca/run` — valeurs propres (brutes + Benzécri), coordonnées, **alpha de Cronbach par axe** | `POST /mca/export` |

Options facultatives et rétrocompatibles sur `/pca/run` et `/mca/run` :

- **`color_by`** *(ACP)* : nom d'une variable catégorielle existante ; chaque individu renvoyé porte alors un champ `group`, pour colorer le nuage de points et tracer une ellipse par groupe (usage **descriptif**, pas du clustering).
- **`n_clusters`** *(AFC via `/ca/run`, ACM via `/mca/run`)* : regroupe par **k-means** les **modalités** (pas les individus) selon leurs coordonnées factorielles, pour faire émerger des profils. Chaque modalité renvoyée porte alors un champ `cluster`.

### Où s'arrête le périmètre de ce module (vs Modélisation)

- ✅ **Dans ce module** : regrouper les **modalités** qui se ressemblent après une AFC/ACM (profils), colorer les individus selon une variable catégorielle **déjà existante**.
- ⛔ **Hors périmètre, réservé à Modélisation** : segmenter/regrouper les **individus** (k-means, DBSCAN… sur les individus), et tout usage prédictif des résultats factoriels.

### Frontend — état d'avancement

- ✅ Page `Multivariate.jsx` assemblée et fonctionnelle : sélecteur de méthode (ACP/AFC/ACM), sélection des variables, adéquation, résultats, export.
- ✅ Livrés : `ScreePlot.jsx`, `Cos2Quality.jsx`, `CorrelationCircle.jsx` (composants Recharts/SVG autonomes, `src/components/multivariate/charts/`).
- ⏳ Restent à livrer : nuage d'individus coloré + ellipses (ACP/ACM), tableau de contingence + profils ligne/colonne (AFC), biplot et nuage de modalités avec regroupement k-means (AFC/ACM), variables supplémentaires (ACP, différé).
- Plan détaillé et contrat d'API à jour : voir [`018_Multivariate_Master_Plan.md`](./018_Multivariate_Master_Plan.md) (fait foi sur `016`/`017`, dont certaines hypothèses de départ ont été corrigées après audit du code réel).

## Module Modélisation — régression, classification, non supervisé

30+ modèles, pilotés par **un seul registre** plutôt que par 30 pages : `backend/ml_registry.py` liste chaque modèle (id, hypothèses en français, hyperparamètres, préréglages Rapide/Équilibré/Précis), et le frontend (`src/pages/Modeling.jsx`) se construit entièrement à partir de `GET /api/modeling/registry`.

**Navigation à deux niveaux :** une barre d'onglets horizontale pour les 4 modules (Régression · Classification · Non supervisé · Modèles spécialisés), puis dans chaque module une barre verticale de **8 étapes** cliquables librement (jamais de wizard bloquant) : Données & variables → Choix du modèle → Vérifications préalables → Paramètres & entraînement → Diagnostics → Amélioration → Effets & interprétation → Prédiction & export.

**Garde-fous méthodologiques (non négociables) :**
- Le jeu de **test est mis de côté dès l'étape 1** et reste invisible tant que l'utilisateur ne clique pas explicitement sur « Évaluer sur le jeu de test » — action irréversible qui « fige » le modèle.
- Une **baseline simple** (régression linéaire) est entraînée automatiquement à chaque run, pour comparaison.
- Standardisation/encodage effectués **dans un pipeline scikit-learn**, jamais avant la séparation train/test (anti-fuite de données).
- Toutes les métriques de validation viennent d'une **validation croisée sur le train uniquement**.
- **Aucune carte d'interprétation IA sur cette page** (règle produit).

### État d'avancement

| Module | Sous-modules | État |
|---|---|---|
| **Régression** | Continue (linéaire, Ridge, Lasso, Elastic Net, polynomiale, arbre, Random Forest, Gradient Boosting, XGBoost, SVR, MLP) | ✅ **Fonctionnel de bout en bout** — les 8 étapes, prédiction et export de rapport inclus |
| **Régression** | ANOVA / ANCOVA (plan à n facteurs, indépendant · répété · mixte 1×1) | ✅ **Backend fonctionnel** (M1bis, 027) — design, entraînement, diagnostics, post-hoc ; frontend à câbler |
| **Régression** | Comptage · Positive asymétrique · Censurée/tronquée (Tobit, Heckman) | ⏳ Comptage & positive asymétrique : backend livré (M4) ; frontend à câbler |
| **Classification** | Binaire (logistique, LDA, naïve Bayes, KNN, arbre, Random Forest, Gradient Boosting, XGBoost, SVM) · Multinomiale (logit multinomial) · Ordinale (logit ordonné) | ✅ **Backend fonctionnel de bout en bout** — entraînement, diagnostics, prédiction et rapport ; frontend à câbler |
#### Effets & interprétation avancés (M6)

Ajoutée par le prompt `026`, la logique vit dans `backend/ml_effects.py` (endpoint `POST /api/modeling/effects`, aucun ajout à `ml_utils.py` hormis le branchement au rapport). Trois analyses, toutes affichées sur l'**étape 7** :

- **Importance par permutation** : on mélange une variable et on mesure de combien la performance se dégrade. Calcul sur un **pli de validation dédié** (refait à part) pour les modèles sklearn ; sur le jeu d'entraînement complet, avec avertissement affiché, pour les modèles économétriques (Poisson, Gamma…). **Jamais** sur le jeu de test. Les indicatrices d'une même variable catégorielle sont permutées ensemble, si bien que le résultat est regroupé par variable d'origine.
- **Dépendance partielle (PDP)** : montre comment la prédiction moyenne du modèle évolue quand on fait varier une variable (ou deux, en carte de chaleur), les autres étant maintenues telles quelles. C'est une lecture du **modèle**, pas des données.
- **Valeurs de Shapley (SHAP)** : contribution de chaque variable à chaque prédiction (importance globale + nuage « beeswarm »). `TreeExplainer` pour les modèles à base d'arbres, `LinearExplainer` pour les modèles linéaires/logistiques ; pour les autres modèles, l'application le signale poliment plutôt que d'imposer un calcul lent et approximatif. Contributions regroupées par variable d'origine (somme sur les indicatrices).

Deux garde-fous sont rappelés en permanence dans l'interface et repris dans le rapport : ces mesures disent **quelles variables aident à prédire**, pas le **sens** ni la **force** d'un effet, et **association n'est pas causalité**. Les résultats sont mis en cache par modèle et intégrés au rapport HTML **uniquement s'ils ont été calculés** (aucun calcul déclenché à l'export).
| **Non supervisé** | Clustering · Détection d'anomalies | ⏳ À venir |
| **Spécialisés** | Survie · Règles d'association | ⏳ À venir |

- **Backend** : `backend/ml_registry.py` (catalogue), `backend/ml_utils.py` (split verrouillé, pipeline, entraînement, diagnostics, prédiction, rapport HTML), `backend/ml_classification.py` (toute la logique de classification M2/M3), `backend/routes/modeling.py` (routeur `/api/modeling`, **à brancher dans `main.py`**).
- **Frontend** : `src/pages/Modeling.jsx` + composants génériques réutilisables dans `src/components/modeling/` (`StepNav`, `SetupStep`, `ModelPicker`, `PrechecksPanel`, `TrainPanel`, `DiagnosticsPanel`, `PredictPanel`, `ExportPanel`).
- Plan détaillé et contrat d'API : voir [`019_Modeling_Master_Plan.md`](./019_Modeling_Master_Plan.md), qui référence les prompts d'exécution `020` à `026`.

#### Classification (M2 binaire + M3 multinomial/ordinal)

Ajoutée par les prompts `022` et `023`, toute la logique vit dans `backend/ml_classification.py` (aiguillé automatiquement depuis `ml_utils.py` dès que le modèle est de type classification). Points clés :

- **Sous-modules** : *Binaire* (2 modalités), *Multinomiale* (3+ non ordonnées), *Ordinale* (3+ ordonnées). Le sous-module et, pour l'ordinale, l'**ordre des modalités** se fixent à l'étape 1 (`POST /api/modeling/setup`, champs `submodule` et `class_order`).
- **Validation croisée stratifiée** ; l'accuracy n'est **jamais** montrée seule. Métriques binaires ordonnées AUC · AUC-PR · F1 · balanced accuracy · accuracy · Brier · log-loss ; multiclasses F1 macro · balanced accuracy · log-loss · accuracy.
- **Résumés économétriques** : logistique → odds ratios + IC 95 % + pseudo-R² de McFadden ; logit multinomial → RRR par équation (vs la **catégorie de référence**, toujours rappelée), LR, AIC/BIC ; logit ordonné → odds ratios cumulés + seuils.
- **Effets marginaux** (`POST /marginal-effects`, `at = average|mean`) pour le multinomial et l'ordonné, avec contrôle de cohérence (somme ≈ 0 par variable).
- **Tests de robustesse** : IIA de Hausman pour le multinomial (`POST /iia-test`, à lancer modalité par modalité) ; **test de Brant** des cotes proportionnelles pour l'ordonné (`POST /brant-test`).
- **Seuil de décision** binaire réglable (`POST /set-threshold`) — uniquement sur la validation ; verrouillé dès que le modèle est figé (« on ne règle jamais le seuil après avoir vu le test »).
- **Hiérarchie anti-déséquilibre** intégrée aux contrôles préalables : 1) régler le seuil, 2) passer la pondération des classes à « équilibré », 3) rééchantillonnage (SMOTE) en dernier recours, non fourni ici.
- **Dépendances** : `statsmodels` (Logit, MNLogit, OrderedModel) et `xgboost` en plus de `scikit-learn`. Chaque modèle affiche dans le registre ses **hypothèses, conditions d'application et limites** en français.

#### ANOVA / ANCOVA (M1bis — plan à n facteurs)

Ajouté par le prompt `027`, ce sous-module de **Régression** couvre le cas
général de l'analyse de variance (le test à un facteur reste sur la page
Bivariée, inchangé). Toute la logique vit dans `backend/ml_anova.py` ; les
endpoints sont dans `backend/routes/modeling_anova.py` (préfixe
`/api/modeling/anova`, routeur autonome qui ne modifie pas `routes/modeling.py`).

- **L'étudiant compose son plan** (jusqu'à 5 facteurs) et le moteur choisit
  automatiquement la bonne méthode :
  - *facteurs indépendants (+ covariable[s])* → `statsmodels` OLS + `anova_lm`
    (**type II** si le plan est équilibré, **type III** sinon, signalé) ;
  - *facteurs à mesure répétée* → `pingouin.rm_anova` avec epsilon de
    **Greenhouse-Geisser** et p corrigée, plus test de **sphéricité** (Mauchly) ;
  - *plan mixte 1 indépendant × 1 répété* → `pingouin.mixed_anova`.
- **ANCOVA** : le test d'**homogénéité des pentes** (interaction facteur ×
  covariable) est rapporté **avant** le tableau principal, avec un verdict
  honnête (pentes communes → ANCOVA appropriée ; pentes différentes → signalé
  comme limite d'interprétation, jamais caché).
- **Périmètre honnête** : toute composition hors périmètre (ex. 2 indépendants
  + 1 répété, ou répété + covariable) renvoie `available: false` + un message
  précis expliquant *pourquoi*, dans l'esprit des entrées Tobit/Heckman —
  jamais de calcul bancal, jamais de plantage.
- **Endpoints** : `POST /api/modeling/anova/design` (compose et valide le plan,
  effectifs par cellule, avertissement sous 5 obs/cellule) · `/train` (tableau
  ANOVA : source, ddl, F, p, η² partiel/généralisé, + moyennes par cellule avec
  IC et données du graphique d'interaction) · `/diagnostics` (Levene, Shapiro
  global et par cellule, sphéricité, résidus vs ajustés, QQ-plot) · `/posthoc`
  (Holm-Bonferroni par défaut, Tukey en option sur le cas indépendant équilibré).
- **Dépendance ajoutée** : `pingouin>=0.5` (import paresseux — le cas
  indépendant/ANCOVA fonctionne même sans lui).

## Modules (roadmap)

1. ✅ **Accueil**
2. ✅ **Traitement des données** (10 étapes)
3. 🔶 **Analyse univariée** — fonctionnelle, restylage visuel en cours
4. 🔶 **Analyse bivariée** — fonctionnelle (page de référence du design system), restylage visuel en cours
5. 🔶 **Analyse multivariée** (ACP · AFC · ACM) — **backend complet et testé** ; frontend assemblé, 3 graphiques livrés, quelques composants restants (voir section dédiée ci-dessus)
6. 🔶 **Modélisation** (régression, classification, non supervisé) — **modules Régression et Classification fonctionnels côté backend** ; frontend Classification à câbler ; modules Non supervisé et Spécialisés à construire (voir section dédiée ci-dessus)

## Assistant IA — carte d'interprétation

Une carte d'interprétation automatique, générée en langage naturel, est prévue **uniquement** sur les pages d'analyse descriptive (univariée, bivariée, multivariée) — jamais sur Prétraitement ni sur Modélisation.

- **Frontend** : réceptacle visuel (bouton explicite, états inactif/chargement/résultat/indisponible) intégré page par page pendant la refonte. Le composant `univariate/Interpretation.jsx` existant sera généralisé en `shared/InterpretationCard.jsx` (paramètre `analysisType`) pour être réutilisé par Bivariée et Multivariée.
- **Backend** : endpoint FastAPI + appel à un LLM (fournisseur provider-agnostique — Groq recommandé, Hugging Face/Llama en alternatives, clé API côté backend uniquement), ajouté **après** la refonte frontend, via [`015_Claude_Code_AI_Integration_Prompt.md`](./015_Claude_Code_AI_Integration_Prompt.md).
- Tant que le backend n'est pas branché, la carte affiche « Assistant IA bientôt disponible » — aucun texte d'interprétation n'est inventé côté frontend.

## Direction visuelle

Refonte en cours vers un style **SaaS soigné et modéré** (richesse ~6/10) :

- **Mode clair** inspiré de **Vercel** : neutres chauds, navbar bleu foncé `#17315C`, sidebar bleu `#234B86`.
- **Mode sombre** inspiré de **Linear** : neutres sombres à touche chaude.
- **Accent unique** : bleu `#2563EB` (clair) / `#3B82F6` (sombre) — utilisé avec parcimonie.
- Profondeur modérée, ombres moyennes, glassmorphism subtil (barre supérieure, overlays).
- **Icônes** : Lucide.
- Thème clair/sombre piloté par variables CSS, persistant, clair par défaut.

## Typographie

- **Geist** (repli **Inter**) — interface et corps de texte.
- **JetBrains Mono** — tous les chiffres statistiques et données tabulaires (`font-variant-numeric: tabular-nums`).
- **Aucun serif** — l'ancienne direction éditoriale (Instrument Serif, fond papier chaud, accents vermillon/lime) est définitivement abandonnée.

## Documentation du projet

| Fichier | Contenu |
|---|---|
| `001_Product_Vision.md` | Vision produit, public cible, objectifs |
| `002_UX_Principles.md` | 15 principes UX de référence |
| `013_Claude_Code_Rules.md` | Règles permanentes pour Claude Code (`CLAUDE.md`) |
| `014_Claude_Code_Master_Prompt.md` | Plan de refonte visuelle par phases |
| `015_Claude_Code_AI_Integration_Prompt.md` | Ajout du backend de l'assistant IA (après la refonte) |
| `016_Claude_Code_Multivariate_Backend_Prompt.md` | Cahier des charges backend ACP/AFC/ACM (implémenté) |
| `017_Claude_Code_Multivariate_Frontend_Prompt.md` | Cahier des charges frontend initial — hypothèses partiellement corrigées, voir `018` |
| `018_Multivariate_Master_Plan.md` | **Document de pilotage à jour** : contrat d'API réel, corrections, périmètre clustering, état d'avancement |
| `019_Modeling_Master_Plan.md` | **Document de pilotage à jour** du module Modélisation : vision, registre de modèles, 8 étapes, garde-fous, état d'avancement |
| `020` à `027_Claude_Code_Modeling_*.md` | Cahiers des charges d'exécution par phase (Socle, Régression, Classification binaire, Multinomial/ordinal, Comptage, Comparaison, Effets/SHAP, ANOVA/ANCOVA) |