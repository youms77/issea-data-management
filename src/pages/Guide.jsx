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
import {
  AlertTriangle, ArrowRight, BarChart3, Boxes, Brain, ChevronDown, Database,
  FileSpreadsheet, Layers, Lightbulb, ShieldCheck, Sparkles,
} from 'lucide-react'
import PageShell from '../components/PageShell.jsx'
import { Badge, Card, CardBody, Panel, PanelBody, PanelHeader, cn } from '../components/ui.jsx'

/* ---------------------------------------------------------------------------
   Le parcours, module par module
--------------------------------------------------------------------------- */

const MODULES = [
  {
    id: 'pretraitement',
    to: '/data-processing',
    icon: Database,
    step: '1',
    title: 'Prétraitement',
    question: 'Mes données sont-elles exploitables ?',
    body: "C'est le seul module obligatoire : tous les autres travaillent sur le tableau qu'il produit. On y importe un fichier CSV ou Excel, on vérifie le type reconnu pour chaque variable, on traite les valeurs manquantes et les valeurs aberrantes, on regroupe des modalités trop nombreuses, on découpe une variable continue en classes.",
    tips: [
      "Vérifiez d'abord les types : une variable numérique lue comme du texte, et la moitié des analyses vous seront refusées plus loin.",
      "Un identifiant (numéro de ménage, code postal) est un numéro, pas une quantité. Convertissez-le en variable qualitative, sinon il polluera les corrélations.",
      "Devant des valeurs manquantes, regardez d'abord la carte : si elles se concentrent sur un profil précis, ni l'imputation ni la suppression ne seront neutres, et il faudra le dire dans votre rapport.",
      "Imputer par la moyenne n'est pas anodin : cela resserre la distribution et affaiblit les corrélations. Sur des manques peu nombreux et dispersés, l'analyse sur cas complets est souvent le choix le plus sûr.",
    ],
  },
  {
    id: 'univariee',
    to: '/univariate',
    icon: BarChart3,
    step: '2',
    title: 'Analyse univariée',
    question: 'À quoi ressemble chaque variable, prise seule ?',
    body: "Distribution, tendance centrale, dispersion, forme, valeurs extrêmes. C'est l'étape que l'on saute quand on est pressé, et celle qui explique presque toujours les résultats bizarres obtenus ensuite : une variable très asymétrique, une modalité qui écrase toutes les autres, un pic suspect sur une valeur ronde.",
    tips: [
      "Regardez la forme avant la moyenne : sur une distribution très asymétrique, la moyenne ne décrit personne.",
      "Un pic sur une valeur ronde (0, 99, 999) signale souvent un code de non-réponse resté dans les données.",
    ],
  },
  {
    id: 'bivariee',
    to: '/bivariate',
    icon: Layers,
    step: '3',
    title: 'Analyse bivariée',
    question: 'Deux variables varient-elles ensemble ?',
    body: "Croisements, corrélations, tests d'indépendance, comparaisons de moyennes. L'application choisit le test adapté au couple de variables, rappelle ses conditions d'application et dit quand elles ne sont pas réunies.",
    tips: [
      "Une corrélation forte n'est pas une causalité, et une corrélation nulle n'est pas une absence de lien : elle peut simplement ne pas être linéaire. Le nuage de points tranche.",
      "Un test significatif sur un très grand échantillon peut désigner un écart minuscule. Regardez la taille de l'effet, pas seulement la p-value.",
    ],
  },
  {
    id: 'multivariee',
    to: '/multivariate',
    icon: Boxes,
    step: '4',
    title: 'Analyse multivariée',
    question: 'Quelle structure d’ensemble derrière toutes ces variables ?',
    body: "Analyse en composantes principales, analyse factorielle des correspondances, analyse des correspondances multiples. On y cherche les axes qui résument l'information et les proximités entre individus ou entre modalités.",
    tips: [
      "Regardez la part d'information portée par les axes retenus avant de commenter le graphique : deux axes qui portent 20 % de l'information ne montrent pas grand-chose.",
      "Une modalité rare se place loin de l'origine sans que cela signifie qu'elle est importante : c'est un artefact de sa rareté.",
    ],
  },
  {
    id: 'modelisation',
    to: '/modeling',
    icon: Brain,
    step: '5',
    title: 'Modélisation',
    question: 'Puis-je prédire, expliquer, regrouper ?',
    body: "Le module le plus vaste : régression, classification, analyses non supervisées et modèles spécialisés. Chaque famille a son parcours, ses conditions d'application affichées dès la sélection du modèle, et ses diagnostics après ajustement.",
    tips: [
      "Choisissez la famille d'après la nature de ce que vous cherchez, pas d'après le modèle que vous connaissez le mieux.",
      "Un modèle qui ne bat pas nettement la référence simple affichée à côté de lui ne justifie pas sa complexité.",
    ],
  },
]

/* ---------------------------------------------------------------------------
   Familles de la modélisation
--------------------------------------------------------------------------- */

const FAMILIES = [
  {
    title: 'Régression',
    when: 'La variable à expliquer est un nombre.',
    detail: "Continue standard, comparaison de moyennes (ANOVA et ANCOVA à plusieurs facteurs), comptage (Poisson, binomiale négative, zero-inflated) et cible positive asymétrique (Gamma, log-linéaire, Tweedie, quantile).",
  },
  {
    title: 'Classification',
    when: 'La variable à expliquer est une catégorie.',
    detail: "Binaire, multinomiale non ordonnée, ordinale. Les modèles économétriques (logistique, logit multinomial, logit ordonné) côtoient les classifieurs d'apprentissage automatique, avec les tests qui leur sont propres.",
  },
  {
    title: 'Non supervisé',
    when: "Il n'y a rien à prédire : on cherche une structure.",
    detail: "Partitionnement (k-moyennes, classification hiérarchique, DBSCAN, mélange gaussien) et détection d'anomalies (forêt d'isolement, facteur d'aberration locale).",
  },
  {
    title: 'Modèles spécialisés',
    when: 'La question ne rentre dans aucune des cases précédentes.',
    detail: "Analyse de survie, quand la question est « combien de temps avant l'événement ? » et qu'une partie du suivi est inachevée. Règles d'association, quand la question est « qu'est-ce qui va avec quoi ? ».",
  },
]

/* ---------------------------------------------------------------------------
   Garde-fous méthodologiques
--------------------------------------------------------------------------- */

const GUARDRAILS = [
  {
    title: 'Le jeu de test est mis de côté et le reste',
    body: "À la préparation des données, une partie des observations est réservée. Elle reste invisible pendant tout le travail : aucune métrique de test n'est affichée tant que vous n'avez pas explicitement figé un modèle. Cette action ne s'annule pas pour ce modèle, parce que regarder le test plusieurs fois revient à s'y ajuster.",
  },
  {
    title: 'Tout le prétraitement vit dans le pipeline',
    body: "Standardisation, imputation et encodage sont ajustés sur les seules données d'entraînement, à l'intérieur de chaque pli de validation croisée. Préparer le tableau entier d'un bloc avant de le découper ferait fuiter de l'information et gonflerait les performances annoncées.",
  },
  {
    title: 'Une référence simple accompagne chaque modèle',
    body: "Un modèle simple est entraîné automatiquement sur les mêmes plis et affiché à côté du vôtre. C'est la seule façon de savoir si la complexité ajoutée sert réellement à quelque chose.",
  },
  {
    title: "L'accuracy n'est jamais présentée seule",
    body: "Sur des classes déséquilibrées, prédire toujours la classe majoritaire donne une accuracy flatteuse et un modèle inutile. Les métriques sont donc affichées de la plus robuste à la plus fragile, avec une note qui dit laquelle regarder.",
  },
  {
    title: 'Les conditions d’application sont dites avant, pas après',
    body: "Chaque modèle affiche ses hypothèses dès sa sélection, et des contrôles préalables tournent avant l'entraînement. Quand une condition n'est pas réunie, l'application le signale sans bloquer : c'est à vous de décider si le résultat reste défendable.",
  },
]

/* ---------------------------------------------------------------------------
   Questions fréquentes
--------------------------------------------------------------------------- */

const FAQ = [
  {
    q: 'Mes données ont disparu après avoir fermé l’onglet.',
    a: "La session vit en mémoire du serveur et expire après quelques heures d'inactivité. Rien n'est conservé durablement, ce qui est voulu : vos données ne restent pas sur la machine. Réimportez le fichier au Prétraitement pour repartir.",
  },
  {
    q: 'Une analyse me dit que la variable n’est pas du bon type.',
    a: "Le type reconnu à l'import ne correspond pas à ce que vous voulez en faire. Retournez au Prétraitement, section conversion de type : une variable numérique peut être traitée comme qualitative et inversement.",
  },
  {
    q: 'Pourquoi ne puis-je pas voir la performance sur le jeu de test ?',
    a: "Parce que vous ne l'avez pas encore demandé. Le bouton d'évaluation finale se trouve à l'étape « Diagnostics & test ». Il ne s'utilise qu'une fois par modèle, à la toute fin : c'est ce qui rend le chiffre obtenu crédible.",
  },
  {
    q: 'Un modèle apparaît mais je ne peux pas le sélectionner.',
    a: "Il est affiché avec la mention « bientôt disponible ». Il figure dans la liste pour que vous sachiez qu'il existe et où il se rangera, mais son moteur n'est pas encore branché.",
  },
  {
    q: 'L’assistant IA ne répond pas.',
    a: "Il demande une clé d'API renseignée côté serveur. Sans elle, la carte d'interprétation affiche un message explicite. Les résultats statistiques, eux, sont calculés localement et ne dépendent d'aucun service externe.",
  },
  {
    q: 'Les cartes d’interprétation IA sont-elles fiables ?',
    a: "Elles relisent des chiffres déjà calculés par l'application, ne recalculent rien et ne doivent rien inventer. Elles restent une aide à la lecture, visuellement distincte des résultats calculés. Un chiffre qui vous surprend se vérifie dans le tableau, pas dans le commentaire.",
  },
]

/* ---------------------------------------------------------------------------
   Page
--------------------------------------------------------------------------- */

export default function Guide() {
  return (
    <PageShell
      title="Guide de démarrage"
      description="L'ordre dans lequel prendre les modules, ce que chacun sert à décider, et les règles de méthode que l'application applique."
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
  const steps = [
    {
      icon: FileSpreadsheet,
      title: 'Importer un fichier',
      body: "Au Prétraitement, déposez un CSV ou un Excel. Le séparateur et l'encodage sont détectés automatiquement ; un aperçu des premières lignes s'affiche aussitôt.",
    },
    {
      icon: ShieldCheck,
      title: 'Vérifier les types',
      body: "Parcourez la liste des variables et corrigez les types mal reconnus. Cinq minutes ici en font gagner beaucoup plus tard.",
    },
    {
      icon: BarChart3,
      title: 'Regarder une variable',
      body: "En analyse univariée, choisissez la variable qui vous intéresse le plus. Sa distribution vous dira déjà si les données sont propres.",
    },
    {
      icon: Layers,
      title: 'Croiser deux variables',
      body: "En analyse bivariée, testez une relation dont vous avez l'intuition. L'application choisit le test adapté et rappelle ses conditions.",
    },
    {
      icon: Brain,
      title: 'Modéliser',
      body: "Quand vous savez ce que vos données contiennent, passez à la modélisation. Pas avant : un modèle ajusté sur des données mal comprises produit des résultats propres et faux.",
    },
  ]

  return (
    <section>
      <SectionTitle
        eyebrow="Pour commencer"
        title="Une première analyse en cinq minutes"
        subtitle="Le chemin le plus court entre un fichier et un premier résultat défendable."
      />

      <ol className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {steps.map((s, i) => (
          <li key={s.title}>
            <Card className="h-full">
              <CardBody className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <span className="grid place-items-center w-8 h-8 rounded-token bg-accent-weak text-accent shrink-0">
                    <s.icon size={16} strokeWidth={1.8} />
                  </span>
                  <span className="text-[11px] font-mono text-subtle">Étape {i + 1}</span>
                </div>
                <h3 className="text-[14px] font-semibold text-fg">{s.title}</h3>
                <p className="text-[13px] text-muted leading-relaxed">{s.body}</p>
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
              Commencer maintenant
            </span>
            <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
              Importer un fichier au Prétraitement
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
  return (
    <section>
      <SectionTitle
        eyebrow="Le parcours"
        title="Cinq modules, dans cet ordre"
        subtitle="Rien n'oblige à les suivre dans l'ordre, mais chacun répond à une question que le suivant présuppose résolue."
      />

      <div className="space-y-3">
        {MODULES.map((m) => (
          <ModuleCard key={m.id} module={m} />
        ))}
      </div>
    </section>
  )
}

function ModuleCard({ module: m }) {
  const [open, setOpen] = useState(false)
  return (
    <Card>
      <CardBody className="space-y-3">
        <div className="flex flex-wrap items-start gap-3">
          <span className="grid place-items-center w-9 h-9 rounded-token bg-surface-2 text-muted shrink-0">
            <m.icon size={17} strokeWidth={1.8} />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono text-subtle">Module {m.step}</span>
              <h3 className="text-[15px] font-semibold text-fg">{m.title}</h3>
            </div>
            <p className="mt-0.5 text-[13px] text-accent">{m.question}</p>
            <p className="mt-2 text-[13px] text-muted leading-relaxed">{m.body}</p>
          </div>

          <Link
            to={m.to}
            className="inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-accent
                       transition-colors duration-token shrink-0 rounded-token px-1
                       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            Ouvrir <ArrowRight size={13} />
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
          {open ? 'Masquer' : 'Voir'} les pièges à éviter
          <ChevronDown size={12} className={cn('transition-transform duration-token', open && 'rotate-180')} />
        </button>

        {open && (
          <ul className="space-y-1.5 border-t border-border pt-3">
            {m.tips.map((tip, i) => (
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
  return (
    <section>
      <SectionTitle
        eyebrow="Choisir sa méthode"
        title="Quelle famille pour quelle question ?"
        subtitle="La nature de ce que vous cherchez commande la famille de modèles, pas l'inverse."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {FAMILIES.map((f) => (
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
  return (
    <section>
      <SectionTitle
        eyebrow="Ce que l’application impose"
        title="Cinq garde-fous, et pourquoi"
        subtitle="Ces règles ne sont pas négociables dans l'interface. Les connaître évite de les prendre pour des limitations."
      />

      <Panel>
        <PanelHeader aside={<Badge tone="neutral">méthode</Badge>}>
          Règles appliquées à la modélisation
        </PanelHeader>
        <PanelBody className="p-0">
          <ul className="divide-y divide-[var(--border)]">
            {GUARDRAILS.map((g) => (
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
            Une dernière règle, celle-là hors de portée du logiciel : un résultat statistique ne
            devient une conclusion qu'après confrontation à ce que vous savez du terrain. L'application
            calcule et signale ce qui cloche ; elle ne décide pas de ce qui est vrai.
          </p>
        </div>
      </div>
    </section>
  )
}

/* ---------- FAQ ---------- */

function Faq() {
  return (
    <section>
      <SectionTitle
        eyebrow="Questions fréquentes"
        title="Ce qui surprend au début"
        subtitle="Les six situations que rencontrent la plupart des utilisateurs pendant leur première session."
      />

      <div className="space-y-2">
        {FAQ.map((item) => (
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
