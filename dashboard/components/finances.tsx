import { equilibres } from "@/lib/equilibres";
import { decimal } from "@/lib/euros";
import { ArrowRight } from "lucide-react";
import { Barre } from "./barres";
import { Graphique } from "./graphiques";
import { Organismes, Tiroir } from "./cockpit";
import Link from "next/link";
import {
  ecart,
  finances,
  fiscaliteLocale,
  marchesPublics,
  rapprocher,
  sources,
  type DocumentFinancier,
  type Ligne,
  type FiscaliteLocale,
  type MarchePublic,
} from "@/lib/finances";

const titres: Record<string, string> = {
  budget_principal: "Budget principal",
  budget_annexe: "Budget annexe",
  consolide: "Consolidé",
  etablissement_rattache: "Établissement rattaché",
  budget_primitif: "Budget primitif",
  budget_supplementaire: "Budget supplémentaire",
  decision_modificative: "Décision modificative",
  budget_totem: "Budget TotEM",
  compte_administratif: "Compte administratif",
  compte_financier_unique: "Compte financier unique",
  balance_comptable: "Balance comptable",
  agregat_ofgl: "Agrégat OFGL",
  commune: "Commune",
  epci: "EPCI",
  ccas_cias: "CCAS / CIAS",
  syndicat: "Syndicat",
  epl: "EPL",
};

/** Deux teintes seulement : ce qui entre, ce qui sort. */
const teinte = (l: Ligne) => (l.sens === "recette" ? "var(--vert)" : "var(--accent)");

function ecartLisible(vote: Ligne, execute: Ligne) {
  const { centimes, centiemesPourcent } = ecart(vote.centimes, execute.centimes);
  return {
    euros: `${decimal(String(centimes))} €`,
    taux: centiemesPourcent === null ? "Taux non calculable (prévision nulle)" : `${decimal(String(centiemesPourcent))} %`,
  };
}

function categorie(l: Ligne) {
  return [
    l.sens === "depense" ? "Dépense" : "Recette",
    l.section,
    // Le libellé de la source porte souvent déjà son numéro de compte.
    l.compte && !l.libelle.includes("compte " + l.compte) && "compte " + l.compte,
    l.chapitre && "chapitre " + l.chapitre,
    l.fonction && "fonction " + l.fonction,
  ]
    .filter(Boolean)
    .join(", ");
}

function Document({ d }: { d: DocumentFinancier }) {
  const type = titres[d.type_document] ?? d.type_document;
  return (
    <article className="carte wrap-anywhere">
      <div className="carte-corps">
        <h4 className="text-[clamp(20px,1.8vw,24px)] tracking-[-0.02em]">
          {titres[d.perimetre] ?? d.perimetre} {d.exercice}, {type.charAt(0).toLowerCase() + type.slice(1)}
        </h4>
        <p className="meta mt-1 mb-8">
          {[d.nom, sources[d.source]].join(", ")}
        </p>
        <Vue d={d} />
      </div>
      <div className="px-5 md:px-8">
        <Tiroir titre="Voir la preuve et la source">
          <dl className="paires">
            <Paire nom="Organisme">
              {titres[d.categorie]}, SIREN {d.siren}
              {d.siret && `, SIRET ${d.siret}`}
              {d.insee && `, INSEE ${d.insee}`}
            </Paire>
            <Paire nom="Référence">{d.reference}</Paire>
            <Paire nom="Jeu de données">
              {d.url ? <a href={d.url} className="text-accent underline underline-offset-4">{d.dataset}</a> : d.dataset}
            </Paire>
            <Paire nom="Fichier">{d.ressource}</Paire>
            <Paire nom="Millésime">{d.millesime}{d.publication && `, publié le ${d.publication}`}</Paire>
            <Paire nom="Périmètre">{d.justification_perimetre}</Paire>
            <Paire nom="Couverture">Couverture {d.couverture}. {d.mention}</Paire>
            <Paire nom="Retard de publication">{d.retard}</Paire>
            <Paire nom="Source vérifiée le">{d.verifie_le}</Paire>
            <Paire nom="SHA-256"><code className="text-sm">{d.sha256}</code></Paire>
          </dl>
        </Tiroir>
        <Tiroir titre={`Voir les ${d.lignes.length} postes`}>
          <table className="w-full text-left text-[15px]">
            <thead className="meta">
              <tr>
                <th className="py-2 font-medium">Poste et référence</th>
                <th className="py-2 text-right font-medium">Montant</th>
              </tr>
            </thead>
            <tbody>
              {d.lignes.map((l) => (
                <tr key={l.id} className="border-t align-top">
                  <td className="py-3 pr-4">
                    <p>{l.libelle}</p>
                    <p className="meta">{categorie(l)}. {l.preuve}</p>
                  </td>
                  <td className="chiffre py-3 text-right">{decimal(l.centimes)}&nbsp;€</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Tiroir>
      </div>
    </article>
  );
}

function Paire({ nom, children }: { nom: string; children: React.ReactNode }) {
  return <div><dt>{nom}</dt><dd>{children}</dd></div>;
}

function Comparaison({ budget, compte, lignes }: { budget: DocumentFinancier; compte: DocumentFinancier; lignes: ReturnType<typeof rapprocher> }) {
  return (
    <article className="carte carte-corps">
      <h4 className="text-[clamp(20px,1.8vw,24px)] tracking-[-0.02em]">Prévu et réalisé {budget.exercice}</h4>
      <p className="meta mt-1 mb-8 wrap-anywhere">{budget.reference} et {compte.reference}</p>
      <Graphique
        mode="budget"
        points={lignes.slice(0, 6).map(({ vote, execute }, i) => ({
          nom: "n° " + (i + 1),
          detail: vote.libelle,
          a: vote.centimes,
          b: execute.centimes,
        }))}
      />
      <p className="mt-6 max-w-[68ch] text-ink-2">
        Le graphique montre {lignes.length > 1 ? `les ${Math.min(6, lignes.length)} premiers postes comparables` : "le seul poste comparable"}. L’écart vaut réalisé moins prévu, rapporté à la valeur absolue de la prévision.
      </p>
      <ol className="filets mt-6 border-t">
        {lignes.map(({ vote, execute }, i) => {
          const e = ecartLisible(vote, execute);
          return (
            <li key={vote.id} className="py-4">
              <p className="font-medium">n° {i + 1} {vote.libelle}</p>
              <p className="meta">{categorie(vote)}{vote.poste ? `, ${vote.poste}` : ""}</p>
              <dl className="paires mt-2">
                <Paire nom="Prévu">{decimal(vote.centimes)}&nbsp;€</Paire>
                <Paire nom="Réalisé">{decimal(execute.centimes)}&nbsp;€ ({execute.libelle})</Paire>
                <Paire nom="Écart">{e.euros}, {e.taux}</Paire>
              </dl>
            </li>
          );
        })}
      </ol>
    </article>
  );
}


function EvolutionPluriannuelle({ comptes }: { comptes: DocumentFinancier[] }) {
  const ofgl = comptes
    .filter((d) => d.type_document === "agregat_ofgl" && d.perimetre === "budget_principal")
    .sort((a, b) => a.exercice - b.exercice);
  if (ofgl.length < 2) return null;

  const serie = ofgl.map((d) => {
    const pts = equilibres(d);
    const fonct = pts.find((p) => p.r.section === "fonctionnement");
    const inv = pts.find((p) => p.r.section === "investissement");
    const depFonct = fonct ? BigInt(fonct.b) : BigInt(0);
    const depInv = inv ? BigInt(inv.b) : BigInt(0);
    const recFonct = fonct ? BigInt(fonct.a) : BigInt(0);
    return {
      exercice: d.exercice,
      depTotal: depFonct + depInv,
      depFonct,
      depInv,
      recFonct,
    };
  });
  const maxDep = Math.max(1, ...serie.map((s) => Number(s.depTotal)));

  return (
    <article className="carte carte-corps mb-6">
      <h4 className="text-[clamp(20px,1.8vw,24px)] tracking-[-0.02em]">
        Évolution des dépenses ({serie[0].exercice}–{serie[serie.length - 1].exercice})
      </h4>
      <p className="meta mt-1 mb-6">
        Budget principal, comptes exécutés OFGL ({serie.length} exercices).
      </p>
      <ul className="postes filets">
        {serie.map((s) => (
          <li key={s.exercice}>
            <div>
              <p className="font-medium">{s.exercice}</p>
              <p className="meta">
                Fonct. {decimal(String(s.depFonct))}&nbsp;€ · Invest. {decimal(String(s.depInv))}&nbsp;€
              </p>
            </div>
            <span className="valeur chiffre font-medium">{decimal(String(s.depTotal))}&nbsp;€</span>
            <Barre valeur={String(s.depTotal)} max={maxDep} couleur="var(--accent)" />
          </li>
        ))}
      </ul>
    </article>
  );
}


function SectionFiscalite({ taux }: { taux: FiscaliteLocale[] }) {
  if (!taux.length) return null;
  const dernier = taux[0];
  const fmt = (v: number | null) => (v === null ? "—" : `${v.toFixed(2).replace(".", ",")} %`);
  return (
    <article className="carte carte-corps wrap-anywhere mt-8">
      <h4 className="text-[clamp(20px,1.8vw,24px)] tracking-[-0.02em]">
        Fiscalité locale (DGFiP · REI)
      </h4>
      <p className="meta mt-1 mb-6">
        Taux globaux appliqués sur la commune ({taux[taux.length - 1].exercice}–{dernier.exercice}).
      </p>
      <table className="w-full text-left text-[15px]">
        <thead className="meta">
          <tr>
            <th className="py-2 font-medium">Année</th>
            <th className="py-2 text-right font-medium">Taxe foncière (bâti)</th>
            <th className="py-2 text-right font-medium">Foncier non bâti</th>
            <th className="py-2 text-right font-medium">Habitation (rés. sec.)</th>
          </tr>
        </thead>
        <tbody>
          {taux.map((t) => (
            <tr key={t.id} className="border-t">
              <td className="py-2.5 font-medium">{t.exercice}</td>
              <td className="chiffre py-2.5 text-right">{fmt(t.taux_tfb)}</td>
              <td className="chiffre py-2.5 text-right">{fmt(t.taux_tfnb)}</td>
              <td className="chiffre py-2.5 text-right">{fmt(t.taux_th)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {dernier.source_url && (
        <p className="meta mt-4">
          Source : <a href={dernier.source_url} className="text-accent underline underline-offset-4">Fiscalité locale des particuliers (data.economie.gouv.fr)</a>
        </p>
      )}
    </article>
  );
}

function SectionMarches({ marches }: { marches: MarchePublic[] }) {
  if (!marches.length) return null;
  const total = marches.reduce((acc, m) => acc + BigInt(m.centimes), BigInt(0));
  const parDomaine = new Map<string, { total: bigint; nb: number }>();
  for (const m of marches) {
    const cur = parDomaine.get(m.domaine) ?? { total: BigInt(0), nb: 0 };
    cur.total += BigInt(m.centimes);
    cur.nb += 1;
    parDomaine.set(m.domaine, cur);
  }
  const domaines = [...parDomaine.entries()]
    .sort((a, b) => (a[1].total < b[1].total ? 1 : a[1].total > b[1].total ? -1 : 0));
  const maxDomaine = Math.max(1, ...domaines.map(([, v]) => Number(v.total)));
  const sourceUrl = marches[0]?.source_url;

  return (
    <article className="carte wrap-anywhere mt-8">
      <div className="carte-corps">
        <h4 className="text-[clamp(20px,1.8vw,24px)] tracking-[-0.02em]">
          Marchés publics attribués (DECP)
        </h4>
        <p className="meta mt-1 mb-6">
          {marches.length} contrats déclarés · Total {decimal(String(total))}&nbsp;€ · Catégorisés par domaine
        </p>
        <p className="font-medium">Répartition par domaine</p>
        <ul className="postes filets mt-2">
          {domaines.map(([domaine, { total: t, nb }]) => (
            <li key={domaine}>
              <div>
                <p className="capitalize">{domaine}</p>
                <p className="meta">{nb} {nb > 1 ? "contrats" : "contrat"}</p>
              </div>
              <span className="valeur chiffre font-medium">{decimal(String(t))}&nbsp;€</span>
              <Barre valeur={String(t)} max={maxDomaine} couleur="var(--accent)" />
            </li>
          ))}
        </ul>
      </div>
      <div className="px-5 md:px-8">
        <Tiroir titre={`Voir les ${marches.length} marchés publics`}>
          <table className="w-full text-left text-[15px]">
            <thead className="meta">
              <tr>
                <th className="py-2 font-medium">Objet et domaine</th>
                <th className="py-2 text-right font-medium">Montant</th>
              </tr>
            </thead>
            <tbody>
              {marches.map((m) => (
                <tr key={m.id} className="border-t align-top">
                  <td className="py-3 pr-4">
                    <p>{m.objet}</p>
                    <p className="meta">
                      <span className="capitalize">{m.domaine}</span>
                      {m.date_notification ? ` · Notifié le ${m.date_notification}` : ""}
                      {m.titulaire ? ` · ${m.titulaire}` : ""}
                    </p>
                  </td>
                  <td className="chiffre py-3 text-right">{decimal(m.centimes)}&nbsp;€</td>
                </tr>
              ))}
            </tbody>
          </table>
          {sourceUrl && (
            <p className="meta mt-4 pb-4">
              Source : <a href={sourceUrl} className="text-accent underline underline-offset-4">Données essentielles de la commande publique (data.economie.gouv.fr)</a>
            </p>
          )}
        </Tiroir>
      </div>
    </article>
  );
}

export function Finances({
  code,
  exercice,
}: {
  code: string;
  exercice?: number;
}) {
  const documents = finances(code).filter(
    (d) => !exercice || d.exercice === exercice,
  );
  const marches = marchesPublics(code);
  const taux = fiscaliteLocale(code);
  const ids = [...new Set(documents.map((d) => d.organisme_id))];
  const items = ids.map((id) => {
    const docs = documents.filter((d) => d.organisme_id === id);
    const comptes = docs
      .filter((d) => d.nature === "execute_comptable")
      .sort((a, b) => b.exercice - a.exercice || a.type_document.localeCompare(b.type_document));
    const budgets = docs.filter((d) => d.nature === "previsionnel_vote");
    const annees = [...new Set(docs.map((d) => d.exercice))].sort((a, b) => b - a);
    const sansBudget = annees.filter((an) => !budgets.some((b) => b.exercice === an));
    return {
      id,
      nom: documents.every(
        (d) => d.organisme_id === id || docs[0].categorie !== d.categorie,
      )
        ? (titres[docs[0].categorie] ?? docs[0].nom)
        : docs[0].nom,
      contenu: (
        <>
          <h3>Comptes exécutés</h3>
          <EvolutionPluriannuelle comptes={comptes} />
          {comptes.map((d) => <Document key={d.id} d={d} />)}
          {!comptes.length && <p className="text-ink-2">Aucun compte exécuté importé.</p>}
          <h3 className="pt-6">Budgets votés</h3>
          {annees.flatMap((an) => budgets.filter((b) => b.exercice === an)).map((b) => {
            const couples = comptes
              .map((c) => ({ c, lignes: rapprocher(b, c) }))
              .filter((p) => p.lignes.length);
            return (
              <div key={b.id} className="space-y-6">
                <Document d={b} />
                {!couples.length && <p className="text-ink-2">Aucun poste comparable attesté pour ce budget.</p>}
                {couples.map(({ c, lignes }) => <Comparaison key={c.id} budget={b} compte={c} lignes={lignes} />)}
              </div>
            );
          })}
          {sansBudget.length > 0 && (
            <p className="text-ink-2">
              Aucun budget voté n’a été importé au format structuré TotEM pour {new Intl.ListFormat("fr").format(sansBudget.map(String))}.
            </p>
          )}
        </>
      ),
    };
  });
  items.sort(
    (a, b) =>
      Number(b.nom.startsWith("Commune")) - Number(a.nom.startsWith("Commune")),
  );
  return (
    <section id="finances" className="section">
      <header className="titre-section">
        <h2>Finances publiques</h2>
        <Link href="/sources" className="lien">
          Comprendre les sources<ArrowRight size={16} aria-hidden="true" />
        </Link>
      </header>
      {items.length ? (
        <>
          <Organismes items={items} />
          <SectionFiscalite taux={taux} />
          <SectionMarches marches={marches} />
        </>
      ) : (
        <p className="text-ink-2">
          {exercice
            ? `Aucun budget structuré ni compte exécuté importé pour ${exercice}.`
            : "Aucun budget structuré ni compte exécuté importé."}
        </p>
      )}
    </section>
  );
}

function Vue({ d }: { d: DocumentFinancier }) {
  const balance =
    d.nature === "execute_comptable" && d.type_document === "balance_comptable";
  const points = equilibres(d);
  if (points.length) {
    const f = points.find((p) => p.r.section === "fonctionnement");
    const totauxIds = new Set(points.flatMap((p) => [p.r.id, p.dep.id]));
    const repartition = d.lignes
      .filter((l) => l.sens === "depense" && !totauxIds.has(l.id) && BigInt(l.centimes) > BigInt(0))
      .sort((a, b) => (BigInt(a.centimes) < BigInt(b.centimes) ? 1 : BigInt(a.centimes) > BigInt(b.centimes) ? -1 : 0));
    const totalDepenses = points.reduce((acc, p) => acc + BigInt(p.dep.centimes), BigInt(0));
    const maxRepartition = Math.max(1, ...repartition.map((l) => Math.abs(Number(l.centimes))));
    return (
      <>
        <div className="document-vue document-vue--double">
          <div>
            <dl className="chiffres">
              {points.flatMap((p) => [p.r, p.dep]).map((l) => (
                <div key={l.id} style={{ "--teinte": teinte(l) } as React.CSSProperties}>
                  <dt>{l.libelle}</dt>
                  <dd className="chiffre">{decimal(l.centimes)}&nbsp;€</dd>
                </div>
              ))}
            </dl>
            {f && (
              <p className="mt-8 border-t pt-5">
                <span className="text-ink-2">Fonctionnement, recettes moins dépenses</span>
                <strong className="chiffre mt-1 block text-[clamp(28px,2.8vw,38px)] leading-tight font-medium tracking-[-0.03em]">
                  {decimal(String(BigInt(f.a) - BigInt(f.b)))}&nbsp;€
                </strong>
              </p>
            )}
          </div>
          <Graphique mode="equilibre" points={points.map(({ nom, detail, a, b }) => ({ nom, detail, a, b }))} />
        </div>
        {repartition.length > 0 && (
          <div className="mt-8 border-t pt-6">
            <p className="font-medium">Répartition des dépenses par nature</p>
            <p className="meta mt-1">
              Ventilation comptable OFGL (fonctionnement et investissement). Les postes par politique publique (écoles, sport, voirie…) ne figurent pas dans cette source.
            </p>
            <ul className="postes filets mt-3">
              {repartition.map((l) => {
                const part = totalDepenses > BigInt(0)
                  ? Number((BigInt(l.centimes) * BigInt(1000) + totalDepenses / BigInt(2)) / totalDepenses) / 10
                  : null;
                return (
                  <li key={l.id}>
                    <div>
                      <p>{l.libelle}</p>
                      <p className="meta">
                        {l.section === "fonctionnement" ? "Fonctionnement" : "Investissement"}
                        {part !== null ? ` · ${part.toFixed(1).replace(".", ",")} % des dépenses` : ""}
                      </p>
                    </div>
                    <span className="valeur chiffre font-medium">{decimal(l.centimes)}&nbsp;€</span>
                    <Barre valeur={l.centimes} max={maxRepartition} couleur={teinte(l)} />
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </>
    );
  }

  const taille = (l: Ligne) => { const c = BigInt(l.centimes); return c < BigInt(0) ? -c : c; };
  const lignes = balance
    ? [...d.lignes].sort((a, b) => (taille(a) < taille(b) ? 1 : taille(a) > taille(b) ? -1 : 0)).slice(0, 6)
    : d.lignes.slice(0, 4);
  const max = Math.max(1, ...lignes.map((l) => Math.abs(Number(l.centimes))));
  return (
    <>
      <p className="font-medium">{balance ? `Les ${lignes.length} plus gros postes` : "Premiers postes importés"}</p>
      <ul className="postes filets mt-2">
        {lignes.map((l) => (
          <li key={l.id}>
            <div>
              <p>{l.libelle}</p>
              <p className="meta">{categorie(l)}</p>
            </div>
            <span className="valeur chiffre font-medium">{decimal(l.centimes)}&nbsp;€</span>
            <Barre valeur={l.centimes} max={max} couleur={teinte(l)} />
          </li>
        ))}
      </ul>
    </>
  );
}
