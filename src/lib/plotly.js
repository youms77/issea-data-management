/* =============================================================================
   plotly.js — assemblage SUR MESURE
   -----------------------------------------------------------------------------
   La distribution complète de plotly.js pèse plus de 3 Mo : elle embarque les
   cartes, la 3D, la finance, les diagrammes ternaires… dont l'application n'a
   aucun usage. On part donc du noyau et on n'enregistre que les types de tracé
   réellement employés.

   Ce qui est enregistré, et pourquoi :
     scatter    nuages de points, courbes, violons (aire fermée), plans
                factoriels, ellipses de confiance.
     bar        barres, barres empilées, mosaïque (barres de largeur variable),
                éboulis, moyennes avec intervalles de confiance.
     box        boîtes à moustaches. Accepte des quartiles DÉJÀ calculés
                (q1/median/q3/lowerfence/upperfence), ce qui évite de faire
                redescendre les valeurs brutes : le contrat du backend reste
                inchangé, et les chiffres affichés sont exactement les siens.
     heatmap    tableaux de contingence, matrices de corrélation.
     contour    densité conjointe de deux quantitatives.
     pie        anneaux (limités aux faibles cardinalités).
     treemap    répartition d'une catégorielle par aires.

   Trois absences délibérées :
     - `violin` : le backend renvoie déjà les points de densité (noyau
       gaussien) ; un violon se dessine alors avec `scatter` + `fill: toself`,
       pour un rendu identique et un module de moins.
     - `histogram` : les classes sont calculées côté serveur et arrivent prêtes,
       on les trace donc en `bar`. Laisser plotly recompter donnerait un second
       découpage, différent de celui des statistiques affichées à côté.
     - `scattergl` : la variante WebGL pèse à elle seule plus lourd que tout le
       reste (pile regl et shaders). Or les charges utiles de nuages sont
       plafonnées à 2 000 points par le backend, très en deçà du seuil où le SVG
       faiblit. On ne paie pas 200 Ko pour un cas qui ne se présente pas.

   Le module est chargé à la demande par les pages d'analyse (React.lazy dans
   App.jsx) : la page d'accueil n'en paie pas le coût.
   ========================================================================== */

import Plotly from 'plotly.js/lib/core'

import bar from 'plotly.js/lib/bar'
import box from 'plotly.js/lib/box'
import contour from 'plotly.js/lib/contour'
import heatmap from 'plotly.js/lib/heatmap'
import pie from 'plotly.js/lib/pie'
import scatter from 'plotly.js/lib/scatter'
import treemap from 'plotly.js/lib/treemap'

import localeFr from 'plotly.js/lib/locales/fr'

Plotly.register([bar, box, contour, heatmap, pie, scatter, treemap])

/* Barre d'outils et messages en français. */
Plotly.register(localeFr)

export default Plotly
