// Overview, programs list, program detail, program form
(function () {
  const S = window.IJStore;
  const { t, tx, rp, num, usdc, date, esc, icon, toast, modal, parseAmount, thumbs } = window.IJ;
  const D = window.IJD;
  const V = window.IJViews;

  // ---------- Globe data ----------
  function cityPoints(programId) {
    const map = new Map();
    S.db.donations.filter((x) => !programId || x.program === programId).forEach((x) => {
      const c = S.CITIES[x.city];
      if (!c) return;
      const k = x.city;
      const cur = map.get(k) || { id: k.toLowerCase().replace(/\s+/g, '-'), name: k, country: c.country, location: c.location, donors: 0, total: 0 };
      cur.donors += 1; cur.total += x.amount;
      map.set(k, cur);
    });
    return [...map.values()].sort((a, b) => b.total - a.total);
  }
  window.IJD.cityPoints = cityPoints;

  function originsHtml(points, home) {
    const total = points.reduce((n, c) => n + c.total, 0) || 1;
    const donors = points.reduce((n, c) => n + c.donors, 0);
    const byCountry = {};
    points.forEach((c) => { byCountry[c.country] = byCountry[c.country] || { donors: 0, total: 0 }; byCountry[c.country].donors += c.donors; byCountry[c.country].total += c.total; });
    const top = Object.entries(byCountry).sort((a, b) => b[1].total - a[1].total)[0];
    const max = Math.max(...points.map((c) => c.total), 1);
    const insight = top ? t(
      `<b>${top[1].donors} of ${donors} donors</b> send from ${esc(top[0])}, ${Math.round((top[1].total / total) * 100)}% of the total. The rest come from ${Object.keys(byCountry).length - 1} other ${Object.keys(byCountry).length - 1 === 1 ? 'country' : 'countries'}.`,
      `<b>${top[1].donors} dari ${donors} donatur</b> mengirim dari ${esc(top[0])}, ${Math.round((top[1].total / total) * 100)}% dari total. Sisanya dari ${Object.keys(byCountry).length - 1} negara lain.`,
    ) : '';
    return `
      <div class="origins">
        <div>
          <div class="globe-wrap" data-globe role="img" aria-label="${t('Globe with arcs from donor cities to', 'Globe dengan garis dari kota donatur ke')} ${esc(home.name)}">
            <canvas></canvas>
            <p class="globe-fallback">${t('This browser can’t draw the globe. The list shows the same numbers.', 'Browser ini tidak bisa menampilkan globe. Daftar di samping berisi angka yang sama.')}</p>
          </div>
          <p class="globe-hint">${t('Drag to turn. Pick a city to find it.', 'Geser untuk memutar. Pilih kota untuk melihatnya di globe.')}</p>
        </div>
        <div>
          <p class="origin-insight">${insight}</p>
          <div class="cities" data-cities>
            ${points.map((c) => `
              <button class="city" type="button" data-city-id="${c.id}">
                <span class="city-dot" aria-hidden="true"></span>
                <span class="city-name">${esc(c.name)}<span>${c.donors} ${t(c.donors === 1 ? 'donor' : 'donors', 'donatur')}</span></span>
                <span class="city-amt mono">${rp(c.total)}</span>
                <span class="city-bar" aria-hidden="true"><span style="--p:${((c.total / max) * 100).toFixed(1)}"></span></span>
              </button>`).join('')}
          </div>
          <p class="city-home"><i aria-hidden="true"></i>${t('All of it goes to', 'Semuanya untuk')} ${esc(home.name)}, ${esc(home.place)}</p>
        </div>
      </div>`;
  }

  // Keep one globe alive across re-renders of the same page
  function mountGlobe(root, points, home) {
    const slot = root.querySelector('[data-globe]');
    if (!slot) return () => {};
    const key = JSON.stringify(points.map((c) => [c.id, c.donors])) + home.lat + home.lng;
    const cache = window.__ijGlobe;
    let api;
    if (cache && cache.key === key) {
      slot.replaceWith(cache.wrap);
      api = cache.api;
    } else {
      if (cache) { cache.api && cache.api.destroy(); window.__ijGlobe = null; }
      const go = () => {
        api = window.IJGlobe.mount(slot, { cities: points, home: [home.lat, home.lng] });
        window.__ijGlobe = { key, wrap: slot, api };
      };
      window.IJGlobe ? go() : window.addEventListener('ij:globe', go, { once: true });
    }
    const wrapNow = () => (window.__ijGlobe ? window.__ijGlobe.wrap : slot);
    root.querySelector('[data-cities]')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-city-id]');
      if (!b) return;
      root.querySelectorAll('.city').forEach((x) => x.classList.toggle('is-on', x === b));
      (window.__ijGlobe?.api || api)?.focus(b.dataset.cityId);
    });
    root.addEventListener('mouseover', (e) => {
      const tr = e.target.closest('[data-pulse]');
      if (tr) (window.__ijGlobe?.api || api)?.pulse(tr.dataset.pulse);
    });
    return () => {
      setTimeout(() => {
        const c = window.__ijGlobe;
        if (c && !document.contains(c.wrap)) { c.api && c.api.destroy(); window.__ijGlobe = null; }
      }, 0);
      return wrapNow;
    };
  }
  window.IJD.originsHtml = originsHtml;
  window.IJD.mountGlobe = mountGlobe;

  const cityId = (name) => name.toLowerCase().replace(/\s+/g, '-');

  function donationRows(list, opts = {}) {
    return list.map((x) => {
      const p = S.program(x.program);
      return `<tr data-pulse="${cityId(x.city)}">
        <td class="mono">${x.code}</td>
        ${opts.program ? `<td>${esc(tx(p.name))}</td>` : ''}
        <td>${esc(x.city)}</td>
        <td class="num"><span class="mono">${rp(x.amount)}</span><span class="usdc mono">${usdc(x.usdc)}</span></td>
        <td class="num subtle">${date(x.at)}</td>
      </tr>`;
    }).join('');
  }
  window.IJD.donationRows = donationRows;

  // ---------- Overview ----------
  function attention() {
    const me = S.me();
    const pend = S.pendingStages();
    const mine = pend.find(({ p, s }) => S.canApprove(me, p, s));
    const pausedOne = pend.find(({ p, s }) => S.paused(p, s));
    const waiting = pend.find(({ s }) => s.approvals.some((a) => a.by === me.id));
    let ready = null;
    S.db.programs.forEach((p) => p.stages.forEach((s) => { if (!ready && S.stageState(p, s) === 'ready' && S.canRequest(me, p)) ready = { p, s }; }));

    const facts = (p, s) => `
      <dl class="att-facts">
        <div><dt>${t('Paid to', 'Dibayar ke')}</dt><dd>${esc(s.payee?.name || '—')}<br><span class="mono subtle">QRIS · NMID ${esc(s.payee?.nmid || '—')}</span></dd></div>
        <div><dt>${t('Receipt', 'Nota')}</dt><dd><span class="file-chip">${esc(s.receipt || '—')}</span><br><span class="subtle">${t('requested by', 'diajukan oleh')} ${D.who(s.submittedBy)}</span></dd></div>
        <div><dt>${t('Donor objections', 'Keberatan donatur')}</dt><dd>${S.objectionsOf(p.id, s.id).length} ${t('of', 'dari')} ${S.donors(p)}<br><span class="subtle">${t('review starts at', 'ditinjau mulai')} ${S.threshold(p)}</span></dd></div>
      </dl>`;

    if (mine) {
      const { p, s } = mine;
      const left = p.rule.approve - s.approvals.length;
      return `
        <section class="attention" aria-labelledby="att-title">
          <div class="att-main">
            <p class="att-label"><span class="pulse" aria-hidden="true"></span>${t('Waiting for your approval', 'Menunggu persetujuan Anda')}</p>
            <h2 id="att-title">${esc(tx(p.name))} · ${t('Stage', 'Tahap')} ${D.stageNo(p, s)} · ${esc(tx(s.name))}</h2>
            <p class="att-amount mono">${rp(s.amount)}</p>
            <p class="att-copy">${left === 1
              ? t(`Yours is the last approval needed. Once you approve, the rupiah goes straight to ${esc(s.payee?.name || 'the payee')}’s QR code and cannot be pulled back.`, `Tinggal persetujuan Anda. Setelah disetujui, rupiah langsung dibayar ke QR ${esc(s.payee?.name || 'penerima')} dan tidak bisa ditarik kembali.`)
              : t(`${left} approvals are still needed, including yours.`, `Masih perlu ${left} persetujuan, termasuk dari Anda.`)}</p>
            ${s.note ? `<p class="att-note">“${esc(tx(s.note))}”</p>` : ''}
            ${facts(p, s)}
            <div class="att-actions">
              <button class="btn btn-invert" type="button" data-approve="${p.id}/${s.id}">${icon('lock')}<span>${t('Approve with passkey', 'Setujui dengan passkey')}</span></button>
              <button class="btn btn-ghost-inv" type="button" data-hold="${p.id}/${s.id}">${t('Hold and ask', 'Tahan dan tanya')}</button>
              <a class="btn btn-ghost-inv" href="#/programs/${p.id}">${t('Open program', 'Buka program')}</a>
            </div>
          </div>
          ${D.signers(p, s, true)}
        </section>`;
    }
    if (pausedOne) {
      const { p, s } = pausedOne;
      return `
        <section class="attention attention-warn" aria-labelledby="att-title">
          <div class="att-main">
            <p class="att-label">${t('Paused by donor objections', 'Ditahan karena keberatan donatur')}</p>
            <h2 id="att-title">${esc(tx(p.name))} · ${t('Stage', 'Tahap')} ${D.stageNo(p, s)} · ${esc(tx(s.name))}</h2>
            <p class="att-copy">${S.objectionsOf(p.id, s.id).length} ${t('of', 'dari')} ${S.donors(p)} ${t('donors objected, which is a third or more. Approvals are paused until the board posts a public answer.', 'donatur keberatan, sepertiga atau lebih. Persetujuan ditahan sampai pengurus mengirim jawaban publik.')}</p>
            <div class="att-actions">
              <button class="btn btn-invert" type="button" data-respond="${p.id}/${s.id}">${t('Answer publicly', 'Jawab secara terbuka')}</button>
              <a class="btn btn-ghost-inv" href="#/objections">${t('See objections', 'Lihat keberatan')}</a>
            </div>
          </div>
          ${D.signers(p, s, true)}
        </section>`;
    }
    const missing = S.reportsMissing().find(({ p }) => S.canRequest(me, p));
    if (missing) {
      const { p, s } = missing;
      return `
        <section class="attention attention-warn" aria-labelledby="att-title">
          <div class="att-main">
            <p class="att-label">${t('Report needed', 'Laporan dibutuhkan')}</p>
            <h2 id="att-title">${esc(tx(p.name))} · ${t('Stage', 'Tahap')} ${D.stageNo(p, s)} · ${esc(tx(s.name))}</h2>
            <p class="att-amount mono">${rp(s.amount)}</p>
            <p class="att-copy">${t(`Paid to ${esc(s.payee?.name || '')} on ${date(s.releasedAt)}. Post the paid receipt and photos of the result so donors can see them. Until then, the next stage of this program can’t be requested.`, `Sudah dibayar ke ${esc(s.payee?.name || '')} pada ${date(s.releasedAt)}. Kirim kwitansi lunas dan foto hasilnya agar donatur bisa melihat. Sebelum itu, tahap berikutnya di program ini belum bisa diajukan.`)}</p>
            <div class="att-actions">
              <button class="btn btn-invert" type="button" data-report="${p.id}/${s.id}">${t('Add report', 'Isi laporan')}</button>
              <a class="btn btn-ghost-inv" href="#/programs/${p.id}">${t('Open program', 'Buka program')}</a>
            </div>
          </div>
        </section>`;
    }
    if (waiting) {
      const { p, s } = waiting;
      const left = p.rule.approve - s.approvals.length;
      return `
        <section class="attention attention-calm" aria-labelledby="att-title">
          <div class="att-main">
            <p class="att-label">${t('You approved', 'Anda sudah menyetujui')}</p>
            <h2 id="att-title">${esc(tx(p.name))} · ${t('Stage', 'Tahap')} ${D.stageNo(p, s)} · ${esc(tx(s.name))}</h2>
            <p class="att-amount mono">${rp(s.amount)}</p>
            <p class="att-copy">${t(`Waiting for ${left} more ${left === 1 ? 'approval' : 'approvals'}. Nothing else needs you right now.`, `Menunggu ${left} persetujuan lagi. Tidak ada lagi yang perlu Anda kerjakan sekarang.`)}</p>
            <div class="att-actions"><a class="btn btn-ghost-inv" href="#/programs/${p.id}">${t('Open program', 'Buka program')}</a></div>
          </div>
          ${D.signers(p, s, true)}
        </section>`;
    }
    if (ready) {
      const { p, s } = ready;
      return `
        <section class="attention attention-calm" aria-labelledby="att-title">
          <div class="att-main">
            <p class="att-label">${t('Ready when the work is', 'Siap saat pekerjaannya siap')}</p>
            <h2 id="att-title">${esc(tx(p.name))} · ${t('Stage', 'Tahap')} ${D.stageNo(p, s)} · ${esc(tx(s.name))}</h2>
            <p class="att-amount mono">${rp(s.amount)}</p>
            <p class="att-copy">${t('This stage is funded and the previous one is paid. Request its release with the receipt or quote, and the board can approve it.', 'Dana tahap ini sudah cukup dan tahap sebelumnya sudah dibayar. Ajukan pencairan dengan nota atau penawaran, lalu pengurus bisa menyetujui.')}</p>
            <div class="att-actions">
              <button class="btn btn-invert" type="button" data-request="${p.id}/${s.id}">${t('Request release', 'Ajukan pencairan')}</button>
              <a class="btn btn-ghost-inv" href="#/programs/${p.id}">${t('Open program', 'Buka program')}</a>
            </div>
          </div>
        </section>`;
    }
    return `
      <section class="attention attention-calm" aria-labelledby="att-title">
        <div class="att-main">
          <p class="att-label">${t('All clear', 'Semua beres')}</p>
          <h2 id="att-title">${t('Nothing needs your signature', 'Tidak ada yang perlu Anda tanda tangani')}</h2>
          <p class="att-copy">${t('New requests show up here first.', 'Pengajuan baru akan muncul di sini lebih dulu.')}</p>
          ${S.isMain(S.me()) ? `<div class="att-actions"><a class="btn btn-invert" href="#/programs/new">${t('Start a program', 'Buat program')}</a></div>` : ''}
        </div>
      </section>`;
  }

  function figures() {
    const ps = S.db.programs.filter((p) => p.status !== 'draft');
    const sum = (fn) => ps.reduce((n, p) => n + fn(p), 0);
    const payouts = ps.reduce((n, p) => n + p.stages.filter((s) => s.status === 'released').length, 0);
    const open = S.pendingStages().reduce((n, { p, s }) => n + S.objectionsOf(p.id, s.id).length, 0);
    return `
      <section class="figures" aria-label="${t('Money at a glance', 'Ringkasan dana')}">
        <a class="figure" href="#/programs"><p class="fig-label">${t('Held in escrow', 'Ditahan di escrow')}</p><p class="fig-value mono">${rp(sum(S.held))}</p><p class="fig-note">${t('Locked until the board approves', 'Terkunci sampai pengurus menyetujui')}</p></a>
        <a class="figure" href="#/payouts"><p class="fig-label">${t('Paid to stores and workers', 'Sudah dibayar ke toko dan pekerja')}</p><p class="fig-value mono">${rp(sum(S.released))}</p><p class="fig-note">${payouts} ${t(payouts === 1 ? 'payout' : 'payouts', 'pencairan')}, ${t('via Gaian', 'lewat Gaian')}</p></a>
        <a class="figure" href="#/donations"><p class="fig-label">${t('Raised', 'Terkumpul')}</p><p class="fig-value mono">${rp(sum(S.raised))}</p><p class="fig-note">${num(S.db.donations.length)} ${t('donations', 'donasi')} · ${ps.length} ${t('programs', 'program')}</p></a>
        <a class="figure" href="#/objections"><p class="fig-label">${t('Open objections', 'Keberatan terbuka')}</p><p class="fig-value mono">${open}</p><p class="fig-note">${t('Anonymous, ZK-verified', 'Anonim, diverifikasi ZK')}</p></a>
      </section>`;
  }

  function stageRows(p) {
    return `<ol class="stages">${p.stages.map((s) => {
      const st = S.stageState(p, s);
      const cur = st === 'pending' || st === 'ready';
      return `
        <li class="stage${cur ? ' is-current' : ''}">
          <span class="stage-no">${D.stageNo(p, s)}</span>
          <span class="stage-name">${esc(tx(s.name))}<span class="subtle">${esc(s.payee?.name || t('Payee set when requested', 'Penerima diisi saat diajukan'))}</span></span>
          <span class="pips" aria-label="${s.approvals.length} ${t('of', 'dari')} ${p.rule.approve}">${Array.from({ length: p.rule.approve }, (_, i) => `<i class="${i < s.approvals.length ? 'on' : ''}"></i>`).join('')}<b>${s.approvals.length}/${p.rule.approve}</b></span>
          <span class="stage-amt mono">${rp(s.amount)}</span>
          ${S.paused(p, s) ? D.pill('paused') : D.pill(st)}
          <span class="stage-when subtle">${D.stateNote(p, s)}</span>
        </li>`;
    }).join('')}</ol>`;
  }
  window.IJD.stageRows = stageRows;

  V.overview = {
    title: () => t('Overview', 'Ringkasan'),
    render() {
      const h = S.db.house; const g = S.db.governance;
      const focus = S.pendingStages()[0]?.p || S.db.programs.find((p) => p.status === 'open') || S.db.programs[0];
      const others = S.db.programs.filter((p) => p !== focus);
      const latest = S.db.donations.slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
      const events = S.db.events.slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
      const objStages = S.pendingStages();
      const points = cityPoints();
      const extra = D.forMeCount() - (S.pendingStages().some(({ p, s }) => S.canApprove(S.me(), p, s)) ? 1 : 0);
      return `
        <div class="page-head">
          <p class="eyebrow">${t('Overview', 'Ringkasan')}</p>
          <h1>${esc(h.name)}</h1>
          <p class="lead"><a class="link-quiet lead-link" href="#/board">${t('Preset', 'Preset')} ${esc(tx(D.PRESET_NAMES[g.preset]))}</a>. ${t(`Each stage is released once ${g.approve} of ${S.approvers().length} board members approve.`, `Setiap tahap dicairkan setelah ${g.approve} dari ${S.approvers().length} pengurus menyetujui.`)}</p>
        </div>
        ${h.sample ? `<div class="banner">${icon('info')}<p>${t(`${esc(h.name)} is a real place used as an example. It is not registered on intereliJ: the people, programs, donations and photos are sample data.`, `${esc(h.name)} adalah tempat nyata yang dipakai sebagai contoh. Tempat ini belum terdaftar di intereliJ: pengurus, program, donasi dan fotonya adalah data contoh.`)}</p></div>` : ''}
        ${attention()}
        ${extra > 0 ? `<a class="notice" href="#/approvals">${icon('info')}<span>${t(`${extra} more ${extra === 1 ? 'item waits' : 'items wait'} for you in Approvals.`, `${extra} hal lain menunggu Anda di Persetujuan.`)}</span>${icon('right')}</a>` : ''}
        ${figures()}
        ${focus ? `
        <section class="panel" aria-labelledby="prog-title">
          <header class="panel-head">
            <div>
              <h2 id="prog-title">${esc(tx(focus.name))}</h2>
              <p class="panel-sub">${focus.stages.length} ${t('stages', 'tahap')} · ${rp(S.raised(focus))} ${t('of', 'dari')} ${rp(S.target(focus))} · ${S.donors(focus)} ${t('donors', 'donatur')}</p>
            </div>
            <a class="btn btn-quiet btn-sm" href="#/programs/${focus.id}">${t('Open program', 'Buka program')}</a>
          </header>
          ${D.track(focus)}
          <ul class="legend" aria-hidden="true">
            <li><span class="key key-released"></span>${t('Released', 'Cair')}</li>
            <li><span class="key key-pending"></span>${t('Waiting for approval', 'Menunggu persetujuan')}</li>
            <li><span class="key key-ready"></span>${t('Ready to request', 'Siap diajukan')}</li>
            <li><span class="key key-locked"></span>${t('Locked', 'Terkunci')}</li>
          </ul>
          ${stageRows(focus)}
        </section>` : ''}
        <section class="panel" aria-labelledby="org-title">
          <header class="panel-head"><div><h2 id="org-title">${t('Where donations come from', 'Asal donasi')}</h2><p class="panel-sub">${t('All programs · by the city the USDC was sent from', 'Semua program · menurut kota pengirim USDC')}</p></div></header>
          ${originsHtml(points, { name: h.name, place: h.city.replace(/^Kabupaten\s+|^Kota\s+/, ''), lat: h.lat, lng: h.lng })}
        </section>
        <div class="split">
          <section class="panel" aria-labelledby="don-title">
            <header class="panel-head"><div><h2 id="don-title">${t('Latest donations', 'Donasi terbaru')}</h2><p class="panel-sub">${t('Shown by receipt code only. Donor names are never stored.', 'Hanya kode kuitansi yang ditampilkan. Nama donatur tidak pernah disimpan.')}</p></div></header>
            <div class="table-wrap"><table class="table">
              <thead><tr><th scope="col">${t('Receipt', 'Kuitansi')}</th><th scope="col">${t('Sent from', 'Dikirim dari')}</th><th scope="col" class="num">${t('Amount', 'Jumlah')}</th><th scope="col" class="num">${t('Date', 'Tanggal')}</th></tr></thead>
              <tbody>${donationRows(latest)}</tbody>
            </table></div>
            <a class="panel-foot" href="#/donations">${t(`All ${S.db.donations.length} donations`, `Semua ${S.db.donations.length} donasi`)}</a>
          </section>
          <section class="panel" aria-labelledby="act-title">
            <header class="panel-head"><div><h2 id="act-title">${t('Fund activity', 'Aliran dana')}</h2><p class="panel-sub">${t('Every step is recorded on Stellar.', 'Setiap langkah tercatat di Stellar.')}</p></div></header>
            <ol class="feed">${events.map(D.eventHtml).join('')}</ol>
            <a class="panel-foot" href="#/activity">${t('Full history', 'Riwayat lengkap')}</a>
          </section>
        </div>
        <div class="split split-uneven">
          <section class="panel" aria-labelledby="obj-title">
            <header class="panel-head"><div><h2 id="obj-title">${t('Donor objections', 'Keberatan donatur')}</h2><p class="panel-sub">${t('On stages waiting for approval', 'Pada tahap yang menunggu persetujuan')}</p></div></header>
            ${objStages.length ? objStages.map(({ p, s }) => {
              const n = S.objectionsOf(p.id, s.id).length; const th = S.threshold(p); const all = S.donors(p);
              return `
                <p class="obj-ref">${D.stageRef(p, s)}</p>
                <div class="obj-meter" role="img" aria-label="${n} / ${th}">
                  <span class="obj-fill" style="width:${Math.min(100, (n / all) * 100)}%"></span>
                  <span class="obj-mark" style="left:${(th / all) * 100}%"><span>${t('Review at', 'Ditinjau di')} ${th}</span></span>
                </div>
                <p class="obj-count"><span class="mono">${n}</span> ${t('of', 'dari')} ${all} ${t('donors objected', 'donatur keberatan')}</p>`;
            }).join('') : `<p class="muted-p">${t('No stage is waiting for approval, so there is nothing to object to.', 'Tidak ada tahap yang menunggu persetujuan, jadi belum ada yang bisa diajukan keberatan.')}</p>`}
            <a class="panel-foot" href="#/objections">${t('How objections work', 'Cara kerja keberatan')}</a>
          </section>
          <section class="panel" aria-labelledby="other-title">
            <header class="panel-head"><div><h2 id="other-title">${t('Other programs', 'Program lain')}</h2></div><a class="link-quiet" href="#/programs">${t('All programs', 'Semua program')}</a></header>
            <ul class="programs">${others.map((p) => `
              <li><a class="program" href="#/programs/${p.id}">
                <div><p class="program-name">${esc(tx(p.name))}</p><p class="subtle">${S.donors(p)} ${t('donors', 'donatur')} · ${p.stages.length} ${t('stages', 'tahap')}</p></div>
                <div class="program-progress"><p class="mono">${rp(S.raised(p))} <span class="subtle">${t('of', 'dari')} ${rp(S.target(p))}</span></p><span class="bar" style="--p:${Math.min(100, (S.raised(p) / (S.target(p) || 1)) * 100).toFixed(1)}"><span></span></span></div>
                ${D.programPill(p)}
              </a></li>`).join('')}</ul>
          </section>
        </div>
        <footer class="foot">${t('intereliJ · prototype for the Build Your Bridge Hackathon on Stellar testnet. Amounts and receipts are sample data.', 'intereliJ · prototipe untuk Build Your Bridge Hackathon di Stellar testnet. Jumlah dan kuitansi adalah data contoh.')}</footer>`;
    },
    mount(root) {
      bindStageActions(root);
      const h = S.db.house;
      return mountGlobe(root, cityPoints(), { lat: h.lat, lng: h.lng });
    },
  };

  function bindStageActions(root) {
    root.addEventListener('click', (e) => {
      const a = e.target.closest('[data-approve]');
      if (a) { const [pid, sid] = a.dataset.approve.split('/'); return D.approveFlow(pid, sid, a); }
      const h = e.target.closest('[data-hold]');
      if (h) { const [pid, sid] = h.dataset.hold.split('/'); return D.holdFlow(pid, sid); }
      const r = e.target.closest('[data-request]');
      if (r) { const [pid, sid] = r.dataset.request.split('/'); return D.requestFlow(pid, sid); }
      const rp0 = e.target.closest('[data-report]');
      if (rp0) { const [pid, sid] = rp0.dataset.report.split('/'); return D.reportFlow(pid, sid); }
      const o = e.target.closest('[data-respond]');
      if (o) { const [pid, sid] = o.dataset.respond.split('/'); return D.respondFlow(pid, sid); }
    });
  }
  window.IJD.bindStageActions = bindStageActions;

  // ---------- Programs list ----------
  V.programs = {
    title: () => t('Programs', 'Program'),
    render(ctx) {
      const tab = ctx.query.get('tab') || 'all';
      const list = S.db.programs.filter((p) => tab === 'all' || p.status === tab);
      const counts = { all: S.db.programs.length, open: 0, draft: 0, done: 0 };
      S.db.programs.forEach((p) => { counts[p.status]++; });
      const tabs = [['all', t('All', 'Semua')], ['open', t('Raising', 'Menggalang')], ['draft', t('Drafts', 'Draf')], ['done', t('Completed', 'Selesai')]];
      return `
        <div class="page-head row">
          <div><p class="eyebrow">${t('Programs', 'Program')}</p><h1>${t('What the congregation is raising for', 'Yang sedang digalang umat')}</h1>
          <p class="lead">${t('Each program is split into stages of work. Money for a stage stays in escrow until the board approves it.', 'Setiap program dibagi menjadi tahap pekerjaan. Dana tiap tahap tetap di escrow sampai pengurus menyetujui.')}</p></div>
          ${S.isMain(S.me()) ? `<a class="btn btn-primary" href="#/programs/new">${icon('plus')}${t('New program', 'Program baru')}</a>` : ''}
        </div>
        <nav class="tabs" aria-label="${t('Filter programs', 'Saring program')}">
          ${tabs.map(([k, l]) => `<a class="tab${k === tab ? ' is-on' : ''}" href="#/programs${k === 'all' ? '' : '?tab=' + k}" ${k === tab ? 'aria-current="page"' : ''}>${l}<span class="tab-n">${counts[k]}</span></a>`).join('')}
        </nav>
        ${list.length ? `<div class="card-grid">${list.map((p) => {
          const r = S.raised(p); const tg = S.target(p) || 1;
          return `
            <a class="pcard" href="#/programs/${p.id}">
              <div class="pcard-top">${D.programPill(p)}<span class="mono subtle">${S.activeCommittee(p) ? `<span class="tag tag-temp">${t('Committee', 'Panitia')}</span> ` : ''}${p.rule.approve} ${t('of', 'dari')} ${S.approversFor(p).length}</span></div>
              <h2 class="pcard-name">${esc(tx(p.name))}</h2>
              <p class="pcard-about">${esc(tx(p.about))}</p>
              ${D.track(p)}
              <div class="pcard-nums">
                <p><span class="mono">${rp(r)}</span> <span class="subtle">${t('of', 'dari')} ${rp(tg)}</span></p>
                <p class="subtle">${S.donors(p)} ${t('donors', 'donatur')} · ${p.stages.length} ${t('stages', 'tahap')}</p>
              </div>
            </a>`;
        }).join('')}</div>` : D.empty(t('No programs here yet', 'Belum ada program di sini'), '', `<a class="btn btn-primary" href="#/programs/new">${t('New program', 'Program baru')}</a>`)}`;
    },
  };

  function committeeBox(p) {
    const c = p.committee && S.committee(p.committee);
    if (!c) return '';
    const people = S.db.members.filter((m) => m.committee === c.id);
    if (c.status === 'ended') return `<div class="banner">${icon('info')}<p>${t(`${esc(c.name)} ended on ${date(c.endedAt)}. Its temporary accounts were deleted and the main board approves this program again.`, `${esc(c.name)} berakhir pada ${date(c.endedAt)}. Akun sementaranya sudah dihapus dan pengurus utama kembali menyetujui program ini.`)}</p></div>`;
    return `
      <section class="panel committee-box">
        <header class="panel-head"><div><p class="eyebrow">${c.status === 'active' ? t('Run by an event committee', 'Dikelola panitia acara') : t('Committee starts soon', 'Panitia segera mulai')}</p><h2>${esc(c.name)}</h2>
          <p class="panel-sub">${date(c.startsAt)} – ${date(c.endsAt)} · ${t('releases need', 'pencairan butuh')} <b class="mono">${c.approve} ${t('of', 'dari')} ${people.length}</b> ${t('committee members', 'anggota panitia')}</p></div>
          <a class="btn btn-quiet btn-sm" href="#/board?section=committees">${t('Manage', 'Kelola')}</a></header>
        <ul class="people">${people.map((m) => `<li>${window.IJ.avatar(m, 'avatar-sm')}<span><b>${esc(m.name)}</b><span class="subtle">${esc(tx(m.title))}</span></span></li>`).join('')}</ul>
        <p class="hint">${t('The main board supervises this program and cannot sign its releases while the committee is active. When the committee ends, its accounts are deleted and approval returns to the main board.', 'Pengurus utama mengawasi program ini dan tidak bisa menandatangani pencairannya selama panitia aktif. Saat panitia berakhir, akunnya dihapus dan persetujuan kembali ke pengurus utama.')}</p>
      </section>`;
  }

  // ---------- Program detail ----------
  V.program = {
    title: (ctx) => { const p = S.program(ctx.params[0]); return p ? tx(p.name) : t('Program', 'Program'); },
    render(ctx) {
      const p = S.program(ctx.params[0]);
      if (!p) return V.notFound.render();
      const me = S.me();
      const r = S.raised(p); const tg = S.target(p);
      const dons = S.donationsOf(p.id).slice().sort((a, b) => b.at.localeCompare(a.at));
      const stageCard = (s) => {
        const st = S.stageState(p, s);
        const n = D.stageNo(p, s);
        let body = '';
        if (st === 'released') {
          body = `
            <dl class="kv">
              <div><dt>${t('Paid to', 'Dibayar ke')}</dt><dd>${esc(s.payee?.name)} <span class="subtle">· QRIS ${esc(s.payee?.nmid)}</span></dd></div>
              <div><dt>${t('Released', 'Cair')}</dt><dd>${date(s.releasedAt, true)} · ${t('via Gaian', 'lewat Gaian')} · <span class="mono">tx ${s.tx}</span></dd></div>
              <div><dt>${t('Approved by', 'Disetujui oleh')}</dt><dd>${s.approvals.map((a) => D.who(a.by)).join(', ')}</dd></div>
              <div><dt>${t('Receipt', 'Nota')}</dt><dd>${thumbs(s.requestPhotos, t('Receipt at request', 'Nota saat pengajuan')) || `<span class="file-chip">${esc(s.receipt)}</span>`}</dd></div>
            </dl>
            ${D.reportHtml(p, s)}`;
        } else if (st === 'pending') {
          const paused = S.paused(p, s);
          body = `
            ${paused ? `<div class="banner banner-bad">${icon('info')}<p>${t('Paused: a third or more of donors objected. Approvals continue after the board answers publicly.', 'Ditahan: sepertiga atau lebih donatur keberatan. Persetujuan berlanjut setelah pengurus menjawab secara terbuka.')}</p><button class="btn btn-sm btn-primary" type="button" data-respond="${p.id}/${s.id}">${t('Answer publicly', 'Jawab secara terbuka')}</button></div>` : ''}
            <div class="stage-split">
              <dl class="kv">
                <div><dt>${t('Paid to', 'Dibayar ke')}</dt><dd>${esc(s.payee?.name)} <span class="subtle">· QRIS ${esc(s.payee?.nmid)}</span></dd></div>
                <div><dt>${t('Requested', 'Diajukan')}</dt><dd>${D.who(s.submittedBy)} · ${date(s.submittedAt, true)}</dd></div>
                <div><dt>${t('Receipt', 'Nota')}</dt><dd>${thumbs(s.requestPhotos, t('Receipt', 'Nota')) || `<span class="file-chip">${esc(s.receipt)}</span>`}</dd></div>
                ${s.note ? `<div><dt>${t('Note', 'Catatan')}</dt><dd>${esc(tx(s.note))}</dd></div>` : ''}
                <div><dt>${t('Objections', 'Keberatan')}</dt><dd>${S.objectionsOf(p.id, s.id).length} ${t('of', 'dari')} ${S.donors(p)} · ${t('review at', 'ditinjau di')} ${S.threshold(p)}</dd></div>
                ${(s.holds || []).map((h) => `<div><dt>${t('Question', 'Pertanyaan')}</dt><dd>${D.who(h.by)}: “${esc(h.reason)}”</dd></div>`).join('')}
                ${(s.responses || []).map((x) => `<div><dt>${t('Public answer', 'Jawaban publik')}</dt><dd>${D.who(x.by)}: “${esc(x.text)}”</dd></div>`).join('')}
              </dl>
              ${D.signers(p, s, false)}
            </div>
            ${S.canApprove(me, p, s) ? `<div class="stage-actions">
              <button class="btn btn-primary" type="button" data-approve="${p.id}/${s.id}">${icon('lock')}<span>${t('Approve with passkey', 'Setujui dengan passkey')}</span></button>
              <button class="btn btn-quiet" type="button" data-hold="${p.id}/${s.id}">${t('Hold and ask', 'Tahan dan tanya')}</button>
            </div>` : s.approvals.some((a) => a.by === me.id) ? `<p class="muted-p">${t('You approved this stage.', 'Anda sudah menyetujui tahap ini.')}</p>` : ''}`;
        } else if (st === 'ready') {
          body = `<div class="stage-actions"><p class="muted-p">${t('Funded, and the previous stage is paid. Request the release when the work is ready, with the receipt or quote.', 'Dana cukup dan tahap sebelumnya sudah dibayar. Ajukan pencairan saat pekerjaan siap, dengan nota atau penawaran.')}</p>
            ${S.canRequest(me, p) ? `<button class="btn btn-primary" type="button" data-request="${p.id}/${s.id}">${t('Request release', 'Ajukan pencairan')}</button>` : ''}</div>`;
        } else {
          body = `<p class="muted-p">${D.stateNote(p, s)}.</p>`;
        }
        return `
          <li class="scard scard-${st}">
            <header class="scard-head">
              <span class="stage-no">${n}</span>
              <h3>${esc(tx(s.name))}</h3>
              <span class="mono">${rp(s.amount)}</span>
              ${S.paused(p, s) ? D.pill('paused') : st === 'released' && !s.report ? D.pill('report-missing') : D.pill(st)}
            </header>
            ${body}
          </li>`;
      };
      return `
        <nav class="crumb-line"><a href="#/programs">${t('Programs', 'Program')}</a> / <span>${esc(tx(p.name))}</span></nav>
        <div class="page-head row">
          <div>
            <p class="eyebrow">${D.programPill(p)}</p>
            <h1>${esc(tx(p.name))}</h1>
            <p class="lead">${esc(tx(p.about))}</p>
            <p class="meta-line">${t('Created', 'Dibuat')} ${date(p.createdAt)}${p.publishedAt ? ` · ${t('published', 'terbit')} ${date(p.publishedAt)}` : ''} · ${t('Rule', 'Aturan')} <b class="mono">${p.rule.approve} ${t('of', 'dari')} ${S.approversFor(p).length}</b>${p.status !== 'draft' ? ` · <a class="mono link-quiet" href="public.html?h=${S.activeId()}#program-${p.id}" target="_blank" rel="noopener">interelij.app/${esc(p.slug)}</a>` : ''}</p>
          </div>
          <div class="head-actions">
            ${p.status === 'draft' && S.isMain(me) ? `
              <button class="btn btn-quiet" type="button" data-delete>${icon('trash')}${t('Delete draft', 'Hapus draf')}</button>
              <a class="btn btn-quiet" href="#/programs/new?edit=${p.id}">${icon('edit')}${t('Edit', 'Ubah')}</a>
              <button class="btn btn-primary" type="button" data-publish>${t('Publish', 'Terbitkan')}</button>` : `
              <a class="btn btn-quiet" href="public.html?h=${S.activeId()}#program-${p.id}" target="_blank" rel="noopener">${icon('eye')}${t('Public view', 'Tampilan publik')}</a>
              <button class="btn btn-primary" type="button" data-share-program>${t('Share', 'Bagikan')}</button>`}
          </div>
        </div>
        ${committeeBox(p)}
        <section class="figures figures-3">
          <div class="figure"><p class="fig-label">${t('Raised', 'Terkumpul')}</p><p class="fig-value mono">${rp(r)}</p><p class="fig-note">${t('of', 'dari')} ${rp(tg)} · ${S.donors(p)} ${t('donors', 'donatur')}</p></div>
          <div class="figure"><p class="fig-label">${t('Held in escrow', 'Ditahan di escrow')}</p><p class="fig-value mono">${rp(S.held(p))}</p><p class="fig-note">Trustless Work</p></div>
          <div class="figure"><p class="fig-label">${t('Paid out', 'Sudah dibayar')}</p><p class="fig-value mono">${rp(S.released(p))}</p><p class="fig-note">${p.stages.filter((s) => s.status === 'released').length} ${t('of', 'dari')} ${p.stages.length} ${t('stages', 'tahap')}</p></div>
        </section>
        <section class="panel">
          <header class="panel-head"><div><h2>${t('Stages', 'Tahap')}</h2><p class="panel-sub">${t('Paid in order. A stage can be requested once it is funded and the one before it is paid.', 'Dibayar berurutan. Tahap bisa diajukan setelah dananya cukup dan tahap sebelumnya sudah dibayar.')}</p></div></header>
          ${D.track(p)}
          <ol class="scards">${p.stages.map(stageCard).join('')}</ol>
        </section>
        <section class="panel">
          <header class="panel-head"><div><h2>${t('Donations to this program', 'Donasi untuk program ini')}</h2><p class="panel-sub">${dons.length} ${t('donations', 'donasi')}</p></div><a class="link-quiet" href="#/donations?program=${p.id}">${t('Open in Donations', 'Buka di Donasi')}</a></header>
          ${dons.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>${t('Receipt', 'Kuitansi')}</th><th>${t('Sent from', 'Dikirim dari')}</th><th class="num">${t('Amount', 'Jumlah')}</th><th class="num">${t('Date', 'Tanggal')}</th></tr></thead><tbody>${donationRows(dons.slice(0, 8))}</tbody></table></div>` : `<p class="muted-p">${p.status === 'draft' ? t('Publish the program to start receiving donations.', 'Terbitkan program untuk mulai menerima donasi.') : t('No donations yet.', 'Belum ada donasi.')}</p>`}
        </section>`;
    },
    mount(root, ctx) {
      const p = S.program(ctx.params[0]);
      if (!p) return;
      bindStageActions(root);
      root.querySelector('[data-share-program]')?.addEventListener('click', () => D.shareModal(p.id));
      root.querySelector('[data-publish]')?.addEventListener('click', () => modal({
        title: t('Publish this program?', 'Terbitkan program ini?'),
        body: `<p class="muted-p">${t(`Donors can give as soon as it’s published. After that, the stages and amounts can’t be changed, because they are written into the escrow. Releases will need ${S.db.governance.approve} of ${S.approvers().length} board members.`, `Donatur bisa langsung berdonasi setelah terbit. Setelah itu tahap dan jumlahnya tidak bisa diubah, karena sudah tertulis di escrow. Pencairan butuh ${S.db.governance.approve} dari ${S.approvers().length} pengurus.`)}</p>`,
        actions: [{ label: t('Not yet', 'Belum') }, { label: t('Publish', 'Terbitkan'), kind: 'primary', onClick: () => { S.publishProgram(p.id); toast(t('Published. Share the public page with the congregation.', 'Terbit. Bagikan halaman publiknya ke umat.')); } }],
      }));
      root.querySelector('[data-delete]')?.addEventListener('click', () => modal({
        title: t('Delete this draft?', 'Hapus draf ini?'),
        body: `<p class="muted-p">${t('It was never published, so no donor has seen it. This can’t be undone.', 'Draf ini belum pernah terbit, jadi belum ada donatur yang melihatnya. Ini tidak bisa dibatalkan.')}</p>`,
        actions: [{ label: t('Keep it', 'Simpan') }, { label: t('Delete', 'Hapus'), kind: 'danger', onClick: () => { S.deleteDraft(p.id); location.hash = '#/programs'; toast(t('Draft deleted.', 'Draf dihapus.')); } }],
      }));
    },
  };

  // ---------- Program form (new / edit draft) ----------
  let draft = null;
  function freshDraft(editId) {
    const p = editId && S.program(editId);
    if (p) return { id: p.id, name: tx(p.name), about: tx(p.about), stages: p.stages.map((s) => ({ name: tx(s.name), amount: s.amount })) };
    return { id: null, name: '', about: '', stages: [{ name: '', amount: 0 }, { name: '', amount: 0 }] };
  }

  V.programNew = {
    live: false,
    title: () => t('New program', 'Program baru'),
    render(ctx) {
      const editId = ctx.query.get('edit');
      if (!S.isMain(S.me())) return `<div class="page-head"><h1>${t('Only the main board creates programs', 'Hanya pengurus utama yang membuat program')}</h1><p class="lead">${t('Temporary committee accounts manage the program they were formed for.', 'Akun panitia sementara mengelola program yang menjadi tugasnya.')} <a href="#/programs">${t('Back to programs', 'Kembali ke program')}</a></p></div>`;
      if (!draft || draft._for !== (editId || 'new')) { draft = freshDraft(editId); draft._for = editId || 'new'; }
      const p = editId && S.program(editId);
      if (p && p.status !== 'draft') return `<div class="page-head"><h1>${t('Published programs can’t be edited', 'Program yang sudah terbit tidak bisa diubah')}</h1><p class="lead">${t('Its stages are already written into the escrow.', 'Tahapnya sudah tertulis di escrow.')} <a href="#/programs/${p.id}">${t('Back to the program', 'Kembali ke program')}</a></p></div>`;
      const total = draft.stages.reduce((n, s) => n + (s.amount || 0), 0);
      return `
        <nav class="crumb-line"><a href="#/programs">${t('Programs', 'Program')}</a> / <span>${editId ? t('Edit draft', 'Ubah draf') : t('New program', 'Program baru')}</span></nav>
        <div class="page-head"><p class="eyebrow">${editId ? t('Edit draft', 'Ubah draf') : t('New program', 'Program baru')}</p>
          <h1>${t('What are you raising for?', 'Untuk apa dana ini digalang?')}</h1>
          <p class="lead">${t('Split the work into stages that can be paid one at a time. Donors see every stage, and each one is released only after the board approves.', 'Bagi pekerjaan menjadi tahap yang bisa dibayar satu per satu. Donatur melihat setiap tahap, dan tiap tahap baru cair setelah pengurus menyetujui.')}</p></div>
        <form class="form-layout" data-form novalidate>
          <div class="form-main">
            <section class="panel">
              <h2 class="form-h">${t('About the program', 'Tentang program')}</h2>
              <label class="lbl" for="pf-name">${t('Name', 'Nama')}</label>
              <input id="pf-name" class="field" data-k="name" value="${esc(draft.name)}" maxlength="60" placeholder="${t('e.g. New carpet for the prayer hall', 'mis. Karpet baru ruang salat')}" autocomplete="off">
              <label class="lbl" for="pf-about">${t('What it pays for, in one or two sentences', 'Untuk apa dananya, dalam satu atau dua kalimat')}</label>
              <textarea id="pf-about" class="field area" data-k="about" rows="3" maxlength="300">${esc(draft.about)}</textarea>
              <p class="hint" data-count>${draft.about.length}/300</p>
            </section>
            <section class="panel">
              <h2 class="form-h">${t('Stages', 'Tahap')}</h2>
              <p class="panel-sub">${t('Paid in this order. Use stages the board can check, like “materials” then “wages”.', 'Dibayar sesuai urutan ini. Pakai tahap yang bisa dicek pengurus, misalnya “material” lalu “upah”.')}</p>
              <ol class="srows" data-srows>
                ${draft.stages.map((s, i) => `
                  <li class="srow" data-i="${i}">
                    <span class="stage-no">${i + 1}</span>
                    <div><label class="sr" for="sn${i}">${t('Stage name', 'Nama tahap')}</label><input id="sn${i}" class="field" data-sk="name" value="${esc(s.name)}" placeholder="${t('Stage name', 'Nama tahap')}" autocomplete="off"></div>
                    <div class="amt"><span>Rp</span><label class="sr" for="sa${i}">${t('Amount', 'Jumlah')}</label><input id="sa${i}" class="field mono" data-sk="amount" inputmode="numeric" value="${s.amount ? num(s.amount) : ''}" placeholder="0"></div>
                    <button class="icon-btn" type="button" data-del-stage aria-label="${t('Remove stage', 'Hapus tahap')}" ${draft.stages.length <= 1 ? 'disabled' : ''}>${icon('close')}</button>
                  </li>`).join('')}
              </ol>
              <button class="btn btn-quiet btn-sm" type="button" data-add-stage>${icon('plus')}${t('Add a stage', 'Tambah tahap')}</button>
            </section>
          </div>
          <aside class="summary">
            <div class="summary-card">
              <p class="eyebrow">${t('Summary', 'Ringkasan')}</p>
              <p class="sum-big mono" data-total>${rp(total)}</p>
              <p class="muted-p">${draft.stages.length} ${t('stages', 'tahap')}</p>
              <div class="sum-note">${icon('info')}<p>${t(`Releases will need ${S.db.governance.approve} of ${S.approvers().length} board members, the rule in force today.`, `Pencairan butuh ${S.db.governance.approve} dari ${S.approvers().length} pengurus, sesuai aturan yang berlaku sekarang.`)}</p></div>
              <p class="form-err" data-err role="alert"></p>
              <button class="btn btn-quiet btn-block" type="button" data-save="draft">${t('Save as draft', 'Simpan sebagai draf')}</button>
              <button class="btn btn-primary btn-block" type="button" data-save="publish">${t('Publish now', 'Terbitkan sekarang')}</button>
            </div>
          </aside>
        </form>`;
    },
    mount(root) {
      const form = root.querySelector('[data-form]');
      if (!form) return;
      const refreshTotal = () => {
        root.querySelector('[data-total]').textContent = rp(draft.stages.reduce((n, s) => n + (s.amount || 0), 0));
      };
      form.addEventListener('input', (e) => {
        const k = e.target.dataset.k;
        if (k) { draft[k] = e.target.value; if (k === 'about') root.querySelector('[data-count]').textContent = `${e.target.value.length}/300`; }
        const sk = e.target.dataset.sk;
        if (sk) {
          const i = +e.target.closest('[data-i]').dataset.i;
          if (sk === 'amount') {
            const v = parseAmount(e.target.value);
            draft.stages[i].amount = v;
            const pos = e.target.value.length - e.target.selectionStart;
            e.target.value = v ? num(v) : '';
            const at = Math.max(0, e.target.value.length - pos);
            e.target.setSelectionRange(at, at);
            refreshTotal();
          } else draft.stages[i].name = e.target.value;
        }
      });
      form.addEventListener('click', (e) => {
        if (e.target.closest('[data-add-stage]')) {
          draft.stages.push({ name: '', amount: 0 });
          window.IJDash.rerender();
          setTimeout(() => document.getElementById('sn' + (draft.stages.length - 1))?.focus(), 0);
        }
        const del = e.target.closest('[data-del-stage]');
        if (del) { draft.stages.splice(+del.closest('[data-i]').dataset.i, 1); window.IJDash.rerender(); }
        const save = e.target.closest('[data-save]');
        if (save) {
          const err = root.querySelector('[data-err]');
          if (!draft.name.trim()) { err.textContent = t('Give the program a name.', 'Beri nama program.'); return root.querySelector('#pf-name').focus(); }
          const bad = draft.stages.findIndex((s) => !s.name.trim() || s.amount < 100000);
          if (bad >= 0) { err.textContent = t(`Stage ${bad + 1} needs a name and at least Rp100,000.`, `Tahap ${bad + 1} perlu nama dan minimal Rp100.000.`); return root.querySelector('#sn' + bad).focus(); }
          const go = () => {
            const p = S.saveProgram({ id: draft.id, name: draft.name.trim(), about: draft.about.trim(), stages: draft.stages.map((s) => ({ name: s.name.trim(), amount: s.amount })) }, save.dataset.save === 'publish');
            draft = null;
            toast(save.dataset.save === 'publish' ? t('Published.', 'Terbit.') : t('Saved as a draft.', 'Disimpan sebagai draf.'));
            location.hash = '#/programs/' + p.id;
          };
          if (save.dataset.save === 'publish') {
            modal({
              title: t('Publish this program?', 'Terbitkan program ini?'),
              body: `<p class="muted-p">${t('After publishing, stages and amounts can’t be changed.', 'Setelah terbit, tahap dan jumlahnya tidak bisa diubah.')}</p>`,
              actions: [{ label: t('Not yet', 'Belum') }, { label: t('Publish', 'Terbitkan'), kind: 'primary', onClick: go }],
            });
          } else go();
        }
      });
    },
  };
})();
