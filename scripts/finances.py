"""Import local d'un document financier décrit dans FINANCES.md."""
import argparse
import csv
import hashlib
import io
import json
import re
import sqlite3
import xml.etree.ElementTree as ET
from contextlib import closing
from datetime import date
from decimal import Decimal, localcontext
from pathlib import Path
from urllib.parse import urlsplit

import base


def exiger(condition, message):
    if not condition:
        raise ValueError(message)


def objet(paires):
    resultat = dict(paires)
    exiger(len(resultat) == len(paires), "Clé ou colonne en double")
    return resultat


def json_lire(texte):
    def invalide(valeur):
        raise ValueError(f"Nombre interdit : {valeur}")
    return json.loads(texte, object_pairs_hook=objet, parse_float=str, parse_constant=invalide)


def champs(d, noms):
    exiger(isinstance(d, dict) and set(d) == set(noms.split()), f"Champs attendus : {noms}")


def texte(v):
    exiger(isinstance(v, str) and v.strip() == v and v and "\x00" not in v,
           "Texte non vide attendu, sans espaces périphériques")
    return v


def valeur(ligne, cle, vide_admis=False):
    texte(cle)
    if isinstance(ligne, ET.Element):
        # Chemin relatif simple, par exemple Nature/@V. Refuser les doublons.
        for partie in cle.split("/"):
            if partie.startswith("@"):
                exiger(isinstance(ligne, ET.Element), cle)
                ligne = ligne.attrib[partie[1:]]
            else:
                enfants = [e for e in ligne if e.tag == partie]
                exiger(len(enfants) == 1, f"Chemin absent ou ambigu : {cle}")
                ligne = enfants[0]
        if isinstance(ligne, ET.Element):
            exiger(not len(ligne), cle)
            ligne = ligne.text
        if vide_admis and (ligne is None or not ligne.strip()):
            return None
        return texte(ligne)
    v = ligne[cle]
    if vide_admis and (v is None or isinstance(v, str) and not v.strip()):
        return None
    return str(v) if type(v) is int else texte(v)


def correspond(ligne, conditions):
    return all(valeur(ligne, k, vide_admis=True) == v for k, v in conditions.items())


def lignes(fichier, contenu, formatage, filtre, diagnostic):
    extension = fichier.suffix.lower()
    brut = contenu.decode("utf-8-sig")
    if extension == ".csv":
        exiger(formatage in (",", ";", "\t"), "Séparateur CSV requis")
        lecteur = csv.reader(io.StringIO(brut, newline=""), delimiter=formatage, strict=True)
        colonnes = next(lecteur, [])
        exiger(colonnes and len(set(colonnes)) == len(colonnes) and all(colonnes), "En-tête CSV invalide")
        for ligne in lecteur:
            exiger(len(ligne) == len(colonnes), f"CSV irrégulier ligne {lecteur.line_num}")
            yield dict(zip(colonnes, ligne))
    elif extension == ".json":
        donnees = json_lire(brut)
        entete = {k[1:]: v for k, v in filtre.items() if k.startswith("/")}
        if entete:
            exiger(isinstance(donnees, dict) and correspond(donnees, entete), f"En-tête JSON incompatible ({diagnostic})")
        if formatage is not None:
            donnees = donnees[texte(formatage)]
        exiger(isinstance(donnees, list), "Tableau JSON requis")
        for ligne in donnees:
            exiger(isinstance(ligne, dict), "Objet JSON requis")
            yield ligne
    else:
        exiger(extension == ".xml" and "<!DOCTYPE" not in brut and "\x00" not in brut,
               "XML UTF-8 sans DTD requis")
        racine = ET.fromstring(brut)
        for e in racine.iter():
            e.tag = e.tag.split("}")[-1]
        entete = {k[1:]: v for k, v in filtre.items() if k.startswith("/")}
        exiger(correspond(racine, entete), f"En-tête XML incompatible ({diagnostic})")
        exiger(texte(formatage) != "*", "Nom de balise obligatoire")
        yield from racine.iter(formatage)


def en_centimes(montant, numero):
    erreur = f"Montant ambigu à l’enregistrement {numero}"
    exiger(re.fullmatch(r"-?[0-9]{1,16}([.,][0-9]+)?", montant), erreur)
    # Conserver tous les chiffres jusque dans la comparaison au seuil inclus.
    with localcontext() as contexte:
        contexte.prec = len(montant) + 3
        valeur_eur = Decimal(montant.replace(",", "."))
        arrondi = valeur_eur.quantize(Decimal("0.01"))
        exiger(abs(valeur_eur - arrondi) <= Decimal("1e-6"), erreur)
        return int(arrondi * 100)


def normaliser(ligne, regles, numero, ignorer_hors_regles=False):
    selections = [r for r in regles if correspond(ligne, r["si"])]
    if not selections and ignorer_hors_regles:
        return None
    exiger(len(selections) == 1, f"Enregistrement {numero} sans règle unique")
    r = selections[0]
    centimes = en_centimes(valeur(ligne, r["montant"]), numero)
    codes = [valeur(ligne, r[k]) if r[k] is not None else None
             for k in ("compte", "chapitre", "fonction")]
    preuve = f"Enregistrement {numero} · {r['montant']} · {r['preuve']}"
    return (*codes, r["libelle"], r["section"], r["sens"], centimes, r["unite"], preuve, r["poste"])


def importer(con, code, m, fichier):
    exiger(isinstance(m, dict), "Manifeste JSON attendu")
    m = {"ignorer_hors_regles": False, **m}
    champs(m, "collectivite organisme provenance document format filtre regles ignorer_hors_regles")
    exiger(type(m["ignorer_hors_regles"]) is bool, "ignorer_hors_regles doit être un booléen")
    exiger(texte(m["collectivite"]) == code and re.fullmatch(r"(?:[0-9]{5}|2[AB][0-9]{3}|[0-9]{9})", code),
           "Collectivité différente de la demande")
    o, p, d = m["organisme"], m["provenance"], m["document"]
    champs(o, "categorie nom siren siret insee")
    champs(p, "source dataset url verifie_le ressource publication millesime retard couverture mention")
    champs(d, "exercice perimetre type_document nature reference justification_perimetre")
    for bloc, facultatifs, annee in [(o, {"siret", "insee"}, None), (p, {"publication"}, "millesime"),
                                      (d, set(), "exercice")]:
        for k, v in bloc.items():
            if k == annee:
                exiger(type(v) is int, k)
            elif v is not None or k not in facultatifs:
                texte(v)
    url = urlsplit(p["url"])
    exiger(url.scheme == "https" and url.hostname and url.username is None
           and not re.search(r"[\s\\]", p["url"]), "URL HTTPS publique requise")
    verification = date.fromisoformat(p["verifie_le"])
    exiger(verification <= date.today() and
           (p["publication"] is None or date.fromisoformat(p["publication"]) <= verification),
           "Chronologie de publication invalide")
    if p["source"] == "ofgl" and o["categorie"] == "ccas_cias":
        exiger(p["couverture"] == "partielle", "Couverture OFGL CCAS-CIAS non exhaustive")
    if d["perimetre"] == "budget_annexe" or o["categorie"] == "budget_annexe":
        exiger(o["siret"] and d["perimetre"] == "budget_annexe", "Budget annexe à identifier par SIRET")

    selection = m["filtre"]
    champs(selection, "identifiant exercice perimetre autres")
    exiger(isinstance(selection["autres"], dict), "Filtres supplémentaires invalides")
    perimetre = selection["perimetre"]
    champs(perimetre, "champ valeur")
    identifiant = selection["identifiant"]
    if isinstance(identifiant, str):
        champ = texte(identifiant)
        type_id = "siret" if o["siret"] else "siren"
    else:
        champs(identifiant, "champ type")
        champ, type_id = texte(identifiant["champ"]), identifiant["type"]
        exiger(type_id in ("siren", "siret"), "Type attendu : siren ou siret")
    recherche = o[type_id]
    exiger(recherche, f"{type_id.upper()} absent de l’organisme")
    filtre = objet([(champ, recherche),
                    (texte(selection["exercice"]), str(d["exercice"])),
                    (texte(perimetre["champ"]), texte(perimetre["valeur"])),
                    *selection["autres"].items()])
    exiger(isinstance(m["regles"], list) and m["regles"], "Règles requises")
    for r in m["regles"]:
        champs(r, "si compte chapitre fonction libelle section sens montant unite preuve poste")
        exiger(isinstance(r["si"], dict), "Conditions attendues")
        for k, v in r.items():
            if k != "si" and (v is not None or k not in {"compte", "chapitre", "fonction", "poste"}):
                texte(v)
        for k, v in r["si"].items():
            texte(k)
            texte(v)

    contenu = fichier.read_bytes()
    p = dict(p, sha256=hashlib.sha256(contenu).hexdigest())
    for k, v in filtre.items():
        texte(k)
        texte(v)
    diagnostic = f"{type_id.upper()} {recherche}, champ {champ}"
    enregistrements = lignes(fichier, contenu, m["format"], filtre, diagnostic)
    if fichier.suffix.lower() == ".xml":
        exiger(p["source"] in ("totem", "portail"), "Origine XML inattendue")
    if fichier.suffix.lower() in (".xml", ".json"):
        conditions = {k: v for k, v in filtre.items() if not k.startswith("/")}
    else:
        conditions = filtre
    con.execute("PRAGMA foreign_keys=ON")
    with con:
        # DDL et données dans la même transaction, sans migration des actes.
        con.executescript("BEGIN IMMEDIATE;\n" + base.SCHEMA_FINANCES)
        exiger(con.execute("SELECT 1 FROM deliberations WHERE insee=? LIMIT 1", (code,)).fetchone(),
               "Collectivité sans fiche dans le dashboard")
        con.execute("""INSERT INTO organismes_financiers(collectivite,categorie,nom,siren,siret,insee)
                       VALUES(:collectivite,:categorie,:nom,:siren,:siret,:insee) ON CONFLICT DO NOTHING""",
                    dict(o, collectivite=code))
        org = con.execute("""SELECT id FROM organismes_financiers WHERE collectivite=:collectivite
            AND categorie=:categorie AND nom=:nom AND siren=:siren AND siret IS :siret AND insee IS :insee""",
                          dict(o, collectivite=code)).fetchone()
        exiger(org, "Identité déjà enregistrée avec des attributs différents")
        source = con.execute("""INSERT INTO sources_financieres
            (source,dataset,url,verifie_le,ressource,publication,millesime,retard,couverture,mention,sha256)
            VALUES(:source,:dataset,:url,:verifie_le,:ressource,:publication,:millesime,:retard,:couverture,:mention,:sha256)""", p)
        doc = con.execute("""INSERT INTO documents_financiers
            (organisme_id,source_id,source,exercice,perimetre,type_document,nature,reference,justification_perimetre)
            VALUES(:org,:src,:source,:exercice,:perimetre,:type_document,:nature,:reference,:justification_perimetre)""",
                          dict(d, org=org[0], src=source.lastrowid, source=p["source"]))
        nombre = 0
        for n, ligne in enumerate(enregistrements, 1):
            if not correspond(ligne, conditions):
                continue
            ligne_normalisee = normaliser(ligne, m["regles"], n, m["ignorer_hors_regles"])
            if ligne_normalisee is None:
                continue
            con.execute("""INSERT INTO lignes_financieres
                (document_id,compte,chapitre,fonction,libelle,section,sens,montant_centimes,unite,preuve,poste)
                VALUES(?,?,?,?,?,?,?,?,?,?,?)""", (doc.lastrowid, *ligne_normalisee))
            nombre += 1
        exiger(nombre, f"Aucune ligne pour cette sélection ({diagnostic})")
    return nombre


TABLES = ("organismes_financiers", "sources_financieres", "documents_financiers", "lignes_financieres")
MODELES = {
    "ofgl-ccas": ("ofgl", "ccas_cias", "agregat_ofgl", "Comptes des CCAS-CIAS 2018-2025",
                  "https://www.data.gouv.fr/datasets/comptes-des-ccas-cias-2018-2025"),
    "ofgl-commune": ("ofgl", "commune", "agregat_ofgl", "Comptes des communes 2017-2025",
                     "https://data.ofgl.fr/explore/dataset/ofgl-base-communes/"),
    "dgfip-epl": ("dgfip", "epl", "balance_comptable", "Balances comptables des établissements publics locaux depuis 2010",
                  "https://www.data.gouv.fr/datasets/balances-comptables-des-etablissements-publics-locaux-depuis-2010"),
    "totem-bp": ("totem", "commune", "budget_primitif", "Budget primitif", "<URL publique du budget>"),
}


def gabarit(modele, type_id=None):
    source, categorie, nature_doc, dataset, url = MODELES[modele]
    xml = source == "totem"
    dgfip = source == "dgfip"
    type_id = type_id or ("siren" if xml else "siret")
    colonnes = {
        "ofgl-ccas": {"siret": "SIRET Budget", "siren": "Siren CCAS-CIAS"},
        "ofgl-commune": {"siret": "Siret Budget", "siren": "Code Siren Collectivité"},
        "dgfip-epl": {"siret": "IDENT", "siren": "siren"},
        "totem-bp": {"siren": "/Entete/SIREN/@V", "siret": "/Entete/SIRET/@V"},
    }
    colonne = colonnes[modele][type_id]
    condition = "Nature/@V" if xml else "COMPTE" if dgfip else "Agrégat"
    regles = []
    for montant, sens in ([("OBNETDEB", "depense"), ("OBNETCRE", "recette")] if dgfip
                          else [("MtVote/@V" if xml else "Montant", "<sens>")]):
        regles.append({
            "si": {condition: f"<compte {sens}>" if dgfip else "<valeur publiée>"},
            "compte": "COMPTE" if dgfip else None, "chapitre": None, "fonction": None,
            "libelle": "<libellé>", "section": "<section>", "sens": sens,
            "montant": montant, "unite": "EUR", "preuve": "<justification>", "poste": None,
        })
    return {
        "ignorer_hors_regles": not xml,
        "collectivite": "<code>",
        "organisme": {"categorie": categorie, "nom": "<nom>", "siren": "<SIREN>",
                      "siret": None if type_id == "siren" else "<SIRET>", "insee": "<code>" if categorie == "commune" else None},
        "provenance": {"source": source, "dataset": dataset, "url": url,
                       "verifie_le": "<AAAA-MM-JJ>", "publication": None, "millesime": None,
                       "ressource": "<ressource>", "retard": "Non renseigné", "couverture": "partielle",
                       "mention": "Sélection des CCAS-CIAS selon l’activité" if modele == "ofgl-ccas" else "<couverture>"},
        "document": {"exercice": None, "perimetre": "budget_principal",
                     "justification_perimetre": "<définition du périmètre>",
                     "type_document": nature_doc, "reference": "<référence>",
                     "nature": "previsionnel_vote" if xml else "execute_comptable"},
        "format": "LigneBudget" if xml else ";",
        "filtre": {
            "identifiant": {"champ": colonne, "type": type_id},
            "exercice": "/Entete/Exercice/@V" if xml else "EXER" if dgfip else "Exercice",
            "perimetre": {"champ": "/Entete/Budget/@V", "valeur": "Principal"} if xml else
                         {"champ": "CBUDG", "valeur": "1"} if dgfip else
                         {"champ": "Type de budget", "valeur": "Budget principal"},
            "autres": {"BAL": "DEF"} if dgfip else {},
        },
        "regles": regles,
    }


def etat(chemin):
    with closing(sqlite3.connect(chemin.resolve().as_uri() + "?mode=ro", uri=True)) as con:
        con.execute("BEGIN")
        presentes = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        bilan = {t: con.execute(f"SELECT count(*) FROM {t}").fetchone()[0] if t in presentes else 0
                 for t in TABLES}
        bilan["schema_complet"] = presentes.issuperset(TABLES)
        bilan["documents_par_source"] = dict(con.execute(
            "SELECT source,count(*) FROM documents_financiers GROUP BY source"
        )) if bilan["schema_complet"] else {}
        return bilan


def _selftest():
    from tempfile import TemporaryDirectory
    from contextlib import redirect_stdout, redirect_stderr
    from copy import deepcopy

    def sortie(*args):
        flux = io.StringIO()
        with redirect_stdout(flux):
            main(args)
        return json_lire(flux.getvalue())

    assert not correspond({"x": None}, {"x": "1"})
    assert not correspond(ET.fromstring('<L><x V=""/></L>'), {"x/@V": "1"})
    with TemporaryDirectory() as dossier:
        chemin = Path(dossier) / "base locale.db"
        manifeste = Path(dossier) / "m.json"
        with closing(sqlite3.connect(chemin)) as con:
            assert not sortie("--etat", "--base", str(chemin))["schema_complet"]
            assert not con.execute("SELECT name FROM sqlite_master").fetchall()
        with closing(base.db(str(chemin))) as con, con:
            con.execute("INSERT INTO portails VALUES ('99001','Ville','site',NULL,'2025-01-01',NULL)")
            con.execute("""INSERT INTO deliberations(insee,titre,source,doc_id_source,moissonnee_le)
                           VALUES ('99001','Acte','site','1','2025-01-01')""")

        def charger(m, fichier):
            manifeste.write_text(json.dumps(m), encoding="utf-8")
            with redirect_stdout(io.StringIO()):
                main(["--base", str(chemin), "--collectivite", "99001",
                      "--manifeste", str(manifeste), "--fichier", str(fichier)])

        def refus(m, fichier, message=""):
            avant = etat(chemin)
            with redirect_stderr(io.StringIO()) as erreurs:
                try:
                    charger(m, fichier)
                except SystemExit as exc:
                    assert exc.code == 2 and message in erreurs.getvalue(), erreurs.getvalue()
                else:
                    raise AssertionError("Import invalide accepté")
            assert etat(chemin) == avant

        assert en_centimes("670.45000000007", 1) == 67045
        assert en_centimes("-670,449999", 1) == -67045
        assert en_centimes("1.000001", 1) == 100
        for modele, colonne in [("ofgl-ccas", "Siren CCAS-CIAS"), ("ofgl-commune", "Code Siren Collectivité"),
                                ("dgfip-epl", "siren")]:
            exemple = sortie("--gabarit", modele, "--identifiant", "siren")
            assert exemple["filtre"]["identifiant"] == {"champ": colonne, "type": "siren"}
        commune = sortie("--gabarit", "ofgl-commune")
        assert commune["filtre"]["identifiant"] == {"champ": "Siret Budget", "type": "siret"}
        assert commune["ignorer_hors_regles"] and commune["organisme"]["categorie"] == "commune"
        cas = [("ofgl-ccas", "csv"), ("dgfip-epl", "json"), ("totem-bp", "xml")]
        for i, (modele, extension) in enumerate(cas, 1):
            m = sortie("--gabarit", modele)
            m["collectivite"] = "99001"
            siren = str(100000000 + i)
            siret = siren + "00001"
            m["organisme"].update(nom="Ville", siren=siren, siret=siret, insee="99001")
            assert m["ignorer_hors_regles"] == (extension != "xml")
            m["provenance"].update(verifie_le="2025-01-01", millesime=2024, ressource="export",
                                    url="https://example.org/export", mention="Extrait")
            m["document"].update(exercice=2024, reference="A", justification_perimetre="Budget principal")
            r = m["regles"][0]
            r.update(libelle="Charges", section="fonctionnement", sens="depense", preuve="Article 60")
            r["si"] = {next(iter(r["si"])): "60"}
            fichier = Path(dossier) / ("export." + extension)
            if extension == "csv":
                m["regles"].insert(0, dict(r, si={"Autre": "1"}))
                brut = ("SIRET Budget;Siren CCAS-CIAS;Exercice;Type de budget;Agrégat;Autre;Montant\n"
                        "99999999900001;999999999;2024;Budget principal;60;;50\n"
                        f"{siret};{siren};2024;Budget principal;61;;1.234\n"
                        f"{siret};{siren};2024;Budget principal;60;;670.45000000007\n")
            elif extension == "json":
                m["format"] = None
                assert [x["montant"] for x in m["regles"]] == ["OBNETDEB", "OBNETCRE"]
                m["regles"] = [r]
                m["filtre"]["identifiant"] = {"champ": "siren", "type": "siren"}
                brut = json.dumps([dict(siren=siren, EXER=2024, CBUDG=1, BAL="DEF", COMPTE="60", OBNETDEB=-2)])
            else:
                brut = f'''<Budget xmlns="urn:budget"><Entete><SIREN V="{siren}"/>
                    <Exercice V="2024"/><Budget V="Principal"/></Entete>
                    <LigneBudget><Nature V="60"/><MtVote V="0"/></LigneBudget></Budget>'''
            fichier.write_bytes(brut.encode())
            if i == 1:
                strict = deepcopy(m)
                del strict["ignorer_hors_regles"]
                refus(strict, fichier, "sans règle unique")
                refus(dict(m, ignorer_hors_regles=False), fichier, "sans règle unique")
                refus(dict(m, ignorer_hors_regles=1), fichier, "booléen")
                refus(dict(m, organisme=dict(m["organisme"], siret=None)), fichier, "SIRET absent")
                refus(dict(m, filtre=dict(m["filtre"], identifiant={"champ": "x", "type": "insee"})),
                      fichier, "siren ou siret")
                refus(dict(m, filtre=dict(m["filtre"], identifiant="SIRET Budget"),
                           document=dict(m["document"], exercice=2023)), fichier, "SIRET " + siret)
                refus(dict(m, filtre=dict(m["filtre"], identifiant={"champ": "Siren CCAS-CIAS", "type": "siren"}),
                           document=dict(m["document"], exercice=2023)), fichier, "SIREN " + siren)
                refus(dict(m, regles=[dict(r, si={"Agrégat": "absent"})]), fichier, "SIRET " + siret)
                refus(dict(m, regles=[r, r]), fichier, "sans règle unique")
            charger(m, fichier)
            with closing(sqlite3.connect(chemin)) as con:
                empreinte = con.execute("SELECT sha256 FROM sources_financieres WHERE id=?", (i,)).fetchone()
                assert empreinte == (hashlib.sha256(fichier.read_bytes()).hexdigest(),)
            refus(m, fichier)
            m["document"]["reference"] = "B"
            for bloc, cle, v in [("provenance", "url", "file:///x"), ("provenance", "mention", ""),
                                 ("document", "exercice", 2023), ("organisme", "siren", "invalid"),
                                 ("document", "nature", "execute_comptable" if i == 3 else "previsionnel_vote")]:
                invalide = deepcopy(m)
                invalide[bloc][cle] = v
                refus(invalide, fichier)
            refus(dict(m, collectivite="99002"), fichier)
            refus(dict(m, regles=[dict(r, montant="inconnu")]), fichier)
            refus(dict(m, regles=[dict(r, unite="kEUR")]), fichier)
            refus(dict(m, regles=[dict(r, section="inconnue")]), fichier)
            refus(dict(m, regles=[dict(r, sens="inconnu")]), fichier)
            refus(dict(m, regles=[r, r]), fichier)
            refus(dict(m, regles=[dict(r, preuve="")]), fichier)
            refus(dict(m, regles=[dict(r, si={next(iter(r["si"])): "99"})]), fichier)
            if i == 1:
                refus(dict(m, provenance=dict(m["provenance"], couverture="exhaustive")), fichier)
                for montant in ("1.001", "12.345", "1.000001000000000000000001", "NaN", "", "1 000"):
                    fichier.write_bytes((brut + f"{siret};{siren};2024;Budget principal;60;;{montant}\n").encode())
                    refus(m, fichier)
            elif i == 2:
                fichier.write_bytes(b'[{"x":1,"x":2}]')
                refus(m, fichier)
            else:
                fichier.write_bytes(("<!DOCTYPE Budget>" + brut).encode())
                refus(m, fichier)
        bilan = sortie("--etat", "--base", str(chemin))
        assert all(bilan[t] == 3 for t in TABLES)
        assert bilan["documents_par_source"] == {"dgfip": 1, "ofgl": 1, "totem": 1}
        with closing(sqlite3.connect(chemin)) as con:
            assert list(con.execute("SELECT montant_centimes FROM lignes_financieres ORDER BY id")) == [(67045,), (-200,), (0,)]
            assert not con.execute("PRAGMA foreign_key_check").fetchall()
    print("selftest ok")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--etat", action="store_true")
    modes.add_argument("--gabarit", choices=MODELES)
    modes.add_argument("--selftest", action="store_true")
    parser.add_argument("--identifiant", choices=("siren", "siret"), help="Colonne du gabarit")
    parser.add_argument("--collectivite")
    parser.add_argument("--manifeste")
    parser.add_argument("--fichier")
    parser.add_argument("--base", default=base.DB_DEFAUT)
    args = parser.parse_args(argv)
    if args.identifiant and not args.gabarit:
        parser.error("--identifiant nécessite --gabarit")
    racine = Path(base.RACINE)
    importation = (args.collectivite, args.manifeste, args.fichier)
    if (args.etat or args.gabarit or args.selftest) and any(importation):
        parser.error("Mode incompatible avec les arguments d’import")
    if args.selftest:
        return _selftest()
    try:
        if args.etat or args.gabarit:
            resultat = etat(racine / args.base) if args.etat else gabarit(args.gabarit, args.identifiant)
            print(json.dumps(resultat, ensure_ascii=False, indent=2))
            return
        if not all(importation):
            parser.error("--collectivite, --manifeste et --fichier requis pour importer")
        m = json_lire((racine / args.manifeste).read_text(encoding="utf-8-sig"))
        uri = (racine / args.base).resolve().as_uri() + "?mode=rw"
        with closing(sqlite3.connect(uri, uri=True)) as con:
            print(importer(con, args.collectivite, m, racine / args.fichier), "lignes importées")
    except (ValueError, KeyError, TypeError, OSError, sqlite3.Error, csv.Error, ET.ParseError) as erreur:
        parser.error(str(erreur))


if __name__ == "__main__":
    base.sortie_utf8()
    main()
