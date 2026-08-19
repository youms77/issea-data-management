import { useCallback, useState } from 'react'
import { motion } from 'framer-motion'
import { BarChart3, Grid3x3, Cloud, Download } from 'lucide-react'
import { Section, Alert, Empty, Tabs } from '../components/ui.jsx'
import { DataProvider, useData } from '../context/DataContext.jsx'
import PairPicker from '../components/bivariate/PairPicker.jsx'
import AnalysisCard from '../components/bivariate/AnalysisCard.jsx'
import Interpretation from '../components/bivariate/Interpretation.jsx'
import CorrelationMatrixSection from '../components/bivariate/CorrelationMatrixSection.jsx'
import WordCloud from '../components/bivariate/WordCloud.jsx'
import ExportSection from '../components/bivariate/ExportSection.jsx'
import api from '../lib/api.js'

/* Les 4 groupes de la page, présentés comme une barre d'onglets sous le titre.
 * Ce ne sont PAS des étapes imposées (principe UX n°2) : chacun est autonome. */
const GROUPS = [
  { value: 'analysis',  label: 'Analyse & visualisation', icon: BarChart3 },
  { value: 'matrix',    label: 'Matrice de corrélation',  icon: Grid3x3 },
  { value: 'wordcloud', label: 'Nuage de mots',           icon: Cloud },
  { value: 'export',    label: 'Export',                  icon: Download },
]

export default function BivariatePage() {
  return (
    <DataProvider>
      <Inner />
    </DataProvider>
  )
}

function Inner() {
  const { loaded, sessionId } = useData()
  const [group, setGroup] = useState('analysis')
  const [analysis, setAnalysis] = useState(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [error, setError] = useState(null)

  const hasAnalysis = !!analysis

  const runAnalysis = useCallback(
    async ({ x, y }) => {
      if (!sessionId || !x || !y) return
      setAnalyzing(true)
      setError(null)
      try {
        const res = await api.bivariateAnalyze(sessionId, x, y)
        setAnalysis(res)
        setTimeout(() => {
          document.getElementById('resultats')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }, 100)
      } catch (e) {
        setError(e.message || "Erreur lors de l'analyse")
      } finally {
        setAnalyzing(false)
      }
    },
    [sessionId]
  )

  return (
    <main className="relative">
      <PageHeader />

      <div className="max-w-[1400px] mx-auto px-6 lg:px-10 pb-32 pt-8">
        {/* Barre d'onglets : les grands groupes de la page (navigation horizontale) */}
        <div className="mb-10 overflow-x-auto">
          <Tabs items={GROUPS} value={group} onChange={setGroup} />
        </div>

        {/* ============ GROUPE 1 — Analyse & visualisation ============ */}
        {group === 'analysis' && (
          <div className="space-y-10">
            <Section
              eyebrow="Analyse d'un couple"
              title="Choisissez le couple à analyser."
              subtitle="Une variable explicative (X), une variable à expliquer (Y). Le type d'analyse découle directement des types détectés."
            >
              {error && (
                <div className="mb-4">
                  <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>
                </div>
              )}
              <PairPicker
                onAnalyze={runAnalysis}
                analyzing={analyzing}
                currentPair={analysis ? { x: analysis.x, y: analysis.y } : null}
              />
            </Section>

            <div id="resultats" className="scroll-mt-24">
              {hasAnalysis ? (
                <div className="space-y-6">
                  {/* Le graphique (bloc 1) puis les tests (bloc 2), empilés et pleine largeur */}
                  <AnalysisCard key={`${analysis.x}__${analysis.y}`} analysis={analysis} />
                  {/* Bloc 3 : interprétation par l'assistant IA */}
                  <Interpretation analysis={analysis} />
                </div>
              ) : (
                <EmptyAnalysisState loaded={loaded} />
              )}
            </div>
          </div>
        )}

        {/* ============ GROUPE 2 — Matrice de corrélation ============ */}
        {group === 'matrix' && (
          <Section
            eyebrow="Vue d'ensemble"
            title="Matrice de corrélation."
            subtitle="Les co-variations entre toutes les variables quantitatives d'un coup, pour repérer les couples à inspecter de plus près. Affinez ensuite avec vos propres variables et méthode."
          >
            <CorrelationMatrixSection />
          </Section>
        )}

        {/* ============ GROUPE 3 — Nuage de mots ============ */}
        {group === 'wordcloud' && (
          <Section
            eyebrow="Variables textuelles × quantitative"
            title="Nuage de mots pondéré."
            subtitle="Reliez une variable textuelle à une variable quantitative : chaque mot est d'autant plus gros que la quantitative y est élevée."
          >
            <WordCloud />
          </Section>
        )}

        {/* ============ GROUPE 4 — Export ============ */}
        {group === 'export' && (
          <Section
            eyebrow="Emporter les résultats"
            title="Export."
            subtitle="Téléchargez l'analyse du couple courant, ou enchaînez sur la modélisation."
          >
            {hasAnalysis ? (
              <ExportSection analysis={analysis} />
            ) : (
              <Empty
                title="Aucune analyse à exporter"
                description="Lancez d'abord une analyse dans le groupe « Analyse & visualisation », puis revenez ici."
              />
            )}
          </Section>
        )}
      </div>
    </main>
  )
}

/* -----------------------------------------------------------------------------
   En-tête de module — style SaaS sobre, aligné sur la page univariée.
--------------------------------------------------------------------------- */
function PageHeader() {
  return (
    <div className="relative border-b border-border overflow-hidden">
      <div className="absolute inset-0 bg-grid opacity-30 pointer-events-none" aria-hidden="true" />
      <div className="relative max-w-[1400px] mx-auto px-6 lg:px-10 py-10 lg:py-14">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-4"
        >
          <span className="h-px w-8" style={{ background: 'var(--accent)' }} />
          <span className="eyebrow text-accent">Module 03 · Analyse bivariée</span>
          <span className="eyebrow">Deux variables, une relation</span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="text-fg text-3xl lg:text-4xl font-semibold tracking-tight max-w-3xl"
        >
          Décrire ne suffit pas : il faut <span className="text-accent">relier</span>.
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="mt-3 text-muted max-w-2xl text-[14px] leading-relaxed"
        >
          Quatre familles d'outils, indépendantes : l'analyse d'un couple, la matrice de
          corrélation globale, le nuage de mots pondéré et l'export. Naviguez librement.
        </motion.p>
      </div>
    </div>
  )
}

/* ---------- état vide ---------- */

function EmptyAnalysisState({ loaded }) {
  return (
    <Empty
      title={loaded ? "Choisissez un couple puis lancez l'analyse." : 'Aucun dataset en session.'}
      description={
        loaded
          ? "Le graphique, les tests puis l'interprétation apparaîtront ici dès qu'un couple aura été soumis."
          : 'Passez par le module Traitement pour charger un fichier, puis revenez ici.'
      }
    />
  )
}
