import { siBaseAbsente } from "@/components/base-absente";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { FormulaireFiltres } from "@/components/filtres-auto";
import { dateLongue } from "@/lib/format";
import { TableauReunions } from "@/components/reunions-table";
import { LIBELLES_ETAT, type EtatLecture } from "@/lib/etat-lecture";
import { communesMoissonnees, optionsTags, reunionsFiltrees, type FiltresReunions } from "@/lib/reunions";

export const metadata = { title: "Réunions" };
export const dynamic = "force-dynamic";

type Parametres = { q?: string; insee?: string; etat?: string; type?: string; theme?: string; signal?: string; du?: string; au?: string; page?: string };

/** Cent lignes par page : tout rendre d'un coup produisait 530 Ko de HTML, et
 *  couper à 500 sans le dire cachait le reste des résultats. */
const PAR_PAGE = 100;

export default async function Reunions({ searchParams }: { searchParams: Promise<Parametres> }) {
  try {
    const params = await searchParams;
    const filtres: FiltresReunions = {
      q: params.q,
      insee: params.insee,
      etat: etatValide(params.etat),
      type: params.type,
      theme: params.theme,
      signal: params.signal,
      du: params.du,
      au: params.au,
    };
    const toutes = reunionsFiltrees(filtres);
    const pages = Math.max(1, Math.ceil(toutes.length / PAR_PAGE));
    const page = Math.min(pages, Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1));
    const liste = toutes.slice((page - 1) * PAR_PAGE, page * PAR_PAGE);
    const lienPage = (n: number) => {
      const q = new URLSearchParams(Object.entries(params).filter(([k, v]) => v && k !== "page") as [string, string][]);
      if (n > 1) q.set("page", String(n));
      const s = q.toString();
      return s ? `/reunions?${s}` : "/reunions";
    };
    const communes = communesMoissonnees();
    const tags = optionsTags();

    const nomVille = (insee: string) => communes.find((c) => c.insee === insee)?.commune ?? insee;
    const actifs = ([
      ["q", params.q && `« ${params.q} »`],
      ["insee", params.insee && nomVille(params.insee)],
      ["etat", filtres.etat && LIBELLES_ETAT[filtres.etat]],
      ["type", params.type],
      ["theme", params.theme],
      ["signal", params.signal],
      ["du", params.du && `Depuis le ${dateLongue(params.du)}`],
      ["au", params.au && `Jusqu’au ${dateLongue(params.au)}`],
    ] as [keyof Parametres, string | undefined][]).filter(([, v]) => v) as [keyof Parametres, string][];
    const sans = (cle: keyof Parametres) => {
      const q = new URLSearchParams(Object.entries(params).filter(([k, v]) => v && k !== "page" && k !== cle) as [string, string][]);
      const s = q.toString();
      return s ? `/reunions?${s}` : "/reunions";
    };

    return (
      <div className="page">
        <h1>Réunions et délibérations</h1>

        <FormulaireFiltres method="get" action="/reunions" role="search" className="mt-8">
          <div className="flex flex-col gap-3 sm:flex-row">
            <label className="recherche">
              <Search size={18} aria-hidden="true" />
              <span className="sr-only">Rechercher</span>
              <input name="q" type="search" defaultValue={params.q ?? ""} placeholder="Objet, numéro, service, mot du résumé" />
            </label>
            <button type="submit" className="btn btn--primaire">Rechercher un acte</button>
          </div>

          <div className="filtres mt-3 flex flex-wrap gap-2">
            <Filtre label="Collectivité" actif={!!params.insee}>
              <select name="insee" defaultValue={params.insee ?? ""}><option value="">Toutes</option>{communes.map((c) => <option key={c.insee} value={c.insee}>{c.commune ?? c.insee}</option>)}</select>
            </Filtre>
            <Filtre label="Lecture" actif={!!filtres.etat}>
              <select name="etat" defaultValue={filtres.etat ?? ""}>
                <option value="">Tous</option>
                {(Object.keys(LIBELLES_ETAT) as EtatLecture[]).map((etat) => <option key={etat} value={etat}>{LIBELLES_ETAT[etat]}</option>)}
              </select>
            </Filtre>
            {tags.types.length ? (
              <Filtre label="Type" actif={!!params.type}>
                <select name="type" defaultValue={params.type ?? ""}><option value="">Tous</option>{tags.types.map((type) => <option key={type}>{type}</option>)}</select>
              </Filtre>) : null}
            {tags.themes.length ? (
              <Filtre label="Thème" actif={!!params.theme}>
                <select name="theme" defaultValue={params.theme ?? ""}><option value="">Tous</option>{tags.themes.map((theme) => <option key={theme}>{theme}</option>)}</select>
              </Filtre>) : null}
            {tags.signals.length ? (
              <Filtre label="Signal" actif={!!params.signal}>
                <select name="signal" defaultValue={params.signal ?? ""}><option value="">Tous</option>{tags.signals.map((signal) => <option key={signal}>{signal}</option>)}</select>
              </Filtre>) : null}
            <Filtre label="Séance depuis le" actif={!!params.du}>
              <input name="du" type="date" defaultValue={params.du ?? ""} />
            </Filtre>
            <Filtre label="Séance jusqu’au" actif={!!params.au}>
              <input name="au" type="date" defaultValue={params.au ?? ""} />
            </Filtre>
          </div>
        </FormulaireFiltres>

        <div className="mt-10 mb-4 flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2">
          <p className="mr-2 text-[20px] font-medium tracking-[-0.02em]">
            {toutes.length} acte{toutes.length > 1 ? "s" : ""}
            {pages > 1 ? <span className="font-normal text-doux">, page {page} sur {pages}</span> : null}
          </p>
          {actifs.map(([cle, libelle]) => (
            <Link key={cle} href={sans(cle)} className="puce-filtre" aria-label={`Retirer le filtre ${libelle}`}>
              {libelle}<X size={16} aria-hidden="true" />
            </Link>
          ))}
          {actifs.length > 1 ? <Link href="/reunions" className="lien">Effacer les filtres</Link> : null}
        </div>

        <TableauReunions liste={liste} />
        {pages > 1 ? (
          <nav aria-label="Pages de résultats" className="mt-6 flex items-center justify-between gap-3">
            {page > 1 ? <Link href={lienPage(page - 1)} className="btn btn--secondaire">Page précédente</Link> : <span />}
            <span className="text-doux">Page {page} sur {pages}</span>
            {page < pages ? <Link href={lienPage(page + 1)} className="btn btn--secondaire">Page suivante</Link> : <span />}
          </nav>
        ) : null}
      </div>
    );
  } catch (erreur) {
    return siBaseAbsente(erreur);
  }
}

function Filtre({ label, actif, children }: { label: string; actif: boolean; children: React.ReactNode }) {
  return (
    <label className="filtre" data-actif={actif || undefined}>
      <span>{label}</span>
      {children}
    </label>
  );
}

function etatValide(etat?: string): EtatLecture | undefined {
  return etat && etat in LIBELLES_ETAT ? etat as EtatLecture : undefined;
}
