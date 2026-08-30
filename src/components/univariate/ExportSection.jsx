import { useState } from 'react'
import { Download } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Card, CardBody, ArrowLink } from '../ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

export default function ExportSection({ variables }) {
  const { t } = useTranslation('univariate')
  const { sessionId } = useData()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const download = async () => {
    setBusy(true)
    setError(null)
    try {
      await api.univariateExport(sessionId, variables, 'analyse_univariee')
    } catch (e) {
      setError(e.message || t('export.error'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

      <Card>
        <CardBody>
          <div className="flex flex-col md:flex-row md:items-center gap-6">
            <div className="flex-1">
              <div className="eyebrow mb-2">{t('export.reportTitle')}</div>
              <p className="text-sm text-fg leading-relaxed max-w-xl">
                {t(variables.length > 1 ? 'export.reportBody_other' : 'export.reportBody_one', { count: variables.length })}
              </p>
            </div>
            <Button
              variant="primary"
              size="lg"
              icon={Download}
              onClick={download}
              loading={busy}
              disabled={!variables.length}
            >
              {t('export.download')}
            </Button>
          </div>
        </CardBody>
      </Card>

      <div className="flex flex-col md:flex-row md:items-center gap-4 p-5 rounded-token-md border border-dashed border-border">
        <div className="flex-1">
          <div className="eyebrow mb-1">{t('export.nextStepTitle')}</div>
          <p className="text-fg text-[15px] font-medium">{t('export.nextStepBody')}</p>
        </div>
        <ArrowLink href="/bivariate">{t('export.goBivariate')}</ArrowLink>
      </div>
    </div>
  )
}
