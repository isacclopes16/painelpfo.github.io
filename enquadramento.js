/* Enquadramento compartilhado pelo editor e reprodutor. */
(function(root){
"use strict";
const numero=(v,padrao,min,max)=>Number.isFinite(Number(v))&&v!==null&&v!==""?Math.max(min,Math.min(max,Number(v))):padrao;
function normalizar(l={}){
 return {fit:l.fit==="cover"?"cover":"contain",fx:numero(l.fx,50,0,100),fy:numero(l.fy,50,0,100),zoom:numero(l.zoom,100,50,300)};
}
function proporcao(b={},parede=false){
 const [c,r]=String(b.grade||"1x1").split("x").map(Number);
 const w=numero(b.res_w,1920,1,16384),h=numero(b.res_h,1080,1,16384);
 return {w:w*(parede?(c||1):1),h:h*(parede?(r||1):1)};
}
function media(el,l={}){
 const v=normalizar(l);
 Object.assign(el.style,{objectFit:v.fit,objectPosition:v.fx+"% "+v.fy+"%",transformOrigin:v.fx+"% "+v.fy+"%",transform:"scale("+(v.zoom/100)+")"});
}
function quadro(w,h,baseW,baseH,l={}){
 const v=normalizar(l),scale=Math.min(w/baseW,h/baseH)*v.zoom/100;
 return {scale,left:(w-baseW*scale)*v.fx/100,top:(h-baseH*scale)*v.fy/100,width:baseW,height:baseH};
}
function web(el,box,l={}){
 const w=box.clientWidth,h=box.clientHeight;
 if(!w||!h)return;
 const q=quadro(w,h,numero(l.baseW,1920,1,65536),numero(l.baseH,1080,1,65536),l);
 Object.assign(el.style,{inset:"auto",left:q.left+"px",top:q.top+"px",width:q.width+"px",height:q.height+"px",transformOrigin:"0 0",transform:"scale("+q.scale+")"});
}
root.TVFit={normalizar,proporcao,media,quadro,web};
})(globalThis);
