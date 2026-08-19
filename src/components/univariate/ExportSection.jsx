import { useState } from 'react'
import { Download } from 'lucide-react'
import { Alert, Button, Card, CardBody, ArrowLink } from '../ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

export default function ExportSection({ variables }) {
  const { sessionId } = useData()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const download = async () => {
    setBusy(true)
    setError(null)
    try {
      await api.univariateExport(sessionId, variables, 'analyse_univariee')
    } catch (e) {
      setError(e.message || "Erreur lors de l'export")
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
              <div className="eyebrow mb-2">Rapport Excel</div>
              <p className="text-sm text-fg leading-relaxed max-w-xl">
                Une feuille de synthèse récapitulant les {variables.length} variable
                {variables.length > 1 ? 's' : ''} analysée{variables.length > 1 ? 's' : ''}, puis
                une feuille par variable avec les percentiles (quantitatif) ou les effectifs par
                modalité (qualitatif).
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
              Télécharger
            </Button>
          </div>
        </CardBody>
      </Card>

      <div className="flex flex-col md:flex-row md:items-center gap-4 p-5 rounded-token-md border border-dashed border-border">
        <div className="flex-1">
          <div className="eyebrow mb-1">Prochaine étape</div>
          <p className="text-fg text-[15px] font-medium">Explorez les relations entre variables.</p>
        </div>
        <ArrowLink href="/bivariate">Analyse bivariée</ArrowLink>
      </div>
    </div>
  )
}
