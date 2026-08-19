import { useState } from 'react'
import { Download } from 'lucide-react'
import { Alert, ArrowLink, Button, Panel, PanelBody } from '../ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

export default function ExportSection({ analysis }) {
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
      setError(e.message || "Erreur lors de l'export")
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
              <div className="eyebrow mb-2">Rapport Excel</div>
              <p className="text-sm text-fg leading-relaxed max-w-xl">
                Quatre feuilles : une <span className="text-accent">synthèse</span> du couple
                (<span className="font-mono text-[12px]">{analysis.x}</span> ×{' '}
                <span className="font-mono text-[12px]">{analysis.y}</span>), les{' '}
                <span className="text-accent">tests</span> calculés, les{' '}
                <span className="text-accent">tailles d'effet</span>, et l'
                <span className="text-accent">interprétation</span> avec les recommandations.
                Une cinquième feuille (table de contingence, statistiques par groupe ou résidus
                de régression) est ajoutée selon le type d'analyse.
              </p>
            </div>
            <Button
              variant="primary"
              size="lg"
              icon={Download}
              onClick={download}
              loading={busy}
            >
              Télécharger
            </Button>
          </div>
        </PanelBody>
      </Panel>

      <div className="flex flex-col md:flex-row md:items-center gap-4 p-5 border border-dashed border-border rounded-token-md">
        <div className="flex-1">
          <div className="eyebrow mb-1">Prochaine étape</div>
          <p className="text-fg text-lg font-semibold">
            Élargissez à plus de deux variables.
          </p>
        </div>
        <ArrowLink href="/multivariate">Analyse multivariée</ArrowLink>
      </div>
    </div>
  )
}
