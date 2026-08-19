const STATS = [
  { k: '05', label: 'Modules', sub: 'Traitement → Modélisation' },
  { k: '40+', label: 'Méthodes', sub: 'Tests, modèles, visualisations' },
  { k: '∞', label: 'Jeux de données', sub: 'CSV · XLSX · JSON à venir' },
  { k: '2', label: 'Thèmes', sub: 'Clair et sombre, au choix' },
]

export default function Stats() {
  return (
    <section className="relative border-b border-border bg-surface-2">
      <div className="max-w-[1200px] mx-auto px-5 lg:px-8 py-14 lg:py-16">
        <div className="max-w-2xl mb-8">
          <div className="eyebrow mb-3">Repères</div>
          <h2 className="text-[24px] lg:text-[30px] font-semibold leading-tight tracking-[-0.02em] text-fg">
            La plateforme en chiffres.
          </h2>
          <p className="mt-2 text-[14px] text-muted leading-relaxed">
            Pensée pour les cycles complets de recherche, de la donnée brute au rapport reproductible.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {STATS.map((s, i) => (
            <div key={s.label} className="rounded-token-md border border-border bg-surface p-5 shadow-token-sm">
              <div className="font-mono text-[10px] text-subtle tracking-[0.16em]">
                {String(i + 1).padStart(2, '0')} / 04
              </div>
              <div className="mt-4 font-mono text-[36px] lg:text-[42px] leading-none tracking-tight text-fg">
                {s.k}
              </div>
              <div className="mt-3 text-[13px] font-medium text-fg">{s.label}</div>
              <div className="text-[12px] text-muted mt-0.5">{s.sub}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
