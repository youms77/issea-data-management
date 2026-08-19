/* =============================================================================
   Matrice de corrélation
   -----------------------------------------------------------------------------
   Le défaut le plus grave de la version précédente était là : le positif était
   rendu par l'accent bleu, le négatif par la COULEUR DU TEXTE (gris foncé en
   clair, blanc cassé en sombre). Le signe, qui est l'information principale
   d'une corrélation, ne se lisait pas d'un coup d'œil.

   Une corrélation vit dans [-1, +1] avec un zéro porteur de sens : elle appelle
   une échelle divergente, symétrique et bornée. C'est ce qui est fait ici, avec
   `zmin = -1`, `zmax = +1` et le neutre exactement au centre.

   Le triangle supérieur est masqué : la matrice est symétrique, l'afficher deux
   fois double la charge de lecture sans rien apporter.
   ========================================================================== */

import { useMemo } from 'react'
import Plot from '../Plot.jsx'
import { useChartTheme } from '../../../lib/chartTheme.js'
import { mergeLayout, tickAngle } from '../plotHelpers.js'

export function CorrelationMatrix({ matrix, labels, method }) {
  const t = useChartTheme()

  const { traces, layout, height } = useMemo(() => {
    const n = labels.length

    // Triangle inférieur + diagonale. `null` laisse la cellule vide chez plotly.
    const z = matrix.map((row, j) => row.map((v, i) => (i > j ? null : v)))

    const heat = {
      type: 'heatmap',
      x: labels,
      y: labels,
      z,
      zmin: -1,
      zmax: 1,
      zmid: 0,
      colorscale: t.diverging,
      xgap: 2,
      ygap: 2,
      hoverongaps: false,
      texttemplate: n <= 14 ? '%{z:.2f}' : '',
      textfont: { family: t.font.mono, size: n <= 10 ? 11 : 9 },
      colorbar: {
        title: { text: 'r', font: t.axisTitleFont, side: 'right' },
        thickness: 10,
        len: 0.8,
        outlinewidth: 0,
        tickvals: [-1, -0.5, 0, 0.5, 1],
        tickfont: { family: t.font.mono, size: 10, color: t.color.subtle },
      },
      hovertemplate: '%{y} × %{x}<br>coefficient : %{z:.4f}<extra></extra>',
    }

    // Cellule carrée : une matrice de corrélation se lit mal en rectangle.
    const cell = Math.max(26, Math.min(52, 620 / Math.max(n, 1)))

    return {
      traces: [heat],
      height: Math.round(cell * n + 150),
      layout: mergeLayout(t.layout, {
        xaxis: {
          ...t.axis,
          type: 'category',
          tickangle: tickAngle(labels) || -30,
          gridcolor: 'rgba(0,0,0,0)',
          ticks: '',
        },
        yaxis: {
          ...t.axis,
          type: 'category',
          autorange: 'reversed',
          gridcolor: 'rgba(0,0,0,0)',
          ticks: '',
          scaleanchor: 'x',
          scaleratio: 1,
        },
        margin: { l: 150, r: 12, t: 12, b: 130 },
      }),
    }
  }, [matrix, labels, t])

  return (
    <Plot
      data={traces}
      layout={layout}
      config={t.config}
      style={{ height }}
      ariaLabel={`Matrice de corrélation de ${labels.length} variables${method ? `, méthode ${method}` : ''}`}
    />
  )
}

export function correlationFootnote(matrixData) {
  return (
    `Seul le triangle inférieur est affiché : la matrice est symétrique. ` +
    `Bleu, les variables varient dans le même sens ; rouge, en sens opposé ; ` +
    `plus la couleur est pâle, plus le lien est faible. ` +
    (matrixData?.method ? `Méthode : ${matrixData.method}.` : '')
  )
}
