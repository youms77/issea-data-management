# Publier Data Management sur Google Cloud Run

Choisi le 30 août 2026 après vérification de trois candidats (voir
`Desktop\Portfolio_youms77\ETAT_DU_CHANTIER.md`). Cloud Run est le seul des
trois à offrir assez de mémoire pour cette image sans risquer un conteneur qui
plante en boucle : pandas, scikit-learn, catboost, xgboost, shap et
statsmodels pèsent, à eux seuls, plusieurs centaines de mégaoctets rien qu'à
l'import. Contrepartie : Google demande une carte bancaire pour vérifier
l'identité. C'est une simple empreinte, pas un abonnement — voir la section
« Sur la carte bancaire » plus bas avant de commencer.

Aucune étape ci-dessous n'a besoin de `gcloud` ni d'installer quoi que ce
soit en local : tout se fait dans la console web. L'image est déjà publique
sur `ghcr.io/youms77/issea-data-management:latest`, vérifiée tirable en
anonyme ; Cloud Run sait la tirer directement depuis juillet 2026.

## Une seule fois, à la création

1. **Créer un compte Google Cloud** sur https://console.cloud.google.com,
   si vous n'en avez pas déjà un (le compte Google suffit comme identifiant,
   ce n'est qu'à l'étape de facturation qu'une carte est demandée).

2. **Créer un projet** (bouton en haut de la console, à côté du logo Google
   Cloud) — par exemple `issea-portfolio`. Un projet est gratuit en soi ; il
   n'entraîne aucun coût tant qu'aucune ressource ne tourne dedans.

3. **Activer la facturation** (Google l'exigera de toute façon dès qu'on
   essaiera de créer un service Cloud Run) : *Billing* dans le menu, *Link a
   billing account*, ajouter une carte. Voir « Sur la carte bancaire »
   ci-dessous avant cette étape.

4. **Ouvrir Cloud Run** : https://console.cloud.google.com/run — accepter
   l'activation de l'API si elle est proposée (gratuite, ne fait qu'autoriser
   le service à exister).

5. **Déployer le conteneur** :
   - bouton **Deploy container** → **Service**
   - *Container image URL* : `ghcr.io/youms77/issea-data-management:latest`
   - *Service name* : `issea-data-management`
   - *Region* : `europe-west1` (Belgique) ou `europe-west9` (Paris) — au plus
     près, pour que les temps de réponse restent bons depuis le Cameroun et
     l'Europe
   - *Authentication* : **Allow unauthenticated invocations** — sans cette
     case, personne ne peut ouvrir la page sans un jeton Google, ce qui
     casserait exactement l'objectif (« un jury clique et ça marche »)

6. **Dérouler *Container(s), Volumes, Networking, Security*** et régler :
   - onglet **Container** → **Resources** :
     - *Memory* : **1 GiB** au minimum (2 GiB si le budget le permet — voir
       « Sur la carte bancaire »). Le réglage par défaut, 512 Mo, est
       probablement TROP JUSTE pour cette pile ; c'est justement ce qui a
       éliminé Render et Koyeb.
     - *CPU* : 1 vCPU, réglage par défaut.
     - *Port* : laisser `8080`. Cloud Run pose sa propre variable `PORT` sur
       ce numéro, et `backend/main.py` la lit déjà — rien à changer côté
       code.
   - onglet **Container** → **Variables & Secrets** → **Add variable**,
     trois entrées :

     | Nom | Valeur |
     |---|---|
     | `LLM_PROVIDER` | `groq` |
     | `LLM_MODEL` | l'identifiant exact repris de console.groq.com/docs/models |
     | `LLM_API_KEY` | voir juste en dessous |

     Pour `LLM_API_KEY`, préférer **Reference a secret** à un simple
     `Add variable` : Cloud Run propose de créer un secret Secret Manager
     directement depuis cet écran (*Create new secret*), colle la clé, et
     seule une référence apparaît dans la configuration du service — la clé
     elle-même n'apparaît alors dans AUCUN journal. Un `Add variable` classique
     fonctionne aussi et coûte moins de manipulations : acceptable pour un
     premier déploiement, à durcir ensuite si le temps le permet.

   - onglet **Autoscaling** :
     - *Minimum instances* : **0**. C'est ce qui garde ce service gratuit :
       aucune instance ne tourne, donc aucun coût, tant que personne ne
       consulte le site. Le prix à payer est un temps de démarrage à froid
       (probablement 15 à 30 secondes, cette pile Python étant lourde) sur la
       toute première requête après un moment d'inactivité. Passer ce réglage
       à 1 juste avant un entretien ou une soutenance supprime ce délai, au
       prix d'un service qui tourne en continu — donc potentiellement payant,
       voir plus bas.
     - *Maximum instances* : 2 ou 3 suffit largement pour une démonstration ;
       cela évite aussi qu'un pic de trafic inattendu ne fasse grimper la
       facture.

7. **Create.** Le premier démarrage prend quelques minutes : Cloud Run tire
   l'image (environ 700 Mo compressés), puis attend que le conteneur réponde
   sur le port configuré.

8. **Récupérer l'URL**, affichée en haut de la page du service, de la forme
   `https://issea-data-management-XXXXXXXXXX.a.run.app`. La reporter :
   - dans `README.md`, à la place du commentaire HTML `<!-- Live demo: ... -->`
   - dans `markmap.html`
   - dans le hub, une fois écrit (phase F)

## Vérifier que ça marche

Ouvrir `<URL>/api/health` : doit répondre `{"status":"ok",...}` avec
`"frontend_bundled":true`. Puis ouvrir `<URL>/` tout court : la page d'accueil
React doit s'afficher. Si la première ouverture après un moment d'inactivité
met du temps à répondre, c'est le démarrage à froid décrit plus haut, pas une
panne.

## Sur la carte bancaire

Cloud Run facture à l'usage, sans abonnement, avec un palier gratuit qui ne
s'épuise jamais : 2 millions de requêtes par mois, 450 000 Gio-secondes de
mémoire par mois. Pour une démonstration à faible trafic — quelques dizaines
de visites par jour pendant une saison de candidatures — la facture attendue
est de **0 dollar**. Le risque n'est pas nul pour autant :

- un pic de trafic imprévu (le lien partagé largement, par exemple) pourrait
  dépasser le palier gratuit. Les plafonds *Maximum instances* posés plus
  haut limitent ce risque, mais ne l'annulent pas complètement.
- **Poser une alerte de budget** dès la création du compte réduit ce risque à
  presque rien : *Billing* → *Budgets & alerts* → créer un budget à 1 ou 2
  dollars avec une alerte par e-mail à 50 % et 100 %. Cela ne bloque rien,
  cela prévient seulement.

Éteindre le service ne coûte rien de plus qu'un clic (*Cloud Run* → le
service → **Delete**), à tout moment, sans engagement à résilier.

## Redéployer une nouvelle version

Rien à faire ici : une poussée sur `main` reconstruit l'image et republie
l'étiquette `latest` sur `ghcr.io`. Pour que Cloud Run la prenne, ouvrir le
service, **Edit & Deploy New Revision**, laisser l'URL d'image identique
(`:latest`), **Deploy** — Cloud Run retire l'image à ce moment-là, elle n'est
pas mise à jour toute seule.

## Si le déploiement échoue

- **« Container failed to start »** : presque toujours la mémoire. Remonter à
  2 GiB dans *Resources* et redéployer.
- **« Image not found » ou `denied`** : vérifier que le paquet est bien public
  sur https://github.com/users/youms77/packages/container/issea-data-management/settings
- **La page s'affiche mais l'assistant IA répond une erreur** : `LLM_API_KEY`
  absente ou mal recopiée (espace de trop, guillemets copiés par erreur). Ce
  n'est jamais la clé QUI a fui : cette procédure ne la fait jamais entrer
  dans un journal ni un fichier versionné.
