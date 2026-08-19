import { useState } from 'react'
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
  const { sessionId } = useData()
  const [includePrechecks, setIncludePrechecks] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  if (!run) {
    return (
      <Empty
        icon={FileText}
        title="Entraînez d'abord un modèle"
        description="Le rapport reprend la configuration, les vérifications, les métriques et les coefficients d'un modèle entraîné."
      />
    )
  }

  const exportReport = async () => {
    setLoading(true); setError(null)
    try {
      await api.modeling.exportReport(sessionId, run.run_id, 'rapport_modele', { includePrechecks })
    } catch (e) {
      setError(e.message || "L'export du rapport a échoué")
    } finally {
      setLoading(false)
    }
  }

  return (
    <Panel>
      <PanelHeader aside={<span className="font-mono">{run.label}</span>}>
        Exporter le rapport de résultats
      </PanelHeader>
      <PanelBody className="space-y-4">
        {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

        <p className="text-[13px] text-muted leading-relaxed max-w-2xl">
          Le rapport rassemble dans un fichier HTML autonome (imprimable en PDF depuis votre
          navigateur) : la configuration du modèle, ses hypothèses, les vérifications préalables,
          les hyperparamètres, les métriques de validation, la comparaison à la baseline et, s'il a
          été figé, les résultats sur le jeu de test.
        </p>

        <label className="inline-flex items-center gap-2 text-[13px] text-fg cursor-pointer select-none">
          <input
            type="checkbox"
            checked={includePrechecks}
            onChange={(e) => setIncludePrechecks(e.target.checked)}
            className="w-4 h-4 rounded border-border accent-[var(--accent)]"
          />
          Inclure les vérifications préalables
        </label>

        <div>
          <Button icon={FileDown} loading={loading} onClick={exportReport}>
            Exporter le rapport
          </Button>
        </div>
      </PanelBody>
    </Panel>
  )
}
