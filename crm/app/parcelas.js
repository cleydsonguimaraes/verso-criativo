// Datas das parcelas de uma assinatura. Separado da tela para poder ser testado.

/** Mesmo dia, `meses` depois. Dia 31 vira o último dia de um mês mais curto. */
function somarMeses(dia, meses) {
  const [ano, mes, d] = dia.split("-").map(Number);
  const ultimo = new Date(Date.UTC(ano, mes + meses, 0)).getUTCDate();
  return new Date(Date.UTC(ano, mes - 1 + meses, Math.min(d, ultimo))).toISOString().slice(0, 10);
}

/**
 * Parcelada: todas as parcelas. A que renova vai até dezembro do ano da primeira
 * parcela em aberto: quando o ano fica pago, as do ano seguinte aparecem sozinhas.
 */
export function vencimentos({ primeiro_vencimento, periodo, parcelas }, pagos, hoje) {
  const data = (i) => somarMeses(primeiro_vencimento, i * (periodo === "anual" ? 12 : 1));
  if (parcelas) return Array.from({ length: parcelas }, (_, i) => data(i));
  const datas = [];
  let ultimoAno;
  for (let i = 0; !ultimoAno || data(i).slice(0, 4) <= ultimoAno; i++) {
    if (!ultimoAno && !pagos.includes(data(i))) ultimoAno = (data(i) > hoje ? data(i) : hoje).slice(0, 4);
    datas.push(data(i));
  }
  return datas;
}
