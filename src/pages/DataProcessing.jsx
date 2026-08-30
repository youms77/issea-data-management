import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import Sidebar from '../components/data-processing/Sidebar.jsx'
import UploadZone from '../components/data-processing/UploadZone.jsx'
import DataOverview from '../components/data-processing/DataOverview.jsx'
import ColumnManagement from '../components/data-processing/ColumnManagement.jsx'
import TypeConverter from '../components/data-processing/TypeConverter.jsx'
import CategoricalExplorer from '../components/data-processing/CategoricalExplorer.jsx'
import Discretizer from '../components/data-processing/Discretizer.jsx'
import MissingValues from '../components/data-processing/MissingValues.jsx'
import OutliersPanel from '../components/data-processing/OutliersPanel.jsx'
import Preparer from '../components/data-processing/Preparer.jsx'
import Exporter from '../components/data-processing/Exporter.jsx'
import { Section } from '../components/ui.jsx'
import { DataProvider, useData } from '../context/DataContext.jsx'

export default function DataProcessingPage() {
  return (
    <DataProvider>
      <Inner />
    </DataProvider>
  )
}

function Inner() {
  const { t } = useTranslation('dataProcessing')
  const { loaded } = useData()

  return (
    <main className="relative">
      <PageHeader />

      <div className="max-w-[1400px] mx-auto px-6 lg:px-10 pb-32">
        <div className="flex gap-12">
          <Sidebar />

          <div className="flex-1 min-w-0 pt-8">
            <Section
              id="import"
              num="01" total={10}
              eyebrow={t('page.steps.import.eyebrow')}
              title={t('page.steps.import.title')}
              subtitle={t('page.steps.import.subtitle')}
            >
              <UploadZone />
            </Section>

            <Section
              id="overview"
              num="02" total={10}
              eyebrow={t('page.steps.overview.eyebrow')}
              title={t('page.steps.overview.title')}
              subtitle={t('page.steps.overview.subtitle')}
              disabled={!loaded}
            >
              <DataOverview />
            </Section>

            <Section
              id="columns"
              num="03" total={10}
              eyebrow={t('page.steps.columns.eyebrow')}
              title={t('page.steps.columns.title')}
              subtitle={t('page.steps.columns.subtitle')}
              disabled={!loaded}
            >
              <ColumnManagement />
            </Section>

            <Section
              id="types"
              num="04" total={10}
              eyebrow={t('page.steps.types.eyebrow')}
              title={t('page.steps.types.title')}
              subtitle={t('page.steps.types.subtitle')}
              disabled={!loaded}
            >
              <TypeConverter />
            </Section>

            <Section
              id="categorical"
              num="05" total={10}
              eyebrow={t('page.steps.categorical.eyebrow')}
              title={t('page.steps.categorical.title')}
              subtitle={t('page.steps.categorical.subtitle')}
              disabled={!loaded}
            >
              <CategoricalExplorer />
            </Section>

            <Section
              id="discretize"
              num="06" total={10}
              eyebrow={t('page.steps.discretize.eyebrow')}
              title={t('page.steps.discretize.title')}
              subtitle={t('page.steps.discretize.subtitle')}
              disabled={!loaded}
            >
              <Discretizer />
            </Section>

            <Section
              id="missing"
              num="07" total={10}
              eyebrow={t('page.steps.missing.eyebrow')}
              title={t('page.steps.missing.title')}
              subtitle={t('page.steps.missing.subtitle')}
              disabled={!loaded}
            >
              <MissingValues />
            </Section>

            <Section
              id="outliers"
              num="08" total={10}
              eyebrow={t('page.steps.outliers.eyebrow')}
              title={t('page.steps.outliers.title')}
              subtitle={t('page.steps.outliers.subtitle')}
              disabled={!loaded}
            >
              <OutliersPanel />
            </Section>

            <Section
              id="prepare"
              num="09" total={10}
              eyebrow={t('page.steps.prepare.eyebrow')}
              title={t('page.steps.prepare.title')}
              subtitle={t('page.steps.prepare.subtitle')}
              disabled={!loaded}
            >
              <Preparer />
            </Section>

            <Section
              id="export"
              num="10" total={10}
              eyebrow={t('page.steps.export.eyebrow')}
              title={t('page.steps.export.title')}
              subtitle={t('page.steps.export.subtitle')}
              disabled={!loaded}
            >
              <Exporter />
            </Section>
          </div>
        </div>
      </div>
    </main>
  )
}

/* -----------------------------------------------------------------------------
   En-tête de module — version SaaS sobre (~6/10).
   On abandonne le hero éditorial (font-display text-8xl, italique) au profit
   d'un titre medium/semibold clair, un sous-titre discret, et une fine ligne
   d'accent. Le fond garde une grille très légère pour un peu de matière.
   Le mouvement reste sobre et respecte prefers-reduced-motion (géré globalement).
--------------------------------------------------------------------------- */
function PageHeader() {
  const { t } = useTranslation('dataProcessing')
  return (
    <div className="relative border-b border-app overflow-hidden">
      <div className="absolute inset-0 bg-grid opacity-30 pointer-events-none" aria-hidden="true" />
      <div className="relative max-w-[1400px] mx-auto px-6 lg:px-10 py-10 lg:py-14">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-4"
        >
          <span className="h-px w-8" style={{ background: 'var(--accent)' }} />
          <span className="eyebrow text-accent">{t('page.moduleEyebrow')}</span>
          <span className="eyebrow fg-subtle">{t('page.moduleTagline')}</span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="fg-default text-3xl lg:text-4xl font-semibold tracking-tight max-w-3xl"
        >
          {t('page.heroTitlePrefix')} <span className="text-accent">{t('page.heroTitleAccent')}</span>{t('page.heroTitleSuffix')}
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="mt-3 fg-muted max-w-2xl text-[14px] leading-relaxed"
        >
          {t('page.heroSubtitle')}
        </motion.p>
      </div>
    </div>
  )
}
