/* =============================================================================
   ISSEA Data Management — Pied de page (site vitrine et page À propos)
   ========================================================================== */

import { Link } from 'react-router-dom'
import { Linkedin, Mail, MessageCircle } from 'lucide-react'

export default function Footer() {
  const year = new Date().getFullYear()

  return (
    <footer className="relative pt-14 pb-8 bg-surface-2">
      <div className="max-w-[1200px] mx-auto px-5 lg:px-8">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-8 mb-12">
          {/* Marque */}
          <div className="col-span-2">
            <div className="flex items-center gap-2.5">
              <span className="grid place-items-center w-8 h-8 rounded-token overflow-hidden border border-border">
                <img src="/logo.jpeg" alt="ISSEA" className="w-full h-full object-cover" />
              </span>
              <span className="font-semibold text-[16px] tracking-tight text-fg">ISSEA Data</span>
            </div>
            <p className="mt-4 text-[13px] text-muted max-w-xs leading-relaxed">
              Institut Sous-Régional de Statistique et d’Économie Appliquée. Transformer les
              données en compréhension.
            </p>
          </div>

          <div>
            <div className="eyebrow mb-3">Modules</div>
            <ul className="space-y-2 text-[13px]">
              <FooterLink to="/data-processing">Traitement</FooterLink>
              <FooterLink to="/univariate">Univariée</FooterLink>
              <FooterLink to="/bivariate">Bivariée</FooterLink>
              <FooterLink to="/multivariate">Multivariée</FooterLink>
              <FooterLink to="/modeling">Modélisation</FooterLink>
            </ul>
          </div>

          <div>
            <div className="eyebrow mb-3">Ressources</div>
            <ul className="space-y-2 text-[13px]">
              <FooterLink to="/about">À propos</FooterLink>
              <FooterLink to="/guide">Guide de démarrage</FooterLink>
              <FooterAnchor href="#modules">Les cinq modules</FooterAnchor>
            </ul>
          </div>

          {/* Contact direct de l'auteur. Les liens externes s'ouvrent dans un
              onglet neuf ; `rel="noreferrer"` évite de transmettre l'URL de
              provenance au site de destination. */}
          <div className="col-span-2 lg:col-span-1">
            <div className="eyebrow mb-3">Me contacter</div>
            <ul className="space-y-2.5 text-[13px]">
              <ContactLink
                href="https://linkedin.com"
                icon={Linkedin}
                label="LinkedIn"
                external
              />
              <ContactLink
                href="mailto:youmbi.jordan77@gmail.com"
                icon={Mail}
                label="youmbi.jordan77@gmail.com"
              />
              <ContactLink
                href="https://wa.me/237690940996"
                icon={MessageCircle}
                label="+237 690 940 996"
                external
              />
            </ul>
          </div>
        </div>

        <div className="border-t border-border pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[12px] font-mono text-subtle">
          <div>© {year} ISSEA · Yaoundé, Cameroun</div>
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-success" />
            Service opérationnel
          </div>
        </div>
      </div>
    </footer>
  )
}

function FooterLink({ to, children }) {
  return (
    <li>
      <Link to={to} className="text-muted hover:text-fg transition-colors duration-token">
        {children}
      </Link>
    </li>
  )
}

function FooterAnchor({ href, children }) {
  return (
    <li>
      <a href={href} className="text-muted hover:text-fg transition-colors duration-token">
        {children}
      </a>
    </li>
  )
}

function ContactLink({ href, icon: Icon, label, external = false }) {
  return (
    <li>
      <a
        href={href}
        {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}
        className="inline-flex items-center gap-2 text-muted hover:text-fg transition-colors duration-token"
      >
        <Icon size={14} strokeWidth={1.9} className="shrink-0" />
        <span className="break-all">{label}</span>
      </a>
    </li>
  )
}
