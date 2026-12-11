// Public page: what a donor sees. Reads the same browser store as the dashboard.
(function () {
  const S = window.IJStore;
  const { t, tx, rp, num, usdc, date, dateLong, esc, icon, ring, toast, modal, avatar, waLink, mapEmbed, mapLink, FAITHS, thumbs } = window.IJ;
  const D = { cityPoints: null };
  const root = document.getElementById('pub');
  const wanted = new URLSearchParams(location.search).get('h');
  if (wanted) S.useHouse(wanted, false);
  const top = document.getElementById('pub-top');

  const presetName = { collective: { en: 'Collective trust', id: 'Amanah kolektif' }, split: { en: 'Separate collecting from distributing', id: 'Pengumpul dan penyalur dipisah' }, council: { en: 'Council approval', id: 'Persetujuan majelis' }, clergy: { en: 'Clergy without keys', id: 'Pemuka agama tanpa kunci' } };

  function cityPoints() {
    const map = new Map();
    S.db.donations.forEach((x) => {
      const c = S.CITIES[x.city]; if (!c) return;
      const cur = map.get(x.city) || { id: x.city.toLowerCase().replace(/\s+/g, '-'), name: x.city, country: c.country, location: c.location, donors: 0, total: 0 };
      cur.donors++; cur.total += x.amount; map.set(x.city, cur);
    });
    return [...map.values()].sort((a, b) => b.total - a.total);
  }

  function pill(st) {
    const m = { 'locked-report': ['pill-locked', t('After the report', 'Setelah laporan')], released: ['pill-released', t('Paid', 'Sudah dibayar')], pending: ['pill-pending', t('Waiting for approval', 'Menunggu persetujuan')], ready: ['pill-locked', t('Funded', 'Dana cukup')], paused: ['pill-bad', t('Paused for review', 'Ditahan untuk ditinjau')] };
    const [c, l] = m[st] || ['pill-locked', t('Locked', 'Terkunci')];
    return `<span class="pill ${c}">${l}</span>`;
  }

  function topHtml() {
    return `
      <div class="pub-top-in">
        <a class="brand" href="app.html" aria-label="${t('Donor home', 'Beranda donatur')}">${ring}intereliJ</a>
        <nav class="pub-nav" aria-label="${t('On this page', 'Di halaman ini')}">
          <a href="#about">${t('About', 'Tentang')}</a><a href="#location">${t('Location', 'Lokasi')}</a><a href="#programs">${t('Programs', 'Program')}</a><a href="#people">${t('Board', 'Pengurus')}</a>
        </nav>
        <div class="top-actions">${window.IJ.langSwitch()}<button class="btn btn-quiet hide-sm" type="button" data-check>${t('Check a receipt', 'Cek kuitansi')}</button></div>
      </div>`;
  }

  function wall(p) {
    const list = S.donationsOf(p.id).slice().sort((a, b) => b.at.localeCompare(a.at));
    if (!list.length) return '';
    const named = list.filter((x) => x.display).length;
    return `
      <details class="wall">
        <summary>${t(`Donors · ${list.length}`, `Donatur · ${list.length}`)} <span class="subtle">${t(`${named} chose to show a name`, `${named} memilih menampilkan nama`)}</span></summary>
        <ul>${list.slice(0, 12).map((x) => `<li><span>${x.display ? esc(x.display) : `<span class="subtle">${t('Anonymous', 'Anonim')}</span>`}</span><span class="subtle">${esc(x.city)} · ${date(x.at)}</span><span class="mono">${rp(x.amount)}</span></li>`).join('')}</ul>
        ${list.length > 12 ? `<p class="hint">${t(`and ${list.length - 12} more`, `dan ${list.length - 12} lainnya`)}</p>` : ''}
      </details>`;
  }

  function programCard(p) {
    const r = S.raised(p); const tg = S.target(p) || 1; const funded = r >= tg;
    const c = S.activeCommittee(p);
    const committeePeople = c ? S.db.members.filter((m) => m.committee === c.id) : [];
    return `
      <article class="pub-prog" id="program-${p.id}">
        <header class="pub-prog-head">
          <div><h3>${esc(tx(p.name))}</h3><p class="muted-p">${esc(tx(p.about))}</p></div>
          ${p.status === 'done' ? `<span class="pill pill-released">${t('Completed', 'Selesai')}</span>` : funded ? `<span class="pill pill-released">${t('Fully funded', 'Dana penuh')}</span>` : ''}
        </header>
        <div class="pub-progress"><span class="bar bar-lg" style="--p:${Math.min(100, (r / tg) * 100).toFixed(1)}"><span></span></span>
          <p><span class="mono">${rp(r)}</span> <span class="subtle">${t('of', 'dari')} ${rp(tg)} · ${S.donors(p)} ${t('donations', 'donasi')}</span></p></div>
        ${c ? `<p class="committee-line">${icon('info')}<span>${t(`Run by <b>${esc(c.name)}</b> until ${dateLong(c.endsAt)}: ${committeePeople.map((m) => esc(m.name)).join(', ')}. Each stage needs ${c.approve} of them. The main board supervises.`, `Dikelola <b>${esc(c.name)}</b> sampai ${dateLong(c.endsAt)}: ${committeePeople.map((m) => esc(m.name)).join(', ')}. Tiap tahap butuh ${c.approve} dari mereka. Pengurus utama mengawasi.`)}</span></p>` : ''}
        <ol class="pub-stages">${p.stages.map((s, i) => {
          const st = S.paused(p, s) ? 'paused' : S.stageState(p, s);
          const n = S.objectionsOf(p.id, s.id).length;
          return `
            <li class="pub-stage">
              <div class="pub-stage-main">
                <span class="stage-no">${i + 1}</span>
                <span class="stage-name">${esc(tx(s.name))}${s.payee ? `<span class="subtle">${s.status === 'released' ? t('Paid to', 'Dibayar ke') : t('To be paid to', 'Akan dibayar ke')} ${esc(s.payee.name)}${s.receipt ? ` · <span class="file-chip">${esc(s.receipt)}</span>` : ''}</span>` : ''}</span>
                <span class="mono">${rp(s.amount)}</span>
                ${pill(st)}
              </div>
              ${s.status === 'released' ? `<p class="pub-stage-meta">${date(s.releasedAt, true)} · ${t('approved by', 'disetujui oleh')} ${s.approvals.length} ${t('board members', 'pengurus')} · <span class="mono">tx ${s.tx}</span></p>
                ${s.report ? `<div class="report pub-report"><p class="report-h">${icon('check', 'inline-ic')}${t('Report', 'Laporan')} · ${date(s.report.at)}</p>${s.report.note ? `<p class="report-note">${esc(tx(s.report.note))}</p>` : ''}
                  <div class="report-cols"><div><p class="lbl">${t('Paid receipt', 'Kwitansi lunas')}</p>${thumbs(s.report.receipts, t('Paid receipt', 'Kwitansi lunas'))}</div><div><p class="lbl">${t('Work and activity', 'Pekerjaan dan kegiatan')}</p>${thumbs(s.report.photos, t('Work and activity', 'Pekerjaan dan kegiatan'))}</div></div></div>`
                  : `<p class="pub-stage-meta"><span class="pill pill-bad">${t('Report not posted yet', 'Laporan belum dikirim')}</span> ${t('The next stage can’t be requested until it is.', 'Tahap berikutnya belum bisa diajukan sebelum laporan dikirim.')}</p>`}` : ''}
              ${s.status === 'pending' && s.requestPhotos ? `<div class="pub-stage-meta">${t('Receipt attached to the request', 'Nota yang dilampirkan saat pengajuan')}${thumbs(s.requestPhotos, t('Receipt', 'Nota'))}</div>` : ''}
              ${s.status === 'pending' ? `<p class="pub-stage-meta">${s.approvals.length} ${t('of', 'dari')} ${p.rule.approve} ${t('approvals', 'persetujuan')} · ${n} ${t('of', 'dari')} ${S.donors(p)} ${t('donors objected', 'donatur keberatan')} (${t('review at', 'ditinjau di')} ${S.threshold(p)})
                <button class="link-btn" type="button" data-object="${p.id}/${s.id}">${t('Object anonymously', 'Ajukan keberatan anonim')}</button></p>` : ''}
              ${(s.responses || []).map((x) => `<blockquote class="answer"><p>“${esc(x.text)}”</p><cite>${esc(S.member(x.by)?.name || t('Board', 'Pengurus'))} · ${date(x.at)}</cite></blockquote>`).join('')}
            </li>`;
        }).join('')}</ol>
        ${wall(p)}
        ${p.status === 'open' ? `<div class="pub-prog-foot"><button class="btn btn-primary" type="button" data-donate="${p.id}" ${funded ? 'disabled' : ''}>${funded ? t('Fully funded', 'Dana sudah penuh') : t('Donate to this program', 'Donasi untuk program ini')}</button>
          <button class="btn btn-quiet" type="button" data-share-prog="${p.id}">${icon('copy')}${t('Copy link', 'Salin tautan')}</button></div>` : ''}
      </article>`;
  }

  function personCard(m, kind) {
    const approvals = S.db.programs.reduce((n, p) => n + p.stages.reduce((k, s) => k + s.approvals.filter((a) => a.by === m.id).length, 0), 0);
    return `
      <li class="pcircle">
        <div class="pcircle-photo">${m.photo ? `<img src="${m.photo}" alt="">` : `<span class="pcircle-init" aria-hidden="true">${esc(window.IJ.initials(m.name))}</span>`}
          <span class="pcircle-badges">${m.phone ? `<a href="${waLink(m.phone)}" target="_blank" rel="noopener" aria-label="WhatsApp ${esc(m.name)}">${icon('phone')}</a>` : ''}${m.email ? `<a href="mailto:${esc(m.email)}" aria-label="Email ${esc(m.name)}">${icon('mail')}</a>` : ''}</span>
        </div>
        <p class="pcircle-name">${esc(m.name)}</p>
        <p class="pcircle-org">${esc(tx(m.title))}</p>
        <p class="pcircle-role">${m.can === 'approve' ? (kind === 'committee' ? t('Approves this event’s releases', 'Menyetujui pencairan acara') : t('Approves releases', 'Menyetujui pencairan')) : t('Contact', 'Kontak')}${approvals ? ` · ${approvals}×` : ''}</p>
        <button class="btn btn-quiet btn-sm" type="button" data-bio="${m.id}">${t('See profile', 'Lihat profil')}</button>
      </li>`;
  }

  function bioModal(id) {
    const m = S.member(id); if (!m) return;
    const c = m.committee && S.committee(m.committee);
    const acts = [];
    S.db.programs.forEach((p) => p.stages.forEach((s) => s.approvals.filter((a) => a.by === m.id).forEach((a) => acts.push({ p, s, at: a.at }))));
    acts.sort((a, b) => b.at.localeCompare(a.at));
    modal({
      title: esc(m.name),
      body: `
        <div class="bio-head">${avatar(m, 'avatar-lg')}<div><p class="pcircle-org">${esc(tx(m.title))}</p>
          ${c ? `<p class="hint">${t(`Temporary account for ${esc(c.name)}, until ${dateLong(c.endsAt)}. Deleted automatically after that.`, `Akun sementara untuk ${esc(c.name)}, sampai ${dateLong(c.endsAt)}. Setelah itu dihapus otomatis.`)}</p>` : ''}
          ${m.can === 'approve' ? `<span class="tag">${icon('lock', 'inline-ic')}${t('Approves releases', 'Menyetujui pencairan')}</span>` : ''}</div></div>
        <p class="pub-contact">${m.phone ? `<a href="${waLink(m.phone)}" target="_blank" rel="noopener">${icon('phone', 'inline-ic')}WhatsApp ${esc(m.phone)}</a>` : ''}${m.email ? `<a href="mailto:${esc(m.email)}">${icon('mail', 'inline-ic')}${esc(m.email)}</a>` : ''}</p>
        <p class="lbl">${t('Releases this person approved', 'Pencairan yang disetujui orang ini')}</p>
        ${acts.length ? `<ul class="bio-acts">${acts.map(({ p, s, at }) => `<li><span>${esc(tx(p.name))} · ${esc(tx(s.name))}</span><span class="mono">${rp(s.amount)}</span><span class="subtle">${date(at)}</span></li>`).join('')}</ul>` : `<p class="muted-p">${t('None yet.', 'Belum ada.')}</p>`}
        ${S.db.house.sample ? `<p class="hint">${t('Sample person for the demo, not a real board member.', 'Orang contoh untuk demo, bukan pengurus sungguhan.')}</p>` : ''}`,
    });
  }

  function render() {
    const h = S.db.house; const g = S.db.governance;
    const progs = S.db.programs.filter((p) => p.status !== 'draft');
    const open = progs.filter((p) => p.status === 'open');
    const paidStages = [];
    progs.forEach((p) => p.stages.forEach((s) => { if (s.status === 'released') paidStages.push({ p, s }); }));
    paidStages.sort((a, b) => b.s.releasedAt.localeCompare(a.s.releasedAt));
    const sum = (fn) => progs.reduce((n, p) => n + fn(p), 0);
    const board = S.db.members.filter((m) => m.public && !m.temp);
    const committees = S.db.committees.filter((c) => c.status === 'active');
    const points = cityPoints();
    const faith = FAITHS[h.faith];
    const url = location.href.split('#')[0];
    const shareText = encodeURIComponent(`${h.name} · intereliJ ${url}`);
    document.title = `${h.name} · intereliJ`;
    top.innerHTML = topHtml();
    root.innerHTML = `
      <div class="pub-col">
        ${h.sample ? `<div class="banner pub-sample">${icon('info')}<p>${t(`Example for the demo. ${esc(h.name)} is a real place, but it is not registered on intereliJ. The people, programs, donations and photos here are sample data.`, `Contoh untuk demo. ${esc(h.name)} adalah tempat nyata, tetapi belum terdaftar di intereliJ. Pengurus, program, donasi dan foto di sini adalah data contoh.`)}</p></div>` : ''}
        <div class="pub-banner" id="top">${h.cover ? `<img src="${h.cover}" alt="${esc(h.name)}">` : `<div class="pub-cover-empty">${ring}<span>${t('No photo uploaded yet', 'Foto belum diunggah')}</span></div>`}</div>
        ${h.photoNote ? `<p class="pub-credit">${esc(tx(h.photoNote))} <a href="${h.photoNote.url}" target="_blank" rel="noopener">${t('File page', 'Halaman file')}</a>${h.mapsUrl ? ` · <a href="${h.mapsUrl}" target="_blank" rel="noopener"><b>${t('See real photos on Google Maps', 'Lihat foto asli di Google Maps')}</b></a>` : ''}</p>` : ''}
        <h1 class="pub-title">${esc(h.name)}</h1>
        <p class="pub-line">${esc(h.address)}, ${esc(h.village)}, ${esc(h.district)}, ${esc(h.city)}</p>
        <p class="pub-line pub-org">${esc(faith.label)} · ${esc(h.entity || tx(faith.sub))}</p>
        ${h.nameHistory.length ? `<p class="hint">${t('Formerly', 'Sebelumnya')}: ${h.nameHistory.map((x) => esc(x.from)).join(', ')}</p>` : ''}
        <p class="pub-intro">${esc(tx(h.about))}</p>
        <div class="pub-share">
          <a class="share-btn" href="https://wa.me/?text=${shareText}" target="_blank" rel="noopener" aria-label="${t('Share on WhatsApp', 'Bagikan ke WhatsApp')}">${icon('phone')}</a>
          <a class="share-btn" href="mailto:?subject=${encodeURIComponent(h.name)}&body=${shareText}" aria-label="${t('Share by email', 'Bagikan lewat email')}">${icon('mail')}</a>
          <button class="share-btn" type="button" data-copy-url aria-label="${t('Copy link', 'Salin tautan')}">${icon('copy')}</button>
        </div>
      </div>

      <div class="pub-strip">
        <div class="pub-col pub-strip-in">
          <p><b class="mono">${rp(sum(S.raised))}</b> ${t('raised', 'terkumpul')} · ${num(S.db.donations.length)} ${t('donations', 'donasi')} · ${t('each stage needs', 'tiap tahap butuh')} <b class="mono">${g.approve} ${t('of', 'dari')} ${S.approvers().length}</b> ${t('board members', 'pengurus')}</p>
          <div class="pub-strip-actions"><button class="btn btn-quiet btn-sm" type="button" data-check>${t('Check a receipt', 'Cek kuitansi')}</button><button class="btn btn-primary" type="button" data-donate="" ${open.length ? '' : 'disabled'}>${t('Donate', 'Donasi')}</button></div>
        </div>
      </div>

      <div class="pub-col pub-two" id="about">
        <aside>
          <p class="lbl">${t('At a glance', 'Sekilas')}</p>
          <ul class="chips chips-outline">
            <li class="chip">${esc(faith.label)} · ${esc(tx(faith.sub))}</li>
            <li class="chip">${esc(tx(presetName[g.preset]))}</li>
            <li class="chip">${g.approve} ${t('of', 'dari')} ${S.approvers().length} ${t('to release', 'untuk cair')}</li>
            ${committees.length ? `<li class="chip">${committees.length} ${t('active committee', 'panitia aktif')}</li>` : ''}
            ${h.founded ? `<li class="chip">${t('Since', 'Sejak')} ${h.founded}</li>` : ''}
            ${h.families ? `<li class="chip">± ${num(h.families)} ${t('families', 'keluarga')}</li>` : ''}
            ${h.registration ? `<li class="chip mono">${esc(h.registration)}</li>` : ''}
            ${h.sample ? `<li class="chip">${t('Sample data', 'Data contoh')}</li>` : ''}
          </ul>
        </aside>
        <div>
          <h2 class="pub-h2">${t('About', 'Tentang')} ${esc(h.name)}</h2>
          <p class="pub-p">${esc(tx(h.about)).replace(/\n/g, '<br>')}</p>
          <div class="figures pub-figures">
            <div class="figure"><p class="fig-label">${t('Paid to stores and workers', 'Dibayar ke toko dan pekerja')}</p><p class="fig-value mono">${rp(sum(S.released))}</p></div>
            <div class="figure"><p class="fig-label">${t('Held in escrow', 'Ditahan di escrow')}</p><p class="fig-value mono">${rp(sum(S.held))}</p></div>
          </div>
          ${h.gallery && h.gallery.length ? thumbs(h.gallery, t('Gallery', 'Galeri')) : ''}
        </div>
      </div>

      <div class="pub-band" id="location">
        <div class="pub-col pub-when">
          <div class="when-item"><span class="when-ic">${icon('activity')}</span><div><h3>${t('Activities', 'Kegiatan')}</h3><p>${esc(tx(h.activities)) || '—'}</p></div></div>
          <div class="when-item"><span class="when-ic">${icon('pin')}</span><div><h3>${t('Where', 'Lokasi')}</h3><p>${esc(h.address)}<br>${esc(h.village)}, ${esc(h.district)}<br>${esc(h.city)}, ${esc(h.province)}</p>
            <p><a href="${h.mapsUrl || mapLink(h.lat, h.lng)}" target="_blank" rel="noopener">${t('Open in Google Maps', 'Buka di Google Maps')}</a> · <span class="mono">${h.lat}, ${h.lng}</span></p></div></div>
        </div>
        <div class="pub-col"><iframe class="map pub-map" title="${t('Map', 'Peta')}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="${mapEmbed(h.lat, h.lng)}"></iframe>
          ${h.mapsUrl ? `<p class="map-photos"><a class="btn btn-quiet btn-sm" href="${h.mapsUrl}" target="_blank" rel="noopener">${icon('camera')}${t('See real photos on Google Maps', 'Lihat foto asli di Google Maps')}</a></p>` : ''}
          ${S.db.branches.length ? `<h3 class="sub-h">${t('Branches', 'Cabang')}</h3><ul class="blist">${S.db.branches.map((b) => `<li><b>${esc(b.name)}</b><span class="subtle">${esc(b.address)}, ${esc(b.city)}</span></li>`).join('')}</ul>` : ''}</div>
      </div>

      <section class="pub-col pub-sec" id="programs">
        <h2 class="pub-h2c">${t('Programs', 'Program')}</h2>
        <p class="lead center">${t('Your donation is held in escrow and paid straight to the store or worker, one stage at a time, after the board approves. Each paid stage gets a report with the paid receipt and photos. Your name is never stored.', 'Donasi Anda ditahan di escrow dan dibayar langsung ke toko atau pekerja, satu tahap demi satu tahap, setelah pengurus menyetujui. Setiap tahap yang cair wajib dilaporkan dengan kwitansi lunas dan foto. Nama Anda tidak pernah disimpan.')}</p>
        <div class="pub-progs">${progs.length ? progs.map(programCard).join('') : `<p class="muted-p">${t('No programs are open right now.', 'Belum ada program yang dibuka.')}</p>`}</div>
      </section>

      <section class="pub-col pub-sec">
        <h2 class="pub-h2c">${t('Where donations come from', 'Asal donasi')}</h2>
        <div class="origins">
          <div><div class="globe-wrap" data-globe role="img" aria-label="${t('Globe of donor cities', 'Globe kota donatur')}"><canvas></canvas><p class="globe-fallback">${t('This browser can’t draw the globe.', 'Browser ini tidak bisa menampilkan globe.')}</p></div></div>
          <div class="cities">${points.map((c) => `<button class="city" type="button" data-city-id="${c.id}"><span class="city-dot"></span><span class="city-name">${esc(c.name)}<span>${c.donors} ${t(c.donors === 1 ? 'donation' : 'donations', 'donasi')}</span></span><span class="city-amt mono">${rp(c.total)}</span><span class="city-bar"><span style="--p:${((c.total / (points[0]?.total || 1)) * 100).toFixed(1)}"></span></span></button>`).join('')}
            <p class="city-home"><i aria-hidden="true"></i>${t('All of it goes to', 'Semuanya untuk')} ${esc(h.name)}, ${esc(h.city.replace(/^Kota\s+|^Kabupaten\s+/, ''))}</p></div>
        </div>
      </section>

      <section class="pub-col pub-sec">
        <h2 class="pub-h2c">${t('Payouts', 'Pencairan')}</h2>
        ${paidStages.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>${t('Date', 'Tanggal')}</th><th>${t('For', 'Untuk')}</th><th>${t('Paid to', 'Dibayar ke')}</th><th class="num">${t('Amount', 'Jumlah')}</th><th>${t('Report', 'Laporan')}</th></tr></thead>
          <tbody>${paidStages.map(({ p, s }) => `<tr><td class="subtle">${date(s.releasedAt)}</td><td>${esc(tx(p.name))}<span class="usdc">${esc(tx(s.name))} · tx ${s.tx}</span></td><td>${esc(s.payee?.name)}</td><td class="num mono">${rp(s.amount)}</td><td>${s.report ? `<a class="pill pill-released" href="#program-${p.id}">${t('Posted', 'Ada')}</a>` : `<span class="pill pill-bad">${t('Missing', 'Belum ada')}</span>`}</td></tr>`).join('')}</tbody></table></div>`
          : `<p class="muted-p center">${t('Nothing has been paid out yet.', 'Belum ada yang dibayarkan.')}</p>`}
      </section>

      <section class="pub-col pub-sec" id="people">
        <h2 class="pub-h2c">${t('Board', 'Pengurus')}</h2>
        <p class="lead center">${t(`Releases need ${g.approve} of the ${S.approvers().length} board members. Ask them anything before you give.`, `Pencairan butuh ${g.approve} dari ${S.approvers().length} pengurus. Tanyakan apa saja sebelum berdonasi.`)}</p>
        <ul class="pgrid">${board.map((m) => personCard(m, 'board')).join('')}</ul>
      </section>

      ${committees.map((c) => {
        const p = S.program(c.program);
        const people = S.db.members.filter((m) => m.committee === c.id);
        return `
        <section class="pub-col pub-sec">
          <h2 class="pub-h2c">${esc(c.name)}</h2>
          <p class="lead center">${t(`Runs ${esc(tx(p.name))} until ${dateLong(c.endsAt)}. Each stage needs ${c.approve} of them; the board supervises. These accounts are deleted after the event.`, `Mengelola ${esc(tx(p.name))} sampai ${dateLong(c.endsAt)}. Tiap tahap butuh ${c.approve} dari mereka; pengurus mengawasi. Akun ini dihapus setelah acara.`)}</p>
          <ul class="pgrid">${people.map((m) => personCard(m, 'committee')).join('')}</ul>
        </section>`;
      }).join('')}

      <footer class="pub-foot-wrap"><div class="pub-col foot pub-foot">${t('intereliJ · prototype for the Build Your Bridge Hackathon on Stellar testnet. Donations here are simulated in this browser; no real money moves.', 'intereliJ · prototipe untuk Build Your Bridge Hackathon di Stellar testnet. Donasi di sini disimulasikan di browser ini; tidak ada uang sungguhan yang berpindah.')}
        <a href="index.html">${t('Board dashboard', 'Dashboard pengurus')}</a></div></footer>`;
    mountGlobe(points);
  }

  let globeApi = null;
  function mountGlobe(points) {
    const el = root.querySelector('[data-globe]');
    if (globeApi) { globeApi.destroy(); globeApi = null; }
    const h = S.db.house;
    const go = () => { globeApi = window.IJGlobe.mount(el, { cities: points, home: [h.lat, h.lng] }); };
    window.IJGlobe ? go() : window.addEventListener('ij:globe', go, { once: true });
  }

  // ---------- Donate ----------
  function donateModal(pid) {
    const open = S.db.programs.filter((p) => p.status === 'open' && S.raised(p) < S.target(p));
    if (!open.length) return toast(t('Every program is fully funded right now.', 'Semua program sudah penuh dananya.'));
    let amount = 500000;
    const chips = [100000, 250000, 500000, 1000000];
    modal({
      title: t('Donate', 'Donasi'),
      body: `
        <label class="lbl" for="dn-prog">${t('Program', 'Program')}</label>
        <select id="dn-prog" class="field select">${open.map((p) => `<option value="${p.id}"${p.id === pid ? ' selected' : ''}>${esc(tx(p.name))} · ${t('needs', 'kurang')} ${rp(S.target(p) - S.raised(p))}</option>`).join('')}</select>
        <p class="lbl">${t('Amount', 'Jumlah')}</p>
        <div class="amount-chips">${chips.map((c) => `<button type="button" class="chip-btn${c === amount ? ' is-on' : ''}" data-amt="${c}">${rp(c)}</button>`).join('')}</div>
        <div class="amt amt-wide"><span>Rp</span><label class="sr" for="dn-amt">${t('Other amount', 'Jumlah lain')}</label><input id="dn-amt" class="field mono" inputmode="numeric" placeholder="${t('Other amount', 'Jumlah lain')}"></div>
        <p class="lbl">${t('Show me on the donor list as', 'Tampilkan saya di daftar donatur sebagai')}</p>
        <div class="seg" role="radiogroup" aria-label="${t('Show me as', 'Tampil sebagai')}">
          <label><input type="radio" name="dn-show" value="anon" checked><span>${t('Anonymous', 'Anonim')}</span></label>
          <label><input type="radio" name="dn-show" value="nn"><span>${t('Hamba Allah / NN', 'Hamba Allah / NN')}</span></label>
          <label><input type="radio" name="dn-show" value="name"><span>${t('A name I choose', 'Nama pilihan saya')}</span></label>
        </div>
        <input id="dn-name" class="field" maxlength="40" placeholder="${t('e.g. your initials, or “Family of Pak Rahmat”', 'mis. inisial Anda, atau “Keluarga Pak Rahmat”')}" hidden>
        <p class="hint">${t('Free, and your choice. Anonymous is the default; no one, including the board, sees anything more than what you pick here.', 'Gratis, dan pilihan Anda. Anonim adalah bawaan; tidak ada yang melihat lebih dari yang Anda pilih di sini, termasuk pengurus.')}</p>
        <label class="lbl" for="dn-city">${t('Sending from', 'Dikirim dari')}</label>
        <select id="dn-city" class="field select">${Object.keys(S.CITIES).map((c) => `<option>${c}</option>`).join('')}</select>
        <p class="hint">${t('Only the city is recorded, to show where support comes from. Your name, number and wallet are not.', 'Hanya kota yang dicatat, untuk menunjukkan dari mana dukungan datang. Nama, nomor dan dompet Anda tidak.')}</p>
        <div class="sum-note" data-conv></div>`,
      onMount(r) {
        const conv = () => { r.querySelector('[data-conv]').innerHTML = `${icon('info')}<p>${t(`You send about <b>${usdc(S.usdcOf(amount))}</b> on Stellar testnet. It stays in escrow until the board approves a stage.`, `Anda mengirim sekitar <b>${usdc(S.usdcOf(amount))}</b> di Stellar testnet. Dana tetap di escrow sampai pengurus menyetujui satu tahap.`)}</p>`; };
        conv();
        r.addEventListener('click', (e) => { const b = e.target.closest('[data-amt]'); if (!b) return; amount = +b.dataset.amt; r.querySelector('#dn-amt').value = ''; r.querySelectorAll('[data-amt]').forEach((x) => x.classList.toggle('is-on', x === b)); conv(); });
        r.addEventListener('change', (e) => { if (e.target.name === 'dn-show') { const nm = r.querySelector('#dn-name'); nm.hidden = e.target.value !== 'name'; if (!nm.hidden) nm.focus(); } });
        r.querySelector('#dn-amt').addEventListener('input', (e) => { const v = window.IJ.parseAmount(e.target.value); e.target.value = v ? num(v) : ''; if (v) { amount = v; r.querySelectorAll('[data-amt]').forEach((x) => x.classList.remove('is-on')); } conv(); });
      },
      actions: [
        { label: t('Cancel', 'Batal') },
        {
          label: t('Send on testnet', 'Kirim di testnet'), kind: 'primary', onClick: async (close, r, btn) => {
            if (amount < 10000) { toast(t('The minimum is Rp10,000.', 'Minimal Rp10.000.'), 'bad'); return false; }
            btn.disabled = true; btn.innerHTML = `<span class="spin"></span>${t('Sending on Stellar testnet…', 'Mengirim di Stellar testnet…')}`;
            await new Promise((res) => setTimeout(res, 1300));
            const show = r.querySelector('input[name="dn-show"]:checked').value;
            const typed = r.querySelector('#dn-name').value.trim();
            if (show === 'name' && !typed) { toast(t('Type the name to show, or pick Anonymous.', 'Ketik nama yang ditampilkan, atau pilih Anonim.'), 'bad'); btn.disabled = false; btn.textContent = t('Send on testnet', 'Kirim di testnet'); return false; }
            const x = S.donate(r.querySelector('#dn-prog').value, amount, r.querySelector('#dn-city').value, show === 'nn' ? 'Hamba Allah' : show === 'name' ? typed : null);
            close();
            if (!x) return toast(t('This program can’t take donations right now.', 'Program ini sedang tidak menerima donasi.'), 'bad');
            receiptModal(x);
            return false;
          },
        },
      ],
    });
  }

  function receiptModal(x) {
    modal({
      title: t('Thank you. Keep this code.', 'Terima kasih. Simpan kode ini.'),
      body: `
        <p class="receipt-code mono">${x.code}</p>
        <p class="muted-p">${rp(x.amount)} · ${usdc(x.usdc)} · ${esc(tx(S.program(x.program).name))} · ${t('shown as', 'tampil sebagai')} <b>${x.display ? esc(x.display) : t('Anonymous', 'Anonim')}</b></p>
        <div class="sum-note">${icon('info')}<p>${t('Your name is not stored anywhere, so this code is the only way to check your donation or to object to a stage. Screenshot it or copy it somewhere safe.', 'Nama Anda tidak disimpan di mana pun, jadi kode ini satu-satunya cara untuk mengecek donasi atau mengajukan keberatan. Screenshot atau salin ke tempat aman.')}</p></div>
        <input id="rc-code" class="sr" value="${x.code}" readonly>`,
      actions: [
        { label: t('Copy code', 'Salin kode'), onClick: async () => { try { await navigator.clipboard.writeText(x.code); toast(t('Copied.', 'Tersalin.')); } catch (e) { toast(x.code); } return false; } },
        { label: t('Done', 'Selesai'), kind: 'primary' },
      ],
    });
  }

  const donorPremium = () => { try { return localStorage.getItem('ij-donor-premium') === '1'; } catch (e) { return false; } };

  // ---------- Check a receipt ----------
  function checkModal(prefill) {
    modal({
      title: t('Check a receipt', 'Cek kuitansi'),
      body: `
        <label class="lbl" for="ck-code">${t('Receipt code', 'Kode kuitansi')}</label>
        <div class="copy-row"><input id="ck-code" class="field mono" placeholder="IJ-7K3F" value="${esc(prefill || '')}" autocomplete="off" spellcheck="false"><button class="btn btn-primary" type="button" data-ck>${t('Check', 'Cek')}</button></div>
        <div data-ck-out></div>
        <details class="recap" ${donorPremium() ? 'open' : ''}>
          <summary>${t('Recap several receipts', 'Rekap beberapa kuitansi')} <span class="tag tag-premium">${t('Donor Premium', 'Premium donatur')}</span></summary>
          ${donorPremium() ? `
            <label class="lbl" for="rc-codes">${t('Receipt codes, one per line', 'Kode kuitansi, satu per baris')}</label>
            <textarea id="rc-codes" class="field area mono" rows="4" placeholder="IJ-7K3F&#10;IJ-8D4V"></textarea>
            <div class="copy-row end"><button class="btn btn-primary btn-sm" type="button" data-recap>${t('Make recap', 'Buat rekap')}</button></div>
            <div data-recap-out></div>`
            : `<p class="muted-p">${t('Keep all your receipts in one statement you can print or save as PDF, for your family or your own records. The recap is made on this device from codes you type; nothing about you is stored.', 'Satukan semua kuitansi Anda dalam satu rekap yang bisa dicetak atau disimpan sebagai PDF, untuk keluarga atau catatan sendiri. Rekap dibuat di perangkat ini dari kode yang Anda ketik; tidak ada data diri Anda yang disimpan.')}</p>
              <button class="btn btn-quiet btn-sm" type="button" data-donor-premium>${t('Try Donor Premium (simulated)', 'Coba Premium donatur (simulasi)')}</button>`}
        </details>`,
      onMount(r) {
        const run = () => {
          const x = S.findDonation(r.querySelector('#ck-code').value);
          const out = r.querySelector('[data-ck-out]');
          if (!x) { out.innerHTML = `<p class="form-err">${t('No donation has this code. Codes look like IJ-7K3F.', 'Tidak ada donasi dengan kode ini. Kode berbentuk seperti IJ-7K3F.')}</p>`; return; }
          const p = S.program(x.program); const st = S.donationStatus(x); const n = p.stages.indexOf(st.stage) + 1;
          const pend = p.stages.find((s) => s.status === 'pending');
          out.innerHTML = `
            <dl class="kv">
              <div><dt>${t('Amount', 'Jumlah')}</dt><dd class="mono">${rp(x.amount)} · ${usdc(x.usdc)}</dd></div>
              <div><dt>${t('Program', 'Program')}</dt><dd>${esc(tx(p.name))}</dd></div>
              <div><dt>${t('Sent', 'Dikirim')}</dt><dd>${date(x.at, true)} · ${esc(x.city)}</dd></div>
              <div><dt>${t('Where it is now', 'Posisinya sekarang')}</dt><dd>${st.status === 'paid' ? t(`Paid out with stage ${n}, ${esc(tx(st.stage.name))}, to ${esc(st.stage.payee?.name || '')}.`, `Sudah dibayar bersama tahap ${n}, ${esc(tx(st.stage.name))}, ke ${esc(st.stage.payee?.name || '')}.`) : st.status === 'partly' ? t(`Partly paid out. The rest is in escrow for stage ${n}.`, `Sebagian sudah dibayar. Sisanya di escrow untuk tahap ${n}.`) : t(`In escrow for stage ${n}, ${esc(tx(st.stage.name))}.`, `Di escrow untuk tahap ${n}, ${esc(tx(st.stage.name))}.`)}</dd></div>
            </dl>
            ${pend ? `<button class="btn btn-quiet btn-sm" type="button" data-object="${p.id}/${pend.id}" data-code="${x.code}">${t(`Object to stage ${p.stages.indexOf(pend) + 1}`, `Keberatan atas tahap ${p.stages.indexOf(pend) + 1}`)}</button>` : ''}`;
        };
        r.querySelector('[data-donor-premium]')?.addEventListener('click', () => { try { localStorage.setItem('ij-donor-premium', '1'); } catch (e) { /* private mode */ } r.closest('.modal-wrap').remove(); document.body.classList.remove('modal-open'); checkModal(); toast(t('Donor Premium is on in this browser (simulated).', 'Premium donatur aktif di browser ini (simulasi).')); });
        r.querySelector('[data-recap]')?.addEventListener('click', () => {
          const codes = [...new Set(r.querySelector('#rc-codes').value.toUpperCase().split(/[\s,]+/).filter(Boolean))];
          const found = codes.map((c) => S.findDonation(c)).filter(Boolean);
          const missing = codes.filter((c) => !S.findDonation(c));
          const total = found.reduce((n, x) => n + x.amount, 0);
          r.querySelector('[data-recap-out]').innerHTML = `
            <div class="recap-sheet">
              <p class="recap-h">${t('Donation recap', 'Rekap donasi')} · ${esc(S.db.house.name)}</p>
              <table class="table"><tbody>${found.map((x) => `<tr><td class="mono">${x.code}</td><td>${esc(tx(S.program(x.program).name))}</td><td class="subtle">${date(x.at)}</td><td class="num mono">${rp(x.amount)}</td></tr>`).join('')}
                <tr><td colspan="3"><b>${t('Total', 'Total')}</b></td><td class="num mono"><b>${rp(total)}</b></td></tr></tbody></table>
              ${missing.length ? `<p class="form-err">${t('Not found', 'Tidak ditemukan')}: ${missing.map(esc).join(', ')}</p>` : ''}
              <p class="hint">${t('Made on this device. Print it or save it as PDF from your browser.', 'Dibuat di perangkat ini. Cetak atau simpan sebagai PDF dari browser Anda.')}</p>
              <button class="btn btn-quiet btn-sm" type="button" data-print>${t('Print', 'Cetak')}</button>
            </div>`;
          r.querySelector('[data-print]').addEventListener('click', () => window.print());
        });
        r.querySelector('[data-ck]').addEventListener('click', run);
        r.querySelector('#ck-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
        if (prefill) run();
      },
    });
  }

  // ---------- Object ----------
  function objectModal(pid, sid, code) {
    const p = S.program(pid); const s = p.stages.find((x) => x.id === sid);
    modal({
      title: t('Object anonymously', 'Ajukan keberatan anonim'),
      body: `
        <p class="muted-p"><b>${esc(tx(p.name))} · ${t('stage', 'tahap')} ${p.stages.indexOf(s) + 1} · ${esc(tx(s.name))}</b> · ${rp(s.amount)} ${t('to', 'ke')} ${esc(s.payee?.name || '')}</p>
        <p class="muted-p">${t('Your device makes a proof that you donated to this program, without revealing which receipt is yours. One objection per donor per stage. If a third of donors object, the release pauses until the board answers publicly.', 'Perangkat Anda membuat bukti bahwa Anda berdonasi ke program ini, tanpa membuka kuitansi mana milik Anda. Satu keberatan per donatur per tahap. Jika sepertiga donatur keberatan, pencairan ditahan sampai pengurus menjawab secara terbuka.')}</p>
        <label class="lbl" for="ob-code">${t('Your receipt code', 'Kode kuitansi Anda')}</label>
        <input id="ob-code" class="field mono" placeholder="IJ-7K3F" value="${esc(code || '')}" autocomplete="off" spellcheck="false">
        <p class="hint">${t('The code stays on this device.', 'Kode tetap di perangkat ini.')}</p>
        <p class="form-err" data-err role="alert"></p>`,
      actions: [
        { label: t('Cancel', 'Batal') },
        {
          label: t('Make proof and send', 'Buat bukti dan kirim'), kind: 'primary', onClick: async (close, r, btn) => {
            btn.disabled = true; btn.innerHTML = `<span class="spin"></span>${t('Making the proof on your device…', 'Membuat bukti di perangkat Anda…')}`;
            await new Promise((res) => setTimeout(res, 1200));
            const res = S.object(r.querySelector('#ob-code').value, pid, sid);
            const msg = { unknown: t('No donation has this code.', 'Tidak ada donasi dengan kode ini.'), 'other-program': t('This receipt is for another program.', 'Kuitansi ini untuk program lain.'), closed: t('This stage is no longer waiting for approval.', 'Tahap ini sudah tidak menunggu persetujuan.'), twice: t('This receipt already objected to this stage.', 'Kuitansi ini sudah pernah keberatan atas tahap ini.') };
            if (res.error) { r.querySelector('[data-err]').textContent = msg[res.error]; btn.disabled = false; btn.textContent = t('Make proof and send', 'Buat bukti dan kirim'); return false; }
            toast(t(`Objection counted: ${res.count} of ${res.threshold} needed for review.`, `Keberatan tercatat: ${res.count} dari ${res.threshold} untuk ditinjau.`));
          },
        },
      ],
    });
  }

  document.addEventListener('click', async (e) => {
    const d = e.target.closest('[data-donate]'); if (d) return donateModal(d.dataset.donate);
    const bio = e.target.closest('[data-bio]'); if (bio) return bioModal(bio.dataset.bio);
    if (e.target.closest('[data-copy-url]')) { try { await navigator.clipboard.writeText(location.href.split('#')[0]); toast(t('Link copied.', 'Tautan tersalin.')); } catch (err) { toast(location.href); } return; }
    if (e.target.closest('[data-check]')) return checkModal();
    const o = e.target.closest('[data-object]');
    if (o) { document.querySelectorAll('.modal-wrap').forEach((m) => m.remove()); document.body.classList.remove('modal-open'); const [pid, sid] = o.dataset.object.split('/'); return objectModal(pid, sid, o.dataset.code); }
    const sp = e.target.closest('[data-share-prog]');
    if (sp) { const url = location.href.split('#')[0] + '#program-' + sp.dataset.shareProg; try { await navigator.clipboard.writeText(url); toast(t('Link copied.', 'Tautan tersalin.')); } catch (err) { toast(url); } }
    const c = e.target.closest('[data-city-id]'); if (c && globeApi) { root.querySelectorAll('.city').forEach((x) => x.classList.toggle('is-on', x === c)); globeApi.focus(c.dataset.cityId); }
  });

  const rerender = () => { const y = window.scrollY; render(); window.scrollTo(0, y); };
  S.subscribe(rerender);
  window.addEventListener('ij:lang', rerender);
  render();
  if (location.hash.startsWith('#program-')) setTimeout(() => document.querySelector(location.hash)?.scrollIntoView({ block: 'start' }), 50);
})();
