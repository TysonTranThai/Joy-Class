/* EPE Question Library core (pure logic + browser helpers). MCQ only (phase 1).
 * Dependencies in browser: ExcelJS (global), EPEExport (kho-export-aoa.js). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KhoCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const LET = 'ABCDEFGH';
  const norm = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toLowerCase();

  function headerKind(h) {
    const k = norm(h);
    if (!k) return null;
    if (/^(no\.?|stt|id)$/.test(k)) return { kind: 'no' };
    if (k === 'question' || k === 'câu hỏi / question') return { kind: 'question' };
    let m = k.match(/^(?:option )?([a-h])$/);
    if (m) return { kind: 'opt', idx: LET.indexOf(m[1].toUpperCase()) };
    if (/^(correct|correct answer|answer|đáp án đúng \/ correct)$/.test(k)) return { kind: 'correct' };
    if (k === 'explanation') return { kind: 'explanation' };
    if (k === 'points') return { kind: 'points' };
    if (k === 'question image') return { kind: 'qimg' };
    if (/^image url( \(optional\))?$/.test(k)) return { kind: 'imgurl' };
    m = k.match(/^image ([a-h])$/);
    if (m) return { kind: 'oimg', idx: LET.indexOf(m[1].toUpperCase()) };
    return null;
  }

  function findHeader(rows) {
    for (let r = 0; r < Math.min(rows.length, 10); r++) {
      const kinds = (rows[r] || []).map(headerKind);
      const has = k => kinds.some(x => x && x.kind === k);
      if (has('question') && has('correct') && kinds.filter(x => x && x.kind === 'opt').length >= 2) return { rowIdx: r, kinds };
    }
    return null;
  }

  /* rows: mang cac hang (mang chuoi), chi so mang = chi so hang trong sheet (0-based). */
  function parseRows(rows) {
    const hd = findHeader(rows);
    if (!hd) return { items: [], warnings: [], error: 'Could not find a header row with Question, A, B (…) and Correct. Please use one of the game templates.' };
    const col = {}; const optCols = []; const oimgCols = {};
    hd.kinds.forEach((x, c) => {
      if (!x) return;
      if (x.kind === 'opt') optCols.push({ c, idx: x.idx });
      else if (x.kind === 'oimg') oimgCols[x.idx] = c;
      else if (col[x.kind] === undefined) col[x.kind] = c;
    });
    const items = [], warnings = [];
    for (let r = hd.rowIdx + 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const cell = c => (c === undefined ? '' : String(row[c] == null ? '' : row[c]).trim());
      const q = cell(col.question);
      const opts = optCols.map(o => ({ letter: LET[o.idx], text: cell(o.c), col: o.c, idx: o.idx })).filter(o => o.text);
      if (!q && !opts.length) continue;
      const tag = 'Row ' + (r + 1) + ': ';
      if (!q) { warnings.push(tag + 'missing question text — skipped'); continue; }
      if (opts.length < 2) { warnings.push(tag + 'needs at least 2 answers — skipped'); continue; }
      const rawC = cell(col.correct);
      let letter = '';
      if (/^[a-h]$/i.test(rawC)) letter = rawC.toUpperCase();
      else if (/^[1-8]$/.test(rawC)) letter = LET[+rawC - 1];
      else { const hit = opts.find(o => norm(o.text) === norm(rawC)); if (hit) letter = hit.letter; }
      const ci = opts.findIndex(o => o.letter === letter);
      if (ci < 0) { warnings.push(tag + 'correct answer "' + rawC + '" does not match a filled answer — skipped'); continue; }
      const it = { question: q, options: opts.map(o => o.text), correct: ci };
      const ex = cell(col.explanation); if (ex) it.explanation = ex;
      const pt = parseInt(cell(col.points), 10); if (Number.isInteger(pt)) it.points = pt;
      const iu = cell(col.imgurl); if (/^https?:\/\//i.test(iu)) it.imageUrl = iu;
      it._src = { imgName: (iu && !/^https?:\/\//i.test(iu)) ? iu.split(/[\\/]/).pop().replace(/\.[^.]+$/, '').trim().toLowerCase() : '', row: r, num: r - hd.rowIdx, letters: opts.map(o => o.letter), qimgCol: col.qimg, oimgCols: opts.map(o => oimgCols[o.idx]) };
      items.push(it);
    }
    return { items, warnings, hasImageColumns: col.qimg !== undefined || Object.keys(oimgCols).length > 0 };
  }

  /* images: Map "row|col" -> {buffer, ext}. Gan anh vao cau theo o neo (goc tren-trai). */
  function attachImages(items, images) {
    let n = 0;
    items.forEach(it => {
      const s = it._src || {}; it._img = { q: null, o: [] };
      if (s.qimgCol !== undefined && images.has(s.row + '|' + s.qimgCol)) { it._img.q = images.get(s.row + '|' + s.qimgCol); n++; }
      (s.oimgCols || []).forEach((c, i) => { const im = c !== undefined ? images.get(s.row + '|' + c) : null; it._img.o[i] = im || null; if (im) n++; });
    });
    return n;
  }

  /* Ten file anh -> so cau + (tuy chon) chu cai dap an. 02.png -> cau 2; 02_A.png -> dap an A cua cau 2;
     G1_U01_L1_02.png -> cau 2. Lay nhom so CUOI CUNG trong ten. */
  function parseImageName(name) {
    const base = String(name).split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
    const m = base.match(/(\d+)(?:[ _-]?([A-Ha-h]))?$/);
    return m ? { num: parseInt(m[1], 10), letter: m[2] ? m[2].toUpperCase() : null } : null;
  }
  /* entries: [{name, buffer, ext}]. Gan vao items (ghi de anh cu cung cau/dap an). */
  function applyImageFiles(items, entries) {
    const byNum = new Map(items.map(it => [it._src && it._src.num, it]));
    const res = { attached: 0, unmatched: [] };
    const baseOf = n => String(n).split(/[\\/]/).pop().replace(/\.[^.]+$/, '').trim().toLowerCase();
    entries.forEach(e => {
      /* Cot "Image URL" ghi ten file (vd eyes.png): khop theo ten truoc, nhieu cau co the dung chung 1 anh */
      const nm = baseOf(e.name); const named = nm ? items.filter(it => it._src && it._src.imgName === nm) : [];
      if (named.length) { named.forEach(it => { it._img = it._img || { q: null, o: [] }; it._img.q = { buffer: e.buffer, ext: e.ext }; res.attached++; }); return; }
      const p = parseImageName(e.name); const it = p && byNum.get(p.num);
      if (!it) { res.unmatched.push(e.name + (p ? ' (no question ' + p.num + ')' : ' (no number in name)')); return; }
      it._img = it._img || { q: null, o: [] };
      if (!p.letter) { it._img.q = { buffer: e.buffer, ext: e.ext }; res.attached++; return; }
      const k = it._src.letters.indexOf(p.letter);
      if (k < 0) { res.unmatched.push(e.name + ' (question ' + p.num + ' has no answer ' + p.letter + ')'); return; }
      it._img.o[k] = { buffer: e.buffer, ext: e.ext }; res.attached++;
    });
    return res;
  }
  /* Nhung cau noi toi hinh nhung chua co hinh */
  function missingPictures(items) {
    return items.filter(it => /picture|look at/i.test(it.question) && !(it._img && (it._img.q || it.imageUrl))).map(it => it._src.num);
  }

  /* Mang hang -> chuoi CSV (RFC 4180: dau " cho o co , " hoac xuong dong) */
  function toCsv(rows) {
    const q = v => { const s = v == null ? '' : String(v); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return rows.map(r => r.map(q).join(',')).join('\r\n');
  }

  /* Du lieu luu vao kho (khong co truong tam _src/_img) */
  function toStored(it, urls) {
    const d = { question: it.question, options: it.options, correct: it.correct };
    if (it.explanation) d.explanation = it.explanation;
    if (Number.isInteger(it.points)) d.points = it.points;
    const qimg = (urls && urls.q) || it.imageUrl; if (qimg) d.image = qimg;
    if (urls && urls.o && urls.o.some(Boolean)) d.optionImages = urls.o.map(u => u || '');
    return d;
  }

  /* Kiem tra 1 bo cau hoi co xuat duoc cho game cfg khong. Tra ve chuoi ly do hoac ''. */
  function compatibility(cfg, items) {
    const min = cfg.minOptions || cfg.optionCount;
    for (let i = 0; i < items.length; i++) {
      const n = items[i].options.length;
      if (n > cfg.optionCount) return 'Question ' + (i + 1) + ' has ' + n + ' answers; max ' + cfg.optionCount;
      if (n < min) return 'Question ' + (i + 1) + ' has ' + n + ' answers; needs ' + min;
    }
    return '';
  }

  /* ---------- Chi chay trong trinh duyet ---------- */
  const IMG_EXT = /\.(png|jpe?g|webp|gif)$/i;
  async function entriesFromZip(JSZip, buffer) {
    const zip = await JSZip.loadAsync(buffer); const out = [];
    for (const [path, f] of Object.entries(zip.files)) {
      if (f.dir || /(^|\/)(__MACOSX|\.DS_Store)/.test(path) || /(^|\/)\._/.test(path) || !IMG_EXT.test(path)) continue;
      out.push({ name: path, buffer: await f.async('arraybuffer'), ext: path.match(IMG_EXT)[1].toLowerCase() });
    }
    return out;
  }
  async function readWorkbook(ExcelJS, arrayBuffer) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(arrayBuffer);
    for (const ws of wb.worksheets) {
      const rows = [];
      ws.eachRow({ includeEmpty: true }, (row, rn) => {
        const arr = [];
        for (let c = 1; c <= ws.columnCount; c++) { const v = row.getCell(c); arr.push(v && v.text != null ? String(v.text) : ''); }
        rows[rn - 1] = arr;
      });
      for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
      const parsed = parseRows(rows);
      if (parsed.error) continue;
      const images = new Map();
      (ws.getImages ? ws.getImages() : []).forEach(img => {
        const m = wb.getImage(img.imageId); const tl = img.range && img.range.tl;
        if (m && tl) images.set(Math.floor(tl.nativeRow) + '|' + Math.floor(tl.nativeCol), { buffer: m.buffer, ext: m.extension });
      });
      const imageCount = attachImages(parsed.items, images);
      return { sheet: ws.name, ...parsed, imageCount };
    }
    return { items: [], warnings: [], error: 'No sheet with a valid question table was found (looking for Question, A, B… and Correct).' };
  }

  async function toWebp(buffer, ext, maxSide) {
    const mime = { png: 'image/png', jpeg: 'image/jpeg', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' }[String(ext).toLowerCase()] || 'image/png';
    const bmp = await createImageBitmap(new Blob([buffer], { type: mime }));
    let scale = Math.min(1, (maxSide || 800) / Math.max(bmp.width, bmp.height));
    for (let attempt = 0; attempt < 5; attempt++) {
      const w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale));
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(bmp, 0, 0, w, h);
      const blob = await new Promise(res => cv.toBlob(res, 'image/webp', 0.8 - attempt * 0.1));
      if (blob && blob.size <= 580 * 1024) return blob;
      scale *= 0.8;
    }
    throw new Error('Image is too large even after compression');
  }

  async function uploadImage(token, blob) {
    if (/(^|\.)github\.io$/.test(location.hostname)) throw new Error('Image upload is not available on GitHub Pages. Please use the main Joy Class site.');
    const r = await fetch('/api/kho-image', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': blob.type }, body: blob });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url) throw new Error('Image upload failed (' + r.status + '): ' + (j.error || 'unknown'));
    return j.url;
  }

  const IMG_PX = 96;
  async function exportXlsx(ExcelJS, cfg, items, ctx) {
    const rows = globalThis.EPEExport.buildRows(cfg, items, ctx);
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(cfg.sheet);
    rows.forEach(r => ws.addRow(r));
    ws.getRow(1).font = { bold: true };
    cfg.headers.forEach((h, c) => { ws.getColumn(c + 1).width = headerKind(h) && headerKind(h).kind === 'question' ? 48 : (/image/i.test(h) ? 16 : 18); });
    const kinds = cfg.headers.map(headerKind);
    const qCol = kinds.findIndex(k => k && k.kind === 'qimg');
    const oCols = {}; kinds.forEach((k, c) => { if (k && k.kind === 'oimg') oCols[k.idx] = c; });
    const cache = new Map();
    let imageWarn = 0;
    for (let i = 0; i < items.length; i++) {
      const it = items[i]; const place = async (url, c) => {
        if (!url || c === undefined || c < 0) return false;
        try {
          const id = await getPng(url, wb, cache);
          ws.addImage(id, { tl: { col: c + 0.05, row: i + 1.05 }, ext: { width: IMG_PX, height: IMG_PX } });
          ws.getRow(i + 2).height = IMG_PX * 0.78; return true;
        } catch (e) { imageWarn++; return false; }
      };
      await place(it.image, qCol);
      for (let k = 0; k < (it.optionImages || []).length; k++) await place(it.optionImages[k], oCols[k]);
    }
    const buf = await wb.xlsx.writeBuffer();
    return { buffer: buf, imageWarn };
  }
  /* ExcelJS khong nhan webp: doi sang PNG qua canvas truoc khi chen */
  async function getPng(url, wb, cache) {
    if (cache.has(url)) return cache.get(url);
    const p = (async () => {
      const r = await fetch(url); if (!r.ok) throw new Error('image ' + r.status);
      const bmp = await createImageBitmap(await r.blob());
      const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
      cv.getContext('2d').drawImage(bmp, 0, 0);
      const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
      return wb.addImage({ buffer: await blob.arrayBuffer(), extension: 'png' });
    })();
    cache.set(url, p); return p;
  }

  return { headerKind, findHeader, parseRows, attachImages, toCsv, parseImageName, applyImageFiles, missingPictures, entriesFromZip, toStored, compatibility, readWorkbook, toWebp, uploadImage, exportXlsx };
});
