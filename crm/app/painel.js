// Entrada do CRM: login, convite e troca de abas.
import * as api from "./api.js";
import * as assinaturas from "./assinaturas.js";
import * as clientes from "./clientes.js";
import * as comissoes from "./comissoes.js";
import * as custos from "./custos.js";
import * as equipe from "./equipe.js";
import * as mei from "./mei.js";
import * as produtos from "./produtos.js";
import { $, NIVEIS, aoEnviar, tentar } from "./tela.js";
import * as vendas from "./vendas.js";

const TELAS = { vendas, produtos, clientes, comissoes, custos, assinaturas, mei, equipe };

function mostrarEntrada(formulario, aviso = "") {
  $("painel").hidden = true;
  $("entrada").hidden = false;
  for (const id of ["form-entrar", "form-senha"]) $(id).hidden = id !== formulario;
  $(formulario).querySelector(".aviso").textContent = aviso;
  $(formulario).querySelector("input").focus();
}

let nivel = null;

/** No celular, o menu fica recolhido atrás do botão. */
function abrirMenu(aberto) {
  $("lateral").classList.toggle("aberto", aberto);
  $("menu").setAttribute("aria-expanded", aberto);
}

async function abrirTela() {
  const pedida = location.hash.slice(1);
  const tela = TELAS[pedida] && (pedida !== "equipe" || nivel === "super") ? pedida : "comissoes";
  for (const id of Object.keys(TELAS)) $(id).hidden = id !== tela;
  for (const a of document.querySelectorAll("nav a")) {
    if (a.hash === `#${tela}`) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  abrirMenu(false);
  await tentar(TELAS[tela].carregar);
}

async function abrirPainel() {
  nivel = await api.funcao("meu_nivel");
  if (!nivel) {
    await api.sair();
    throw new Error("Este usuário não tem acesso ao CRM.");
  }
  $("menu-ajustes").hidden = nivel !== "super";
  $("meu-nivel").textContent = NIVEIS[nivel];
  // Só esconde os botões. Quem impede a alteração é o banco.
  $("painel").classList.toggle("so-leitura", nivel === "membro");
  $("entrada").hidden = true;
  $("painel").hidden = false;
  await abrirTela();
}

async function iniciar() {
  const convite = location.hash.match(/^#convite=([\w-]+)$/)?.[1];
  if (convite) {
    codigoConvite = convite;
    history.replaceState(null, "", location.pathname);
    return mostrarEntrada("form-senha");
  }
  if (!api.temSessao()) return mostrarEntrada("form-entrar");
  try {
    await abrirPainel();
  } catch (e) {
    mostrarEntrada("form-entrar", e.message);
  }
}

let codigoConvite;

aoEnviar($("form-entrar"), async ({ email, senha }) => {
  await api.entrar(email, senha);
  await abrirPainel();
});
aoEnviar($("form-senha"), async ({ senha, repetida }) => {
  if (senha !== repetida) throw new Error("As duas senhas estão diferentes.");
  // Se a senha for recusada, o código já foi usado: a segunda tentativa só troca a senha.
  if (codigoConvite) {
    await api.abrirConvite(codigoConvite);
    codigoConvite = undefined;
  }
  await api.criarSenha(senha);
  await abrirPainel();
});
$("menu").addEventListener("click", () => abrirMenu(!$("lateral").classList.contains("aberto")));
$("sair").addEventListener("click", async () => {
  await api.sair();
  location.replace(location.pathname);
});
document.addEventListener("login-vencido", (e) => mostrarEntrada("form-entrar", e.detail));
addEventListener("hashchange", () => {
  if (location.hash.startsWith("#convite=")) iniciar();
  else if (!$("painel").hidden) abrirTela();
});

iniciar();
