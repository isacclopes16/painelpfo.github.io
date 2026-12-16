const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require('node:fs');
require("../avisos.js");
const inicio="2026-12-16",fim="2026-12-18",data="2026-12-16T12:00:00Z",ts=Date.parse(data);
const aviso={id:"abc",inicio,fim,posicao:1,paginas:["1","2","3"],segundos:10,atualizado_em:data};
const mostrar=(p,ms,base=true,dia=inicio)=>AvisosTV.selecionar([aviso],p,ts+ms,dia,base)?.url;
test("só a TV física selecionada recebe o aviso, mesmo em espelho ou parede",()=>{
 for(let ms=0;ms<100000;ms+=150)assert.equal(mostrar(2,ms),undefined);
 assert.equal(mostrar(1,0),"1");
});
test("rotação com indicadores e retorno automático",()=>{
 assert.deepEqual([0,9999,10000,20000,30000,89999,90000].map(ms=>mostrar(1,ms)),["1","1","2","3",undefined,undefined,"1"]);
});
test("sem indicadores o último slide volta ao primeiro, respeitando a vigência",()=>{
 assert.equal(mostrar(1,30000,false),"1");assert.equal(mostrar(1,10000,false,"2026-12-15"),undefined);
 assert.equal(mostrar(1,10000,false,"2026-12-19"),undefined);
});
async function simular(perfil,corpo,token="teste"){
 const {operar}=await import("../backend/operacoes.mjs");
 const {loginTV}=await import("../id-login.mjs");
 const chamadas=[];
 const cliente={auth:{getUser:async()=>({data:{user:{id:"abc",app_metadata:{portal_tv:"pfo"}}}})},rpc:async n=>({data:n==="tv_perfil_portal"?perfil:[{id:5,bloco:1}]})};
 const tabela={select(){return this},eq(){return this},maybeSingle:()=>({data:null}),insert:d=>{chamadas.push(d);return {}}};
 const servidor={from:()=>tabela,auth:{admin:{createUser:async d=>{chamadas.push(d);return {data:{user:{id:"nova"}}}},updateUserById:(id,d)=>{chamadas.push(d);return {}}}}};
 await operar({corpo,token,servidor,cliente,loginTV,trocar:async()=>true});return chamadas;
}
const cadastro={acao:"criar",email:"pessoa@example.invalid",nome:"Teste",area:"Industrial",perfil:"gestor",senha:crypto.randomUUID(),tvs:[{id:5,bloco:1}]};
test("cadastro individual sem senha na tabela de acesso ou reutilização de login de outro sistema",async()=>{
 const [conta,p]=await simular({admin:true},cadastro);
 assert.equal(conta.app_metadata.tv_inicial,true);assert.notEqual(conta.email,p.email);
 assert.equal(p.senha,undefined);assert.equal(p.todas,false);assert.deepEqual(p.destinos.tvs,cadastro.tvs);
});
test("RH recebe cobertura geral sem virar admin",async()=>{
 const [u,p]=await simular({admin:true},{...cadastro,perfil:"rh",tvs:[]});
 assert.equal(p.todas,true);assert.equal(u.app_metadata.admin,undefined);
});
test("bloqueia perfil sem acesso, gestor e RH no cadastro, inclusive primeiro acesso",async()=>{
 for(const p of [null,{admin:false,todas:false},{admin:false,todas:true},{admin:false,trocar:true}])
  await assert.rejects(simular(p,cadastro),e=>e.status===403);
 await assert.rejects(simular({admin:true},cadastro,""),e=>e.status===403);
});
test("recusa tela fora do setor, TV inexistente e gestor sem nenhuma tela",async()=>{
 for(const tvs of [[{id:5,bloco:2}],[{id:9,bloco:1}],[]])
  await assert.rejects(simular({admin:true},{...cadastro,tvs}),e=>[400,409].includes(e.status));
});
test("primeiro acesso troca senha somente do titular",async()=>{
 const r=await simular({trocar:true},{acao:"trocar",senha:crypto.randomUUID()});
 assert.deepEqual(r,[{app_metadata:{tv_inicial:false}}]);
});
test("cada controle do portal está no HTML uma única vez",()=>{
 const src=fs.readFileSync(__dirname+"/../portal.js","utf8"),html=fs.readFileSync(__dirname+"/../publicar.html","utf8");
 for(const [,id] of src.matchAll(/\$\("([\w-]+)"\)/g))assert.equal(html.split('id="'+id+'"').length,2,id);
});

test("a credencial pública das TVs corresponde à configuração do gateway",()=>{
 const site=fs.readFileSync(__dirname+"/../avisos.js","utf8");
 const edge=fs.readFileSync(__dirname+"/../backend/tv-painel.mjs","utf8");
 const publico=site.match(/const visitante="([^"]+)"/)[1];
 const payload=JSON.parse(Buffer.from(publico.split(".")[1],"base64url").toString());
 assert.equal(payload.role,"anon");
 const digest=require("node:crypto").createHash("sha256").update(publico).digest("hex");
 assert.ok(edge.includes(digest));
});
