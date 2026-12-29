const el = (id) => document.getElementById(id);

async function pedir(mensagem) {
  const resposta = await chrome.runtime.sendMessage(mensagem);
  if (resposta.erro) throw new Error(resposta.erro);
  return resposta;
}

async function mostrar() {
  const { logado, ultimo } = await pedir({ tipo: "situacao" });
  el("login").hidden = logado;
  el("painel").hidden = !logado;
  el("ultimo").textContent = ultimo
    ? `Última atualização: ${new Date(ultimo.quando).toLocaleString("pt-BR")} (${ultimo.pedidos} pedidos)`
    : "Ainda não atualizou nenhuma vez.";
}

el("login").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  el("erro").textContent = "";
  try {
    await pedir({ tipo: "entrar", email: el("email").value.trim(), senha: el("senha").value });
    el("senha").value = "";
    await mostrar();
  } catch (e) {
    el("erro").textContent = e.message;
  }
});

el("sair").addEventListener("click", async () => {
  await pedir({ tipo: "sair" });
  await mostrar();
});

// Abre as Métricas com os últimos 180 dias, o maior período que a página oferece.
el("atualizar").addEventListener("click", () => {
  const dia = (atras) =>
    new Date(Date.now() - atras * 864e5).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) +
    "T00:00:00.000-03:00";
  const url = new URL("https://www.mercadolivre.com.br/afiliados/dashboard");
  url.searchParams.set("filter_time_range", `${dia(180)}--${dia(0)}`);
  url.hash = "verso-atualizar";
  chrome.tabs.create({ url: url.href });
});

mostrar();
