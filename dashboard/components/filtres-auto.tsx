"use client";

/** Formulaire GET qui s'applique dès qu'une liste ou une date change. Le champ
 *  texte attend Entrée ou le bouton ; sans JavaScript, le bouton suffit. */
export function FormulaireFiltres(props: React.ComponentProps<"form">) {
  return (
    <form
      {...props}
      onChange={(e) => {
        const cible = e.target;
        if (cible instanceof HTMLSelectElement || (cible instanceof HTMLInputElement && cible.type === "date")) {
          e.currentTarget.requestSubmit();
        }
      }}
    />
  );
}
