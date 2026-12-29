// Guarda o login do CRM e envia as vendas ao Supabase.
// A chave abaixo é pública por natureza: quem protege os dados são as regras do banco.
const URL_CRM = "https://aspqpcoemlbtrsazlmef.supabase.co";
const CHAVE_PUBLICA = "sb_publishable_zfGW7BxaGrGIFLTFpN3CRw_PBLkM4X2";

// Só a extensão lê o login guardado; as páginas abertas, não.
chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });

async function chamar(caminho, corpo, token) {
  const resposta = await fetch(URL_CRM + caminho, {
    method: "POST",
    headers: {
      apikey: CHAVE_PUBLICA,
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(corpo),
  });
  const json = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    const erro = new Error(json?.message ?? json?.msg ?? `o CRM respondeu ${resposta.status}`);
    erro.status = resposta.status;
    throw erro;
  }
  return json;
}

async function guardarSessao(json) {
  const sessao = {
    token: json.access_token,
    renovar: json.refresh_token,
    vence: Date.now() + json.expires_in * 1000,
  };
  await chrome.storage.local.set({ sessao });
  return sessao;
}

async function tokenValido() {
  const { sessao } = await chrome.storage.local.get("sessao");
  if (!sessao) throw new Error("entre com seu usuário do CRM no ícone da extensão.");
  if (sessao.vence - Date.now() > 60_000) return sessao.token;
  try {
    const json = await chamar("/auth/v1/token?grant_type=refresh_token", { refresh_token: sessao.renovar });
    return (await guardarSessao(json)).token;
  } catch (e) {
    if (e.status >= 400 && e.status < 500 && e.status !== 429) {
      await chrome.storage.local.remove("sessao");
      throw new Error("seu login do CRM venceu. Entre de novo no ícone da extensão.");
    }
    throw e;
  }
}

const acoes = {
  async situacao() {
    const { sessao, ultimo } = await chrome.storage.local.get(["sessao", "ultimo"]);
    return { logado: Boolean(sessao), ultimo };
  },
  async entrar({ email, senha }) {
    try {
      await guardarSessao(await chamar("/auth/v1/token?grant_type=password", { email, password: senha }));
    } catch (e) {
      throw e.status === 400 ? new Error("E-mail ou senha incorretos.") : e;
    }
    return {};
  },
  async sair() {
    await chrome.storage.local.clear();
    return {};
  },
  async importar({ pedidos }) {
    const total = await chamar("/rest/v1/rpc/importar_mercado_livre", { pedidos }, await tokenValido());
    await chrome.storage.local.set({ ultimo: { quando: Date.now(), pedidos: total } });
    return {};
  },
};

chrome.runtime.onMessage.addListener((mensagem, _origem, responder) => {
  acoes[mensagem.tipo](mensagem).then(responder, (e) => responder({ erro: e.message }));
  return true;
});
