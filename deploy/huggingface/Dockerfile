# Dockerfile du Space Hugging Face.
#
# Il ne construit rien : l'image complète est produite par GitHub Actions
# (.github/workflows/docker.yml) et publiée sur le registre de GitHub. Le
# Space se contente de la tirer. Conséquence utile : republier l'application
# ne demande plus qu'un « Factory rebuild » côté Space, et les journaux de
# construction restent lisibles côté GitHub.
#
# L'image porte déjà son USER, son EXPOSE et son CMD : il n'y a donc rien à
# redéclarer ici.
FROM ghcr.io/youms77/issea-data-management:latest
