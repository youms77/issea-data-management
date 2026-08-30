import { useState } from 'react'
import { Edit3, Trash2, Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useData } from '../../context/DataContext.jsx'
import { Alert, Button, Empty, Input, Label, Panel, PanelBody, PanelHeader, Select } from '../ui.jsx'
import api from '../../lib/api.js'

export default function ColumnManagement() {
  const { t } = useTranslation('dataProcessing')
  const { loaded } = useData()
  if (!loaded) return <Empty title={t('columns.empty')} description={t('columns.emptyBody')} />

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <RenamePanel />
      <DropPanel />
    </div>
  )
}

function RenamePanel() {
  const { t } = useTranslation('dataProcessing')
  const { sessionId, columns, refresh } = useData()
  const [oldName, setOldName] = useState('')
  const [newName, setNewName] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)

  const submit = async () => {
    if (!oldName || !newName.trim()) return
    setBusy(true)
    setFeedback(null)
    try {
      await api.renameColumn(sessionId, oldName, newName.trim())
      await refresh()
      setFeedback({ tone: 'success', msg: t('columns.renamed', { oldName, newName }) })
      setOldName('')
      setNewName('')
    } catch (e) {
      setFeedback({ tone: 'danger', msg: e.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel>
      <PanelHeader aside={<Edit3 size={14} strokeWidth={1.5} />}>
        {t('columns.renameTitle')}
      </PanelHeader>
      <PanelBody>
        <div className="space-y-4">
          <div>
            <Label>{t('columns.existingColumn')}</Label>
            <Select value={oldName} onChange={(e) => setOldName(e.target.value)}>
              <option value="">{t('columns.choose')}</option>
              {columns.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>{t('columns.newName')}</Label>
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t('columns.newNamePlaceholder')}
            />
          </div>
          <Button onClick={submit} loading={busy} disabled={!oldName || !newName.trim()}>
            {t('columns.rename')}
          </Button>
          {feedback && <Alert tone={feedback.tone}>{feedback.msg}</Alert>}
        </div>
      </PanelBody>
    </Panel>
  )
}

function DropPanel() {
  const { t } = useTranslation('dataProcessing')
  const { sessionId, columns, refresh } = useData()
  const [selected, setSelected] = useState(new Set())
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [confirming, setConfirming] = useState(false)

  const toggle = (c) => {
    const next = new Set(selected)
    next.has(c) ? next.delete(c) : next.add(c)
    setSelected(next)
  }

  const doDrop = async () => {
    if (selected.size === 0) return
    setBusy(true)
    setFeedback(null)
    try {
      const r = await api.dropColumns(sessionId, Array.from(selected))
      await refresh()
      setFeedback({ tone: 'success', msg: t('columns.dropped', { count: r.dropped.length }) })
      setSelected(new Set())
      setConfirming(false)
    } catch (e) {
      setFeedback({ tone: 'danger', msg: e.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel>
      <PanelHeader aside={<Trash2 size={14} strokeWidth={1.5} />}>
        {t('columns.dropTitle')}
      </PanelHeader>
      <PanelBody>
        <Label>{t('columns.columnsToDrop')}</Label>
        <div className="border border-app rounded-token max-h-56 overflow-y-auto bg-surface">
          {columns.map((c) => {
            const isOn = selected.has(c)
            return (
              <button
                key={c}
                onClick={() => toggle(c)}
                aria-pressed={isOn}
                className={`w-full text-left px-3 py-2 text-[13px] border-b border-app last:border-b-0 transition-colors flex items-center gap-3 ${
                  isOn ? 'bg-inset fg-default' : 'fg-muted hover:fg-default hover:bg-inset'
                }`}
              >
                <span
                  className="inline-flex items-center justify-center w-3.5 h-3.5 border shrink-0 rounded-[3px]"
                  style={
                    isOn
                      ? { background: 'var(--accent)', borderColor: 'var(--accent)', color: 'var(--accent-fg)' }
                      : { borderColor: 'var(--border-strong)' }
                  }
                >
                  {isOn && <Check size={11} strokeWidth={3} />}
                </span>
                <span className="truncate">{c}</span>
              </button>
            )
          })}
        </div>
        <div className="mt-4 flex items-center gap-3">
          <Button
            variant={confirming ? 'accent' : 'ghost'}
            onClick={() => (confirming ? doDrop() : setConfirming(true))}
            loading={busy}
            disabled={selected.size === 0}
          >
            {confirming ? t('columns.confirmDrop', { count: selected.size }) : t('columns.drop', { count: selected.size })}
          </Button>
          {confirming && (
            <button
              className="text-[12px] fg-subtle hover:fg-default"
              onClick={() => setConfirming(false)}
            >
              {t('columns.cancel')}
            </button>
          )}
        </div>
        {feedback && <div className="mt-3"><Alert tone={feedback.tone}>{feedback.msg}</Alert></div>}
      </PanelBody>
    </Panel>
  )
}
