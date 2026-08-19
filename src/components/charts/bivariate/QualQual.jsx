/* =============================================================================
   Bivariée — qualitative × qualitative
   -----------------------------------------------------------------------------
   Tableau croisé en carte de chaleur, barres empilées, mosaïque.

   Convention de lecture du backend, respectée partout ici :
     `rows` = modalités de `x_label`   (première variable)
     `cols` = modalités de `y_label`   (seconde variable)
     `counts[r][c]` = effectif du croisement.

   Deux corrections de fond par rapport à la version précédente :

   1. LES COULEURS NE SE RÉPÈTENT PLUS. L'ancien code alternait trois couleurs
      seulement : au-delà de trois modalités, deux catégories différentes
      recevaient la même teinte et la légende devenait fausse. On utilise la
      palette catégorielle du thème, étendue si nécessaire.

   2. LE SIGNE DES RÉSIDUS SE LIT. Un résidu standardisé est une grandeur
      divergente autour de zéro ; il était rendu par l'accent d'un côté et par
      la couleur du texte de l'autre, ce qui ne se lisait pas. Il utilise
      désormais une échelle divergente centrée sur zéro.
   ========================================================================== */

import { useMemo, useState } from 'react'
import Plot from '../Plot.jsx'
import { Tabs } from '../../ui.jsx'
import { useChartTheme } from '../../../lib/chartTheme.js'
import { axisTitle, fmtInt, mergeLayout, tickAngle } from '../plotHelpers.js'

const VIEWS = [
  { value: 'counts', label: 'Effectifs' },
  { value: 'pct', label: '% du total' },
  { value: 'residuals', label: 'Résidus standardisés' },
]

/* ---------------------------------------------------------------------------
   Carte de chaleur du tableau croisé
   ------------------------------------------------------------------------ */
export function ContingencyHeatmap({ data }) {
  const t = useChartTheme()
  const [view, setView] = useState('counts')
  const { rows = [], cols = [], counts = [], percentages = [], residuals = [], x_label, y_label } = data

  const { traces, layout } = useMemo(() => {
    const z = view === 'counts' ? counts : view === 'pct' ? percentages : residuals
    const isDiverging = view === 'residuals'

    let extent = 0
    z.forEach((row) => row.forEach((v) => {
      const a = Math.abs(v)
      if (a > extent) extent = a
    }))

    const template =
      view === 'pct' ? '%{z:.1f} %' : view === 'residuals' ? '%{z:.2f}' : '%{z:.0f}'

    const heat = {
      type: 'heatmap',
      x: cols,
      y: rows,
      z,
      colorscale: isDiverging ? t.diverging : t.sequential,
      ...(isDiverging ? { zmid: 0, zmin: -extent, zmax: extent } : { zmin: 0 }),
      xgap: 2,
      ygap: 2,
      texttemplate: template,
      textfont: { family: t.font.mono, size: 11 },
      colorbar: {
        title: {
          text: view === 'counts' ? 'Effectif' : view === 'pct' ? '% du total' : 'Résidu',
          font: t.axisTitleFont,
          side: 'right',
        },
        thickness: 10,
        len: 0.85,
        outlinewidth: 0,
        tickfont: { family: t.font.mono, size: 10, color: t.color.subtle },
      },
      hovertemplate:
        `${x_label} : %{y}<br>${y_label} : %{x}<br>` +
        (view === 'pct' ? 'part : %{z:.2f} %' : view === 'residuals' ? 'résidu : %{z:.3f}' : 'effectif : %{z:.0f}') +
        '<extra></extra>',
    }

    return {
      traces: [heat],
      layout: mergeLayout(t.layout, {
        xaxis: {
          ...t.axis,
          type: 'category',
          side: 'bottom',
          tickangle: tickAngle(cols),
          gridcolor: 'rgba(0,0,0,0)',
          title: axisTitle(y_label, t),
        },
        yaxis: {
          ...t.axis,
          type: 'category',
          autorange: 'reversed',
          gridcolor: 'rgba(0,0,0,0)',
          title: axisTitle(x_label, t),
        },
        margin: { l: 140, r: 12, t: 12, b: 64 },
      }),
    }
  }, [view, counts, percentages, residuals, rows, cols, x_label, y_label, t])

  return (
    <div className="h-full flex flex-col gap-3">
      <div className="shrink-0 overflow-x-auto">
        <Tabs items={VIEWS} value={view} onChange={setView} />
      </div>
      <div className="flex-1 min-h-0">
        <Plot
          data={traces}
          layout={layout}
          config={t.config}
          style={{ height: '100%' }}
          ariaLabel={`Tableau croisé de ${x_label} et ${y_label}`}
        />
      </div>
      {view === 'residuals' && (
        <p className="shrink-0 text-[11.5px] text-subtle leading-relaxed">
          Un résidu supérieur à 2 en valeur absolue signale une case qui s’écarte nettement de ce
          qu’on attendrait si les deux variables étaient indépendantes. Le bleu marque un effectif
          plus élevé qu’attendu, le rouge un effectif plus faible.
        </p>
      )}
    </div>
  )
}

export function contingencyFootnote(data) {
  return (
    `${data.rows?.length ?? 0} modalités de ${data.x_label} × ${data.cols?.length ?? 0} de ${data.y_label} · ` +
    `${fmtInt(data.grand_total)} observations.`
  )
}

/* ---------------------------------------------------------------------------
   Barres empilées à 100 % — la composition de chaque ligne
   ------------------------------------------------------------------------ */
export function StackedBars({ data }) {
  const t = useChartTheme()
  const { rows = [], cols = [], counts = [], row_totals = [], x_label, y_label } = data

  const { traces, layout } = useMemo(() => {
    const palette = t.categorical(cols.length)

    const out = cols.map((col, c) => ({
      type: 'bar',
      orientation: 'h',
      name: String(col),
      y: rows.map(String),
      x: rows.map((_, r) => {
        const total = row_totals[r] || 1
        return ((counts[r]?.[c] ?? 0) / total) * 100
      }),
      customdata: rows.map((_, r) => [counts[r]?.[c] ?? 0, row_totals[r] ?? 0]),
      marker: { color: palette[c], line: { width: 0 } },
      hovertemplate:
        `${x_label} : %{y}<br>${y_label} : ${col}<br>` +
        'part : %{x:.1f} %<br>effectif : %{customdata[0]:.0f} sur %{customdata[1]:.0f}<extra></extra>',
    }))

    return {
      traces: out,
      layout: mergeLayout(t.layout, {
        barmode: 'stack',
        bargap: 0.35,
        showlegend: true,
        xaxis: {
          ...t.axis,
          range: [0, 100],
          ticksuffix: ' %',
          title: axisTitle(`Composition selon ${y_label}`, t),
        },
        yaxis: {
          ...t.axis,
          type: 'category',
          autorange: 'reversed',
          gridcolor: 'rgba(0,0,0,0)',
          title: axisTitle(x_label, t),
        },
        // `traceorder: normal` : la légende se lit dans l'ordre où les segments
        // s'empilent de gauche à droite. Plotly l'inverse par défaut sur les
        // barres empilées, ce qui oblige à lire la légende à l'envers.
        legend: { ...t.layout.legend, y: -0.22, traceorder: 'normal' },
        margin: { l: 140, r: 24, t: 12, b: 84 },
      }),
    }
  }, [rows, cols, counts, row_totals, x_label, y_label, t])

  return <Plot data={traces} layout={layout} config={t.config} style={{ height: '100%' }} ariaLabel={`Composition de ${y_label} dans chaque modalité de ${x_label}`} />
}

/* Barres groupées. Complément indispensable des barres empilées : celles-ci
   ramènent chaque modalité à 100 % et permettent de comparer des compositions,
   au prix de la disparition complète des effectifs. Ici les barres sont
   juxtaposées et graduées en effectif brut, ce qui rend la comparaison directe
   entre deux cases du tableau et fait apparaître les groupes trop petits pour
   qu'on commente leur composition. */
export function GroupedBars({ data }) {
  const t = useChartTheme()
  const { rows = [], cols = [], counts = [], row_totals = [], x_label, y_label } = data

  const { traces, layout } = useMemo(() => {
    const palette = t.categorical(cols.length)

    const out = cols.map((col, c) => ({
      type: 'bar',
      orientation: 'h',
      name: String(col),
      y: rows.map(String),
      x: rows.map((_, r) => counts[r]?.[c] ?? 0),
      customdata: rows.map((_, r) => {
        const total = row_totals[r] || 0
        const value = counts[r]?.[c] ?? 0
        return [total, total > 0 ? (value / total) * 100 : 0]
      }),
      marker: { color: palette[c], line: { width: 0 } },
      hovertemplate:
        `${x_label} : %{y}<br>${y_label} : ${col}<br>` +
        'effectif : %{x:.0f} sur %{customdata[0]:.0f}<br>part : %{customdata[1]:.1f} %<extra></extra>',
    }))

    return {
      traces: out,
      layout: mergeLayout(t.layout, {
        barmode: 'group',
        bargap: 0.3,
        bargroupgap: 0.08,
        showlegend: true,
        xaxis: { ...t.axis, rangemode: 'tozero', title: axisTitle('Effectif', t) },
        yaxis: {
          ...t.axis,
          type: 'category',
          autorange: 'reversed',
          gridcolor: 'rgba(0,0,0,0)',
          title: axisTitle(x_label, t),
        },
        legend: { ...t.layout.legend, y: -0.22, traceorder: 'normal' },
        margin: { l: 140, r: 24, t: 12, b: 84 },
      }),
    }
  }, [rows, cols, counts, row_totals, x_label, y_label, t])

  return <Plot data={traces} layout={layout} config={t.config} style={{ height: '100%' }} ariaLabel={`Effectifs de ${y_label} par modalité de ${x_label}`} />
}

export function groupedFootnote(data) {
  const smallest = Math.min(...(data.row_totals || [0]))
  const alerte = smallest > 0 && smallest < 30
    ? ` La plus petite modalité de ${data.x_label} ne compte que ${fmtInt(smallest)} observations : `
      + 'ses barres sont à lire avec prudence.'
    : ''
  return (
    `Effectifs bruts, non ramenés à 100 %. Deux barres de même longueur représentent le même `
    + `nombre d'observations, quelle que soit la taille de leur groupe.${alerte} `
    + `${fmtInt(data.grand_total)} observations.`
  )
}

export function stackedFootnote(data) {
  return (
    `Chaque barre ramène une modalité de ${data.x_label} à 100 %, pour comparer des compositions ` +
    'même quand les effectifs diffèrent fortement. Cliquez une entrée de légende pour la retirer. ' +
    `${fmtInt(data.grand_total)} observations.`
  )
}

/* ---------------------------------------------------------------------------
   Mosaïque — largeur proportionnelle à l'effectif, hauteur à la composition
   -----------------------------------------------------------------------------
   L'ancienne version était un SVG à `viewBox`, dont le texte grossissait ou
   rapetissait avec le conteneur. On la reconstruit avec des barres empilées de
   LARGEUR VARIABLE, ce qui est exactement la définition d'une mosaïque, et
   rend le survol disponible sans effort.
   ------------------------------------------------------------------------ */
export function MosaicPlot({ data }) {
  const t = useChartTheme()
  const { rows = [], cols = [], counts = [], row_totals = [], grand_total = 0, x_label, y_label } = data

  const { traces, layout } = useMemo(() => {
    const palette = t.categorical(cols.length)
    const gap = 0.008 // respiration entre colonnes, en fraction de la largeur

    // Position et largeur de chaque colonne, proportionnelles à son effectif.
    const widths = rows.map((_, r) => Math.max((row_totals[r] || 0) / (grand_total || 1) - gap, 0.004))
    const centers = []
    let cursor = 0
    widths.forEach((w) => {
      centers.push(cursor + w / 2)
      cursor += w + gap
    })

    const out = cols.map((col, c) => ({
      type: 'bar',
      name: String(col),
      x: centers,
      y: rows.map((_, r) => {
        const total = row_totals[r] || 1
        return ((counts[r]?.[c] ?? 0) / total) * 100
      }),
      width: widths,
      marker: { color: palette[c], line: { width: 0 } },
      customdata: rows.map((_, r) => [String(rows[r]), counts[r]?.[c] ?? 0, row_totals[r] ?? 0]),
      hovertemplate:
        `${x_label} : %{customdata[0]}<br>${y_label} : ${col}<br>` +
        'part : %{y:.1f} %<br>effectif : %{customdata[1]:.0f} sur %{customdata[2]:.0f}<extra></extra>',
    }))

    return {
      traces: out,
      layout: mergeLayout(t.layout, {
        barmode: 'stack',
        showlegend: true,
        xaxis: {
          ...t.axis,
          tickmode: 'array',
          tickvals: centers,
          ticktext: rows.map(String),
          tickangle: tickAngle(rows),
          range: [-0.01, cursor],
          gridcolor: 'rgba(0,0,0,0)',
          title: axisTitle(`${x_label} · largeur proportionnelle à l’effectif`, t),
        },
        yaxis: {
          ...t.axis,
          range: [0, 100],
          ticksuffix: ' %',
          title: axisTitle(`Part de ${y_label}`, t),
        },
        legend: { ...t.layout.legend, y: -0.28, traceorder: 'normal' },
        margin: { l: 68, r: 24, t: 12, b: 96 },
      }),
    }
  }, [rows, cols, counts, row_totals, grand_total, x_label, y_label, t])

  return <Plot data={traces} layout={layout} config={t.config} style={{ height: '100%' }} ariaLabel={`Mosaïque croisant ${x_label} et ${y_label}`} />
}

export function mosaicFootnote(data) {
  return (
    `La largeur d’une colonne est proportionnelle à l’effectif de la modalité de ${data.x_label} ; ` +
    `sa découpe verticale donne la répartition de ${data.y_label} à l’intérieur. ` +
    `${fmtInt(data.grand_total)} observations.`
  )
}
