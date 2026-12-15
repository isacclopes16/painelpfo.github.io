const test=require("node:test");
const assert=require("node:assert/strict");
require("../painel.js");
require("../acesso.js");
const A=AcessoTV;
test("o pedido público é temporário e não contém o segredo do bloco",async()=>{
  const s=PFO.gerarChave(),{pedido:q}=await A.abrir(s);
  assert.ok(A.valido(q));assert.ok(!A.valido(q,q.ate));
  assert.ok(!JSON.stringify(q).includes(s));
  assert.ok(await A.confere(q,s));
  assert.ok(!await A.confere(q,PFO.gerarChave()));
  assert.ok(!await A.confere({...q,sessao:PFO.gerarChave()},s));
  assert.ok(!await A.confere({...q,ate:Date.now()-1},s));
  assert.ok(A.ehPedido({layout:q,tipo:"montado",telas:[],parede:false}));
  assert.ok(!A.ehPedido({layout:q,tipo:"montado",telas:[1],parede:false}));
});
test("confere o mesmo PIN nas duas pontas e não distribui a chave a outra janela com o mesmo código",async()=>{
  const s=PFO.gerarChave(),{admin:a,pedido:q}=await A.abrir(s);
  const tv=await A.par(),outra=await A.par();
  assert.equal(tv.privada.extractable,false);
  const adm=await A.combinar(a,tv.publica,q,1,1,"TV01");
  const destino=await A.combinar(tv,a.publica,q,1,1,"TV01");
  assert.deepEqual(adm,destino);assert.match(adm.pin,/^\d{6}$/);
  const msg=await PFO.cifrar(adm.chave,s);
  assert.equal(await PFO.decifrar(destino.chave,msg),s);
  for(const params of [[outra,1,1,"TV01"],[tv,1,2,"TV01"],[tv,2,1,"TV01"],[tv,1,1,"TV02"]]){
    const [local,...ctx]=params;
    const rec=await A.combinar(local,a.publica,q,...ctx);
    await assert.rejects(PFO.decifrar(rec.chave,msg));
  }
  const novo=await A.abrir(s);
  const rec=await A.combinar(tv,novo.admin.publica,novo.pedido,1,1,"TV01");
  await assert.rejects(PFO.decifrar(rec.chave,msg));
  await assert.rejects(A.combinar(tv,a.publica,{...q,ate:Date.now()-100},1,1,"TV01"));
});
test("um terceiro não substitui a chave pública do administrador e não forja a confirmação",async()=>{
  const s=PFO.gerarChave(),{admin:a,pedido:q}=await A.abrir(s);
  const tv=await A.par(),terceiro=await A.par();
  await assert.rejects(A.combinar(tv,terceiro.publica,q,1,1,"TV01"));
  await assert.rejects(A.combinar(a,"invalida",q,1,1,"TV01"));
  assert.notEqual(A.contexto(q,1,1,"TV01"),A.contexto(q,1,2,"TV02"));
  assert.notEqual(await PFO.decifrar(s,q.prova),"recebido."+A.contexto(q,1,1,"TV01"));
});
