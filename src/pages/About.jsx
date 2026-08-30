/* =============================================================================
   ISSEA Data Management — À propos
   -----------------------------------------------------------------------------
   Trois blocs, dans cet ordre :
     1. ce qu'est la plateforme et d'où elle vient ;
     2. l'auteur : portrait + présentation brève (c'est la page d'une
        application, pas un CV) ;
     3. les quatre partis pris qu'elle s'impose réellement.

   Rien ici qui ne soit vérifiable dans le code : chaque principe énoncé décrit
   un comportement effectif de l'application, pas une intention.
   Les moyens de contact vivent dans le pied de page, pas ici.
   ========================================================================== */

import { Link } from 'react-router-dom'
import { ArrowRight, Compass, ShieldCheck, Sparkles, Download } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import Footer from '../components/Footer.jsx'

const PRINCIPLE_CODES = [
  { code: 'modules', icon: Compass },
  { code: 'noInvented', icon: ShieldCheck },
  { code: 'assistant', icon: Sparkles },
  { code: 'export', icon: Download },
]

export default function About() {
  return (
    <main className="bg-canvas text-fg">
      <Header />
      <Author />
      <Principles />
      <Cta />
      <Footer />
    </main>
  )
}

/* ---------- Bandeau ---------- */

function Header() {
  const { t } = useTranslation('about')
  return (
    <section className="relative overflow-hidden border-b border-border">
      <div aria-hidden className="absolute inset-0 bg-issea pointer-events-none" />
      <div aria-hidden className="absolute inset-0 bg-grid opacity-40 pointer-events-none" />

      <div className="relative max-w-[1200px] mx-auto px-5 lg:px-8 py-20 lg:py-24">
        <div className="eyebrow mb-3">{t('eyebrow')}</div>
        <h1 className="max-w-2xl text-[32px] sm:text-[42px] lg:text-[48px] font-semibold leading-[1.08] tracking-[-0.02em] text-fg">
          {t('title')}
        </h1>
        <p className="mt-6 max-w-xl text-[15px] lg:text-[16px] leading-relaxed text-muted">
          {t('intro')}
        </p>
      </div>
    </section>
  )
}

/* ---------- L'auteur ---------- */

function Author() {
  const { t } = useTranslation('about')
  return (
    <section className="border-b border-border">
      <div className="max-w-[860px] mx-auto px-5 lg:px-8 py-16 lg:py-20">
        <div className="eyebrow mb-3">{t('author.eyebrow')}</div>
        <h2 className="text-[24px] font-semibold tracking-tight text-fg mb-4">
          {t('author.title')}
        </h2>
        {/* Portrait à gauche, texte à droite. Sous le point de rupture `sm`,
            la grille repasse à une colonne : la photo se place AU-DESSUS du
            texte au lieu de lui voler la largeur sur un écran de téléphone.
            L'image garde son ratio natif (338 x 370) : `h-auto` plutôt qu'un
            `aspect-*` forcé, donc aucun recadrage du visage. */}
        <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] gap-8 items-start">
          <figure className="max-w-[190px]">
            <img
              src="/YBJ.png"
              alt={t('author.photoAlt')}
              className="w-full h-auto rounded-token-md border border-border shadow-token-sm"
            />
            <figcaption className="mt-3">
              <span className="block text-[13px] font-medium text-fg leading-snug">
                {t('author.cardName')}
              </span>
              <span className="block text-[11.5px] text-subtle leading-snug mt-0.5">
                {t('author.cardRole')}
              </span>
              <span className="block text-[11.5px] text-subtle leading-snug">
                {t('author.cardPromo')}
              </span>
            </figcaption>
          </figure>
          <div className="text-[14px] text-muted leading-relaxed space-y-3">
            <p>
              {t('author.p1Before')}<span className="text-fg font-medium">{t('author.name')}</span>
              {t('author.p1After')}
            </p>
            <p>{t('author.p2')}</p>
            <p>{t('author.p3')}</p>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ---------- Les quatre partis pris ---------- */

function Principles() {
  const { t } = useTranslation('about')
  return (
    <section className="border-b border-border">
      <div className="max-w-[1200px] mx-auto px-5 lg:px-8 py-16 lg:py-20">
        <div className="max-w-2xl mb-10">
          <div className="eyebrow mb-3">{t('principlesEyebrow')}</div>
          <h2 className="text-[24px] lg:text-[30px] font-semibold leading-tight tracking-[-0.02em] text-fg">
            {t('principlesHeading')}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {PRINCIPLE_CODES.map((p) => {
            const Icon = p.icon
            return (
              <div
                key={p.code}
                className="rounded-token-md border border-border bg-surface p-6 shadow-token-sm"
              >
                <span className="grid place-items-center w-10 h-10 rounded-token mb-4 bg-accent-weak text-accent">
                  <Icon size={19} strokeWidth={1.75} />
                </span>
                <h3 className="text-[16px] font-semibold tracking-tight text-fg mb-2">{t(`principles.${p.code}.title`)}</h3>
                <p className="text-[13.5px] text-muted leading-relaxed">{t(`principles.${p.code}.text`)}</p>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

/* ---------- Invitation finale ---------- */

function Cta() {
  const { t } = useTranslation('about')
  return (
    <section className="border-b border-border">
      <div className="max-w-[1200px] mx-auto px-5 lg:px-8 py-16 lg:py-20">
        <div className="rounded-token-md border border-border bg-surface-2 p-8 lg:p-10 flex flex-col sm:flex-row sm:items-center gap-6">
          <div className="flex-1">
            <h2 className="text-[20px] lg:text-[24px] font-semibold tracking-tight text-fg">
              {t('ctaHeading')}
            </h2>
            <p className="mt-2 text-[14px] text-muted leading-relaxed max-w-xl">
              {t('ctaBody')}
            </p>
          </div>
          <Link
            to="/data-processing"
            className="group inline-flex items-center gap-2 h-11 px-5 shrink-0 rounded-token text-[14px] font-medium bg-accent text-accent-fg shadow-token-sm hover:bg-accent-hover transition-colors duration-token active:scale-[0.98]"
          >
            {t('ctaButton')}
            <ArrowRight size={16} strokeWidth={2} className="transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </section>
  )
}
