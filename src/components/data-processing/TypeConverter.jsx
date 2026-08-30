import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useData } from '../../context/DataContext.jsx'
import { Alert, Button, Empty, Input, Label, Panel, PanelBody, PanelHeader, Select, Pill } from '../ui.jsx'
import api from '../../lib/api.js'

const TARGET_IDS = ['to_numeric', 'to_datetime', 'to_category', 'to_string', 'to_boolean']

export default function TypeConverter() {
  const { t } = useTranslation('dataProcessing')
  const { loaded, columns, summary, refresh, sessionId } = useData()
  const [column, setColumn] = useState('')
  const [target, setTarget] = useState('')
  const [dtFormat, setDtFormat] = useState('')
  const [trueValues, setTrueValues] = useState('true, 1, oui, vrai, y')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)

  const currentDtype = useMemo(() => {
    if (!column || !summary?.dtypes) return null
    return summary.dtypes[column]
  }, [column, summary])

  const run = async () => {
    if (!column || !target) return
    setBusy(true)
    setFeedback(null)
    try {
      const extra = {}
      if (target === 'to_datetime' && dtFormat.trim()) extra.datetime_format = dtFormat.trim()
      if (target === 'to_boolean') {
        extra.boolean_true_values = trueValues.split(',').map((v) => v.trim()).filter(Boolean)
      }
      const r = await api.convertType(sessionId, column, target, extra)
      await refresh()
      setFeedback({
        tone: r.info.coerced_to_nan > 0 ? 'warn' : 'success',
        msg: t('types.converted', { column, before: r.info.before_dtype, after: r.info.after_dtype })
          + (r.info.coerced_to_nan > 0 ? t('types.coerced', { count: r.info.coerced_to_nan }) : ''),
      })
    } catch (e) {
      setFeedback({ tone: 'danger', msg: e.message })
    } finally {
      setBusy(false)
    }
  }

  if (!loaded) return <Empty title={t('types.empty')} description={t('types.emptyBody')} />

  return (
    <div className="space-y-6">
      <p className="text-[14px] fg-muted max-w-2xl">
        {t('types.intro')}
      </p>

      <Panel>
        <PanelBody>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>{t('types.column')}</Label>
              <Select value={column} onChange={(e) => setColumn(e.target.value)}>
                <option value="">{t('types.choose')}</option>
                {columns.map((c) => (
                  <option key={c} value={c}>
                    {c} {summary?.dtypes?.[c] ? `(${summary.dtypes[c]})` : ''}
                  </option>
                ))}
              </Select>
              {currentDtype && (
                <div className="mt-2 flex items-center gap-2">
                  <span className="eyebrow fg-subtle">{t('types.currentType')}</span>
                  <Pill>{currentDtype}</Pill>
                </div>
              )}
            </div>
            <div>
              <Label>{t('types.convertTo')}</Label>
              <Select value={target} onChange={(e) => setTarget(e.target.value)} disabled={!column}>
                <option value="">{t('types.chooseTarget')}</option>
                {TARGET_IDS.map((id) => (
                  <option key={id} value={id}>{t(`types.targets.${id}.label`)}</option>
                ))}
              </Select>
              {target && <p className="text-[12px] fg-muted mt-2">{t(`types.targets.${target}.hint`)}</p>}
            </div>
          </div>

          {/* Advanced: datetime format */}
          {target === 'to_datetime' && (
            <div className="mt-4 pt-4 border-t border-app grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>{t('types.formatOptional')}</Label>
                <Input
                  value={dtFormat}
                  onChange={(e) => setDtFormat(e.target.value)}
                  placeholder={t('types.formatPlaceholder')}
                />
                <div className="text-[11px] fg-subtle mt-1">
                  {t('types.formatHint')}
                </div>
              </div>
            </div>
          )}

          {/* Advanced: boolean truthy values */}
          {target === 'to_boolean' && (
            <div className="mt-4 pt-4 border-t border-app">
              <Label>{t('types.trueValuesLabel')} <span className="font-mono">{t('types.trueValuesTrue')}</span></Label>
              <Input value={trueValues} onChange={(e) => setTrueValues(e.target.value)} />
              <div className="text-[11px] fg-subtle mt-1">
                {t('types.trueValuesHint')}
              </div>
            </div>
          )}

          <div className="mt-6">
            <Button
              variant="accent"
              onClick={run}
              loading={busy}
              disabled={!column || !target}
            >
              {t('types.apply')}
            </Button>
          </div>

          {feedback && <div className="mt-4"><Alert tone={feedback.tone}>{feedback.msg}</Alert></div>}
        </PanelBody>
      </Panel>
    </div>
  )
}
