import { useCallback, useEffect, useState } from 'react'
import { Sparkles, Play } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button } from '../ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import { fmtInt } from '../../lib/format.js'
import api from '../../lib/api.js'

/**
 * Porte d'entrée alternative à l'import : un jeu de données embarqué,
 * chargeable en un clic.
 *
 * Elle existe parce qu'un visiteur qui arrive sans fichier ne peut rien faire
 * d'une plateforme d'analyse — et que la démonstration publique doit partir de
 * données connues, pas d'un fichier que l'utilisateur devrait trouver puis
 * nettoyer lui-même.
 *
 * Ne s'affiche que tant qu'aucune donnée n'est chargée : une fois la session
 * ouverte, la proposition n'a plus de sens et la place revient au fichier.
 */
export default function DemoDataset() {
  const { t, i18n } = useTranslation('dataProcessing')
  const { sessionId, ingest } = useData()
  const [datasets, setDatasets] = useState([])
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)

  // Les libellés sont résolus côté backend via Accept-Language : un changement
  // de langue doit donc relancer l'appel, pas seulement retraduire l'habillage.
  useEffect(() => {
    let cancelled = false
    api
      .demoList()
      .then((r) => {
        if (!cancelled) setDatasets(Array.isArray(r?.datasets) ? r.datasets : [])
      })
      .catch(() => {
        // Silencieux : l'absence de jeu embarqué n'est pas une erreur pour
        // l'utilisateur, la zone disparaît simplement.
        if (!cancelled) setDatasets([])
      })
    return () => {
      cancelled = true
    }
  }, [i18n.language])

  const load = useCallback(
    async (id) => {
      setBusy(id)
      setError(null)
      try {
        const data = await api.loadDemo(id, sessionId)
        ingest(data, data.filename)
      } catch (e) {
        setError(e.message || t('demo.loadError'))
      } finally {
        setBusy(null)
      }
    },
    [sessionId, ingest, t]
  )

  if (!datasets.length) return null

  return (
    <div className="border border-app bg-inset rounded-token-md p-5">
      <div className="flex items-start gap-3">
        <div className="w-8 h-8 shrink-0 rounded-token bg-surface border border-app flex items-center justify-center">
          <Sparkles size={15} strokeWidth={1.6} className="fg-muted" />
        </div>
        <div className="min-w-0">
          <div className="fg-default text-[14px] font-semibold">{t('demo.title')}</div>
          <p className="fg-muted text-[12.5px] leading-relaxed mt-0.5">{t('demo.subtitle')}</p>
        </div>
      </div>

      <ul className="mt-4 space-y-3">
        {datasets.map((d) => (
          <li
            key={d.id}
            className="flex flex-col lg:flex-row lg:items-center gap-4 rounded-token border border-app bg-surface px-4 py-3.5"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="fg-default text-[13px] font-semibold">{d.label}</span>
                <Badge tone="neutral">
                  {t('demo.meta', {
                    rows: fmtInt(d.n_rows),
                    numeric: d.n_numeric,
                    other: d.n_other,
                  })}
                </Badge>
              </div>
              <p className="fg-default text-[12.5px] italic mt-1.5">{d.question}</p>
              <p className="fg-muted text-[12px] leading-relaxed mt-1">{d.description}</p>
              <p className="fg-subtle text-[11px] font-mono mt-1.5">
                {t('demo.source', { source: d.source })}
              </p>
            </div>
            <div className="shrink-0">
              <Button
                variant="secondary"
                size="sm"
                icon={Play}
                loading={busy === d.id}
                disabled={busy !== null && busy !== d.id}
                onClick={() => load(d.id)}
              >
                {t('demo.load')}
              </Button>
            </div>
          </li>
        ))}
      </ul>

      {error && (
        <div className="mt-3">
          <Alert tone="danger" onClose={() => setError(null)}>
            {error}
          </Alert>
        </div>
      )}
    </div>
  )
}
