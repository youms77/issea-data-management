import { useEffect, useMemo, useState } from 'react'
import { Loader2, Play } from 'lucide-react'
import { Alert, Button, Panel, PanelBody, PanelHeader, Pill, Select } from '../ui.jsx'
import ChartFrame from '../charts/ChartFrame.jsx'
import { CorrelationMatrix, correlationFootnote } from '../charts/bivariate/index.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

const METHOD_HINT = {
  pearson:  'Linéaire : sensible aux outliers, suppose une relation linéaire.',
  spearman: 'Rangs : robuste, capte toute relation monotone (linéaire ou non).',
  kendall:  'Rangs : concordances et discordances. Plus stable sur petits échantillons.',
}

export default function CorrelationMatrixSection() {
  const { sessionId, loaded } = useData()
  const [variables, setVariables] = useState([])
  const [selected, setSelected] = useState([])
  const [method, setMethod] = useState('pearson')
  const [matrix, setMatrix] = useState(null)
  const [loadingVars, setLoadingVars] = useState(false)
  const [computing, setComputing] = useState(false)
  const [error, setError] = useState(null)

  // Load variables once
  useEffect(() => {
    if (!loaded || !sessionId) return
    let cancelled = false
    setLoadingVars(true)
    setError(null)
    api
      .bivariateVariables(sessionId)
      .then((res) => {
        if (cancelled) return
        const all = res.variables || []
        const quants = all.filter((v) => v.type === 'quantitative')
        setVariables(quants)
        // Pre-select all quantitative variables (capped to keep matrix readable)
        setSelected(quants.slice(0, 12).map((v) => v.name))
      })
      .catch((e) => {
        if (!cancelled) setError(e.message || 'Erreur de chargement des variables')
      })
      .finally(() => {
        if (!cancelled) setLoadingVars(false)
      })
    return () => { cancelled = true }
  }, [sessionId, loaded])

  const toggle = (name) => {
    setSelected((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    )
  }

  const compute = async () => {
    if (selected.length < 2) return
    setComputing(true)
    setError(null)
    try {
      const res = await api.bivariateCorrelationMatrix(sessionId, selected, method)
      setMatrix(res)
    } catch (e) {
      setError(e.message || 'Erreur lors du calcul')
    } finally {
      setComputing(false)
    }
  }

  // Auto-compute on first load with default selection
  useEffect(() => {
    if (selected.length >= 2 && !matrix && !computing && !loadingVars) {
      compute()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingVars])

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

  if (variables.length < 2) {
    return (
      <Alert tone="neutral">
        Au moins deux variables quantitatives sont nécessaires pour calculer une matrice
        de corrélation. {variables.length === 0 ? 'Aucune' : 'Une seule'} disponible
        dans ce dataset.
      </Alert>
    )
  }

  return (
    <div className="space-y-6">
      {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

      {/* ============ 1) La matrice globale (calculée automatiquement) ============ */}
      {computing || matrix ? (
        <>
          <ChartFrame
            title="Matrice de corrélation globale"
            subtitle={matrix ? `${matrix.method} · ${matrix.n_variables} variables` : 'Calcul en cours'}
            help="Chaque case donne le coefficient de corrélation entre deux variables. Le bleu marque une variation de même sens, le rouge une variation opposée, et plus la couleur est pâle, plus le lien est faible. Seul le triangle inférieur est affiché, la matrice étant symétrique. Deux avertissements de lecture : une corrélation proche de zéro n'exclut pas un lien non linéaire, que ce coefficient ne sait pas voir, et une corrélation forte ne dit rien du sens de causalité. Repères d'usage : au-delà de 0,7 en valeur absolue le lien est fort, au-delà de 0,5 modéré, au-delà de 0,3 faible."
            footnote={matrix ? correlationFootnote(matrix) : null}
            state={computing ? 'loading' : 'ready'}
            height="auto"
            fileName="matrice-correlation"
          >
            {matrix && (
              <CorrelationMatrix matrix={matrix.matrix} labels={matrix.labels} method={matrix.method} />
            )}
          </ChartFrame>

          {matrix && (matrix.strong_correlations?.length > 0 || matrix.weak_correlations?.length > 0) && (
            <Panel>
              <PanelHeader>Paires marquantes</PanelHeader>
              <PanelBody className="!p-0">
                <RankedPairs strong={matrix.strong_correlations} weak={matrix.weak_correlations} />
              </PanelBody>
            </Panel>
          )}
        </>
      ) : (
        <div className="border border-dashed border-border rounded-token-md py-16 text-center">
          <p className="text-muted text-sm">La matrice de corrélation apparaîtra ici.</p>
        </div>
      )}

      {/* ============ 2) Affiner : variables et méthode ============ */}
      <Panel>
        <PanelHeader
          aside={
            <span className="font-mono">
              {selected.length}/{variables.length} variables
            </span>
          }
        >
          Affiner : choisir les variables et la méthode
        </PanelHeader>
        <PanelBody className="space-y-5">
          {/* Method selector */}
          <div className="flex flex-col md:flex-row gap-4">
            <div className="md:w-64">
              <div className="eyebrow mb-2">Méthode</div>
              <Select value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="pearson">Pearson (linéaire)</option>
                <option value="spearman">Spearman (rangs)</option>
                <option value="kendall">Kendall (concordances)</option>
              </Select>
            </div>
            <p className="flex-1 text-[12px] text-muted leading-relaxed pt-6">
              {METHOD_HINT[method]}
            </p>
          </div>

          {/* Variable chips */}
          <div>
            <div className="eyebrow mb-2">Variables quantitatives</div>
            <div className="flex flex-wrap gap-1.5">
              {variables.map((v) => {
                const on = selected.includes(v.name)
                return (
                  <button
                    key={v.name}
                    onClick={() => toggle(v.name)}
                    className={`px-2.5 py-1 text-[12px] font-mono border rounded-token transition-colors duration-token ${
                      on
                        ? 'border-accent text-accent bg-surface-2'
                        : 'border-border text-muted hover:text-fg'
                    }`}
                  >
                    {v.name}
                  </button>
                )
              })}
            </div>
            <div className="mt-3 flex items-center gap-4 text-[12px] text-muted">
              <button onClick={() => setSelected(variables.map((v) => v.name))}
                      className="hover:text-fg transition-colors duration-token">
                Tout sélectionner ({variables.length})
              </button>
              {selected.length > 0 && (
                <button onClick={() => setSelected([])} className="hover:text-fg transition-colors duration-token">
                  Effacer
                </button>
              )}
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <Button
              variant="primary"
              size="md"
              icon={Play}
              loading={computing}
              disabled={selected.length < 2}
              onClick={compute}
            >
              Calculer la matrice
            </Button>
          </div>
        </PanelBody>
      </Panel>
    </div>
  )
}

function RankedPairs({ strong = [], weak = [] }) {
  const rows = [
    ...strong.map((p) => ({ ...p, kind: 'strong' })),
    ...weak.map((p) => ({ ...p, kind: 'weak' })),
  ]
  if (!rows.length) {
    return (
      <div className="px-6 py-8 text-center text-muted text-sm">
        Aucune paire au-dessus de |r| ≥ 0.7 ni en-dessous de |r| ≤ 0.3.
      </div>
    )
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[12px]">
        <thead>
          <tr className="border-b border-border">
            <th className="eyebrow py-3 px-5 text-left">Variable A</th>
            <th className="eyebrow py-3 px-5 text-left">Variable B</th>
            <th className="eyebrow py-3 px-5 text-right">r</th>
            <th className="eyebrow py-3 px-5 text-left">Force</th>
            <th className="eyebrow py-3 px-5 text-left">Sens</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p, i) => (
            <tr key={i} className="border-b border-border hover:bg-surface-2 transition-colors duration-token">
              <td className="py-3 px-5 font-mono text-[13px] text-fg">{p.var1}</td>
              <td className="py-3 px-5 font-mono text-[13px] text-fg">{p.var2}</td>
              <td className="py-3 px-5 text-right font-mono">
                <span className={p.kind === 'strong' ? 'text-accent' : 'text-fg'}>
                  {p.correlation.toFixed(3)}
                </span>
              </td>
              <td className="py-3 px-5">
                <Pill tone={p.kind === 'strong' ? 'success' : 'neutral'}>{p.strength}</Pill>
              </td>
              <td className="py-3 px-5 text-muted font-mono text-[11px]">
                {p.direction === 'positive' ? '↗ positive' : '↘ négative'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
