import { motion } from 'framer-motion'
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
              eyebrow="Étape 01"
              title="Importez votre dataset."
              subtitle="CSV ou XLSX, jusqu'à 100 Mo. La détection des séparateurs et encodages est automatique."
            >
              <UploadZone />
            </Section>

            <Section
              id="overview"
              num="02" total={10}
              eyebrow="Étape 02"
              title="Aperçu des données."
              subtitle="Métriques clés, doublons, types de variables, et premières lignes. Un coup d'œil avant de plonger."
              disabled={!loaded}
            >
              <DataOverview />
            </Section>

            <Section
              id="columns"
              num="03" total={10}
              eyebrow="Étape 03"
              title="Gérez vos colonnes."
              subtitle="Renommez pour clarifier. Supprimez ce qui n'est pas utile."
              disabled={!loaded}
            >
              <ColumnManagement />
            </Section>

            <Section
              id="types"
              num="04" total={10}
              eyebrow="Étape 04"
              title="Corrigez les types."
              subtitle="Forcez la conversion quand la détection automatique se trompe : dates en texte, codes postaux en entiers, booléens mal interprétés."
              disabled={!loaded}
            >
              <TypeConverter />
            </Section>

            <Section
              id="categorical"
              num="05" total={10}
              eyebrow="Étape 05"
              title="Variables catégorielles."
              subtitle="Explorez les distributions, harmonisez les modalités par recodage."
              disabled={!loaded}
            >
              <CategoricalExplorer />
            </Section>

            <Section
              id="discretize"
              num="06" total={10}
              eyebrow="Étape 06"
              title="Discrétisation."
              subtitle="Cinq méthodes pour transformer une variable continue en classes."
              disabled={!loaded}
            >
              <Discretizer />
            </Section>

            <Section
              id="missing"
              num="07" total={10}
              eyebrow="Étape 07"
              title="Valeurs manquantes."
              subtitle="Cartographiez d'abord, décidez ensuite : imputer, globalement ou par colonne, ou supprimer les observations et les variables concernées."
              disabled={!loaded}
            >
              <MissingValues />
            </Section>

            <Section
              id="outliers"
              num="08" total={10}
              eyebrow="Étape 08"
              title="Valeurs aberrantes."
              subtitle="Détectez les outliers (IQR, Z-score, Isolation Forest) et choisissez une stratégie de traitement adaptée."
              disabled={!loaded}
            >
              <OutliersPanel />
            </Section>

            <Section
              id="prepare"
              num="09" total={10}
              eyebrow="Étape 09"
              title="Préparation pour l'analyse."
              subtitle="Normalisation et encodage, facultatifs ici. Si vous n'appliquez rien, une version par défaut sera générée au besoin."
              disabled={!loaded}
            >
              <Preparer />
            </Section>

            <Section
              id="export"
              num="10" total={10}
              eyebrow="Étape 10"
              title="Export."
              subtitle="Téléchargez votre dataset nettoyé, ou passez directement à l'analyse."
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
          <span className="eyebrow text-accent">Module 01 · Traitement</span>
          <span className="eyebrow fg-subtle">De la donnée brute au dataset analysable</span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="fg-default text-3xl lg:text-4xl font-semibold tracking-tight max-w-3xl"
        >
          Nettoyer, c'est déjà <span className="text-accent">analyser</span>.
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="mt-3 fg-muted max-w-2xl text-[14px] leading-relaxed"
        >
          Dix étapes, un flux continu. Chaque opération est réversible au niveau session :
          vous pouvez explorer librement, rien n'est écrit sur votre disque avant l'export.
        </motion.p>
      </div>
    </div>
  )
}
