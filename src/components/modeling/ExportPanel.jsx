import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FileDown, FileText } from 'lucide-react'
import { Alert, Button, Empty, Panel, PanelBody, PanelHeader } from '../ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

/**
 * Étape 8 — Export du rapport de résultats (HTML autonome, imprimable).
 *
 * Props :
 *  - run : run actif (ou null)
 */
export default function ExportPanel({ run }) {
  const { t } = useTranslation('modeling')
  const { sessionId } = useData()
  const [includePrechecks, setIncludePrechecks] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  if (!run) {
    return (
      <Empty
        icon={FileText}
        title={t('export.emptyTitle')}
        description={t('export.emptyDesc')}
      />
    )
  }

  const exportReport = async () => {
    setLoading(true); setError(null)
    try {
      await api.modeling.exportReport(sessionId, run.run_id, 'rapport_modele', { includePrechecks })
    } catch (e) {
      setError(e.message || t('export.failed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Panel>
      <PanelHeader aside={<span className="font-mono">{run.label}</span>}>
        {t('export.panelTitle')}
      </PanelHeader>
      <PanelBody className="space-y-4">
        {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

        <p className="text-[13px] text-muted leading-relaxed max-w-2xl">
          {t('export.intro')}
        </p>

        <label className="inline-flex items-center gap-2 text-[13px] text-fg cursor-pointer select-none">
          <input
            type="checkbox"
            checked={includePrechecks}
            onChange={(e) => setIncludePrechecks(e.target.checked)}
            className="w-4 h-4 rounded border-border accent-[var(--accent)]"
          />
          {t('export.includePrechecks')}
        </label>

        <div>
          <Button icon={FileDown} loading={loading} onClick={exportReport}>
            {t('export.exportButton')}
          </Button>
        </div>
      </PanelBody>
    </Panel>
  )
}
