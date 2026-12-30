// Conversa com o Supabase: login e leitura dos dados.
// A chave é pública por natureza: quem protege os dados são as regras do banco.
export const URL_CRM = "https://aspqpcoemlbtrsazlmef.supabase.co";
const CHAVE_PUBLICA = "sb_publishable_zfGW7BxaGrGIFLTFpN3CRw_PBLkM4X2";
const GUARDADO = "verso-crm-sessao";

const lerSessao = () => JSON.parse(localStorage.getItem(GUARDADO) ?? "null");

async function chamar(caminho, { metodo = "POST", corpo, token, cabecalhos } = {}) {
  let resposta;
  try {
    resposta = await fetch(URL_CRM + caminho, {
      method: metodo,
      headers: {
        apikey: CHAVE_PUBLICA,
        ...(corpo && { "Content-Type": corpo instanceof Blob ? corpo.type : "application/json" }),
        ...cabecalhos,
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: corpo instanceof Blob ? corpo : corpo && JSON.stringify(corpo),
    });
  } catch {
    throw new Error("Sem conexão com o CRM. Confira a internet e tente de novo.");
  }
  const json = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    const erro = new Error(json?.message ?? json?.msg ?? `O CRM respondeu ${resposta.status}.`);
    erro.status = resposta.status;
    erro.codigo = json?.error_code ?? json?.code;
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
    if (e.codigo === "42501") throw new Error("Seu acesso não permite fazer isso.");
    if (e.codigo === "23514") throw new Error("Um dos campos tem um valor que não é aceito. Confira se o valor é maior que zero.");
    if (e.status !== 401) throw e;
    localStorage.removeItem(GUARDADO);
    throw new LoginVencido("Seu login venceu. Entre de novo.");
  }
}

export const temSessao = () => lerSessao() !== null;
export const funcao = (nome, corpo = {}) => autenticado(`/rest/v1/rpc/${nome}`, { corpo });
/** Sem `nivel`, quem já tem acesso continua no nível em que está. */
export const convidar = (nome, email, nivel) => autenticado("/functions/v1/equipe-convidar", { corpo: { nome, email, nivel } });

/** Lê todas as linhas. O Supabase entrega no máximo 1000 por vez. */
export async function ler(consulta) {
  const linhas = [];
  while (true) {
    const parte = await autenticado(`/rest/v1/${consulta}&limit=1000&offset=${linhas.length}`, { metodo: "GET" });
    linhas.push(...parte);
    if (parte.length < 1000) return linhas;
  }
}

/** Cria uma linha ou, com `id`, altera a que existe. Devolve a linha gravada. */
export async function salvar(tabela, valores, id) {
  const linhas = await autenticado(`/rest/v1/${tabela}${id ? `?id=eq.${id}` : ""}`, {
    metodo: id ? "PATCH" : "POST",
    corpo: valores,
    cabecalhos: { Prefer: "return=representation" },
  });
  if (!linhas.length) throw new Error("Este registro não existe mais. Atualize a página.");
  return linhas[0];
}

export const apagar = (tabela, id) => autenticado(`/rest/v1/${tabela}?id=eq.${id}`, { metodo: "DELETE" });

// Arquivos: `comprovantes` só abre por um link temporário; `produtos` é público.

const TIPOS_DE_ARQUIVO = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const ARQUIVOS_ACEITOS = Object.keys(TIPOS_DE_ARQUIVO).join(",");

async function enviarComprovante(arquivo) {
  const extensao = TIPOS_DE_ARQUIVO[arquivo.type];
  if (!extensao) throw new Error("O comprovante precisa ser PDF, JPG, PNG ou WebP.");
  if (arquivo.size > 10 * 1024 * 1024) throw new Error("O comprovante passa de 10 MB. Envie um arquivo menor.");
  return enviar("comprovantes", arquivo, extensao);
}

async function enviar(pasta, arquivo, extensao) {
  const caminho = `${crypto.randomUUID()}.${extensao}`;
  await autenticado(`/storage/v1/object/${pasta}/${caminho}`, { corpo: arquivo });
  return caminho;
}

// Se falhar, sobra um arquivo sem uso: não vale interromper quem está usando a tela.
const apagarDe = (pasta) => (caminho) =>
  autenticado(`/storage/v1/object/${pasta}/${caminho}`, { metodo: "DELETE" }).catch(console.error);
export const apagarComprovante = apagarDe("comprovantes");
export const apagarFoto = apagarDe("produtos");

/** Envia o arquivo novo, se houver, e chama `gravar` com o caminho que deve ficar. */
const trocarArquivo = (enviarNovo, apagarAntigo) => async (arquivo, anterior, gravar) => {
  if (!arquivo) return gravar(anterior ?? null);
  const novo = await enviarNovo(arquivo);
  try {
    await gravar(novo);
  } catch (e) {
    await apagarAntigo(novo);
    throw e;
  }
  if (anterior) await apagarAntigo(anterior);
};
export const comComprovante = trocarArquivo(enviarComprovante, apagarComprovante);
export const comFoto = trocarArquivo(enviarFoto, apagarFoto);

export const FOTOS_ACEITAS = "image/jpeg,image/png,image/webp";
export const linkDaFoto = (caminho) => `${URL_CRM}/storage/v1/object/public/produtos/${caminho}`;

/** Diminui a foto para o site abrir rápido. Refazer a imagem também tira o local onde ela foi feita. */
async function enviarFoto(arquivo) {
  const imagem = await createImageBitmap(arquivo).catch(() => {
    throw new Error("Não consegui abrir esta foto. Use JPG, PNG ou WebP.");
  });
  const escala = Math.min(1, 1200 / Math.max(imagem.width, imagem.height));
  const tela = document.createElement("canvas");
  tela.width = Math.max(1, Math.round(imagem.width * escala));
  tela.height = Math.max(1, Math.round(imagem.height * escala));
  const pincel = tela.getContext("2d");
  pincel.fillStyle = "#fff"; // JPG não tem fundo transparente.
  pincel.fillRect(0, 0, tela.width, tela.height);
  pincel.drawImage(imagem, 0, 0, tela.width, tela.height);
  return enviar("produtos", await new Promise((pronto) => tela.toBlob(pronto, "image/jpeg", 0.85)), "jpg");
}

export async function linkDoComprovante(caminho) {
  const { signedURL } = await autenticado(`/storage/v1/object/sign/comprovantes/${caminho}`, { corpo: { expiresIn: 60 } });
  return `${URL_CRM}/storage/v1${signedURL}`;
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
    throw e.status === 403 ? new Error("Este link venceu ou já foi usado. Peça um novo ao Super Administrador.") : e;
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
