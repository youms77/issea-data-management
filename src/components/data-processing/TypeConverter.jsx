import { useMemo, useState } from 'react'
import { useData } from '../../context/DataContext.jsx'
import { Alert, Button, Empty, Input, Label, Panel, PanelBody, PanelHeader, Select, Pill } from '../ui.jsx'
import api from '../../lib/api.js'

const TARGETS = [
  { id: 'to_numeric',  label: 'Numérique',        hint: 'Force la conversion en float/int. Les valeurs non convertibles deviennent NaN.' },
  { id: 'to_datetime', label: 'Date / Heure',     hint: 'Détection automatique, ou format explicite (ex. %d/%m/%Y).' },
  { id: 'to_category', label: 'Catégorielle',     hint: 'Convertit en dtype category, utile pour les variables à modalités fixes.' },
  { id: 'to_string',   label: 'Texte (chaîne)',   hint: 'Force en string, par exemple pour garder un code postal en texte.' },
  { id: 'to_boolean',  label: 'Booléenne',        hint: 'Interprète les valeurs "vrai/faux", personnalisable.' },
]

export default function TypeConverter() {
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

  const tgt = TARGETS.find((t) => t.id === target)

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
        msg: `${column} : ${r.info.before_dtype} → ${r.info.after_dtype}${
          r.info.coerced_to_nan > 0
            ? ` · ${r.info.coerced_to_nan} valeur(s) non convertible(s) passées en NaN`
            : ''
        }`,
      })
    } catch (e) {
      setFeedback({ tone: 'danger', msg: e.message })
    } finally {
      setBusy(false)
    }
  }

  if (!loaded) return <Empty title="Aucun dataset" description="Importez d'abord un fichier." />

  return (
    <div className="space-y-6">
      <p className="text-[14px] fg-muted max-w-2xl">
        La détection automatique des types peut se tromper : par exemple, un code postal
        lu comme entier, ou une date stockée en texte. Forcez la conversion si besoin.
      </p>

      <Panel>
        <PanelBody>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>Colonne</Label>
              <Select value={column} onChange={(e) => setColumn(e.target.value)}>
                <option value="">Choisir…</option>
                {columns.map((c) => (
                  <option key={c} value={c}>
                    {c} {summary?.dtypes?.[c] ? `(${summary.dtypes[c]})` : ''}
                  </option>
                ))}
              </Select>
              {currentDtype && (
                <div className="mt-2 flex items-center gap-2">
                  <span className="eyebrow fg-subtle">Type actuel</span>
                  <Pill>{currentDtype}</Pill>
                </div>
              )}
            </div>
            <div>
              <Label>Convertir en</Label>
              <Select value={target} onChange={(e) => setTarget(e.target.value)} disabled={!column}>
                <option value="">Choisir le nouveau type…</option>
                {TARGETS.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </Select>
              {tgt && <p className="text-[12px] fg-muted mt-2">{tgt.hint}</p>}
            </div>
          </div>

          {/* Advanced: datetime format */}
          {target === 'to_datetime' && (
            <div className="mt-4 pt-4 border-t border-app grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Format (facultatif)</Label>
                <Input
                  value={dtFormat}
                  onChange={(e) => setDtFormat(e.target.value)}
                  placeholder="ex. %d/%m/%Y ou %Y-%m-%d %H:%M"
                />
                <div className="text-[11px] fg-subtle mt-1">
                  Laissez vide pour la détection automatique.
                </div>
              </div>
            </div>
          )}

          {/* Advanced: boolean truthy values */}
          {target === 'to_boolean' && (
            <div className="mt-4 pt-4 border-t border-app">
              <Label>Valeurs considérées comme <span className="font-mono">vrai</span></Label>
              <Input value={trueValues} onChange={(e) => setTrueValues(e.target.value)} />
              <div className="text-[11px] fg-subtle mt-1">
                Toutes les autres valeurs seront interprétées comme faux.
                Séparez par des virgules, insensible à la casse.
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
              Appliquer la conversion
            </Button>
          </div>

          {feedback && <div className="mt-4"><Alert tone={feedback.tone}>{feedback.msg}</Alert></div>}
        </PanelBody>
      </Panel>
    </div>
  )
}
