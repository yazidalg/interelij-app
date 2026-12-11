// Donor app: home town home page, explore, my donations, news. Prototype: the passkey wallet is simulated and
// lives in this browser. Donor names and religion stay in the optional profile, never on the chain.
(function () {
  const S = window.IJStore;
  const { t, tx, rp, num, usdc, date, dateLong, esc, icon, ring, toast, modal, passkey, thumbs, FAITHS } = window.IJ;
  const app = document.getElementById('app');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Places for picking a home town (approximate city centres) ----------
  const PLACES = [
    ['Kota Tarakan', 'Kalimantan Utara', 3.3, 117.633], ['Tanjung Selor', 'Kalimantan Utara', 2.837, 117.367], ['Nunukan', 'Kalimantan Utara', 4.136, 117.667],
    ['Malinau', 'Kalimantan Utara', 3.585, 116.65], ['Kota Samarinda', 'Kalimantan Timur', -0.502, 117.153], ['Kota Balikpapan', 'Kalimantan Timur', -1.265, 116.831],
    ['Kota Banjarmasin', 'Kalimantan Selatan', -3.319, 114.59], ['Kota Pontianak', 'Kalimantan Barat', -0.026, 109.342], ['Kota Palangka Raya', 'Kalimantan Tengah', -2.21, 113.92],
    ['Kota Makassar', 'Sulawesi Selatan', -5.147, 119.432], ['Kota Manado', 'Sulawesi Utara', 1.474, 124.842], ['Kabupaten Toraja Utara', 'Sulawesi Selatan', -2.97, 119.9],
    ['Kota Palu', 'Sulawesi Tengah', -0.899, 119.87], ['Kota Kendari', 'Sulawesi Tenggara', -3.997, 122.513], ['Kabupaten Bone', 'Sulawesi Selatan', -4.54, 120.33],
    ['Kabupaten Lombok Timur', 'Nusa Tenggara Barat', -8.65, 116.53], ['Kota Mataram', 'Nusa Tenggara Barat', -8.583, 116.117], ['Kota Kupang', 'Nusa Tenggara Timur', -10.178, 123.607],
    ['Kota Denpasar', 'Bali', -8.65, 115.217], ['Kabupaten Buleleng', 'Bali', -8.112, 115.088], ['Kabupaten Cilacap', 'Jawa Tengah', -7.727, 109.009],
    ['Kabupaten Indramayu', 'Jawa Barat', -6.327, 108.32], ['Kabupaten Cirebon', 'Jawa Barat', -6.76, 108.48], ['Kabupaten Kendal', 'Jawa Tengah', -6.92, 110.2],
    ['Kabupaten Ponorogo', 'Jawa Timur', -7.865, 111.462], ['Kabupaten Blitar', 'Jawa Timur', -8.1, 112.16], ['Kabupaten Banyuwangi', 'Jawa Timur', -8.219, 114.369],
    ['Kota Surabaya', 'Jawa Timur', -7.257, 112.752], ['Kota Semarang', 'Jawa Tengah', -6.967, 110.417], ['Kota Yogyakarta', 'DI Yogyakarta', -7.797, 110.37],
    ['Kota Bandung', 'Jawa Barat', -6.917, 107.619], ['Jakarta', 'DKI Jakarta', -6.2, 106.817], ['Kota Medan', 'Sumatera Utara', 3.595, 98.672],
    ['Kabupaten Samosir', 'Sumatera Utara', 2.64, 98.8], ['Kota Padang', 'Sumatera Barat', -0.95, 100.353], ['Kota Pekanbaru', 'Riau', 0.507, 101.448],
    ['Kota Batam', 'Kepulauan Riau', 1.045, 104.031], ['Kota Palembang', 'Sumatera Selatan', -2.976, 104.775], ['Kota Banda Aceh', 'Aceh', 5.548, 95.323],
    ['Kota Ambon', 'Maluku', -3.695, 128.181], ['Kota Jayapura', 'Papua', -2.533, 140.717], ['Kota Sorong', 'Papua Barat Daya', -0.876, 131.255],
  ].map(([name, province, lat, lng]) => ({ name, province, lat, lng }));

  // Freely licensed town photos (Wikimedia Commons); towns without one get the brand backdrop
  const TOWN_PHOTO = {
    'Kota Tarakan': { file: 'AmalBeachTarakan.jpg', caption: { en: 'Amal Beach, Tarakan', id: 'Pantai Amal, Tarakan' } },
  };
  const commons = (file, w = 2000) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=${w}`;

  const GREET = { islam: 'Assalamualaikum', kristen: 'Salam sejahtera', katolik: 'Salam sejahtera', hindu: 'Om Swastyastu', buddha: 'Namo Buddhaya', konghucu: 'Salam kebajikan', yahudi: 'Shalom' };
  const RELIGIONS = [['', { en: 'Prefer not to say', id: 'Tidak ingin mengisi' }], ['islam', { en: 'Islam', id: 'Islam' }], ['kristen', { en: 'Protestant Christian', id: 'Kristen' }], ['katolik', { en: 'Catholic', id: 'Katolik' }], ['hindu', { en: 'Hindu', id: 'Hindu' }], ['buddha', { en: 'Buddhist', id: 'Buddha' }], ['konghucu', { en: 'Confucian', id: 'Konghucu' }], ['yahudi', { en: 'Jewish', id: 'Yahudi' }]];
  const townShort = (n) => String(n || '').replace(/^Kota\s+|^Kabupaten\s+/, '');

  // ---------- Wallet (simulated passkey smart wallet) ----------
  const WKEY = 'ij-wallet';
  const blank = () => ({ address: null, createdAt: null, receipts: [], follows: [], profile: { name: '', religion: '', hometown: null, livingIn: '' } });
  const loadW = (raw) => { try { const x = JSON.parse(raw || '{}'); return { ...blank(), ...x, profile: { ...blank().profile, ...(x.profile || {}) } }; } catch (e) { return blank(); } };
  let W = loadW((() => { try { return localStorage.getItem(WKEY); } catch (e) { return null; } })());
  const saveW = () => { try { localStorage.setItem(WKEY, JSON.stringify(W)); } catch (e) { /* private mode */ } render(); };
  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const newAddress = () => 'C' + Array.from({ length: 55 }, () => B32[Math.floor(Math.random() * 32)]).join('');
  const short = (a) => a ? `${a.slice(0, 4)}…${a.slice(-4)}` : '';

  function ensureWallet() {
    return new Promise((resolve) => {
      if (W.address) return resolve(true);
      modal({
        title: t('Create your wallet', 'Buat dompet Anda'),
        body: `
          <div class="wallet-hero">${icon('lock')}</div>
          <p class="muted-p">${t('Your wallet sends USDC on Stellar and keeps your receipts. It opens with your fingerprint or face, like unlocking your phone. No name, email or phone number.', 'Dompet Anda mengirim USDC di Stellar dan menyimpan kuitansi Anda. Dompet dibuka dengan sidik jari atau wajah, seperti membuka kunci HP. Tanpa nama, email atau nomor HP.')}</p>
          <ul class="checks"><li class="check check-ok"><span class="check-mark">${icon('check')}</span><span>${t('No seed phrase to write down', 'Tidak ada seed phrase yang harus dicatat')}</span></li>
          <li class="check check-ok"><span class="check-mark">${icon('check')}</span><span>${t('Your name never goes on the blockchain', 'Nama Anda tidak pernah masuk blockchain')}</span></li></ul>
          <p class="hint">${t('Prototype: the passkey is simulated and the wallet lives in this browser.', 'Prototipe: passkey disimulasikan dan dompet tersimpan di browser ini.')}</p>`,
        actions: [
          { label: t('Not now', 'Nanti saja'), onClick: () => resolve(false) },
          {
            label: t('Create with passkey', 'Buat dengan passkey'), kind: 'primary', onClick: async (close, r, btn) => {
              await passkey(btn);
              W.address = newAddress(); W.createdAt = new Date().toISOString();
              saveW(); close(); resolve(true);
              toast(t('Wallet created.', 'Dompet dibuat.'));
              return false;
            },
          },
        ],
      });
    });
  }

  // ---------- Data across houses ----------
  const toRad = (d) => (d * Math.PI) / 180;
  const km = (a, b) => { const R = 6371; const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng); const x = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };

  function houseInfo(id) {
    return S.withHouse(id, () => {
      const db = S.db; const h = db.house;
      const progs = db.programs.filter((p) => p.status === 'open').map((p) => ({ id: p.id, name: tx(p.name), raised: S.raised(p), target: S.target(p), donors: S.donors(p) }))
        .sort((a, b) => (a.raised >= a.target) - (b.raised >= b.target));
      const reports = db.programs.reduce((n, p) => n + p.stages.filter((s) => s.report).length, 0);
      return { id, name: h.name, faith: h.faith, city: h.city, province: h.province, village: h.village, lat: h.lat, lng: h.lng, cover: h.cover, programs: progs, approve: db.governance.approve, approvers: S.approvers().length, reports, raised: db.programs.reduce((n, p) => n + S.raised(p), 0) };
    });
  }
  const allHouses = () => S.houseIds().map(houseInfo);
  const myHouseIds = () => [...new Set([...W.receipts.map((r) => r.house), ...W.follows])];
  const topPct = (h) => { const p = h.programs.find((x) => x.raised < x.target) || h.programs[0]; return p ? Math.min(100, Math.round((p.raised / (p.target || 1)) * 100)) : null; };

  function newsFor(ids) {
    const items = [];
    ids.forEach((id) => S.withHouse(id, () => {
      const db = S.db;
      db.events.forEach((e) => {
        if (!['report', 'payout', 'program', 'committee'].includes(e.type)) return;
        if (e.type === 'program' && e.action !== 'published' && e.action !== 'completed') return;
        const p = e.program && S.program(e.program); const s = p && e.stage && p.stages.find((x) => x.id === e.stage);
        items.push({ house: id, houseName: db.house.name, at: e.at, type: e.type, action: e.action, p: p && { id: p.id, name: tx(p.name) }, s: s && { no: p.stages.indexOf(s) + 1, name: tx(s.name), payee: s.payee?.name, report: e.type === 'report' ? s.report : null }, committee: e.name, amount: e.amount });
      });
    }));
    return items.sort((a, b) => b.at.localeCompare(a.at));
  }

  function myReceipts() {
    return W.receipts.map((r) => S.withHouse(r.house, () => {
      const x = S.findDonation(r.code);
      if (!x) return { ...r, missing: true };
      const p = S.program(x.program); const st = S.donationStatus(x);
      return { ...r, x, houseName: S.db.house.name, program: tx(p.name), pid: p.id, status: st.status, stageNo: p.stages.indexOf(st.stage) + 1, stageName: tx(st.stage.name), reported: !!st.stage.report };
    })).sort((a, b) => (b.x?.at || '').localeCompare(a.x?.at || ''));
  }

  // ---------- Pieces ----------
  const greeting = () => `${GREET[W.profile.religion] || t('Hello', 'Halo')}${W.profile.name ? ', ' + esc(W.profile.name) : ''}`;
  const faithLabel = (f) => `${FAITHS[f].label} · ${tx(FAITHS[f].sub)}`;
  const statusPill = (r) => r.status === 'paid' ? `<span class="pill pill-released">${t('Paid out', 'Sudah dibayar')}</span>` : r.status === 'partly' ? `<span class="pill pill-pending">${t('Partly paid', 'Sebagian dibayar')}</span>` : `<span class="pill pill-locked">${t('In escrow', 'Di escrow')}</span>`;

  function rowCard(h, dist) {
    const top = h.programs.find((x) => x.raised < x.target) || h.programs[0];
    const pct = topPct(h);
    const following = W.follows.includes(h.id);
    return `
      <article class="hrow reveal" data-hid="${h.id}" tabindex="-1">
        <a class="hrow-img" href="public.html?h=${h.id}" aria-hidden="true" tabindex="-1">${h.cover ? `<img src="${h.cover}" alt="" loading="lazy">` : ring}</a>
        <div class="hrow-body">
          <p class="hrow-meta"><span class="hrow-faith">${esc(FAITHS[h.faith].label)}</span>${esc(townShort(h.city))}${dist != null ? ` · ${dist < 1 ? '<1' : Math.round(dist)} km` : ''}</p>
          <h3><a href="public.html?h=${h.id}">${esc(h.name)}</a></h3>
          ${top ? `<p class="hrow-prog">${esc(top.name)}</p>
            <div class="hrow-bar"><span class="bar"><span style="width:${pct}%"></span></span><span class="mono">${pct}%</span></div>
            <p class="hrow-nums"><span class="mono">${rp(top.raised)}</span> <span class="subtle">${t('of', 'dari')} ${rp(top.target)}</span></p>` : `<p class="muted-p">${t('No open program right now.', 'Belum ada program yang dibuka.')}</p>`}
          <p class="hrow-trust">${icon('lock', 'inline-ic')}${h.approve} ${t('of', 'dari')} ${h.approvers} ${t('board members to release', 'pengurus untuk cair')}${h.reports ? ` · ${icon('camera', 'inline-ic')}${h.reports} ${t(h.reports === 1 ? 'report' : 'reports', 'laporan')}` : ''}</p>
          <div class="hrow-actions">
            ${top && top.raised < top.target ? `<button class="btn btn-primary btn-sm" type="button" data-give="${h.id}">${t('Donate', 'Donasi')}</button>` : ''}
            <a class="btn btn-quiet btn-sm" href="public.html?h=${h.id}">${t('Details', 'Detail')}</a>
            <button class="btn btn-quiet btn-sm follow${following ? ' is-on' : ''}" type="button" data-follow="${h.id}" aria-pressed="${following}">${icon(following ? 'check' : 'plus')}${following ? t('Following', 'Diikuti') : t('Follow', 'Ikuti')}</button>
          </div>
        </div>
      </article>`;
  }

  function newsItem(n) {
    let title = '', body = '', kind = '';
    const ref = n.p ? `${esc(n.p.name)}${n.s ? ` · ${t('stage', 'tahap')} ${n.s.no}` : ''}` : '';
    if (n.type === 'report') { kind = 'report'; title = t(`Report posted: ${esc(n.s.name)}`, `Laporan dikirim: ${esc(n.s.name)}`); body = `${n.s.report?.note ? `<p>${esc(tx(n.s.report.note))}</p>` : ''}${thumbs([...(n.s.report?.photos || []), ...(n.s.report?.receipts || [])], t('Report photos', 'Foto laporan'))}`; }
    if (n.type === 'payout') { kind = 'out'; title = t(`${rp(n.amount)} paid to ${esc(n.s?.payee || '')}`, `${rp(n.amount)} dibayar ke ${esc(n.s?.payee || '')}`); body = `<p>${t('Released after the board approved. A report with photos follows.', 'Cair setelah pengurus menyetujui. Laporan dengan foto menyusul.')}</p>`; }
    if (n.type === 'program') { kind = 'new'; title = n.action === 'completed' ? t(`${ref} is complete`, `${ref} selesai`) : t(`New program: ${ref}`, `Program baru: ${ref}`); }
    if (n.type === 'committee') { kind = 'new'; title = t(`${esc(n.committee)} was formed`, `${esc(n.committee)} dibentuk`); body = `<p>${t('A temporary committee runs this event; the board supervises.', 'Panitia sementara mengelola acara ini; pengurus mengawasi.')}</p>`; }
    return `
      <li class="news news-${kind} reveal">
        <p class="news-meta"><a href="public.html?h=${n.house}${n.p ? '#program-' + n.p.id : ''}">${esc(n.houseName)}</a> · ${date(n.at)}</p>
        <p class="news-title">${title}</p>
        ${n.type !== 'program' && ref ? `<p class="news-ref subtle">${ref}</p>` : ''}
        ${body ? `<div class="news-body">${body}</div>` : ''}
      </li>`;
  }

  // ---------- Pages ----------
  function pageHome() {
    const ht = W.profile.hometown;
    const houses = allHouses();
    const near = ht ? houses.map((h) => ({ h, d: km(ht, h) })).filter((x) => x.d <= 150).sort((a, b) => a.d - b.d) : houses.map((h) => ({ h, d: null }));
    const photo = ht ? TOWN_PHOTO[ht.name] : TOWN_PHOTO['Kota Tarakan'];
    const recorded = near.reduce((n, x) => n + x.h.raised, 0);
    const mine = myReceipts().filter((r) => !r.missing);
    const running = mine.filter((r) => r.status !== 'paid').slice(0, 3);
    const ids = myHouseIds().length ? myHouseIds() : near.map((x) => x.h.id);
    const news = newsFor(ids.length ? ids : S.houseIds()).slice(0, 4);
    const living = W.profile.livingIn;
    return `
      <section class="hero-photo${photo ? '' : ' no-photo'}">
        <div class="hero-clip">${photo ? `<div class="hero-bg" style="background-image:url('${commons(photo.file)}')"></div>` : `<div class="hero-bg hero-brand">${ring}</div>`}</div>
        <div class="hero-in">
          <p class="hero-greet rise">${greeting()}</p>
          <h1 class="rise">${ht ? t(`Your home town,<br><span>${esc(townShort(ht.name))}.</span>`, `Kampung halamanmu,<br><span>${esc(townShort(ht.name))}.</span>`) : t('Where is home<br><span>for you?</span>', 'Di mana kampung<br><span>halamanmu?</span>')}</h1>
          <p class="hero-sub rise">${ht ? (near.length ? t(`${near.length} ${near.length === 1 ? 'house' : 'houses'} of worship nearby · <span class="mono" data-count="${recorded}">${rp(recorded)}</span> recorded, every rupiah traceable`, `${near.length} rumah ibadah di sekitarnya · <span class="mono" data-count="${recorded}">${rp(recorded)}</span> tercatat, setiap rupiah bisa dilacak`) : t('No house of worship registered here yet.', 'Belum ada rumah ibadah terdaftar di sini.')) : t('Pick your town to see the houses of worship there. Money is held per stage and released only after the board approves.', 'Pilih kotamu untuk melihat rumah ibadah di sana. Uang ditahan per tahap dan baru cair setelah pengurus menyetujui.')}</p>
          <div class="town-search rise" role="combobox" aria-expanded="false" aria-haspopup="listbox">
            ${icon('search')}
            <label class="sr" for="town">${t('Search your town', 'Cari kotamu')}</label>
            <input id="town" type="search" autocomplete="off" placeholder="${ht ? t('Change town…', 'Ganti kota…') : t('Search a regency or city, e.g. Tarakan', 'Cari kabupaten atau kota, mis. Tarakan')}" data-town aria-controls="town-list" aria-autocomplete="list">
            <ul class="town-list" id="town-list" role="listbox" data-town-list hidden></ul>
          </div>
        </div>
        ${photo ? `<p class="hero-credit">${esc(tx(photo.caption))} · Wikimedia Commons</p>` : ''}
      </section>

      ${running.length ? `
      <section class="home-sec reveal">
        <header class="home-sec-head"><h2>${t('On the way', 'Sedang berjalan')}</h2><a class="link-quiet" href="#/donasiku">${t('My donations', 'Donasiku')} →</a></header>
        <ul class="run-list">${running.map((r) => `<li><a href="public.html?h=${r.house}#program-${r.pid}"><span class="mono">${r.code}</span><span><b>${esc(r.houseName)}</b><span class="subtle">${esc(r.program)} · ${t('stage', 'tahap')} ${r.stageNo}</span></span><span class="mono">${rp(r.x.amount)}</span>${statusPill(r)}</a></li>`).join('')}</ul>
      </section>` : ''}

      <section class="home-sec" id="near">
        <header class="home-sec-head"><h2>${ht ? t('Near your home town', 'Di sekitar kampung halamanmu') : t('Houses of worship on intereliJ', 'Rumah ibadah di intereliJ')}</h2><a class="link-quiet" href="#/jelajah">${t('Explore all', 'Jelajah semua')} →</a></header>
        <div class="split">
          <div class="split-list">
            ${near.length ? near.map((x) => rowCard(x.h, x.d)).join('') : `
              <div class="empty"><p class="empty-title">${t(`No house of worship near ${esc(townShort(ht.name))} is registered yet`, `Belum ada rumah ibadah di sekitar ${esc(townShort(ht.name))} yang terdaftar`)}</p>
              <p>${t('Know the board of your local mosque, church or temple? Send them the registration page.', 'Kenal pengurus masjid, gereja atau pura di kampungmu? Kirimkan halaman pendaftaran ke mereka.')}</p>
              <a class="btn btn-quiet btn-sm" href="https://interelij.vercel.app/" target="_blank" rel="noopener">${t('Registration page', 'Halaman pendaftaran')}</a></div>`}
          </div>
          <div class="split-map">
            <div class="map-box" data-map></div>
            <p class="map-hint">${icon('pin', 'inline-ic')}${t('Tap the map to set your home town', 'Ketuk peta untuk mengatur kampung halaman')}</p>
            <button class="btn btn-quiet map-close" type="button" data-map-close>${icon('programs')}${t('List', 'Daftar')}</button>
          </div>
        </div>
        <button class="map-fab" type="button" data-map-open>${icon('pin')}${t('Show map', 'Tampilkan peta')}</button>
      </section>

      <section class="home-sec bridge reveal">
        <div class="bridge-text">
          <p class="eyebrow">${t('Your bridge', 'Jembatanmu')}</p>
          ${living && ht ? (() => { const c = S.CITIES[living]; const d = c ? km({ lat: c.location[0], lng: c.location[1] }, ht) : 0; return `
            <h2>${esc(living)} <span class="bridge-arrow">→</span> ${esc(townShort(ht.name))}</h2>
            <p class="bridge-km"><span class="mono" data-count-km="${Math.round(d)}">${num(Math.round(d))}</span> km</p>
            <p class="muted-p">${t('Your donation crosses this distance on Stellar in seconds, waits in escrow, and reaches the store’s QR in rupiah only after the board approves.', 'Donasimu menyeberangi jarak ini di Stellar dalam hitungan detik, menunggu di escrow, dan sampai ke QR toko dalam rupiah setelah pengurus menyetujui.')}</p>
            <button class="link-btn" type="button" data-change-living>${t('Change where I live', 'Ganti tempat tinggalku')}</button>`; })() : `
            <h2>${t('Where are you working now?', 'Sekarang merantau di mana?')}</h2>
            <p class="muted-p">${t('Optional. It only draws your bridge home on this device.', 'Opsional. Hanya untuk menggambar jembatanmu ke kampung, di perangkat ini.')}</p>
            <label class="sr" for="living">${t('City you live in', 'Kota tempat tinggal')}</label>
            <select id="living" class="field select" data-living ${ht ? '' : 'disabled'}><option value="">${ht ? t('Pick a city', 'Pilih kota') : t('Pick your home town first', 'Pilih kampung halaman dulu')}</option>${Object.keys(S.CITIES).map((c) => `<option>${esc(c)}</option>`).join('')}</select>`}
        </div>
        <div class="bridge-globe">${living && ht ? `<div class="globe-wrap" data-bridge-globe role="img" aria-label="${t('Globe with your bridge home', 'Globe dengan jembatanmu ke kampung')}"><canvas></canvas><p class="globe-fallback">${t('This browser can’t draw the globe.', 'Browser ini tidak bisa menampilkan globe.')}</p></div>` : `<div class="bridge-empty">${ring}</div>`}</div>
      </section>

      <section class="home-sec">
        <header class="home-sec-head"><h2>${myHouseIds().length ? t('News from places you support', 'Kabar dari tempat yang kamu bantu') : t('Latest news', 'Kabar terbaru')}</h2><a class="link-quiet" href="#/kabar">${t('All news', 'Semua kabar')} →</a></header>
        <ol class="news-list news-grid">${news.map(newsItem).join('')}</ol>
      </section>

      <section class="home-cta reveal">
        <div><h2>${t('On the board of a house of worship?', 'Pengurus rumah ibadah?')}</h2><p class="muted-p">${t('Open a program, split it into stages and let your congregation abroad give with confidence.', 'Buka program, bagi menjadi tahap, dan biarkan umat di perantauan berdonasi dengan tenang.')}</p></div>
        <a class="btn btn-primary" href="start.html">${t('Register or sign in', 'Daftar atau masuk')}</a>
      </section>`;
  }

  let exploreState = { q: '', faith: '' };
  let mapOnly = null; // ids the map should show (explore filters); null = all
  function pageExplore() {
    const ht = W.profile.hometown;
    const q = exploreState.q.trim().toLowerCase();
    const list = allHouses()
      .filter((h) => (!exploreState.faith || h.faith === exploreState.faith) && (!q || `${h.name} ${h.city} ${h.province}`.toLowerCase().includes(q)))
      .map((h) => ({ h, d: ht ? km(ht, h) : null }))
      .sort((a, b) => (a.d ?? 0) - (b.d ?? 0));
    mapOnly = list.map((x) => x.h.id);
    return `
      <div class="page-head"><p class="eyebrow">${t('Explore', 'Jelajah')}</p><h1>${t('Every house of worship, every faith', 'Semua rumah ibadah, semua agama')}</h1></div>
      <div class="explore-bar">
        <label class="search search-inline">${icon('search')}<span class="sr">${t('Search', 'Cari')}</span><input type="search" data-q value="${esc(exploreState.q)}" placeholder="${t('Name or city', 'Nama atau kota')}" autocomplete="off"></label>
        <div class="faith-chips" role="group" aria-label="${t('Faith', 'Agama')}">${[['', t('All', 'Semua')], ...Object.entries(FAITHS).map(([k, f]) => [k, f.label])].map(([k, l]) => `<button class="chip-toggle${exploreState.faith === k ? ' is-on' : ''}" type="button" data-faith="${k}" aria-pressed="${exploreState.faith === k}">${l}</button>`).join('')}</div>
      </div>
      <p class="filter-n" aria-live="polite">${list.length} ${t('found', 'ditemukan')}</p>
      <div class="split">
        <div class="split-list">${list.length ? list.map((x) => rowCard(x.h, x.d)).join('') : `<div class="empty"><p class="empty-title">${t('Nothing matches', 'Tidak ada yang cocok')}</p><p>${t('Try another name, city or faith.', 'Coba nama, kota atau agama lain.')}</p></div>`}</div>
        <div class="split-map"><div class="map-box" data-map></div><button class="btn btn-quiet map-close" type="button" data-map-close>${icon('programs')}${t('List', 'Daftar')}</button></div>
      </div>
      <button class="map-fab" type="button" data-map-open>${icon('pin')}${t('Show map', 'Tampilkan peta')}</button>`;
  }

  function pageMine() {
    const list = myReceipts();
    const ok = list.filter((r) => !r.missing);
    const total = ok.reduce((n, r) => n + r.x.amount, 0);
    const paid = ok.reduce((n, r) => n + (r.status === 'paid' ? r.x.amount : r.status === 'partly' ? r.x.amount / 2 : 0), 0);
    const months = [];
    list.forEach((r) => {
      const k = r.missing ? 'zz' : r.x.at.slice(0, 7);
      if (!months.length || months[months.length - 1].k !== k) months.push({ k, items: [] });
      months[months.length - 1].items.push(r);
    });
    const monthLabel = (k) => k === 'zz' ? t('Not found', 'Tidak ditemukan') : new Intl.DateTimeFormat(window.IJ.lang === 'id' ? 'id-ID' : 'en-US', { month: 'long', year: 'numeric' }).format(new Date(k + '-15'));
    return `
      <div class="page-head"><p class="eyebrow">${t('My donations', 'Donasiku')}</p><h1>${t('Where your money is now', 'Posisi uangmu sekarang')}</h1></div>
      <div class="wallet-row">
        <div class="wcard" data-tilt>
          <div class="wcard-shine"></div>
          <div class="wcard-top"><span class="wcard-brand">${ring}intereliJ</span><span class="wcard-net">Stellar</span></div>
          ${W.address ? `
            <p class="wcard-label">${t('Given', 'Sudah diberikan')}</p>
            <p class="wcard-total mono">${rp(total)}</p>
            <div class="wcard-foot"><span class="mono">${short(W.address)}</span><span>${ok.length} ${t('receipts', 'kuitansi')}</span></div>`
            : `<p class="wcard-label">${t('No wallet yet', 'Belum ada dompet')}</p><p class="wcard-empty">${t('Created with your passkey the first time you donate.', 'Dibuat dengan passkey saat donasi pertama.')}</p>
            <button class="btn wcard-btn" type="button" data-create-wallet>${icon('lock')}${t('Create wallet', 'Buat dompet')}</button>`}
        </div>
        <div class="wallet-side">
          <p class="lbl">${t('Where it is', 'Posisinya')}</p>
          <div class="split-bar" role="img" aria-label="${rp(paid)} / ${rp(total)}"><span style="width:${total ? (paid / total) * 100 : 0}%"></span></div>
          <ul class="legend-list">
            <li><span class="key key-released"></span>${t('Paid to stores and workers', 'Sudah dibayar ke toko dan pekerja')}<b class="mono">${rp(paid)}</b></li>
            <li><span class="key key-locked"></span>${t('Waiting in escrow', 'Menunggu di escrow')}<b class="mono">${rp(total - paid)}</b></li>
          </ul>
          <p class="hint">${t('Your name isn’t linked to any of these. Only the codes are.', 'Namamu tidak terhubung ke semua ini. Hanya kodenya.')}</p>
          <div class="stage-actions"><button class="btn btn-quiet btn-sm" type="button" data-add-code>${icon('plus')}${t('Add a code', 'Tambah kode')}</button></div>
        </div>
      </div>
      ${list.length ? months.map((m) => `
        <section class="month reveal">
          <h2 class="month-h">${monthLabel(m.k)}</h2>
          <ul class="tx-list">${m.items.map((r) => r.missing ? `<li class="tx"><span class="tx-ic">?</span><span class="tx-main"><b class="mono">${r.code}</b><span class="subtle">${t('Not found in this prototype’s data', 'Tidak ditemukan di data prototipe ini')}</span></span><button class="link-btn danger" type="button" data-rm="${r.code}">${t('Remove', 'Hapus')}</button></li>` : `
            <li class="tx">
              <span class="tx-ic tx-${r.status}">${icon(r.status === 'escrow' ? 'lock' : 'check')}</span>
              <a class="tx-main" href="public.html?h=${r.house}#program-${r.pid}"><b>${esc(r.houseName)}</b><span class="subtle">${esc(r.program)} · ${t('stage', 'tahap')} ${r.stageNo} · <span class="mono">${r.code}</span>${r.x.display ? ` · ${esc(r.x.display)}` : ''}</span></a>
              <span class="tx-right"><span class="mono">${rp(r.x.amount)}</span><span class="tx-status">${statusPill(r)}${r.status !== 'escrow' && r.reported ? ` <a class="tag" href="public.html?h=${r.house}#program-${r.pid}">${icon('camera', 'inline-ic')}${t('report', 'laporan')}</a>` : ''}</span></span>
            </li>`).join('')}</ul>
        </section>`).join('') : `<div class="empty"><p class="empty-title">${t('No receipts yet', 'Belum ada kuitansi')}</p><p>${t('Your first donation shows up here, with where the money is at every step.', 'Donasi pertamamu akan muncul di sini, lengkap dengan posisi uangnya di setiap tahap.')}</p><a class="btn btn-primary btn-sm" href="#/">${t('Find a place to support', 'Cari tempat untuk dibantu')}</a></div>`}`;
  }

  function pageNews() {
    const ids = myHouseIds();
    const news = newsFor(ids.length ? ids : S.houseIds());
    return `
      <div class="page-head"><p class="eyebrow">${t('News', 'Kabar')}</p><h1>${ids.length ? t('From the places you support', 'Dari tempat yang kamu bantu') : t('From every house of worship', 'Dari semua rumah ibadah')}</h1>
        <p class="lead">${ids.length ? t('Reports, payouts and new programs from houses you donated to or follow.', 'Laporan, pencairan dan program baru dari rumah ibadah yang kamu bantu atau ikuti.') : t('Donate to or follow a house of worship to see only its news here.', 'Donasi ke atau ikuti rumah ibadah agar hanya kabarnya yang tampil di sini.')}</p></div>
      ${news.length ? `<ol class="news-list news-wide">${news.map(newsItem).join('')}</ol>` : `<div class="empty"><p class="empty-title">${t('No news yet', 'Belum ada kabar')}</p></div>`}`;
  }

  function pageProfile() {
    const p = W.profile;
    return `
      <div class="page-head"><p class="eyebrow">${t('Profile', 'Profil')}</p><h1>${t('All optional', 'Semuanya opsional')}</h1>
        <p class="lead">${t('Used only on this device, to greet you and show places near home. None of it goes on the blockchain or to boards.', 'Hanya dipakai di perangkat ini, untuk menyapamu dan menampilkan tempat di dekat rumah. Tidak ada yang masuk blockchain atau terlihat oleh pengurus.')}</p></div>
      <form class="panel profile-form" data-profile>
        <label class="lbl" for="pf-n">${t('What should we call you?', 'Mau dipanggil apa?')}</label>
        <input id="pf-n" class="field" name="name" value="${esc(p.name)}" maxlength="30" autocomplete="off">
        <label class="lbl" for="pf-r">${t('Religion (for the greeting)', 'Agama (untuk sapaan)')}</label>
        <select id="pf-r" class="field select" name="religion">${RELIGIONS.map(([k, l]) => `<option value="${k}"${k === p.religion ? ' selected' : ''}>${tx(l)}</option>`).join('')}</select>
        <p class="hint">${t('Greeting now', 'Sapaan sekarang')}: <b>${greeting()}</b></p>
        <label class="lbl" for="pf-l">${t('Where you live now', 'Tempat tinggal sekarang')}</label>
        <select id="pf-l" class="field select" name="livingIn"><option value="">${t('Not set', 'Belum diisi')}</option>${Object.keys(S.CITIES).map((c) => `<option${c === p.livingIn ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select>
        <label class="lbl">${t('Home town', 'Kampung halaman')}</label>
        <p>${p.hometown ? `${esc(p.hometown.name)}${p.hometown.province ? ', ' + esc(p.hometown.province) : ''} · <a href="#/">${t('change on the home page', 'ganti di beranda')}</a>` : `<a href="#/">${t('Pick on the home page', 'Pilih di beranda')}</a>`}</p>
        <div class="copy-row end"><button class="btn btn-primary" type="submit">${t('Save', 'Simpan')}</button></div>
      </form>
      <section class="panel">
        <h2 class="form-h">${t('Wallet and data', 'Dompet dan data')}</h2>
        <p class="muted-p">${W.address ? `${t('Wallet', 'Dompet')} <span class="mono">${short(W.address)}</span>` : t('No wallet yet.', 'Belum ada dompet.')}</p>
        <div class="stage-actions"><button class="btn btn-quiet btn-sm" type="button" data-forget>${t('Remove wallet and profile from this device', 'Hapus dompet dan profil dari perangkat ini')}</button></div>
      </section>`;
  }

  // ---------- Map with linked list (Airbnb-style) ----------
  let map = null; const markers = {}; let fitAll = () => {};
  function pinIcon(h, active) {
    const pct = topPct(h);
    return L.divIcon({ className: 'ppin-wrap', html: `<span class="ppin${active ? ' is-on' : ''}">${pct == null ? esc(FAITHS[h.faith].label) : pct + '%'}</span>`, iconSize: null });
  }
  function mountMap(el, pick) {
    if (!el || !window.L) return;
    if (map) { map.remove(); map = null; }
    const houses = allHouses().filter((h) => !mapOnly || mapOnly.includes(h.id));
    const ht = W.profile.hometown;
    map = L.map(el, { zoomControl: true, scrollWheelZoom: false, attributionControl: true }).setView(ht ? [ht.lat, ht.lng] : [3.3, 117.62], ht ? 12 : 11);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
    houses.forEach((h) => {
      const m = L.marker([h.lat, h.lng], { icon: pinIcon(h, false), title: h.name, riseOnHover: true }).addTo(map);
      m.on('click', () => focusCard(h.id));
      m.bindTooltip(esc(h.name), { direction: 'top', offset: [0, -14] });
      markers[h.id] = { m, h };
    });
    if (ht) L.circle([ht.lat, ht.lng], { radius: 6000, color: '#06525c', weight: 1, dashArray: '4 4', fillColor: '#06525c', fillOpacity: 0.05 }).addTo(map);
    fitAll = () => { if (!map) return; map.invalidateSize(); if (houses.length > 1) map.fitBounds(houses.map((h) => [h.lat, h.lng]), { padding: [60, 60], maxZoom: 14 }); else if (houses.length === 1) map.setView([houses[0].lat, houses[0].lng], 14); };
    fitAll();
    if (pick) {
      map.on('click', (e) => {
        const near = PLACES.map((p) => ({ p, d: km(p, { lat: e.latlng.lat, lng: e.latlng.lng }) })).sort((a, b) => a.d - b.d)[0];
        const inTown = near && near.d < 60;
        setTown({ name: inTown ? near.p.name : t('Picked on the map', 'Titik di peta'), province: inTown ? near.p.province : '', lat: e.latlng.lat, lng: e.latlng.lng });
      });
    }
    setTimeout(() => map && map.invalidateSize(), 60);
  }
  function highlight(id, on) {
    const x = markers[id]; if (!x || !map) return;
    x.m.setIcon(pinIcon(x.h, on));
    if (on) x.m.setZIndexOffset(1000); else x.m.setZIndexOffset(0);
  }
  function focusCard(id) {
    const card = app.querySelector(`[data-hid="${id}"]`);
    document.body.classList.remove('map-open');
    if (!card) return;
    card.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
    card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash');
    card.focus({ preventScroll: true });
  }

  // ---------- Bridge globe ----------
  let globe = null;
  function mountBridge() {
    const el = app.querySelector('[data-bridge-globe]');
    if (globe) { globe.destroy(); globe = null; }
    if (!el) return;
    const ht = W.profile.hometown; const c = S.CITIES[W.profile.livingIn];
    if (!ht || !c) return;
    const go = () => { globe = window.IJGlobe.mount(el, { cities: [{ id: 'me', name: W.profile.livingIn, location: c.location, donors: 4 }], home: [ht.lat, ht.lng] }); setTimeout(() => globe && globe.focus('me'), 400); };
    window.IJGlobe ? go() : window.addEventListener('ij:globe', go, { once: true });
  }

  function setTown(place) {
    W.profile.hometown = { name: place.name, province: place.province, lat: place.lat, lng: place.lng };
    saveW();
    toast(t(`Home town: ${townShort(place.name)}.`, `Kampung halaman: ${townShort(place.name)}.`));
    setTimeout(() => app.querySelector('#near')?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' }), 120);
  }

  // ---------- Donate ----------
  async function give(houseId) {
    if (!(await ensureWallet())) return;
    const progs = S.withHouse(houseId, () => S.db.programs.filter((p) => p.status === 'open' && S.raised(p) < S.target(p)).map((p) => ({ id: p.id, name: tx(p.name), left: S.target(p) - S.raised(p) })));
    const hname = S.withHouse(houseId, () => S.db.house.name);
    if (!progs.length) return toast(t('Every program here is fully funded.', 'Semua program di sini sudah penuh dananya.'));
    let amount = 250000;
    modal({
      title: `${t('Donate to', 'Donasi ke')} ${esc(hname)}`,
      body: `
        <label class="lbl" for="g-prog">${t('Program', 'Program')}</label>
        <select id="g-prog" class="field select">${progs.map((p) => `<option value="${p.id}">${esc(p.name)} · ${t('needs', 'kurang')} ${rp(p.left)}</option>`).join('')}</select>
        <p class="lbl">${t('Amount', 'Jumlah')}</p>
        <div class="amount-chips">${[100000, 250000, 500000, 1000000].map((c) => `<button type="button" class="chip-btn${c === amount ? ' is-on' : ''}" data-amt="${c}">${rp(c)}</button>`).join('')}</div>
        <p class="lbl">${t('Show me on the donor list as', 'Tampilkan saya di daftar donatur sebagai')}</p>
        <div class="seg" role="radiogroup"><label><input type="radio" name="g-show" value="anon" checked><span>${t('Anonymous', 'Anonim')}</span></label><label><input type="radio" name="g-show" value="nn"><span>Hamba Allah / NN</span></label>${W.profile.name ? `<label><input type="radio" name="g-show" value="me"><span>${esc(W.profile.name)}</span></label>` : ''}</div>
        <label class="lbl" for="g-city">${t('Sending from', 'Dikirim dari')}</label>
        <select id="g-city" class="field select">${Object.keys(S.CITIES).map((c) => `<option${c === W.profile.livingIn ? ' selected' : ''}>${c}</option>`).join('')}</select>
        <div class="sum-note">${icon('lock')}<p>${t(`From wallet <span class="mono">${short(W.address)}</span>. Held in escrow and paid stage by stage after the board approves.`, `Dari dompet <span class="mono">${short(W.address)}</span>. Ditahan di escrow dan dibayar per tahap setelah pengurus menyetujui.`)}</p></div>`,
      onMount(r) { r.addEventListener('click', (e) => { const b = e.target.closest('[data-amt]'); if (!b) return; amount = +b.dataset.amt; r.querySelectorAll('[data-amt]').forEach((x) => x.classList.toggle('is-on', x === b)); }); },
      actions: [
        { label: t('Cancel', 'Batal') },
        {
          label: t('Confirm with passkey', 'Konfirmasi dengan passkey'), kind: 'primary', onClick: async (close, r, btn) => {
            await passkey(btn);
            const show = r.querySelector('input[name="g-show"]:checked').value;
            const x = S.withHouse(houseId, () => S.donate(r.querySelector('#g-prog').value, amount, r.querySelector('#g-city').value, show === 'nn' ? 'Hamba Allah' : show === 'me' ? W.profile.name : null));
            if (!x) { toast(t('This program can’t take donations right now.', 'Program ini sedang tidak menerima donasi.'), 'bad'); return false; }
            W.receipts.push({ house: houseId, code: x.code });
            if (!W.follows.includes(houseId)) W.follows.push(houseId);
            saveW(); close();
            modal({
              title: t('Thank you', 'Terima kasih'),
              body: `<p class="receipt-code mono">${x.code}</p><p class="muted-p">${rp(x.amount)} · ${usdc(x.usdc)} · ${esc(hname)}</p><div class="sum-note">${icon('check')}<p>${t('Saved to your wallet. Its status and the report photos appear under My donations and News.', 'Tersimpan di dompetmu. Status dan foto laporannya muncul di Donasiku dan Kabar.')}</p></div>`,
              actions: [{ label: t('Close', 'Tutup') }, { label: t('See my donations', 'Lihat Donasiku'), kind: 'primary', onClick: () => { location.hash = '#/donasiku'; } }],
            });
            return false;
          },
        },
      ],
    });
  }

  // ---------- Motion helpers ----------
  let io = null;
  function reveal() {
    if (io) io.disconnect();
    const els = app.querySelectorAll('.reveal');
    if (still || !('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
    io = new IntersectionObserver((entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px' });
    els.forEach((e, i) => { e.style.setProperty('--d', `${Math.min(i % 6, 5) * 60}ms`); io.observe(e); });
  }
  function countUp() {
    if (still) return;
    app.querySelectorAll('[data-count], [data-count-km]').forEach((el) => {
      const isKm = el.hasAttribute('data-count-km');
      const end = +(el.dataset.count || el.dataset.countKm);
      const t0 = performance.now(); const dur = 900;
      const step = (now) => { const k = Math.min(1, (now - t0) / dur); const e = 1 - Math.pow(1 - k, 3); el.textContent = isKm ? num(Math.round(end * e)) : rp(end * e); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  // The floating map button only shows while the list it belongs to is on screen
  let fabIo = null;
  function watchFab() {
    if (fabIo) fabIo.disconnect();
    document.body.classList.remove('fab-on');
    const list = app.querySelector('.split-list');
    if (!list || !('IntersectionObserver' in window)) return;
    fabIo = new IntersectionObserver(([en]) => document.body.classList.toggle('fab-on', en.isIntersecting), { rootMargin: '-30% 0px -20% 0px' });
    fabIo.observe(list);
  }

  function tilt() {
    const card = app.querySelector('[data-tilt]');
    if (!card || still) return;
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5; const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `perspective(900px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg)`;
      card.style.setProperty('--mx', `${(x + 0.5) * 100}%`); card.style.setProperty('--my', `${(y + 0.5) * 100}%`);
    });
    card.addEventListener('pointerleave', () => { card.style.transform = ''; });
  }

  // ---------- Shell ----------
  const TABS = [['', 'overview', { en: 'Home', id: 'Beranda' }], ['jelajah', 'search', { en: 'Explore', id: 'Jelajah' }], ['donasiku', 'donations', { en: 'My donations', id: 'Donasiku' }], ['kabar', 'activity', { en: 'News', id: 'Kabar' }]];
  const route = () => location.hash.replace(/^#\/?/, '').split('?')[0];
  let lastRoute = null;

  function paint() {
    const r = route();
    const page = { '': pageHome, jelajah: pageExplore, donasiku: pageMine, kabar: pageNews, profil: pageProfile }[r] || pageHome;
    mapOnly = null;
    const sameRoute = r === lastRoute; lastRoute = r;
    const y = window.scrollY;
    const qPos = document.activeElement && document.activeElement.matches('[data-q]') ? document.activeElement.selectionStart : null;
    app.innerHTML = `
      <header class="dtop${r === '' ? ' dtop-over' : ''}">
        <div class="dtop-in">
          <a class="brand" href="#/">${ring}intereliJ</a>
          <nav class="dtabs" aria-label="${t('Main', 'Utama')}">${TABS.map(([p, , l]) => `<a href="#/${p}" class="${r === p ? 'is-on' : ''}" ${r === p ? 'aria-current="page"' : ''}>${tx(l)}</a>`).join('')}</nav>
          <div class="top-actions">${window.IJ.langSwitch()}<a class="me-chip${r === 'profil' ? ' is-on' : ''}" href="#/profil" aria-label="${t('Profile', 'Profil')}">${W.profile.name ? esc(window.IJ.initials(W.profile.name)) : icon('user')}</a></div>
        </div>
      </header>
      <main class="dmain${r === '' ? ' dmain-home' : ''}" id="main">${page()}</main>
      <footer class="dfoot">${t('intereliJ prototype on Stellar testnet. Donations and the passkey wallet are simulated in this browser.', 'Prototipe intereliJ di Stellar testnet. Donasi dan dompet passkey disimulasikan di browser ini.')} <a href="start.html">${t('Start page', 'Halaman awal')}</a></footer>
      <nav class="bnav" aria-label="${t('Main', 'Utama')}">${TABS.map(([p, ic, l]) => `<a href="#/${p}" class="${r === p ? 'is-on' : ''}" ${r === p ? 'aria-current="page"' : ''}>${icon(ic)}<span>${tx(l)}</span></a>`).join('')}</nav>`;
    document.title = `${{ '': t('Home', 'Beranda'), jelajah: t('Explore', 'Jelajah'), donasiku: t('My donations', 'Donasiku'), kabar: t('News', 'Kabar'), profil: t('Profile', 'Profil') }[r] || ''} · intereliJ`;
    if (sameRoute) window.scrollTo(0, y); else window.scrollTo(0, 0);
    app.querySelector('.dtop-over')?.classList.toggle('is-scrolled', window.scrollY > 40);
    const mapEl = app.querySelector('[data-map]');
    if (mapEl) { const go = () => mountMap(mapEl, r === ''); window.L ? go() : window.addEventListener('load', go, { once: true }); }
    else if (map) { map.remove(); map = null; }
    mountBridge();
    watchFab();
    reveal();
    if (!sameRoute) countUp();
    tilt();
    if (qPos !== null) { const q = app.querySelector('[data-q]'); q.focus(); q.setSelectionRange(qPos, qPos); }
    document.body.classList.remove('map-open');
  }
  // Animate route changes with the View Transitions API where available
  function render() {
    const changing = route() !== lastRoute;
    if (changing && document.startViewTransition && !still) document.startViewTransition(paint);
    else paint();
  }

  // ---------- Events ----------
  let townIdx = -1;
  function townMatches(q) { q = q.trim().toLowerCase(); return q.length < 2 ? [] : PLACES.filter((p) => `${p.name} ${p.province}`.toLowerCase().includes(q)).slice(0, 6); }
  function drawTowns(input) {
    const list = app.querySelector('[data-town-list]');
    const hits = townMatches(input.value);
    townIdx = hits.length ? 0 : -1;
    list.hidden = input.value.trim().length < 2;
    input.closest('.town-search').setAttribute('aria-expanded', String(!list.hidden));
    list.innerHTML = hits.length ? hits.map((p, i) => `<li role="option" id="tw${i}" aria-selected="${i === 0}"><button type="button" data-pick="${PLACES.indexOf(p)}" tabindex="-1"><b>${esc(p.name)}</b><span>${esc(p.province)}</span></button></li>`).join('') : `<li class="town-none">${t('Not in the list. Tap the map below instead.', 'Tidak ada di daftar. Ketuk peta di bawah saja.')}</li>`;
  }
  app.addEventListener('input', (e) => {
    if (e.target.matches('[data-town]')) drawTowns(e.target);
    if (e.target.matches('[data-q]')) { exploreState.q = e.target.value; paint(); }
  });
  app.addEventListener('keydown', (e) => {
    if (!e.target.matches('[data-town]')) return;
    const items = [...app.querySelectorAll('[data-town-list] [role="option"]')];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (!items.length) return;
      townIdx = (townIdx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items.forEach((li, i) => li.setAttribute('aria-selected', String(i === townIdx)));
      e.target.setAttribute('aria-activedescendant', items[townIdx].id);
    }
    if (e.key === 'Enter' && items[townIdx]) { e.preventDefault(); setTown(PLACES[+items[townIdx].querySelector('[data-pick]').dataset.pick]); }
    if (e.key === 'Escape') { app.querySelector('[data-town-list]').hidden = true; }
  });
  app.addEventListener('change', (e) => {
    if (e.target.matches('[data-living]') && e.target.value) { W.profile.livingIn = e.target.value; saveW(); }
  });
  app.addEventListener('mouseover', (e) => { const c = e.target.closest('[data-hid]'); if (c && !c.contains(e.relatedTarget)) highlight(c.dataset.hid, true); });
  app.addEventListener('mouseout', (e) => { const c = e.target.closest('[data-hid]'); if (c && !c.contains(e.relatedTarget)) highlight(c.dataset.hid, false); });
  app.addEventListener('focusin', (e) => { const c = e.target.closest('[data-hid]'); if (c) highlight(c.dataset.hid, true); });
  app.addEventListener('focusout', (e) => { const c = e.target.closest('[data-hid]'); if (c && !c.contains(e.relatedTarget)) highlight(c.dataset.hid, false); });
  app.addEventListener('click', async (e) => {
    const pk = e.target.closest('[data-pick]'); if (pk) return setTown(PLACES[+pk.dataset.pick]);
    const f = e.target.closest('[data-faith]'); if (f) { exploreState.faith = f.dataset.faith; return paint(); }
    const fl = e.target.closest('[data-follow]');
    if (fl) { const id = fl.dataset.follow; W.follows = W.follows.includes(id) ? W.follows.filter((x) => x !== id) : [...W.follows, id]; saveW(); return toast(W.follows.includes(id) ? t('Following. Its news shows up under News.', 'Diikuti. Kabarnya muncul di Kabar.') : t('Unfollowed.', 'Berhenti mengikuti.')); }
    const g = e.target.closest('[data-give]'); if (g) return give(g.dataset.give);
    if (e.target.closest('[data-create-wallet]')) return ensureWallet();
    if (e.target.closest('[data-map-open]')) { document.body.classList.add('map-open'); setTimeout(fitAll, 60); return; }
    if (e.target.closest('[data-map-close]')) { document.body.classList.remove('map-open'); return; }
    if (e.target.closest('[data-change-living]')) { W.profile.livingIn = ''; return saveW(); }
    if (e.target.closest('[data-add-code]')) {
      return modal({
        title: t('Add a receipt code', 'Tambah kode kuitansi'),
        body: `<label class="lbl" for="ac">${t('Receipt code', 'Kode kuitansi')}</label><input id="ac" class="field mono" placeholder="IJ-7K3F" autocomplete="off" spellcheck="false"><p class="form-err" data-err></p>`,
        actions: [{ label: t('Cancel', 'Batal') }, {
          label: t('Add', 'Tambah'), kind: 'primary', onClick: (close, r) => {
            const code = r.querySelector('#ac').value.trim().toUpperCase();
            const house = S.houseIds().find((id) => S.withHouse(id, () => !!S.findDonation(code)));
            if (!house) { r.querySelector('[data-err]').textContent = t('No donation has this code.', 'Tidak ada donasi dengan kode ini.'); return false; }
            if (W.receipts.some((x) => x.code === code)) { r.querySelector('[data-err]').textContent = t('Already in your list.', 'Sudah ada di daftarmu.'); return false; }
            W.receipts.push({ house, code }); if (!W.follows.includes(house)) W.follows.push(house); saveW();
            toast(t('Added.', 'Ditambahkan.'));
          },
        }],
      });
    }
    const rm = e.target.closest('[data-rm]'); if (rm) { W.receipts = W.receipts.filter((x) => x.code !== rm.dataset.rm); return saveW(); }
    if (e.target.closest('[data-forget]')) {
      return modal({
        title: t('Remove from this device?', 'Hapus dari perangkat ini?'),
        body: `<p class="muted-p">${t('Your wallet, receipt list and profile are removed from this browser. Donations already made stay on the chain and in each house’s records, linked only to their codes.', 'Dompet, daftar kuitansi dan profilmu dihapus dari browser ini. Donasi yang sudah terjadi tetap ada di blockchain dan catatan rumah ibadah, hanya terhubung ke kodenya.')}</p>`,
        actions: [{ label: t('Cancel', 'Batal') }, { label: t('Remove', 'Hapus'), kind: 'danger', onClick: () => { W = blank(); saveW(); location.hash = '#/'; } }],
      });
    }
  });
  app.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-profile]'); if (!f) return;
    e.preventDefault();
    W.profile.name = f.name.value.trim(); W.profile.religion = f.religion.value; W.profile.livingIn = f.livingIn.value;
    saveW(); toast(t('Saved on this device.', 'Tersimpan di perangkat ini.'));
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.town-search')) { const l = app.querySelector('[data-town-list]'); if (l) l.hidden = true; } });
  window.addEventListener('scroll', () => { const h = app.querySelector('.dtop-over'); if (h) h.classList.toggle('is-scrolled', window.scrollY > 40); }, { passive: true });

  window.addEventListener('hashchange', render);
  window.addEventListener('ij:lang', paint);
  S.subscribe(paint);
  window.addEventListener('storage', (e) => { if (e.key === WKEY) { W = loadW(e.newValue); paint(); } });
  render();
})();
