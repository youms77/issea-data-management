import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download } from 'lucide-react'
import { Alert, ArrowLink, Button, Panel, PanelBody } from '../ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

/* Découpe un gabarit i18n portant des balises <accent>...</accent> (voir
 * bivariate:exportSection.reportBody) en fragments React, sans dépendre du
 * composant <Trans> de react-i18next (pas utilisé ailleurs dans ce projet). */
function renderAccented(text) {
  const parts = text.split(/<accent>(.*?)<\/accent>/g)
  return parts.map((part, i) =>
    i % 2 === 1 ? <span key={i} className="text-accent">{part}</span> : part
  )
}

export default function ExportSection({ analysis }) {
  const { t } = useTranslation('bivariate')
  const { sessionId } = useData()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const download = async () => {
    setBusy(true)
    setError(null)
    try {
      const safeName = `bivarie_${analysis.x}_x_${analysis.y}`
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_')
        .slice(0, 50)
      await api.bivariateExport(sessionId, analysis.x, analysis.y, safeName)
    } catch (e) {
      setError(e.message || t('exportSection.exportError'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

      <Panel>
        <PanelBody>
          <div className="flex flex-col md:flex-row md:items-center gap-6">
            <div className="flex-1">
              <div className="eyebrow mb-2">{t('exportSection.reportTitle')}</div>
              <p className="text-sm text-fg leading-relaxed max-w-xl">
                {renderAccented(t('exportSection.reportBody', { x: analysis.x, y: analysis.y }))}
              </p>
            </div>
            <Button
              variant="primary"
              size="lg"
              icon={Download}
              onClick={download}
              loading={busy}
            >
              {t('exportSection.downloadButton')}
            </Button>
          </div>
        </PanelBody>
      </Panel>

      <div className="flex flex-col md:flex-row md:items-center gap-4 p-5 border border-dashed border-border rounded-token-md">
        <div className="flex-1">
          <div className="eyebrow mb-1">{t('exportSection.nextStepLabel')}</div>
          <p className="text-fg text-lg font-semibold">
            {t('exportSection.nextStepTitle')}
          </p>
        </div>
        <ArrowLink href="/multivariate">{t('exportSection.nextStepLink')}</ArrowLink>
      </div>
    </div>
  )
}
