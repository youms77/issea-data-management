/* =============================================================================
   ISSEA Data Management — À propos
   -----------------------------------------------------------------------------
   Trois blocs, dans cet ordre :
     1. ce qu'est la plateforme et d'où elle vient ;
     2. l'auteur, brièvement (c'est la page d'une application, pas un CV) ;
     3. les quatre partis pris qu'elle s'impose réellement.

   Rien ici qui ne soit vérifiable dans le code : chaque principe énoncé décrit
   un comportement effectif de l'application, pas une intention.
   Les moyens de contact vivent dans le pied de page, pas ici.
   ========================================================================== */

import { Link } from 'react-router-dom'
import { ArrowRight, Compass, ShieldCheck, Sparkles, Download } from 'lucide-react'
import Footer from '../components/Footer.jsx'

const PRINCIPLES = [
  {
    icon: Compass,
    title: 'Des modules, pas un parcours imposé',
    text: 'Les cinq modules sont numérotés dans un ordre méthodologique conseillé, jamais verrouillé. Chacun annonce ce dont il a besoin et propose un raccourci vers le module qui le fournit. Seule l’absence totale de données interrompt.',
  },
  {
    icon: ShieldCheck,
    title: 'Aucun chiffre inventé',
    text: 'Tout ce qui s’affiche a été calculé côté serveur, à partir de vos données. Quand un test n’est pas applicable ou qu’une hypothèse est douteuse, l’application le dit au lieu de produire un résultat rassurant.',
  },
  {
    icon: Sparkles,
    title: 'L’assistant reste à sa place',
    text: 'L’interprétation générée par le modèle de langage est toujours facultative, toujours signalée comme telle, et visuellement séparée des résultats calculés. Elle s’appuie sur les statistiques déjà produites et n’en fabrique aucune.',
  },
  {
    icon: Download,
    title: 'Vos résultats vous appartiennent',
    text: 'Chaque module exporte : données transformées, tableaux de tests, coordonnées factorielles, rapports de modèles. Rien n’est écrit sur votre disque avant que vous ne le demandiez, et rien n’y reste enfermé.',
  },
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
  return (
    <section className="relative overflow-hidden border-b border-border">
      <div aria-hidden className="absolute inset-0 bg-issea pointer-events-none" />
      <div aria-hidden className="absolute inset-0 bg-grid opacity-40 pointer-events-none" />

      <div className="relative max-w-[1200px] mx-auto px-5 lg:px-8 py-20 lg:py-24">
        <div className="eyebrow mb-3">À propos</div>
        <h1 className="max-w-2xl text-[32px] sm:text-[42px] lg:text-[48px] font-semibold leading-[1.08] tracking-[-0.02em] text-fg">
          Une plateforme statistique qui explique ce qu’elle fait.
        </h1>
        <p className="mt-6 max-w-xl text-[15px] lg:text-[16px] leading-relaxed text-muted">
          La plupart des outils supposent la méthode déjà choisie. Or la difficulté est
          justement de choisir : quel test, quelle transformation, quel modèle, et à quel prix.
          ISSEA Data Management rend ces arbitrages explicites, sans demander d’écrire une
          ligne de code.
        </p>
      </div>
    </section>
  )
}

/* ---------- L'auteur ---------- */

function Author() {
  return (
    <section className="border-b border-border">
      <div className="max-w-[860px] mx-auto px-5 lg:px-8 py-16 lg:py-20">
        <div className="eyebrow mb-3">L’auteur</div>
        <h2 className="text-[22px] lg:text-[26px] font-semibold tracking-tight text-fg">
          Joël YOUMBI BILLONG
        </h2>
        <p className="mt-4 text-[14.5px] text-muted leading-relaxed max-w-2xl">
          Élève Ingénieur Statisticien Économiste en quatrième année à l’ISSEA (Yaoundé),
          après deux années de mathématiques à l’École Normale Supérieure de Yaoundé.
        </p>
        <p className="mt-3 text-[14.5px] text-muted leading-relaxed max-w-2xl">
          Cette application est née d’un constat répété en salle de travaux pratiques et sur
          le terrain : entre le tableur, qui ne sait pas faire de statistique sérieuse, et le
          code, qui suppose qu’on maîtrise déjà la méthode, il manquait un outil qui accompagne
          la décision méthodologique. Les tests, les hypothèses qu’ils exigent et les limites
          de chaque modèle y sont écrits, pas seulement calculés.
        </p>
        <p className="mt-3 text-[14.5px] text-muted leading-relaxed max-w-2xl">
          Par ailleurs stagiaire au MINEPAT en 2024, contrôleur d’enquête sur quatre cycles de
          collecte, et président du club DataTech de l’ISSEA.
        </p>
      </div>
    </section>
  )
}

/* ---------- Les quatre partis pris ---------- */

function Principles() {
  return (
    <section className="border-b border-border">
      <div className="max-w-[1200px] mx-auto px-5 lg:px-8 py-16 lg:py-20">
        <div className="max-w-2xl mb-10">
          <div className="eyebrow mb-3">Partis pris</div>
          <h2 className="text-[24px] lg:text-[30px] font-semibold leading-tight tracking-[-0.02em] text-fg">
            Quatre règles que l’application s’impose.
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {PRINCIPLES.map((p) => {
            const Icon = p.icon
            return (
              <div
                key={p.title}
                className="rounded-token-md border border-border bg-surface p-6 shadow-token-sm"
              >
                <span className="grid place-items-center w-10 h-10 rounded-token mb-4 bg-accent-weak text-accent">
                  <Icon size={19} strokeWidth={1.75} />
                </span>
                <h3 className="text-[16px] font-semibold tracking-tight text-fg mb-2">{p.title}</h3>
                <p className="text-[13.5px] text-muted leading-relaxed">{p.text}</p>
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
  return (
    <section className="border-b border-border">
      <div className="max-w-[1200px] mx-auto px-5 lg:px-8 py-16 lg:py-20">
        <div className="rounded-token-md border border-border bg-surface-2 p-8 lg:p-10 flex flex-col sm:flex-row sm:items-center gap-6">
          <div className="flex-1">
            <h2 className="text-[20px] lg:text-[24px] font-semibold tracking-tight text-fg">
              Une remarque, une question, un bug ?
            </h2>
            <p className="mt-2 text-[14px] text-muted leading-relaxed max-w-xl">
              Les moyens de me joindre sont en bas de cette page. Les retours d’usage réel
              sont ce qui fait progresser l’application le plus vite.
            </p>
          </div>
          <Link
            to="/data-processing"
            className="group inline-flex items-center gap-2 h-11 px-5 shrink-0 rounded-token text-[14px] font-medium bg-accent text-accent-fg shadow-token-sm hover:bg-accent-hover transition-colors duration-token active:scale-[0.98]"
          >
            Commencer une analyse
            <ArrowRight size={16} strokeWidth={2} className="transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </section>
  )
}
