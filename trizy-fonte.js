/* A leitura local é a fonte padrão. A conexão entre PCs exige opção explícita. */
(function(root){
"use strict";
const KEY="pfo.trizy.fonte.1";
function fonte(storage){try{return storage.getItem(KEY)==="rede"?"rede":"local";}catch{return "local";}}
function url(storage){return fonte(storage)==="rede"?"./trizy.html?tv=1&rede=1&v=8":"./trizy-onedrive.html?tv=1&v=5";}
function escolher(storage,modo){if(modo!=="local"&&modo!=="rede")throw Error("Fonte inválida");try{storage.setItem(KEY,modo);return true;}catch{return false;}}
root.TrizyFonte={KEY,fonte,url,escolher};
})(globalThis);
