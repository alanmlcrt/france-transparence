import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { BarresEquilibre } from "@/components/barres";
import { siBaseAbsente } from "@/components/base-absente";
import { Jauge, Tag } from "@/components/dub";
import { TableauReunions } from "@/components/reunions-table";
import { equilibres } from "@/lib/equilibres";
import { finances } from "@/lib/finances";
import { dateLongue, montantAvecUnite, nombre } from "@/lib/format";
import {
  communesMoissonnees, decisionsFinancieres, montantsDe, progressionLecture, resteATelecharger, reunions, statistiques,
  type CommuneMoissonnee,
} from "@/lib/reunions";

export const dynamic = "force-dynamic";

const pluriel = (v: number, un: string, plusieurs: string) => `${nombre(v)} ${v > 1 ? plusieurs : un}`;

export default function Accueil() {
  try {
    const stats = statistiques();
    const villes = communesMoissonnees();
    const toutes = reunions(undefined, -1);
    // La séance lue la plus récente qui porte au moins une décision chiffrée.
    const acte = toutes.find((r) => r.aPdf && r.analysee && r.nMontantsSurs > 0);
    const decisions = acte ? decisionsFinancieres(acte, montantsDe(acte.id)) : [];
    const couverture = villes.length === 1
      ? villes[0].commune ?? villes[0].insee
      : pluriel(stats.collectivites, "collectivité", "collectivités");

    return (
      <>
        <section className="hero">
          <div className="entree">
            <div>
              <h1>Les délibérations de votre commune, preuve à l’appui</h1>
              <p className="lead mt-6">
                La base couvre {couverture} : {pluriel(stats.reunions, "acte collecté", "actes collectés")}, {pluriel(stats.lues, "lu et résumé", "lus et résumés")}.
              </p>
            </div>
            <form action="/reunions" method="get" role="search" className="mt-8 flex flex-col gap-3 sm:flex-row">
              <label className="recherche">
                <Search size={18} aria-hidden="true" />
                <span className="sr-only">Objet, service ou mot du résumé</span>
                <input name="q" type="search" placeholder="Subvention, voirie, école…" />
              </label>
              <button type="submit" className="btn btn--primaire">Rechercher un acte</button>
            </form>
          </div>

          {acte && decisions.length ? (
            <section className="carte overflow-hidden" aria-labelledby="dernieres-decisions">
              <div className="border-b px-6 py-5">
                <h2 id="dernieres-decisions">Dernières décisions financières</h2>
                <p className="meta mt-1">{acte.commune ?? acte.insee}{acte.dateSeance ? `, séance du ${dateLongue(acte.dateSeance)}` : ""}</p>
              </div>
              <ul className="decisions">
                {decisions.slice(0, 4).map((m, i) => (
                  <li key={i}>
                    <Link href={`/reunions/${acte.id}#montants`}>
                      <strong className="chiffre">{montantAvecUnite(m.valeur, m.suffixe)}</strong>
                      <span className="meta">{m.nature}</span>
                      {m.pointOrdreJour ? <span className="col-span-2 line-clamp-2 text-[15px] leading-snug text-ink-2">{m.pointOrdreJour}</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap justify-between gap-x-6 border-t px-6 py-2">
                <Link href={`/reunions/${acte.id}#montants`} className="lien">Voir {decisions.length > 1 ? `les ${decisions.length} décisions` : "la décision"}<ArrowRight size={16} aria-hidden="true" /></Link>
                <a href={`/reunions/${acte.id}/pdf`} target="_blank" rel="noopener" className="lien">Ouvrir le PDF</a>
              </div>
            </section>
          ) : null}
        </section>

        <section className="section" aria-labelledby="collectivites">
          <div className="titre-section">
            <h2 id="collectivites">Collectivités suivies</h2>
            <Link href="/collectivites" className="lien">Voir toutes les collectivités<ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
          <div className="space-y-6">
            {villes.slice(0, 6).map((ville) => <CarteCollectivite key={ville.insee} ville={ville} />)}
          </div>
        </section>

        <section className="section pb-18 lg:pb-28" aria-labelledby="dernieres-reunions">
          <div className="titre-section">
            <h2 id="dernieres-reunions">Réunions récentes</h2>
            <Link href="/reunions" className="lien">Voir toutes les réunions<ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
          <TableauReunions liste={toutes.slice(0, 6)} />
        </section>
      </>
    );
  } catch (erreur) {
    return siBaseAbsente(erreur);
  }
}

function CarteCollectivite({ ville }: { ville: CommuneMoissonnee }) {
  const epci = ville.type === "epci";
  const progression = progressionLecture(ville);
  const aTelecharger = resteATelecharger(ville);
  const fiche = `/collectivites/${ville.insee}`;
  const documents = finances(ville.insee);
  // Le compte de la collectivité elle-même : jamais celui de son CCAS, dont
  // les montants ne se lisent pas à la même place.
  const compte = documents
    .filter((d) => d.categorie === ville.type && d.perimetre === "budget_principal" && equilibres(d).length)
    .sort((a, b) => b.exercice - a.exercice)[0];

  return (
    <article className={`carte carte-corps grid gap-10 ${compte ? "lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] lg:gap-16" : ""}`}>
      <div className="flex flex-col">
        <Tag accent={epci ? "neutral" : "blue"}>{epci ? "Intercommunalité" : "Commune"}</Tag>
        <h3 className="mt-3 text-[clamp(24px,2.4vw,30px)] leading-tight tracking-[-0.03em]">{ville.commune ?? ville.insee}</h3>
        <p className="meta mt-1">{epci ? "SIREN" : "Code INSEE"} {ville.insee}{ville.suivie ? ", suivie chaque semaine" : ""}</p>
        <div className="mt-8">
          <p className="mb-3 flex justify-between gap-4"><span className="text-ink-2">{ville.nArchivees ? `${ville.nLues} lus sur ${ville.nArchivees} PDF archivés` : "Aucun PDF archivé"}</span>{ville.nArchivees ? <span className="chiffre font-medium">{progression} %</span> : null}</p>
          {ville.nArchivees ? <Jauge valeur={progression} /> : null}
          {aTelecharger > 0 ? (
            <p className="mt-2.5 text-[14px] text-ink-2">
              <span className="chiffre font-medium text-ink">{aTelecharger}</span> PDF à télécharger sur <span className="chiffre">{ville.nReunions}</span> référencé{ville.nReunions > 1 ? "s" : ""}
            </p>
          ) : null}
        </div>
        <div className="mt-8 lg:mt-auto lg:pt-8">
          <Link href={fiche} className="btn btn--secondaire">Ouvrir la fiche</Link>
        </div>
      </div>
      {compte ? (
        <div>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6">
            <h4>Compte exécuté {compte.exercice}</h4>
            <Link href={`${fiche}?vue=comptes&exercice=${compte.exercice}#finances`} className="lien">Voir la source<ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
          <BarresEquilibre points={equilibres(compte)} />
        </div>
      ) : null}
    </article>
  );
}
