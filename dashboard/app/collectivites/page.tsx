import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { siBaseAbsente } from "@/components/base-absente";
import { Etat, Jauge, Tag } from "@/components/dub";
import { communesMoissonnees, progressionLecture, resteATelecharger, type CommuneMoissonnee, type TypeCollectivite } from "@/lib/reunions";

export const metadata = { title: "Collectivités" };
export const dynamic = "force-dynamic";

type Filtre = "toutes" | TypeCollectivite;

const LIBELLES: Record<Filtre, string> = {
  toutes: "Toutes",
  commune: "Communes",
  epci: "Intercommunalités",
};

export default async function Collectivites({
  searchParams,
}: {
  searchParams: Promise<{ [cle: string]: string | string[] | undefined }>;
}) {
  const demande = (await searchParams).type;
  const filtre: Filtre = demande === "commune" || demande === "epci" ? demande : "toutes";

  try {
    const toutes = communesMoissonnees();
    const compte: Record<Filtre, number> = {
      toutes: toutes.length,
      commune: toutes.filter((c) => c.type === "commune").length,
      epci: toutes.filter((c) => c.type === "epci").length,
    };
    const liste = filtre === "toutes" ? toutes : toutes.filter((c) => c.type === filtre);

    return (
      <div className="page">
        <header>
          <h1>Collectivités suivies</h1>
          <p className="lead mt-5">
            Une intercommunalité décide des transports, des déchets, de l’eau et de la voirie : ces votes ne passent pas par le conseil municipal.
          </p>
        </header>

        <nav aria-label="Filtrer par type de collectivité" className="segments mt-8">
          {(Object.keys(LIBELLES) as Filtre[]).map((cle) => (
            <Link
              key={cle}
              href={cle === "toutes" ? "/collectivites" : `/collectivites?type=${cle}`}
              aria-current={cle === filtre ? "page" : undefined}
              aria-label={`${LIBELLES[cle]} (${compte[cle]})`}
            >
              {LIBELLES[cle]}
              <span className="text-doux">{compte[cle]}</span>
            </Link>
          ))}
        </nav>

        <div className="mt-6">
          {liste.length ? (
            <div className="carte filets overflow-hidden">
              {liste.map((c) => <Ligne key={c.insee} collectivite={c} />)}
            </div>
          ) : (
            <Etat
              genre="vide"
              titre={filtre === "epci" ? "Aucune intercommunalité dans la base" : "Aucune commune dans la base"}
              detail="Lancez une moisson sur cette collectivité pour la voir apparaître ici."
              action={<Link href="/collectivites" className="lien">Voir toutes les collectivités</Link>}
            />
          )}
        </div>
      </div>
    );
  } catch (erreur) {
    return siBaseAbsente(erreur);
  }
}

function Ligne({ collectivite: c }: { collectivite: CommuneMoissonnee }) {
  const progression = progressionLecture(c);
  const aTelecharger = resteATelecharger(c);
  const epci = c.type === "epci";

  return (
    <Link
      href={`/collectivites/${c.insee}`}
      className="ligne-acte group carte-corps grid gap-6 md:grid-cols-[minmax(0,1fr)_110px_minmax(0,280px)_20px] md:items-center"
    >
      <div>
        <h2 className="text-[24px] leading-tight group-hover:text-accent">{c.commune ?? c.insee}</h2>
        <p className="meta mt-1">{epci ? "SIREN" : "Code INSEE"} {c.insee}</p>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
          <Tag accent={epci ? "neutral" : "blue"}>{epci ? "Intercommunalité" : "Commune"}</Tag>
          {c.suivie ? <Tag accent="green">Suivie</Tag> : null}
        </div>
      </div>
      <p className="text-ink-2"><span className="chiffre font-medium text-ink">{c.nReunions}</span> acte{c.nReunions > 1 ? "s" : ""}</p>
      <div>
        <p className="mb-2 flex justify-between gap-4 text-[15px]"><span className="text-ink-2">{c.nArchivees ? `${c.nLues} lus sur ${c.nArchivees} PDF` : "Aucun PDF archivé"}</span>{c.nArchivees ? <span className="chiffre font-medium">{progression} %</span> : null}</p>
        {c.nArchivees ? <Jauge valeur={progression} /> : null}
        {aTelecharger > 0 ? (
          <p className="mt-1.5 text-[13px] text-ink-2">
            <span className="chiffre font-medium text-ink">{aTelecharger}</span> PDF à télécharger
          </p>
        ) : null}
      </div>
      <ArrowRight size={20} aria-hidden="true" className="hidden text-doux group-hover:text-accent md:block" />
    </Link>
  );
}
