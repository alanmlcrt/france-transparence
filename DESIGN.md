# France Transparence · Système visuel

La fiche collectivité répond à trois questions. Que retracent les comptes de l’organisme sélectionné ? Qu’avait prévu son budget ? Quelles décisions le conseil a-t-il votées ? Chaque réponse conserve son année et sa preuve.

## Composition

- Barre fixe opaque de 72 px (56 px sur téléphone), contenu de 1 280 px au plus, mêmes bords gauche et droit partout. La page active porte un trait de 2 px et `aria-current`. Sur téléphone, les liens passent dans un menu plein écran.
- L’accueil ouvre sur la promesse, la recherche d’un acte et les quatre premières décisions financières du dernier acte lu qui en contient, avec leur preuve. Suivent les collectivités, avec leur dernier compte exécuté, puis les réunions récentes. Aucun montant ne se cumule entre collectivités.
- La fiche affiche le nom, le code, la progression de lecture et des accès directs aux finances et aux actes. Un sélecteur d’exercice (`?exercice=AAAA`, liens partageables) restreint ensemble les finances, les décisions votées, les actes et la progression ; un acte se range dans l’exercice de sa date de séance, un acte non daté n’apparaît que sous « Toutes ». Le sélecteur d’organisme change les comptes et les budgets ensemble. Les actes du conseil restent indépendants de ce sélecteur.
- Un document financier occupe toute la largeur : montants exacts à gauche, graphique à droite, une seule colonne sous 1 024 px. Son titre nomme le périmètre, l’année et le type de document.
- La fiche réunion donne le PDF, quatre faits, le résumé, les décisions financières, puis l’ordre du jour. L’année provient de la date de séance. Conserver « Séance non datée » si elle manque.
- Sources est une page de référence avec sommaire latéral : un tableau des trois documents, les quatre conditions de comparaison, l’inventaire de la base (documents dépliables jusqu’à l’empreinte SHA-256), puis les jeux de données publics.
- Réunions : une recherche pleine largeur, puis des filtres compacts qui gardent leur libellé et s’appliquent dès qu’ils changent. Les filtres actifs se retirent un à un, à côté du nombre d’actes.

## Couleurs et typographie

Les variables de `dashboard/app/globals.css` pilotent les deux thèmes. Lire le choix local avant le premier affichage. Fonds unis, sans halo ni dégradé, cartes à filet de 1 px sans ombre, rayon 16 px pour une carte et 8 px pour une commande.

| Rôle | Variable | Clair | Sombre |
| --- | --- | --- | --- |
| Fond | `--fond` | #EEF0F3 | #0B0C0E |
| Carte | `--carte` | #FFFFFF | #141518 |
| Texte | `--ink` | #0B0C0E | #EEF0F3 |
| Texte discret | `--texte-doux` | #59606C | #9DA3AD |
| Action et dépenses | `--accent` | #1F2DE6 | #7FA6FF |
| Recettes, lu | `--vert` | #04654D | #6EE7B7 |
| Alerte | `--ambre` | #964300 | #FBBF24 |

Viser au minimum 4,5:1 pour les textes et doubler chaque couleur d’un libellé. Host Grotesk porte tout le texte, en graisses 400 et 500, JetBrains Mono les empreintes. Texte courant à 16 px, jamais sous 14 px. Pas de capitales espacées. Chiffres tabulaires, espaces fines insécables et virgule décimale.

Toute règle CSS s’écrit dans une couche (`@layer`). Hors couche, elle écrase les classes Tailwind et tasse les espacements.

## Graphiques et preuves

1. Présenter l’exercice, le périmètre et la source avec les chiffres. Les barres groupées représentent uniquement des couples d’agrégats OFGL identifiés sans ambiguïté dans un même document. L’écart de fonctionnement soustrait les dépenses aux recettes en centimes entiers. Réserver les flottants au dessin.
2. La balance classe jusqu’à six postes importés par montant décroissant. Conserver les codes comptables tels que publiés, le sens et la section. Le tableau complet inclut les références de ligne.
3. Comparer les prévisions annuelles et les comptes uniquement selon les règles de rapprochement de lib/finances.ts. Conserver chaque version séparée. Montrer les six premiers postes comparables dans le graphique et tous les écarts dans le détail. Distinguer une absence d’import, un budget sans équivalent et une valeur nulle.
4. Le tiroir « Voir la preuve et la source » regroupe identifiants, périmètre, fichier, couverture, retard, date de vérification et empreinte SHA-256. Les décisions ponctuelles renvoient à leur acte et restent hors des calculs.

## Interaction

L’accueil entre une fois au chargement, les changements de page se fondent, les tiroirs se déplient. Rien d’autre ne bouge seul. Cibles tactiles de 44 px. Un bouton nomme son action : « Rechercher un acte », « Ouvrir le PDF ». Garder les tris et la recherche immédiatement utilisables. Respecter prefers-reduced-motion, les contours de focus et les commandes clavier. Rendre les valeurs exactes accessibles hors infobulles.
