// Aba Equipe: quem tem acesso ao CRM. Só o Super Administrador vê.
import * as api from "./api.js";
import { $, NIVEIS, aoEnviar, botao, confirmar, diaHora, el, selo } from "./tela.js";

async function darAcesso(nome, email, nivel) {
  const { codigo } = await api.convidar(nome, email, nivel);
  $("link").value = `${location.origin}${location.pathname}#convite=${codigo}`;
  $("link-titulo").textContent = `Link de acesso de ${nome}`;
  $("copiar").textContent = "Copiar link";
  $("link-pronto").hidden = false;
  $("link-titulo").focus();
  await carregar();
}

export async function carregar() {
  const pessoas = await api.funcao("equipe");
  $("pessoas").replaceChildren(...pessoas.map((p) => {
    const nome = p.nome || p.email;
    const tirar = async () => {
      if (!(await confirmar("Tirar o acesso?", `${nome} deixa de ver o CRM na mesma hora. Você pode dar acesso de novo depois.`, "Tirar acesso"))) return;
      await api.funcao("remover_da_equipe", { alvo: p.user_id });
      $("link-pronto").hidden = true;
      await carregar();
    };
    const outro = p.nivel === "membro" ? "administrador" : "membro";
    const mudar = async () => {
      const passa = outro === "membro" ? "só vai poder ver os dados, sem alterar nada" : "vai poder ver e alterar tudo, menos a equipe";
      if (!(await confirmar(`Mudar para ${NIVEIS[outro]}?`, `${nome} ${passa}.`, "Mudar"))) return;
      await api.funcao("mudar_nivel", { alvo: p.user_id, novo: outro });
      await carregar();
    };
    return el("li", {},
      el("div", {}, el("b", {}, nome), selo(NIVEIS[p.nivel], p.nivel === "membro" ? "fraco" : "bom"),
        el("small", {}, [p.nome && p.email, p.ultimo_acesso ? `último login em ${diaHora(p.ultimo_acesso)}` : "ainda não entrou"].filter(Boolean).join(", "))),
      el("div", { className: "acoes" },
        botao("Link de nova senha", () => darAcesso(nome, p.email), { ariaLabel: `Gerar link de nova senha para ${nome}` }),
        ...(p.nivel === "super" ? [] : [
          botao(`Mudar para ${NIVEIS[outro]}`, mudar, { ariaLabel: `Mudar ${nome} para ${NIVEIS[outro]}` }),
          botao("Tirar acesso", tirar, { className: "perigo", ariaLabel: `Tirar acesso de ${nome}` }),
        ])));
  }));
}

aoEnviar($("form-convite"), ({ nome, email, nivel }) => darAcesso(nome.trim(), email.trim(), nivel));
$("copiar").addEventListener("click", async () => {
  await navigator.clipboard.writeText($("link").value).catch(() => {
    $("link").select();
    document.execCommand("copy");
  });
  $("copiar").textContent = "Copiado";
});
