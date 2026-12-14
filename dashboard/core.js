// Shared helpers for the dashboard and the public page: language, formatting, icons, modal, toast, photos.
(function () {
  const LKEY = 'ij-lang';
  let lang = 'id';
  try { lang = localStorage.getItem(LKEY) || 'id'; } catch (e) { /* private mode */ }

  const t = (en, id) => (lang === 'id' ? id : en);
  const tx = (v) => (v == null ? '' : typeof v === 'object' ? (v[lang] ?? v.en ?? v.id ?? '') : String(v));
  const loc = () => (lang === 'id' ? 'id-ID' : 'en-US');
  const rp = (n) => 'Rp' + Math.round(n || 0).toLocaleString(loc());
  const num = (n) => Number(n || 0).toLocaleString(loc());
  const usdc = (n) => Number(n || 0).toLocaleString(loc(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' USDC';
  const date = (iso, time) => new Intl.DateTimeFormat(loc(), { day: 'numeric', month: 'short', ...(time ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}) }).format(new Date(iso));
  const dateLong = (iso) => new Intl.DateTimeFormat(loc(), { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const initials = (name) => String(name || '?').replace(/^(H\.|Hj\.|Ust\.|Pak|Bu|Ibu)\s+/i, '').split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase();
  const parseAmount = (s) => Number(String(s || '').replace(/[^\d]/g, '')) || 0;

  function setLang(next) {
    lang = next === 'en' ? 'en' : 'id';
    try { localStorage.setItem(LKEY, lang); } catch (e) { /* private mode */ }
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
    window.dispatchEvent(new CustomEvent('ij:lang', { detail: lang }));
  }
  document.documentElement.lang = lang;
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lang]');
    if (b && b.dataset.lang !== lang) setLang(b.dataset.lang);
  });
  window.addEventListener('storage', (e) => { if (e.key === LKEY && e.newValue && e.newValue !== lang) setLang(e.newValue); });

  const langSwitch = () => `
    <div class="lang" role="group" aria-label="${t('Language', 'Bahasa')}">
      <button type="button" data-lang="id" aria-pressed="${lang === 'id'}">ID</button>
      <button type="button" data-lang="en" aria-pressed="${lang === 'en'}">EN</button>
    </div>`;

  // ---------- Faiths ----------
  const FAITHS = {
    masjid: { label: 'Masjid', sub: { en: 'Mosque, musala', id: 'Islam' } },
    gereja: { label: 'Gereja', sub: { en: 'Church', id: 'Kristen, Katolik' } },
    vihara: { label: 'Vihara', sub: { en: 'Buddhist temple', id: 'Buddha' } },
    pura: { label: 'Pura', sub: { en: 'Hindu temple', id: 'Hindu' } },
    klenteng: { label: 'Klenteng', sub: { en: 'Chinese temple', id: 'Konghucu, Tao' } },
    sinagoga: { label: 'Sinagoga', sub: { en: 'Synagogue', id: 'Yahudi' } },
  };

  // ---------- Icons (stroke, 24px grid) ----------
  const P = {
    overview: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
    programs: 'M4 6h16M4 12h16M4 18h10',
    approvals: 'M5 12.5l4.5 4.5L19 7.5',
    donations: 'M12 4v16M4 12h16',
    payouts: 'M4 17l5-5 4 4 7-8',
    objections: 'M12 4l8 4v5c0 4-3.5 6.5-8 7-4.5-.5-8-3-8-7V8z',
    board: 'M9 4.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 7M21 20c0-2.6-1.6-4.8-4-5.6',
    profile: 'M4 21V10l8-6 8 6v11M9 21v-6h6v6',
    activity: 'M3 12h4l3-8 4 16 3-8h4',
    external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
    plus: 'M12 6v12M6 12h12',
    close: 'M6 6l12 12M18 6L6 18',
    menu: 'M4 7h16M4 12h16M4 17h16',
    search: 'M11 4.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM20 20l-4-4',
    chev: 'M8 10l4 4 4-4',
    right: 'M10 7l5 5-5 5',
    lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z',
    check: 'M6 12.5l4 4L18 8',
    info: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 8v5M12 16.5v.01',
    camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
    trash: 'M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13',
    pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 7a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z',
    phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z',
    mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
    copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
    download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
    user: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21c0-4 3.6-7 8-7s8 3 8 7',
    swap: 'M7 7h13l-3-3M17 17H4l3 3',
    reset: 'M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4',
    share: 'M8 12h8M12 8l4 4-4 4M4 4v16h16',
    edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
    branch: 'M6 4v10M6 14a4 4 0 0 0 4 4h4M18 6a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM6 4a2 2 0 1 1 0 0',
    globe: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z',
    plan: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z',
    eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
  };
  const icon = (name, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[name] || ''}"/></svg>`;
  const ring = '<svg viewBox="-5.5 -0.5 271 271" aria-hidden="true"><g fill="currentColor" stroke="none"><circle cx="130" cy="31.9" r="31.9"/><circle cx="190.6" cy="51.6" r="31.9"/><circle cx="228.1" cy="103.2" r="31.9"/><circle cx="228.1" cy="166.9" r="31.9"/><circle cx="190.6" cy="218.5" r="31.9"/><circle cx="130" cy="238.2" r="31.9"/><circle cx="69.4" cy="218.5" r="31.9"/><circle cx="31.9" cy="166.9" r="31.9"/><circle cx="31.9" cy="103.2" r="31.9"/><circle cx="69.4" cy="51.6" r="31.9"/></g></svg>';

  // ---------- Toast ----------
  let toastEl, toastTimer;
  function toast(msg, kind) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.toggle('toast-bad', kind === 'bad');
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 3600);
  }

  // ---------- Modal ----------
  // modal({ title, body, actions: [{ label, kind, onClick(close, root) -> false keeps it open }], wide })
  function modal({ title, body, actions = [], wide, onMount }) {
    const prev = document.activeElement;
    const root = document.createElement('div');
    root.className = 'modal-wrap';
    root.innerHTML = `
      <div class="modal${wide ? ' modal-wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="mt">
        <header class="modal-head">
          <h2 id="mt">${title}</h2>
          <button class="icon-btn" type="button" data-close aria-label="${t('Close', 'Tutup')}">${icon('close')}</button>
        </header>
        <div class="modal-body">${body}</div>
        ${actions.length ? `<footer class="modal-foot">${actions.map((a, i) => `<button type="button" class="btn ${a.kind === 'primary' ? 'btn-primary' : a.kind === 'danger' ? 'btn-danger' : 'btn-quiet'}" data-act="${i}">${a.label}</button>`).join('')}</footer>` : ''}
      </div>`;
    document.body.appendChild(root);
    document.body.classList.add('modal-open');
    const close = () => {
      root.remove();
      if (!document.querySelector('.modal-wrap')) document.body.classList.remove('modal-open');
      document.removeEventListener('keydown', onKey);
      prev && prev.focus && prev.focus();
    };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    root.addEventListener('click', async (e) => {
      if (e.target === root || e.target.closest('[data-close]')) return close();
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const a = actions[+b.dataset.act];
      const keep = a.onClick ? await a.onClick(close, root, b) : undefined;
      if (keep !== false) close();
    });
    if (onMount) onMount(root, close);
    const first = root.querySelector('input, textarea, select, .modal-foot .btn-primary');
    (first || root.querySelector('[data-close]')).focus();
    return { root, close };
  }

  // Passkey prompt stand-in: spinner on the button for a moment
  function passkey(btn) {
    return new Promise((res) => {
      if (!btn) return setTimeout(res, 900);
      const html = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = `<span class="spin"></span>${t('Confirm on your device…', 'Konfirmasi di perangkat Anda…')}`;
      setTimeout(() => { btn.innerHTML = html; btn.disabled = false; res(); }, 1100);
    });
  }

  // ---------- Photos: downscale to keep localStorage small ----------
  function readPhoto(file, max = 1280, quality = 0.82) {
    return new Promise((res, rej) => {
      if (!file || !/^image\//.test(file.type)) return rej(new Error('type'));
      const r = new FileReader();
      r.onload = () => {
        const img = new Image();
        img.onload = () => {
          const k = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          res(c.toDataURL('image/jpeg', quality));
        };
        img.onerror = rej;
        img.src = r.result;
      };
      r.onerror = rej;
      r.readAsDataURL(file);
    });
  }

  // Thumbnails that open in a lightbox
  const thumbs = (list, label) => (list && list.length) ? `<ul class="thumbs">${list.map((src, i) => `<li><button type="button" class="thumb" data-lightbox="${i}" data-lb-set="${esc(label || '')}" aria-label="${esc(label || '')} ${i + 1}"><img src="${src}" alt="" loading="lazy"></button></li>`).join('')}</ul>` : '';
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lightbox]');
    if (!b) return;
    const list = [...b.closest('.thumbs').querySelectorAll('img')].map((i) => i.src);
    let i = +b.dataset.lightbox;
    const m = modal({ wide: true, title: esc(b.dataset.lbSet || ''), body: `<figure class="lightbox"><img data-lb-img src="${list[i]}" alt=""></figure>${list.length > 1 ? `<div class="lb-nav"><button class="btn btn-quiet btn-sm" type="button" data-lb="-1">←</button><span class="mono" data-lb-n>${i + 1} / ${list.length}</span><button class="btn btn-quiet btn-sm" type="button" data-lb="1">→</button></div>` : ''}` });
    m.root.addEventListener('click', (ev) => {
      const nb = ev.target.closest('[data-lb]'); if (!nb) return;
      i = (i + +nb.dataset.lb + list.length) % list.length;
      m.root.querySelector('[data-lb-img]').src = list[i];
      m.root.querySelector('[data-lb-n]').textContent = `${i + 1} / ${list.length}`;
    });
  });

  // A photo picker inside a modal: returns { get() } with the compressed photos
  function photoPicker(root, sel, max = 6) {
    const box = root.querySelector(sel);
    const photos = [];
    const draw = () => {
      box.querySelector('[data-pp-list]').innerHTML = photos.map((src, i) => `<li><img src="${src}" alt=""><button type="button" class="icon-btn gal-del" data-pp-del="${i}" aria-label="${t('Remove photo', 'Hapus foto')}">${icon('close')}</button></li>`).join('');
      box.querySelector('[data-pp-add]').hidden = photos.length >= max;
    };
    box.addEventListener('change', async (e) => {
      if (!e.target.matches('input[type=file]')) return;
      for (const f of [...e.target.files].slice(0, max - photos.length)) {
        try { photos.push(await readPhoto(f, 1100, 0.74)); } catch (err) { toast(t('That file isn’t a photo we can read.', 'File itu bukan foto yang bisa dibaca.'), 'bad'); }
      }
      e.target.value = '';
      draw();
    });
    box.addEventListener('click', (e) => { const d = e.target.closest('[data-pp-del]'); if (d) { photos.splice(+d.dataset.ppDel, 1); draw(); } });
    draw();
    return { get: () => photos.slice() };
  }
  const pickerHtml = (id, label, hint) => `
    <div class="pp" id="${id}">
      <p class="lbl">${label}</p>
      <ul class="pp-list"><span data-pp-list style="display:contents"></span>
        <li data-pp-add><label class="gal-add">${icon('camera')}<span>${t('Add photo', 'Tambah foto')}</span><input type="file" accept="image/*" multiple hidden></label></li></ul>
      ${hint ? `<p class="hint">${hint}</p>` : ''}
    </div>`;

  const avatar = (m, size = '') => m && m.photo
    ? `<img class="avatar ${size}" src="${m.photo}" alt="">`
    : `<span class="avatar ${size}" aria-hidden="true">${esc(initials(m && m.name))}</span>`;

  const waLink = (phone) => 'https://wa.me/' + String(phone || '').replace(/[^\d]/g, '').replace(/^0/, '62');
  // Official Google Maps embed (no API key needed), pinned at the place's coordinates
  const mapEmbed = (lat, lng) => `https://maps.google.com/maps?q=${lat},${lng}&z=17&hl=${lang}&output=embed`;
  const mapLink = (lat, lng) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

  window.IJ = {
    get lang() { return lang; }, setLang, t, tx, rp, num, usdc, date, dateLong, esc, initials, parseAmount,
    langSwitch, FAITHS, icon, ring, toast, modal, passkey, readPhoto, avatar, waLink, mapEmbed, mapLink, thumbs, photoPicker, pickerHtml,
  };
})();
