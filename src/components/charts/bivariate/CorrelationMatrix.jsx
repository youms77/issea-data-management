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

export function CorrelationMatrix({ matrix, labels, method, t: tr }) {
  const theme = useChartTheme()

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
      colorscale: theme.diverging,
      xgap: 2,
      ygap: 2,
      hoverongaps: false,
      texttemplate: n <= 14 ? '%{z:.2f}' : '',
      textfont: { family: theme.font.mono, size: n <= 10 ? 11 : 9 },
      colorbar: {
        title: { text: tr('charts.correlationMatrix.colorbarTitle'), font: theme.axisTitleFont, side: 'right' },
        thickness: 10,
        len: 0.8,
        outlinewidth: 0,
        tickvals: [-1, -0.5, 0, 0.5, 1],
        tickfont: { family: theme.font.mono, size: 10, color: theme.color.subtle },
      },
      hovertemplate: tr('charts.hover.correlation') + '<extra></extra>',
    }

    // Cellule carrée : une matrice de corrélation se lit mal en rectangle.
    const cell = Math.max(26, Math.min(52, 620 / Math.max(n, 1)))

    return {
      traces: [heat],
      height: Math.round(cell * n + 150),
      layout: mergeLayout(theme.layout, {
        xaxis: {
          ...theme.axis,
          type: 'category',
          tickangle: tickAngle(labels) || -30,
          gridcolor: 'rgba(0,0,0,0)',
          ticks: '',
        },
        yaxis: {
          ...theme.axis,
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
  }, [matrix, labels, theme, tr])

  return (
    <Plot
      data={traces}
      layout={layout}
      config={theme.config}
      style={{ height }}
      ariaLabel={tr('charts.correlationMatrix.ariaLabel', {
        count: labels.length,
        methodSuffix: method ? tr('charts.correlationMatrix.ariaLabelMethodSuffix', { method }) : '',
      })}
    />
  )
}

export function correlationFootnote(matrixData, t) {
  return t('charts.correlationMatrix.footnote', {
    methodSuffix: matrixData?.method ? t('charts.correlationMatrix.footnoteMethodSuffix', { method: matrixData.method }) : '',
  })
}
