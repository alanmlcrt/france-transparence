import { equilibres } from "@/lib/equilibres";
import { decimal } from "@/lib/euros";

/** Recettes et dépenses d'un agrégat OFGL, à la même échelle. Seule la
 *  longueur des barres passe par un nombre flottant. */
export function BarresEquilibre({ points }: { points: ReturnType<typeof equilibres> }) {
  const lignes = points.flatMap((p) => [
    { libelle: p.r.libelle, centimes: p.a, couleur: "var(--vert)" },
    { libelle: p.dep.libelle, centimes: p.b, couleur: "var(--accent)" },
  ]);
  const max = Math.max(1, ...lignes.map((l) => Math.abs(Number(l.centimes))));
  return (
    <ul className="barres">
      {lignes.map((l) => (
        <li key={l.libelle} className="barre-ligne">
          <span className="text-ink-2">{l.libelle}</span>
          <span className="chiffre font-medium">{decimal(l.centimes)}&nbsp;€</span>
          <Barre valeur={l.centimes} max={max} couleur={l.couleur} />
        </li>
      ))}
    </ul>
  );
}

export function Barre({ valeur, max, couleur }: { valeur: string; max: number; couleur: string }) {
  return (
    <span className="barre-piste" aria-hidden="true">
      <span style={{ width: `${(Math.abs(Number(valeur)) / max) * 100}%`, background: couleur }} />
    </span>
  );
}
