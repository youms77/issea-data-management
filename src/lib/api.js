// Thin wrapper around the FastAPI backend.
// Base URL: empty string by default → same-origin, calls go through the Vite
// proxy (see vite.config.js). Override with VITE_API_URL if the backend runs
// on a different host (e.g. Docker, production behind a different domain).

const API_BASE =
  (import.meta.env && import.meta.env.VITE_API_URL) || ''

// Point d'injection unique du canal de langue : la langue active est posée
// par LanguageContext.jsx via setApiLang(), et ce module « fetch » local
// (qui masque le fetch global dans toute la portée de ce fichier) ajoute
// l'en-tête Accept-Language à CHAQUE appel réseau ci-dessous, sans toucher
// aux ~60 sites d'appel individuels.
let apiLang = 'fr'
export function setApiLang(lang) {
  apiLang = lang === 'en' ? 'en' : 'fr'
}

const nativeFetch = window.fetch.bind(window)
function fetch(input, init = {}) {
  const headers = new Headers(init.headers || {})
  headers.set('Accept-Language', apiLang)
  return nativeFetch(input, { ...init, headers })
}

async function handle(res) {
  if (!res.ok) {
    let msg = `HTTP ${res.status}`
    try {
      const j = await res.json()
      msg = j.detail || j.message || msg
    } catch {}
    throw new Error(msg)
  }
  const ct = res.headers.get('content-type') || ''
  if (ct.includes('application/json')) return res.json()
  return res.blob()
}

async function downloadXlsx(url, body, filename) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`Export échoué (${res.status})`)
  const blob = await res.blob()
  const objectUrl = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = objectUrl
  a.download = `${filename}.xlsx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(objectUrl)
  return true
}

export const api = {
  health: () => fetch(`${API_BASE}/api/health`).then(handle),

  upload: (file, sessionId = null) => {
    const fd = new FormData()
    fd.append('file', file)
    if (sessionId) fd.append('session_id', sessionId)
    return fetch(`${API_BASE}/api/data/upload`, { method: 'POST', body: fd }).then(handle)
  },

  // Jeux de démonstration embarqués. `loadDemo` renvoie exactement la même
  // forme que `upload`, à `demo`/`dataset_id` près : le contexte de données
  // l'ingère sans traitement particulier.
  demoList: () =>
    fetch(`${API_BASE}/api/data/demo-list`).then(handle),

  loadDemo: (datasetId, sid = null) =>
    fetch(`${API_BASE}/api/data/demo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataset_id: datasetId, session_id: sid }),
    }).then(handle),

  summary: (sid) =>
    fetch(`${API_BASE}/api/data/summary/${sid}`).then(handle),

  renameColumn: (sid, oldName, newName) =>
    fetch(`${API_BASE}/api/data/rename-column`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, old_name: oldName, new_name: newName }),
    }).then(handle),

  dropColumns: (sid, columns) =>
    fetch(`${API_BASE}/api/data/drop-columns`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, columns }),
    }).then(handle),

  categorical: (sid, column) =>
    fetch(`${API_BASE}/api/data/categorical/${sid}/${encodeURIComponent(column)}`).then(handle),

  recode: (sid, column, oldValue, newValue) =>
    fetch(`${API_BASE}/api/data/recode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        session_id: sid,
        column,
        old_value: oldValue,
        new_value: newValue,
      }),
    }).then(handle),

  discretize: (sid, payload) =>
    fetch(`${API_BASE}/api/data/discretize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, ...payload }),
    }).then(handle),

  impute: (sid, payload) =>
    fetch(`${API_BASE}/api/data/impute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, ...payload }),
    }).then(handle),

  // Suppression liée aux valeurs manquantes. Sans `commit`, la réponse chiffre
  // seulement ce que la suppression coûterait : rien n'est modifié.
  dropMissing: (sid, payload) =>
    fetch(`${API_BASE}/api/data/drop-missing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, ...payload }),
    }).then(handle),

  missingHeatmap: (sid) =>
    fetch(`${API_BASE}/api/data/missing-heatmap/${sid}`).then(handle),

  // --- Deduplication ---
  duplicatesInspect: (sid, subset = null) =>
    fetch(`${API_BASE}/api/data/duplicates/inspect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, subset }),
    }).then(handle),

  duplicatesRemove: (sid, keep = 'first', subset = null) =>
    fetch(`${API_BASE}/api/data/duplicates/remove`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, keep, subset }),
    }).then(handle),

  // --- Type conversion ---
  convertType: (sid, column, target, extra = {}) =>
    fetch(`${API_BASE}/api/data/convert-type`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, column, target, ...extra }),
    }).then(handle),

  // --- Outliers ---
  outliersDetect: (sid, payload) =>
    fetch(`${API_BASE}/api/data/outliers/detect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, ...payload }),
    }).then(handle),

  outliersTreat: (sid, payload) =>
    fetch(`${API_BASE}/api/data/outliers/treat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, ...payload }),
    }).then(handle),

  // --- Scaling ---
  scale: (sid, columns, method, inPlace = true) =>
    fetch(`${API_BASE}/api/data/scale`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, columns, method, in_place: inPlace }),
    }).then(handle),

  // --- Encoding ---
  encode: (sid, columns, method, extra = {}) =>
    fetch(`${API_BASE}/api/data/encode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        session_id: sid,
        columns,
        method,
        in_place: extra.in_place ?? true,
        ordinal_mapping: extra.ordinal_mapping ?? null,
      }),
    }).then(handle),

  // --- Analysis-ready ---
  analysisReady: (sid, opts = {}) => {
    const params = new URLSearchParams()
    if (opts.scale_default) params.append('scale_default', opts.scale_default)
    if (opts.encode_default) params.append('encode_default', opts.encode_default)
    const qs = params.toString()
    return fetch(`${API_BASE}/api/data/analysis-ready/${sid}${qs ? `?${qs}` : ''}`).then(handle)
  },

  export: async (sid, filename, format) => {
    const res = await fetch(`${API_BASE}/api/data/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, filename, format }),
    })
    if (!res.ok) throw new Error(`Export échoué (${res.status})`)
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${filename}.${format}`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    return true
  },

  // ==============================================================
  //  Univariate analysis
  // ==============================================================

  univariateVariables: (sid) =>
    fetch(`${API_BASE}/api/univariate/variables/${sid}`).then(handle),

  univariateAnalyze: (sid, variables) =>
    fetch(`${API_BASE}/api/univariate/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, variables }),
    }).then(handle),

  univariateChart: (sid, variable, graphType) =>
    fetch(`${API_BASE}/api/univariate/chart`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, variable, graph_type: graphType }),
    }).then(handle),

  univariateExport: async (sid, variables, filename = 'analyse_univariee') => {
    const res = await fetch(`${API_BASE}/api/univariate/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, variables, filename }),
    })
    if (!res.ok) throw new Error(`Export échoué (${res.status})`)
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${filename}.xlsx`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    return true
  },

  // ==============================================================
  //  Bivariate analysis
  // ==============================================================

  bivariateVariables: (sid) =>
    fetch(`${API_BASE}/api/bivariate/variables/${sid}`).then(handle),

  bivariateAnalyze: (sid, x, y, statsOptions = null) =>
    fetch(`${API_BASE}/api/bivariate/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, x, y, stats_options: statsOptions }),
    }).then(handle),

  bivariateChart: (sid, x, y, graphType) =>
    fetch(`${API_BASE}/api/bivariate/chart`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, x, y, graph_type: graphType }),
    }).then(handle),

  bivariateCorrelationMatrix: (sid, variables = null, method = 'pearson') =>
    fetch(`${API_BASE}/api/bivariate/correlation-matrix`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, variables, method }),
    }).then(handle),

  bivariateExport: async (sid, x, y, filename = 'analyse_bivariee') => {
    const res = await fetch(`${API_BASE}/api/bivariate/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, x, y, filename }),
    })
    if (!res.ok) throw new Error(`Export échoué (${res.status})`)
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${filename}.xlsx`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    return true
  },

  bivariateWordcloud: (sid, opts = {}) =>
    fetch(`${API_BASE}/api/bivariate/wordcloud`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sid, ...opts }),
    }).then(handle),

  // ==============================================================
  //  Assistant IA — interprétation (univariée / bivariée / multivariée)
  //  Backend : POST /api/ai/interpret et /api/ai/interpret/stream (015)
  // ==============================================================

  // Appel simple : attend la réponse complète.
  // analysisType: 'univariate' | 'bivariate' | 'multivariate'
  // context: objet léger { variables/statistiques déjà calculées } — jamais
  // le payload brut de l'analyse (pas de chart_data, trop volumineux/inutile).
  interpret: (analysisType, context) =>
    fetch(`${API_BASE}/api/ai/interpret`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ analysis_type: analysisType, context }),
    }).then(handle),

  // Variante streaming : appelle onDelta(texte) au fur et à mesure que le
  // modèle écrit sa réponse (Server-Sent Events). Si le flux échoue avant
  // d'avoir reçu quoi que ce soit, on retombe sur l'appel simple ci-dessus.
  interpretStream: async (analysisType, context, onDelta) => {
    const res = await fetch(`${API_BASE}/api/ai/interpret/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ analysis_type: analysisType, context }),
    })

    if (!res.ok || !res.body) {
      const fallback = await api.interpret(analysisType, context)
      if (fallback?.interpretation) onDelta(fallback.interpretation)
      return
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })

      const events = buffer.split('\n\n')
      buffer = events.pop() ?? '' // dernier segment potentiellement incomplet

      for (const raw of events) {
        const line = raw.trim()
        if (!line.startsWith('data:')) continue
        const payload = line.slice(5).trim()
        if (payload === '[DONE]') return

        let parsed
        try {
          parsed = JSON.parse(payload)
        } catch {
          continue // ligne non-JSON, on l'ignore silencieusement
        }
        if (parsed.error) throw new Error(parsed.error)
        if (parsed.delta) onDelta(parsed.delta)
      }
    }
  },

  // ==============================================================
  //  Multivariate analysis
  // ==============================================================

  multivariateVariables: (sid) =>
  fetch(`${API_BASE}/api/multivariate/variables/${sid}`).then(handle),

// ---- ACP ----
multivariatePcaAdequacy: (sid, columns) =>
  fetch(`${API_BASE}/api/multivariate/pca/adequacy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id: sid, columns }),
  }).then(handle),

multivariatePcaRun: (sid, columns, opts = {}) =>
  fetch(`${API_BASE}/api/multivariate/pca/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      session_id: sid,
      columns,
      n_components: opts.nComponents ?? 'auto',
      scale: opts.scale ?? 'reduced',
      color_by: opts.colorBy ?? null,
    }),
  }).then(handle),

multivariatePcaExport: (sid, columns, opts = {}, filename = 'analyse_acp') =>
  downloadXlsx(`${API_BASE}/api/multivariate/pca/export`, {
    session_id: sid,
    columns,
    n_components: opts.nComponents ?? 'auto',
    scale: opts.scale ?? 'reduced',
    filename,
  }, filename),

// ---- AFC ----
multivariateCaAdequacy: (sid, x, y) =>
  fetch(`${API_BASE}/api/multivariate/ca/adequacy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id: sid, x, y }),
  }).then(handle),

multivariateCaRun: (sid, x, y, opts = {}) =>
  fetch(`${API_BASE}/api/multivariate/ca/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      session_id: sid,
      x,
      y,
      n_clusters: opts.nClusters ?? null,
    }),
  }).then(handle),

multivariateCaExport: (sid, x, y, filename = 'analyse_afc') =>
  downloadXlsx(`${API_BASE}/api/multivariate/ca/export`, {
    session_id: sid,
    x,
    y,
    filename,
  }, filename),

// ---- ACM ----
multivariateMcaAdequacy: (sid, columns) =>
  fetch(`${API_BASE}/api/multivariate/mca/adequacy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id: sid, columns }),
  }).then(handle),

multivariateMcaRun: (sid, columns, opts = {}) =>
  fetch(`${API_BASE}/api/multivariate/mca/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      session_id: sid,
      columns,
      n_components: opts.nComponents ?? 'auto',
      n_clusters: opts.nClusters ?? null,
    }),
  }).then(handle),

multivariateMcaExport: (sid, columns, opts = {}, filename = 'analyse_acm') =>
  downloadXlsx(`${API_BASE}/api/multivariate/mca/export`, {
    session_id: sid,
    columns,
    n_components: opts.nComponents ?? 'auto',
    filename,
  }, filename),

  // ==============================================================
  //  Modélisation — backend /api/modeling (prompts 020/021)
  // ==============================================================

  modeling: {
    // Registre des modèles (le frontend construit toute son interface dessus)
    registry: () =>
      fetch(`${API_BASE}/api/modeling/registry`).then(handle),

    // Étape 1 — préparer les données (split train/test verrouillé côté serveur)
    setup: (sid, payload) =>
      fetch(`${API_BASE}/api/modeling/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sid, ...payload }),
      }).then(handle),

    // Liste des modèles entraînés de la session
    runs: (sid) =>
      fetch(`${API_BASE}/api/modeling/runs?session_id=${encodeURIComponent(sid)}`).then(handle),

    // Étape 3 — contrôles préalables (sur le train uniquement)
    prechecks: (sid, modelId) =>
      fetch(`${API_BASE}/api/modeling/prechecks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sid, model_id: modelId }),
      }).then(handle),

    // Étape 4 — entraînement (métriques de validation croisée + baseline)
    train: (sid, modelId, { preset = null, params = null, cvFolds = 5 } = {}) =>
      fetch(`${API_BASE}/api/modeling/train`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sid,
          model_id: modelId,
          preset,
          params,
          cv_folds: cvFolds,
        }),
      }).then(handle),

      // Étape 4 — capacités du serveur (entraînement annulable disponible ?)
    trainCapabilities: () =>
      fetch(`${API_BASE}/api/modeling/train/capabilities`).then(handle),

    // Étape 4 — estimation approximative de la durée, avant de lancer
    trainEstimate: (sid, modelId, { preset = null, params = null, cvFolds = 5 } = {}) =>
      fetch(`${API_BASE}/api/modeling/train/estimate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sid, model_id: modelId, preset, params, cv_folds: cvFolds }),
      }).then(handle),

    // Étape 4 — entraînement annulable (sous-processus) : démarrage, suivi, annulation
    trainAsyncStart: (sid, modelId, { preset = null, params = null, cvFolds = 5, estimatedSeconds = null } = {}) =>
      fetch(`${API_BASE}/api/modeling/train/async`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sid, model_id: modelId, preset, params,
          cv_folds: cvFolds, estimated_seconds: estimatedSeconds,
        }),
      }).then(handle),

    trainStatus: (jobId) =>
      fetch(`${API_BASE}/api/modeling/train/status/${encodeURIComponent(jobId)}`).then(handle),

    trainCancel: (jobId) =>
      fetch(`${API_BASE}/api/modeling/train/cancel/${encodeURIComponent(jobId)}`, { method: 'POST' }).then(handle),

    // Étape 5 — diagnostics (données prêtes pour Recharts)
    diagnostics: (sid, runId) =>
      fetch(`${API_BASE}/api/modeling/diagnostics`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sid, run_id: runId }),
      }).then(handle),

    // Étape 5 — évaluation finale sur le jeu de test (fige le modèle)
    evaluateTest: (sid, runId) =>
      fetch(`${API_BASE}/api/modeling/evaluate-test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sid, run_id: runId }),
      }).then(handle),

    // ------------------------------------------------------------
    //  Module Non supervisé — partitionnement et détection d'anomalies
    //  Aucun rapport avec le parcours supervisé : pas de configuration
    //  préalable, pas de séparation train/test, pas de modèle figé.
    // ------------------------------------------------------------
    unsupervised: {
      prechecks: (sid, modelId, features) =>
        fetch(`${API_BASE}/api/modeling/unsupervised/prechecks`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_id: sid, model_id: modelId, features }),
        }).then(handle),

      // Courbe du coude + silhouette, pour choisir le nombre de groupes
      suggestK: (sid, features, { modelId = 'uns_kmeans', kMin = 2, kMax = 10 } = {}) =>
        fetch(`${API_BASE}/api/modeling/unsupervised/suggest-k`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_id: sid, features, model_id: modelId, k_min: kMin, k_max: kMax }),
        }).then(handle),

      // Courbe des k-distances, pour choisir le rayon de voisinage de DBSCAN
      kdistance: (sid, features, minSamples = 5) =>
        fetch(`${API_BASE}/api/modeling/unsupervised/kdistance`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_id: sid, features, min_samples: minSamples }),
        }).then(handle),

      fit: (sid, modelId, features, params = null) =>
        fetch(`${API_BASE}/api/modeling/unsupervised/fit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_id: sid, model_id: modelId, features, params }),
        }).then(handle),

      result: (sid) =>
        fetch(`${API_BASE}/api/modeling/unsupervised/result?session_id=${encodeURIComponent(sid)}`).then(handle),

      exportUrl: (sid) =>
        `${API_BASE}/api/modeling/unsupervised/export?session_id=${encodeURIComponent(sid)}`,
    },

    // ------------------------------------------------------------
    //  Module Modèles spécialisés — survie et règles d'association
    // ------------------------------------------------------------
    survival: {
      // Modalités de la variable d'événement (laquelle signale l'événement observé ?)
      eventOptions: (sid, event) =>
        fetch(`${API_BASE}/api/modeling/survival/event-options?session_id=${encodeURIComponent(sid)}`
          + `&event=${encodeURIComponent(event)}`).then(handle),

      kaplanMeier: (sid, { duration, event, eventValue = null, group = null, confidence = 0.95 }) =>
        fetch(`${API_BASE}/api/modeling/survival/kaplan-meier`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            session_id: sid, duration, event, event_value: eventValue, group, confidence,
          }),
        }).then(handle),

      cox: (sid, { duration, event, eventValue = null, covariates = [], confidence = 0.95 }) =>
        fetch(`${API_BASE}/api/modeling/survival/cox`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            session_id: sid, duration, event, event_value: eventValue, covariates, confidence,
          }),
        }).then(handle),

      results: (sid) =>
        fetch(`${API_BASE}/api/modeling/survival/results?session_id=${encodeURIComponent(sid)}`).then(handle),
    },

    association: {
      // Aperçu des transactions AVANT de miner : évite de lancer un calcul absurde
      preview: (sid, payload) =>
        fetch(`${API_BASE}/api/modeling/association/preview`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_id: sid, ...payload }),
        }).then(handle),

      mine: (sid, payload) =>
        fetch(`${API_BASE}/api/modeling/association/mine`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_id: sid, ...payload }),
        }).then(handle),

      result: (sid) =>
        fetch(`${API_BASE}/api/modeling/association/result?session_id=${encodeURIComponent(sid)}`).then(handle),

      exportUrl: (sid) =>
        `${API_BASE}/api/modeling/association/export?session_id=${encodeURIComponent(sid)}`,
    },

    // Étape 6 — comparer une sélection de modèles (tableau aligné + meilleure valeur par métrique)
    compare: (sid, runIds) =>
      fetch(`${API_BASE}/api/modeling/compare`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sid, run_ids: runIds }),
      }).then(handle),

    // Étape 6 — annoncer le coût d'une recherche d'hyperparamètres AVANT de la lancer
    tuneEstimate: (sid, modelId, { search = 'random', nIter = 20, cvFolds = 5, paramSpace = null } = {}) =>
      fetch(`${API_BASE}/api/modeling/tune/estimate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sid, model_id: modelId, search,
          n_iter: nIter, cv_folds: cvFolds, param_space: paramSpace,
        }),
      }).then(handle),

    // Étape 6 — régler les hyperparamètres (crée un nouveau modèle « réglé »)
    tune: (sid, modelId, { search = 'random', nIter = 20, cvFolds = 5, paramSpace = null } = {}) =>
      fetch(`${API_BASE}/api/modeling/tune`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sid, model_id: modelId, search,
          n_iter: nIter, cv_folds: cvFolds, param_space: paramSpace,
        }),
      }).then(handle),

    // Étape 6 — retirer un modèle de la session (les modèles figés sont supprimables)
    deleteRun: (sid, runId) =>
      fetch(`${API_BASE}/api/modeling/runs/${encodeURIComponent(runId)}?session_id=${encodeURIComponent(sid)}`, {
        method: 'DELETE',
      }).then(handle),

    // Classification binaire — régler le seuil de décision (sur la validation, jamais après le test)
    setThreshold: (sid, runId, threshold) =>
      fetch(`${API_BASE}/api/modeling/set-threshold`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sid, run_id: runId, threshold }),
      }).then(handle),

    // Logit multinomial / ordonné — effets marginaux (at : 'average' = AME, 'mean' = MEM)
    marginalEffects: (sid, runId, at = 'average') =>
      fetch(`${API_BASE}/api/modeling/marginal-effects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sid, run_id: runId, at }),
      }).then(handle),

    // Étape 7 — effets avancés : importance par permutation, PDP, SHAP
    // payload : { kind, features?, target_class?, max_samples?, n_repeats? }
    effects: (sid, runId, payload = {}) =>
      fetch(`${API_BASE}/api/modeling/effects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sid, run_id: runId, ...payload }),
      }).then(handle),

    // Logit multinomial — test d'IIA de Hausman (à lancer modalité par modalité)
    iiaTest: (sid, runId, droppedCategory) =>
      fetch(`${API_BASE}/api/modeling/iia-test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sid, run_id: runId, dropped_category: droppedCategory }),
      }).then(handle),

    // Logit ordonné — test de Brant (hypothèse des cotes proportionnelles)
    brantTest: (sid, runId) =>
      fetch(`${API_BASE}/api/modeling/brant-test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sid, run_id: runId }),
      }).then(handle),

    // Étape 8 — prédire sur des lignes saisies à la main
    predict: (sid, runId, rows) =>
      fetch(`${API_BASE}/api/modeling/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sid, run_id: runId, rows, as_csv: false }),
      }).then(handle),

    // Étape 8 — prédire sur un fichier CSV / Excel
    predictFile: (sid, runId, file) => {
      const fd = new FormData()
      fd.append('session_id', sid)
      fd.append('run_id', runId)
      fd.append('as_csv', 'false')
      fd.append('file', file)
      return fetch(`${API_BASE}/api/modeling/predict-file`, { method: 'POST', body: fd }).then(handle)
    },

    // Étape 8 — télécharger les prédictions en CSV
    downloadPredictionsCsv: async (sid, runId, rows, filename = 'predictions') => {
      const res = await fetch(`${API_BASE}/api/modeling/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sid, run_id: runId, rows, as_csv: true }),
      })
      if (!res.ok) throw new Error(`Téléchargement échoué (${res.status})`)
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${filename}.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      return true
    },

    // Étape 8 — rapport de résultats (HTML autonome, imprimable en PDF)
    exportReport: async (sid, runId, filename = 'rapport_modele', { includePrechecks = true } = {}) => {
      const res = await fetch(`${API_BASE}/api/modeling/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sid, run_id: runId, format: 'html', include_prechecks: includePrechecks }),
      })
      if (!res.ok) throw new Error(`Export échoué (${res.status})`)
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${filename}.html`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
return true
    },

    // ==============================================================
    //  ANOVA / ANCOVA — sous-module dédié (M1bis, prompt 027)
    //  Toutes ces routes vivent dans backend/routes/modeling.py (section
    //  ANOVA/ANCOVA) sous le même préfixe /api/modeling — voir
    //  INSTRUCTIONS_027_M1bis_Phase1_v2.md.
    // ==============================================================
    anova: {
      // Étape 1 — construire et valider le plan (facteurs + covariables + sujet)
      design: (sid, { target, factors, covariates = [], subject_id = null }) =>
        fetch(`${API_BASE}/api/modeling/anova/design`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_id: sid, target, factors, covariates, subject_id }),
        }).then(handle),

      // Étape 2 — ajuster le modèle (statsmodels ou pingouin selon la composition)
      train: (sid) =>
        fetch(`${API_BASE}/api/modeling/anova/train`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_id: sid }),
        }).then(handle),

      // Étape 3 — diagnostics (Levene, Shapiro, sphéricité, résidus, QQ-plot)
      diagnostics: (sid) =>
        fetch(`${API_BASE}/api/modeling/anova/diagnostics`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_id: sid }),
        }).then(handle),

      // Étape 4 — comparaisons post-hoc (method: 'holm' | 'tukey')
      posthoc: (sid, factor, method = 'holm') =>
        fetch(`${API_BASE}/api/modeling/anova/posthoc`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_id: sid, factor, method }),
        }).then(handle),
    },
  },

}

export default api