// Roda na página de Métricas: passa pelas páginas da tabela e envia tudo ao CRM.

const UMA_HORA = 60 * 60 * 1000;
const TRAVA = "verso-lendo";

const aviso = document.createElement("div");
aviso.style.cssText =
  "position:fixed;left:96px;bottom:24px;z-index:99999;max-width:340px;padding:12px 16px;" +
  "border-radius:8px;background:#fff;color:#222;font:14px/1.4 sans-serif;box-shadow:0 2px 12px #0004";
function avisar(texto) {
  aviso.textContent = `Verso Criativo: ${texto}`;
  document.body.append(aviso);
}

async function esperar(condicao, erro) {
  for (let i = 0; i < 100; i++) {
    const resultado = condicao();
    if (resultado) return resultado;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(erro);
}

const assinatura = () =>
  [...document.querySelectorAll("tr.sales-table-row")].map((l) => l.textContent).join("|");
const paginaAtual = () =>
  document.querySelector(".table-pagination [aria-current=page]")?.textContent;

async function lerTodasAsPaginas() {
  const contador = await esperar(
    () => document.querySelector(".sales-counter__text"),
    "não encontrei a lista de vendas. A página pode ter mudado.",
  );
  const total = parseInt(contador.textContent.replace(/\./g, ""), 10);
  if (total === 0) return [];
  await esperar(assinatura, "a lista de vendas não carregou.");

  // Se clicar em "Seguinte" recarregasse a página, isto evita um ciclo sem fim.
  if (sessionStorage.getItem(TRAVA)) {
    sessionStorage.removeItem(TRAVA);
    throw new Error("a página recarregou no meio da leitura.");
  }
  sessionStorage.setItem(TRAVA, "1");
  try {
    const linhas = lerLinhas(document);
    for (;;) {
      const seguinte = document.querySelector(
        '.table-pagination [data-andes-pagination-control="next"]:not([data-andes-state="disabled"])',
      );
      if (!seguinte || linhas.length >= total) break;
      const [antes, pagina] = [assinatura(), paginaAtual()];
      avisar(`lendo as vendas... ${linhas.length} de ${total}`);
      seguinte.click();
      await esperar(
        () => paginaAtual() !== pagina && assinatura() && assinatura() !== antes,
        "a próxima página da lista não carregou.",
      );
      linhas.push(...lerLinhas(document));
    }
    // Nunca enviar uma leitura pela metade.
    if (linhas.length !== total) throw new Error(`li ${linhas.length} vendas, mas a página mostra ${total}.`);
    return linhas;
  } finally {
    sessionStorage.removeItem(TRAVA);
  }
}

async function atualizar() {
  const { logado, ultimo } = await chrome.runtime.sendMessage({ tipo: "situacao" });
  const pedida = location.hash === "#verso-atualizar";
  if (!logado) return avisar("clique no ícone da extensão e entre com seu usuário do CRM.");
  if (!pedida && ultimo && Date.now() - ultimo.quando < UMA_HORA) return;

  try {
    avisar("lendo as vendas...");
    const linhas = await lerTodasAsPaginas();
    const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    const resposta = await chrome.runtime.sendMessage({
      tipo: "importar",
      pedidos: montarPedidos(linhas, hoje),
    });
    if (resposta.erro) throw new Error(resposta.erro);
    avisar(`pronto! ${linhas.length} vendas enviadas ao CRM.`);
    setTimeout(() => aviso.remove(), 8000);
  } catch (e) {
    avisar(`não atualizei o CRM: ${e.message}`);
  }
}

atualizar();
