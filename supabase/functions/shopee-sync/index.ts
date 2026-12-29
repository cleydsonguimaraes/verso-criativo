// Edge Function do Supabase: puxa as comissões da Shopee e grava no CRM.
// Chamada de hora em hora pelo agendador (supabase/migrations).
import { createClient } from "npm:@supabase/supabase-js@2";
import { type Banco, lerContas, sincronizar } from "./sincronizar.ts";

function chaveDoBanco(): string {
  const novas = Deno.env.get("SUPABASE_SECRET_KEYS");
  const chave = (novas && JSON.parse(novas).default) ||
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!chave) throw new Error("O Supabase não forneceu a chave do banco");
  return chave;
}

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, chaveDoBanco(), {
  auth: { persistSession: false },
});

async function tokenConfere(recebido: string | null): Promise<boolean> {
  if (!recebido) return false;
  const { data, error } = await supabase.rpc("sync_token_confere", { recebido });
  if (error) console.error("Erro ao conferir o token:", error.message);
  return data === true;
}

const banco: Banco = {
  async salvarPedidos(pedidos) {
    const { error } = await supabase
      .from("afiliado_pedidos")
      .upsert(pedidos, { onConflict: "conta_id,pedido_id" });
    if (error) throw new Error(`Erro ao gravar pedidos: ${error.message}`);
  },
  async registrar(linha) {
    const { error } = await supabase.from("sincronizacoes").insert(linha);
    if (error) throw new Error(`Erro ao gravar o diário: ${error.message}`);
  },
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Use POST", { status: 405 });
  if (!(await tokenConfere(req.headers.get("x-sync-token")))) {
    return new Response("Não autorizado", { status: 401 });
  }
  try {
    const contas = lerContas((nome) => Deno.env.get(nome));
    const resultados = await sincronizar(contas, banco);
    return Response.json(resultados, { status: resultados.every((r) => r.ok) ? 200 : 502 });
  } catch (e) {
    console.error(e);
    return Response.json({ erro: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
});
