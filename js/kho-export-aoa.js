/* EPE Question Library — Excel exporter (PHASE 1, nhom MCQ).
 * buildRows(): ham thuan, khong phu thuoc thu vien, test duoc bang Node.
 * toWorkbook(): dung SheetJS (global XLSX) o trinh duyet/Worker.
 * Dang chuan 1 cau MCQ trong kho: {question, options:[...], correct:<chi so tu 0>, explanation?, points?}
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EPEExport = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const LETTERS = 'ABCDEFGH';

  function cleanText(v) { return v == null ? '' : String(v).replace(/\s+$/g, ''); }

  function validateItem(item, cfg, index) {
    const opts = (item.options || []).map(cleanText).filter(o => o !== '');
    const min = cfg.minOptions || cfg.optionCount;
    if (!cleanText(item.question)) throw new Error('Cau ' + (index + 1) + ': thieu noi dung cau hoi');
    if (opts.length < min) throw new Error('Cau ' + (index + 1) + ': can it nhat ' + min + ' dap an');
    if (opts.length > cfg.optionCount) throw new Error('Cau ' + (index + 1) + ': game nay chi ho tro toi da ' + cfg.optionCount + ' dap an');
    if (!Number.isInteger(item.correct) || item.correct < 0 || item.correct >= (item.options || []).length || !cleanText(item.options[item.correct]))
      throw new Error('Cau ' + (index + 1) + ': dap an dung khong hop le');
  }

  /* items: mang cau hoi chuan; cfg: 1 muc trong export-mappings.json -> games; ctx: {lesson} */
  function buildRows(cfg, items, ctx) {
    ctx = ctx || {};
    const rows = [cfg.headers.slice()];
    items.forEach((it, i) => {
      validateItem(it, cfg, i);
      const row = cfg.headers.map(() => '');
      cfg.headers.forEach((h, c) => {
        const key = h.toLowerCase();
        if (/^(no\.?|no|stt|id)$/.test(key)) row[c] = i + 1;
        else if (/^(question|c[âa]u h[ỏo]i \/ question)$/i.test(h) || key === 'question') row[c] = cleanText(it.question);
        else if (/^(a|b|c|d|e|f|g|h)$/.test(key)) row[c] = cleanText(it.options[LETTERS.indexOf(h.toUpperCase())]);
        else if (/^option[1-4]$/.test(key)) row[c] = cleanText(it.options[Number(key.slice(-1)) - 1]);
        else if (/^option [a-h]$/.test(key)) row[c] = cleanText(it.options[LETTERS.indexOf(h.slice(-1).toUpperCase())]);
        else if (/^(correct|correct answer|answer|đáp án đúng \/ correct)$/i.test(h)) row[c] = LETTERS[it.correct];
        else if (/^image url( \(optional\))?$/i.test(h)) row[c] = it.image ? (/^\//.test(it.image) && ctx.origin ? ctx.origin + it.image : it.image) : '';
        else if (key === 'envelope') row[c] = LETTERS[i] || '';
        else if (key === 'explanation') row[c] = cleanText(it.explanation);
        else if (key === 'points') {
          const r = cfg.pointsRange || [1, 5];
          const p = Number.isInteger(it.points) ? it.points : (cfg.pointsDefault || 1);
          row[c] = Math.min(r[1], Math.max(r[0], p));
        }
        else if (/b[àa]i h[ọo]c \/ lesson/i.test(h)) row[c] = cleanText(ctx.lesson);
        else if (key === 'question image' || key === 'question_image') row[c] = it.image || '';
        else if (/^option[1-4]_image$/.test(key)) row[c] = ((it.optionImages || [])[Number(key.charAt(6)) - 1]) || '';
        else if (/^image [a-h]$/.test(key)) row[c] = ((it.optionImages || [])[LETTERS.indexOf(h.slice(-1).toUpperCase())]) || '';
      });
      rows.push(row);
    });
    return rows;
  }

  function toWorkbook(XLSX, cfg, items, ctx) {
    const ws = XLSX.utils.aoa_to_sheet(buildRows(cfg, items, ctx));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, cfg.sheet);
    return wb; // XLSX.writeFile(wb, 'ten-file.xlsx') hoac XLSX.write(wb,{type:'array',bookType:'xlsx'})
  }

  return { buildRows, toWorkbook, validateItem };
});
