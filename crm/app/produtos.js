// Aba Produtos: o catálogo da loja.
import * as api from "./api.js";
import {
  $, abrirFormulario, acoes, botao, cartao, confirmar, contar, el, linha, preencher, reais, selo, semAcento,
} from "./tela.js";

const CATEGORIAS = ["Festas", "Volta às Aulas", "PETs", "Empresas", "Natal"];
const SITUACOES = {
  "no-site": (p) => p.ativo && p.preco != null,
  "sem-preco": (p) => p.preco == null,
  "sem-foto": (p) => !p.foto,
  ativos: (p) => p.ativo,
  inativos: (p) => !p.ativo,
};
let produtos = [];

const CAMPO_PRECO = { nome: "preco", rotulo: "Preço", tipo: "valor" };
const campos = (produto) => [
  { nome: "nome", rotulo: "Nome", tipo: "texto" },
  { nome: "categoria", rotulo: "Categoria", tipo: "opcoes", opcoes: CATEGORIAS },
  { ...CAMPO_PRECO, opcional: true },
  { nome: "unidade", rotulo: "O preço é por", tipo: "texto", opcional: true, nota: "Exemplo: unidade, 10 unidades, kit com 3 tags." },
  { nome: "arquivo", rotulo: "Foto", tipo: "foto", opcional: true, nota: produto?.foto ? "Escolha uma foto só se quiser trocar a atual." : "JPG, PNG ou WebP. O tamanho é ajustado sozinho." },
  { nome: "ativo", rotulo: "Ativo, à venda", tipo: "sim" },
  { nome: "descricao", rotulo: "Descrição", tipo: "longo", opcional: true, extra: true },
  { nome: "opcoes", rotulo: "Opções para o cliente escolher", tipo: "lista", opcional: true, extra: true, nota: "Uma por linha." },
  { nome: "prazo", rotulo: "Prazo de produção", tipo: "texto", opcional: true, extra: true },
  { nome: "subtema", rotulo: "Grupo", tipo: "texto", opcional: true, extra: true, nota: "Separa os produtos da mesma categoria. Exemplo: Kits Completos." },
  { nome: "destaque", rotulo: "Selo de destaque", tipo: "texto", opcional: true, extra: true },
  { nome: "exemplo_pedido", rotulo: "Exemplo de pedido", tipo: "texto", opcional: true, extra: true },
];

function editar(produto) {
  abrirFormulario({
    titulo: produto ? "Editar produto" : "Adicionar produto",
    campos: campos(produto),
    valores: produto ?? { ativo: true, categoria: $("produtos-categoria").value || CATEGORIAS[0] },
    salvar: async ({ arquivo, ...dados }) => {
      await api.comFoto(arquivo, produto?.foto, (foto) => api.salvar("produtos", { ...dados, foto }, produto?.id));
      await carregar();
    },
  });
}

function definirPreco(produto) {
  abrirFormulario({
    titulo: produto.nome,
    campos: [{ ...CAMPO_PRECO, nota: produto.unidade ? `Como é vendido: ${produto.unidade}.` : "" }],
    salvar: async (dados) => {
      await api.salvar("produtos", dados, produto.id);
      await carregar();
    },
  });
}

async function excluir(p) {
  if (!(await confirmar("Excluir o produto?", `${p.nome}. A foto também é apagada. Para só tirar de venda, desmarque "Ativo" em Editar.`, "Excluir"))) return;
  await api.apagar("produtos", p.id);
  if (p.foto) await api.apagarFoto(p.foto);
  await carregar();
}

/** Foto e nome. O resto do cadastro só aparece ao abrir. */
function nome(p) {
  const detalhes = [
    ["Descrição", p.descricao], ["Opções", p.opcoes.join("; ")], ["Prazo", p.prazo],
    ["Grupo", p.subtema], ["Selo", p.destaque], ["Exemplo de pedido", p.exemplo_pedido],
  ].filter(([, texto]) => texto);
  return el("td", { className: "nome" }, el("div", { className: "produto" },
    p.foto ? el("img", { src: api.linkDaFoto(p.foto), alt: "", loading: "lazy" }) : el("span", { className: "sem-foto" }, "Sem foto"),
    detalhes.length
      ? el("details", {}, el("summary", {}, p.nome), el("dl", {}, ...detalhes.flatMap(([t, d]) => [el("dt", {}, t), el("dd", {}, d)])))
      : p.nome));
}

function mostrar() {
  const busca = semAcento($("produtos-busca").value.trim());
  const categoria = $("produtos-categoria").value;
  const situacao = SITUACOES[$("produtos-situacao").value] ?? (() => true);
  const achados = produtos.filter((p) => (!categoria || p.categoria === categoria) && situacao(p) && semAcento(p.nome).includes(busca));
  $("produtos-contagem").textContent = contar(achados.length, "produto", "produtos");
  preencher("produtos-lista", achados.map((p) => linha(
    nome(p), p.categoria,
    p.ativo ? selo("Ativo", "bom") : selo("Inativo", "fraco"),
    p.preco == null
      ? el("td", { className: "n" }, el("span", { className: "espera so-membro" }, "Sem preço"),
        botao("Definir preço", () => definirPreco(p), { className: "editar", ariaLabel: `Definir preço de ${p.nome}` }))
      : el("td", { className: "n" }, reais(p.preco), el("small", {}, p.unidade ?? "")),
    acoes(botao("Editar", () => editar(p)), botao("Excluir", () => excluir(p), { className: "perigo" })),
  )), "Nenhum produto aqui.");
}

export async function carregar() {
  produtos = await api.ler("produtos?select=*&order=nome,id");
  const quantos = (situacao) => String(produtos.filter(SITUACOES[situacao]).length);
  $("produtos-resumo").replaceChildren(
    cartao("No site", quantos("no-site"), `De ${contar(produtos.length, "cadastrado", "cadastrados")}`),
    cartao("Sem preço", quantos("sem-preco"), "Não aparecem no site"),
    cartao("Sem foto", quantos("sem-foto")),
  );
  mostrar();
}

$("produtos-categoria").append(...CATEGORIAS.map((c) => new Option(c, c)));
for (const id of ["produtos-busca", "produtos-categoria", "produtos-situacao"]) $(id).addEventListener("input", mostrar);
$("novo-produto").addEventListener("click", () => editar());
