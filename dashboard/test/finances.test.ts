import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "ft-finances-"));
const chemin = path.join(dossier, "base.db");
process.env.FT_DELIB_DB = chemin;
const { fermer, lire } = await import("../lib/reunions.ts");
const { comparables, ecart, finances, rapprocher, resumeSources } = await import("../lib/finances.ts");

test.after(() => {
  fermer();
  fs.rmSync(dossier, { recursive: true, force: true });
});

test("Lecture financière sur une base temporaire", async t => {
  const db = new DatabaseSync(chemin);
  try {
    db.exec(`
      CREATE TABLE portails(insee TEXT PRIMARY KEY, nom TEXT, type TEXT, url TEXT, verifie_le TEXT);
      CREATE TABLE deliberations(source TEXT);
      INSERT INTO portails VALUES
        ('99001','Ville','portail','https://example.org','2025-01-01'),
        ('99002','Village','site','javascript:interdit','2025-01-02');
      INSERT INTO deliberations VALUES ('site'),('site'),('portail');
    `);
    await t.test("ancienne base, état de publication et lecture seule", () => {
      assert.deepEqual(finances("99001"), []);
      const { publications, imports } = resumeSources();
      assert.deepEqual(imports, []);
      assert.deepEqual(publications.map(p => [p.type, p.adresses.length, p.actes]),
        [["portail", 1, 1], ["site", 1, 2]]);
      assert.equal(publications[1].adresses[0].url, null);
      assert.throws(() => lire("DELETE FROM portails"), /readonly/i);
    });

    // Réutiliser le contrat SQL du projet sans exécuter de Python.
    const python = fs.readFileSync(new URL("../../scripts/base.py", import.meta.url), "utf8");
    const schema = python.match(/SCHEMA_FINANCES = """([\s\S]*?)"""/)?.[1];
    assert.ok(schema);
    db.exec(schema);
    db.exec(`
      INSERT INTO organismes_financiers VALUES(1,'99001','commune','Ville','123456789',NULL,'99001');
      INSERT INTO sources_financieres VALUES
        (1,'totem','Budget','https://example.org/b','2025-01-01','bp.xml',NULL,2024,'Inconnu','exhaustive','Budget complet','${"a".repeat(64)}'),
        (2,'dgfip','Balance','https://example.org/c','2025-07-01','balance.csv','2025-06-30',2025,'6 mois','partielle','Extrait','${"b".repeat(64)}');
      INSERT INTO documents_financiers VALUES
        (1,1,1,'totem',2024,'budget_principal','budget_primitif','previsionnel_vote','BP','Principal'),
        (2,1,2,'dgfip',2024,'budget_principal','balance_comptable','execute_comptable','BAL','Principal');
      INSERT INTO lignes_financieres VALUES
        (1,1,'60','011',NULL,'Charges','fonctionnement','depense',9007199254740993,'EUR','p1','charges'),
        (2,2,'60','011',NULL,'Charges','fonctionnement','depense',9007199254740994,'EUR','p2','charges');
    `);
  } finally {
    db.close();
  }
  const [budget, compte] = finances("99001");
  await t.test("lecture ciblée, précision et preuve", () => {
    assert.deepEqual(finances("99002"), []);
    assert.equal(budget.lignes[0].centimes, "9007199254740993");
    assert.equal(compte.lignes[0].preuve, "p2");
    assert.equal(compte.justification_perimetre, "Principal");
    assert.equal(compte.exercice, 2024);
  });
  await t.test("inventaire des imports et provenance", () => {
    const { imports } = resumeSources();
    assert.equal(imports.length, 2);
    assert.equal(imports[1].sha256, "b".repeat(64));
    assert.equal(imports[1].millesime, 2025);
    assert.equal(imports[1].couverture, "partielle");
    assert.equal(imports[1].retard, "6 mois");
    assert.equal(imports[1].source, "dgfip");
  });
  await t.test("rapprochement dans les deux limites du document et de la ligne", () => {
    assert.ok(comparables(budget, compte));
    assert.deepEqual(rapprocher(budget, compte), [{ vote: budget.lignes[0], execute: compte.lignes[0] }]);
    assert.ok(!comparables(compte, budget));
    for (const patch of [{ collectivite: "99002" }, { organisme_id: 2 }, { exercice: 2023 },
      { perimetre: "consolide" }, { nature: "previsionnel_vote" }] as const) {
      const autre = { ...compte, ...patch };
      assert.ok(!comparables(budget, autre));
      assert.deepEqual(rapprocher(budget, autre), []);
    }
    for (const type_document of ["decision_modificative", "budget_supplementaire"]) {
      assert.ok(!comparables({ ...budget, type_document }, compte));
    }
    for (const patch of [{ poste: null }, { poste: "autre" }, { section: "investissement" },
      { sens: "recette" }, { compte: null }, { chapitre: "012" }, { fonction: "01" }] as const) {
      assert.deepEqual(rapprocher(budget, { ...compte, lignes: [{ ...compte.lignes[0], ...patch }] }), []);
    }
  });
});

test("écarts exacts, taux signé arrondi au centième et prévision nulle", () => {
  assert.deepEqual(ecart("0", "7"), { centimes: BigInt(7), centiemesPourcent: null });
  assert.equal(ecart("0", "0").centiemesPourcent, null);
  assert.equal(ecart("3", "2").centiemesPourcent, BigInt(-3333));
  assert.equal(ecart("20000", "20001").centiemesPourcent, BigInt(1));
  assert.equal(ecart("20000", "19999").centiemesPourcent, BigInt(-1));
  assert.equal(ecart("-100", "-50").centiemesPourcent, BigInt(5000));
  assert.equal(ecart("9007199254740993", "9007199254740994").centimes, BigInt(1));
});
