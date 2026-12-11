// Approvals, donations, payouts, objections, activity
(function () {
  const S = window.IJStore;
  const { t, tx, rp, num, usdc, date, dateLong, esc, icon, toast, modal, passkey, thumbs } = window.IJ;
  const D = window.IJD;
  const V = window.IJViews;

  // ---------- Approvals ----------
  function stageItem(p, s) {
    const me = S.me();
    const can = S.canApprove(me, p, s);
    const paused = S.paused(p, s);
    return `
      <li class="aitem">
        <div class="aitem-main">
          <p class="aitem-kind">${t('Stage release', 'Pencairan tahap')} · ${date(s.submittedAt)}</p>
          <h3><a href="#/programs/${p.id}">${esc(tx(p.name))}</a> · ${t('Stage', 'Tahap')} ${D.stageNo(p, s)} · ${esc(tx(s.name))}</h3>
          <p class="aitem-amt mono">${rp(s.amount)}</p>
          <dl class="kv kv-inline">
            <div><dt>${t('Paid to', 'Dibayar ke')}</dt><dd>${esc(s.payee?.name)}</dd></div>
            <div><dt>${t('Requested by', 'Diajukan oleh')}</dt><dd>${D.who(s.submittedBy)}</dd></div>
            <div><dt>${t('Objections', 'Keberatan')}</dt><dd>${S.objectionsOf(p.id, s.id).length} / ${S.threshold(p)}</dd></div>
          </dl>
          ${thumbs(s.requestPhotos, t('Receipt', 'Nota'))}
          ${(s.holds || []).map((h) => `<p class="hold-line">${icon('info')}${D.who(h.by)}: “${esc(h.reason)}”</p>`).join('')}
          ${paused ? `<div class="banner banner-bad">${icon('info')}<p>${t('Paused by objections until the board answers publicly.', 'Ditahan karena keberatan sampai pengurus menjawab secara terbuka.')}</p><button class="btn btn-sm btn-primary" type="button" data-respond="${p.id}/${s.id}">${t('Answer publicly', 'Jawab secara terbuka')}</button></div>` : ''}
          <div class="stage-actions">
            ${can ? `<button class="btn btn-primary" type="button" data-approve="${p.id}/${s.id}">${icon('lock')}<span>${t('Approve with passkey', 'Setujui dengan passkey')}</span></button>
              <button class="btn btn-quiet" type="button" data-hold="${p.id}/${s.id}">${t('Hold and ask', 'Tahan dan tanya')}</button>`
              : s.approvals.some((a) => a.by === me.id) ? `<p class="muted-p">${t('You approved. Waiting for the others.', 'Anda sudah menyetujui. Menunggu pengurus lain.')}</p>` : ''}
          </div>
        </div>
        ${D.signers(p, s, false)}
      </li>`;
  }

  function proposalItem(x) {
    const me = S.me();
    const c = x.config;
    const can = x.status === 'open' && me.can === 'approve' && !x.approvals.some((a) => a.by === me.id);
    const need = S.db.governance.approve;
    return `
      <li class="aitem">
        <div class="aitem-main">
          <p class="aitem-kind">${t('Approval rule change', 'Perubahan aturan persetujuan')} · ${date(x.at)}</p>
          <h3>${esc(tx(D.PRESET_NAMES[c.preset]))} · <span class="mono">${c.approve} ${t('of', 'dari')} ${c.roles ? c.roles.filter((r) => r.can === 'approve').reduce((n, r) => n + r.seats, 0) : S.approvers().length}</span></h3>
          <p class="muted-p">${t('Proposed by', 'Diusulkan oleh')} ${D.who(x.by)}. ${t('Applies to programs created after it takes effect.', 'Berlaku untuk program yang dibuat setelah aturan ini berlaku.')}</p>
          ${c.roles ? `<ul class="chips">${c.roles.map((r) => `<li class="chip">${esc(r.name || '—')} · ${r.seats} · ${r.can === 'approve' ? t('approves', 'menyetujui') : r.can === 'confirm' ? t('confirms', 'mengonfirmasi') : t('watches', 'melihat')}</li>`).join('')}</ul>` : ''}
          <div class="stage-actions">
            ${can ? `<button class="btn btn-primary" type="button" data-approve-prop="${x.id}">${icon('lock')}<span>${t('Approve change', 'Setujui perubahan')}</span></button>` : `<p class="muted-p">${x.approvals.some((a) => a.by === me.id) ? t('You approved this change.', 'Anda sudah menyetujui perubahan ini.') : ''}</p>`}
          </div>
        </div>
        <div class="mini-signers"><p class="lbl">${x.approvals.length} ${t('of', 'dari')} ${need}</p>${x.approvals.map((a) => `<p>${icon('check')}${D.who(a.by)}</p>`).join('')}</div>
      </li>`;
  }

  function branchItem(r) {
    const me = S.me();
    const need = S.branchNeed(r);
    const mine = r.by === me.id;
    const can = S.canApproveBranch(me, r);
    return `
      <li class="aitem">
        <div class="aitem-main">
          <p class="aitem-kind">${t('New branch', 'Cabang baru')} · ${date(r.at)}</p>
          <h3>${esc(r.name)}</h3>
          <p class="muted-p">${esc(r.address)}, ${esc(r.city)}, ${esc(r.province)}</p>
          <dl class="kv kv-inline">
            <div><dt>${t('Requested by', 'Diajukan oleh')}</dt><dd>${D.who(r.by)} · ${t('observer only', 'hanya pengamat')}</dd></div>
            <div><dt>${t('Proposed approvers', 'Usulan penyetuju')}</dt><dd>${r.approvers.map(esc).join(', ')}</dd></div>
            ${r.reason ? `<div><dt>${t('Why', 'Alasan')}</dt><dd>${esc(r.reason)}</dd></div>` : ''}
          </dl>
          <div class="stage-actions">
            ${mine ? `<p class="muted-p">${t('You requested this branch, so you can’t approve it. In the branch you’ll be an observer: you can see everything but hold no keys.', 'Anda yang mengajukan cabang ini, jadi tidak bisa menyetujuinya. Di cabang ini Anda menjadi pengamat: bisa melihat semuanya tapi tidak memegang kunci.')}</p>` : ''}
            ${can ? `<button class="btn btn-primary" type="button" data-approve-branch="${r.id}">${icon('lock')}<span>${t('Approve branch', 'Setujui cabang')}</span></button>
              <button class="btn btn-quiet" type="button" data-decline-branch="${r.id}">${t('Decline', 'Tolak')}</button>` : ''}
          </div>
        </div>
        <div class="mini-signers"><p class="lbl">${r.approvals.length} ${t('of', 'dari')} ${need}</p>${r.approvals.map((a) => `<p>${icon('check')}${D.who(a.by)}</p>`).join('')}</div>
      </li>`;
  }

  V.approvals = {
    title: () => t('Approvals', 'Persetujuan'),
    render(ctx) {
      const me = S.me();
      const tab = ctx.query.get('tab') || 'mine';
      const stages = S.pendingStages();
      const props = S.db.proposals.filter((x) => x.status === 'open');
      const branches = S.db.branchRequests.filter((r) => r.status === 'open');
      const mineStages = stages.filter(({ p, s }) => S.canApprove(me, p, s));
      const mineProps = props.filter((x) => me.can === 'approve' && !x.approvals.some((a) => a.by === me.id));
      const mineBr = branches.filter((r) => S.canApproveBranch(me, r));
      const nMine = mineStages.length + mineProps.length + mineBr.length + S.reportsMissing().filter(({ p }) => S.canRequest(me, p)).length;
      const nOthers = stages.length + props.length + branches.length - nMine;
      const historyTypes = ['submit', 'approve', 'hold', 'payout', 'proposal', 'branch', 'response', 'name'];
      const history = S.db.events.filter((e) => historyTypes.includes(e.type)).sort((a, b) => b.at.localeCompare(a.at));
      let body;
      if (tab === 'history') {
        body = history.length ? `<section class="panel"><ol class="feed">${history.map(D.eventHtml).join('')}</ol></section>` : D.empty(t('No decisions yet', 'Belum ada keputusan'));
      } else {
        const reports = S.reportsMissing().filter(({ p }) => S.canRequest(me, p)).map(({ p, s }) => `
          <li class="aitem"><div class="aitem-main"><p class="aitem-kind">${t('Report needed', 'Laporan dibutuhkan')} · ${date(s.releasedAt)}</p>
            <h3><a href="#/programs/${p.id}">${esc(tx(p.name))}</a> · ${t('Stage', 'Tahap')} ${D.stageNo(p, s)} · ${esc(tx(s.name))}</h3>
            <p class="muted-p">${t('Paid. Post the paid receipt and photos of the result before the next stage can be requested.', 'Sudah cair. Kirim kwitansi lunas dan foto hasilnya sebelum tahap berikutnya bisa diajukan.')}</p>
            <div class="stage-actions"><button class="btn btn-primary" type="button" data-report="${p.id}/${s.id}">${t('Add report', 'Isi laporan')}</button></div></div></li>`);
        const list = tab === 'mine'
          ? [...reports, ...mineStages.map(({ p, s }) => stageItem(p, s)), ...mineProps.map(proposalItem), ...mineBr.map(branchItem)]
          : [...stages.filter(({ p, s }) => !S.canApprove(me, p, s)).map(({ p, s }) => stageItem(p, s)), ...props.filter((x) => !mineProps.includes(x)).map(proposalItem), ...branches.filter((r) => !mineBr.includes(r)).map(branchItem)];
        body = list.length ? `<ol class="alist">${list.join('')}</ol>` : D.empty(
          tab === 'mine' ? t('Nothing waits for you', 'Tidak ada yang menunggu Anda') : t('Nothing waits for the others', 'Tidak ada yang menunggu pengurus lain'),
          tab === 'mine' ? t('When someone requests a release or a change, it shows up here.', 'Saat ada yang mengajukan pencairan atau perubahan, akan muncul di sini.') : '',
        );
      }
      return `
        <div class="page-head"><p class="eyebrow">${t('Approvals', 'Persetujuan')}</p><h1>${t('Decisions that need the board', 'Keputusan yang butuh pengurus')}</h1>
        <p class="lead">${t(`You’re signed in as ${esc(me.name)} (${esc(tx(me.title))}). Switch person at the bottom of the menu to test the other approvals.`, `Anda masuk sebagai ${esc(me.name)} (${esc(tx(me.title))}). Ganti orang di bagian bawah menu untuk mencoba persetujuan lainnya.`)}</p></div>
        <nav class="tabs">
          <a class="tab${tab === 'mine' ? ' is-on' : ''}" href="#/approvals">${t('Waiting for you', 'Menunggu Anda')}<span class="tab-n">${nMine}</span></a>
          <a class="tab${tab === 'others' ? ' is-on' : ''}" href="#/approvals?tab=others">${t('Waiting for others', 'Menunggu pengurus lain')}<span class="tab-n">${nOthers}</span></a>
          <a class="tab${tab === 'history' ? ' is-on' : ''}" href="#/approvals?tab=history">${t('History', 'Riwayat')}</a>
        </nav>
        ${body}`;
    },
    mount(root) {
      D.bindStageActions(root);
      root.addEventListener('click', async (e) => {
        const ap = e.target.closest('[data-approve-prop]');
        if (ap) { await passkey(ap); S.approveProposal(ap.dataset.approveProp); toast(t('Approved.', 'Disetujui.')); }
        const ab = e.target.closest('[data-approve-branch]');
        if (ab) { await passkey(ab); S.approveBranch(ab.dataset.approveBranch); toast(t('Approved.', 'Disetujui.')); }
        const db = e.target.closest('[data-decline-branch]');
        if (db) {
          modal({
            title: t('Decline this branch?', 'Tolak cabang ini?'),
            body: `<label class="lbl" for="dbr">${t('Reason, shown to the board', 'Alasan, tampil untuk pengurus')}</label><textarea id="dbr" class="field area" rows="3"></textarea>`,
            actions: [{ label: t('Cancel', 'Batal') }, { label: t('Decline', 'Tolak'), kind: 'danger', onClick: (c, r) => { S.declineBranch(db.dataset.declineBranch, r.querySelector('#dbr').value.trim()); toast(t('Declined.', 'Ditolak.')); } }],
          });
        }
      });
    },
  };

  // ---------- Donations ----------
  const statusLabel = (x) => {
    const st = S.donationStatus(x);
    const p = S.program(x.program);
    const n = D.stageNo(p, st.stage);
    return st.status === 'paid' ? `<span class="pill pill-released">${t('Paid out', 'Sudah dibayar')}</span><span class="usdc">${t('stage', 'tahap')} ${n}</span>`
      : st.status === 'partly' ? `<span class="pill pill-pending">${t('Partly paid', 'Sebagian dibayar')}</span><span class="usdc">${t('stage', 'tahap')} ${n}</span>`
        : `<span class="pill pill-locked">${t('In escrow', 'Di escrow')}</span><span class="usdc">${t('stage', 'tahap')} ${n}</span>`;
  };

  function filtered(f) {
    const q = (f.q || '').trim().toUpperCase().replace(/^IJ-?/, '');
    return S.db.donations
      .filter((x) => (!q || x.code.replace('IJ-', '').includes(q)) && (!f.program || x.program === f.program) && (!f.city || x.city === f.city))
      .sort((a, b) => b.at.localeCompare(a.at));
  }

  function donationDetail(code) {
    const x = S.findDonation(code);
    if (!x) return;
    const p = S.program(x.program);
    const st = S.donationStatus(x);
    modal({
      title: `${t('Receipt', 'Kuitansi')} <span class="mono">${x.code}</span>`,
      body: `
        <p class="sum-big mono">${rp(x.amount)}</p>
        <p class="muted-p">${usdc(x.usdc)} · ${t('sent from', 'dikirim dari')} ${esc(x.city)} · ${date(x.at, true)}</p>
        <dl class="kv">
          <div><dt>${t('Program', 'Program')}</dt><dd><a href="#/programs/${p.id}" data-close>${esc(tx(p.name))}</a></dd></div>
          <div><dt>${t('Where it is now', 'Posisi dana sekarang')}</dt><dd>${st.status === 'paid' ? t(`Paid out with stage ${D.stageNo(p, st.stage)}, ${esc(tx(st.stage.name))}`, `Sudah dibayar bersama tahap ${D.stageNo(p, st.stage)}, ${esc(tx(st.stage.name))}`) : st.status === 'partly' ? t(`Partly paid out. The rest is in escrow for stage ${D.stageNo(p, st.stage)}`, `Sebagian sudah dibayar. Sisanya di escrow untuk tahap ${D.stageNo(p, st.stage)}`) : t(`In escrow for stage ${D.stageNo(p, st.stage)}, ${esc(tx(st.stage.name))}`, `Di escrow untuk tahap ${D.stageNo(p, st.stage)}, ${esc(tx(st.stage.name))}`)}</dd></div>
          <div><dt>${t('Donor', 'Donatur')}</dt><dd>${t('Not stored. Only the donor holds this code.', 'Tidak disimpan. Hanya donatur yang memegang kode ini.')}</dd></div>
          <div><dt>Stellar</dt><dd class="mono">tx ${x.code.slice(3).toLowerCase()}…${(x.amount % 9973).toString(16)}</dd></div>
        </dl>`,
    });
  }

  V.donations = {
    title: () => t('Donations', 'Donasi'),
    render(ctx) {
      const f = { q: ctx.query.get('q') || '', program: ctx.query.get('program') || '', city: ctx.query.get('city') || '' };
      const all = S.db.donations;
      const cities = [...new Set(all.map((x) => x.city))].sort();
      const total = all.reduce((n, x) => n + x.amount, 0);
      return `
        <div class="page-head row"><div><p class="eyebrow">${t('Donations', 'Donasi')}</p><h1>${t('Every donation, by receipt code', 'Semua donasi, menurut kode kuitansi')}</h1>
          <p class="lead">${t('Donor names are never stored. A donor checks their own gift with the code on their receipt.', 'Nama donatur tidak pernah disimpan. Donatur mengecek donasinya sendiri dengan kode di kuitansinya.')}</p></div>
          <button class="btn btn-quiet" type="button" data-csv>${icon(S.limits().csv ? 'download' : 'lock')}${t('Export CSV', 'Unduh CSV')}${S.limits().csv ? '' : ' <span class="tag tag-premium">Premium</span>'}</button></div>
        <section class="figures">
          <div class="figure"><p class="fig-label">${t('Donations', 'Donasi')}</p><p class="fig-value mono">${num(all.length)}</p></div>
          <div class="figure"><p class="fig-label">${t('Total', 'Total')}</p><p class="fig-value mono">${rp(total)}</p></div>
          <div class="figure"><p class="fig-label">${t('Average', 'Rata-rata')}</p><p class="fig-value mono">${rp(total / (all.length || 1))}</p></div>
          <div class="figure"><p class="fig-label">${t('Cities', 'Kota')}</p><p class="fig-value mono">${cities.length}</p></div>
        </section>
        <section class="panel">
          <div class="filters" data-filters>
            <label class="search search-inline">${icon('search')}<span class="sr">${t('Receipt code', 'Kode kuitansi')}</span><input type="search" data-f="q" value="${esc(f.q)}" placeholder="${t('Receipt code', 'Kode kuitansi')}" spellcheck="false" autocomplete="off"></label>
            <label class="sr" for="f-prog">${t('Program', 'Program')}</label>
            <select id="f-prog" class="field select" data-f="program"><option value="">${t('All programs', 'Semua program')}</option>${S.db.programs.filter((p) => p.status !== 'draft').map((p) => `<option value="${p.id}"${f.program === p.id ? ' selected' : ''}>${esc(tx(p.name))}</option>`).join('')}</select>
            <label class="sr" for="f-city">${t('City', 'Kota')}</label>
            <select id="f-city" class="field select" data-f="city"><option value="">${t('All cities', 'Semua kota')}</option>${cities.map((c) => `<option${f.city === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select>
            <p class="filter-n" data-n></p>
          </div>
          <div class="table-wrap"><table class="table table-click">
            <thead><tr><th>${t('Receipt', 'Kuitansi')}</th><th>${t('Program', 'Program')}</th><th class="hide-sm">${t('Shown as', 'Tampil sebagai')}</th><th class="hide-sm">${t('Sent from', 'Dikirim dari')}</th><th class="num">${t('Amount', 'Jumlah')}</th><th class="hide-sm">${t('Status', 'Status')}</th><th class="num">${t('Date', 'Tanggal')}</th></tr></thead>
            <tbody data-rows></tbody>
          </table></div>
        </section>`;
    },
    mount(root, ctx) {
      const f = { q: ctx.query.get('q') || '', program: ctx.query.get('program') || '', city: ctx.query.get('city') || '' };
      const rows = root.querySelector('[data-rows]');
      const draw = () => {
        const list = filtered(f);
        root.querySelector('[data-n]').textContent = `${list.length} ${t('shown', 'ditampilkan')}`;
        rows.innerHTML = list.length ? list.map((x) => {
          const p = S.program(x.program);
          return `<tr tabindex="0" data-code="${x.code}">
            <td class="mono">${x.code}</td><td>${esc(tx(p.name))}</td><td class="hide-sm">${x.display ? esc(x.display) : `<span class="subtle">${t('Anonymous', 'Anonim')}</span>`}</td><td class="hide-sm">${esc(x.city)}</td>
            <td class="num"><span class="mono">${rp(x.amount)}</span><span class="usdc mono">${usdc(x.usdc)}</span></td>
            <td class="hide-sm">${statusLabel(x)}</td><td class="num subtle">${date(x.at)}</td></tr>`;
        }).join('') : `<tr><td colspan="7" class="empty-cell">${t('No donation matches. Codes look like IJ-7K3F.', 'Tidak ada donasi yang cocok. Kode berbentuk seperti IJ-7K3F.')}</td></tr>`;
        const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
        history.replaceState(null, '', '#/donations' + (qs ? '?' + qs : ''));
        if (f.q && list.length === 1 && /^IJ-?\w{4}$/i.test(f.q.trim())) donationDetail(list[0].code);
      };
      draw();
      root.querySelector('[data-filters]').addEventListener('input', (e) => { const k = e.target.dataset.f; if (k) { f[k] = e.target.value; draw(); } });
      rows.addEventListener('click', (e) => { const tr = e.target.closest('[data-code]'); if (tr) donationDetail(tr.dataset.code); });
      rows.addEventListener('keydown', (e) => { const tr = e.target.closest('[data-code]'); if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); donationDetail(tr.dataset.code); } });
      root.querySelector('[data-csv]').addEventListener('click', () => {
        if (!S.limits().csv) {
          return modal({
            title: t('CSV export is a Premium feature', 'Unduh CSV adalah fitur Premium'),
            body: `<p class="muted-p">${t('On the free plan you can see and search every donation here. Premium adds CSV export for bookkeeping. It never adds donor names: those stay hidden unless a donor chose to show one.', 'Di paket gratis Anda tetap bisa melihat dan mencari semua donasi di sini. Premium menambah unduhan CSV untuk pembukuan. Premium tidak pernah membuka nama donatur: nama tetap tersembunyi kecuali donatur sendiri memilih menampilkannya.')}</p>`,
            actions: [{ label: t('Not now', 'Nanti saja') }, { label: t('See plans', 'Lihat paket'), kind: 'primary', onClick: () => { location.hash = '#/plan'; } }],
          });
        }
        const list = filtered(f);
        const head = ['receipt', 'program', 'shown_as', 'city', 'amount_idr', 'amount_usdc', 'date', 'status'];
        const lines = list.map((x) => [x.code, tx(S.program(x.program).name), x.display || 'Anonim', x.city, x.amount, x.usdc, x.at, S.donationStatus(x).status].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
        const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `interelij-donations-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(a.href);
        toast(t(`${list.length} donations exported.`, `${list.length} donasi diunduh.`));
      });
    },
  };

  // ---------- Payouts ----------
  V.payouts = {
    title: () => t('Payouts', 'Pencairan'),
    render() {
      const paid = [];
      const next = [];
      S.db.programs.forEach((p) => p.stages.forEach((s) => {
        const st = S.stageState(p, s);
        if (st === 'released') paid.push({ p, s });
        else if (st === 'pending' || st === 'ready') next.push({ p, s, st });
      }));
      paid.sort((a, b) => b.s.releasedAt.localeCompare(a.s.releasedAt));
      const total = paid.reduce((n, x) => n + x.s.amount, 0);
      const payees = new Set(paid.map((x) => x.s.payee?.name)).size;
      const type = (k) => ({ store: t('Store', 'Toko'), contractor: t('Contractor', 'Kontraktor'), worker: t('Worker', 'Pekerja') }[k] || '');
      return `
        <div class="page-head"><p class="eyebrow">${t('Payouts', 'Pencairan')}</p><h1>${t('Where the rupiah went', 'Ke mana rupiah dibayarkan')}</h1>
          <p class="lead">${t('Gaian converts the USDC and pays the store’s or worker’s QRIS directly. The board never holds the money.', 'Gaian mengubah USDC dan membayar langsung ke QRIS toko atau pekerja. Pengurus tidak pernah memegang uangnya.')}</p></div>
        <section class="figures figures-3">
          <div class="figure"><p class="fig-label">${t('Paid out', 'Sudah dibayar')}</p><p class="fig-value mono">${rp(total)}</p></div>
          <div class="figure"><p class="fig-label">${t('Payouts', 'Pencairan')}</p><p class="fig-value mono">${paid.length}</p></div>
          <div class="figure"><p class="fig-label">${t('Payees', 'Penerima')}</p><p class="fig-value mono">${payees}</p></div>
        </section>
        <section class="panel">
          <header class="panel-head"><div><h2>${t('Paid', 'Sudah dibayar')}</h2></div></header>
          ${paid.length ? `<div class="table-wrap"><table class="table">
            <thead><tr><th>${t('Date', 'Tanggal')}</th><th>${t('Program · stage', 'Program · tahap')}</th><th>${t('Paid to', 'Dibayar ke')}</th><th class="num">${t('Amount', 'Jumlah')}</th><th class="hide-sm">${t('Approved by', 'Disetujui oleh')}</th><th class="hide-sm">${t('Proof', 'Bukti')}</th><th>${t('Report', 'Laporan')}</th></tr></thead>
            <tbody>${paid.map(({ p, s }) => `<tr>
              <td class="subtle">${date(s.releasedAt, true)}</td>
              <td><a href="#/programs/${p.id}">${esc(tx(p.name))}</a><span class="usdc">${t('Stage', 'Tahap')} ${D.stageNo(p, s)} · ${esc(tx(s.name))}</span></td>
              <td>${esc(s.payee?.name)}<span class="usdc">${type(s.payee?.type)} · QRIS ${esc(s.payee?.nmid)}</span></td>
              <td class="num mono">${rp(s.amount)}</td>
              <td class="hide-sm">${s.approvals.map((a) => D.who(a.by)).join('<br>')}</td>
              <td class="hide-sm"><span class="mono">tx ${s.tx}</span><span class="usdc">${esc(s.receipt)}</span></td>
              <td>${s.report ? `<span class="pill pill-released">${t('Posted', 'Ada')}</span>` : `<a class="pill pill-bad" href="#/programs/${p.id}">${t('Missing', 'Belum ada')}</a>`}</td>
            </tr>`).join('')}</tbody></table></div>` : `<p class="muted-p">${t('Nothing has been paid yet.', 'Belum ada yang dibayar.')}</p>`}
        </section>
        <section class="panel">
          <header class="panel-head"><div><h2>${t('Coming up', 'Berikutnya')}</h2><p class="panel-sub">${t('Stages waiting for approval or ready to request', 'Tahap yang menunggu persetujuan atau siap diajukan')}</p></div></header>
          ${next.length ? `<ul class="next-list">${next.map(({ p, s, st }) => `
            <li><a href="#/programs/${p.id}"><span>${esc(tx(p.name))} · ${t('Stage', 'Tahap')} ${D.stageNo(p, s)} · ${esc(tx(s.name))}<span class="usdc">${D.stateNote(p, s)}</span></span><span class="mono">${rp(s.amount)}</span>${D.pill(st)}</a></li>`).join('')}</ul>`
            : `<p class="muted-p">${t('Nothing is waiting.', 'Tidak ada yang menunggu.')}</p>`}
        </section>`;
    },
  };

  // ---------- Objections ----------
  V.objections = {
    title: () => t('Objections', 'Keberatan'),
    render() {
      const open = S.pendingStages();
      const past = [];
      S.db.programs.forEach((p) => p.stages.forEach((s) => { if (s.status === 'released' && S.objectionsOf(p.id, s.id).length) past.push({ p, s }); }));
      const card = ({ p, s }, live) => {
        const list = S.objectionsOf(p.id, s.id);
        const n = list.length; const th = S.threshold(p); const all = S.donors(p);
        const paused = S.paused(p, s);
        const status = !live ? D.pill('released') : paused ? D.pill('paused') : (s.responses || []).length && n >= th ? `<span class="pill pill-pending">${t('Answered', 'Sudah dijawab')}</span>` : `<span class="pill pill-locked">${t('Below review', 'Di bawah batas')}</span>`;
        return `
          <section class="panel">
            <header class="panel-head"><div><h2>${D.stageRef(p, s)}</h2><p class="panel-sub">${rp(s.amount)} · ${esc(s.payee?.name || '')}</p></div>${status}</header>
            <div class="obj-meter" role="img" aria-label="${n} / ${th}">
              <span class="obj-fill" style="width:${Math.min(100, (n / (all || 1)) * 100)}%"></span>
              <span class="obj-mark" style="left:${(th / (all || 1)) * 100}%"><span>${t('Review at', 'Ditinjau di')} ${th}</span></span>
            </div>
            <p class="obj-count"><span class="mono">${n}</span> ${t('of', 'dari')} ${all} ${t('donors objected', 'donatur keberatan')}</p>
            ${list.length ? `<ul class="obj-list">${list.map((o) => `<li><span class="mono">${o.nullifier}</span><span class="subtle">${date(o.at, true)} · ${t('ZK proof verified', 'bukti ZK terverifikasi')}</span></li>`).join('')}</ul>` : ''}
            ${(s.responses || []).map((r) => `<blockquote class="answer"><p>“${esc(r.text)}”</p><cite>${D.who(r.by)} · ${date(r.at, true)}</cite></blockquote>`).join('')}
            ${live && S.me().can === 'approve' ? `<div class="stage-actions"><button class="btn ${paused ? 'btn-primary' : 'btn-quiet'}" type="button" data-respond="${p.id}/${s.id}">${paused ? t('Answer publicly', 'Jawab secara terbuka') : t('Post a public note', 'Kirim catatan publik')}</button></div>` : ''}
          </section>`;
      };
      return `
        <div class="page-head"><p class="eyebrow">${t('Objections', 'Keberatan')}</p><h1>${t('What donors object to', 'Yang dikeberatkan donatur')}</h1>
          <p class="lead">${t('You see the count, never who.', 'Anda melihat jumlahnya, tidak pernah siapa orangnya.')}</p></div>
        <section class="panel explain">
          <ol class="explain-steps">
            <li><b>${t('One per donor per stage', 'Satu per donatur per tahap')}</b><span>${t('A nullifier stops the same receipt from objecting twice.', 'Nullifier mencegah kuitansi yang sama mengajukan keberatan dua kali.')}</span></li>
            <li><b>${t('Proved in the browser', 'Dibuktikan di browser')}</b><span>${t('The donor’s device makes a ZK proof; a Soroban contract checks it. The receipt code is never sent.', 'Perangkat donatur membuat bukti ZK; kontrak Soroban memeriksanya. Kode kuitansi tidak pernah dikirim.')}</span></li>
            <li><b>${t('A third pauses the stage', 'Sepertiga menahan tahap')}</b><span>${t('Approvals stop until the board posts a public answer.', 'Persetujuan berhenti sampai pengurus mengirim jawaban publik.')}</span></li>
          </ol>
          <p class="hint">${t('With few donors, anonymity is thin: with five donors, one objection narrows it to five people.', 'Dengan sedikit donatur, anonimitas masih tipis: dengan lima donatur, satu keberatan mempersempit ke lima orang.')}</p>
        </section>
        <h2 class="section-h">${t('Open stages', 'Tahap yang berjalan')}</h2>
        ${open.length ? open.map((x) => card(x, true)).join('') : D.empty(t('No stage is waiting for approval', 'Tidak ada tahap yang menunggu persetujuan'), t('Donors can only object to a stage while it waits for approval.', 'Donatur hanya bisa keberatan saat tahap menunggu persetujuan.'))}
        ${past.length ? `<h2 class="section-h">${t('Past stages', 'Tahap sebelumnya')}</h2>${past.map((x) => card(x, false)).join('')}` : ''}`;
    },
    mount(root) { D.bindStageActions(root); },
  };

  // ---------- Plan ----------
  V.plan = {
    title: () => t('Plan', 'Paket'),
    render() {
      const me = S.me(); const cur = S.plan(); const can = S.canEditProfile(me);
      const L = S.LIMITS;
      const row = (label, free, prem) => `<tr><td>${label}</td><td>${free}</td><td>${prem}</td></tr>`;
      const yes = icon('check', 'inline-ic'); const no = '—';
      const activeCommittees = S.db.committees.filter((c) => c.status !== 'ended').length;
      return `
        <div class="page-head"><p class="eyebrow">${t('Plan', 'Paket')}</p><h1>${t('Free covers the essentials. Premium adds tools.', 'Gratis sudah mencakup yang penting. Premium menambah alat.')}</h1>
          <p class="lead">${t('Escrow, approvals, reports and the public page are free for every house of worship. No plan ever reveals donor names: a name only appears when the donor chose to show it.', 'Escrow, persetujuan, laporan dan halaman publik gratis untuk semua rumah ibadah. Tidak ada paket yang membuka nama donatur: nama hanya tampil kalau donatur sendiri memilih menampilkannya.')}</p></div>
        <div class="banner">${icon('info')}<p>${t('Prototype: switching plans is simulated. No payment is taken and no price is set yet.', 'Prototipe: ganti paket hanya simulasi. Tidak ada pembayaran dan harga belum ditentukan.')}</p></div>
        <section class="plans">
          <div class="plan-card${cur === 'free' ? ' is-on' : ''}">
            <p class="eyebrow">${t('Free', 'Gratis')}</p><p class="plan-price">Rp0</p>
            <p class="muted-p">${t('Everything a house of worship needs to raise and release funds openly.', 'Semua yang dibutuhkan rumah ibadah untuk menggalang dan mencairkan dana secara terbuka.')}</p>
            ${cur === 'free' ? `<span class="pill pill-released">${t('Current plan', 'Paket sekarang')}</span>` : can ? `<button class="btn btn-quiet" type="button" data-plan="free">${t('Switch to Free', 'Pindah ke Gratis')}</button>` : ''}
          </div>
          <div class="plan-card plan-premium${cur === 'premium' ? ' is-on' : ''}">
            <p class="eyebrow">Premium</p><p class="plan-price">${t('Price to be set', 'Harga belum ditentukan')}</p>
            <p class="muted-p">${t('For busier houses: more committees at once, a bigger gallery and exports for the treasurer.', 'Untuk rumah ibadah yang lebih sibuk: lebih banyak panitia sekaligus, galeri lebih besar dan unduhan untuk bendahara.')}</p>
            ${cur === 'premium' ? `<span class="pill pill-released">${t('Current plan', 'Paket sekarang')}</span>` : can ? `<button class="btn btn-primary" type="button" data-plan="premium">${icon('plan')}${t('Try Premium (simulated)', 'Coba Premium (simulasi)')}</button>` : ''}
          </div>
        </section>
        ${can ? '' : `<p class="muted-p">${t('Only the chair or the secretary can change the plan.', 'Hanya ketua atau sekretaris yang bisa mengganti paket.')}</p>`}
        <section class="panel">
          <div class="table-wrap"><table class="table plan-table">
            <thead><tr><th></th><th>${t('Free', 'Gratis')}</th><th>Premium</th></tr></thead>
            <tbody>
              ${row(t('Escrow per stage, approvals, reports, objections', 'Escrow per tahap, persetujuan, laporan, keberatan'), yes, yes)}
              ${row(t('Public page with map and globe', 'Halaman publik dengan peta dan globe'), yes, yes)}
              ${row(t('Donors may choose to show their name', 'Donatur boleh memilih menampilkan nama'), yes, yes)}
              ${row(t('Active event committees at once', 'Panitia acara aktif sekaligus'), `${L.free.committees}`, `${L.premium.committees}`)}
              ${row(t('Gallery photos', 'Foto galeri'), `${L.free.gallery}`, `${L.premium.gallery}`)}
              ${row(t('CSV export of donations', 'Unduh CSV donasi'), no, yes)}
              ${row(t('See donor names that weren’t shown', 'Melihat nama donatur yang tidak ditampilkan'), no, no)}
            </tbody></table></div>
          <p class="hint">${t(`Now: ${activeCommittees} active committee(s), ${S.db.house.gallery.length} gallery photo(s).`, `Sekarang: ${activeCommittees} panitia aktif, ${S.db.house.gallery.length} foto galeri.`)}</p>
        </section>`;
    },
    mount(root) {
      root.addEventListener('click', (e) => {
        const b = e.target.closest('[data-plan]');
        if (!b) return;
        if (b.dataset.plan === 'free') {
          const over = S.db.house.gallery.length > S.LIMITS.free.gallery || S.db.committees.filter((c) => c.status !== 'ended').length > S.LIMITS.free.committees;
          return modal({
            title: t('Go back to Free?', 'Kembali ke Gratis?'),
            body: `<p class="muted-p">${over ? t('Nothing is deleted: extra photos and committees stay, but you can’t add more until you are under the free limits.', 'Tidak ada yang dihapus: foto dan panitia yang lebih tetap ada, tapi Anda tidak bisa menambah lagi sampai di bawah batas gratis.') : t('CSV export turns off. Everything else stays.', 'Unduh CSV dimatikan. Yang lain tetap.')}</p>`,
            actions: [{ label: t('Cancel', 'Batal') }, { label: t('Switch', 'Pindah'), kind: 'primary', onClick: () => { S.setPlan('free'); toast(t('Back on the free plan.', 'Kembali ke paket gratis.')); } }],
          });
        }
        S.setPlan('premium');
        toast(t('Premium is on (simulated).', 'Premium aktif (simulasi).'));
      });
    },
  };

  // ---------- Activity ----------
  const GROUPS = {
    all: null,
    money: ['donation', 'payout'],
    decisions: ['submit', 'approve', 'hold', 'proposal', 'branch', 'name'],
    objections: ['objection', 'response'],
    house: ['profile', 'program', 'name', 'branch'],
  };
  V.activity = {
    title: () => t('Activity log', 'Riwayat'),
    render(ctx) {
      const g = ctx.query.get('show') || 'all';
      const list = S.db.events.filter((e) => !GROUPS[g] || GROUPS[g].includes(e.type)).sort((a, b) => b.at.localeCompare(a.at));
      const byDay = [];
      list.forEach((e) => {
        const k = e.at.slice(0, 10);
        if (!byDay.length || byDay[byDay.length - 1].k !== k) byDay.push({ k, items: [] });
        byDay[byDay.length - 1].items.push(e);
      });
      const labels = { all: t('Everything', 'Semua'), money: t('Money in and out', 'Uang masuk dan keluar'), decisions: t('Board decisions', 'Keputusan pengurus'), objections: t('Objections', 'Keberatan'), house: t('Programs and profile', 'Program dan profil') };
      return `
        <div class="page-head"><p class="eyebrow">${t('Activity log', 'Riwayat')}</p><h1>${t('Everything that happened, in order', 'Semua yang terjadi, berurutan')}</h1>
          <p class="lead">${t('Money movements are also recorded on Stellar testnet, so anyone can check them.', 'Pergerakan uang juga tercatat di Stellar testnet, jadi siapa pun bisa mengeceknya.')}</p></div>
        <nav class="tabs">${Object.keys(GROUPS).map((k) => `<a class="tab${k === g ? ' is-on' : ''}" href="#/activity${k === 'all' ? '' : '?show=' + k}">${labels[k]}</a>`).join('')}</nav>
        ${byDay.length ? byDay.map((d) => `
          <section class="day"><h2 class="day-h">${dateLong(d.k + 'T12:00')}</h2><ol class="feed">${d.items.map(D.eventHtml).join('')}</ol></section>`).join('') : D.empty(t('Nothing here yet', 'Belum ada apa-apa'))}`;
    },
  };
})();
