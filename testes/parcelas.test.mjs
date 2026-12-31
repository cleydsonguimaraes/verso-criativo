// Rodar: node --test
import assert from "node:assert/strict";
import test from "node:test";
import { vencimentos } from "../crm/app/parcelas.js";

test("parcelada: dia 31 cabe nos meses curtos e passa de ano", () => {
  assert.deepEqual(vencimentos({ primeiro_vencimento: "2026-10-31", periodo: "mensal", parcelas: 5 }, [], "2026-12-31"),
    ["2026-10-31", "2026-11-30", "2026-12-31", "2027-01-31", "2027-02-28"]);
});

test("mensal: o ano pago abre o seguinte, com 12 parcelas", () => {
  const claude = { primeiro_vencimento: "2026-12-25", periodo: "mensal" };
  assert.deepEqual(vencimentos(claude, [], "2026-12-31"), ["2026-12-25"]);
  const datas = vencimentos(claude, ["2026-12-25"], "2026-12-31");
  assert.equal(datas.length, 13);
  assert.equal(datas.at(-1), "2027-12-25");
});

test("atrasada mostra até o fim do ano atual; anual anda de ano em ano", () => {
  assert.equal(vencimentos({ primeiro_vencimento: "2026-12-25", periodo: "mensal" }, [], "2027-02-01").at(-1), "2027-12-25");
  assert.deepEqual(vencimentos({ primeiro_vencimento: "2026-03-10", periodo: "anual" }, ["2026-03-10"], "2026-12-31"), ["2026-03-10", "2027-03-10"]);
});
