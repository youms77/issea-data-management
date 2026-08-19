# ISSEA Data Management

> UX Principles

| Élément | Valeur |
|----------|--------|
| **Version** | 1.0 |
| **Statut** | Draft |
| **Auteur** | YOUMBI BILLONG Joël |
| **Dernière mise à jour** | Juillet 2026 |

---

# Préambule

Ce document définit les principes fondamentaux qui gouvernent l'expérience utilisateur d'ISSEA Data Management.

Contrairement au *Product Vision Document*, qui décrit les ambitions et les objectifs du projet, ce document établit les règles de conception qui devront être respectées par l'ensemble des interfaces de l'application.

Chaque décision de design, chaque composant graphique, chaque interaction utilisateur et chaque évolution future devra être cohérente avec les principes décrits dans ce document.

Ces principes constituent la référence officielle de l'expérience utilisateur du projet.

Ils ont pour objectif de garantir une interface cohérente, intuitive, performante et durable, indépendamment des technologies utilisées ou des futures évolutions du logiciel.

Aucune décision d'interface ne devra contredire les règles établies dans ce document sans une révision explicite de celui-ci.

---

# Principe n°1 — L'utilisateur avant la technologie

## Pourquoi ?

Les utilisateurs ne viennent pas utiliser ISSEA Data Management pour manipuler des composants React, des bibliothèques Python ou des modèles statistiques.

Ils viennent répondre à une question.

Ils souhaitent comprendre leurs données, produire une analyse fiable ou résoudre un problème concret.

La technologie n'est qu'un moyen.

Elle ne doit jamais devenir une contrainte.

Une excellente interface est une interface qui permet à l'utilisateur d'oublier l'existence de la technologie sous-jacente.

Le logiciel doit donc toujours être pensé du point de vue de l'utilisateur et jamais du point de vue du développeur.

---

## Règle

Toute décision de conception devra être justifiée par un bénéfice direct pour l'utilisateur.

Une fonctionnalité ne sera jamais ajoutée parce qu'elle est techniquement intéressante.

Elle devra répondre à un besoin réel identifié chez les utilisateurs.

---

## Conséquences sur le design

Ce principe implique notamment que :

- le vocabulaire utilisé privilégie les termes métier plutôt que le jargon technique ;
- les intitulés des boutons décrivent une action compréhensible ;
- les messages d'erreur proposent une solution lorsque cela est possible ;
- les paramètres techniques inutiles sont masqués ;
- l'interface reste centrée sur les données et non sur les technologies utilisées.

---

## Exemples

✔ « Variable dépendante »

❌ « Target Variable »

---

✔ « Générer le graphique »

❌ « Exécuter Plotly »

---

✔ « Imputer les valeurs manquantes »

❌ « Exécuter SimpleImputer »

---

## Cas interdits

Il est interdit de faire apparaître dans l'interface des concepts techniques qui n'apportent aucune valeur à l'utilisateur.

Les noms de packages Python, les détails d'implémentation ou les choix techniques internes ne doivent jamais être visibles dans l'interface.

---

## Décisions qui découlent de ce principe

- Tous les composants seront conçus en fonction des besoins des utilisateurs et non des contraintes techniques.
- Les textes de l'interface seront rédigés dans un langage clair et accessible.
- Les bibliothèques utilisées resteront invisibles pour l'utilisateur final.
- Les composants React ne devront jamais imposer leur fonctionnement à l'expérience utilisateur.

# Principe n°2 — Aucun workflow imposé

> **"Le logiciel s'adapte au raisonnement de l'utilisateur, jamais l'inverse."**

---

## Pourquoi ?

Les logiciels d'analyse de données traditionnels imposent souvent une succession d'étapes rigides.

L'utilisateur doit suivre un parcours prédéfini : importer les données, nettoyer, analyser, modéliser, exporter.

Dans la pratique, cette manière de travailler ne reflète pas la réalité.

Chaque utilisateur possède ses propres objectifs.

Certains souhaitent uniquement explorer rapidement leur jeu de données.

D'autres veulent simplement remplacer quelques valeurs manquantes avant d'exporter le fichier.

Un chercheur peut avoir besoin d'exécuter directement une régression sans produire la moindre visualisation.

À l'inverse, un étudiant peut passer plusieurs heures à comparer différents graphiques sans jamais construire de modèle.

Le logiciel ne doit donc jamais imposer une manière de travailler.

Il doit offrir un ensemble cohérent d'outils que chacun peut utiliser librement selon ses besoins.

La flexibilité constitue un principe fondamental de l'expérience utilisateur.

---

## Règle

Aucune fonctionnalité ne devra dépendre artificiellement d'une autre.

Toutes les grandes fonctionnalités de l'application devront être accessibles indépendamment les unes des autres, à condition que leurs prérequis statistiques soient satisfaits.

Le logiciel doit accompagner le raisonnement de l'utilisateur sans lui imposer un chemin unique.

---

## Conséquences sur le design

Ce principe implique notamment que :

- les pages principales sont indépendantes ;
- la navigation reste libre ;
- aucun assistant ("wizard") obligatoire n'est utilisé ;
- l'utilisateur peut revenir en arrière à tout moment ;
- les données sont conservées tant que la session est active ;
- les traitements déjà effectués restent disponibles pour les analyses suivantes.

---

## Exemples

✔ L'utilisateur importe un dataset puis ouvre directement la page **Régression linéaire**.

✔ L'utilisateur commence par réaliser une ACP sans avoir effectué d'analyse univariée.

✔ L'utilisateur ouvre uniquement la page **Gestion des valeurs manquantes**, applique une méthode d'imputation puis exporte immédiatement les données.

---

## Cas interdits

❌ Obliger l'utilisateur à parcourir plusieurs écrans avant d'accéder à une fonctionnalité.

❌ Désactiver une page simplement parce qu'une autre n'a pas été visitée.

❌ Créer une logique "Étape 1 → Étape 2 → Étape 3" imposée.

---

## Décisions qui découlent de ce principe

- La sidebar donne un accès direct à toutes les grandes familles de fonctionnalités.
- Chaque page fonctionne comme un module autonome.
- Les traitements peuvent être réalisés dans n'importe quel ordre.
- L'état de l'application est conservé lors des changements de page.
- Les pages ne contiennent jamais de bouton « Suivant ».

---

# Principe n°3 — Une tâche principale par écran

> **"Un écran doit répondre à une seule intention."**

---

## Pourquoi ?

L'une des principales causes de complexité dans les logiciels scientifiques est l'accumulation de fonctionnalités sur une même page.

Lorsque plusieurs dizaines d'options sont affichées simultanément, l'utilisateur ne sait plus où regarder.

Son attention est dispersée.

Son apprentissage devient plus difficile.

Chaque écran de l'application doit donc être conçu autour d'une intention unique.

L'utilisateur doit immédiatement comprendre ce qu'il peut accomplir sur la page affichée.

Les fonctionnalités secondaires restent disponibles mais ne doivent jamais concurrencer la tâche principale.

---

## Règle

Chaque écran possède un objectif clairement identifiable.

Tous les éléments présents doivent contribuer directement à cet objectif.

Les éléments qui ne participent pas à la tâche principale sont déplacés dans des panneaux secondaires, des menus contextuels ou des sections repliables.

---

## Conséquences sur le design

Ce principe implique notamment que :

- un titre clair est présent sur chaque page ;
- un seul contenu principal occupe la majorité de l'espace disponible ;
- les actions secondaires sont regroupées ;
- les paramètres avancés sont masqués par défaut ;
- la hiérarchie visuelle met immédiatement en évidence la tâche principale.

---

## Exemples

Page « Analyse bivariée »

Objectif principal :

> Comparer deux variables.

Toute l'interface est construite autour de cette intention.

Le choix des variables apparaît en premier.

Les paramètres apparaissent ensuite.

Le graphique constitue l'élément central.

Les statistiques complémentaires sont affichées après les résultats.

L'interprétation IA clôt naturellement la page.

---

## Cas interdits

❌ Mélanger sur une même page le nettoyage des données, les graphiques, les tests statistiques et les exports.

❌ Afficher plusieurs panneaux ayant la même importance visuelle.

❌ Faire défiler plusieurs écrans pour trouver la fonctionnalité recherchée.

---

## Décisions qui découlent de ce principe

- Une page = une grande fonctionnalité.
- Le contenu principal occupe toujours la plus grande surface.
- Les panneaux secondaires restent repliables.
- Les menus contextuels remplacent les longues barres d'outils.

---

# Principe n°4 — La complexité apparaît progressivement

> **"L'utilisateur découvre la puissance du logiciel au rythme de ses besoins."**

---

## Pourquoi ?

ISSEA Data Management s'adresse aussi bien à des étudiants découvrant la statistique qu'à des chercheurs expérimentés.

Ces deux profils ne recherchent pas le même niveau de détail.

Afficher immédiatement l'ensemble des paramètres disponibles aurait deux conséquences :

- intimider les débutants ;
- ralentir les utilisateurs expérimentés.

L'application doit donc révéler progressivement sa richesse.

Les options essentielles apparaissent immédiatement.

Les paramètres spécialisés restent accessibles mais ne deviennent visibles que lorsqu'ils sont utiles.

Cette approche permet de conserver une interface simple sans limiter les possibilités offertes par le logiciel.

---

## Règle

Par défaut, seules les informations nécessaires à la réalisation de la tâche en cours sont visibles.

Les paramètres avancés apparaissent uniquement lorsque le contexte le justifie ou lorsque l'utilisateur choisit explicitement de les afficher.

---

## Conséquences sur le design

Ce principe implique notamment que :

- les accordéons sont privilégiés ;
- les panneaux sont repliables ;
- les options avancées sont masquées ;
- les formulaires évoluent dynamiquement selon les choix de l'utilisateur ;
- les paramètres inutiles disparaissent automatiquement.

---

## Exemples

Lorsqu'un utilisateur choisit un test du Khi² :

Le logiciel affiche uniquement les paramètres liés au Khi².

Si l'utilisateur sélectionne ensuite une ANOVA, les paramètres spécifiques au Khi² disparaissent automatiquement et sont remplacés par ceux de l'ANOVA.

L'utilisateur ne voit jamais des options qui ne concernent pas son analyse actuelle.

---

## Cas interdits

❌ Afficher simultanément trente paramètres.

❌ Présenter toutes les options de tous les tests statistiques dans un même formulaire.

❌ Laisser visibles des paramètres devenus inutiles.

---

## Décisions qui découlent de ce principe

- Les formulaires sont entièrement contextuels.
- Les combobox remplacent les longues listes.
- Les paramètres avancés sont contenus dans des sections repliables.
- Les interfaces évoluent dynamiquement sans rechargement de page.

---

# Principe n°5 — Chaque action doit être explicite

> **"L'utilisateur doit toujours savoir ce qu'il est sur le point de faire."**

---

## Pourquoi ?

L'analyse de données implique souvent des transformations irréversibles.

Supprimer une variable.

Remplacer des valeurs.

Recoder une modalité.

Normaliser une colonne.

Modifier le type d'une variable.

Toutes ces actions peuvent avoir un impact important sur les analyses futures.

Le logiciel ne doit donc jamais laisser place à l'ambiguïté.

Avant chaque action importante, l'utilisateur doit comprendre :

- ce qui va être modifié ;
- quelles données seront concernées ;
- quelles seront les conséquences de cette opération.

La confiance est un élément essentiel de l'expérience utilisateur.

---

## Règle

Aucune action ayant un impact sur les données ne doit être déclenchée sans que son effet soit clairement identifiable.

Les intitulés des boutons, les messages de confirmation et les aperçus doivent toujours décrire précisément l'opération réalisée.

---

## Conséquences sur le design

Ce principe implique notamment que :

- les boutons utilisent des verbes d'action ;
- les opérations critiques affichent une confirmation ;
- les traitements longs affichent leur progression ;
- les notifications expliquent ce qui vient d'être effectué ;
- lorsque cela est possible, un aperçu est présenté avant l'application définitive des modifications.

---

## Exemples

✔ « Supprimer les 3 colonnes sélectionnées »

✔ « Remplacer les valeurs manquantes par la médiane »

✔ « Créer une nouvelle variable standardisée »

Ces intitulés décrivent exactement l'action qui sera réalisée.

---

## Cas interdits

❌ Boutons intitulés « OK ».

❌ Boutons intitulés « Valider ».

❌ Boutons intitulés « Continuer ».

❌ Messages du type « Opération effectuée ».

---

## Décisions qui découlent de ce principe

- Tous les boutons utilisent un verbe d'action.
- Les notifications décrivent précisément le résultat obtenu.
- Les traitements longs affichent leur état d'avancement.
- Les opérations critiques demandent une confirmation lorsque cela est pertinent.
- Les modifications importantes sont toujours traçables dans l'historique de la session.

# Principe n°6 — Chaque résultat doit être expliqué

> **"Un résultat statistique n'a de valeur que s'il peut être compris."**

---

## Pourquoi ?

L'objectif d'une analyse de données n'est pas de produire des tableaux remplis de nombres.

L'objectif est de répondre à une question.

Or, une grande partie des utilisateurs — notamment les étudiants et les utilisateurs occasionnels — rencontrent des difficultés lorsqu'il s'agit d'interpréter les résultats produits par les logiciels statistiques.

Une p-value, un coefficient de corrélation, un intervalle de confiance, un VIF ou un coefficient de régression ne devraient jamais être présentés comme de simples nombres.

Le logiciel doit accompagner l'utilisateur dans leur interprétation.

Cette philosophie constitue l'une des principales différences entre ISSEA Data Management et les logiciels statistiques traditionnels.

L'application ne se contente pas de produire des résultats.

Elle aide l'utilisateur à comprendre ce que signifient ces résultats.

---

## Règle

Chaque résultat statistique important doit être accompagné d'une explication claire, contextualisée et rédigée dans un langage naturel.

Lorsque cela est pertinent, cette interprétation est générée automatiquement par l'assistant IA à partir des résultats obtenus.

Cette interprétation ne remplace jamais les résultats numériques.

Elle les complète.

---

## Conséquences sur le design

Ce principe implique notamment que :

- chaque graphique important possède une carte d'interprétation ;
- chaque modèle statistique dispose d'un résumé automatique ;
- les résultats sont organisés selon une progression logique : visualisation → statistiques → interprétation ;
- les termes techniques peuvent être expliqués au survol ou via une aide contextuelle ;
- les interprétations utilisent un vocabulaire pédagogique.

---

## Exemples

Après une régression linéaire :

L'utilisateur voit :

- le tableau des coefficients ;
- les indicateurs de qualité du modèle ;
- les tests statistiques.

Puis une carte apparaît automatiquement.

---

**Interprétation automatique**

> Le modèle explique environ 78 % de la variabilité de la variable étudiée (R² = 0,78). Deux variables présentent un effet statistiquement significatif sur la variable cible tandis que les autres n'ont pas montré d'influence significative au seuil de 5 %. Les hypothèses principales semblent globalement respectées, ce qui permet d'interpréter les coefficients avec confiance.

---

Après un test du Khi² :

> Les résultats indiquent une dépendance statistiquement significative entre les deux variables (p < 0,001). Cela signifie que la répartition des catégories observées est peu compatible avec une indépendance entre ces variables.

---

## Cas interdits

❌ Afficher uniquement une p-value.

❌ Afficher uniquement un tableau de coefficients.

❌ Produire des graphiques sans explication.

❌ Présenter des statistiques sans contexte.

---

## Décisions qui découlent de ce principe

- Toutes les pages d'analyse possèdent une section « Interprétation ».
- L'assistant IA est intégré naturellement dans les pages d'analyse.
- Les explications sont toujours distinguées visuellement des résultats bruts.
- L'utilisateur peut copier ou exporter les interprétations.
- Les interprétations mentionnent leurs limites lorsque cela est nécessaire.

---

# Principe n°7 — Les données restent au centre

> **"L'interface doit mettre les données en valeur, jamais les masquer."**

---

## Pourquoi ?

Les données constituent la matière première de toute analyse.

Pourtant, de nombreux logiciels accordent davantage d'espace aux menus, aux panneaux latéraux ou aux paramètres qu'aux données elles-mêmes.

Cette approche est contraire à la philosophie d'ISSEA Data Management.

Les utilisateurs viennent observer leurs données.

Les données doivent donc toujours constituer l'élément principal de l'interface.

Tout le reste n'est qu'un moyen permettant de mieux les comprendre.

---

## Règle

La plus grande partie de l'espace disponible doit être consacrée aux contenus produits par l'utilisateur :

- tableaux ;
- graphiques ;
- résultats ;
- modèles ;
- rapports.

Les éléments de navigation doivent rester discrets.

---

## Conséquences sur le design

Ce principe implique notamment que :

- la sidebar reste compacte ;
- les panneaux peuvent être repliés ;
- les graphiques utilisent une grande surface ;
- les tableaux sont larges et facilement lisibles ;
- les marges inutiles sont évitées.

---

## Exemples

Dans la page d'analyse bivariée :

Le graphique occupe environ les deux tiers de la largeur disponible.

Les paramètres sont regroupés dans une colonne plus étroite.

L'interprétation apparaît sous les résultats.

L'utilisateur regarde principalement ses données et non l'interface.

---

## Cas interdits

❌ Une sidebar occupant un tiers de la fenêtre.

❌ Plusieurs panneaux ouverts simultanément réduisant fortement la taille des graphiques.

❌ Des marges excessives réduisant inutilement la zone de travail.

---

## Décisions qui découlent de ce principe

- Les graphiques sont prioritaires dans la hiérarchie visuelle.
- Les tableaux utilisent toute la largeur disponible lorsque cela est pertinent.
- Les panneaux secondaires sont repliables.
- Les composants décoratifs restent discrets.
- Le contenu utilisateur occupe toujours la majorité de l'écran.

---

# Principe n°8 — Les paramètres suivent le contexte

> **"Le logiciel montre uniquement ce qui est utile maintenant."**

---

## Pourquoi ?

La majorité des analyses statistiques nécessitent un nombre important de paramètres.

Cependant, ces paramètres ne sont pas tous utiles simultanément.

Afficher l'ensemble des options en permanence augmente inutilement la charge cognitive.

Le logiciel doit être capable d'adapter dynamiquement son interface selon le contexte.

Les paramètres visibles doivent toujours correspondre à la tâche actuellement réalisée.

Cette adaptation constitue un élément fondamental de l'expérience utilisateur.

---

## Règle

L'ensemble des formulaires est contextuel.

Chaque choix réalisé par l'utilisateur peut modifier dynamiquement les paramètres affichés.

Aucun paramètre inutile ne doit rester visible.

---

## Conséquences sur le design

Ce principe implique notamment que :

- les formulaires évoluent automatiquement ;
- les listes déroulantes filtrent leur contenu ;
- les variables incompatibles sont désactivées ou masquées ;
- les paramètres avancés apparaissent uniquement lorsque cela devient nécessaire.

---

## Exemples

L'utilisateur choisit :

Variable X : qualitative

Variable Y : quantitative

Le logiciel propose automatiquement :

- Boxplot
- Violin Plot
- Barplot
- ANOVA
- Test de Kruskal-Wallis

Les autres méthodes deviennent invisibles.

---

Quelques secondes plus tard :

L'utilisateur choisit deux variables quantitatives.

Le logiciel remplace automatiquement les options précédentes par :

- Nuage de points
- Corrélation
- Régression
- Courbe de tendance

Aucun changement de page n'est nécessaire.

---

## Cas interdits

❌ Afficher des paramètres incompatibles.

❌ Demander à l'utilisateur de choisir manuellement un test alors que le logiciel peut le déterminer.

❌ Afficher les options de toutes les méthodes simultanément.

---

## Décisions qui découlent de ce principe

- Tous les formulaires sont intelligents.
- Les contrôles sont dynamiques.
- Les paramètres apparaissent progressivement.
- Les interfaces se mettent à jour sans rechargement.
- Le logiciel propose automatiquement les méthodes adaptées aux variables sélectionnées.

---

# Principe n°9 — Une interface cohérente

> **"Lorsqu'un utilisateur apprend une partie de l'application, il apprend toute l'application."**

---

## Pourquoi ?

La cohérence est probablement le facteur le plus important de l'expérience utilisateur.

Une interface cohérente réduit considérablement le temps d'apprentissage.

Lorsque les composants fonctionnent toujours de la même manière, l'utilisateur développe rapidement des automatismes.

À l'inverse, lorsqu'une même action produit des comportements différents selon les pages, la confiance diminue.

La cohérence doit donc être présente à tous les niveaux :

- visuel ;
- fonctionnel ;
- terminologique ;
- comportemental.

---

## Règle

Un composant identique doit toujours présenter le même comportement, la même apparence et la même logique d'interaction dans toute l'application.

Aucune exception ne doit être introduite sans justification forte.

---

## Conséquences sur le design

Ce principe implique notamment que :

- les boutons utilisent les mêmes couleurs et les mêmes tailles ;
- les formulaires sont organisés selon une structure identique ;
- les tableaux partagent les mêmes fonctionnalités ;
- les graphiques utilisent la même identité visuelle ;
- les notifications possèdent toujours le même comportement.

---

## Exemples

Une combobox fonctionne exactement de la même manière :

- dans le prétraitement ;
- dans l'analyse univariée ;
- dans l'analyse bivariée ;
- dans la modélisation.

L'utilisateur n'a jamais besoin de réapprendre son fonctionnement.

---

## Cas interdits

❌ Deux boutons « Générer » ayant des couleurs différentes.

❌ Deux tableaux utilisant des systèmes de filtres différents.

❌ Des fenêtres modales ayant des boutons placés à des endroits différents.

❌ Des animations différentes pour une même interaction.

---

## Décisions qui découlent de ce principe

- Un Design System unique gouverne toute l'application.
- Tous les composants proviennent de la même bibliothèque.
- Les espacements suivent une grille commune.
- Les couleurs possèdent une signification constante.
- Les animations sont standardisées.
- Les comportements interactifs sont identiques dans tout le logiciel.

# Principe n°10 — Les performances sont une fonctionnalité

> **"Une interface rapide est une interface plus intelligente."**

---

## Pourquoi ?

Dans une application de data science, certaines opérations peuvent nécessiter plusieurs secondes, voire plusieurs minutes : génération d'un graphique complexe, exécution d'un modèle de machine learning, calcul d'une ACP sur un grand jeu de données ou entraînement d'un modèle prédictif.

L'utilisateur accepte d'attendre lorsque le calcul est réellement complexe.

En revanche, il n'accepte jamais de ne pas comprendre ce qui se passe.

Une interface figée ou silencieuse donne immédiatement l'impression que l'application est bloquée.

La perception des performances est donc presque aussi importante que les performances elles-mêmes.

L'objectif d'ISSEA Data Management n'est pas seulement d'être rapide.

Il doit toujours donner le sentiment d'être vivant.

---

## Règle

Toute opération dont la durée dépasse environ 300 millisecondes doit fournir un retour visuel immédiat.

Toute opération dépassant une seconde doit informer explicitement l'utilisateur de son état d'avancement.

Lorsque cela est possible, une estimation de la progression ou de l'étape en cours est affichée.

---

## Conséquences sur le design

Ce principe implique notamment que :

- chaque calcul affiche un indicateur de chargement ;
- les graphiques affichent un squelette ("skeleton") avant leur rendu ;
- les tableaux volumineux sont chargés progressivement ;
- les longues opérations affichent leur étape actuelle ;
- l'utilisateur conserve la possibilité d'annuler certaines opérations longues lorsque cela est techniquement possible.

---

## Exemples

Lors de la construction d'un graphique :

```
● Génération du graphique...

✓ Préparation des données

⏳ Construction de la figure

○ Application du thème graphique
```

---

Lors d'une ACP :

```
Préparation des données...

Calcul des composantes principales...

Construction des graphiques...

Génération de l'interprétation...
```

---

## Cas interdits

❌ Écran totalement figé.

❌ Bouton qui ne réagit pas après un clic.

❌ Attente silencieuse.

❌ Spinner affiché pendant plusieurs minutes sans aucune information.

---

## Décisions qui découlent de ce principe

- Toutes les opérations importantes possèdent un état de chargement.
- Les calculs longs affichent leur progression.
- Les graphiques utilisent un skeleton avant leur affichage.
- Les notifications de fin d'opération sont systématiques.
- Les traitements asynchrones sont privilégiés lorsque cela est possible.

---

# Principe n°11 — Le logiciel doit enseigner

> **"Chaque interaction est une opportunité d'apprentissage."**

---

## Pourquoi ?

ISSEA Data Management est destiné aussi bien aux utilisateurs expérimentés qu'aux étudiants découvrant les statistiques.

Le logiciel ne doit donc pas seulement produire des résultats.

Il doit également contribuer à la montée en compétence de ses utilisateurs.

Chaque graphique, chaque test statistique, chaque modèle ou chaque indicateur constitue une occasion d'apprendre.

Cette dimension pédagogique représente l'une des caractéristiques fondamentales du projet.

L'application ne cherche pas uniquement à automatiser des analyses.

Elle cherche à développer la compréhension statistique de ses utilisateurs.

---

## Règle

Chaque fonctionnalité importante doit être accompagnée d'une aide pédagogique discrète mais facilement accessible.

Le logiciel explique les concepts lorsque cela apporte une réelle valeur.

L'apprentissage accompagne naturellement l'utilisation sans jamais ralentir les utilisateurs expérimentés.

---

## Conséquences sur le design

Ce principe implique notamment que :

- les concepts statistiques disposent d'une définition concise ;
- les indicateurs importants possèdent une aide contextuelle ;
- les graphiques peuvent être accompagnés de conseils d'interprétation ;
- les messages utilisent un vocabulaire pédagogique ;
- les explications restent facultatives afin de ne pas encombrer l'interface.

---

## Exemples

À côté de "Variance Inflation Factor (VIF)" :

ⓘ

Au survol :

> Le VIF mesure la multicolinéarité entre les variables explicatives. Une valeur supérieure à 10 indique généralement une colinéarité importante.

---

À côté de "ACP" :

ⓘ

Au clic :

- Objectif
- Conditions d'application
- Interprétation
- Limites
- Exemple

---

## Cas interdits

❌ Ouvrir automatiquement une longue documentation.

❌ Afficher des définitions techniques difficiles à comprendre.

❌ Remplacer les résultats par des explications.

---

## Décisions qui découlent de ce principe

- Tous les concepts importants disposent d'une aide contextuelle.
- Les définitions restent courtes et pédagogiques.
- Les utilisateurs avancés peuvent ignorer totalement ces aides.
- Les interprétations automatiques complètent les résultats.
- Les contenus pédagogiques sont homogènes dans toute l'application.

---

# Principe n°12 — L'intelligence artificielle accompagne sans remplacer

> **"L'IA conseille. L'utilisateur décide."**

---

## Pourquoi ?

L'intelligence artificielle constitue un formidable outil d'assistance.

Elle peut expliquer des résultats statistiques, proposer des pistes d'analyse, résumer un modèle ou aider à interpréter un graphique.

Cependant, elle ne doit jamais retirer le contrôle à l'utilisateur.

Une IA qui décide à la place de l'utilisateur réduit la confiance accordée au logiciel.

À l'inverse, une IA qui accompagne intelligemment le raisonnement augmente la compréhension tout en laissant l'utilisateur libre de ses choix.

ISSEA Data Management considère donc l'IA comme un assistant, et non comme un pilote automatique.

---

## Règle

Toutes les recommandations produites par l'IA doivent être présentées comme des suggestions.

L'utilisateur reste toujours libre de les accepter, de les ignorer ou de suivre une autre approche.

L'application doit distinguer clairement :

- les résultats calculés ;
- les interprétations générées par l'IA ;
- les recommandations méthodologiques.

Ces trois éléments ne doivent jamais être confondus.

---

## Conséquences sur le design

Ce principe implique notamment que :

- les cartes générées par l'IA possèdent une identité visuelle spécifique ;
- les recommandations apparaissent dans un panneau dédié ;
- les résultats numériques restent toujours visibles ;
- l'utilisateur peut masquer les analyses générées par l'IA ;
- les explications mentionnent explicitement qu'elles ont été générées automatiquement.

---

## Exemples

Après une régression :

──────────────────────────

📊 Résultats statistiques

...

──────────────────────────

🤖 Interprétation automatique

...

──────────────────────────

💡 Recommandations

- Vérifier les résidus.
- Tester une transformation logarithmique.
- Examiner la multicolinéarité.

---

L'utilisateur distingue immédiatement :

- les faits ;
- leur interprétation ;
- les conseils.

---

## Cas interdits

❌ Modifier automatiquement un modèle.

❌ Choisir un test statistique sans informer l'utilisateur.

❌ Masquer les résultats numériques au profit d'un résumé IA.

❌ Présenter une interprétation IA comme une vérité absolue.

---

## Décisions qui découlent de ce principe

- L'IA reste toujours identifiable.
- Les recommandations sont facultatives.
- Les résultats bruts restent prioritaires.
- Les interprétations sont exportables.
- L'utilisateur conserve toujours le dernier mot.

# Principe n°13 — L'utilisateur garde toujours le contrôle

> **"Le logiciel propose. L'utilisateur dispose."**

---

## Pourquoi ?

La confiance constitue un élément essentiel de toute application manipulant des données.

Les utilisateurs doivent toujours savoir :

- quelles données sont utilisées ;
- quelles transformations ont été appliquées ;
- quelles analyses ont été réalisées ;
- quelles modifications restent réversibles.

Une interface qui agit sans prévenir ou qui modifie silencieusement les données crée immédiatement de la méfiance.

ISSEA Data Management doit au contraire inspirer la confiance.

Chaque action importante doit être visible, compréhensible et, lorsque cela est possible, réversible.

Le logiciel accompagne les décisions de l'utilisateur sans jamais les prendre à sa place.

---

## Règle

L'utilisateur reste maître de toutes les décisions ayant un impact sur ses données.

Aucune modification importante ne doit être réalisée automatiquement sans être clairement signalée.

Lorsque cela est possible, toute opération doit pouvoir être annulée ou reproduite.

---

## Conséquences sur le design

Ce principe implique notamment que :

- les transformations sont enregistrées dans un historique de session ;
- les jeux de données peuvent être restaurés à un état précédent ;
- les opérations importantes affichent un résumé avant leur exécution ;
- les analyses restent reproductibles ;
- les exports indiquent clairement les traitements réalisés.

---

## Exemples

Avant la suppression de colonnes :

```
Vous êtes sur le point de supprimer :

• Âge
• Revenu
• Profession

Nombre de colonnes concernées : 3

Cette opération pourra être annulée tant que la session reste active.
```

---

Après une normalisation :

```
✓ Normalisation appliquée

Méthode :
StandardScaler

Colonnes concernées :
5

Heure :
14:36
```

---

## Cas interdits

❌ Modifier silencieusement les données.

❌ Remplacer automatiquement des valeurs sans avertissement.

❌ Lancer une analyse différente de celle demandée.

❌ Cacher les transformations réalisées.

---

## Décisions qui découlent de ce principe

- Toutes les transformations sont historisées.
- Les opérations critiques sont confirmées lorsque nécessaire.
- Les traitements restent traçables.
- Les exports documentent les analyses réalisées.
- Les utilisateurs peuvent consulter l'historique de leur session.

---

# Principe n°14 — La confiance avant tout

> **"Une interface inspire confiance lorsqu'elle est prévisible, transparente et honnête."**

---

## Pourquoi ?

La data science repose sur des décisions parfois importantes.

Une erreur d'interprétation peut conduire à une mauvaise décision scientifique, économique ou opérationnelle.

Le logiciel ne doit donc jamais donner une impression de certitude lorsqu'il existe une incertitude.

Les limites des méthodes doivent être clairement indiquées.

Les recommandations générées par l'IA doivent être présentées comme des recommandations.

Les hypothèses des modèles doivent être rappelées.

L'utilisateur doit toujours savoir dans quelles conditions un résultat est valable.

---

## Règle

Le logiciel communique honnêtement ses limites.

Il distingue toujours :

- les faits observés ;
- les calculs réalisés ;
- les hypothèses ;
- les recommandations ;
- les interprétations.

---

## Conséquences sur le design

Ce principe implique notamment que :

- les hypothèses statistiques sont rappelées ;
- les avertissements sont visibles sans être alarmants ;
- les messages utilisent un ton neutre ;
- les limites des modèles sont expliquées ;
- les recommandations IA mentionnent leur caractère indicatif.

---

## Exemples

Après une ANOVA :

```
Hypothèses principales

✓ Indépendance

✓ Homogénéité des variances

⚠ Normalité partiellement respectée

Les résultats doivent être interprétés avec prudence.
```

---

Après une régression :

```
Le modèle présente une multicolinéarité importante.

Les coefficients restent calculés correctement mais leur interprétation individuelle peut être moins fiable.
```

---

## Cas interdits

❌ "Le meilleur modèle est..."

❌ "Cette variable explique la causalité."

❌ "Cette analyse prouve que..."

---

## Décisions qui découlent de ce principe

- Le logiciel adopte un vocabulaire scientifique.
- Les avertissements sont clairement distingués des erreurs.
- Les hypothèses sont systématiquement rappelées.
- Les interprétations restent nuancées.
- L'IA ne formule jamais d'affirmations catégoriques sans fondement.

---

# Principe n°15 — Une expérience agréable pendant plusieurs heures

> **"Une bonne interface ne fatigue pas son utilisateur."**

---

## Pourquoi ?

Contrairement à de nombreuses applications web, un logiciel de data science est utilisé pendant de longues sessions de travail.

Les utilisateurs passent parfois plusieurs heures à explorer leurs données, tester différents modèles et interpréter leurs résultats.

L'interface doit donc être pensée pour limiter la fatigue visuelle et cognitive.

Une bonne expérience utilisateur ne se résume pas à un beau design.

Elle doit rester confortable, même après plusieurs heures d'utilisation.

---

## Règle

Toutes les décisions de design doivent favoriser un travail prolongé.

La lisibilité, la cohérence, la stabilité visuelle et le confort priment sur les effets graphiques spectaculaires.

---

## Conséquences sur le design

Ce principe implique notamment que :

- les contrastes restent confortables ;
- les animations sont discrètes ;
- les couleurs sont utilisées avec modération ;
- les espaces facilitent la lecture ;
- les composants possèdent une taille confortable.

---

## Exemples

L'utilisateur passe trois heures à comparer plusieurs modèles.

À la fin de sa session :

- il retrouve facilement ses analyses ;
- les interfaces restent lisibles ;
- aucune animation ne perturbe sa concentration ;
- la fatigue visuelle est limitée.

Le logiciel s'efface derrière le travail intellectuel.

---

## Cas interdits

❌ Animations permanentes.

❌ Couleurs agressives.

❌ Clignotements.

❌ Changements brusques de mise en page.

❌ Notifications intrusives.

---

## Décisions qui découlent de ce principe

- Les animations restent rares et utiles.
- Les palettes de couleurs privilégient le confort.
- Les transitions sont douces.
- Les composants conservent une stabilité visuelle.
- Les interfaces favorisent les longues sessions de travail.

---

# Conclusion

Les quinze principes présentés dans ce document constituent le socle de l'expérience utilisateur d'ISSEA Data Management.

Ils ne décrivent pas uniquement des choix de design ou d'ergonomie.

Ils définissent une philosophie de conception qui devra guider toutes les évolutions futures du projet.

Chaque nouvelle fonctionnalité, chaque nouveau composant, chaque nouvelle page et chaque interaction devra être évaluée à la lumière de ces principes.

Lorsqu'une décision de conception est envisagée, la question ne devra pas être :

> « Cette solution est-elle facile à développer ? »

mais :

> « Cette solution respecte-t-elle les principes d'expérience utilisateur du projet ? »

Ces principes constituent ainsi la référence officielle de l'UX d'ISSEA Data Management.

Ils garantissent que, malgré l'évolution des technologies, l'application conservera une identité cohérente, intuitive, pédagogique et centrée sur les besoins réels de ses utilisateurs.

---

# Synthèse des 15 principes

| N° | Principe | Idée fondamentale |
|----|----------|-------------------|
| 1 | L'utilisateur avant la technologie | La technique doit être invisible. |
| 2 | Aucun workflow imposé | L'utilisateur choisit son parcours. |
| 3 | Une tâche principale par écran | Un écran = une intention. |
| 4 | La complexité apparaît progressivement | Révéler la puissance au bon moment. |
| 5 | Chaque action doit être explicite | Toujours savoir ce qui va se passer. |
| 6 | Chaque résultat doit être expliqué | Les résultats doivent être compris. |
| 7 | Les données restent au centre | L'interface met en valeur les données. |
| 8 | Les paramètres suivent le contexte | Afficher uniquement ce qui est utile. |
| 9 | Une interface cohérente | Les mêmes composants se comportent toujours de la même façon. |
| 10 | Les performances sont une fonctionnalité | Toujours donner un retour à l'utilisateur. |
| 11 | Le logiciel doit enseigner | Chaque interaction est une occasion d'apprendre. |
| 12 | L'IA accompagne sans remplacer | L'utilisateur garde la décision finale. |
| 13 | L'utilisateur garde toujours le contrôle | Les données restent sous son contrôle. |
| 14 | La confiance avant tout | Transparence, honnêteté et rigueur scientifique. |
| 15 | Une expérience agréable pendant plusieurs heures | Concevoir pour les longues sessions de travail. |

---

## Documents liés

- **001_Product_Vision.md** : Vision stratégique et objectifs du projet.
- **003_Information_Architecture.md** : Organisation de l'application et navigation.
- **004_Design_System.md** : Définition de l'identité visuelle et des règles graphiques.
- **005_Component_Library.md** : Catalogue des composants UI.