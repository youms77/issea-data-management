import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

export default function CTA() {
  return (
    <section className="relative py-20 lg:py-24 border-b border-border bg-canvas">
      <div className="max-w-[1200px] mx-auto px-5 lg:px-8">
        <div className="relative overflow-hidden rounded-token-lg border border-border bg-surface p-8 lg:p-14 shadow-token-sm">
          {/* Halo d'accent discret */}
          <div
            aria-hidden
            className="absolute -top-24 -right-16 w-[360px] h-[360px] blur-3xl pointer-events-none"
            style={{ background: 'radial-gradient(circle, var(--accent-weak), transparent 70%)' }}
          />

          <div className="relative max-w-2xl">
            <div className="eyebrow mb-3">Prêt à commencer ?</div>
            <h2 className="text-[28px] lg:text-[40px] font-semibold leading-[1.08] tracking-[-0.02em] text-fg">
              Téléversez votre premier jeu de données. Le reste suivra.
            </h2>
            <p className="mt-4 text-[15px] text-muted leading-relaxed">
              Aucune installation, aucun code. Importez un fichier et laissez la plateforme
              vous guider, étape par étape.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/data-processing"
                className="group inline-flex items-center gap-2 h-11 px-5 rounded-token text-[14px] font-medium bg-accent text-accent-fg shadow-token-sm hover:bg-accent-hover transition-colors duration-token active:scale-[0.98]"
              >
                Ouvrir le module de traitement
                <ArrowRight size={16} strokeWidth={2} className="transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link
                to="/guide"
                className="inline-flex items-center gap-1.5 h-11 px-4 text-[14px] font-medium text-muted hover:text-fg transition-colors duration-token"
              >
                Consulter le guide
                <ArrowRight size={15} strokeWidth={2} />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
