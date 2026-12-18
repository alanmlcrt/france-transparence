#!/usr/bin/env python3
"""Importe l'historique OFGL (2018-2024) et les marchés publics DECP pour une commune."""
import argparse
import hashlib
import json
import sqlite3
import urllib.parse
import urllib.request
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

BASE_DEFAUT = Path("data/deliberations.db")

AGREGATS_OFGL = {
    "Recettes de fonctionnement": ("fonctionnement", "recette"),
    "Dépenses de fonctionnement": ("fonctionnement", "depense"),
    "Dépenses d'investissement": ("investissement", "depense"),
    "Recettes d'investissement": ("investissement", "recette"),
    "Frais de personnel": ("fonctionnement", "depense"),
    "Achats et charges externes": ("fonctionnement", "depense"),
    "Dépenses d'intervention": ("fonctionnement", "depense"),
    "Autres dépenses de fonctionnement": ("fonctionnement", "depense"),
    "Charges financières": ("fonctionnement", "depense"),
    "Dépenses d'équipement": ("investissement", "depense"),
    "Remboursements d'emprunts hors GAD": ("investissement", "depense"),
    "Subventions d'équipement versées": ("investissement", "depense"),
}


def fetch_json(base: str, params: dict) -> dict:
    url = base + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": "FranceTransparence/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def en_centimes(val) -> int:
    return int((Decimal(str(val)) * Decimal("100")).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def categoriser_domaine(objet: str, cpv: str = "") -> str:
    txt = f"{objet} {cpv}".lower()
    regles = [
        ("numérique", ("informatique", "logiciel", "serveur", "réseau", "telephon", "téléphon", "numérique", "numerique", "site internet", "cyber")),
        ("éducation", ("école", "ecole", "scolaire", "cantine", "restauration", "crèche", "creche", "enfance", "périscolaire", "jeunesse")),
        ("sport", ("sport", "stade", "gymnase", "piscine", "terrain", "athlétisme", "tennis")),
        ("culture", ("culture", "médiathèque", "mediatheque", "bibliothèque", "musique", "théâtre", "spectacle", "patrimoine", "livre")),
        ("voirie", ("voirie", "route", "chaussée", "trottoir", "éclairage", "eclairage", "stationnement", "circulation", "signalisation")),
        ("urbanisme", ("travaux", "bâtiment", "batiment", "rénovation", "renovation", "construction", "architecture", "maîtrise d'oeuvre", "maitrise d'oeuvre", "immobilier", "toiture", "chauffage", "ascenseur")),
        ("environnement", ("déchet", "dechet", "propreté", "proprete", "espaces verts", "parc", "jardin", "énergie", "energie", "électricité", "gaz", "eau", "nettoyage")),
        ("sécurité", ("sécurité", "securite", "police", "vidéo", "video", "incendie", "alarme", "gardiennage")),
        ("social", ("social", "ccas", "senior", "personne âgée", "handicap", "solidarité", "logement")),
        ("finances", ("assurance", "banque", "emprunt", "audit", "comptab", "juridique", "avocat")),
    ]
    for domaine, mots in regles:
        if any(m in txt for m in mots):
            return domaine
    return "administration"


def assurer_table_marches(con: sqlite3.Connection) -> None:
    con.execute("""
        CREATE TABLE IF NOT EXISTS marches_publics (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            collectivite TEXT NOT NULL,
            acheteur_siret TEXT NOT NULL,
            uid TEXT NOT NULL UNIQUE,
            date_notification TEXT,
            objet TEXT NOT NULL,
            montant_centimes INTEGER NOT NULL,
            nature TEXT,
            procedure TEXT,
            titulaire TEXT,
            code_cpv TEXT,
            domaine TEXT NOT NULL,
            categorie_par TEXT NOT NULL DEFAULT 'regle',
            source_url TEXT NOT NULL,
            verifie_le TEXT NOT NULL
        )
    """)


def importer_ofgl_historique(con: sqlite3.Connection, insee: str, siret: str, annees: list[int]) -> int:
    row = con.execute("SELECT id, nom FROM organismes_financiers WHERE collectivite=? AND siret=?", (insee, siret)).fetchone()
    if not row:
        raise RuntimeError(f"Organisme introuvable pour {insee} / {siret}")
    org_id, _ = row
    ajoutes = 0
    aujourdhui = date.today().isoformat()

    for an in annees:
        ref = f"OFGL-COM-{insee}-{an}-BP"
        if con.execute("SELECT 1 FROM documents_financiers WHERE reference=?", (ref,)).fetchone():
            continue
        data = fetch_json("https://data.ofgl.fr/api/explore/v2.1/catalog/datasets/ofgl-base-communes/records", {
            "where": f"com_code='{insee}' AND year(exer)={an} AND type_de_budget='Budget principal'",
            "limit": 100,
        })
        results = data.get("results", [])
        if not results:
            continue
        raw_bytes = json.dumps(results, ensure_ascii=False, sort_keys=True).encode("utf-8")
        sha = hashlib.sha256(raw_bytes).hexdigest()

        cur = con.execute("""
            INSERT INTO sources_financieres
            (source, dataset, url, verifie_le, ressource, publication, millesime, retard, couverture, mention, sha256)
            VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)
        """, (
            "ofgl",
            "Comptes des communes 2017-2025",
            "https://data.ofgl.fr/explore/dataset/ofgl-base-communes/",
            aujourdhui,
            f"ofgl-base-communes (API v2.1, INSEE {insee}, exercice {an}, budget principal)",
            an,
            "Non renseigné",
            "exhaustive",
            "Comptes OFGL des communes (budget principal) ; agrégats de section et ventilation des dépenses par nature.",
            sha,
        ))
        source_id = cur.lastrowid

        cur = con.execute("""
            INSERT INTO documents_financiers
            (organisme_id, source_id, source, exercice, perimetre, justification_perimetre, type_document, nature, reference)
            VALUES (?, ?, 'ofgl', ?, 'budget_principal', ?, 'agregat_ofgl', 'execute_comptable', ?)
        """, (
            org_id,
            source_id,
            an,
            f"Type de budget = Budget principal (SIRET {siret})",
            ref,
        ))
        doc_id = cur.lastrowid

        for r in results:
            ag = r.get("agregat")
            if ag not in AGREGATS_OFGL or r.get("montant") is None:
                continue
            section, sens = AGREGATS_OFGL[ag]
            con.execute("""
                INSERT INTO lignes_financieres
                (document_id, compte, chapitre, fonction, libelle, section, sens, montant_centimes, unite, preuve, poste)
                VALUES (?, NULL, NULL, NULL, ?, ?, ?, ?, 'EUR', ?, NULL)
            """, (
                doc_id,
                ag,
                section,
                sens,
                en_centimes(r["montant"]),
                f"API OFGL ofgl-base-communes (INSEE {insee}, exercice {an}, Agrégat={ag})",
            ))
        ajoutes += 1
    return ajoutes


def importer_decp(con: sqlite3.Connection, insee: str, siret: str) -> int:
    assurer_table_marches(con)
    aujourdhui = date.today().isoformat()
    offset = 0
    total_importes = 0
    while True:
        data = fetch_json("https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/decp-v3-marches-valides/records", {
            "where": f"acheteur_id='{siret}'",
            "limit": 100,
            "offset": offset,
            "order_by": "datenotification DESC",
        })
        results = data.get("results", [])
        if not results:
            break
        for r in results:
            uid = str(r.get("uid") or r.get("id") or f"{siret}-{offset}-{total_importes}")
            objet = str(r.get("objet") or "Objet non renseigné").strip()
            montant = r.get("montant")
            if montant is None:
                continue
            titulaire = r.get("titulaire_denomination_sociale") or r.get("titulaires_denominationsociale") or ""
            if isinstance(titulaire, list):
                titulaire = ", ".join(str(x) for x in titulaire if x)
            cpv = str(r.get("codecpv") or "")
            domaine = categoriser_domaine(objet, cpv)
            con.execute("""
                INSERT INTO marches_publics
                (collectivite, acheteur_siret, uid, date_notification, objet, montant_centimes, nature, procedure, titulaire, code_cpv, domaine, categorie_par, source_url, verifie_le)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'regle', ?, ?)
                ON CONFLICT(uid) DO UPDATE SET
                    montant_centimes=excluded.montant_centimes,
                    verifie_le=excluded.verifie_le
            """, (
                insee,
                siret,
                uid,
                r.get("datenotification"),
                objet,
                en_centimes(montant),
                r.get("nature"),
                r.get("procedure"),
                str(titulaire).strip() or None,
                cpv or None,
                domaine,
                "https://data.economie.gouv.fr/explore/dataset/decp-v3-marches-valides/",
                aujourdhui,
            ))
            total_importes += 1
        offset += len(results)
        if offset >= data.get("total_count", 0):
            break
    return total_importes



def assurer_table_fiscalite(con: sqlite3.Connection) -> None:
    con.execute("""
        CREATE TABLE IF NOT EXISTS fiscalite_locale (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            collectivite TEXT NOT NULL,
            exercice INTEGER NOT NULL,
            taux_tfb REAL,
            taux_tfnb REAL,
            taux_th REAL,
            source_url TEXT NOT NULL,
            verifie_le TEXT NOT NULL,
            UNIQUE(collectivite, exercice)
        )
    """)


def importer_fiscalite_rei(con: sqlite3.Connection, insee: str) -> int:
    assurer_table_fiscalite(con)
    aujourdhui = date.today().isoformat()
    data = fetch_json("https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/fiscalite-locale-des-particuliers/records", {
        "where": f"insee_com='{insee}'",
        "limit": 20,
        "order_by": "exercice DESC",
    })
    nb = 0
    for r in data.get("results", []):
        ex = r.get("exercice")
        if not ex:
            continue
        con.execute("""
            INSERT INTO fiscalite_locale (collectivite, exercice, taux_tfb, taux_tfnb, taux_th, source_url, verifie_le)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(collectivite, exercice) DO UPDATE SET
                taux_tfb=excluded.taux_tfb,
                taux_tfnb=excluded.taux_tfnb,
                taux_th=excluded.taux_th,
                verifie_le=excluded.verifie_le
        """, (
            insee,
            int(str(ex)[:4]),
            r.get("taux_global_tfb"),
            r.get("taux_global_tfnb"),
            r.get("taux_global_th"),
            "https://data.economie.gouv.fr/explore/dataset/fiscalite-locale-des-particuliers/",
            aujourdhui,
        ))
        nb += 1
    return nb


def importer_ofgl_epci(con: sqlite3.Connection, insee: str, epci_siren: str, epci_nom: str, annee: int = 2025) -> int:
    ref = f"OFGL-EPCI-{epci_siren}-{annee}-BP"
    if con.execute("SELECT 1 FROM documents_financiers WHERE reference=?", (ref,)).fetchone():
        return 0
    data = fetch_json("https://data.ofgl.fr/api/explore/v2.1/catalog/datasets/ofgl-base-gfp/records", {
        "where": f"siren='{epci_siren}' AND year(exer)={annee} AND type_de_budget='Budget principal'",
        "limit": 100,
    })
    results = data.get("results", [])
    if not results:
        return 0
    siret = results[0].get("siret") or f"{epci_siren}00019"
    con.execute("INSERT OR IGNORE INTO portails (insee, nom, type, url, verifie_le, notes) VALUES (?, ?, 'site', 'https://www.lillemetropole.fr/', ?, 'Intercommunalité de rattachement (comptes OFGL).')", (epci_siren, epci_nom, date.today().isoformat()))
    row = con.execute(
        "SELECT id FROM organismes_financiers WHERE collectivite=? AND siren=? AND categorie='epci'",
        (epci_siren, epci_siren),
    ).fetchone()
    if row:
        org_id = row[0]
    else:
        cur = con.execute(
            "INSERT INTO organismes_financiers (collectivite, categorie, nom, siren, siret, insee) VALUES (?, 'epci', ?, ?, ?, NULL)",
            (epci_siren, epci_nom, epci_siren, siret),
        )
        org_id = cur.lastrowid

    aujourdhui = date.today().isoformat()
    sha = hashlib.sha256(json.dumps(results, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()
    cur = con.execute("""
        INSERT INTO sources_financieres
        (source, dataset, url, verifie_le, ressource, publication, millesime, retard, couverture, mention, sha256)
        VALUES ('ofgl', 'Comptes des groupements à fiscalité propre 2017-2025',
                'https://data.ofgl.fr/explore/dataset/ofgl-base-gfp/', ?, ?, NULL, ?, 'Non renseigné', 'exhaustive',
                'Comptes OFGL de l''intercommunalité de rattachement (budget principal).', ?)
    """, (aujourdhui, f"ofgl-base-gfp (API v2.1, SIREN {epci_siren}, exercice {annee})", annee, sha))
    source_id = cur.lastrowid

    cur = con.execute("""
        INSERT INTO documents_financiers
        (organisme_id, source_id, source, exercice, perimetre, justification_perimetre, type_document, nature, reference)
        VALUES (?, ?, 'ofgl', ?, 'budget_principal', ?, 'agregat_ofgl', 'execute_comptable', ?)
    """, (org_id, source_id, annee, f"EPCI de rattachement — Budget principal (SIREN {epci_siren})", ref))
    doc_id = cur.lastrowid

    for r in results:
        ag = r.get("agregat")
        if ag not in AGREGATS_OFGL or r.get("montant") is None:
            continue
        section, sens = AGREGATS_OFGL[ag]
        con.execute("""
            INSERT INTO lignes_financieres
            (document_id, compte, chapitre, fonction, libelle, section, sens, montant_centimes, unite, preuve, poste)
            VALUES (?, NULL, NULL, NULL, ?, ?, ?, ?, 'EUR', ?, NULL)
        """, (doc_id, ag, section, sens, en_centimes(r["montant"]), f"API OFGL ofgl-base-gfp (SIREN {epci_siren}, exercice {annee}, Agrégat={ag})"))
    return 1

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--insee", default="59368")
    ap.add_argument("--siret", default="21590368300013")
    ap.add_argument("--epci-siren", default="200093201")
    ap.add_argument("--epci-nom", default="Métropole Européenne de Lille")
    ap.add_argument("--base", default=str(BASE_DEFAUT))
    args = ap.parse_args()

    con = sqlite3.connect(args.base)
    con.execute("PRAGMA foreign_keys=ON")
    with con:
        nb_ofgl = importer_ofgl_historique(con, args.insee, args.siret, list(range(2018, 2025)))
        nb_decp = importer_decp(con, args.insee, args.siret)
        nb_rei = importer_fiscalite_rei(con, args.insee)
        nb_epci = importer_ofgl_epci(con, args.insee, args.epci_siren, args.epci_nom, 2025) if args.epci_siren else 0
    con.close()
    print(f"OFGL historiques : {nb_ofgl} | Marchés DECP : {nb_decp} | Fiscalité REI : {nb_rei} exercices | EPCI OFGL : {nb_epci}")


if __name__ == "__main__":
    main()
