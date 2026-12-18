import test from "node:test";
import assert from "node:assert/strict";
import { equilibres } from "../lib/equilibres.ts";
import { decimal } from "../lib/euros.ts";
import type { DocumentFinancier, Ligne } from "../lib/finances.ts";

const recette = {
  section: "fonctionnement",
  sens: "recette",
  libelle: "Recettes de fonctionnement",
  centimes: "9007199254740993",
} as Ligne;
const depense = {
  ...recette,
  sens: "depense",
  libelle: "Dépenses de fonctionnement",
  centimes: "9007199254740994",
} as Ligne;
const doc = {
  type_document: "agregat_ofgl",
  nature: "execute_comptable",
  lignes: [recette, depense],
} as DocumentFinancier;

test("Les centimes restent exacts au-delà de la précision des flottants", () => {
  const [{ a, b }] = equilibres(doc);
  assert.equal(decimal(String(BigInt(a) - BigInt(b))), "−0,01");
  assert.equal(decimal(a).replaceAll(" ", ""), "90071992547409,93");
});

test("Pas de solde en cas de doublon, section incomplète, budget ou ligne de détail", () => {
  for (const lignes of [
    [recette],
    [recette, recette, depense],
    [recette, { ...depense, compte: "6453" }],
    [recette, { ...depense, libelle: "Dépenses de personnel" }],
  ]) {
    assert.deepEqual(equilibres({ ...doc, lignes }), []);
  }
  assert.deepEqual(equilibres({ ...doc, nature: "previsionnel_vote" }), []);
  assert.deepEqual(
    equilibres({ ...doc, type_document: "balance_comptable" }),
    [],
  );
});
