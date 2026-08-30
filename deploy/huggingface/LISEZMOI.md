# Publier le Space Hugging Face

**Voie écartée le 30 août 2026** pour Data Management : un Space Docker exige
un compte PRO à 9 dollars par mois, ce que Google Cloud Run évite en tirant
la même image gratuitement (mise à l'échelle à zéro). Voir
[`deploy/cloudrun/LISEZMOI.md`](../cloudrun/LISEZMOI.md), la procédure
réellement suivie. Ce dossier reste au cas où Hugging Face PRO serait pris
plus tard pour héberger les deux applications R, qui n'ont pas d'alternative
gratuite aussi simple.

Ce dossier contient les deux seuls fichiers dont le Space a besoin. Ils ne sont
pas utilisés par l'application : ils sont recopiés dans le dépôt du Space.

## Une seule fois, à la création

1. Créer le Space sur https://huggingface.co/new-space
   - propriétaire : `youms77`
   - nom : `issea-data-management`
   - SDK : **Docker**, modèle « Blank »
   - visibilité : publique

2. Déposer les secrets dans **Settings**, section *Variables and secrets*.
   Ce sont des **secrets**, pas des variables, car ils ne doivent pas
   apparaître dans les journaux :

   | Nom | Valeur |
   |---|---|
   | `LLM_PROVIDER` | `groq` |
   | `LLM_API_KEY` | la clé Groq, **régénérée** après la mise en dépôt public |
   | `LLM_MODEL` | l'identifiant exact repris de console.groq.com/docs/models |

   Les plafonds de l'assistant ont des valeurs par défaut (30 par IP et par
   heure, 500 par jour). Pour les changer, ajouter `AI_RATE_PER_IP_HOUR` ou
   `AI_RATE_PER_DAY` comme variables, pas comme secrets.

3. Pousser les deux fichiers dans le dépôt du Space :

   ```bash
   git clone https://huggingface.co/spaces/youms77/issea-data-management space
   cp deploy/huggingface/Dockerfile deploy/huggingface/README.md space/
   cd space && git add . && git commit -m "Tire l'image publiee par GitHub Actions" && git push
   ```

   Le `git push` demande le nom d'utilisateur Hugging Face et un **jeton
   d'accès en écriture** (https://huggingface.co/settings/tokens) en guise de
   mot de passe.

## Ensuite, à chaque nouvelle version

Rien à faire ici. Une poussée sur `main` reconstruit l'image et remplace
l'étiquette `latest`. Pour que le Space prenne la nouvelle image, aller dans
ses **Settings** et lancer **Factory rebuild** : sans cela, il continue de
servir la couche qu'il a déjà en cache.

## Vérifier que l'image est bien publique

Le registre de GitHub publie en privé par défaut selon les cas. Si le Space
échoue avec `denied` ou `unauthorized` au moment de tirer l'image, ouvrir
https://github.com/users/youms77/packages/container/issea-data-management/settings
et passer la visibilité du paquet à **Public**.
