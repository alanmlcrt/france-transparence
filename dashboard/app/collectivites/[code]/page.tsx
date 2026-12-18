import { SyntheseVotes } from "@/components/synthese-votes";
import { dateLongue, titrePropre } from "@/lib/format";
import { decisionsFinancieres, montantsDe, syntheseDe } from "@/lib/reunions";
import { Finances } from "@/components/finances";
import { finances } from "@/lib/finances";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Jauge, Tag } from "@/components/dub";
import { TableauReunions } from "@/components/reunions-table";
import { codeCollectiviteValide, communeMoissonnee, epciDeLaCommune, progressionLecture, resteATelecharger, reunions, type Rattachement } from "@/lib/reunions";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const collectivite = securise(() => communeMoissonnee(code));
  return { title: collectivite?.commune ?? `Collectivité ${code}` };
}

export default async function PageCollectivite({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ exercice?: string; vue?: string }> }) {
  const { code } = await params;
  if (!codeCollectiviteValide(code)) notFound();
  const collectivite = securise(() => communeMoissonnee(code));
  if (!collectivite) notFound();
  const tous = securise(() => reunions(code, -1)) ?? [];
  // Un exercice se lit sur les documents financiers et, pour les actes, sur
  // l'année de la séance : un acte non daté ne se range dans aucun exercice.
  const exercices = [...new Set([
    ...(securise(() => finances(code)) ?? []).map((d) => d.exercice),
    ...tous.flatMap((r) => (r.dateSeance ? [Number(r.dateSeance.slice(0, 4))] : [])),
  ])].sort((a, b) => b - a);
  const paramsVue = await searchParams;
  const vues = { conseil: "Séances", votes: "Votes", comptes: "Comptes" };
  const vue = paramsVue.vue === "votes" || paramsVue.vue === "comptes" ? paramsVue.vue : "conseil";
  const lien = (nom: string, an?: number) =>
    `/collectivites/${code}?vue=${nom}${an ? "&exercice=" + an : ""}`;
  const demande = Number(paramsVue.exercice);
  const exercice = exercices.includes(demande) ? demande : undefined;
  const liste = exercice ? tous.filter((r) => r.dateSeance?.startsWith(String(exercice))) : tous;
  const analyses = liste.filter(r => r.analysee && r.aPdf);
  const recent = vue === "conseil" ? analyses.find(r => r.resumee) : undefined;
  const resume = recent && syntheseDe(recent.id)?.resume;
  const votes = vue === "votes" ? analyses.filter(r => r.nMontantsSurs > 0) : [];
  const compte = exercice
    ? { nLues: liste.filter((r) => r.analysee).length, nArchivees: liste.filter((r) => r.aPdf).length, nReunions: liste.length }
    : collectivite;
  const progression = progressionLecture(compte);
  const aTelecharger = resteATelecharger(compte);
  const epci = collectivite.type === "epci";
  const rattachement = epci ? null : securise(() => epciDeLaCommune(code));

  return (
    <div className="page">
      <Link href="/collectivites" className="lien"><ArrowLeft size={16} aria-hidden="true" />Toutes les collectivités</Link>
      <header className="mt-4 grid gap-10 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-end lg:gap-16">
        <div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <Tag accent={epci ? "neutral" : "blue"}>{epci ? "Intercommunalité" : "Commune"}</Tag>
            {collectivite.suivie ? <Tag accent="green">Suivie</Tag> : null}
          </div>
          <h1 className="mt-3">{collectivite.commune ?? collectivite.insee}</h1>
          <p className="meta mt-3">{epci ? "SIREN" : "Code INSEE"} {collectivite.insee}</p>
        </div>
        <div>
          <p className="mb-3 flex items-baseline justify-between gap-4">
            <span className="text-ink-2">{compte.nArchivees ? `${compte.nLues} lus sur ${compte.nArchivees} PDF archivés` : "Aucun PDF archivé"}{exercice ? ` en ${exercice}` : ""}</span>
            {compte.nArchivees ? <span className="chiffre text-[28px] leading-none font-medium tracking-[-0.03em]">{progression} %</span> : null}
          </p>
          {compte.nArchivees ? <Jauge valeur={progression} /> : null}
          {aTelecharger > 0 ? (
            <p className="mt-2.5 text-[14px] text-ink-2">
              <span className="chiffre font-medium text-ink">{aTelecharger}</span> PDF à télécharger sur <span className="chiffre">{compte.nReunions}</span> acte{compte.nReunions > 1 ? "s" : ""} référencé{compte.nReunions > 1 ? "s" : ""}{exercice ? ` en ${exercice}` : ""}
            </p>
          ) : null}
        </div>
      </header>

      <nav aria-label="Dans cette fiche" className="mt-8 flex flex-wrap gap-x-5 border-b">
        {Object.entries(vues).map(([id, label]) => (
          <Link key={id} href={lien(id, exercice)} scroll={false}
            aria-current={vue === id ? "page" : undefined}
            className="inline-flex min-h-12 items-center border-b-2 border-transparent font-medium text-ink-2 hover:text-accent aria-[current=page]:border-accent aria-[current=page]:text-accent">
            {label}
          </Link>
        ))}
      </nav>
      {exercices.length > 0 && (
        <nav aria-label="Année" className="segments mt-5 max-w-full flex-wrap">
          {[undefined, ...exercices].map(an => (
            <Link key={an ?? "tout"} href={lien(vue, an)} scroll={false} aria-current={an === exercice ? "page" : undefined}>{an ?? "Toutes"}</Link>
          ))}
        </nav>
      )}

      {vue === "comptes" ? <>
        <p className="mt-6 text-ink-2">Les comptes retracent les opérations enregistrées sur l’année. <Link className="lien" href={lien("votes", exercice)}>Voir les votes du conseil</Link></p>
        <Finances code={code} exercice={exercice} />
      </> : vue === "votes" ? (
        <section className="section">
          <h2>Montants votés</h2>
          <p className="mt-3 text-ink-2">Un vote ne prouve pas un paiement. Chaque montant renvoie au document qui le justifie.</p>
          {!votes.length && <p className="mt-6">Aucun montant vérifié dans les actes analysés pour cette période.</p>}
          {votes.map(r => (
            <article key={r.id} className="carte mt-6 overflow-hidden">
              <header className="border-b p-5">
                <h3>{r.dateSeance ? dateLongue(r.dateSeance) : "Séance non datée"}</h3>
                <Link className="lien" href={`/reunions/${r.id}/pdf`}>Ouvrir le PDF</Link>
              </header>
              <SyntheseVotes votes={decisionsFinancieres(r, montantsDe(r.id))} base={`/reunions/${r.id}`} />
            </article>
          ))}
          <Link className="lien mt-6" href={lien("comptes", exercice)}>Consulter les comptes annuels</Link>
        </section>
      ) : <>
      {recent && resume && (
        <aside className="carte mt-6 p-5 md:p-8">
          <h2>Dernier résumé disponible</h2>
          <p className="meta mt-2">{recent.dateSeance ? dateLongue(recent.dateSeance) : "Séance non datée"} · {titrePropre(recent.titre)}</p>
          <p className="mt-4 max-w-prose line-clamp-4">{resume}</p>
          <Link className="lien mt-4" href={`/reunions/${recent.id}`}>Lire le compte rendu et les votes</Link>
        </aside>
      )}
      <section className="section" aria-labelledby="documents-collectivite">
        <div className="titre-section">
          <h2 id="documents-collectivite">Toutes les séances</h2>
          <p className="text-ink-2">{liste.length} acte{liste.length > 1 ? "s" : ""}{exercice ? ` en ${exercice}` : ""}</p>
        </div>
        <TableauReunions liste={liste} afficherVille={false} />
      </section>
      </>}
      {rattachement ? <LigneEpci rattachement={rattachement} /> : null}
    </div>
  );
}

/** Passerelle vers l'agglo dont depend la commune : ce qu'elle decide n'apparait
 *  dans aucun de ces documents, alors que ca engage les memes habitants. */
function LigneEpci({ rattachement }: { rattachement: Rattachement }) {
  return (
    <p className="mt-8 border-y py-4 text-ink-2">
      Membre de{" "}
      {rattachement.connue
        ? <Link href={`/collectivites/${rattachement.siren}`} className="font-medium text-accent underline underline-offset-4">{rattachement.nom}</Link>
        : <span className="font-medium text-ink">{rattachement.nom}</span>}
      {rattachement.connue
        ? ", qui vote les transports, les déchets, l’eau et la voirie."
        : ". Les délibérations de cette intercommunalité ne sont pas encore dans la base."}
    </p>
  );
}

function securise<T>(fn: () => T): T | null {
  try { return fn(); } catch { return null; }
}
