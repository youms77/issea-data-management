/**
 * Gabarit de page réutilisable — « une tâche par écran ».
 *  - title : titre clair de la tâche
 *  - description : phrase d'aide facultative
 *  - actions : actions secondaires (boutons), regroupées à droite du titre
 *  - children : contenu principal (large)
 * À utiliser par les pages d'application refondues aux phases suivantes.
 */
export default function PageShell({ title, description, actions, children }) {
  return (
    <div className="mx-auto w-full max-w-[1400px] px-5 lg:px-8 py-6 lg:py-8">
      <header className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div className="min-w-0">
          <h1 className="text-[22px] lg:text-[24px] font-semibold tracking-tight text-fg">
            {title}
          </h1>
          {description && (
            <p className="mt-1.5 text-[14px] text-muted max-w-2xl leading-relaxed">
              {description}
            </p>
          )}
        </div>
        {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
      </header>
      <div className="border-t border-border mb-6" />
      {children}
    </div>
  )
}
