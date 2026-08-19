/* =============================================================================
   ChartFrame — l'encadré unique de toutes les figures
   -----------------------------------------------------------------------------
   L'application avait quatre encadrés concurrents pour la même intention :
   `ChartPanel` (multivariée), `DiagCard` (modélisation) et deux blocs écrits à
   la main dans les cartes univariée et bivariée. Même besoin, quatre rendus,
   quatre états vides. Celui-ci les remplace.

   Il prend en charge, une fois pour toutes :
     - le titre et son sous-titre ;
     - l'aide « comment lire ce graphique », dans une bulle DÉFILABLE ;
     - les actions du graphique (typiquement le sélecteur de type) ;
     - le téléchargement de l'image et des données tracées ;
     - le plein écran ;
     - la légende et la note de bas de figure (n, méthode, points affichés) ;
     - les états chargement, vide et erreur.

   Ce n'est pas une abstraction de plus : c'est celle qui permet d'en supprimer
   quatre. Tout est facultatif, un appel minimal reste
   `<ChartFrame title="…">{figure}</ChartFrame>`.
   ========================================================================== */

import { Component, useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Download, Maximize2, Sheet, X } from 'lucide-react'
import { Card, InfoPopover, Skeleton, cn } from '../ui.jsx'

export default function ChartFrame({
  title,
  subtitle,
  help,
  actions,
  legend,
  footnote,
  state = 'ready',
  errorMessage,
  emptyReason,
  height = 340,
  /** Nom de fichier proposé au téléchargement, sans extension. */
  fileName = 'figure',
  /** Fonction qui renvoie le contenu CSV des données tracées. Absente : pas de bouton. */
  getCsv,
  /** `false` retire le bouton plein écran (figures déjà pleine hauteur). */
  fullscreen = true,
  /** Avertissement de lisibilité, affiché sous la figure en ton d'alerte douce. */
  warning,
  /** Chiffres clés de la figure (AUC, score de Brier…), en monospace.
      Cet emplacement existe pour une raison précise : ces lignes étaient
      auparavant écrites À L'INTÉRIEUR de la zone de tracé, dont la hauteur est
      fixe. Elles en débordaient et venaient se superposer à la note de bas de
      figure, ce qui rendait les deux textes illisibles. */
  metrics,
  /** `true` : pas de carte autour. Pour une figure déjà logée dans une carte,
      où emboîter une seconde bordure alourdirait la page pour rien. */
  bare = false,
  className = '',
  children,
}) {
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    if (!expanded) return
    const onKey = (e) => {
      if (e.key === 'Escape') setExpanded(false)
    }
    document.addEventListener('keydown', onKey)
    // Le fond ne défile pas pendant que la figure est ouverte en grand.
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [expanded])

  const Shell = bare ? BareShell : Card

  return (
    <>
      <Shell className={className} data-chart-frame="">
        <FrameHeader
          title={title}
          subtitle={subtitle}
          help={help}
          actions={actions}
          fileName={fileName}
          getCsv={getCsv}
          fullscreen={fullscreen}
          bare={bare}
          onExpand={() => setExpanded(true)}
        />
        <FrameBody
          state={state}
          errorMessage={errorMessage}
          emptyReason={emptyReason}
          height={height}
          legend={legend}
          footnote={footnote}
          warning={warning}
          metrics={metrics}
          bare={bare}
        >
          {children}
        </FrameBody>
      </Shell>

      {expanded && (
        <div className="fixed inset-0 z-[70] flex flex-col p-4 sm:p-6">
          <div className="absolute inset-0 glass border-0" onClick={() => setExpanded(false)} aria-hidden="true" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={title || 'Graphique'}
            className="relative flex flex-col w-full h-full bg-surface border border-border rounded-token-lg shadow-token-lg overflow-hidden"
          >
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-border shrink-0">
              <div className="min-w-0">
                <div className="text-[14px] font-semibold text-fg truncate">{title}</div>
                {subtitle && <div className="text-[12px] text-subtle truncate">{subtitle}</div>}
              </div>
              <button
                onClick={() => setExpanded(false)}
                aria-label="Quitter le plein écran"
                className="grid place-items-center w-8 h-8 rounded-token text-subtle hover:text-fg hover:bg-surface-2 transition-colors duration-token"
              >
                <X size={16} strokeWidth={2} />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-auto p-5">
              {/* La figure est rendue une seconde fois, à sa hauteur maximale.
                  Elle lit les mêmes données : rien n'est recalculé. */}
              <FrameBody state={state} errorMessage={errorMessage} emptyReason={emptyReason} height="100%" legend={legend} footnote={footnote} metrics={metrics} fill>
                {children}
              </FrameBody>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

/* Enveloppe sans carte : la figure est déjà dans un conteneur encadré. */
function BareShell({ children, className = '', ...rest }) {
  return <div className={className} {...rest}>{children}</div>
}

/* ---------- En-tête : titre, aide, actions, outils ---------- */

function FrameHeader({ title, subtitle, help, actions, fileName, getCsv, fullscreen, bare, onExpand }) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-start justify-between gap-x-4 gap-y-3',
        bare ? 'pb-3 mb-1' : 'px-5 py-3.5 border-b border-border'
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <h3 className="text-[13.5px] font-semibold text-fg truncate">{title}</h3>
          {help && <InfoPopover ariaLabel={`Comment lire : ${title}`}>{help}</InfoPopover>}
        </div>
        {subtitle && <p className="mt-0.5 text-[12px] text-subtle leading-snug">{subtitle}</p>}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {actions}
        <FrameTools fileName={fileName} getCsv={getCsv} fullscreen={fullscreen} onExpand={onExpand} />
      </div>
    </div>
  )
}

/* Les outils cherchent la figure dans la carte parente au moment du clic. Ce
   détour évite d'imposer une référence à chaque graphique appelant, et il
   fonctionne aussi bien pour un tracé plotly que pour un SVG dessiné à la main
   (mosaïque, nuage de mots). */
function FrameTools({ fileName, getCsv, fullscreen, onExpand }) {
  const ref = useRef(null)
  const [busy, setBusy] = useState(false)

  const findFigure = useCallback(() => {
    // On remonte jusqu'à la carte, puis on redescend vers la figure : cela
    // marche pour un tracé plotly comme pour un SVG dessiné à la main, sans
    // imposer de référence aux composants graphiques eux-mêmes.
    const card = ref.current?.closest('[data-chart-frame]')
    if (!card) return {}
    return {
      plotly: card.querySelector('.js-plotly-plot'),
      svg: card.querySelector('[data-chart-body] svg'),
    }
  }, [])

  const downloadImage = useCallback(async () => {
    const { plotly, svg } = findFigure()
    setBusy(true)
    try {
      if (plotly) {
        const { default: Plotly } = await import('../../lib/plotly.js')
        const { width, height } = plotly.getBoundingClientRect()
        await Plotly.downloadImage(plotly, {
          format: 'png',
          scale: 2,
          width: Math.round(width) || 900,
          height: Math.round(height) || 420,
          filename: fileName,
        })
      } else if (svg) {
        await downloadSvgAsPng(svg, fileName)
      }
    } finally {
      setBusy(false)
    }
  }, [findFigure, fileName])

  const downloadCsv = useCallback(() => {
    const csv = typeof getCsv === 'function' ? getCsv() : null
    if (!csv) return
    // Le BOM UTF-8 est indispensable : sans lui, Excel affiche « MoyennÃ© ».
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' })
    triggerDownload(blob, `${fileName}.csv`)
  }, [getCsv, fileName])

  return (
    <div ref={ref} className="flex items-center gap-0.5">
      <ToolButton label="Télécharger l’image (PNG)" onClick={downloadImage} disabled={busy}>
        <Download size={14} strokeWidth={1.9} />
      </ToolButton>
      {getCsv && (
        <ToolButton label="Télécharger les données tracées (CSV)" onClick={downloadCsv}>
          <Sheet size={14} strokeWidth={1.9} />
        </ToolButton>
      )}
      {fullscreen && (
        <ToolButton label="Afficher en plein écran" onClick={onExpand}>
          <Maximize2 size={14} strokeWidth={1.9} />
        </ToolButton>
      )}
    </div>
  )
}

function ToolButton({ label, onClick, disabled, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={cn(
        'grid place-items-center w-7 h-7 rounded-token text-subtle',
        'hover:text-fg hover:bg-surface-2 transition-colors duration-token',
        'disabled:opacity-40 disabled:cursor-not-allowed',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]'
      )}
    >
      {children}
    </button>
  )
}

/* ---------- Corps : les quatre états possibles ---------- */

function FrameBody({ state, errorMessage, emptyReason, height, legend, footnote, warning, metrics, fill, bare, children }) {
  const style = fill ? { height: '100%', minHeight: 320 } : { height }

  return (
    <div className={cn(!bare && 'p-5', fill && 'h-full flex flex-col')} data-chart-body="">
      {state === 'loading' && (
        <Skeleton className="w-full rounded-token-md" height={typeof height === 'number' ? height : 320} />
      )}

      {state === 'error' && (
        <Placeholder tone="danger">
          {errorMessage || 'Le graphique n’a pas pu être construit.'}
        </Placeholder>
      )}

      {state === 'empty' && (
        <Placeholder>{emptyReason || 'Données insuffisantes pour tracer cette figure.'}</Placeholder>
      )}

      {state === 'ready' && (
        <>
          <div style={style} className={cn(fill && 'flex-1 min-h-0')}>
            <ChartBoundary>{children}</ChartBoundary>
          </div>
          {metrics && (
            <p className="mt-3 font-mono text-[11.5px] text-muted leading-relaxed">{metrics}</p>
          )}
          {legend && <div className="mt-4">{legend}</div>}
          {warning && (
            <p
              className="mt-3 flex items-start gap-1.5 text-[11.5px] leading-relaxed"
              style={{ color: 'var(--warning)' }}
            >
              <AlertTriangle size={12} strokeWidth={2} className="mt-[3px] shrink-0" />
              <span>{warning}</span>
            </p>
          )}
          {footnote && (
            <p className="mt-3 text-[11.5px] text-subtle leading-relaxed">{footnote}</p>
          )}
        </>
      )}
    </div>
  )
}

/* ---------- Filet de sécurité ----------
   Une figure qui échoue ne doit jamais emporter la page avec elle. Sans cette
   barrière, une seule erreur de tracé vidait tout l'écran et l'utilisateur
   perdait aussi ses tests statistiques et son interprétation, qui eux étaient
   parfaitement valides. Le message reste factuel : on ne prétend pas savoir
   pourquoi, on dit que cette figure n'a pas pu être dessinée. */
class ChartBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    // Utile en développement ; la console reste le bon endroit pour le détail.
    console.error('Figure non dessinée :', error)
  }

  componentDidUpdate(prevProps) {
    // Nouvelle figure demandée : on retente.
    if (this.state.failed && prevProps.children !== this.props.children) {
      this.setState({ failed: false })
    }
  }

  render() {
    if (this.state.failed) {
      return (
        <Placeholder>
          Cette figure n’a pas pu être dessinée. Les résultats chiffrés ci-dessous restent valides.
          Essayez un autre type de graphique.
        </Placeholder>
      )
    }
    return this.props.children
  }
}

function Placeholder({ children, tone = 'neutral' }) {
  return (
    <div
      className={cn(
        'grid place-items-center text-center rounded-token-md border border-dashed px-8 py-14',
        tone === 'danger' ? 'border-[var(--danger)]' : 'border-border'
      )}
    >
      <p className={cn('text-[13px] leading-relaxed max-w-sm', tone === 'danger' ? 'text-[var(--danger)]' : 'text-muted')}>
        {children}
      </p>
    </div>
  )
}

/* ---------- Téléchargement ---------- */

function triggerDownload(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Laisser au navigateur le temps de démarrer le téléchargement.
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/* Rastérisation d'un SVG dessiné à la main (mosaïque, cercle de corrélation).
   Les couleurs y sont écrites en `var(--…)`, que le canvas ne sait pas résoudre :
   on les remplace par leur valeur calculée avant la conversion. */
async function downloadSvgAsPng(svg, fileName) {
  const clone = svg.cloneNode(true)
  const cs = getComputedStyle(document.documentElement)
  const resolve = (v) =>
    v.replace(/var\((--[a-z0-9-]+)\)/gi, (_, token) => cs.getPropertyValue(token).trim() || 'currentColor')

  clone.querySelectorAll('*').forEach((node) => {
    for (const attr of ['fill', 'stroke', 'stop-color']) {
      const v = node.getAttribute(attr)
      if (v && v.includes('var(')) node.setAttribute(attr, resolve(v))
    }
  })

  const rect = svg.getBoundingClientRect()
  const w = Math.round(rect.width) || 900
  const h = Math.round(rect.height) || 420
  clone.setAttribute('width', w)
  clone.setAttribute('height', h)
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')

  const source = new XMLSerializer().serializeToString(clone)
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(source)

  await new Promise((resolve2, reject) => {
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = w * 2
      canvas.height = h * 2
      const ctx = canvas.getContext('2d')
      // Fond opaque : un PNG transparent collé dans un document devient illisible.
      ctx.fillStyle = cs.getPropertyValue('--surface').trim() || '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      canvas.toBlob((blob) => {
        if (blob) triggerDownload(blob, `${fileName}.png`)
        resolve2()
      }, 'image/png')
    }
    img.onerror = reject
    img.src = url
  })
}

/* ---------- Aide à la construction du CSV ---------- */

/**
 * Transforme des colonnes et des lignes en CSV séparé par des points-virgules :
 * c'est le séparateur qu'attend Excel en configuration française, où la virgule
 * est le séparateur décimal.
 */
export function toCsv(columns, rows) {
  const esc = (v) => {
    if (v === null || v === undefined) return ''
    const s = String(v)
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [columns.map(esc).join(';'), ...rows.map((r) => r.map(esc).join(';'))].join('\n')
}
