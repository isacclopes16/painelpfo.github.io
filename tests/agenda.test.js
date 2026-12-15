// node --test tests/agenda.test.js
const test=require("node:test");
const assert=require("node:assert/strict");
require("../painel.js");
const {plano,modo,controle,corte,gerarChave,cifrar,decifrar}=PFO;
const bloco={grade:"2x1",parede_min:10};
const t=Date.parse("2026-01-01T15:00:00.000Z");
const a={id:1,telas:[1],duracao_seg:20};
const b={id:2,telas:[2],duracao_seg:30};
const p={id:3,telas:[],parede:true,duracao_seg:10};
const todos=[a,b,p];

test("somente panoramas nunca deixa relógio entre as imagens",()=>{
  for(let ms=0;ms<650000;ms+=200) assert.equal(plano(bloco,[p],t+ms).conjunto.item,p);
});
test("grade 2x1 forma um quadro de 3840 por 1080",()=>{
  assert.deepEqual(corte("2x1",1,1920,1080),{width:"3840px",height:"1080px",left:"0px",top:"0px"});
  assert.equal(corte("2x1",2,1920,1080).left,"-1920px");
  assert.deepEqual(corte("2x2",4,800,450),{width:"1600px",height:"900px",left:"-800px",top:"-450px"});
});
test("filas individuais e espelho ignoram a rotação panorâmica",()=>{
  const separado=plano({...bloco,modo_exibicao:"separadas"},todos,t);
  assert.equal(separado.conjunto,null);
  assert.equal(separado.individual(1).item,a);
  assert.equal(separado.individual(2).item,b);
  const espelho=plano({...bloco,modo_exibicao:"espelho"},todos,t);
  assert.deepEqual(espelho.individual(1),espelho.individual(2));
  assert.equal(plano({...bloco,modo_exibicao:"panorama"},todos,t).conjunto.item,p);
});
test("automático com intervalo zero mantém os relatórios e os panoramas",()=>{
  const cfg={...bloco,parede_min:0};
  assert.equal(plano(cfg,todos,29000).conjunto,null);
  assert.equal(plano(cfg,todos,31000).conjunto.item,p);
  assert.equal(plano(cfg,todos,40000).conjunto,null);
});
test("uma nova publicação começa no destino correto, sem esperar a fila",()=>{
  const nova={...p,id:4,atualizado_em:new Date(t).toISOString()};
  assert.equal(plano(bloco,[...todos,nova],t+35).conjunto.item,nova);
  const ultima={...b,id:5,atualizado_em:new Date(t+80).toISOString()};
  const fila=plano(bloco,[...todos,nova,ultima],t+105);
  assert.equal(fila.conjunto,null);
  assert.equal(fila.individual(1).item,a);
  assert.equal(fila.individual(2).item,ultima);
});
test("identifica apenas as composições de controle",()=>{
  const c={tipo:"montado",telas:[],layout:{pfo:"exibicao-v3",modo:"espelho"}};
  assert.ok(controle(c));assert.equal(modo([p,c]),"espelho");
  assert.equal(modo([{...c,ativo:false}]),"auto");
  assert.equal(modo([{...c,telas:[1]}]),"auto");
});
test("endereços cifrados exigem a chave privada e não expõem o endereço",async()=>{
  const chave=gerarChave(), link="https://exemplo.invalid/relatorio";
  const pacote=await cifrar(chave,link);
  assert.equal(pacote.includes("exemplo"),false);
  assert.equal(await decifrar(chave,pacote),link);
  await assert.rejects(decifrar(gerarChave(),pacote));
  await assert.rejects(decifrar(chave,pacote.replace("pfo1.","invalido.")));
});
