// Desenha um informativo "montado" (imagens + textos posicionados) — usado pela TV e pelo cadastro.
// Posições e tamanhos ficam em % da tela 16:9. Tamanho da letra: 1 = 1% da altura da tela.
window.TVRender = {
  montar(caixa, layout, urlImg, opts = {}) {
    caixa.innerHTML = "";
    caixa.style.background = (layout && layout.bg) || "#0b5d3b";
    ((layout && layout.elementos) || []).forEach((e, i) => {
      const d = this.elemento(e, urlImg, opts);
      if (d) { d.dataset.i = i; caixa.appendChild(d); }
    });
  },

  elemento(e, urlImg, opts) {
    const d = document.createElement("div");
    d.className = "tv-el";
    Object.assign(d.style, {
      position: "absolute", left: e.x + "%", top: e.y + "%", width: e.w + "%", height: e.h + "%",
      overflow: "hidden", boxSizing: "border-box"
    });

    if (e.t === "img") {
      const src = e._src || (e.path ? urlImg(e.path) : "");
      d.style.borderRadius = (e.raio || 0) + "em";
      if (!src) {
        if (!opts.editor) return null;          // na TV, imagem vazia não aparece
        Object.assign(d.style, { background: "rgba(255,255,255,.15)", border: "0.3em dashed rgba(255,255,255,.6)",
          display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: "4em", textAlign: "center" });
        d.textContent = "🖼️ Escolher imagem";
        return d;
      }
      const img = document.createElement("img");
      img.src = src; img.draggable = false; img.alt = "";
      Object.assign(img.style, { width: "100%", height: "100%", objectFit: e.fit || "cover", display: "block", pointerEvents: "none" });
      if(globalThis.TVFit) TVFit.media(img,{fit:e.fit||"cover",fx:e.fx,fy:e.fy,zoom:e.zoom});
      d.appendChild(img);
    } else {
      Object.assign(d.style, {
        color: e.cor || "#ffffff", fontSize: (e.tam || 5) + "em", fontWeight: e.negrito ? "800" : "400",
        textAlign: e.alinha || "left", lineHeight: "1.15", whiteSpace: "pre-wrap", wordBreak: "break-word",
        display: "flex", flexDirection: "column", justifyContent: e.valinha || "center",
        background: e.fundo || "transparent", padding: e.fundo ? "0.35em 0.6em" : "0",
        borderRadius: e.fundo ? "0.25em" : "0"
      });
      const s = document.createElement("div");
      s.textContent = e.texto || "";
      d.appendChild(s);
    }
    return d;
  },

  // ajusta a "régua" da fonte: 1em = 1% da altura da caixa
  fonte(caixa) { caixa.style.fontSize = (caixa.clientHeight / 100) + "px"; },

  imagens(layout) {
    return ((layout && layout.elementos) || []).filter(e => e.t === "img" && e.path).map(e => e.path);
  }
};
