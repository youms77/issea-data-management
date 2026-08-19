import { Upload, Wrench, LineChart, Download } from 'lucide-react'

const FEATURES = [
  { icon: Upload, title: 'Import souple', copy: 'CSV, XLSX, prévisualisation automatique et détection des types.' },
  { icon: Wrench, title: 'Nettoyage fin', copy: 'Valeurs manquantes, valeurs aberrantes, transformations, discrétisation.' },
  { icon: LineChart, title: 'Visualisations', copy: 'Graphiques interactifs : survol, légende, animation d’apparition, export.' },
  { icon: Download, title: 'Export complet', copy: 'Données transformées, tableaux de résultats, modèles et figures.' },
]

export default function Features() {
  return (
    <section id="fonctionnalites" className="relative py-20 lg:py-28 border-b border-border bg-canvas">
      <div className="max-w-[1200px] mx-auto px-5 lg:px-8">
        <div className="max-w-2xl mb-12">
          <div className="eyebrow mb-3">Fonctionnalités</div>
          <h2 className="text-[28px] lg:text-[36px] font-semibold leading-tight tracking-[-0.02em] text-fg">
            Un flux de travail continu, de la donnée au rapport.
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {FEATURES.map((f) => {
            const Icon = f.icon
            return (
              <div key={f.title} className="rounded-token-md border border-border bg-surface p-5 shadow-token-sm">
                <span className="grid place-items-center w-10 h-10 rounded-token mb-4 bg-accent-weak text-accent">
                  <Icon size={19} strokeWidth={1.75} />
                </span>
                <h3 className="text-[16px] font-semibold tracking-tight text-fg mb-1.5">{f.title}</h3>
                <p className="text-[13px] text-muted leading-relaxed">{f.copy}</p>
              </div>
            )
          })}
        </div>

        {/* Citation */}
        <figure className="mt-16 lg:mt-20 rounded-token-md border border-border bg-surface-2 p-8 lg:p-10">
          <blockquote className="text-[20px] lg:text-[26px] font-medium leading-snug tracking-tight text-fg max-w-3xl">
            « Sans données, vous n’êtes qu’une autre personne avec une opinion. »
          </blockquote>
          <figcaption className="mt-4 text-[13px] text-muted">W. Edwards Deming</figcaption>
        </figure>
      </div>
    </section>
  )
}
