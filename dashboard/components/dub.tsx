/** Primitives d'affichage partagées (DESIGN.md). */

const POINTS = {
  blue: "var(--accent)",
  orange: "var(--ambre)",
  green: "var(--vert)",
  neutral: "var(--texte-doux)",
};

/** Réservé aux attributs qu'on peut filtrer : « un tag classe, il n'informe pas ». */
export function Tag({ children, accent = "blue" }: { children: React.ReactNode; accent?: keyof typeof POINTS }) {
  return (
    <span className="tag" style={{ "--point": POINTS[accent] } as React.CSSProperties}>
      {children}
    </span>
  );
}

/** Part des PDF archivés déjà lus. Le texte à côté porte le chiffre. */
export function Jauge({ valeur }: { valeur: number }) {
  return (
    <div className="jauge" aria-hidden="true">
      <span style={{ width: `${valeur}%` }} />
    </div>
  );
}

export function Etat({ genre, titre, detail, action }: { genre: "vide" | "erreur" | "alerte"; titre: string; detail?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div role="status" className={`etat etat--${genre}`}>
      <p className="text-[20px] leading-snug font-medium">{titre}</p>
      {detail ? <div className="max-w-[64ch] text-ink-2">{detail}</div> : null}
      {action}
    </div>
  );
}
