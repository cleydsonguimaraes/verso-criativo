// Rodar: node --test
import assert from "node:assert/strict";
import test from "node:test";
import { vencimentos } from "../crm/app/parcelas.js";

test("dia 31 cabe nos meses curtos e passa de ano", () => {
  assert.deepEqual(vencimentos({ primeiro_vencimento: "2026-10-31", ultimo_vencimento: "2027-02-28", periodo: "mensal" }),
    ["2026-10-31", "2026-11-30", "2026-12-31", "2027-01-31", "2027-02-28"]);
});

test("mensal: todos os meses do primeiro ao último vencimento", () => {
  const datas = vencimentos({ primeiro_vencimento: "2026-11-25", ultimo_vencimento: "2027-12-25", periodo: "mensal" });
  assert.equal(datas.length, 14);
  assert.equal(datas.at(-1), "2027-12-25");
});

test("anual anda de ano em ano; último antes do primeiro não cria nada", () => {
  assert.deepEqual(vencimentos({ primeiro_vencimento: "2026-03-10", ultimo_vencimento: "2028-03-09", periodo: "anual" }), ["2026-03-10", "2027-03-10"]);
  assert.deepEqual(vencimentos({ primeiro_vencimento: "2026-03-10", ultimo_vencimento: "2026-01-10", periodo: "mensal" }), []);
});
