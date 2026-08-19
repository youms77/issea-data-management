import Hero from '../components/Hero.jsx'
import Modules from '../components/Modules.jsx'
import Stats from '../components/Stats.jsx'
import Features from '../components/Features.jsx'
import CTA from '../components/CTA.jsx'
import Footer from '../components/Footer.jsx'

export default function Home() {
  return (
    <main className="bg-canvas text-fg">
      <Hero />
      <Modules />
      <Stats />
      <Features />
      <CTA />
      <Footer />
    </main>
  )
}
