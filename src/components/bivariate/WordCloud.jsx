import { useEffect, useMemo, useState } from 'react'
import { Loader2, Wand2, Info } from 'lucide-react'
import { Alert, Button, Panel, PanelBody, PanelHeader, Select } from '../ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

/* Seuil : au-delà de ce nombre de modalités, une variable qualitative est
 * considérée « à forte cardinalité » et devient candidate pour la méthode A. */
const CARDINALITY_THRESHOLD = 15

/* Détecte le thème actif pour demander au backend des couleurs lisibles. */
function currentTheme() {
  if (typeof document === 'undefined') return 'light'
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

export default function WordCloud() {
  const { sessionId, loaded } = useData()
  const [variables, setVariables] = useState([])
  const [loadingVars, setLoadingVars] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!loaded || !sessionId) return
    let cancelled = false
    setLoadingVars(true)
    setError(null)
    api
      .bivariateVariables(sessionId)
      .then((res) => { if (!cancelled) setVariables(res.variables || []) })
      .catch((e) => { if (!cancelled) setError(e.message || 'Erreur de chargement des variables') })
      .finally(() => { if (!cancelled) setLoadingVars(false) })
    return () => { cancelled = true }
  }, [sessionId, loaded])

  const quantVars = useMemo(
    () => variables.filter((v) => v.type === 'quantitative'),
    [variables]
  )
  // Méthode A : qualitatives à forte cardinalité (beaucoup de modalités).
  const categoricalVars = useMemo(
    () => variables.filter((v) => v.type === 'qualitative' && v.unique_count > CARDINALITY_THRESHOLD),
    [variables]
  )
  // Méthode B : toutes les qualitatives (le texte libre est typiquement qualitatif).
  const textualVars = useMemo(
    () => variables.filter((v) => v.type === 'qualitative'),
    [variables]
  )

  if (!loaded) {
    return (
      <Alert tone="neutral">
        Chargez d'abord un dataset dans le module Traitement.
      </Alert>
    )
  }

  if (loadingVars) {
    return <div className="py-8 text-center eyebrow">Chargement…</div>
  }

  if (quantVars.length === 0) {
    return (
      <Alert tone="neutral">
        Le nuage de mots pondère chaque mot par une variable quantitative. Aucune variable
        quantitative n'est disponible dans ce dataset.
      </Alert>
    )
  }

  return (
    <div className="space-y-6">
      {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

      <Alert tone="info" title="À quoi sert le nuage de mots ?">
        Chaque mot est d'autant plus gros que la variable quantitative choisie y est élevée
        (moyenne ou médiane). C'est une façon rapide de repérer les groupes ou les termes
        associés aux valeurs les plus fortes.
      </Alert>

      <MethodBlock
        mode="categorical"
        title="Méthode A · Modalités d'une variable catégorielle"
        hint={`Pour les variables à beaucoup de catégories (plus de ${CARDINALITY_THRESHOLD} modalités) : ville, profession, produit… Chaque modalité devient un mot, dimensionné par la variable quantitative de ce groupe.`}
        textVars={categoricalVars}
        textEmptyHint={`Aucune variable catégorielle avec plus de ${CARDINALITY_THRESHOLD} modalités dans ce dataset.`}
        quantVars={quantVars}
        sessionId={sessionId}
      />

      <MethodBlock
        mode="text"
        title="Méthode B · Mots d'une variable textuelle"
        hint="Pour le texte libre : commentaires, opinions, descriptions… Le texte est découpé en mots, et chaque mot est dimensionné par la variable quantitative des lignes où il apparaît."
        textVars={textualVars}
        textEmptyHint="Aucune variable textuelle disponible dans ce dataset."
        quantVars={quantVars}
        sessionId={sessionId}
      />
    </div>
  )
}

/* ---------- un bloc = une méthode (A ou B) ---------- */

function MethodBlock({ mode, title, hint, textVars, textEmptyHint, quantVars, sessionId }) {
  const [textVar, setTextVar] = useState('')
  const [quantVar, setQuantVar] = useState('')
  const [estimator, setEstimator] = useState('mean') // 'mean' (défaut) | 'median'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [image, setImage] = useState(null)
  const [info, setInfo] = useState(null)

  // Pré-sélection douce dès que les listes sont disponibles.
  useEffect(() => {
    if (!textVar && textVars.length) setTextVar(textVars[0].name)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textVars])
  useEffect(() => {
    if (!quantVar && quantVars.length) setQuantVar(quantVars[0].name)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quantVars])

  const disabled = !textVar || !quantVar
  const noCandidates = textVars.length === 0

  const generate = async () => {
    if (disabled) return
    setBusy(true)
    setError(null)
    try {
      const res = await api.bivariateWordcloud(sessionId, {
        text_variable: textVar,
        quant_variable: quantVar,
        mode,
        estimator,
        theme: currentTheme(),
      })
      setImage(res.image || null)
      setInfo(res)
      if (!res.image) setError(res.message || 'Aucun mot à afficher pour cette combinaison.')
    } catch (e) {
      setError(e.message || 'Erreur lors de la génération du nuage')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel>
      <PanelHeader aside={info?.n_words != null ? <span className="font-mono">{info.n_words} mots</span> : null}>
        {title}
      </PanelHeader>
      <PanelBody className="space-y-5">
        <p className="text-[13px] text-muted leading-relaxed flex items-start gap-2">
          <Info size={14} strokeWidth={1.8} className="text-subtle shrink-0 mt-0.5" />
          <span>{hint}</span>
        </p>

        {noCandidates ? (
          <Alert tone="neutral">{textEmptyHint}</Alert>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <div className="eyebrow mb-2">
                  {mode === 'categorical' ? 'Variable catégorielle' : 'Variable textuelle'}
                </div>
                <Select value={textVar} onChange={(e) => setTextVar(e.target.value)}>
                  <option value="">Sélectionner…</option>
                  {textVars.map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.name} ({v.unique_count} modalités)
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <div className="eyebrow mb-2">Variable quantitative (pondération)</div>
                <Select value={quantVar} onChange={(e) => setQuantVar(e.target.value)}>
                  <option value="">Sélectionner…</option>
                  {quantVars.map((v) => (
                    <option key={v.name} value={v.name}>{v.name}</option>
                  ))}
                </Select>
              </div>

              <div>
                <div className="eyebrow mb-2">Estimateur</div>
                <Select value={estimator} onChange={(e) => setEstimator(e.target.value)}>
                  <option value="mean">Moyenne</option>
                  <option value="median">Médiane</option>
                </Select>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                variant="primary"
                size="md"
                icon={Wand2}
                loading={busy}
                disabled={disabled}
                onClick={generate}
              >
                Générer le nuage
              </Button>
            </div>

            {/* Zone de rendu */}
            {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

            {busy ? (
              <div className="border border-dashed border-border rounded-token-md py-16 text-center">
                <Loader2 size={20} className="animate-spin text-subtle mx-auto" strokeWidth={1.75} />
                <p className="mt-3 text-muted text-sm">Génération du nuage…</p>
              </div>
            ) : image ? (
              <div className="rounded-token-md border border-border bg-surface-2 p-4">
                <img
                  src={image}
                  alt={`Nuage de mots : ${textVar} pondéré par ${quantVar}`}
                  className="w-full h-auto"
                />
                <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-1 font-mono text-[10px] text-subtle">
                  <span>{textVar} × {quantVar}</span>
                  <span>·</span>
                  <span>{estimator === 'mean' ? 'moyenne' : 'médiane'}</span>
                  {info?.value_range && (
                    <span className="ml-auto">
                      taille ∝ {info.value_range[0]} → {info.value_range[1]}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="border border-dashed border-border rounded-token-md py-16 text-center">
                <p className="text-muted text-sm">
                  Choisissez vos variables puis lancez la génération.
                </p>
              </div>
            )}
          </>
        )}
      </PanelBody>
    </Panel>
  )
}
