const limite=n=>{if(n<1||n>60)throw Error("Selecione de 1 a 60 páginas visíveis.")};
function tela(w,h){
  const c=document.createElement("canvas"),s=1920/Math.max(w,h);
  c.width=Math.round(w*s);c.height=Math.round(h*s);
  if(!c.width||!c.height)throw Error("Tamanho de página inválido.");
  return c;
}
const compactar=canvas=>new Promise((ok,erro)=>{
  canvas.toBlob(blob=>{
    canvas.width=canvas.height=1;
    if(!blob||blob.type!=="image/webp"||blob.size>5242880)return erro(Error("Não consegui preparar esta página. Use uma imagem menor ou um PDF."));
    ok(blob);
  },"image/webp",0.94);
});
export async function converter(files,progresso){
  const f=files[0],paginas=[];
  if(files.reduce((n,x)=>n+x.size,0)>52428800)throw Error("O limite é 50 MB por envio.");
  const registrar=async c=>{
    paginas.push(await compactar(c));
    if(paginas.reduce((n,x)=>n+x.size,0)>52428800)throw Error("Divida a apresentação em arquivos menores.");
  };
  if(files.every(x=>/\.(jpg|png|jpeg|webp)$/i.test(x.name))){
    limite(files.length);
    for(const file of files){
      progresso(paginas.length+1,files.length);
      const img=await createImageBitmap(file);
      const c=tela(img.width,img.height);
      c.getContext("2d").drawImage(img,0,0,c.width,c.height);img.close();await registrar(c);
    }
  }else if(files.length!==1)throw Error("Escolha uma apresentação ou várias imagens.");
  else if(/\.pdf$/i.test(f.name)){
    const pdf=await import("./vendor/pdf/pdf.min.mjs");
    pdf.GlobalWorkerOptions.workerSrc=new URL("./vendor/pdf/pdf.worker.min.mjs",import.meta.url).href;
    const task=pdf.getDocument({data:await f.arrayBuffer(),isEvalSupported:false,enableXfa:false,maxImageSize:40000000,wasmUrl:new URL("./vendor/pdf/wasm/",import.meta.url).href});
    try{
      const doc=await task.promise;limite(doc.numPages);
      for(let i=1;i<=doc.numPages;i++){
        progresso(i,doc.numPages);
        const p=await doc.getPage(i),v=p.getViewport({scale:1}),c=tela(v.width,v.height);
        await p.render({canvas:c,canvasContext:c.getContext("2d"),viewport:p.getViewport({scale:1920/Math.max(v.width,v.height)})}).promise;
        await registrar(c);p.cleanup();
      }
    }finally{await task.destroy()}
  }else if(/\.pptx$/i.test(f.name)){
    const {PptxRenderer}=await import("./vendor/pptx/src/index.js");
    const doc=new PptxRenderer();
    try{
      await doc.load(f);
      const {cx,cy}=doc.slideSize;
      if(!(cx>0&&cy>0))throw Error("Tamanho de slide inválido.");
      const indices=doc.slidePaths.map((_,i)=>i).filter(i=>{
        const xml=doc._readText(doc.slidePaths[i]);
        const root=new DOMParser().parseFromString(xml,"application/xml").documentElement;
        if(root.localName!=="sld") throw Error("Slide ilegível. Exporte como PDF e tente novamente.");
        return !["0","false"].includes(root.getAttribute("show"));
      });
      limite(indices.length);
      for(const i of indices){
        progresso(paginas.length+1,indices.length);
        const c=tela(cx,cy);await doc.renderSlide(i,c,c.width);await registrar(c);
      }
    }finally{doc.destroy()}
  }else throw Error("Use PPTX, PDF, JPG, PNG ou WebP.");
  return paginas;
}
function linhas(ctx,s,tam,limite){
  ctx.font=tam+"px Arial";
  const l=[];
  for(const p of s.split("\n")){
    let linha="";
    for(const palavra of p.split(/\s+/)){
      if(ctx.measureText(linha+" "+palavra).width>limite&&linha){l.push(linha);linha=""}
      for(const c of (linha?" ":"")+palavra){
        if(ctx.measureText(linha+c).width>limite){l.push(linha);linha=""}
        linha+=c;
      }
    }
    l.push(linha);
  }
  return l;
}
export async function cartaz(titulo,mensagem,area){
  const c=tela(16,9),ctx=c.getContext("2d");
  ctx.fillStyle="#16275e";ctx.fillRect(0,0,c.width,c.height);
  ctx.fillStyle="#a2d237";ctx.fillRect(0,0,26,c.height);
  const logo=new Image();logo.src="marca/adm-branco.webp";await logo.decode();
  ctx.drawImage(logo,108,42,205,170);ctx.fillStyle="white";ctx.font="38px Arial";ctx.fillText("Porto Franco   /   "+area,348,148,1430);
  let a,b,t=96,m=64;
  do{
    a=linhas(ctx,titulo,t,1640);b=linhas(ctx,mensagem,m,1640);
    if(a.length*t*1.15+b.length*m*1.25<704)break;
    t-=4;m-=3;
  }while(m>=32);
  if(m<32)throw Error("Reduza o texto ou as quebras de linha para manter a leitura na TV.");
  let y=248;
  ctx.textBaseline="top";ctx.fillStyle="#b8e957";ctx.font=t+"px Arial";
  for(const l of a){ctx.fillText(l,138,y);y+=t*1.15}
  ctx.fillStyle="white";ctx.font=m+"px Arial";y+=40;
  for(const l of b){ctx.fillText(l,138,y);y+=m*1.25}
  return [await compactar(c)];
}
