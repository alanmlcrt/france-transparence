import Link from "next/link";
import { BaseDeliberationsAbsente } from "@/lib/reunions";
import { resumeSources, sources } from "@/lib/finances";
import { dateLongue, nombre } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sources" };

/** Les trois sortes de documents, avec la teinte qui les désigne sur la fiche
 *  collectivité (DESIGN.md) : la légende se lit ici une fois pour toutes. */
const documents = [
  {
    nom: "Délibération",
    teinte: { borderTopColor: "var(--ambre)" },
    question: "Qu’a décidé le conseil ?",
    editeur: "La collectivité, sur son site ou un portail de délibérations",
    nuance: "Chaque montant affiché renvoie au PDF de l’acte. Une subvention votée peut être versée plus tard, en plusieurs fois ou sous conditions.",
  },
  {
    nom: "Budget voté",
    teinte: { borderTopColor: "var(--texte-doux)", borderTopStyle: "dashed" as const },
    question: "Que prévoit le budget ?",
    editeur: "La collectivité, document souvent préparé avec TotEM",
    nuance: "Le budget primitif fixe des prévisions. Une décision modificative ou un budget supplémentaire peut ensuite changer les crédits.",
  },
  {
    nom: "Compte exécuté",
    teinte: { borderTopColor: "var(--accent)" },
    question: "Qu’a enregistré la comptabilité ?",
    editeur: "DGFiP pour les balances, OFGL pour les agrégats",
    nuance: "Il décrit les opérations d’un exercice clos. La publication arrive souvent plusieurs mois après la clôture.",
  },
];

const conditions = [
  ["Même organisme", "Le budget d’une commune et celui de son CCAS restent séparés."],
  ["Même exercice, même périmètre", "Budget principal avec budget principal, pour la même année."],
  ["Un poste commun attesté", "Même section, même sens, même unité et mêmes codes comptables des deux côtés."],
  ["Hors votes ponctuels", "Une subvention ou une modification isolée n’entre jamais dans la comparaison."],
];

const jeux = [
  {
    titre: "Comptes des CCAS-CIAS 2018–2025",
    editeur: "OFGL",
    url: "https://www.data.gouv.fr/datasets/comptes-des-ccas-cias-2018-2025",
    description: "Agrégats calculés à partir des balances DGFiP. Seuls les centres retenus pour leur activité ou leur dette y figurent : un centre absent n’a pas forcément des dépenses nulles.",
  },
  {
    titre: "Balances des établissements publics locaux depuis 2010",
    editeur: "DGFiP",
    url: "https://www.data.gouv.fr/datasets/balances-comptables-des-etablissements-publics-locaux-depuis-2010",
    description: "Balances des budgets principaux et annexes. Les exports couvrent 2019 à 2025, les archives Balance_EPL l’historique. Les colonnes changent d’un exercice à l’autre et se vérifient à chaque import.",
  },
  {
    titre: "Documents budgétaires TotEM",
    editeur: "DGCL",
    url: "https://www.collectivites-locales.gouv.fr/gerer-les-finances-publiques-locales/budget/elaborer-les-documents-budgetaires-totem",
    description: "Outil de préparation des documents budgétaires. Le document publié par la collectivité fait foi : un budget primitif présente des prévisions, un compte financier unique l’exécution.",
  },
];

const sommaire = [
  ["documents", "Trois documents"],
  ["comparer", "Comparer prévu et réalisé"],
  ["inventaire", "Dans cette base"],
  ["jeux", "Jeux de données"],
];

export default function PageSources() {
  return (
    <div className="page">
      <header>
        <h1>Sources des données</h1>
        <p className="lead mt-5">
          Le tableau de bord croise trois sortes de documents publics. Chacun répond à une question différente, et aucun ne remplace les autres.
        </p>
      </header>

      <div className="mt-14 grid gap-12 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Sommaire" className="hidden lg:block">
          <ul className="sticky top-24 text-[15px] font-medium">
            {sommaire.map(([id, titre]) => (
              <li key={id}><a href={`#${id}`} className="flex min-h-11 items-center text-ink-2 hover:text-accent">{titre}</a></li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-20">
          <section id="documents" aria-labelledby="titre-documents">
            <h2 id="titre-documents">Trois documents</h2>
            <div className="carte mt-6 overflow-x-auto">
              <table className="registre tableau-empile md:min-w-[760px]">
                <thead><tr><th>Document</th><th>Question</th><th>Publié par</th><th>À savoir</th></tr></thead>
                <tbody>
                  {documents.map((d) => (
                    <tr key={d.nom}>
                      <td data-label="Document" className="whitespace-nowrap font-medium text-ink"><span className="mr-2 inline-block w-4 border-t-[3px] align-middle" style={d.teinte} aria-hidden="true" />{d.nom}</td>
                      <td data-label="Question">{d.question}</td>
                      <td data-label="Publié par">{d.editeur}</td>
                      <td data-label="À savoir" className="md:min-w-[260px]">{d.nuance}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section id="comparer" aria-labelledby="titre-comparer" className="max-w-[760px]">
            <h2 id="titre-comparer">Comparer prévu et réalisé</h2>
            <p className="mt-4 text-ink-2">Un budget voté et un compte exécuté ne se rapprochent que si quatre conditions sont réunies.</p>
            <dl className="filets mt-6 border-y">
              {conditions.map(([terme, detail]) => (
                <div key={terme} className="grid gap-1 py-4 sm:grid-cols-[220px_1fr] sm:gap-6">
                  <dt className="font-medium">{terme}</dt>
                  <dd className="text-ink-2">{detail}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-5 text-ink-2">
              L’écart vaut réalisé moins prévu, rapporté à la prévision. Si la prévision est nulle, seul l’écart en euros est donné.
            </p>
          </section>

          <section id="inventaire" aria-labelledby="titre-inventaire">
            <h2 id="titre-inventaire">Dans cette base</h2>
            <Inventaire />
          </section>

          <section id="jeux" aria-labelledby="titre-jeux" className="max-w-[760px]">
            <h2 id="titre-jeux">Jeux de données</h2>
            <p className="mt-4 text-ink-2">Publications de référence. Seuls les documents listés plus haut ont été importés.</p>
            <dl className="mt-4 space-y-6">
              {jeux.map((j) => (
                <div key={j.url}>
                  <dt className="flex flex-wrap items-center gap-x-3">
                    <a href={j.url} className="inline-flex min-h-11 items-center font-medium text-accent underline underline-offset-4">{j.titre}</a>
                    <span className="text-doux">{j.editeur}</span>
                  </dt>
                  <dd className="text-ink-2">{j.description}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}

function Inventaire() {
  let inventaire;
  try {
    inventaire = resumeSources();
  } catch (e) {
    if (e instanceof BaseDeliberationsAbsente) return <p className="mt-4 text-ink-2">La base locale n’est pas encore disponible.</p>;
    throw e;
  }
  const adresses = inventaire.publications.flatMap((p) => p.adresses.map((a) => ({ ...a, actes: p.actes })));
  const actes = Object.fromEntries(inventaire.publications.map((p) => [p.type, p.actes]));
  const hote = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };

  return (
    <>
      <h3 className="mt-6">Où les actes sont lus</h3>
      <p className="mt-2 max-w-[68ch] text-ink-2">
        Actes collectés : {nombre(actes.site ?? 0)} depuis un site officiel, {nombre(actes.portail ?? 0)} depuis un portail de délibérations.
        Un portail donne en général la date et le numéro de séance ; un site officiel parfois seulement le PDF.
      </p>
      {adresses.length ? (
        <div className="carte mt-5 overflow-x-auto">
          <table className="registre tableau-empile md:min-w-[640px]">
            <thead><tr><th>Collectivité</th><th>Source</th><th>Adresse</th><th>Vérifiée le</th></tr></thead>
            <tbody>
              {adresses.map((p) => (
                <tr key={`${p.type}-${p.insee}`}>
                  <td data-label="Collectivité">
                    <Link href={`/collectivites/${p.insee}`} className="inline-flex min-h-11 items-center font-medium text-ink hover:text-accent">{p.nom}</Link>
                    <span className="meta block">{p.insee}</span>
                  </td>
                  <td data-label="Source">{p.type === "portail" ? "Portail de délibérations" : "Site officiel"}</td>
                  <td data-label="Adresse">{p.url ? <a href={p.url} className="lien">{hote(p.url)}</a> : <span className="text-doux">Indisponible</span>}</td>
                  <td data-label="Vérifiée le" className="whitespace-nowrap">{dateLongue(p.verifie_le)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="mt-4 text-ink-2">Aucune adresse vérifiée pour l’instant.</p>}

      <h3 className="mt-12">Documents financiers importés</h3>
      {inventaire.imports.length ? (
        <ul className="carte filets mt-5 overflow-hidden">
          {inventaire.imports.map((d) => (
            <li key={d.id}>
              <details className="group">
                <summary className="grid cursor-pointer list-none grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 px-6 py-4 hover:bg-surface sm:grid-cols-[minmax(0,1fr)_60px_70px_200px_16px] [&::-webkit-details-marker]:hidden">
                  <span className="font-medium">{d.nom}</span>
                  <span className="tabular-nums">{d.exercice}</span>
                  <span className="text-ink-2">{sources[d.source as keyof typeof sources] ?? d.source}</span>
                  <span className="text-ink-2">Couverture {d.couverture}</span>
                  <span aria-hidden="true" className="hidden text-doux transition-transform group-open:rotate-90 sm:block">›</span>
                </summary>
                <dl className="grid gap-x-6 gap-y-2 border-t px-6 py-5 text-[15px] sm:grid-cols-[140px_minmax(0,1fr)]">
                  <dt className="text-doux">Jeu de données</dt>
                  <dd>{d.url ? <a className="text-accent underline underline-offset-4" href={d.url}>{d.dataset}</a> : d.dataset}</dd>
                  <dt className="text-doux">Fichier</dt>
                  <dd className="wrap-anywhere">{d.ressource}</dd>
                  <dt className="text-doux">Référence</dt>
                  <dd className="font-mono wrap-anywhere">{d.reference}</dd>
                  <dt className="text-doux">Millésime</dt>
                  <dd>{d.millesime}{d.publication ? `, publié le ${dateLongue(d.publication)}` : ""}</dd>
                  <dt className="text-doux">Couverture</dt>
                  <dd>{d.mention}</dd>
                  <dt className="text-doux">Retard</dt>
                  <dd>{d.retard}</dd>
                  <dt className="text-doux">Vérifié le</dt>
                  <dd>{dateLongue(d.verifie_le)}</dd>
                  <dt className="text-doux">SHA-256</dt>
                  <dd className="font-mono text-sm wrap-anywhere">{d.sha256}</dd>
                  <dt className="sr-only">Fiche</dt>
                  <dd className="sm:col-start-2"><Link href={`/collectivites/${d.collectivite}?vue=comptes&exercice=${d.exercice}#finances`} className="text-accent underline underline-offset-4">Voir sur la fiche collectivité</Link></dd>
                </dl>
              </details>
            </li>
          ))}
        </ul>
      ) : <p className="mt-4 text-ink-2">Aucun document financier importé dans cette base.</p>}
    </>
  );
}
