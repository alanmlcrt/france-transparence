import { SyntheseVotes } from "@/components/synthese-votes";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronDown, ExternalLink } from "lucide-react";
import { Etat, Tag } from "@/components/dub";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { dateLongue, montantAvecUnite, titrePropre } from "@/lib/format";
import { ACCENT_ETAT, etatLecture, LIBELLES_ETAT } from "@/lib/etat-lecture";
import { alertesDe, decisionsFinancieres, montantsDe, piecesCiteesDe, pointsOrdreJourDe, reunion, syntheseDe } from "@/lib/reunions";

// Explique la nature d'un montant sans alourdir la fiche : seules les valeurs
// qu'on est sûr de comprendre y figurent (voir AGENTS.md, invariant 9 — zéro
// approximation). Une valeur absente de ce dictionnaire s'affiche sans bulle,
// plutôt que de deviner un sens qu'on ne peut pas garantir.
const NATURE_EXPLIQUEE: Record<string, string> = {
  "Dépense": "Une somme que la collectivité verse.",
  "Recette": "Une somme que la collectivité perçoit.",
  "Subvention": "Une aide financière versée par la collectivité à un tiers.",
  "Financement par un tiers": "Une somme versée à la collectivité par un partenaire extérieur.",
  "Recette abandonnée": "Une somme que la collectivité renonce à percevoir.",
  "Garantie d'emprunt": "La collectivité se porte caution d'un emprunt contracté par un tiers : elle ne paie que si l'emprunteur fait défaut.",
  "Autorisation de programme": "Le plafond d'une dépense d'investissement étalée sur plusieurs années ; les crédits sont ouverts année par année.",
  "Plafond voté": "Le montant maximal que le conseil autorise pour une dépense encore à chiffrer ; la dépense réelle peut être inférieure.",
};

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = securise(() => reunion(Number(id)));
  return { title: r ? titrePropre(r.titre).slice(0, 60) : "Réunion" };
}

export default async function PageReunion({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n)) notFound();
  const r = securise(() => reunion(n));
  if (!r) notFound();

  const montants = securise(() => montantsDe(n)) ?? [];
  const pieces = securise(() => piecesCiteesDe(n)) ?? [];
  const alertes = securise(() => alertesDe(n)) ?? [];
  const points = securise(() => pointsOrdreJourDe(n)) ?? [];
  const synthese = securise(() => syntheseDe(n));
  const impactsFinanciers = decisionsFinancieres(r, montants);
  // Un montant n'est « masqué » que s'il a été examiné puis écarté — son
  // explication en est la trace. Les candidats bruts jamais relus ne sont pas
  // masqués, ils sont inconnus : les compter reviendrait à annoncer un tri qui
  // n'a pas eu lieu.
  const examines = montants.filter((m) => m.explication !== null && m.explication !== "");
  const nNonVerifies = examines.length - impactsFinanciers.length;
  // Distinct de `r.analysee` (qui pilote le badge et le filtre, et exige
  // quelque chose à AFFICHER : un résumé ou une dépense actée). Ici on demande
  // juste si un agent a réellement ouvert le PDF, ce que `statutLecture` dit
  // sans détour. Sans cette distinction, une délibération aux montants tous
  // écartés (SIRET, bornes de tableau) affichait « aucun agent ne l'a encore
  // examiné » alors que 21 montants avaient été lus et triés à raison.
  const lu = r.statutLecture === "lu";

  const etat = etatLecture(r);
  const nDecisions = synthese?.nombreDecisions ?? points.filter((p) => p.decision).length;

  return (
    <div className="page">
      <Link href={`/collectivites/${r.insee}`} className="lien"><ArrowLeft size={16} aria-hidden="true" />{r.commune ?? r.insee}</Link>

      <header className="mt-4">
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          <Tag accent={ACCENT_ETAT[etat]}>{LIBELLES_ETAT[etat]}</Tag>
          {r.tags.filter((tag) => tag.categorie === "type").slice(0, 1).map((tag) => <Tag key={tag.libelle} accent="neutral">{tag.libelle}</Tag>)}
        </div>
        <h1 className="mt-4 max-w-[22ch] text-[clamp(32px,4vw,48px)]">{titrePropre(r.titre)}</h1>
        {r.dateSeance || r.numero ? (
          <p className="mt-4 text-ink-2">
            {[r.dateSeance ? `Séance du ${dateLongue(r.dateSeance)}` : null, r.numero ? `n° ${r.numero}` : null].filter(Boolean).join(", ")}
          </p>
        ) : null}
        <div className="mt-8 flex flex-wrap gap-3">
          {/* Pas encore archivé ne veut pas dire introuvable : l'adresse d'origine
              est connue dès la collecte, autant y mener. */}
          {r.aPdf ? <a href={`/reunions/${r.id}/pdf`} target="_blank" rel="noopener" className="btn btn--primaire">Ouvrir le PDF officiel</a>
            : r.pdfUrl ? <a href={r.pdfUrl} target="_blank" rel="noopener noreferrer" className="btn btn--primaire">Ouvrir le PDF d’origine<ExternalLink size={16} aria-hidden="true" /></a>
              : <p className="text-doux">Aucune source enregistrée</p>}
          {impactsFinanciers.length > 0 && <a className="btn btn--secondaire" href="#montants">Voir les décisions financières</a>}
        </div>
      </header>

      {synthese?.resume ? (
        <dl className="faits mt-12" aria-label="Synthèse">
          <Fait valeur={synthese.nombrePresents} libelle="Élus présents" />
          <Fait valeur={nDecisions} libelle="Décisions repérées" />
          <Fait valeur={impactsFinanciers.length} libelle="Décisions financières" />
          <Fait valeur={pieces.length} libelle="Pièces citées" />
        </dl>
      ) : (
        /* `lu` sans résumé n'existe plus : analyse.py refuse de l'écrire et
           base.py rend à la lecture ceux d'avant (invariant 6). */
        <div className="mt-12">
          <Etat
            genre="alerte"
            titre="Ce document n’a pas encore été lu"
            detail={`${r.aPdf ? "Son PDF est archivé" : "Son PDF n’est pas encore téléchargé"}, mais aucun agent ne l’a lu. Aucune décision, aucun montant et aucun ordre du jour ne sont donc affirmés ici.`}
          />
        </div>
      )}

      <div className="mt-12 grid gap-12 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-16">
        <div className="min-w-0 space-y-16">
          {synthese?.resume ? (
            <section aria-labelledby="resume-seance">
              <h2 id="resume-seance">Résumé de la séance</h2>
              <div className="mt-5 max-w-[68ch] space-y-4 text-[18px] leading-relaxed text-ink-2">
                {synthese.resume.split("\n\n").map((paragraphe, i) => <p key={i}>{paragraphe}</p>)}
              </div>
            </section>
          ) : null}

          {alertes.length > 0 ? <Etat genre="alerte" titre="Un passage contenant probablement des données personnelles a été écarté" detail="Son contenu n’est ni résumé ni affiché dans le dashboard." /> : null}

          {/* Sans montant acté, cette section ne dirait que pourquoi elle est vide :
              le résumé et les faits le disent déjà, plus haut et mieux. */}
          {impactsFinanciers.length ? (
            <section aria-labelledby="montants">
              <h2 id="montants">Décisions financières{r.dateSeance ? ` ${r.dateSeance.slice(0, 4)}` : ""}</h2>
              <div className="carte mt-6"><SyntheseVotes votes={impactsFinanciers} /></div>
              <details className="pli mt-3">
                <summary><span>Comment ces décisions sont retenues</span><ChevronDown size={18} aria-hidden="true" /></summary>
                <div className="max-w-[68ch] space-y-3 pb-5 text-ink-2">
                  <p>Un montant n’apparaît que si le même point contient une décision financière et un résultat de vote explicites. Un chiffre seulement cité dans le débat (estimation, historique, part d’un tiers) n’y figure jamais.</p>
                  <p>Ces montants ne s’additionnent pas : une garantie d’emprunt, une autorisation de programme ou un plafond voté engagent la collectivité sans être une dépense.</p>
                  {lu && nNonVerifies ? <p>{nNonVerifies} occurrence{nNonVerifies > 1 ? "s ont" : " a"} été masquée{nNonVerifies > 1 ? "s" : ""} : montant non décidé par un vote explicite, preuve insuffisante, répétition ou arrondi remplacé par le montant final.</p> : null}
                </div>
              </details>
              <div className="carte filets">{impactsFinanciers.map((m, i) => (
                <article id={`vote-${i}`} key={`${m.valeur}-${m.pointOrdreJour}-${i}`} className="carte-corps scroll-mt-24 target:bg-accent/5">
                  <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
                    <p className="chiffre text-[32px] leading-tight font-medium tracking-[-0.03em]">{montantAvecUnite(m.valeur, m.suffixe)}</p>
                    {NATURE_EXPLIQUEE[m.nature] ? (
                      <Tooltip>
                        <TooltipTrigger className="min-h-11 cursor-help font-medium text-ink-2 underline decoration-dotted underline-offset-4">{m.nature}</TooltipTrigger>
                        <TooltipContent>{NATURE_EXPLIQUEE[m.nature]}</TooltipContent>
                      </Tooltip>
                    ) : <span className="font-medium text-ink-2">{m.nature}</span>}
                  </div>
                  {m.pointOrdreJour ? <h3 className="mt-3 text-[18px] leading-snug tracking-[-0.01em]">{m.pointOrdreJour}</h3> : null}
                  {m.explication ? <p className="mt-2 max-w-[68ch] text-ink-2">{m.explication}</p> : null}
                  <blockquote className="mt-4 max-w-[68ch] border-l-2 border-l-accent pl-4 text-[15px] text-ink">{m.phrase}</blockquote>
                  <a href={`/reunions/${r.id}/pdf`} target="_blank" rel="noopener" className="lien mt-2">Vérifier dans le PDF</a>
                </article>
              ))}</div>
            </section>
          ) : null}

          <section aria-labelledby="points-importants">
            <div className="titre-section">
              <h2 id="points-importants">Ordre du jour</h2>
              {points.length ? <p className="text-ink-2">{points.length} point{points.length > 1 ? "s" : ""}</p> : null}
            </div>
            {synthese?.voteGlobal ? <p className="mb-4 text-ink-2"><span className="font-medium text-ink">Résultat du vote : </span>{synthese.voteGlobal}</p> : null}
            {points.length ? (
              <ol className="filets border-y">
                {points.map((point) => (
                  <li key={point.ordre} className="grid grid-cols-[28px_minmax(0,1fr)] gap-x-3 py-5">
                    <span className="tabular-nums text-doux">{point.ordre}</span>
                    <div>
                      <h3 className="text-[18px] leading-snug tracking-[-0.01em]">{point.titre}</h3>
                      {point.decision ? <p className="mt-2 max-w-[68ch] text-ink-2">{point.decision}</p> : null}
                      {point.resultat_vote ? <p className="mt-2 text-[15px] font-medium text-vert">Vote : {point.resultat_vote}</p> : null}
                      {point.est_budget ? <p className="meta mt-1">Point budgétaire</p> : null}
                    </div>
                  </li>
                ))}
              </ol>
            ) : <p className="text-ink-2">{lu ? "Ce document ne se découpe pas en points d’ordre du jour : c’est une pièce unique, pas un procès-verbal de séance." : "Les points apparaîtront quand un agent aura lu le PDF."}</p>}
          </section>
        </div>

        <aside className="space-y-10 lg:sticky lg:top-24 lg:self-start">
          <section aria-labelledby="informations">
            <h2 id="informations">Origine de l’acte</h2>
            <dl className="paires mt-5 border-y">
              <Ligne libelle="Type" valeur={r.tags.find((t) => t.categorie === "type")?.libelle ?? "Délibération"} />
              <Ligne libelle="Source" valeur={r.source === "portail" ? "Portail de délibérations" : "Site communal"} />
              <Ligne libelle="Service" valeur={r.service ?? "Non renseigné"} />
              <Ligne libelle="Direction" valeur={r.direction ?? "Non renseignée"} />
              <Ligne libelle="Rapporteur·e" valeur={r.rapporteur ?? "Non renseigné·e"} />
            </dl>
          </section>
          <section aria-labelledby="pieces">
            <h2 id="pieces">Pièces citées</h2>
            {/* Une citation, pas une classification : du texte simple, la pastille
                est réservée aux attributs qu'on peut filtrer (dashboard/AGENTS.md). */}
            {pieces.length ? <>
              <p className="mt-2 text-[15px] text-ink-2">L’acte renvoie à ces documents. Rien n’indique ici s’ils sont publiés avec lui.</p>
              <ul className="filets mt-3 border-y text-[15px]">{pieces.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                  <span className="first-letter:uppercase">{p.nature}</span>
                  {p.statut !== "reperee" ? <span className="text-doux">{p.statut}</span> : null}
                </li>
              ))}</ul>
            </> : <p className="mt-2 text-[15px] text-ink-2">{lu ? "Aucune pièce citée repérée dans le texte." : "Le PDF n’a pas encore été lu."}</p>}
          </section>
        </aside>
      </div>
    </div>
  );
}

function Fait({ valeur, libelle }: { valeur: number | null; libelle: string }) {
  return (
    <div>
      <dt className="text-ink-2">{libelle}</dt>
      {valeur === null ? <dd className="vide">Non renseigné</dd> : <dd>{valeur}</dd>}
    </div>
  );
}

function Ligne({ libelle, valeur }: { libelle: string; valeur: string }) {
  return <div><dt>{libelle}</dt><dd>{valeur}</dd></div>;
}

function securise<T>(fn: () => T): T | null { try { return fn(); } catch { return null; } }
