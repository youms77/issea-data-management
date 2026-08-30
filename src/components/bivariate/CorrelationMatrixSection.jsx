import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Loader2, Play } from 'lucide-react'
import { Alert, Button, Panel, PanelBody, PanelHeader, Pill, Select } from '../ui.jsx'
import ChartFrame from '../charts/ChartFrame.jsx'
import { CorrelationMatrix, correlationFootnote } from '../charts/bivariate/index.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

export default function CorrelationMatrixSection() {
  const { t } = useTranslation('bivariate')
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
        if (!cancelled) setError(e.message || t('correlationMatrix.loadError'))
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
      setError(e.message || t('correlationMatrix.computeError'))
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
        {t('correlationMatrix.noDataset')}
      </Alert>
    )
  }

  if (loadingVars) {
    return <div className="py-8 text-center eyebrow">{t('correlationMatrix.loading')}</div>
  }

  if (variables.length < 2) {
    return (
      <Alert tone="neutral">
        {t(variables.length === 0 ? 'correlationMatrix.notEnoughVariables_none' : 'correlationMatrix.notEnoughVariables_one')}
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
            title={t('correlationMatrix.matrixTitle')}
            subtitle={matrix ? t('correlationMatrix.matrixSubtitle', { method: matrix.method, count: matrix.n_variables }) : t('correlationMatrix.matrixSubtitleComputing')}
            help={t('correlationMatrix.matrixHelp')}
            footnote={matrix ? correlationFootnote(matrix, t) : null}
            state={computing ? 'loading' : 'ready'}
            height="auto"
            fileName="matrice-correlation"
          >
            {matrix && (
              <CorrelationMatrix matrix={matrix.matrix} labels={matrix.labels} method={matrix.method} t={t} />
            )}
          </ChartFrame>

          {matrix && (matrix.strong_correlations?.length > 0 || matrix.weak_correlations?.length > 0) && (
            <Panel>
              <PanelHeader>{t('correlationMatrix.rankedPairsTitle')}</PanelHeader>
              <PanelBody className="!p-0">
                <RankedPairs strong={matrix.strong_correlations} weak={matrix.weak_correlations} t={t} />
              </PanelBody>
            </Panel>
          )}
        </>
      ) : (
        <div className="border border-dashed border-border rounded-token-md py-16 text-center">
          <p className="text-muted text-sm">{t('correlationMatrix.placeholderText')}</p>
        </div>
      )}

      {/* ============ 2) Affiner : variables et méthode ============ */}
      <Panel>
        <PanelHeader
          aside={
            <span className="font-mono">
              {t('correlationMatrix.aside', { selected: selected.length, total: variables.length })}
            </span>
          }
        >
          {t('correlationMatrix.refineTitle')}
        </PanelHeader>
        <PanelBody className="space-y-5">
          {/* Method selector */}
          <div className="flex flex-col md:flex-row gap-4">
            <div className="md:w-64">
              <div className="eyebrow mb-2">{t('correlationMatrix.methodLabel')}</div>
              <Select value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="pearson">{t('correlationMatrix.methodOptions.pearson')}</option>
                <option value="spearman">{t('correlationMatrix.methodOptions.spearman')}</option>
                <option value="kendall">{t('correlationMatrix.methodOptions.kendall')}</option>
              </Select>
            </div>
            <p className="flex-1 text-[12px] text-muted leading-relaxed pt-6">
              {t(`correlationMatrix.methodHint.${method}`)}
            </p>
          </div>

          {/* Variable chips */}
          <div>
            <div className="eyebrow mb-2">{t('correlationMatrix.variablesLabel')}</div>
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
                {t('correlationMatrix.selectAll', { count: variables.length })}
              </button>
              {selected.length > 0 && (
                <button onClick={() => setSelected([])} className="hover:text-fg transition-colors duration-token">
                  {t('correlationMatrix.clear')}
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
              {t('correlationMatrix.computeButton')}
            </Button>
          </div>
        </PanelBody>
      </Panel>
    </div>
  )
}

function RankedPairs({ strong = [], weak = [], t }) {
  const rows = [
    ...strong.map((p) => ({ ...p, kind: 'strong' })),
    ...weak.map((p) => ({ ...p, kind: 'weak' })),
  ]
  if (!rows.length) {
    return (
      <div className="px-6 py-8 text-center text-muted text-sm">
        {t('correlationMatrix.rankedPairsEmpty')}
      </div>
    )
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[12px]">
        <thead>
          <tr className="border-b border-border">
            <th className="eyebrow py-3 px-5 text-left">{t('correlationMatrix.table.variableA')}</th>
            <th className="eyebrow py-3 px-5 text-left">{t('correlationMatrix.table.variableB')}</th>
            <th className="eyebrow py-3 px-5 text-right">{t('correlationMatrix.table.r')}</th>
            <th className="eyebrow py-3 px-5 text-left">{t('correlationMatrix.table.strength')}</th>
            <th className="eyebrow py-3 px-5 text-left">{t('correlationMatrix.table.direction')}</th>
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
                {p.direction === 'positive' ? `↗ ${t('correlationMatrix.directionPositive')}` : `↘ ${t('correlationMatrix.directionNegative')}`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
