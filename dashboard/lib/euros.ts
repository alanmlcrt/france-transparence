export function decimal(valeur: string) {
  const chiffres = valeur.replace(/^-/, "").padStart(3, "0");
  const entier = BigInt(chiffres.slice(0, -2)).toLocaleString("fr-FR");
  return `${valeur.startsWith("-") ? "−" : ""}${entier},${chiffres.slice(-2)}`;
}
