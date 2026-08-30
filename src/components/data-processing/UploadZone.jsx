import { useRef, useState } from 'react'
import { Upload, File as FileIcon, Trash2, RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Pill } from '../ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import DemoDataset from './DemoDataset.jsx'
import api from '../../lib/api.js'

const ACCEPT = '.csv,.xlsx,.xls'
const MAX_SIZE = 100 * 1024 * 1024 // 100 Mo

export default function UploadZone() {
  const { t } = useTranslation('dataProcessing')
  const { sessionId, filename, loaded, ingest, reset } = useData()
  const inputRef = useRef(null)
  const [dragOver, setDragOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const onFiles = async (files) => {
    setError(null)
    if (!files || !files.length) return
    const file = files[0]
    if (file.size > MAX_SIZE) {
      setError(t('upload.tooLarge'))
      return
    }
    setBusy(true)
    try {
      const data = await api.upload(file, sessionId)
      ingest(data, file.name)
    } catch (e) {
      setError(e.message || t('upload.loadError'))
    } finally {
      setBusy(false)
    }
  }

  if (loaded) {
    // État compact — fichier chargé
    return (
      <div className="flex flex-col md:flex-row md:items-center gap-4 border border-app bg-inset rounded-token-md p-5">
        <div className="flex items-center gap-4 flex-1 min-w-0">
          <div className="w-10 h-10 shrink-0 rounded-token bg-surface border border-app flex items-center justify-center">
            <FileIcon size={18} strokeWidth={1.5} className="fg-muted" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="fg-default text-base font-semibold truncate">{filename}</div>
            <div className="flex items-center gap-2 mt-1">
              <Pill tone="success">{t('upload.loaded')}</Pill>
              <span className="font-mono text-[11px] fg-subtle">
                {t('upload.session', { id: sessionId?.slice(0, 8) })}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={RotateCcw}
            onClick={() => inputRef.current?.click()}
            loading={busy}
          >
            {t('upload.replace')}
          </Button>
          <Button variant="ghost" size="sm" icon={Trash2} onClick={reset}>
            {t('upload.newSession')}
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            className="hidden"
            onChange={(e) => onFiles(e.target.files)}
          />
        </div>
        {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          onFiles(e.dataTransfer.files)
        }}
        onClick={() => inputRef.current?.click()}
        className={`relative cursor-pointer border border-dashed rounded-token-md transition-colors duration-150
          ${dragOver ? 'border-strong bg-inset' : 'border-app hover:border-strong'}`}
      >
        <div className="p-12 lg:p-14 text-center">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full border border-app mb-5 bg-surface fg-muted">
            <Upload size={20} strokeWidth={1.5} />
          </div>
          <div className="fg-default text-xl font-semibold mb-1.5">
            {t('upload.dropHere')}
          </div>
          <p className="fg-muted text-[13px] mb-6 max-w-md mx-auto leading-relaxed">
            {t('upload.orBrowse', { csv: 'CSV', xlsx: 'XLSX' })}
          </p>
          <div className="inline-flex items-center gap-3">
            <Button loading={busy}>{t('upload.browse')}</Button>
            <span className="font-mono text-[11px] fg-subtle">{t('upload.orDrag')}</span>
          </div>
        </div>

        {/* Coins discrets */}
        <span className="absolute top-0 left-0 w-3 h-3 border-t border-l border-strong" />
        <span className="absolute top-0 right-0 w-3 h-3 border-t border-r border-strong" />
        <span className="absolute bottom-0 left-0 w-3 h-3 border-b border-l border-strong" />
        <span className="absolute bottom-0 right-0 w-3 h-3 border-b border-r border-strong" />

        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => onFiles(e.target.files)}
        />
      </div>

      {error && (
        <Alert tone="danger" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Sous la zone de dépôt, jamais dedans : c'est une seconde porte
          d'entrée pour qui n'a pas de fichier, pas une option de l'import. */}
      <DemoDataset />
    </div>
  )
}
