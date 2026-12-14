#!/usr/bin/env python3
"""Crée (ou remet) des données de démonstration locales couvrant tout le CRM : comptes admin et client, clients, contacts,
catalogue (services et produits en stock), devis à lignes, factures (acompte, solde, relance, paiement), commandes
fournisseurs (brouillon, reçue partiellement, facturée), achats, échanges et événements.
Les états (numéros, stock, paiements, statuts) passent par les vraies routes admin : les hooks font les calculs.
Les mails partent vers Mailpit et les PDF sont faits par Gotenberg (locaux). Le script peut être relancé sans doublons.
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
    if r:
        x = s.patch(f"{a.pb}/api/collections/{col}/records/{r[0]['id']}", json=corps)
    else:
        x = s.post(f"{a.pb}/api/collections/{col}/records", json=corps)
    if not x.ok: raise SystemExit(f"{col} : {x.text}")
    return x.json()


def trouver(col, filtre):
    r = s.get(f"{a.pb}/api/collections/{col}/records", params={"filter": filtre, "perPage": 50}).json()["items"]
    return r[0] if r else None


def tous(col, filtre):
    return s.get(f"{a.pb}/api/collections/{col}/records", params={"filter": filtre, "perPage": 200, "sort": "ordre,created"}).json()["items"]


def lignes(champ, parent_id, liste):
    """Ajoute les lignes d'un document (devis, commande, achat) s'il n'en a pas encore ; les totaux sont recalculés par les hooks."""
    if tous("lignes", f'{champ} = "{parent_id}"'): return
    for i, (designation, qte, prix, presta) in enumerate(liste, 1):
        corps = {champ: parent_id, "ordre": i, "designation": designation, "quantite": qte, "prix_unitaire_ht": prix, "taux_tva": 20}
        if presta: corps["id_prestation"] = presta
        x = s.post(f"{a.pb}/api/collections/lignes/records", json=corps)
        if not x.ok: raise SystemExit(f"lignes : {x.text}")


# --- Comptes ---
ids = {}
for col, k in (("comptes_admin", "admin"), ("comptes_clients", "client")):
    c = demo[k]
    ids[k] = upsert(col, f'email = "{c["email"]}"', {"email": c["email"], "password": c["password"], "passwordConfirm": c["password"], "verified": True})["id"]

# Les routes admin exigent un compte comptes_admin : on en prend le jeton sans passer par la connexion par code.
adm = requests.Session()
adm.headers["Authorization"] = s.post(f"{a.pb}/api/collections/comptes_admin/impersonate/{ids['admin']}", json={"duration": 3600}).json()["token"]


def route(chemin, corps=None):
    x = adm.post(f"{a.pb}/api/admin/{chemin}", json=corps or {})
    if not x.ok: raise SystemExit(f"/api/admin/{chemin} : {x.text}")
    return x.json()


# --- Clients et contacts ---
cli = upsert("clients", 'nom_entreprise = "Atelier Démo"', {"nom_entreprise": "Atelier Démo", "statut": "Client actif", "secteur_activite": "Artisanat", "date_premier_contact": "2026-09-15"})
con = upsert("contacts", f'email = "{demo["client"]["email"]}"', {"prenom": "Camille", "nom": "Démo", "email": demo["client"]["email"], "id_client": cli["id"], "source": "Saisie manuelle", "fonction": "Gérante", "telephone": "06 00 00 00 01", "role_decision": "Décisionnaire"})
# Le compte client est relié à sa fiche (c'est elle qui donne les droits) ; rattachement vérifié par l'admin.
upsert("contacts", f'id = "{con["id"]}"', {"rattachement": "Vérifié"})
c = demo["client"]
upsert("comptes_clients", f'email = "{c["email"]}"', {"email": c["email"], "password": c["password"], "passwordConfirm": c["password"], "verified": True, "id_contact": con["id"]})

pro = upsert("clients", 'nom_entreprise = "Boulangerie Dupont"', {"nom_entreprise": "Boulangerie Dupont", "statut": "Prospect", "secteur_activite": "Alimentation", "date_premier_contact": "2026-12-01"})
con_pro = upsert("contacts", 'email = "luc@dupont.demo"', {"prenom": "Luc", "nom": "Dupont", "email": "luc@dupont.demo", "id_client": pro["id"], "source": "Salon", "urgence": "Moyenne", "message": "Souhaite un devis pour un système de caisse.", "role_decision": "Décisionnaire"})
ina = upsert("clients", 'nom_entreprise = "Cabinet Martin"', {"nom_entreprise": "Cabinet Martin", "statut": "Client inactif", "secteur_activite": "Conseil", "date_premier_contact": "2025-03-10"})
con_ina = upsert("contacts", 'email = "anne@martin.demo"', {"prenom": "Anne", "nom": "Martin", "email": "anne@martin.demo", "id_client": ina["id"], "source": "Recommandation", "role_decision": "Interlocuteur technique"})

# --- Catalogue : services et produits ---
presta = upsert("prestations", 'nom = "Installation et réglages"', {"nom": "Installation et réglages", "type": "Service", "description": "Installation sur place et réglages.", "livrables": "Installation. Réglages. Prise en main.", "delai_indicatif": "1 semaine", "prix_base": 900})
audit = upsert("prestations", 'nom = "Audit de l\'existant"', {"nom": "Audit de l'existant", "type": "Service", "description": "Analyse de l'équipement en place.", "livrables": "Rapport et recommandations.", "delai_indicatif": "3 jours", "prix_base": 450})
capteur = upsert("prestations", 'nom = "Capteur sans fil"', {"nom": "Capteur sans fil", "type": "Produit", "reference": "CAP-001", "description": "Capteur de présence sans fil.", "prix_base": 79, "prix_achat": 42, "seuil_alerte": 5})
passerelle = upsert("prestations", 'nom = "Passerelle réseau"', {"nom": "Passerelle réseau", "type": "Produit", "reference": "PAS-001", "description": "Passerelle pour relier les capteurs.", "prix_base": 189, "prix_achat": 110, "seuil_alerte": 5})
# Stock de départ par un inventaire (un seul, tant que l'article n'a aucun mouvement) ; la passerelle démarre sous son seuil.
for produit, compte in ((capteur, 12), (passerelle, 3)):
    if not trouver("mouvements_stock", f'id_prestation = "{produit["id"]}"'):
        route(f"prestations/{produit['id']}/stock", {"mode": "inventaire", "quantite": compte, "motif": "Stock de départ (démo)"})

# --- Devis ---
upsert("devis", 'reference = "D-DEMO-001"', {"reference": "D-DEMO-001", "id_client": cli["id"], "id_contact": con["id"], "id_prestation": presta["id"], "date_devis": "2026-11-02", "montant_ht": 900, "montant_tva": 180, "montant_ttc": 1080, "statut_envoi": "Envoyé", "date_envoi": "2026-11-02"})
upsert("devis", 'reference = "D-DEMO-002"', {"reference": "D-DEMO-002", "id_client": cli["id"], "id_contact": con["id"], "id_prestation": presta["id"], "date_devis": "2026-10-20", "montant_ht": 600, "montant_tva": 120, "montant_ttc": 720, "statut_envoi": "Envoyé", "statut_validation": "Validé"})
upsert("devis", 'reference = "D-DEMO-004"', {"reference": "D-DEMO-004", "id_client": pro["id"], "id_contact": con_pro["id"], "id_prestation": audit["id"], "date_devis": "2026-12-05", "montant_ht": 450, "montant_tva": 90, "montant_ttc": 540, "statut_envoi": "À relire"})
d3 = upsert("devis", 'reference = "D-DEMO-003"', {"reference": "D-DEMO-003", "id_client": cli["id"], "id_contact": con["id"], "id_prestation": presta["id"], "date_devis": "2026-11-10", "acompte_pourcentage": 30, "statut_envoi": "Envoyé", "date_envoi": "2026-11-10"})
lignes("id_devis", d3["id"], [("Installation et réglages", 1, 900, presta["id"]), ("Capteur sans fil", 4, 79, capteur["id"]), ("Passerelle réseau", 1, 189, passerelle["id"])])
d3 = upsert("devis", f'id = "{d3["id"]}"', {"statut_validation": "Validé", "date_modif_validation": "2026-11-14"})

# --- Missions ---
mission = upsert("missions", 'nom_mission = "Mission démo : installation"', {"nom_mission": "Mission démo : installation", "id_client": cli["id"], "id_prestation": presta["id"], "description": "Installation sur place et réglages.", "date_debut": "2026-10-21", "date_fin_prevue": "2026-11-15", "budget": 600, "statut": "En cours"})
upsert("missions", 'nom_mission = "Mission démo : audit"', {"nom_mission": "Mission démo : audit", "id_client": ina["id"], "id_prestation": audit["id"], "description": "Audit de l'existant.", "date_debut": "2025-04-01", "date_fin_prevue": "2025-04-15", "budget": 450, "statut": "Terminée"})

# --- Factures du devis D-DEMO-003 : acompte payé, solde envoyé et en retard (relancé une fois) ---
def facture(type_):
    return trouver("factures", f'id_devis = "{d3["id"]}" && type = "{type_}"')

if not facture("Acompte"): route(f"devis/{d3['id']}/facturer", {"type": "Acompte"})
f = facture("Acompte")
if f["statut"] == "Brouillon": route(f"factures/{f['id']}/envoyer"); f = facture("Acompte")
if f["statut"] == "Envoyée": route(f"factures/{f['id']}/payee", {"mode_paiement": "Virement", "date_paiement": "2026-11-20"})

if not facture("Solde"): route(f"devis/{d3['id']}/facturer", {"type": "Solde"})
f = facture("Solde")
if f["statut"] == "Brouillon": route(f"factures/{f['id']}/envoyer"); f = facture("Solde")
if f["statut"] == "Envoyée" and not f["niveau_relance"]:
    upsert("factures", f'id = "{f["id"]}"', {"date_echeance": "2026-12-01"})
    route(f"factures/{f['id']}/relancer")

# --- Fournisseurs, catégories ---
fourn1 = upsert("fournisseurs", 'nom = "Électro Gros"', {"nom": "Électro Gros", "email": "commandes@electrogros.demo", "telephone": "01 00 00 00 10", "adresse": "12 rue des Artisans, 69000 Lyon", "siret": "12345678900011", "iban": "FR7600000000000000000000000", "delai_paiement": 30, "notes": "Fournisseur principal des capteurs."})
fourn2 = upsert("fournisseurs", 'nom = "Bureau Plus"', {"nom": "Bureau Plus", "email": "contact@bureauplus.demo", "delai_paiement": 15})
cat_mat = upsert("categories", 'nom = "Matériel"', {"nom": "Matériel"})
cat_log = upsert("categories", 'nom = "Logiciels"', {"nom": "Logiciels"})
upsert("categories", 'nom = "Fournitures"', {"nom": "Fournitures"})

# --- Commandes fournisseurs : brouillon, reçue partiellement, reçue puis facturée ---
def commande(note, fournisseur, liste):
    c = upsert("commandes_fournisseurs", f'notes = "{note}"', {"notes": note, "id_fournisseur": fournisseur["id"], "date_livraison_prevue": "2026-12-20"}) if not trouver("commandes_fournisseurs", f'notes = "{note}"') else trouver("commandes_fournisseurs", f'notes = "{note}"')
    lignes("id_commande", c["id"], liste)
    return c["id"]

def etat(id_):
    return s.get(f"{a.pb}/api/collections/commandes_fournisseurs/records/{id_}").json()

commande("Démo : brouillon", fourn1, [("Capteur sans fil", 20, 42, capteur["id"])])

b = commande("Démo : reçue partiellement", fourn1, [("Capteur sans fil", 10, 42, capteur["id"]), ("Passerelle réseau", 5, 110, passerelle["id"])])
if etat(b)["statut"] == "Brouillon": route(f"commandes_fournisseurs/{b}/commander", {"envoyer": True})
if etat(b)["statut"] == "Commandée":
    premiere = tous("lignes", f'id_commande = "{b}"')[0]
    route(f"commandes_fournisseurs/{b}/recevoir", {"quantites": {premiere["id"]: premiere["quantite"]}})

r = commande("Démo : reçue et facturée", fourn2, [("Passerelle réseau", 4, 110, passerelle["id"])])
if etat(r)["statut"] == "Brouillon": route(f"commandes_fournisseurs/{r}/commander")
if etat(r)["statut"] == "Commandée": route(f"commandes_fournisseurs/{r}/recevoir", {"tout": True})
if etat(r)["statut"] == "Reçue": route(f"commandes_fournisseurs/{r}/facturer")
achat_cmd = etat(r).get("id_achat")
if achat_cmd:
    upsert("achats", f'id = "{achat_cmd}"', {"reference": "FF-DEMO-001", "date_achat": "2026-12-10", "date_echeance": "2026-12-25", "id_categorie": cat_mat["id"]})

# --- Achats (factures fournisseurs) : un payé en partie, un à payer ---
def achat(description, reference, fournisseur, categorie, date, echeance, liste):
    corps = {"description": description, "reference": reference, "id_fournisseur": fournisseur["id"], "id_categorie": categorie["id"], "date_achat": date, "date_echeance": echeance}
    if not trouver("achats", f'description = "{description}"'): corps["statut"] = "À payer"  # ensuite le statut suit les paiements
    x = upsert("achats", f'description = "{description}"', corps)
    lignes("id_achat", x["id"], liste)
    return x["id"]

x = achat("Abonnement logiciel (démo)", "FF-DEMO-002", fourn2, cat_log, "2026-11-25", "2026-12-25", [("Abonnement mensuel", 1, 49, None)])
if s.get(f"{a.pb}/api/collections/achats/records/{x}").json()["statut"] == "À payer" and not trouver("paiements", f'id_achat = "{x}"'):
    route(f"achats/{x}/payee", {"mode_paiement": "Carte", "date_paiement": "2026-12-01"})
x = achat("Matériel de bureau (démo)", "FF-DEMO-003", fourn2, cat_mat, "2026-12-02", "2026-12-17", [("Écran", 2, 40, None), ("Support", 2, 15, None)])
if not trouver("paiements", f'id_achat = "{x}"'):
    route(f"achats/{x}/payee", {"mode_paiement": "Virement", "date_paiement": "2026-12-05", "montant": 50})

# --- Échanges et événements ---
upsert("echanges", 'resume = "Démo : appel de cadrage"', {"resume": "Démo : appel de cadrage", "type": "Appel", "date_echange": "2026-10-15", "id_contact": con["id"], "id_mission": mission["id"], "prochaine_action": "Envoyer le devis", "date_prochaine_action": "2026-10-20", "relance_faite": True})
upsert("echanges", 'resume = "Démo : visio de présentation"', {"resume": "Démo : visio de présentation", "type": "Visio", "date_echange": "2026-12-08", "id_contact": con_pro["id"], "id_prestation": audit["id"], "prochaine_action": "Relancer pour le devis D-DEMO-004", "date_prochaine_action": "2026-12-18"})
upsert("echanges", 'resume = "Démo : bilan de fin d\'audit"', {"resume": "Démo : bilan de fin d'audit", "type": "Réunion", "date_echange": "2025-04-16", "id_contact": con_ina["id"]})
upsert("evenements", 'titre = "Démo : rendez-vous chantier"', {"titre": "Démo : rendez-vous chantier", "type": "Rendez-vous", "etat": "À faire", "debut": "2026-12-16 09:00:00.000Z", "fin": "2026-12-16 11:00:00.000Z", "lieu": "Atelier Démo", "id_client": cli["id"], "id_contact": con["id"], "id_mission": mission["id"]})
upsert("evenements", 'titre = "Démo : appeler la boulangerie"', {"titre": "Démo : appeler la boulangerie", "type": "Appel", "etat": "À faire", "debut": "2026-12-18 14:00:00.000Z", "id_contact": con_pro["id"]})
upsert("evenements", 'titre = "Démo : préparer l\'inventaire"', {"titre": "Démo : préparer l'inventaire", "type": "Tâche", "etat": "Faite", "notes": "Compter les capteurs et les passerelles."})
route("evenements/synchroniser")

print("Données de démonstration prêtes (identifiants dans .demo.json).")
