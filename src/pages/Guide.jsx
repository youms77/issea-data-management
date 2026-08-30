/* =============================================================================
   Guide de démarrage
   -----------------------------------------------------------------------------
   Ce n'est ni une documentation exhaustive, ni une plaquette. C'est ce qu'on
   aurait voulu lire avant de se tromper : l'ordre dans lequel prendre les
   modules, ce que chacun sert à décider, et les quelques règles de méthode que
   l'application impose sans les cacher.

   Volontairement en une seule page, sans dépendance ni appel réseau : le guide
   doit rester consultable même quand aucune donnée n'est chargée, et même
   quand le backend est arrêté.
   ========================================================================== */

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  AlertTriangle, ArrowRight, BarChart3, Boxes, Brain, ChevronDown, Database,
  FileSpreadsheet, Layers, Lightbulb, ShieldCheck, Sparkles,
} from 'lucide-react'
import PageShell from '../components/PageShell.jsx'
import { Badge, Card, CardBody, Panel, PanelBody, PanelHeader, cn } from '../components/ui.jsx'

/* ---------------------------------------------------------------------------
   Le parcours, module par module — codes + éléments statiques seulement
   (icône, route, numéro). Les textes suivent la langue via t('guide:...').
--------------------------------------------------------------------------- */

const JOURNEY_MODULE_CODES = [
  { code: 'pretraitement', to: '/data-processing', icon: Database, step: '1' },
  { code: 'univariee', to: '/univariate', icon: BarChart3, step: '2' },
  { code: 'bivariee', to: '/bivariate', icon: Layers, step: '3' },
  { code: 'multivariee', to: '/multivariate', icon: Boxes, step: '4' },
  { code: 'modelisation', to: '/modeling', icon: Brain, step: '5' },
]

const FIRST_ANALYSIS_STEP_CODES = [
  { code: 'import', icon: FileSpreadsheet },
  { code: 'verifyTypes', icon: ShieldCheck },
  { code: 'lookVariable', icon: BarChart3 },
  { code: 'crossVariables', icon: Layers },
  { code: 'model', icon: Brain },
]

/* ---------------------------------------------------------------------------
   Page
--------------------------------------------------------------------------- */

export default function Guide() {
  const { t } = useTranslation('guide')
  return (
    <PageShell
      title={t('pageTitle')}
      description={t('pageDescription')}
    >
      <div className="space-y-10">
        <FirstAnalysis />
        <Journey />
        <Families />
        <Guardrails />
        <Faq />
      </div>
    </PageShell>
  )
}

/* ---------- Première analyse en cinq minutes ---------- */

function FirstAnalysis() {
  const { t } = useTranslation('guide')

  return (
    <section>
      <SectionTitle
        eyebrow={t('firstAnalysis.eyebrow')}
        title={t('firstAnalysis.title')}
        subtitle={t('firstAnalysis.subtitle')}
      />

      <ol className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {FIRST_ANALYSIS_STEP_CODES.map((s, i) => (
          <li key={s.code}>
            <Card className="h-full">
              <CardBody className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <span className="grid place-items-center w-8 h-8 rounded-token bg-accent-weak text-accent shrink-0">
                    <s.icon size={16} strokeWidth={1.8} />
                  </span>
                  <span className="text-[11px] font-mono text-subtle">{t('firstAnalysis.stepLabel', { n: i + 1 })}</span>
                </div>
                <h3 className="text-[14px] font-semibold text-fg">{t(`firstAnalysis.steps.${s.code}.title`)}</h3>
                <p className="text-[13px] text-muted leading-relaxed">{t(`firstAnalysis.steps.${s.code}.body`)}</p>
              </CardBody>
            </Card>
          </li>
        ))}

        <li>
          <Link
            to="/data-processing"
            className={cn(
              'group h-full flex flex-col justify-center gap-2 rounded-token-md border border-dashed',
              'border-border bg-surface p-5 transition-all duration-token',
              'hover:border-[var(--accent)] hover:bg-accent-weak',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
            )}
          >
            <span className="text-[14px] font-semibold text-fg group-hover:text-accent">
              {t('firstAnalysis.startNow')}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
              {t('firstAnalysis.startImport')}
              <ArrowRight size={14} className="transition-transform duration-token group-hover:translate-x-0.5" />
            </span>
          </Link>
        </li>
      </ol>
    </section>
  )
}

/* ---------- Le parcours ---------- */

function Journey() {
  const { t } = useTranslation('guide')
  return (
    <section>
      <SectionTitle
        eyebrow={t('journey.eyebrow')}
        title={t('journey.title')}
        subtitle={t('journey.subtitle')}
      />

      <div className="space-y-3">
        {JOURNEY_MODULE_CODES.map((m) => (
          <ModuleCard key={m.code} module={m} />
        ))}
      </div>
    </section>
  )
}

function ModuleCard({ module: m }) {
  const { t } = useTranslation('guide')
  const [open, setOpen] = useState(false)
  const tips = t(`journey.modules.${m.code}.tips`, { returnObjects: true })

  return (
    <Card>
      <CardBody className="space-y-3">
        <div className="flex flex-wrap items-start gap-3">
          <span className="grid place-items-center w-9 h-9 rounded-token bg-surface-2 text-muted shrink-0">
            <m.icon size={17} strokeWidth={1.8} />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono text-subtle">{t('journey.moduleLabel', { n: m.step })}</span>
              <h3 className="text-[15px] font-semibold text-fg">{t(`journey.modules.${m.code}.title`)}</h3>
            </div>
            <p className="mt-0.5 text-[13px] text-accent">{t(`journey.modules.${m.code}.question`)}</p>
            <p className="mt-2 text-[13px] text-muted leading-relaxed">{t(`journey.modules.${m.code}.body`)}</p>
          </div>

          <Link
            to={m.to}
            className="inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-accent
                       transition-colors duration-token shrink-0 rounded-token px-1
                       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            {t('journey.open')} <ArrowRight size={13} />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="inline-flex items-center gap-1.5 text-[12px] text-subtle hover:text-muted
                     transition-colors duration-token rounded-token px-1
                     focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        >
          <Lightbulb size={13} strokeWidth={1.8} />
          {open ? t('journey.hideTips') : t('journey.showTips')}
          <ChevronDown size={12} className={cn('transition-transform duration-token', open && 'rotate-180')} />
        </button>

        {open && (
          <ul className="space-y-1.5 border-t border-border pt-3">
            {tips.map((tip, i) => (
              <li key={i} className="flex gap-2 text-[12.5px] text-muted leading-relaxed">
                <span className="mt-[7px] w-1 h-1 rounded-full bg-[var(--fg-subtle)] shrink-0" aria-hidden="true" />
                {tip}
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}

/* ---------- Familles de modèles ---------- */

function Families() {
  const { t } = useTranslation('guide')
  const items = t('families.items', { returnObjects: true })

  return (
    <section>
      <SectionTitle
        eyebrow={t('families.eyebrow')}
        title={t('families.title')}
        subtitle={t('families.subtitle')}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {items.map((f) => (
          <Card key={f.title}>
            <CardBody className="space-y-2">
              <div className="flex items-center gap-2">
                <Sparkles size={14} className="text-subtle shrink-0" strokeWidth={1.8} aria-hidden="true" />
                <h3 className="text-[14px] font-semibold text-fg">{f.title}</h3>
              </div>
              <p className="text-[13px] text-accent">{f.when}</p>
              <p className="text-[12.5px] text-muted leading-relaxed">{f.detail}</p>
            </CardBody>
          </Card>
        ))}
      </div>
    </section>
  )
}

/* ---------- Garde-fous ---------- */

function Guardrails() {
  const { t } = useTranslation('guide')
  const items = t('guardrails.items', { returnObjects: true })

  return (
    <section>
      <SectionTitle
        eyebrow={t('guardrails.eyebrow')}
        title={t('guardrails.title')}
        subtitle={t('guardrails.subtitle')}
      />

      <Panel>
        <PanelHeader aside={<Badge tone="neutral">{t('guardrails.panelBadge')}</Badge>}>
          {t('guardrails.panelHeader')}
        </PanelHeader>
        <PanelBody className="p-0">
          <ul className="divide-y divide-[var(--border)]">
            {items.map((g) => (
              <li key={g.title} className="flex gap-3 px-4 py-3.5">
                <ShieldCheck size={15} className="text-subtle shrink-0 mt-0.5" strokeWidth={1.8} aria-hidden="true" />
                <div className="min-w-0">
                  <h3 className="text-[13.5px] font-semibold text-fg">{g.title}</h3>
                  <p className="mt-0.5 text-[12.5px] text-muted leading-relaxed">{g.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </PanelBody>
      </Panel>

      <div className="mt-3 rounded-token-md border border-border bg-surface-2 px-4 py-3">
        <div className="flex items-start gap-2.5">
          <AlertTriangle size={15} className="text-subtle shrink-0 mt-0.5" strokeWidth={1.8} aria-hidden="true" />
          <p className="text-[12.5px] text-muted leading-relaxed">
            {t('guardrails.footnote')}
          </p>
        </div>
      </div>
    </section>
  )
}

/* ---------- FAQ ---------- */

function Faq() {
  const { t } = useTranslation('guide')
  const items = t('faq.items', { returnObjects: true })

  return (
    <section>
      <SectionTitle
        eyebrow={t('faq.eyebrow')}
        title={t('faq.title')}
        subtitle={t('faq.subtitle')}
      />

      <div className="space-y-2">
        {items.map((item) => (
          <FaqItem key={item.q} question={item.q} answer={item.a} />
        ))}
      </div>
    </section>
  )
}

function FaqItem({ question, answer }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="rounded-token-md border border-border bg-surface overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left
                   transition-colors duration-token hover:bg-surface-2
                   focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      >
        <span className="text-[13.5px] font-medium text-fg">{question}</span>
        <ChevronDown
          size={15}
          className={cn('text-subtle shrink-0 transition-transform duration-token', open && 'rotate-180')}
        />
      </button>
      {open && (
        <div className="px-4 pb-3.5 pt-0 border-t border-border">
          <p className="mt-3 text-[13px] text-muted leading-relaxed">{answer}</p>
        </div>
      )}
    </div>
  )
}

/* ---------- Titre de section ---------- */

function SectionTitle({ eyebrow, title, subtitle }) {
  return (
    <div className="mb-4">
      <div className="flex items-center gap-2.5 mb-2">
        <span className="h-px w-6" style={{ background: 'var(--accent)' }} aria-hidden="true" />
        <span className="eyebrow text-accent">{eyebrow}</span>
      </div>
      <h2 className="text-[19px] lg:text-[20px] font-semibold tracking-tight text-fg">{title}</h2>
      {subtitle && <p className="mt-1 text-[13.5px] text-muted max-w-2xl leading-relaxed">{subtitle}</p>}
    </div>
  )
}
