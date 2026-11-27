#!/usr/bin/env python3
"""Crée (ou remet) des données de démonstration locales : un admin et un client fictifs, un article du catalogue,
deux devis et une mission. Les mails partent vers Mailpit (local).
Fichier .demo.json à la racine (chmod 600, ignoré par git) : à créer avec le superutilisateur PocketBase
{"superutilisateur": {"email": ..., "password": ...}} ; le script y ajoute les comptes admin et client de démo.
  python3 scripts/donnees_demo.py [--pb http://127.0.0.1:8098]
"""
import argparse, json, secrets, os
from pathlib import Path
import requests

ap = argparse.ArgumentParser(); ap.add_argument("--pb", default="http://127.0.0.1:8098"); a = ap.parse_args()
RACINE = Path(__file__).resolve().parent.parent
fichier = RACINE / ".demo.json"
demo = json.loads(fichier.read_text())
demo.setdefault("admin", {"email": "admin@demo.localhost", "password": secrets.token_urlsafe(18)})
demo.setdefault("client", {"email": "client@demo.localhost", "password": secrets.token_urlsafe(18)})
cred = demo["superutilisateur"]
os.umask(0o077); fichier.write_text(json.dumps(demo)); fichier.chmod(0o600)
s = requests.Session()
s.headers["Authorization"] = s.post(f"{a.pb}/api/collections/_superusers/auth-with-password", json={"identity": cred["email"], "password": cred["password"]}).json()["token"]

def upsert(col, filtre, corps):
    r = s.get(f"{a.pb}/api/collections/{col}/records", params={"filter": filtre, "perPage": 1}).json()["items"]
    if r: return s.patch(f"{a.pb}/api/collections/{col}/records/{r[0]['id']}", json=corps).json()
    x = s.post(f"{a.pb}/api/collections/{col}/records", json=corps); x.raise_for_status(); return x.json()

for col, k in (("comptes_admin", "admin"), ("comptes_clients", "client")):
    c = demo[k]
    upsert(col, f'email = "{c["email"]}"', {"email": c["email"], "password": c["password"], "passwordConfirm": c["password"], "verified": True})
cli = upsert("clients", 'nom_entreprise = "Atelier Démo"', {"nom_entreprise": "Atelier Démo", "statut": "Client actif", "secteur_activite": "Artisanat"})
con = upsert("contacts", f'email = "{demo["client"]["email"]}"', {"prenom": "Camille", "nom": "Démo", "email": demo["client"]["email"], "id_client": cli["id"], "source": "Saisie manuelle"})
# Le compte client est relié à sa fiche (c'est elle qui donne les droits) ; rattachement vérifié par l'admin.
upsert("contacts", f'id = "{con["id"]}"', {"rattachement": "Vérifié"})
c = demo["client"]
upsert("comptes_clients", f'email = "{c["email"]}"', {"email": c["email"], "password": c["password"], "passwordConfirm": c["password"], "verified": True, "id_contact": con["id"]})
presta = upsert("prestations", 'nom = "Installation et réglages"', {"nom": "Installation et réglages", "description": "Installation sur place et réglages.", "livrables": "Installation. Réglages. Prise en main.", "delai_indicatif": "1 semaine", "prix_base": 900})
upsert("devis", 'reference = "D-DEMO-001"', {"reference": "D-DEMO-001", "id_client": cli["id"], "id_contact": con["id"], "id_prestation": presta["id"], "date_devis": "2026-11-02", "montant_ht": 900, "montant_tva": 180, "montant_ttc": 1080, "statut_envoi": "Envoyé", "date_envoi": "2026-11-02"})
upsert("devis", 'reference = "D-DEMO-002"', {"reference": "D-DEMO-002", "id_client": cli["id"], "id_contact": con["id"], "id_prestation": presta["id"], "date_devis": "2026-10-20", "montant_ht": 600, "montant_tva": 120, "montant_ttc": 720, "statut_envoi": "Envoyé", "statut_validation": "Validé"})
upsert("missions", 'nom_mission = "Mission démo : installation"', {"nom_mission": "Mission démo : installation", "id_client": cli["id"], "id_prestation": presta["id"], "description": "Installation sur place et réglages.", "date_debut": "2026-10-21", "date_fin_prevue": "2026-11-15", "budget": 600, "statut": "En cours"})
print("Données de démonstration prêtes (identifiants dans .demo.json).")
