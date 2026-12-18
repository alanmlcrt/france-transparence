# Finances publiques sur la fiche collectivité

Les décisions ponctuelles restent dans les actes, avec leur PDF. Les prévisions
votées et les comptes exécutés disposent de leurs propres tables. Aucun montant
d’acte ne complète un budget ou une balance. Consulter la rubrique **Finances
publiques** sur la fiche de la collectivité.

## Sources vérifiées

- [OFGL, Comptes des CCAS-CIAS 2018-2025](https://www.data.gouv.fr/datasets/comptes-des-ccas-cias-2018-2025).
  CSV ou JSON. Couverture **partielle**. Les agrégats proviennent des balances
  DGFiP retraitées. L’OFGL conserve les entités dont les dépenses ou les recettes
  de fonctionnement ou l’encours de dette sont non nuls. Le critère de sélection
  tient compte des budgets principaux et annexes depuis le changement de méthode
  de 2022, avec effet rétroactif. Vérifier séparément le périmètre de l’agrégat.
  Une absence ne signifie jamais zéro.
- [DGFiP, Balances comptables des établissements publics locaux depuis 2010](https://www.data.gouv.fr/datasets/balances-comptables-des-etablissements-publics-locaux-depuis-2010).
  Exports 2019 à 2025 et historique en archives Balance_EPL. Décompresser
  localement et consulter la structure du millésime avant de qualifier les
  colonnes. Distinguer budget principal et annexes, mouvements et soldes.
  Un débit isolé ne suffit pas à prouver une dépense exécutée.

Utiliser les téléchargements directs. La Tabular API a renvoyé « ressource
introuvable » pour les balances et ne dessert pas le CSV OFGL cité.
Pour TotEM, ouvrir le portail public de la collectivité demandée, vérifier le
document, le vote et la colonne votée. Écarter les propositions et les rappels
d’exercices antérieurs. Conserver localement la ressource et le manifeste.
Aucun téléchargement, aucune vérification réseau et aucune lecture de PDF
ne sont effectués par l’importeur.

## Colonnes des exports bruts

Ces correspondances ont été relevées sur les exports de La Madeleine (59368).
Les gabarits CSV utilisent le SIRET par défaut. Ajouter `--identifiant siren`
à `--gabarit` pour obtenir la variante SIREN. Respecter les accents et la casse.

| Gabarit | SIRET | SIREN | Exercice | Filtre du budget principal | Poste et mesure |
|---|---|---|---|---|---|
| `ofgl-ccas` | `SIRET Budget` | `Siren CCAS-CIAS` | `Exercice` | `Type de budget` = `Budget principal` | `Agrégat`, `Montant` |
| `ofgl-commune` | `Siret Budget` | `Code Siren Collectivité` | `Exercice` | `Type de budget` = `Budget principal` | `Agrégat`, `Montant` |
| `dgfip-epl` | `IDENT` | `siren` | `EXER` | `CBUDG` = `1`, `BAL` = `DEF` | `COMPTE`, `OBNETDEB` ou `OBNETCRE` |

Pour les CCAS des balances DGFiP EPL, `INSEE` peut être vide ou valoir
`996`. Rechercher le centre avec `NDEPT` et `LBUDG`, puis confirmer son
identité avec `siren` ou `IDENT`. À La Madeleine, l’export 2024 indique
`059`, `CCAS LA MADELEINE`, `265903682` et `26590368200044`.
Conserver les zéros initiaux. Vérifier la nature du compte et les mouvements
des deux côtés avant de retenir la colonne de débit ou de crédit.

## Import local

Un appel concerne un seul document, une seule collectivité déjà référencée
dans portails avec au moins un acte, un organisme, un exercice et un périmètre.
La surveillance active reste indépendante. Les chemins relatifs partent de la
racine du dépôt. L’option `--base` désigne une base existante, par défaut
`data/deliberations.db`.

```sh
python3 scripts/finances.py --collectivite CODE --manifeste manifeste.json --fichier export.csv
```

Sur Windows, utiliser `python` à la place de `python3`.

Exemple de sélection d’un agrégat dans le CSV brut OFGL CCAS-CIAS. Le manifeste sert à expliciter les correspondances
propres à chaque millésime. Les chaînes entre chevrons sont à remplacer.

```json
{
  "collectivite": "<code INSEE ou SIREN EPCI>",
  "organisme": {
    "categorie": "ccas_cias", "nom": "<nom officiel>",
    "siren": "<9 chiffres>", "siret": "<14 chiffres>", "insee": null
  },
  "provenance": {
    "source": "ofgl", "dataset": "Comptes des CCAS-CIAS 2018-2025",
    "url": "https://www.data.gouv.fr/datasets/comptes-des-ccas-cias-2018-2025",
    "verifie_le": "<AAAA-MM-JJ>", "publication": null, "millesime": 2025,
    "ressource": "<identifiant ou nom exact de la ressource>",
    "retard": "Non renseigné", "couverture": "partielle",
    "mention": "Sélection des CCAS-CIAS selon les critères d’activité de l’OFGL."
  },
  "document": {
    "exercice": 2025, "perimetre": "budget_principal",
    "justification_perimetre": "<référence à la définition du périmètre>",
    "type_document": "agregat_ofgl", "nature": "execute_comptable",
    "reference": "<référence stable du document et de sa version>"
  },
  "format": ";",
  "ignorer_hors_regles": true,
  "filtre": {
    "identifiant": {"champ": "SIRET Budget", "type": "siret"}, "exercice": "Exercice",
    "perimetre": {"champ": "Type de budget", "valeur": "Budget principal"},
    "autres": {}
  },
  "regles": [
    {
      "si": {"Agrégat": "Dépenses de fonctionnement"},
      "compte": null, "chapitre": null, "fonction": null,
      "libelle": "Dépenses de fonctionnement", "section": "fonctionnement",
      "sens": "depense", "montant": "Montant", "unite": "EUR",
      "preuve": "<définition et référence précise dans la ressource>", "poste": null
    }
  ]
}
```

- `ignorer_hors_regles` est un booléen facultatif. Absent ou à `false`,
  il impose exactement une règle pour chaque ligne filtrée. À `true`, les
  lignes sans règle correspondante sont ignorées après filtrage. Les trois
  gabarits CSV activent ce mode pour lire les fichiers bruts directement.
  Plusieurs règles applicables ou aucune ligne importée annulent tout l’import.
  Le diagnostic de sélection vide précise le type et la valeur recherchés.
- Les autres champs sont obligatoires, y compris les clés nullables. Indiquer la
  publication si connue, le retard documenté ou « Non renseigné », et toute
  restriction d’extraction dans la mention de couverture. Utiliser des dates ISO.
  Ne jamais inclure de secret ou de donnée personnelle.
- Avec `"identifiant": {"champ": "Siren CCAS-CIAS", "type": "siren"}`,
  le filtre utilise `organisme.siren` même si le SIRET est renseigné.
  Le type `siret` exige `organisme.siret`. Une simple chaîne désigne toujours
  la colonne à comparer au SIRET si fourni, sinon au SIREN. Le SIRET est obligatoire
  pour un budget annexe. Préciser le code de périmètre réellement publié.
  Les entrées de `autres` et de `si` sont des égalités exactes, exprimées en
  chaînes. Une ligne retenue doit satisfaire exactement une règle. Compléter
  les règles pour tous les postes sélectionnés. Les champs compte, chapitre,
  fonction et montant désignent des colonnes. Section, sens et libellé sont
  des qualifications explicites. Une règle correspond à une mesure par ligne.
- CSV UTF-8 avec en-tête, séparateur virgule, point-virgule ou tabulation.
  JSON UTF-8 avec `format` nul pour un tableau ou égal au nom de la clé
  contenant le tableau. XML UTF-8 sans DTD, `format` égal au nom local de la
  balise répétée. En XML, utiliser des chemins simples comme `Nature/@V`.
  Un filtre préfixé par / lit un champ de l’objet JSON racine ou un chemin
  depuis la racine XML, par exemple `/Entete/Exercice/@V`. Les autres champs
  sont relatifs à la ligne. Les chemins XML doivent être univoques.
- Saisir les euros sans séparateur de milliers. Pour les artefacts
  d’Opendatasoft, la distance au centime le plus proche doit être au plus
  de `0,000001` euro, seuil inclus. Ainsi `670.45000000007` donne 67 045
  centimes et `12.345` est refusé. Stockage en centimes entiers signés. Chaque preuve indique
  l’enregistrement source (à partir de 1, hors en-tête), la colonne et la
  justification. Le SHA-256 couvre les octets du fichier réellement fourni.
  Le script charge le fichier en mémoire. Pour un export préparé, identifier
  aussi l’original, la transformation et les références d’origine dans la preuve.
- Le contrat SQL de `scripts/base.py` fixe les vocabulaires. Pour la DGFiP,
  utiliser `dgfip`, `balance_comptable`, `execute_comptable`. Pour un budget
  primitif TotEM, utiliser `totem`, `budget_primitif`, `previsionnel_vote`.
  Réserver `budget_totem` aux prévisions votées complètes. Un CA ou un CFU
  reste exécuté même si son format est TotEM. Toute erreur annule la transaction.
  Réimporter la même référence à identité, exercice, périmètre, source et type
  constants est refusé. Une révision identifiée séparément conserve l’historique.

## Comparaisons

Laisser `poste` à null sauf équivalence documentée des définitions et du
périmètre comptable des deux mesures. Dans ce dernier cas attribuer la même
clé stable aux deux lignes et justifier l’équivalence dans leurs preuves.
Le rapprochement impose le même organisme, exercice, périmètre, poste, section,
sens, unité et les mêmes codes comptables. Il présente côte à côte le budget
primitif ou TotEM et l’exécution. Aucun cumul des versions, des budgets
supplémentaires ou des décisions modificatives. Aucune reconstitution de
totaux à partir des comptes détaillés.

## Préparer et contrôler un import

```sh
python3 scripts/finances.py --gabarit ofgl-ccas
python3 scripts/finances.py --gabarit ofgl-commune --identifiant siren
python3 scripts/finances.py --gabarit dgfip-epl
python3 scripts/finances.py --gabarit totem-bp
python3 scripts/finances.py --etat
python3 scripts/finances.py --selftest
```

Chaque gabarit écrit un objet JSON sur la sortie standard. L’enregistrer en
UTF-8, remplacer les valeurs indicatives et adapter les chemins, les filtres
et les règles au fichier consulté. Vérifier notamment le code du périmètre,
la nature du document et la valeur votée. Les modèles illustrent les formats
et ne garantissent pas la structure de chaque publication. Une cellule vide
dans une condition exclut la règle concernée. Une colonne manquante, un
montant retenu vide ou plusieurs règles applicables provoquent
un refus.

Le bilan `--etat` ouvre la base existante avec `mode=ro` et produit du JSON.
Il compte les organismes, les sources, les documents et les lignes, puis
répartit les documents par source. Une base ancienne renvoie
`schema_complet: false`. L’option `--base` permet de désigner une autre base.
L’autotest utilise exclusivement un dossier temporaire, sans réseau.

## Lire les résultats

La page `/sources` distingue les adresses de publication des actes collectés
et les ressources financières importées des publications de référence.
Le millésime décrit la version du jeu de données. L’exercice indique l’année
comptable de l’opération. L’empreinte SHA-256 permet de vérifier que le fichier
local conservé est identique à celui qui a servi à l’import.

La fiche collectivité calcule l’écart en centimes entiers, exécuté moins
voté. Le pourcentage vaut 100 fois cet écart divisé par la valeur absolue
du montant voté, arrondi au centième de point, à mi-chemin en s’éloignant
de zéro. Pour un vote nul, l’écart en euros reste visible et le taux est
indisponible. Vérifier les deux mentions de couverture et les retards avant
d’interpréter l’écart. Une prévision initiale peut avoir été modifiée.

La [documentation TotEM de la DGCL](https://www.collectivites-locales.gouv.fr/gerer-les-finances-publiques-locales/budget/elaborer-les-documents-budgetaires-totem)
décrit la préparation des documents budgétaires. Pour un import, indiquer
l’adresse publique de la ressource de la collectivité.
