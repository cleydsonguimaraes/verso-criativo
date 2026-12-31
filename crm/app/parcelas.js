// Datas das parcelas de uma recorrência. Separado da tela para poder ser testado.

/** Mesmo dia, `meses` depois. Dia 31 vira o último dia de um mês mais curto. */
function somarMeses(dia, meses) {
  const [ano, mes, d] = dia.split("-").map(Number);
  const ultimo = new Date(Date.UTC(ano, mes + meses, 0)).getUTCDate();
  return new Date(Date.UTC(ano, mes - 1 + meses, Math.min(d, ultimo))).toISOString().slice(0, 10);
}

/** Todos os vencimentos, do primeiro ao último. */
export function vencimentos({ primeiro_vencimento, ultimo_vencimento, periodo }) {
  const data = (i) => somarMeses(primeiro_vencimento, i * (periodo === "anual" ? 12 : 1));
  const datas = [];
  while (data(datas.length) <= ultimo_vencimento) datas.push(data(datas.length));
  return datas;
}
