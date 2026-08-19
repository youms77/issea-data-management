import { Suspense, lazy } from 'react'
import { Routes, Route, Outlet } from 'react-router-dom'
import Home from './pages/Home.jsx'
import Navbar from './components/Navbar.jsx'
import AppLayout from './components/AppLayout.jsx'
import { Spinner } from './components/ui.jsx'

/* Les modules d'analyse sont chargés À LA DEMANDE.
   Ils embarquent les librairies graphiques, lourdes et inutiles tant qu'on est
   sur la page d'accueil : sans ce découpage, la vitrine payait le coût de tout
   le module Modélisation avant même d'afficher son titre. */
const DataProcessing = lazy(() => import('./pages/DataProcessing.jsx'))
const Univariate = lazy(() => import('./pages/Univariate.jsx'))
const Bivariate = lazy(() => import('./pages/Bivariate.jsx'))
const Multivariate = lazy(() => import('./pages/Multivariate.jsx'))
const Modeling = lazy(() => import('./pages/Modeling.jsx'))
const Guide = lazy(() => import('./pages/Guide.jsx'))
const About = lazy(() => import('./pages/About.jsx'))

/* Attente pendant le chargement d'un module. Volontairement discrète : sur une
   connexion normale elle n'est visible qu'une fraction de seconde, et un grand
   écran de chargement serait plus perturbant que l'attente elle-même. */
function RouteFallback() {
  return (
    <div className="min-h-[60vh] grid place-items-center">
      <Spinner size={20} />
    </div>
  )
}

/* Coquille du site vitrine (accueil, à propos) : navbar marketing simple. */
function MarketingLayout() {
  return (
    <>
      <Navbar />
      <Suspense fallback={<RouteFallback />}>
        <Outlet />
      </Suspense>
    </>
  )
}

export default function App() {
  return (
    <Routes>
      {/* Site vitrine */}
      <Route element={<MarketingLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
      </Route>

      {/* Pages de l'application (coquille : sidebar + barre de sections) */}
      <Route element={<AppLayout />}>
        <Route path="/data-processing" element={<DataProcessing />} />
        <Route path="/univariate" element={<Univariate />} />
        <Route path="/bivariate" element={<Bivariate />} />
        <Route path="/multivariate" element={<Multivariate />} />
        <Route path="/modeling" element={<Modeling />} />
        <Route path="/guide" element={<Guide />} />
      </Route>
    </Routes>
  )
}
