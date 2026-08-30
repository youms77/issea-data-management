import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeftRight, Play } from 'lucide-react'
import { Alert, Button, Panel, PanelBody, PanelHeader, Pill, Select } from '../ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

/* Mirror of backend `determine_analysis_type` so the UI can preview the analysis
 * type before the user clicks "Analyser". The thresholds are the ones used in
 * stats_utils.py (kept in sync). */
function previewAnalysisType(xVar, yVar) {
  if (!xVar || !yVar) return null
  const isQuant = (v) => v.type === 'quantitative'
  const xQ = isQuant(xVar)
  const yQ = isQuant(yVar)
  if (xQ && yQ) return 'quant_quant'
  if (xQ !== yQ) return 'quant_qual'
  return 'qual_qual'
}

export default function PairPicker({ onAnalyze, analyzing, currentPair }) {
  const { t } = useTranslation('bivariate')
  const { sessionId, loaded } = useData()
  const [variables, setVariables] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [x, setX] = useState(currentPair?.x || '')
  const [y, setY] = useState(currentPair?.y || '')

  useEffect(() => {
    if (!loaded || !sessionId) return
    let cancelled = false
    setLoading(true)
    setError(null)
    api
      .bivariateVariables(sessionId)
      .then((res) => {
        if (cancelled) return
        const list = res.variables || []
        setVariables(list)
        // If picker just opened, pre-select first quant for X and first different one for Y
        if (!x && !y && list.length >= 2) {
          const firstQuant = list.find((v) => v.type === 'quantitative')
          const second = list.find((v) => v.name !== (firstQuant?.name ?? list[0].name))
          setX(firstQuant?.name || list[0].name)
          setY(second?.name || list[1].name)
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message || t('pairPicker.loadError'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, loaded])

  const xVar = useMemo(() => variables.find((v) => v.name === x), [variables, x])
  const yVar = useMemo(() => variables.find((v) => v.name === y), [variables, y])
  const previewedType = previewAnalysisType(xVar, yVar)
  const sameVar = x && y && x === y

  const swap = () => { const tmp = x; setX(y); setY(tmp) }

  if (!loaded) {
    return (
      <Alert tone="neutral">
        {t('pairPicker.noDataset')}
      </Alert>
    )
  }

  const counts = {
    quant: variables.filter((v) => v.type === 'quantitative').length,
    qual: variables.filter((v) => v.type === 'qualitative').length,
  }

  return (
    <div className="space-y-6">
      {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

      <Panel>
        <PanelHeader
          aside={
            <span className="font-mono">
              {t('pairPicker.panelAside', { count: variables.length, quant: counts.quant, qual: counts.qual })}
            </span>
          }
        >
          {t('pairPicker.panelTitle')}
        </PanelHeader>
        <PanelBody className="space-y-6">
          {loading ? (
            <div className="py-8 text-center eyebrow">{t('pairPicker.loading')}</div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-end">
                <VarSlot
                  label={t('pairPicker.varX.label')}
                  hint={t('pairPicker.varX.hint')}
                  value={x}
                  onChange={setX}
                  variables={variables}
                  picked={xVar}
                  t={t}
                />
                <button
                  type="button"
                  onClick={swap}
                  disabled={!x || !y}
                  className="self-end mb-1 w-10 h-10 flex items-center justify-center border border-border text-muted hover:text-fg hover:border-border-strong rounded-full transition-colors duration-token disabled:opacity-30 disabled:cursor-not-allowed"
                  title={t('pairPicker.swapTitle')}
                >
                  <ArrowLeftRight size={14} strokeWidth={1.75} />
                </button>
                <VarSlot
                  label={t('pairPicker.varY.label')}
                  hint={t('pairPicker.varY.hint')}
                  value={y}
                  onChange={setY}
                  variables={variables}
                  picked={yVar}
                  t={t}
                />
              </div>

              {sameVar && (
                <Alert tone="danger">
                  {t('pairPicker.sameVarWarning')}
                </Alert>
              )}

              {previewedType && !sameVar && (
                <div className="border border-border bg-surface-2 rounded-token-md px-5 py-4 flex flex-col md:flex-row md:items-center gap-3 md:gap-6">
                  <div>
                    <div className="eyebrow">{t('pairPicker.detectedTypeLabel')}</div>
                    <div className="text-fg text-lg font-semibold mt-1">
                      {t(`typeLabel.${previewedType}`)}
                    </div>
                  </div>
                  <p className="text-muted text-[13px] flex-1 leading-relaxed">
                    {t(`pairPicker.typeHelp.${previewedType}`)}
                  </p>
                </div>
              )}
            </>
          )}
        </PanelBody>
      </Panel>

      <div className="flex flex-col md:flex-row md:items-center gap-4 p-5 border border-border bg-surface-2 rounded-token-md">
        <div className="flex-1 min-w-0">
          <div className="eyebrow mb-2">{t('pairPicker.selectionLabel')}</div>
          {!x || !y ? (
            <p className="text-muted text-[13px]">{t('pairPicker.selectionPrompt')}</p>
          ) : (
            <div className="flex flex-wrap items-center gap-2 font-mono text-[12px]">
              <span className="border border-border bg-surface rounded-token px-2.5 py-1 text-fg">{x}</span>
              <span className="text-subtle">×</span>
              <span className="border border-border bg-surface rounded-token px-2.5 py-1 text-fg">{y}</span>
            </div>
          )}
        </div>
        <Button
          variant="primary"
          size="lg"
          icon={Play}
          loading={analyzing}
          disabled={!x || !y || sameVar}
          onClick={() => onAnalyze({ x, y })}
        >
          {t('pairPicker.analyzeButton')}
        </Button>
      </div>
    </div>
  )
}

/* ---------- helper: a single variable slot ---------- */
function VarSlot({ label, hint, value, onChange, variables, picked, t }) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-2">
        <div>
          <div className="eyebrow">{label}</div>
          <div className="text-[11px] text-muted">{hint}</div>
        </div>
        {picked && (
          <Pill tone={picked.type === 'quantitative' ? 'success' : 'neutral'}>
            {picked.type === 'quantitative' ? t('pairPicker.pillQuant') : t('pairPicker.pillQual')}
          </Pill>
        )}
      </div>
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t('pairPicker.selectPlaceholder')}</option>
        {variables.map((v) => (
          <option key={v.name} value={v.name}>
            {v.name} ({v.type === 'quantitative' ? t('pairPicker.optionQuant') : t('pairPicker.optionQual')})
          </option>
        ))}
      </Select>
      {picked && (
        <div className="mt-2 flex items-center gap-3 font-mono text-[10px] text-subtle">
          <span>{t('pairPicker.uniqueCount', { count: picked.unique_count })}</span>
          <span>·</span>
          <span>{t('pairPicker.missingPct', { pct: picked.missing_pct })}</span>
          <span>·</span>
          <span className="truncate">{picked.dtype}</span>
        </div>
      )}
    </div>
  )
}
