const test=require("node:test");
const assert=require("node:assert/strict");
require("../painel.js");
require("../imagens.js");
const {analisar,alvo,original}=ImagensTV;
const bloco={grade:"2x1",res_w:1920,res_h:1080};
const tela=alvo(bloco,false),dupla=alvo(bloco,true);
test("preserva os bytes e o formato de cada arquivo, sem recodificar",async()=>{
  for(const [prefixo,tipo,ext] of [
    ["89504e470d0a1a0a","image/png","png"],
    ["ffd8ffe0","image/jpeg","jpg"],
    ["524946460000000057454250","image/webp","webp"],
    ["474946383961","image/gif","gif"]
  ]){
    const dados=Buffer.from(prefixo+"0102030405060708090a0b0c0d0e","hex");
    const entrada=new Blob([dados],{type:tipo});
    const r=await original(entrada);
    assert.equal(r.blob,entrada);
    assert.equal(r.ext,ext);assert.equal(r.tipo,tipo);
    assert.deepEqual(Buffer.from(await r.blob.arrayBuffer()),dados);
    const semTipo=await original(new Blob([dados]));
    assert.equal(semTipo.blob.type,tipo);
    assert.deepEqual(Buffer.from(await semTipo.blob.arrayBuffer()),dados);
  }
});
test("usa o limite de 50 MB e rejeita arquivos vazios, formatos inválidos e MIME incompatível",async()=>{
  const dados=new Blob([Buffer.from("89504e470d0a1a0a","hex")],{type:"image/png"});
  const limite=50*1024*1024;
  const arquivo={size:limite,type:dados.type,slice:(a,b)=>dados.slice(a,b)};
  assert.equal((await original(arquivo)).blob,arquivo);
  await assert.rejects(original({...arquivo,size:limite+1}),/50 MB/);
  await assert.rejects(original(new Blob()),/vazio/);
  await assert.rejects(original(new Blob(["<html>"],{type:"image/jpeg"})),/inválido/);
  await assert.rejects(original(new Blob([dados],{type:"image/jpeg"})),/inválido/);
});
test("distingue a imagem repetida do panorama em duas TVs Full HD ou 4K",()=>{
  assert.deepEqual(tela,{w:1920,h:1080});assert.deepEqual(dupla,{w:3840,h:1080});
  assert.deepEqual(alvo({...bloco,res_w:3840,res_h:2160},true),{w:7680,h:2160});
  assert.deepEqual(alvo({...bloco,grade:"2x2"},true),{w:3840,h:2160});
  assert.deepEqual(analisar(3840,1080,dupla),{ampliar:0,faixas:""});
  assert.deepEqual(analisar(1920,1080,dupla),{ampliar:0,faixas:"laterais"});
  assert.deepEqual(analisar(3840,1080,tela),{ampliar:0,faixas:"em cima e embaixo"});
});
test("calcula ampliação a partir da área real e do encaixe de cada imagem",()=>{
  assert.deepEqual(analisar(1672,941,tela),{ampliar:15,faixas:""});
  assert.deepEqual(analisar(3840,2160,tela),{ampliar:0,faixas:""});
  const parte=alvo(bloco,true,{w:50,h:50});
  assert.deepEqual(parte,{w:1920,h:540});
  assert.equal(analisar(960,540,parte,"cover").ampliar,100);
  assert.equal(analisar(960,540,parte,"contain").ampliar,0);
});
