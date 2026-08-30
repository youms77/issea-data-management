import { useState } from 'react'
import { Download, CheckCircle2, ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useData } from '../../context/DataContext.jsx'
import { Alert, Button, Empty, Input, Label, Panel, PanelBody, PanelHeader, Select } from '../ui.jsx'
import { Link } from 'react-router-dom'
import api from '../../lib/api.js'
import { fmtInt } from '../../lib/format.js'

export default function Exporter() {
  const { t } = useTranslation('dataProcessing')
  const { loaded, sessionId, filename, summary } = useData()
  const [name, setName] = useState('donnees_nettoyees')
  const [format, setFormat] = useState('csv')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)

  const run = async () => {
    setBusy(true)
    setFeedback(null)
    try {
      await api.export(sessionId, name || 'dataset', format)
      setFeedback({ tone: 'success', msg: t('export.downloaded', { name, format }) })
    } catch (e) {
      setFeedback({ tone: 'danger', msg: e.message })
    } finally {
      setBusy(false)
    }
  }

  if (!loaded) return <Empty title={t('export.empty')} description={t('export.emptyBody')} />

  return (
    <div className="space-y-6">
      <Panel>
        <PanelHeader aside={<span className="font-mono">{fmtInt(summary?.n_rows)} × {summary?.n_cols}</span>}>
          {t('export.downloadTitle')}
        </PanelHeader>
        <PanelBody>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div className="md:col-span-2">
              <Label>{t('export.filename')}</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <Label>{t('export.format')}</Label>
              <Select value={format} onChange={(e) => setFormat(e.target.value)}>
                <option value="csv">CSV</option>
                <option value="xlsx">Excel (XLSX)</option>
              </Select>
            </div>
            <Button variant="accent" icon={Download} onClick={run} loading={busy}>
              {t('export.download')}
            </Button>
          </div>
          {feedback && <div className="mt-4"><Alert tone={feedback.tone}>{feedback.msg}</Alert></div>}
          <div className="mt-4 eyebrow fg-subtle">
            {t('export.sourceFile')} <span className="fg-default">{filename}</span>
          </div>
        </PanelBody>
      </Panel>

      {/* CTA étape suivante */}
      <div className="border border-app rounded-token-md bg-inset p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
        <div className="flex items-start gap-4">
          <CheckCircle2 size={28} strokeWidth={1.5} className="text-accent mt-1 shrink-0" />
          <div>
            <div className="fg-default text-xl font-semibold leading-tight mb-1">
              {t('export.readyTitle')}
            </div>
            <p className="fg-muted text-[13px] max-w-md leading-relaxed">
              {t('export.readyBody')}
            </p>
          </div>
        </div>
        <Link
          to="/univariate"
          className="group inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-[13px] font-medium hover:gap-3 transition-all shrink-0"
          style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
        >
          {t('export.goUnivariate')}
          <ArrowRight size={16} strokeWidth={2} />
        </Link>
      </div>
    </div>
  )
}
