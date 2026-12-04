/* EPE Question Library picker — chay o trang chu/ player (ngoai iframe game).
 * Game (iframe) gui {type:'epe-kho-open', game:'<mapping id>'}; trang mo cua so chon bo cau hoi (dung phien dang nhap san co),
 * tao CSV dung cot cua game roi gui lai {type:'epe-kho-import', filename, csv}. Game tu import nhu khi chon file. */
(() => {
  'use strict';
  if (window.__EPE_KHO_PICKER__) return; window.__EPE_KHO_PICKER__ = true;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let sb = null, games = null, overlay = null, target = null;

  function css() {
    if (document.getElementById('epe-kho-picker-css')) return;
    const s = document.createElement('style'); s.id = 'epe-kho-picker-css';
    s.textContent = '#epeKhoPicker{position:fixed;inset:0;z-index:2147483000;background:rgba(40,20,50,.62);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,sans-serif}' +
      '#epeKhoPicker .box{background:#fff;color:#4a3550;border-radius:20px;max-width:760px;width:100%;max-height:88vh;display:flex;flex-direction:column;box-shadow:0 12px 40px rgba(0,0,0,.35)}' +
      '#epeKhoPicker header{padding:16px 20px 8px;display:flex;gap:10px;align-items:center}#epeKhoPicker h2{margin:0;font-size:1.25rem;flex:1}' +
      '#epeKhoPicker .x{border:0;background:#f3e3ef;border-radius:12px;font-size:1.1rem;padding:6px 12px;cursor:pointer}' +
      '#epeKhoPicker .note{margin:0 20px 8px;font-size:.85rem;font-weight:600;color:#8a6f90}' +
      '#epeKhoPicker .filters{display:flex;gap:8px;padding:0 20px 10px;flex-wrap:wrap}#epeKhoPicker select,#epeKhoPicker input{padding:8px 10px;border:2px solid #ead3e6;border-radius:10px;font:inherit;background:#fffafd}' +
      '#epeKhoPicker .list{overflow:auto;padding:0 20px 16px;display:grid;gap:8px}' +
      '#epeKhoPicker .row{display:flex;gap:10px;align-items:center;border:2px solid #f3d9ee;border-radius:14px;padding:10px 12px}#epeKhoPicker .row b{display:block}#epeKhoPicker .row small{color:#8a6f90;font-weight:600}' +
      '#epeKhoPicker .row>div{flex:1}#epeKhoPicker .use{border:0;border-radius:12px;background:#ff8fc7;color:#fff;font-weight:800;padding:9px 14px;cursor:pointer}#epeKhoPicker .use:disabled{opacity:.5;cursor:wait}' +
      '#epeKhoPicker .foot{display:flex;gap:10px;align-items:center;padding:10px 20px 16px;border-top:2px solid #f3d9ee;flex-wrap:wrap}#epeKhoPicker .foot span{flex:1;font-weight:700;font-size:.9rem}#epeKhoPicker .alt{border:0;background:#f3e3ef;border-radius:12px;padding:9px 14px;font-weight:800;cursor:pointer;color:#4a3550}#epeKhoPicker .bh{font-weight:900;margin:8px 0 2px;color:#8a4d9a}#epeKhoPicker .qrow{display:flex;gap:8px;align-items:flex-start;border:2px solid #f3d9ee;border-radius:12px;padding:8px 10px;cursor:pointer}#epeKhoPicker .qrow small{display:block;color:#8a6f90;font-weight:600}#epeKhoPicker .row input{width:20px;height:20px}#epeKhoPicker .msg{margin:0 20px 12px;padding:10px 12px;border-radius:12px;font-weight:700;background:#fff6dc;color:#8a6410}#epeKhoPicker .msg.err{background:#ffe9ec;color:#b0344e}';
    document.head.appendChild(s);
  }
  function close() { if (overlay) { overlay.remove(); overlay = null; } document.removeEventListener('keydown', onKey); }
  function onKey(e) { if (e.key === 'Escape') close(); }

  async function client() {
    if (sb) return sb;
    if (/(^|\.)github\.io$/.test(location.hostname)) throw new Error('The Question Library is not available on GitHub Pages. Please use the main Joy Class site to open it.');
    const conf = window.EPE_SUPABASE_CONFIG;
    if (!window.supabase && navigator.onLine !== false) {
      await new Promise(res => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2'; s.onload = s.onerror = res; document.head.appendChild(s); });
    }
    if (!window.supabase || !conf) throw new Error('The library needs an internet connection. Please connect and try again.');
    sb = window.supabase.createClient(conf.url, conf.publishableKey, { auth: { persistSession: true, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'epe-member-auth-v1' } });
    return sb;
  }

  async function open(mapping, source) {
    css(); close(); target = source;
    overlay = document.createElement('div'); overlay.id = 'epeKhoPicker';
    overlay.innerHTML = '<div class="box" role="dialog" aria-modal="true" aria-label="Question Library"><header><h2>📚 Question Library</h2><button class="x" type="button" aria-label="Close">✕</button></header>' +
      '<p class="note" id="khoNote"></p><div id="khoMsg"></div><div class="filters" id="khoFilters"></div><div class="list" id="khoList">Loading…</div><div class="foot" id="khoFoot"></div></div>';
    document.body.appendChild(overlay);
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
    overlay.querySelector('.x').onclick = close; document.addEventListener('keydown', onKey);
    const $ = s => overlay.querySelector(s);
    const msg = (t, err) => { $('#khoMsg').innerHTML = t ? '<div class="msg' + (err ? ' err' : '') + '">' + esc(t) + '</div>' : ''; };
    try {
      if (!games) games = (await (await fetch('js/kho-mappings.json?v=kho15-speaking')).json()).games;
      const cfg = games[mapping]; if (!cfg) throw new Error('This game is not supported by the library yet.');
      const max = cfg.maxQuestions || 0;
      const c = await client();
      const { data: banks, error } = await c.from('question_banks').select('id,title,grade_level,unit,lesson,is_demo_sample,item_count').eq('status', 'published').eq('kind', 'mcq').order('grade_level').order('unit').order('lesson');
      if (error) throw error;
      if (!banks.length) { $('#khoList').textContent = 'No sets available yet.'; return; }
      const picked = new Set(); let stage = 'sets', items = [];   /* items: {bank, data, on} */
      const uniq = k => [...new Set(banks.map(b => b[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      $('#khoFilters').innerHTML = '<select id="khoG"><option value="">All levels</option>' + uniq('grade_level').map(v => '<option>' + esc(v) + '</option>').join('') + '</select>' +
        '<select id="khoU"><option value="">All units</option>' + uniq('unit').map(v => '<option>' + esc(v) + '</option>').join('') + '</select><input id="khoT" placeholder="Search title" style="flex:1;min-width:140px">';

      const renderSets = () => {
        stage = 'sets'; msg(''); $('#khoFilters').style.display = '';
        $('#khoNote').innerHTML = 'Tick one or more sets, then press <b>Review questions</b>. '+(cfg.append?'':'Importing <b>replaces the questions currently in this game</b>.');
        const g = $('#khoG').value, u = $('#khoU').value, t = $('#khoT').value.trim().toLowerCase();
        const list = banks.filter(b => (!g || b.grade_level === g) && (!u || b.unit === u) && (!t || b.title.toLowerCase().includes(t)));
        $('#khoList').innerHTML = list.length ? list.map(b => '<label class="row"><input type="checkbox" data-id="' + b.id + '"' + (picked.has(b.id) ? ' checked' : '') + '><div><b>' + esc(b.title) + '</b><small>' + [b.grade_level, b.unit, b.lesson].filter(Boolean).map(esc).join(' · ') + ' · ' + b.item_count + ' questions' + (b.is_demo_sample ? ' · Free sample' : '') + '</small></div></label>').join('') : 'No sets match.';
        const foot = () => { const n = banks.filter(b => picked.has(b.id)).reduce((s, b) => s + b.item_count, 0); $('#khoFoot').innerHTML = '<span>' + picked.size + ' set(s) · ' + n + ' questions</span><button class="use" id="khoNext" type="button"' + (picked.size ? '' : ' disabled') + '>Review questions →</button>'; $('#khoNext').onclick = review; };
        $('#khoList').querySelectorAll('input[type=checkbox]').forEach(cb => cb.onchange = () => { cb.checked ? picked.add(cb.dataset.id) : picked.delete(cb.dataset.id); foot(); });
        foot();
      };
      const review = async () => {
        const btn = $('#khoNext'); btn.disabled = true; btn.textContent = 'Loading…';
        try {
          const ids = banks.filter(b => picked.has(b.id)).map(b => b.id);
          const { data, error: e2 } = await c.from('question_items').select('bank_id,position,data').in('bank_id', ids).limit(5000);
          if (e2) throw e2;
          const order = new Map(banks.map((b, i) => [b.id, i]));
          data.sort((a, b) => (order.get(a.bank_id) - order.get(b.bank_id)) || (a.position - b.position));
          items = data.map(r => ({ bank: banks.find(b => b.id === r.bank_id), data: r.data, on: true }));
          const why = window.KhoCore.compatibility(cfg, items.map(x => x.data)); if (why) throw new Error('These sets do not fit this game: ' + why);
          renderReview();
        } catch (e) { msg(e.message || String(e), true); btn.disabled = false; btn.textContent = 'Review questions →'; }
      };
      let typOn = false;
      const renderReview = () => {
        stage = 'review'; $('#khoFilters').style.display = 'none';
        $('#khoNote').innerHTML = 'Untick the questions you do not want.' + (max ? ' This game holds up to <b>' + max + '</b> questions.' : '') + '<label style="display:flex;gap:8px;align-items:flex-start;margin-top:8px;font-weight:700"><input type="checkbox" id="khoTyp"' + (typOn ? ' checked' : '') + ' style="margin-top:3px"><span>⌨ Typing questions: students type the correct answer. Adds <b>[type]</b> to each question (use the Typing button → “[type] questions”, or “All questions”). The correct answer of each question is used as the typed answer.</span></label>';
        $('#khoTyp').onchange = e => { typOn = e.target.checked; };
        const hasPics = items.some(x => x.data.image || (x.data.optionImages || []).some(Boolean));
        if (hasPics && !cfg.images) $('#khoNote').innerHTML += '<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#fff3cd;color:#7a5200;font-weight:700">⚠ This game cannot show pictures from the library yet — the questions will be imported as text only.</div>';
        let lastBank = null, html = '';
        items.forEach((x, i) => { if (x.bank.id !== lastBank) { lastBank = x.bank.id; html += '<div class="bh">' + esc(x.bank.title) + '</div>'; }
          html += '<label class="qrow"><input type="checkbox" data-i="' + i + '"' + (x.on ? ' checked' : '') + '><span>' + esc(x.data.question) + '<small>' + x.data.options.map((o, k) => (k === x.data.correct ? '✔ ' : '') + esc(o)).join(' · ') + '</small></span></label>'; });
        $('#khoList').innerHTML = html;
        const foot = () => { const n = items.filter(x => x.on).length, over = max && n > max;
          $('#khoFoot').innerHTML = '<button class="alt" id="khoBack" type="button">← Back</button><button class="alt" id="khoAll" type="button">All</button><button class="alt" id="khoNone" type="button">None</button><span' + (over ? ' style="color:#b0344e;font-weight:800"' : '') + '>' + n + ' selected' + (max ? ' / ' + max : '') + (over ? ' — untick ' + (n - max) + ' more' : '') + '</span><button class="use" id="khoGo" type="button"' + (n && !over ? '' : ' disabled') + '>' + (cfg.append ? 'Add ' + n + ' to my questions' : 'Import ' + n + ' questions') + '</button>' + (cfg.append ? '<button class="use" id="khoRep" type="button" style="background:#e9617f"' + (n && !over ? '' : ' disabled') + '>Replace all with ' + n + '</button>' : '');
          $('#khoBack').onclick = renderSets; $('#khoGo').onclick = () => go(cfg.append ? 'append' : 'replace'); if ($('#khoRep')) $('#khoRep').onclick = () => go('replace');
          $('#khoAll').onclick = () => { items.forEach(x => x.on = true); $('#khoList').querySelectorAll('input').forEach(i => i.checked = true); foot(); };
          $('#khoNone').onclick = () => { items.forEach(x => x.on = false); $('#khoList').querySelectorAll('input').forEach(i => i.checked = false); foot(); }; };
        $('#khoList').querySelectorAll('input[type=checkbox]').forEach(cb => cb.onchange = () => { items[Number(cb.dataset.i)].on = cb.checked; foot(); });
        foot();
      };
      /* Anh trong kho la duong dan /api/kho-image?k=...; game chi nhan anh nhung san (data:image) -> tai ve, thu nho, doi sang base64 */
      const toData = async (u) => {
        if (!u || /^data:/.test(u)) return u || '';
        if (/(^|\.)github\.io$/.test(location.hostname)) throw new Error('Library images are not available on GitHub Pages. Please use the main Joy Class site.');
        const r = await fetch(u); if (!r.ok) throw new Error('Cannot load image (' + r.status + ')');
        const bmp = await createImageBitmap(await r.blob()); const sc = Math.min(1, 360 / Math.max(bmp.width, bmp.height));
        const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(bmp.width * sc)); cv.height = Math.max(1, Math.round(bmp.height * sc));
        cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
        const blob = await new Promise(res => cv.toBlob(res, 'image/webp', 0.72));
        return await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = () => no(fr.error); fr.readAsDataURL(blob); });
      };
      const go = async (how) => {
        try {
          const chosen = items.filter(x => x.on); if (!chosen.length) return;
          const needData = cfg.headers.some(h => /^(question[ _]image|image [a-h]|option[1-4]_image|image url( \(optional\))?)$/i.test(h));
          if (needData && chosen.some(x => x.data.image || (x.data.optionImages || []).some(Boolean))) {
            msg('Preparing images…'); const cache = new Map(); const get = u => { if (!cache.has(u)) cache.set(u, toData(u)); return cache.get(u); };
            let imgFail = 0, imgErr = '';
            for (const x of chosen) { const d = Object.assign({}, x.data);
              if (d.image) d.image = await get(d.image).catch(e => { imgFail++; imgErr = (e && e.message) || String(e); return ''; });
              if (d.optionImages) d.optionImages = await Promise.all(d.optionImages.map(u => u ? get(u).catch(() => '') : ''));
              x.send = d; }
            msg('');
            if (imgFail) { msg('Could not load ' + imgFail + ' image(s) (' + imgErr + '). Please check your connection and press the button again.', true); return; }
          }
          if (max && chosen.length > max) throw new Error('Too many questions for this game (max ' + max + ').');
          const names = [...new Set(chosen.map(x => x.bank.title))];
          const csv = window.KhoCore.toCsv(window.EPEExport.buildRows(cfg, chosen.map(x => typOn ? Object.assign({}, x.send || x.data, { question: String(x.data.question || '').replace(/\s*\[type\]\s*$/i, '') + ' [type]' }) : (x.send || x.data)), { origin: location.origin, lesson: chosen[0].bank.unit }));
          const fname = (names.length === 1 ? names[0] : names[0] + ' + ' + (names.length - 1) + ' more').replace(/[\\/:*?"<>|]+/g, '') + '.csv';
          if (target) target.postMessage({ type: 'epe-kho-import', game: mapping, filename: fname, csv, mode: how }, '*');
          close();
        } catch (e) { msg(e.message || String(e), true); }
      };
      ['khoG', 'khoU', 'khoT'].forEach(id => $('#' + id).addEventListener('input', renderSets)); renderSets();
    } catch (e) { msg(e.message || String(e), true); $('#khoList').textContent = ''; }
  }

  window.addEventListener('message', e => {
    const d = e.data; if (!d || d.type !== 'epe-kho-open' || typeof d.game !== 'string') return;
    if (![...document.querySelectorAll('iframe')].some(f => f.contentWindow === e.source)) return;   /* chi nhan tu iframe game cua chinh trang */
    open(d.game, e.source);
  });
})();
