import type { DocumentFinancier, Ligne } from "./finances.ts";

// Ne jamais reconstituer un total à partir de lignes détaillées ou ambiguës.
export function equilibres(d: DocumentFinancier) {
  const sections = ["fonctionnement", "investissement"] as const;
  return sections.flatMap((section) => {
    if (d.type_document !== "agregat_ofgl" || d.nature !== "execute_comptable")
      return [];
    function total(sens: Ligne["sens"]) {
      const titre =
        (sens === "recette" ? "Recettes" : "Dépenses") +
        (section === "fonctionnement"
          ? " de fonctionnement"
          : " d'investissement");
      const lignes = d.lignes.filter(
        (l) =>
          l.section === section &&
          l.sens === sens &&
          l.libelle.replaceAll("’", "'") === titre &&
          !l.compte &&
          !l.chapitre &&
          !l.fonction,
      );
      return lignes.length === 1 ? lignes[0] : null;
    }
    const r = total("recette"),
      dep = total("depense");
    const nom =
      section === "fonctionnement" ? "Fonctionnement" : "Investissement";
    return r && dep
      ? [{ nom, detail: nom, a: r.centimes, b: dep.centimes, r, dep }]
      : [];
  });
}
