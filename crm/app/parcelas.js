// Datas das parcelas de uma assinatura. Separado da tela para poder ser testado.

/** Mesmo dia, `meses` depois. Dia 31 vira o último dia de um mês mais curto. */
function somarMeses(dia, meses) {
  const [ano, mes, d] = dia.split("-").map(Number);
  const ultimo = new Date(Date.UTC(ano, mes + meses, 0)).getUTCDate();
  return new Date(Date.UTC(ano, mes - 1 + meses, Math.min(d, ultimo))).toISOString().slice(0, 10);
}

/** Parcelada: conta as parcelas. A que renova: do primeiro ao último vencimento. */
export function vencimentos({ primeiro_vencimento, ultimo_vencimento, periodo, parcelas }) {
  const data = (i) => somarMeses(primeiro_vencimento, i * (periodo === "anual" ? 12 : 1));
  const datas = [];
  while (parcelas ? datas.length < parcelas : data(datas.length) <= ultimo_vencimento) datas.push(data(datas.length));
  return datas;
}
