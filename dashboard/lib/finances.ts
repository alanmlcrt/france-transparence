import { lire, tableExiste, urlPubliqueSure } from "./reunions.ts";

export type Ligne = {
  id: number;
  document_id: number;
  compte: string | null;
  chapitre: string | null;
  fonction: string | null;
  libelle: string;
  section: "fonctionnement" | "investissement";
  sens: "depense" | "recette";
  centimes: string;
  unite: "EUR";
  preuve: string;
  poste: string | null;
};

export type DocumentFinancier = {
  id: number;
  organisme_id: number;
  collectivite: string;
  categorie: string;
  nom: string;
  siren: string;
  siret: string | null;
  insee: string | null;
  exercice: number;
  perimetre: "budget_principal" | "budget_annexe" | "consolide" | "etablissement_rattache";
  type_document: string;
  reference: string;
  justification_perimetre: string;
  nature: "previsionnel_vote" | "execute_comptable";
  source: "ofgl" | "dgfip" | "totem" | "portail";
  dataset: string;
  url: string | null;
  verifie_le: string;
  ressource: string;
  publication: string | null;
  millesime: number;
  retard: string;
  couverture: "exhaustive" | "partielle";
  mention: string;
  sha256: string;
  lignes: Ligne[];
};

function schemaFinancier() {
  return ["organismes_financiers", "documents_financiers", "sources_financieres",
    "lignes_financieres"].every(tableExiste);
}

export function finances(code: string): DocumentFinancier[] {
  if (!schemaFinancier()) return [];

  const documents = lire<Omit<DocumentFinancier, "lignes">>(`
    SELECT d.id, d.organisme_id, d.exercice, d.perimetre, d.type_document, d.reference, d.justification_perimetre, d.nature,
           o.collectivite, o.categorie, o.nom, o.siren, o.siret, o.insee,
           s.source, s.dataset, s.url, s.verifie_le, s.ressource, s.publication,
           s.millesime, s.retard, s.couverture, s.mention, s.sha256
      FROM documents_financiers d JOIN organismes_financiers o ON o.id=d.organisme_id
      JOIN sources_financieres s ON s.id=d.source_id AND s.source=d.source
     WHERE o.collectivite=? ORDER BY d.exercice DESC, o.nom, d.id`, [code]);
  const groupes = new Map<number, Ligne[]>();
  // Lire l'entier sous forme de texte pour préserver les centimes au-delà de 2^53.
  for (const l of lire<Ligne>(`
    SELECT l.id, l.document_id, l.compte, l.chapitre, l.fonction, l.libelle, l.section,
           l.sens, CAST(l.montant_centimes AS TEXT) AS centimes, l.unite, l.preuve, l.poste
      FROM lignes_financieres l JOIN documents_financiers d ON d.id=l.document_id
      JOIN organismes_financiers o ON o.id=d.organisme_id
     WHERE o.collectivite=? ORDER BY l.id`, [code])) {
    const groupe = groupes.get(l.document_id) ?? [];
    groupe.push(l);
    groupes.set(l.document_id, groupe);
  }
  return documents.map(d => ({ ...d, url: urlPubliqueSure(d.url), lignes: groupes.get(d.id) ?? [] }));
}

export function comparables(budget: DocumentFinancier, compte: DocumentFinancier): boolean {
  return budget.nature === "previsionnel_vote" && compte.nature === "execute_comptable"
    && budget.collectivite === compte.collectivite && budget.organisme_id === compte.organisme_id
    && budget.exercice === compte.exercice && budget.perimetre === compte.perimetre
    && ["budget_primitif", "budget_totem"].includes(budget.type_document);
}

// Une décision modificative isolée ne donne pas les crédits de l'exercice.
export function rapprocher(budget: DocumentFinancier, compte: DocumentFinancier) {
  if (!comparables(budget, compte)) return [];
  const cle = (l: Ligne) => JSON.stringify([l.poste, l.section, l.sens, l.unite,
    l.compte, l.chapitre, l.fonction]);
  const executes = new Map(compte.lignes.filter(l => l.poste).map(l => [cle(l), l]));
  return budget.lignes.flatMap(vote => {
    const execute = vote.poste && executes.get(cle(vote));
    return execute ? [{ vote, execute }] : [];
  });
}

export const sources = { ofgl: "OFGL", dgfip: "DGFiP", totem: "TotEM", portail: "Portail public" };

// Le taux est signé et exprimé en centièmes de point, arrondi au plus proche.
export function ecart(vote: string, execute: string) {
  const reference = BigInt(vote);
  const centimes = BigInt(execute) - reference;
  const zero = BigInt(0);
  if (reference === zero) return { centimes, centiemesPourcent: null };
  const base = reference < zero ? -reference : reference;
  const variation = (centimes < zero ? -centimes : centimes) * BigInt(10000);
  const arrondi = (variation + base / BigInt(2)) / base;
  return { centimes, centiemesPourcent: centimes < zero ? -arrondi : arrondi };
}

type Portail = {
  insee: string; nom: string; type: "portail" | "site"; url: string | null; verifie_le: string;
};
type Import = Pick<DocumentFinancier, "id" | "collectivite" | "nom" | "reference" | "exercice" |
  "source" | "dataset" | "ressource" | "millesime" | "publication" | "url" | "verifie_le" |
  "couverture" | "mention" | "retard" | "sha256">;

export function resumeSources() {
  const adresses = tableExiste("portails") ? lire<Portail>(`
    SELECT insee, nom, type, url, verifie_le FROM portails ORDER BY nom COLLATE NOCASE
  `).map(p => ({ ...p, url: urlPubliqueSure(p.url) })) : [];
  const actes = tableExiste("deliberations") ? lire<{ source: string; nombre: number }>(
    "SELECT source, count(*) AS nombre FROM deliberations GROUP BY source") : [];
  const imports = schemaFinancier() ? lire<Import>(`
    SELECT d.id, o.collectivite, o.nom, d.reference, d.exercice, s.source, s.dataset,
           s.ressource, s.millesime, s.publication, s.url, s.verifie_le,
           s.couverture, s.mention, s.retard, s.sha256
    FROM documents_financiers d JOIN organismes_financiers o ON o.id=d.organisme_id
    JOIN sources_financieres s ON s.id=d.source_id AND s.source=d.source
    ORDER BY d.exercice DESC, o.nom, d.id
  `).map(d => ({ ...d, url: urlPubliqueSure(d.url) })) : [];
  return {
    publications: (["portail", "site"] as const).map(type => ({
      type, adresses: adresses.filter(p => p.type === type),
      actes: actes.find(a => a.source === type)?.nombre ?? 0,
    })),
    imports,
  };
}

export type MarchePublic = {
  id: number;
  collectivite: string;
  acheteur_siret: string;
  uid: string;
  date_notification: string | null;
  objet: string;
  centimes: string;
  nature: string | null;
  procedure: string | null;
  titulaire: string | null;
  code_cpv: string | null;
  domaine: string;
  categorie_par: string;
  source_url: string | null;
  verifie_le: string;
};

export function marchesPublics(code: string): MarchePublic[] {
  if (!tableExiste("marches_publics")) return [];
  return lire<MarchePublic>(`
    SELECT id, collectivite, acheteur_siret, uid, date_notification, objet,
           CAST(montant_centimes AS TEXT) AS centimes, nature, procedure,
           titulaire, code_cpv, domaine, categorie_par, source_url, verifie_le
      FROM marches_publics
     WHERE collectivite=?
     ORDER BY date_notification DESC, montant_centimes DESC, id DESC
  `, [code]).map((m) => ({ ...m, source_url: urlPubliqueSure(m.source_url) }));
}

export type FiscaliteLocale = {
  id: number;
  collectivite: string;
  exercice: number;
  taux_tfb: number | null;
  taux_tfnb: number | null;
  taux_th: number | null;
  source_url: string | null;
  verifie_le: string;
};

export function fiscaliteLocale(code: string): FiscaliteLocale[] {
  if (!tableExiste("fiscalite_locale")) return [];
  return lire<FiscaliteLocale>(`
    SELECT id, collectivite, exercice, taux_tfb, taux_tfnb, taux_th, source_url, verifie_le
      FROM fiscalite_locale
     WHERE collectivite=?
     ORDER BY exercice DESC
  `, [code]).map((f) => ({ ...f, source_url: urlPubliqueSure(f.source_url) }));
}
