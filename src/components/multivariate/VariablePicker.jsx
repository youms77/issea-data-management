import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Play, Check } from 'lucide-react'
import { Alert, Button, Panel, PanelBody, PanelHeader, Pill, Select } from '../ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

/**
 * Sélecteur de variables pour l'analyse multivariée. Un seul composant, deux modes :
 *   - mode 'multi' (ACP, ACM) : cocher plusieurs variables d'un même type
 *   - mode 'pair'  (AFC)      : choisir exactement deux variables catégorielles
 *
 * `requiredType` filtre l'offre : 'quantitative' (ACP) ou 'qualitative' (AFC/ACM).
 * Le composant charge lui-même la liste via api.multivariateVariables (même forme
 * que les autres pickers : {name, type, unique_count, missing_pct, dtype}).
 *
 * Props :
 *   mode         : 'multi' | 'pair'
 *   requiredType : 'quantitative' | 'qualitative'
 *   minCount     : nombre minimum de variables à sélectionner (mode 'multi')
 *   onRun        : (payload) => void   // {columns} en 'multi' ; {x, y} en 'pair'
 *   running      : bool                // analyse en cours (bouton en chargement)
 *   ctaLabel     : libellé du bouton d'action
 */
export default function VariablePicker({
  mode = 'multi',
  requiredType = 'quantitative',
  minCount = 2,
  onRun,
  running = false,
  ctaLabel = null,
}) {
  const { t } = useTranslation('multivariate')
  const { sessionId, loaded } = useData()
  const [variables, setVariables] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const [selected, setSelected] = useState([]) // mode multi
  const [x, setX] = useState('') // mode pair
  const [y, setY] = useState('')

  useEffect(() => {
    if (!loaded || !sessionId) return
    let cancelled = false
    setLoading(true)
    setError(null)
    api
      .multivariateVariables(sessionId)
      .then((res) => {
        if (cancelled) return
        setVariables(res.variables || [])
      })
      .catch((e) => {
        if (!cancelled) setError(e.message || t('picker.loadError'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, loaded])

  // Seules les variables du bon type sont proposées (paramètres contextuels, principe 8).
  const eligible = useMemo(
    () => variables.filter((v) => v.type === requiredType),
    [variables, requiredType]
  )

  const typeWord = requiredType === 'quantitative'
    ? t('picker.typeWordQuantitative')
    : t('picker.typeWordQualitative')

  if (!loaded) {
    return <Alert tone="neutral">{t('picker.noSession')}</Alert>
  }

  if (loading) {
    return <div className="py-8 text-center eyebrow">{t('picker.loading')}</div>
  }

  if (eligible.length < (mode === 'pair' ? 2 : minCount)) {
    return (
      <Alert tone="warning">
        {t('picker.notEnough', { typeWord, min: mode === 'pair' ? 2 : minCount })}
      </Alert>
    )
  }

  return (
    <div className="space-y-6">
      {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

      {mode === 'multi' ? (
        <MultiSelect
          eligible={eligible}
          selected={selected}
          setSelected={setSelected}
          typeWord={typeWord}
        />
      ) : (
        <PairSelect eligible={eligible} x={x} y={y} setX={setX} setY={setY} />
      )}

      <div className="flex flex-col md:flex-row md:items-center gap-4 p-5 border border-border bg-surface-2 rounded-token-md">
        <div className="flex-1 min-w-0">
          <div className="eyebrow mb-2">{t('picker.selection')}</div>
          {mode === 'multi' ? (
            selected.length ? (
              <div className="flex flex-wrap gap-2 font-mono text-[12px]">
                {selected.map((s) => (
                  <span key={s} className="border border-border bg-surface rounded-token px-2.5 py-1 text-fg">{s}</span>
                ))}
              </div>
            ) : (
              <p className="text-muted text-[13px]">{t('picker.checkAtLeast', { min: minCount, typeWord })}</p>
            )
          ) : x && y && x !== y ? (
            <div className="flex flex-wrap items-center gap-2 font-mono text-[12px]">
              <span className="border border-border bg-surface rounded-token px-2.5 py-1 text-fg">{x}</span>
              <span className="text-subtle">×</span>
              <span className="border border-border bg-surface rounded-token px-2.5 py-1 text-fg">{y}</span>
            </div>
          ) : (
            <p className="text-muted text-[13px]">{t('picker.chooseTwoDifferent')}</p>
          )}
        </div>
        <Button
          variant="primary"
          size="lg"
          icon={Play}
          loading={running}
          disabled={
            mode === 'multi'
              ? selected.length < minCount
              : !x || !y || x === y
          }
          onClick={() =>
            mode === 'multi' ? onRun({ columns: selected }) : onRun({ x, y })
          }
        >
          {ctaLabel || t('picker.ctaDefault')}
        </Button>
      </div>
    </div>
  )
}

/* ---------- mode multi : liste à cocher ---------- */
function MultiSelect({ eligible, selected, setSelected, typeWord }) {
  const { t } = useTranslation('multivariate')
  const toggle = (name) =>
    setSelected((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]))

  const allSelected = selected.length === eligible.length
  const toggleAll = () => setSelected(allSelected ? [] : eligible.map((v) => v.name))

  return (
    <Panel>
      <PanelHeader
        aside={
          <button type="button" onClick={toggleAll} className="text-[12px] text-accent hover:underline">
            {allSelected ? t('picker.uncheckAll') : t('picker.checkAll')}
          </button>
        }
      >
        {t('picker.available', { typeWord, count: eligible.length })}
      </PanelHeader>
      <PanelBody>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {eligible.map((v) => {
            const on = selected.includes(v.name)
            return (
              <button
                key={v.name}
                type="button"
                onClick={() => toggle(v.name)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-token border text-left transition-colors duration-token ${
                  on ? 'border-accent bg-accent-weak' : 'border-border bg-surface hover:border-border-strong'
                }`}
              >
                <span
                  className={`grid place-items-center w-4 h-4 rounded-[4px] border shrink-0 ${
                    on ? 'bg-accent border-accent text-[var(--accent-fg)]' : 'border-border-strong'
                  }`}
                >
                  {on && <Check size={11} strokeWidth={3} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] text-fg truncate">{v.name}</span>
                  <span className="block font-mono text-[10px] text-subtle">
                    {t('picker.uniquesMissing', { unique: v.unique_count, missing: v.missing_pct })}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </PanelBody>
    </Panel>
  )
}

/* ---------- mode pair : deux menus déroulants ---------- */
function PairSelect({ eligible, x, y, setX, setY }) {
  const { t } = useTranslation('multivariate')
  return (
    <Panel>
      <PanelHeader>{t('picker.pairTitle')}</PanelHeader>
      <PanelBody>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="eyebrow mb-2">{t('picker.rowVariable')}</div>
            <Select value={x} onChange={(e) => setX(e.target.value)}>
              <option value="">{t('picker.selectPlaceholder')}</option>
              {eligible.map((v) => (
                <option key={v.name} value={v.name}>{v.name}</option>
              ))}
            </Select>
          </div>
          <div>
            <div className="eyebrow mb-2">{t('picker.colVariable')}</div>
            <Select value={y} onChange={(e) => setY(e.target.value)}>
              <option value="">{t('picker.selectPlaceholder')}</option>
              {eligible.map((v) => (
                <option key={v.name} value={v.name}>{v.name}</option>
              ))}
            </Select>
          </div>
        </div>
        {x && y && x === y && (
          <div className="mt-4">
            <Alert tone="danger">{t('picker.sameVariable')}</Alert>
          </div>
        )}
      </PanelBody>
    </Panel>
  )
}
