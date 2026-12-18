import Link from "next/link";
import { montantAvecUnite } from "@/lib/format";
import type { MontantExtrait } from "@/lib/reunions";
import { Barre } from "./barres";

function couleur(nature: string) {
  if (nature === "Recette") return "var(--vert)";
  if (nature === "Dépense") return "var(--accent)";
  return "var(--ambre)";
}

// Les indices sont ceux des preuves, même après classement par valeur.
export function SyntheseVotes({ votes, base = "" }: { votes: MontantExtrait[]; base?: string }) {
  if (!votes.length) return null;
  const groupes = new Map<string, number>();
  const lignes = votes.map((m, index) => {
    groupes.set(m.nature, (groupes.get(m.nature) ?? 0) + 1);
    const euros = /^(HT|TTC|€)?$/i.test(m.suffixe?.trim() ?? "");
    return { m, index, euros };
  }).sort((a,b) => Number(b.euros) - Number(a.euros) || Math.abs(b.m.valeur) - Math.abs(a.m.valeur));
  const max = lignes.find(l => l.euros && l.m.valeur !== 0);
  return (
    <figure className="p-5 md:p-8">
      <figcaption className="text-xl font-medium">
        {votes.length === 1 ? "1 montant voté" : votes.length + " montants votés"}
      </figcaption>
      <div aria-hidden="true" className="mt-4 flex h-3 gap-1 overflow-hidden rounded">
        {Array.from(groupes, ([nature, n]) => (
          <span key={nature} style={{flex: n, background: couleur(nature)}} />
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
        {Array.from(groupes, ([nature, n]) => (
          <li key={nature} className="flex items-center gap-2">
            <span className="size-2 rounded-full" style={{background: couleur(nature)}} />
            {nature} <strong className="chiffre">{n}</strong>
          </li>
        ))}
      </ul>
      <p className="meta mt-6">Chaque barre représente un montant en euros, en valeur absolue. Aucun cumul. Ouvrez une ligne pour voir la preuve.</p>
      <ul className="mt-2 grid gap-x-10 lg:grid-cols-2">
        {lignes.map(({m,index,euros}) => (
          <li key={index} className="min-w-0 border-t">
            <Link href={base + "#vote-" + index} className="group grid gap-2 py-4">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="meta">{m.nature}</span>
                <strong className="chiffre text-xl font-medium">{montantAvecUnite(m.valeur,m.suffixe)}</strong>
              </span>
              {euros && max && m.valeur !== 0 && <Barre valeur={String(m.valeur)} max={Math.abs(max.m.valeur)} couleur={couleur(m.nature)} />}
              <span className="text-[15px] leading-snug group-hover:underline">{m.pointOrdreJour || m.explication || "Voir la décision"}</span>
            </Link>
          </li>
        ))}
      </ul>
    </figure>
  );
}
