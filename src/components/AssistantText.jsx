/* =============================================================================
   AssistantText — rendu du texte produit par l'assistant
   -----------------------------------------------------------------------------
   Le message système du backend impose trois intertitres en gras Markdown,
   dans la langue de l'utilisateur (« **Faits observés** / **Interprétation** /
   **Pistes** » en français, « **Observed facts** / **Interpretation** /
   **Suggestions** » en anglais). Ce composant ne connaît AUCUN de ces libellés :
   il rend n'importe quelle ligne entièrement en gras comme un intertitre, donc
   rien à synchroniser ici quand la langue change. Les trois cartes affichaient
   avant ce texte en `whitespace-pre-wrap` : les astérisques apparaissaient
   telles quelles à l'écran, ce qui donnait au seul endroit « intelligent » de
   l'application l'air d'un brouillon.

   On ne tire pas une dépendance Markdown pour autant : le format produit est
   connu et minuscule. Deux règles suffisent, et elles sont sûres parce qu'on
   ne construit jamais de HTML, seulement des éléments React :
     - une ligne entièrement en gras devient un intertitre ;
     - le gras au fil du texte devient un `<strong>`.
   Tout le reste est rendu littéralement, y compris pendant le flux, où la
   syntaxe arrive forcément incomplète.
   ========================================================================== */

const BOLD = /\*\*(.+?)\*\*/g

/** Découpe une ligne en fragments texte / gras. */
function inline(line, keyPrefix) {
  const out = []
  let last = 0
  let match
  BOLD.lastIndex = 0
  while ((match = BOLD.exec(line)) !== null) {
    if (match.index > last) out.push(line.slice(last, match.index))
    out.push(<strong key={`${keyPrefix}-b${match.index}`} className="font-semibold text-fg">{match[1]}</strong>)
    last = match.index + match[0].length
  }
  if (last < line.length) out.push(line.slice(last))
  return out.length ? out : [line]
}

export default function AssistantText({ text = '', children }) {
  const lines = String(text).split('\n')

  return (
    <div className="text-[13.5px] text-muted leading-relaxed space-y-2">
      {lines.map((raw, i) => {
        const line = raw.trimEnd()
        if (!line.trim()) return <div key={i} className="h-1" aria-hidden="true" />

        // Une ligne qui n'est QUE du gras est un intertitre de section.
        const heading = line.trim().match(/^\*\*(.+?)\*\*\s*:?\s*$/)
        if (heading) {
          return (
            <div key={i} className="eyebrow text-accent pt-2 first:pt-0">
              {heading[1]}
            </div>
          )
        }

        return <p key={i}>{inline(line, i)}</p>
      })}
      {children}
    </div>
  )
}
