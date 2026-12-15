// O Storage recebe o arquivo escolhido, sem passar por canvas ou outro codificador.
(() => {
  "use strict";
  const limite=50*1024*1024;
  function formato(b){
    const texto=(a,z)=>String.fromCharCode(...b.slice(a,z));
    if(b[0]===255 && b[1]===216 && b[2]===255)return ["jpg","image/jpeg"];
    if(texto(0,8)==="\x89PNG\r\n\x1a\n")return ["png","image/png"];
    if(texto(0,4)==="RIFF" && texto(8,12)==="WEBP")return ["webp","image/webp"];
    if(/^GIF8[79]a$/.test(texto(0,6)))return ["gif","image/gif"];
    return [];
  }
  async function original(file){
    if(file.size>limite)throw Error("A imagem ultrapassa 50 MB. Exporte em PNG ou WebP sem perda com a resolução indicada.");
    if(!file.size)throw Error("O arquivo está vazio. Escolha outra imagem.");
    const [ext,tipo]=formato(new Uint8Array(await file.slice(0,12).arrayBuffer()));
    if(!tipo || (file.type && file.type!==tipo))throw Error("Formato inválido. Escolha uma imagem JPG, PNG, WebP ou GIF.");
    // Blob.slice permite corrigir um MIME ausente sem regravar nenhum pixel.
    return {blob:file.type===tipo?file:file.slice(0,file.size,tipo),ext,tipo};
  }
  function alvo(config,parede,elemento){
    const {c,r}=PFO.grade(config.grade);
    const largura=(config.res_w>0?+config.res_w:1920)*(parede?c:1);
    const altura=(config.res_h>0?+config.res_h:1080)*(parede?r:1);
    return {
      w:Math.max(1,Math.round(largura*(elemento?elemento.w/100:1))),
      h:Math.max(1,Math.round(altura*(elemento?elemento.h/100:1)))
    };
  }
  function analisar(w,h,destino,fit="contain"){
    // Mesma regra de dimensionamento de object-fit no reprodutor.
    const x=destino.w/w,y=destino.h/h;
    const escala=fit==="cover"?Math.max(x,y):Math.min(x,y);
    const ampliar=escala>1.005?Math.round((escala-1)*100):0;
    const faixas=fit==="cover" || Math.min(x,y)/Math.max(x,y)>.985?"":x>y?"laterais":"em cima e embaixo";
    return {ampliar,faixas};
  }
  globalThis.ImagensTV={original,alvo,analisar};
})();
