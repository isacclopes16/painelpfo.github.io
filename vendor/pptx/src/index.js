import { readZip } from './zip.js';
import { parseXml, g1, gtn, attr, attrInt } from './utils.js';
import { parseTheme, parseClrMap, buildThemeColors } from './theme.js';
import {
  detectEmbeddedFonts, listRegisteredFonts,
} from './fonts.js';
import {
  getRels, loadImages,
  renderBackground,
  renderShape, renderPicture, renderGroupShape,
  renderGraphicFrame, renderConnector,
  renderSpTree, buildPlaceholderMap,
} from './render.js';
export default class PptxRenderer {
  constructor() {
    /** @type {Record<string, Uint8Array>} raw files extracted from the ZIP */
    this._files = {};
    this.slideSize  = { cx: 9144000, cy: 5143500 }; // EMU
    this.slidePaths = [];
    /** Total number of slides */
    this.slideCount = 0;

    this.themeData    = null;
    this.themeColors  = {};
    this.masterDoc    = null;
    this.masterRels   = {};
    this.masterImages = {};

    /** Blob URLs to revoke on destroy() */
    this._blobUrls = [];

    /**
     * Fonts embedded in the PPTX (detected during load).
     * @type {Array}
     */
    this.embeddedFonts = [];
  }

  // ── Loading ──────────────────────────────────────────────────────────────

  /**
   * Load a PPTX file.
   * @param {File|Blob|ArrayBuffer|Uint8Array} source
   * @param {(progress: number, message: string) => void} [onProgress]
   */
  async load(source, onProgress = () => {}) {
    // Normalise input to ArrayBuffer
    let buf;
    if (source instanceof Uint8Array) {
      buf = source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength);
    } else if (source instanceof ArrayBuffer) {
      buf = source;
    } else if (typeof source.arrayBuffer === 'function') {
      buf = await source.arrayBuffer(); // File / Blob
    } else {
      throw new TypeError('PptxRenderer.load(): expected File, Blob, ArrayBuffer, or Uint8Array');
    }

    onProgress(0.05, 'Decompressing…');
    this._files = await readZip(buf);

    // ── presentation.xml ─────────────────────────────────────────────────
    onProgress(0.1, 'Parsing presentation…');
    const presXml = this._readText('ppt/presentation.xml');
    if (!presXml) throw new Error('Invalid PPTX: missing ppt/presentation.xml');
    const presDoc = parseXml(presXml);

    const sldSz = g1(presDoc, 'sldSz');
    if (sldSz) {
      this.slideSize = {
        cx: attrInt(sldSz, 'cx', 9144000),
        cy: attrInt(sldSz, 'cy', 5143500),
      };
    }

    const presRels = await getRels(this._files, 'ppt/presentation.xml');

    // Detect embedded fonts (informational)
    this.embeddedFonts = detectEmbeddedFonts(presDoc, presRels);
    if (this.embeddedFonts.length > 0) {
      const names = this.embeddedFonts.map(f => f.family).join(', ');
      console.info('[pptx-browser] PPTX contains embedded fonts: ' + names + '. Use registerFont() to supply woff2/ttf versions.');
    }

    const sldIdLst = g1(presDoc, 'sldIdLst');
    if (sldIdLst) {
      for (const sldId of sldIdLst.children) {
        if (sldId.localName !== 'sldId') continue;
        const rId = sldId.getAttribute('r:id') || sldId.getAttribute('id');
        const rel = presRels[rId];
        if (rel) this.slidePaths.push(rel.fullPath);
      }
    }
    this.slideCount = this.slidePaths.length;

    // ── Theme ─────────────────────────────────────────────────────────────
    onProgress(0.2, 'Loading theme…');
    let themePath = Object.values(presRels).find(r => r.type?.includes('theme'))?.fullPath;
    if (!themePath) {
      const masterRel2 = Object.values(presRels).find(r => r.type?.includes('slideMaster'));
      if (masterRel2) {
        const mr2 = await getRels(this._files, masterRel2.fullPath);
        themePath = Object.values(mr2).find(r => r.type?.includes('theme'))?.fullPath;
      }
    }
    if (themePath) {
      const themeXml = this._readText(themePath);
      if (themeXml) this.themeData = parseTheme(parseXml(themeXml));
    }
    if (!this.themeData) {
      this.themeData = { colors: {}, majorFont: 'Calibri Light', minorFont: 'Calibri' };
    }
    this.themeColors = { ...this.themeData.colors };

    // ── Slide master ──────────────────────────────────────────────────────
    onProgress(0.3, 'Loading master…');
    const masterRel = Object.values(presRels).find(r => r.type?.includes('slideMaster'));
    if (masterRel) {
      const masterXml = this._readText(masterRel.fullPath);
      if (masterXml) {
        this.masterDoc    = parseXml(masterXml);
        this.masterRels   = await getRels(this._files, masterRel.fullPath);
        this.masterImages = await loadImages(this._files, this.masterRels);
        this._trackBlobs(this.masterImages);
        const clrMap = parseClrMap(this.masterDoc);
        this.themeColors = buildThemeColors(this.themeData, clrMap);
      }
    }

    onProgress(1, 'Ready');
  }

  // ── Rendering ─────────────────────────────────────────────────────────────

  /**
   * Render a single slide onto a canvas element.
   *
   * @param {number}            slideIndex  0-based slide index
   * @param {HTMLCanvasElement} canvas
   * @param {number}            [width=1280]  output canvas width in pixels
   */
  async renderSlide(slideIndex, canvas, width = 1280) {
    if (slideIndex < 0 || slideIndex >= this.slidePaths.length) {
      throw new RangeError(`Slide ${slideIndex} out of range (0–${this.slidePaths.length - 1})`);
    }

    const slidePath   = this.slidePaths[slideIndex];
    const slideXml    = this._readText(slidePath);
    if (!slideXml) throw new Error(`Could not read slide: ${slidePath}`);

    const slideDoc    = parseXml(slideXml);
    const slideRels   = await getRels(this._files, slidePath);
    const slideImages = await loadImages(this._files, slideRels);
    this._trackBlobs(slideImages);

    // Layout
    let layoutDoc = null, layoutRels = {}, layoutImages = {};
    const layoutRel = Object.values(slideRels).find(r => r.type?.includes('slideLayout'));
    if (layoutRel) {
      const layoutXml = this._readText(layoutRel.fullPath);
      if (layoutXml) {
        layoutDoc    = parseXml(layoutXml);
        layoutRels   = await getRels(this._files, layoutRel.fullPath);
        layoutImages = await loadImages(this._files, layoutRels);
        this._trackBlobs(layoutImages);
      }
    }

    const allImages = { ...this.masterImages, ...layoutImages, ...slideImages };
    const placeholderMap = buildPlaceholderMap([layoutDoc, this.masterDoc]);


    // Canvas setup
    const scale  = width / this.slideSize.cx;
    const height = Math.round(this.slideSize.cy * scale);
    canvas.width  = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, width, height);

    // Background
    await renderBackground(
      ctx, slideDoc, this.masterDoc, layoutDoc,
      slideRels, this.masterRels,
      allImages, this.themeColors,
      scale, this.slideSize.cx, this.slideSize.cy,
    );

    // Master decorative shapes (non-placeholder)
    await this._renderNonPlaceholders(ctx, this.masterDoc, this.masterRels, this.masterImages, scale);

    // Layout decorative shapes (non-placeholder)
    await this._renderNonPlaceholders(ctx, layoutDoc, layoutRels, layoutImages, scale);

    // Slide content
    const cSld   = g1(slideDoc, 'cSld');
    const spTree = cSld ? g1(cSld, 'spTree') : null;
    if (spTree) {
      await renderSpTree(ctx, spTree, slideRels, allImages,
        this.themeColors, this.themeData, scale, placeholderMap, this._files);
    }
  }

  // ── Private helpers ───────────────────────────────────────────────────────

  _readText(path) {
    const data = this._files[path];
    return data ? new TextDecoder().decode(data) : null;
  }

  _trackBlobs(imageCache) {
    for (const img of Object.values(imageCache)) {
      if (img?.src?.startsWith('blob:')) this._blobUrls.push(img.src);
    }
  }

  async _renderNonPlaceholders(ctx, doc, rels, images, scale) {
    if (!doc) return;
    const cSld   = g1(doc, 'cSld');
    const spTree = cSld ? g1(cSld, 'spTree') : null;
    if (!spTree) return;

    for (const child of spTree.children) {
      const ln = child.localName;
      if (!['sp','pic','grpSp','graphicFrame','cxnSp'].includes(ln)) continue;

      // Skip placeholders — those are filled by slide content
      const nvSpPr = g1(child, 'nvSpPr');
      const nvPr   = nvSpPr ? g1(nvSpPr, 'nvPr') : null;
      if (nvPr && g1(nvPr, 'ph')) continue;

      try {
        if      (ln === 'sp')           await renderShape(ctx, child, rels, images, this.themeColors, this.themeData, scale);
        else if (ln === 'pic')          await renderPicture(ctx, child, rels, images, this.themeColors, scale);
        else if (ln === 'grpSp')        await renderGroupShape(ctx, child, rels, images, this.themeColors, this.themeData, scale);
        else if (ln === 'graphicFrame') await renderGraphicFrame(ctx, child, this.themeColors, this.themeData, scale);
        else if (ln === 'cxnSp')        await renderConnector(ctx, child, this.themeColors, scale);
      } catch (e) {
        console.warn(`[PptxRenderer] master/layout shape error (${ln}):`, e);
      }
    }
  }
  destroy() {
    for (const url of this._blobUrls) {
      try { URL.revokeObjectURL(url); } catch (_) {}
    }
    this._blobUrls    = [];
    this._files       = {};
    this.masterDoc    = null;
    this.masterImages = {};
  }
}

export { PptxRenderer };
