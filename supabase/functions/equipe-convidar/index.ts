// Edge Function do Supabase: dá acesso de administrador a uma pessoa e devolve
// o código do link em que ela cria a própria senha. Chamada pela tela Equipe.
import { createClient } from "npm:@supabase/supabase-js@2";

function chaveDoBanco(): string {
  const novas = Deno.env.get("SUPABASE_SECRET_KEYS");
  const chave = (novas && JSON.parse(novas).default) ||
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!chave) throw new Error("O Supabase não forneceu a chave do banco");
  return chave;
}

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, chaveDoBanco(), {
  auth: { persistSession: false, autoRefreshToken: false },
});

// Liberado para qualquer origem porque quem autoriza é o login, não o site.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
};
const responder = (corpo: unknown, status = 200) =>
  Response.json(corpo, { status, headers: CORS });

async function ePrincipal(req: Request): Promise<boolean> {
  const token = req.headers.get("authorization")?.replace(/^Bearer /i, "");
  if (!token) return false;
  const { data: { user } } = await supabase.auth.getUser(token);
  if (!user) return false;
  const { data, error } = await supabase.from("administradores")
    .select("principal").eq("user_id", user.id).maybeSingle();
  if (error) throw error;
  return data?.principal === true;
}

async function gerarLink(email: string) {
  const { data, error } = await supabase.auth.admin.generateLink({ type: "recovery", email });
  if (error) throw error;
  return data;
}

async function convidar(nome: string, email: string): Promise<string> {
  const senhaAleatoria = () => crypto.randomUUID() + crypto.randomUUID();
  const { error } = await supabase.auth.admin.createUser({ email, password: senhaAleatoria() });
  if (error && error.code !== "email_exists") throw error;

  let link = await gerarLink(email);
  // Conta que já existia sem o e-mail confirmado pode ter sido criada por outra
  // pessoa: a senha dela deixa de valer antes de o acesso ser liberado.
  if (error && !link.user.email_confirmed_at) {
    const troca = await supabase.auth.admin.updateUserById(link.user.id, { password: senhaAleatoria() });
    if (troca.error) throw troca.error;
    link = await gerarLink(email);
  }

  const gravacao = await supabase.from("administradores").upsert({ user_id: link.user.id, nome });
  if (gravacao.error) throw gravacao.error;
  return link.properties.hashed_token;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return responder({ message: "Use POST" }, 405);
  try {
    if (!(await ePrincipal(req))) {
      return responder({ message: "Só o administrador principal gerencia a equipe" }, 403);
    }
    const corpo = await req.json().catch(() => null);
    const nome = String(corpo?.nome ?? "").trim();
    const email = String(corpo?.email ?? "").trim().toLowerCase();
    if (!nome || nome.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return responder({ message: "Preencha o nome e um e-mail válido" }, 400);
    }
    return responder({ codigo: await convidar(nome, email) });
  } catch (e) {
    console.error(e);
    return responder({ message: "Não consegui liberar o acesso. Tente de novo." }, 500);
  }
});
