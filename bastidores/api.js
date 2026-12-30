// Conversa com o Supabase: login e leitura dos dados.
// A chave é pública por natureza: quem protege os dados são as regras do banco.
export const URL_CRM = "https://aspqpcoemlbtrsazlmef.supabase.co";
const CHAVE_PUBLICA = "sb_publishable_zfGW7BxaGrGIFLTFpN3CRw_PBLkM4X2";
const GUARDADO = "verso-crm-sessao";

const lerSessao = () => JSON.parse(localStorage.getItem(GUARDADO) ?? "null");

async function chamar(caminho, { metodo = "POST", corpo, token } = {}) {
  let resposta;
  try {
    resposta = await fetch(URL_CRM + caminho, {
      method: metodo,
      headers: {
        apikey: CHAVE_PUBLICA,
        ...(corpo && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: corpo && JSON.stringify(corpo),
    });
  } catch {
    throw new Error("Sem conexão com o CRM. Confira a internet e tente de novo.");
  }
  const json = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    const erro = new Error(json?.message ?? json?.msg ?? `O CRM respondeu ${resposta.status}.`);
    erro.status = resposta.status;
    erro.codigo = json?.error_code;
    throw erro;
  }
  return json;
}

function guardar(json) {
  const sessao = {
    token: json.access_token,
    renovar: json.refresh_token,
    vence: Date.now() + json.expires_in * 1000,
  };
  localStorage.setItem(GUARDADO, JSON.stringify(sessao));
  return sessao;
}

export class LoginVencido extends Error {}

// Um pedido por vez, também entre abas: o código de renovar só vale uma vez.
function tokenValido() {
  return navigator.locks.request(GUARDADO, async () => {
    const sessao = lerSessao();
    if (!sessao) throw new LoginVencido("Entre de novo para continuar.");
    if (sessao.vence - Date.now() > 60_000) return sessao.token;
    try {
      return guardar(await chamar("/auth/v1/token?grant_type=refresh_token", {
        corpo: { refresh_token: sessao.renovar },
      })).token;
    } catch (e) {
      if (!(e.status >= 400 && e.status < 500) || e.status === 429) throw e;
      localStorage.removeItem(GUARDADO);
      throw new LoginVencido("Seu login venceu. Entre de novo.");
    }
  });
}

async function autenticado(caminho, opcoes) {
  try {
    return await chamar(caminho, { ...opcoes, token: await tokenValido() });
  } catch (e) {
    if (e.status !== 401) throw e;
    localStorage.removeItem(GUARDADO);
    throw new LoginVencido("Seu login venceu. Entre de novo.");
  }
}

export const temSessao = () => lerSessao() !== null;
export const funcao = (nome, corpo = {}) => autenticado(`/rest/v1/rpc/${nome}`, { corpo });
export const convidar = (nome, email) => autenticado("/functions/v1/equipe-convidar", { corpo: { nome, email } });

/** Lê todas as linhas. O Supabase entrega no máximo 1000 por vez. */
export async function ler(consulta) {
  const linhas = [];
  while (true) {
    const parte = await autenticado(`/rest/v1/${consulta}&limit=1000&offset=${linhas.length}`, { metodo: "GET" });
    linhas.push(...parte);
    if (parte.length < 1000) return linhas;
  }
}

export async function entrar(email, senha) {
  try {
    guardar(await chamar("/auth/v1/token?grant_type=password", { corpo: { email, password: senha } }));
  } catch (e) {
    throw e.codigo === "invalid_credentials" ? new Error("E-mail ou senha incorretos.") : e;
  }
}

export async function sair() {
  const sessao = lerSessao();
  localStorage.removeItem(GUARDADO);
  if (sessao) await chamar("/auth/v1/logout?scope=local", { token: sessao.token }).catch(() => {});
}

/** Troca o código do link, que só vale uma vez, por um login. */
export async function abrirConvite(codigo) {
  try {
    guardar(await chamar("/auth/v1/verify", { corpo: { type: "recovery", token_hash: codigo } }));
  } catch (e) {
    throw e.status === 403 ? new Error("Este link venceu ou já foi usado. Peça um novo ao administrador principal.") : e;
  }
}

export async function criarSenha(senha) {
  try {
    await autenticado("/auth/v1/user", { metodo: "PUT", corpo: { password: senha } });
  } catch (e) {
    if (e.codigo === "weak_password") throw new Error("Senha fraca. Use uma mais longa, com letras e números.");
    if (e.codigo === "same_password") throw new Error("Escolha uma senha diferente da atual.");
    throw e;
  }
}
