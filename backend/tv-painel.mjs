import {createClient} from "npm:@supabase/supabase-js@2.120.1";
import {loginTV} from "./id-login.mjs";
import {operar} from "./operacoes.mjs";

const url=Deno.env.get("SUPABASE_URL"), key=Deno.env.get("SUPABASE_ANON_KEY");
const opcoes={auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}};
const servidor=createClient(url,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),opcoes);
const origem="https://isacclopes16.github.io";
const headers={
  "Access-Control-Allow-Origin":origem, "Access-Control-Allow-Methods":"POST, OPTIONS",
  "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
  "Cache-Control":"no-store", "Vary":"Origin"
};
// O gateway valida a assinatura JWT. A TV usa a chave pública anon do site,
// que pode diferir da chave que o ambiente de execução oferece aos clientes internos.
async function credencialTV(jwt) {
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(jwt));
  const hex=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
  return hex==="6506fc6cc1c31b280b91f86426ee18d7d06066ce182266b02e9971a9e279bfc9";
}
Deno.serve(async req=>{
  const resposta=(data,status=200)=>Response.json(data,{status,headers});
  if (req.headers.has("origin") && req.headers.get("origin")!==origem) return resposta({erro:"Origem inválida."},403);
  if (req.method==="OPTIONS") return new Response("ok",{headers});
  if (req.method!=="POST" || !req.headers.get("content-type")?.startsWith("application/json")) return resposta({},405);
  const bearer=req.headers.get("Authorization")||"";
  const token=bearer.match(/^Bearer ([-\w.]+)$/i)?.[1];
  try {
    const raw=await req.text();
    if (raw.length>24000) return resposta({erro:"Dados muito longos."},413);
    const corpo=JSON.parse(raw);
    if(!token)return resposta({erro:"Credencial ausente."},401);
    if(corpo.acao==="exibir"&&!await credencialTV(token)){
      console.warn("Chave pública de exibição divergente");
      return resposta({erro:"Credencial inválida."},403);
    }
    const cliente=createClient(url,key,{...opcoes,global:{headers:{Authorization:bearer}}});
    const trocar=async password=>{
      const r=await fetch(url+"/auth/v1/user",{method:"PUT",headers:{Authorization:bearer,apikey:key,"Content-Type":"application/json"},body:JSON.stringify({password})});
      return r.ok;
    };
    const resultado=await operar({corpo,token,servidor,cliente,loginTV,trocar});
    return resposta(resultado);
  } catch (e) {
    if (e?.publico) return resposta({erro:e.publico},e.status);
    console.warn("Falha do portal",e?.code||e?.name||"erro");
    return resposta({erro:"Não foi possível concluir. Confira os dados e tente novamente."},500);
  }
});
