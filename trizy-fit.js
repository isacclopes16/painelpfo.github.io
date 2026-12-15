/* Fixed design canvas, scaled to fit the actual iframe without cropping. */
(function(root){
'use strict';
function geometry(w,h){
 if(!(w>0&&h>0))return null;
 const ratio=w/h,mode=ratio<1.15?'portrait':ratio>2.4?'wide':'landscape';
 const [width,height]=mode==='portrait'?[900,1600]:mode==='wide'?[3200,900]:[1600,900];
 const scale=Math.min(w/width,h/height);
 return {mode,width,height,scale,left:(w-width*scale)/2,top:(h-height*scale)/2};
}
function mount(doc){
 const visor=doc.getElementById('visor'),canvas=visor?.querySelector('.quadro');if(!canvas)return;
 const resize=()=>{const q=geometry(visor.clientWidth,visor.clientHeight);if(!q)return;visor.dataset.layout=q.mode;Object.assign(canvas.style,{width:q.width+'px',height:q.height+'px',left:q.left+'px',top:q.top+'px',transform:'scale('+q.scale+')'});};
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(visor);
 root.addEventListener('resize',resize);doc.addEventListener('fullscreenchange',resize);resize();
}
root.TrizyFit={geometry,mount};if(typeof document!=='undefined')mount(document);
})(globalThis);
