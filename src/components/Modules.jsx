import { Link } from 'react-router-dom'
import { Database, BarChart3, GitCompare, Boxes, Brain, Compass, ArrowUpRight } from 'lucide-react'

const MODULES = [
  {
    num: '01', title: 'Traitement', subtitle: 'Import · Nettoyage', href: '/data-processing', icon: Database,
    description: 'Importez CSV ou XLSX. Gérez les valeurs manquantes, renommez, transformez, discrétisez.',
    features: ['Import CSV / XLSX', 'Valeurs manquantes', 'Transformations', 'Discrétisation'],
  },
  {
    num: '02', title: 'Univariée', subtitle: 'Distributions', href: '/univariate', icon: BarChart3,
    description: 'Analyse descriptive variable par variable. Histogrammes, boxplots, tendance centrale et dispersion.',
    features: ['Histogrammes', 'Boxplots', 'Tests de normalité', 'Stats descriptives'],
  },
  {
    num: '03', title: 'Bivariée', subtitle: 'Relations', href: '/bivariate', icon: GitCompare,
    description: 'Étudiez les relations entre paires de variables : quantitatives, qualitatives ou mixtes.',
    features: ['Corrélations', 'Tests du χ²', 'ANOVA', 'Nuages de points'],
  },
  {
    num: '04', title: 'Multivariée', subtitle: 'Réduction', href: '/multivariate', icon: Boxes,
    description: 'Analyses factorielles et clustering pour explorer les structures latentes de vos données.',
    features: ['ACP / PCA', 'AFC', 'ACM', 'K-means · CAH'],
  },
  {
    num: '05', title: 'Modélisation', subtitle: 'Apprentissage', href: '/modeling', icon: Brain,
    description: 'Régression, classification, arbres et forêts. Évaluez, comparez, exportez vos modèles.',
    features: ['Régression', 'Classification', 'Random Forest', 'Validation croisée'],
  },
  {
    num: '06', title: 'Guide', subtitle: 'Démarrage', href: '/guide', icon: Compass,
    description: 'Un parcours pas-à-pas pour découvrir la plateforme, ses bonnes pratiques et ses raccourcis.',
    features: ['Parcours recommandé', 'Bonnes pratiques', "Cas d'usage", 'Questions fréquentes'],
  },
]

export default function Modules() {
  return (
    <section id="modules" className="relative py-20 lg:py-28 border-b border-border bg-canvas">
      <div className="max-w-[1200px] mx-auto px-5 lg:px-8">
        {/* En-tête de section */}
        <div className="max-w-2xl mb-12">
          <div className="eyebrow mb-3">Modules</div>
          <h2 className="text-[28px] lg:text-[36px] font-semibold leading-tight tracking-[-0.02em] text-fg">
            Chaque étape du parcours analytique, pensée comme un module indépendant.
          </h2>
          <p className="mt-3 text-[15px] text-muted leading-relaxed">
            Six disciplines, une seule plateforme cohérente, du fichier brut au modèle interprété.
          </p>
        </div>

        {/* Grille de modules */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {MODULES.map((m) => (
            <ModuleCard key={m.num} module={m} />
          ))}
        </div>
      </div>
    </section>
  )
}

function ModuleCard({ module: m }) {
  const Icon = m.icon
  return (
    <Link
      to={m.href}
      className="group relative flex flex-col rounded-token-md border border-border bg-surface p-6 shadow-token-sm transition-all duration-token hover:shadow-token-md hover:-translate-y-0.5 hover:border-border-strong"
    >
      {/* Ligne du haut : icône + numéro */}
      <div className="flex items-start justify-between mb-5">
        <span className="grid place-items-center w-10 h-10 rounded-token bg-accent-weak text-accent">
          <Icon size={20} strokeWidth={1.75} />
        </span>
        <span className="font-mono text-[11px] text-subtle">{m.num} / 06</span>
      </div>

      {/* Titre + sous-titre */}
      <h3 className="text-[18px] font-semibold tracking-tight text-fg">{m.title}</h3>
      <div className="eyebrow mt-1">{m.subtitle}</div>

      {/* Description */}
      <p className="mt-3 text-[13.5px] leading-relaxed text-muted">{m.description}</p>

      {/* Fonctionnalités */}
      <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1.5">
        {m.features.map((f) => (
          <li key={f} className="flex items-center gap-2 text-[12.5px] text-fg">
            <span className="w-1 h-1 rounded-full shrink-0 bg-accent" />
            <span className="truncate">{f}</span>
          </li>
        ))}
      </ul>

      {/* Pied de carte */}
      <div className="mt-6 pt-4 border-t border-border flex items-center gap-1.5 text-[13px] font-medium text-muted group-hover:text-fg transition-colors duration-token">
        Ouvrir le module
        <ArrowUpRight size={15} strokeWidth={2} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </div>
    </Link>
  )
}
