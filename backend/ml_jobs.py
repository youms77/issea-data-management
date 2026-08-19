"""
ISSEA Data Management — Gestion des entraînements longs en tâche de fond.

Objectif : permettre d'annuler un entraînement en cours et d'estimer sa durée
avant de le lancer, SANS modifier ml_utils.train_model / ml_classification.
train_classifier (ils restent l'unique source de vérité pour l'entraînement).

Principe :
- Le vrai entraînement tourne dans un SOUS-PROCESSUS (multiprocessing), pas un
  thread : un thread ne peut pas être interrompu au milieu d'un calcul
  scikit-learn déjà lancé (le code C/Cython ne vérifie aucun drapeau pendant
  le calcul). Un sous-processus, lui, peut être tué instantanément avec
  terminate(), quel que soit le modèle.
- Le sous-processus est créé par "fork" (copie mémoire du processus principal
  à l'instant du fork). C'est nécessaire ici parce que la session (données,
  configuration) vit en mémoire (session_store.py) : le sous-processus hérite
  ainsi de cette mémoire sans qu'on ait besoin de tout ré-envoyer.
  Limite connue : "fork" n'existe pas sous Windows. Sur ce système, le
  démarrage d'un job échoue proprement (voir fork_available()), et le
  frontend retombe sur l'entraînement classique (bouton existant, sans
  annulation).
- Le sous-processus renvoie son résultat par une Queue (le run entraîné).
  Comme ce résultat est produit dans une copie mémoire séparée, c'est
  poll_job() — exécuté dans le processus principal — qui l'enregistre dans
  le vrai session_store, au moment où il détecte la fin du job.
"""

from __future__ import annotations

import multiprocessing as mp
import time
import traceback
import uuid
from typing import Any, Dict

_JOBS: Dict[str, Dict[str, Any]] = {}
_MAX_FINISHED_AGE_SECONDS = 30 * 60  # nettoyage des jobs terminés après 30 min


def fork_available() -> bool:
    """True si ce serveur peut lancer des entraînements annulables (Linux / macOS)."""
    return "fork" in mp.get_all_start_methods()


def _train_worker(queue, session_id, model_id, preset, params, cv_folds):
    """Exécuté DANS le sous-processus. N'écrit jamais directement dans le
    session_store du processus principal (impossible entre process séparés) —
    le run est simplement renvoyé via la queue."""
    try:
        from backend import ml_utils
        run = ml_utils.train_model(session_id, model_id, preset, params, cv_folds)
        queue.put({"status": "done", "run": run})
    except Exception as e:  # HTTPException incluse : on ne garde que le message
        detail = getattr(e, "detail", None) or str(e) or "Échec de l'entraînement."
        queue.put({"status": "error", "error": str(detail), "trace": traceback.format_exc()})


def start_job(session_id: str, model_id: str, preset, params, cv_folds: int,
             estimated_seconds: float | None) -> str:
    if not fork_available():
        raise RuntimeError(
            "L'entraînement annulable n'est pas disponible sur ce serveur (nécessite Linux ou macOS)."
        )
    ctx = mp.get_context("fork")
    queue = ctx.Queue()
    proc = ctx.Process(
        target=_train_worker,
        args=(queue, session_id, model_id, preset, params, cv_folds),
        daemon=True,
    )
    job_id = str(uuid.uuid4())
    proc.start()
    _JOBS[job_id] = {
        "session_id": session_id,
        "process": proc,
        "queue": queue,
        "started_at": time.time(),
        "finished_at": None,
        "estimated_seconds": estimated_seconds,
        "status": "running",
        "run": None,
        "error": None,
    }
    _cleanup_old_jobs()
    return job_id


def poll_job(job_id: str) -> dict:
    """À appeler régulièrement (sondage) depuis le frontend. Dès que le job est
    détecté terminé avec succès, le run est enregistré dans le VRAI
    session_store du processus principal (celui du sous-processus est perdu
    à la fin de celui-ci)."""
    job = _JOBS.get(job_id)
    if job is None:
        raise KeyError("Entraînement introuvable (déjà nettoyé ou identifiant invalide).")

    if job["status"] == "running":
        if not job["queue"].empty():
            msg = job["queue"].get()
            job["status"] = msg["status"]
            job["finished_at"] = time.time()
            if msg["status"] == "done":
                job["run"] = msg["run"]
                from backend import ml_utils
                from backend.session_store import set_value
                runs = ml_utils.get_runs(job["session_id"])
                runs[msg["run"]["run_id"]] = msg["run"]
                set_value(job["session_id"], "modeling_runs", runs)
            else:
                job["error"] = msg.get("error")
            job["process"].join(timeout=2)
        elif not job["process"].is_alive():
            job["status"] = "error"
            job["finished_at"] = time.time()
            job["error"] = ("L'entraînement s'est arrêté de façon inattendue "
                            "(à court de mémoire ? modèle trop lourd pour les ressources du serveur ?).")

    elapsed = (job["finished_at"] or time.time()) - job["started_at"]
    return {
        "job_id": job_id,
        "status": job["status"],
        "elapsed_seconds": round(elapsed, 1),
        "estimated_seconds": job["estimated_seconds"],
        "error": job["error"],
    }


def take_result(job_id: str) -> dict:
    """Renvoie le run entraîné (déjà persisté par poll_job) une fois status == 'done'."""
    job = _JOBS.get(job_id)
    if job is None or job["status"] != "done":
        raise KeyError("Résultat indisponible : l'entraînement n'est pas terminé avec succès.")
    return job["run"]


def cancel_job(job_id: str) -> dict:
    job = _JOBS.get(job_id)
    if job is None:
        raise KeyError("Entraînement introuvable (déjà nettoyé ou identifiant invalide).")
    if job["status"] == "running":
        job["process"].terminate()
        job["process"].join(timeout=2)
        job["status"] = "cancelled"
        job["finished_at"] = time.time()
    return {"job_id": job_id, "status": job["status"]}


def _cleanup_old_jobs():
    now = time.time()
    stale = [jid for jid, j in _JOBS.items()
             if j["finished_at"] and (now - j["finished_at"]) > _MAX_FINISHED_AGE_SECONDS]
    for jid in stale:
        _JOBS.pop(jid, None)
