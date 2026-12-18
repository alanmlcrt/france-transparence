"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Tag } from "@/components/dub";
import { dateLongue, titrePropre } from "@/lib/format";
import { ACCENT_ETAT, etatLecture, LIBELLES_ETAT, type EtatLecture } from "@/lib/etat-lecture";
import type { Reunion } from "@/lib/reunions";

/** Chevron dessiné à la main : le dépôt ne porte aucune librairie d'icônes et
 *  n'en ajoutera pas pour une flèche. Décoratif — l'état est déjà porté par
 *  `aria-expanded` sur le bouton. */
function Chevron({ ouvert }: { ouvert: boolean }) {
  return (
    <svg
      viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"
      className="shrink-0 text-doux"
      // Rotation en style inline : Tailwind v4 pilote `rotate` et non
      // `transform`, et la classe utilitaire ne prenait pas ici. Le repli
      // `prefers-reduced-motion` de globals.css neutralise la transition.
      style={{ rotate: ouvert ? "90deg" : "0deg", transition: "rotate 150ms ease-out" }}
    >
      <path d="M4.5 2.5 L8 6 L4.5 9.5" fill="none" stroke="currentColor"
        strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Même trait que Chevron, à la verticale : indicateur de tri sur un en-tête. */
function FlecheTri({ direction }: { direction: "asc" | "desc" }) {
  return (
    <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true" className="shrink-0 text-accent"
      style={{ rotate: direction === "desc" ? "180deg" : "0deg" }}>
      <path d="M2.5 7.5 L6 4 L9.5 7.5" fill="none" stroke="currentColor"
        strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

type Groupe = { cle: string; libelle: string; lignes: Reunion[] };

/** Une date de séance et les actes qu'elle porte. Regrouper rend une commune
 *  lisible : une grande ville aligne des centaines de délibérations pour une
 *  poignée de dates de séance seulement, et la liste à plat n'apprend rien. La
 *  liste arrive déjà antéchronologique, l'ordre d'apparition suffit. */
function grouperParDate(liste: Reunion[]): Groupe[] {
  const groupes: Groupe[] = [];
  let dateCourante: string | null | undefined;
  for (const r of liste) {
    if (groupes.length && r.dateSeance === dateCourante) {
      groupes[groupes.length - 1].lignes.push(r);
      continue;
    }
    dateCourante = r.dateSeance;
    groupes.push({
      // La clé porte le rang, pas seulement la date : sur la vue toutes
      // collectivités, les documents sans date forment plusieurs blocs non
      // contigus. Une clé partagée ferait replier tous ces blocs ensemble.
      cle: `${r.dateSeance ?? "sans-date"}#${groupes.length}`,
      libelle: r.dateSeance ? dateLongue(r.dateSeance) : "Date non renseignée",
      lignes: [r],
    });
  }
  return groupes;
}

type Colonne = "titre" | "date" | "collectivite" | "lecture" | "signaux" | "source";

// Ordre de progression d'une lecture, pas l'ordre alphabétique du libellé :
// trier par état doit rapprocher les documents au même stade, du moins avancé
// au plus avancé.
const RANG_ETAT: Record<EtatLecture, number> = {
  "pas-telecharge": 0, "pas-analyse": 1, echec: 2, analyse: 3,
};
const RANG_SOURCE = (r: Reunion) => (r.aPdf ? 2 : r.pdfUrl ? 1 : 0);

const COMPARATEURS: Record<Colonne, (a: Reunion, b: Reunion) => number> = {
  titre: (a, b) => a.titre.localeCompare(b.titre, "fr"),
  date: (a, b) => (a.dateSeance ?? "").localeCompare(b.dateSeance ?? ""),
  collectivite: (a, b) => (a.commune ?? a.insee).localeCompare(b.commune ?? b.insee, "fr"),
  lecture: (a, b) => RANG_ETAT[etatLecture(a)] - RANG_ETAT[etatLecture(b)],
  signaux: (a, b) => (a.nMontantsSurs - b.nMontantsSurs) || (a.nPiecesCitees - b.nPiecesCitees),
  source: (a, b) => RANG_SOURCE(a) - RANG_SOURCE(b),
};

const COLONNES: Array<{ cle: Colonne; libelle: string; besoinVille?: boolean; alignDroite?: boolean }> = [
  { cle: "titre", libelle: "Réunion" },
  { cle: "date", libelle: "Séance" },
  { cle: "collectivite", libelle: "Collectivité", besoinVille: true },
  { cle: "lecture", libelle: "Lecture" },
  { cle: "signaux", libelle: "Signaux", alignDroite: true },
  { cle: "source", libelle: "Source", alignDroite: true },
];

const TRIS_MOBILES: Array<{ valeur: string; libelle: string }> = [
  { valeur: "", libelle: "Par date de séance" },
  { valeur: "titre:asc", libelle: "Titre, A → Z" },
  { valeur: "date:desc", libelle: "Séance, plus récente" },
  { valeur: "date:asc", libelle: "Séance, plus ancienne" },
  { valeur: "collectivite:asc", libelle: "Collectivité, A → Z" },
  { valeur: "lecture:asc", libelle: "Lecture, du moins avancé au plus avancé" },
  { valeur: "signaux:desc", libelle: "Signaux, les plus nombreux" },
  { valeur: "source:desc", libelle: "Source, archive d’abord" },
];

function signauxDe(r: Reunion) {
  return {
    montants: r.nMontantsSurs ? `${r.nMontantsSurs} montant${r.nMontantsSurs > 1 ? "s" : ""}` : null,
    pieces: r.nPiecesCitees ? `${r.nPiecesCitees} ${r.nPiecesCitees > 1 ? "pièces" : "pièce"}` : null,
  };
}

export function TableauReunions({ liste, afficherVille = true }: { liste: Reunion[]; afficherVille?: boolean }) {
  const [tri, setTri] = useState<{ colonne: Colonne; direction: "asc" | "desc" } | null>(null);
  const groupes = useMemo(() => grouperParDate(liste), [liste]);
  // La date la plus récente est ouverte : c'est celle qu'on vient consulter.
  // Les suivantes s'ouvrent tant que l'ensemble tient à l'écran (huit lignes).
  const [ouverts, setOuverts] = useState<Set<string>>(() => {
    let lignes = 0;
    return new Set(groupes.filter((g, i) => (lignes += g.lignes.length) <= 8 || i === 0).map((g) => g.cle));
  });

  if (liste.length === 0) {
    return <p className="carte carte-corps text-ink-2">Aucune réunion dans cette vue.</p>;
  }

  const nColonnes = afficherVille ? 6 : 5;
  const basculer = (cle: string) => setOuverts((actuels) => {
    const suivant = new Set(actuels);
    if (!suivant.delete(cle)) suivant.add(cle);
    return suivant;
  });

  // Trier casse le regroupement par date de séance : les deux classements se
  // contrediraient (l'ordre dans un groupe vs l'ordre demandé). Une fois un
  // tri actif, la table redevient une simple liste, sans en-têtes de date.
  const trieeAPlat = tri
    ? [...liste].sort((a, b) => COMPARATEURS[tri.colonne](a, b) * (tri.direction === "desc" ? -1 : 1))
    : null;

  const basculerTri = (colonne: Colonne) => setTri((actuel) => {
    if (!actuel || actuel.colonne !== colonne) return { colonne, direction: "asc" };
    if (actuel.direction === "asc") return { colonne, direction: "desc" };
    return null; // un troisième clic revient au regroupement par date
  });

  const valeurTri = tri ? `${tri.colonne}:${tri.direction}` : "";

  return (
    <div className="carte overflow-hidden">
      {/* Sous 1024px, une table à six colonnes se lit mieux en liste : chaque
          acte garde son titre, sa collectivité, son état et sa source sans
          couper les colonnes au bord de l'écran. Le tri reste disponible. */}
      <div className="lg:hidden">
        <label className="flex items-center gap-3 px-5 py-2 text-doux">
          Trier
          <select
            aria-label="Trier les réunions"
            value={valeurTri}
            onChange={(evenement) => {
              const valeur = evenement.target.value;
              if (!valeur) {
                setTri(null);
                return;
              }
              const [colonne, direction] = valeur.split(":") as [Colonne, "asc" | "desc"];
              setTri({ colonne, direction });
            }}
            className="min-h-11 min-w-0 flex-1 bg-transparent font-medium text-ink"
          >
            {TRIS_MOBILES.map((option) => (
              <option key={option.valeur} value={option.valeur}>{option.libelle}</option>
            ))}
          </select>
        </label>

        {trieeAPlat ? (
          <ul>
            {trieeAPlat.map((r) => (
              <LigneMobile key={r.id} r={r} afficherVille={afficherVille} montrerDate />
            ))}
          </ul>
        ) : groupes.map((groupe) => {
          const ouvert = ouverts.has(groupe.cle);
          return (
            <section key={groupe.cle}>
              <button
                type="button"
                onClick={() => basculer(groupe.cle)}
                aria-expanded={ouvert}
                className="groupe"
              >
                <Chevron ouvert={ouvert} />
                <span>{groupe.libelle}</span>
                <span className="ml-auto font-normal tabular-nums text-doux">
                  {groupe.lignes.length} acte{groupe.lignes.length > 1 ? "s" : ""}
                </span>
              </button>
              {ouvert ? (
                <ul>
                  {groupe.lignes.map((r) => (
                    <LigneMobile key={r.id} r={r} afficherVille={afficherVille} />
                  ))}
                </ul>
              ) : null}
            </section>
          );
        })}
      </div>

      <div className="hidden lg:block">
        <table className="registre">
          <caption className="sr-only">Réunions et délibérations collectées, regroupées par date de séance ou triées par colonne</caption>
          <thead>
            <tr>
              {COLONNES.filter((c) => !c.besoinVille || afficherVille).map((c) => {
                const actif = tri?.colonne === c.cle;
                return (
                  <th key={c.cle} scope="col" aria-sort={actif ? (tri!.direction === "asc" ? "ascending" : "descending") : "none"}
                    className={c.alignDroite ? "droite" : undefined}>
                    <button
                      type="button"
                      onClick={() => basculerTri(c.cle)}
                      className={`inline-flex min-h-11 items-center gap-1.5 hover:text-ink ${c.alignDroite ? "flex-row-reverse" : ""} ${actif ? "text-ink" : ""}`}
                    >
                      {c.libelle}
                      {actif ? <FlecheTri direction={tri!.direction} /> : null}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          {trieeAPlat ? (
            <tbody>
              {trieeAPlat.map((r) => (
                <Ligne key={r.id} r={r} afficherVille={afficherVille} />
              ))}
            </tbody>
          ) : groupes.map((groupe) => {
            const ouvert = ouverts.has(groupe.cle);
            const idCorps = `date-${groupe.cle}`;
            return (
              <tbody key={groupe.cle} id={idCorps}>
                <tr>
                  <th scope="colgroup" colSpan={nColonnes} className="p-0! font-normal">
                    <button
                      type="button"
                      onClick={() => basculer(groupe.cle)}
                      aria-expanded={ouvert}
                      aria-controls={idCorps}
                      className="groupe"
                    >
                      <Chevron ouvert={ouvert} />
                      <span>{groupe.libelle}</span>
                      <span className="ml-auto font-normal tabular-nums text-doux">
                        {groupe.lignes.length} acte{groupe.lignes.length > 1 ? "s" : ""}
                      </span>
                    </button>
                  </th>
                </tr>
                {ouvert ? groupe.lignes.map((r) => (
                  <Ligne key={r.id} r={r} afficherVille={afficherVille} />
                )) : null}
              </tbody>
            );
          })}
        </table>
      </div>
    </div>
  );
}

function Source({ r }: { r: Reunion }) {
  if (r.aPdf) return <a href={`/reunions/${r.id}/pdf`} target="_blank" rel="noopener" className="lien">Ouvrir le PDF</a>;
  if (r.pdfUrl) return <a href={r.pdfUrl} target="_blank" rel="noopener noreferrer" className="lien">Site d’origine<ExternalLink size={14} aria-hidden="true" /></a>;
  return <span className="text-doux">Aucune source</span>;
}

function LigneMobile({ r, afficherVille, montrerDate = false }: { r: Reunion; afficherVille: boolean; montrerDate?: boolean }) {
  const etat = etatLecture(r);
  const signaux = signauxDe(r);
  return (
    <li className="border-t px-5 py-4">
      <Link href={`/reunions/${r.id}`} className="flex min-h-11 items-center leading-snug font-medium hover:text-accent">
        {titrePropre(r.titre)}
      </Link>
      <p className="meta">
        {[afficherVille ? r.commune ?? r.insee : null, montrerDate ? dateLongue(r.dateSeance) : null, r.numero ? `n° ${r.numero}` : null, signaux.montants, signaux.pieces].filter(Boolean).join(", ")}
      </p>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4">
        <Tag accent={ACCENT_ETAT[etat]}>{LIBELLES_ETAT[etat]}</Tag>
        <Source r={r} />
      </div>
    </li>
  );
}

function Ligne({ r, afficherVille }: { r: Reunion; afficherVille: boolean }) {
  const signaux = signauxDe(r);
  return (
    <tr className="ligne-acte group">
      <td className="w-[42%]">
        <Link href={`/reunions/${r.id}`} className="flex min-h-11 items-center text-[16px] leading-snug font-medium text-ink group-hover:text-accent">
          {titrePropre(r.titre)}
        </Link>
        {r.numero ? <p className="meta">n° {r.numero}</p> : null}
      </td>
      <td className="whitespace-nowrap">{dateLongue(r.dateSeance)}</td>
      {afficherVille ? (
        <td className="whitespace-nowrap">
          <Link href={`/collectivites/${r.insee}`} className="inline-flex min-h-11 items-center hover:text-accent hover:underline">
            {r.commune ?? r.insee}
          </Link>
        </td>
      ) : null}
      <td>
        <Tag accent={ACCENT_ETAT[etatLecture(r)]}>{LIBELLES_ETAT[etatLecture(r)]}</Tag>
      </td>
      <td className="droite whitespace-nowrap tabular-nums">
        {signaux.montants}
        {signaux.pieces ? <span className="block">{signaux.pieces}</span> : null}
        {!signaux.montants && !signaux.pieces ? "—" : null}
      </td>
      <td className="droite whitespace-nowrap"><Source r={r} /></td>
    </tr>
  );
}
