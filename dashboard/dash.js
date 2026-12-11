// Dashboard shell, router and shared pieces. Views live in views-*.js and register on window.IJViews.
(function () {
  const S = window.IJStore;
  const { t, tx, rp, date, esc, icon, ring, toast, modal, passkey, avatar, thumbs, photoPicker, pickerHtml } = window.IJ;
  window.IJViews = window.IJViews || {};

  // ---------- Shared helpers ----------
  const stageNo = (p, s) => p.stages.indexOf(s) + 1;
  const stageRef = (p, s) => `${esc(tx(p.name))} · ${t('stage', 'tahap')} ${stageNo(p, s)}`;
  const who = (id) => { const m = S.member(id); return m ? esc(m.name) : t('Someone', 'Seseorang'); };

  const PRESET_NAMES = {
    collective: { en: 'Collective trust', id: 'Amanah kolektif' },
    split: { en: 'Separate collecting from distributing', id: 'Pengumpul dan penyalur dipisah' },
    council: { en: 'Council approval', id: 'Persetujuan majelis' },
    clergy: { en: 'Clergy without keys', id: 'Pemuka agama tanpa kunci' },
  };

  function pill(state) {
    const map = {
      released: ['pill-released', t('Released', 'Cair')],
      pending: ['pill-pending', t('Pending', 'Menunggu')],
      ready: ['pill-ready', t('Ready to request', 'Siap diajukan')],
      'locked-funds': ['pill-locked', t('Locked', 'Terkunci')],
      'locked-order': ['pill-locked', t('Locked', 'Terkunci')],
      'locked-draft': ['pill-locked', t('Draft', 'Draf')],
      'locked-report': ['pill-bad', t('Report needed first', 'Perlu laporan dulu')],
      'report-missing': ['pill-bad', t('Report missing', 'Laporan belum ada')],
      paused: ['pill-bad', t('Paused', 'Ditahan')],
      open: ['pill-pending', t('Raising', 'Menggalang')],
      draft: ['pill-locked', t('Draft', 'Draf')],
      done: ['pill-released', t('Completed', 'Selesai')],
      funded: ['pill-released', t('Fully funded', 'Dana penuh')],
    };
    const [cls, label] = map[state] || ['pill-locked', state];
    return `<span class="pill ${cls}">${label}</span>`;
  }

  const programPill = (p) => p.status === 'open' && S.raised(p) >= S.target(p) ? pill('funded') : pill(p.status);

  function stateNote(p, s) {
    const st = S.stageState(p, s);
    if (st === 'released') return s.report ? `${t('Released', 'Cair')} ${date(s.releasedAt)} · ${t('reported', 'dilaporkan')}` : t('Paid · report missing', 'Cair · laporan belum ada');
    if (st === 'pending') return S.paused(p, s) ? t('Paused by objections', 'Ditahan karena keberatan') : `${s.approvals.length}/${p.rule.approve} ${t('approvals', 'persetujuan')}`;
    if (st === 'ready') return t('Funded, not requested yet', 'Dana cukup, belum diajukan');
    if (st === 'locked-order') return `${t('After stage', 'Setelah tahap')} ${stageNo(p, s) - 1}`;
    if (st === 'locked-report') return `${t('Waiting for the report on stage', 'Menunggu laporan tahap')} ${stageNo(p, s) - 1}`;
    if (st === 'locked-funds') return `${rp(S.fundsMissing(p, s))} ${t('still needed', 'lagi')}`;
    return t('Program not published', 'Program belum diterbitkan');
  }

  function track(p) {
    const total = S.target(p) || 1;
    const segs = p.stages.map((s) => {
      const st = S.stageState(p, s);
      const cls = st === 'released' ? 'seg-released' : st === 'pending' ? 'seg-pending' : st === 'ready' ? 'seg-ready' : 'seg-locked';
      return `<span class="seg ${cls}" style="--w:${((s.amount / total) * 100).toFixed(2)}" title="${esc(tx(s.name))}"></span>`;
    }).join('');
    return `<div class="track" role="img" aria-label="${p.stages.map((s) => `${esc(tx(s.name))}: ${stateNote(p, s)}`).join('; ')}">${segs}</div>`;
  }

  function signers(p, s, dark) {
    const need = p.rule.approve;
    const me = S.me();
    const rows = S.approversFor(p).map((m) => {
      const a = s.approvals.find((x) => x.by === m.id);
      const hold = (s.holds || []).filter((h) => h.by === m.id).pop();
      let meta, cls = '';
      if (a) { meta = `${t('Approved', 'Disetujui')} · ${date(a.at, true)}`; cls = 'is-done'; }
      else if (s.status === 'released') { meta = t('Not needed', 'Tidak perlu'); cls = 'is-optional'; }
      else if (hold) { meta = `${t('Holding', 'Menahan')} · ${esc(hold.reason)}`; cls = 'is-hold'; }
      else if (s.approvals.length >= need - 1 && m.id !== me.id && S.canApprove(me, p, s)) { meta = t('Not needed if you approve', 'Tidak perlu jika Anda setujui'); cls = 'is-optional'; }
      else meta = t('Waiting', 'Menunggu');
      if (m.id === me.id && !a) cls += ' is-you';
      return `
        <li class="signer ${cls}">
          <span class="sig-mark" aria-hidden="true">${icon('check')}</span>
          <span class="sig-text">
            <span class="sig-role">${esc(tx(m.title))}${m.id === me.id ? ` <em>${t('you', 'Anda')}</em>` : ''}</span>
            <span class="sig-meta">${esc(m.name)} · ${meta}</span>
          </span>
        </li>`;
    }).join('');
    return `<ol class="signers${dark ? '' : ' signers-light'}" aria-label="${t('Approvals', 'Persetujuan')}">${rows}<li class="sig-rule">${need} ${t('of', 'dari')} ${S.approversFor(p).length} ${t('required', 'dibutuhkan')}${S.activeCommittee(p) ? ` · ${t('event committee', 'panitia acara')}` : ''}</li></ol>`;
  }

  async function approveFlow(pid, sid, btn) {
    await passkey(btn);
    const r = S.approveStage(pid, sid);
    if (!r.ok) return toast(t('This stage can’t be approved by you right now.', 'Tahap ini belum bisa Anda setujui.'), 'bad');
    const p = S.program(pid);
    toast(r.released
      ? t(`Released. ${rp(r.stage.amount)} paid to ${r.stage.payee ? r.stage.payee.name : 'the payee'} via Gaian.`, `Cair. ${rp(r.stage.amount)} dibayar ke ${r.stage.payee ? r.stage.payee.name : 'penerima'} lewat Gaian.`)
      : t(`Approved. ${p.rule.approve - r.stage.approvals.length} more needed.`, `Disetujui. Perlu ${p.rule.approve - r.stage.approvals.length} persetujuan lagi.`));
  }

  function holdFlow(pid, sid) {
    const p = S.program(pid); const s = p.stages.find((x) => x.id === sid);
    modal({
      title: t('Hold and ask a question', 'Tahan dan ajukan pertanyaan'),
      body: `
        <p class="muted-p">${t('Your question is shown to the board next to', 'Pertanyaan Anda tampil untuk pengurus di')} <b>${stageRef(p, s)}</b>. ${t('Holding doesn’t cancel the request. The stage still releases if enough others approve.', 'Menahan tidak membatalkan pengajuan. Tahap tetap cair jika cukup pengurus lain menyetujui.')}</p>
        <label class="lbl" for="hold-why">${t('What do you want to check?', 'Apa yang ingin Anda cek?')}</label>
        <textarea id="hold-why" class="field area" rows="3" maxlength="240" placeholder="${t('e.g. The receipt shows 3 builders, the agreement said 4.', 'mis. Nota menulis 3 tukang, kesepakatannya 4.')}"></textarea>`,
      actions: [
        { label: t('Cancel', 'Batal') },
        {
          label: t('Hold', 'Tahan'), kind: 'primary', onClick: (close, root) => {
            const v = root.querySelector('#hold-why').value.trim();
            if (!v) { root.querySelector('#hold-why').focus(); return false; }
            S.holdStage(pid, sid, v);
            toast(t('Held. The board can see your question.', 'Ditahan. Pengurus bisa melihat pertanyaan Anda.'));
          },
        },
      ],
    });
  }

  function requestFlow(pid, sid) {
    const p = S.program(pid); const s = p.stages.find((x) => x.id === sid);
    modal({
      title: `${t('Request release', 'Ajukan pencairan')} · ${esc(tx(s.name))}`,
      body: `
        <p class="muted-p">${rp(s.amount)} ${t('will be paid straight to the payee’s QRIS once', 'akan dibayar langsung ke QRIS penerima setelah')} ${p.rule.approve} ${t('board members approve.', 'pengurus menyetujui.')}</p>
        <div class="form-grid">
          <div class="span-2"><label class="lbl" for="rq-name">${t('Paid to', 'Dibayar ke')}</label>
            <input id="rq-name" class="field" placeholder="${t('e.g. Toko Bangunan Maju', 'mis. Toko Bangunan Maju')}" autocomplete="off"></div>
          <div><label class="lbl" for="rq-type">${t('Payee type', 'Jenis penerima')}</label>
            <select id="rq-type" class="field select">
              <option value="store">${t('Store', 'Toko')}</option>
              <option value="contractor">${t('Contractor', 'Kontraktor')}</option>
              <option value="worker">${t('Worker', 'Pekerja')}</option>
            </select></div>
          <div><label class="lbl" for="rq-nmid">${t('QRIS merchant ID (NMID)', 'ID merchant QRIS (NMID)')}</label>
            <input id="rq-nmid" class="field mono" placeholder="ID1024…" autocomplete="off"></div>
          <div class="span-2">${pickerHtml('rq-photos', t('Photo of the receipt or quote (required)', 'Foto nota atau penawaran (wajib)'), t('Take a clear photo of the whole page. Donors see it on the public page.', 'Foto seluruh halaman dengan jelas. Donatur melihatnya di halaman publik.'))}</div>
          <div class="span-2"><label class="lbl" for="rq-note">${t('Note for the board (optional)', 'Catatan untuk pengurus (opsional)')}</label>
            <textarea id="rq-note" class="field area" rows="2" maxlength="240"></textarea></div>
        </div>`,
      onMount(root) { root.__pp = photoPicker(root, '#rq-photos', 4); },
      actions: [
        { label: t('Cancel', 'Batal') },
        {
          label: t('Send to the board', 'Kirim ke pengurus'), kind: 'primary', onClick: (close, root) => {
            const name = root.querySelector('#rq-name').value.trim();
            const photos = root.__pp.get();
            if (!name) { root.querySelector('#rq-name').focus(); toast(t('Add who gets paid.', 'Isi siapa penerimanya.'), 'bad'); return false; }
            if (!photos.length) { toast(t('Add a photo of the receipt or quote.', 'Tambahkan foto nota atau penawaran.'), 'bad'); return false; }
            const ok = S.submitStage(pid, sid, {
              payee: { name, type: root.querySelector('#rq-type').value, nmid: root.querySelector('#rq-nmid').value.trim() || '—' },
              receipt: t(`${photos.length} receipt photo${photos.length > 1 ? 's' : ''}`, `${photos.length} foto nota`), photos, note: root.querySelector('#rq-note').value.trim(),
            });
            if (!ok) { toast(t('This stage can’t be requested right now.', 'Tahap ini belum bisa diajukan.'), 'bad'); return false; }
            toast(t('Sent. The board can approve it now.', 'Terkirim. Pengurus sudah bisa menyetujui.'));
          },
        },
      ],
    });
  }

  function reportFlow(pid, sid) {
    const p = S.program(pid); const s = p.stages.find((x) => x.id === sid);
    modal({
      wide: true,
      title: `${t('Report', 'Laporan')} · ${stageRef(p, s)}`,
      body: `
        <p class="muted-p">${rp(s.amount)} ${t('was paid to', 'sudah dibayar ke')} ${esc(s.payee?.name || '')} ${t('on', 'pada')} ${date(s.releasedAt)}. ${t('Donors see this report on the public page. Until it’s posted, the next stage can’t be requested.', 'Donatur melihat laporan ini di halaman publik. Sebelum laporan dikirim, tahap berikutnya belum bisa diajukan.')}</p>
        ${pickerHtml('rp-receipts', t('Paid receipt (kwitansi lunas), required', 'Kwitansi lunas, wajib'), t('The receipt stamped or signed as paid by the store or worker.', 'Kwitansi yang dicap atau ditandatangani lunas oleh toko atau pekerja.'))}
        ${pickerHtml('rp-photos', t('Photos of the work or activity, required', 'Foto pekerjaan atau kegiatan, wajib'), t('Show the result: the delivered materials, the finished roof, the event itself.', 'Tunjukkan hasilnya: material yang diantar, atap yang selesai, acaranya sendiri.'))}
        <label class="lbl" for="rp-note">${t('What was done (optional)', 'Apa yang sudah dikerjakan (opsional)')}</label>
        <textarea id="rp-note" class="field area" rows="3" maxlength="400"></textarea>`,
      onMount(root) { root.__r = photoPicker(root, '#rp-receipts', 4); root.__p = photoPicker(root, '#rp-photos', 8); },
      actions: [
        { label: t('Cancel', 'Batal') },
        {
          label: t('Post report', 'Kirim laporan'), kind: 'primary', onClick: (close, root) => {
            const receipts = root.__r.get(); const photos = root.__p.get();
            if (!receipts.length) { toast(t('Add a photo of the paid receipt.', 'Tambahkan foto kwitansi lunas.'), 'bad'); return false; }
            if (!photos.length) { toast(t('Add at least one photo of the work or activity.', 'Tambahkan minimal satu foto pekerjaan atau kegiatan.'), 'bad'); return false; }
            if (!S.submitReport(pid, sid, { receipts, photos, note: root.querySelector('#rp-note').value.trim() })) { toast(t('This report can’t be posted.', 'Laporan ini tidak bisa dikirim.'), 'bad'); return false; }
            toast(t('Report posted. The next stage can be requested now.', 'Laporan terkirim. Tahap berikutnya sudah bisa diajukan.'));
          },
        },
      ],
    });
  }

  function reportHtml(p, s) {
    if (s.status !== 'released') return '';
    const me = S.me();
    if (!s.report) {
      return `<div class="banner banner-bad">${icon('info')}<p>${t('Report missing. Post the paid receipt and photos of the result; until then the next stage can’t be requested.', 'Laporan belum ada. Kirim kwitansi lunas dan foto hasilnya; sebelum itu tahap berikutnya belum bisa diajukan.')}</p>${S.canRequest(me, p) ? `<button class="btn btn-sm btn-primary" type="button" data-report="${p.id}/${s.id}">${t('Add report', 'Isi laporan')}</button>` : ''}</div>`;
    }
    const r = s.report;
    return `
      <div class="report">
        <p class="report-h">${icon('check', 'inline-ic')}${t('Report', 'Laporan')} · ${who(r.by)} · ${date(r.at, true)}</p>
        ${r.note ? `<p class="report-note">${esc(tx(r.note))}</p>` : ''}
        <div class="report-cols">
          <div><p class="lbl">${t('Paid receipt', 'Kwitansi lunas')}</p>${thumbs(r.receipts, t('Paid receipt', 'Kwitansi lunas'))}</div>
          <div><p class="lbl">${t('Work and activity', 'Pekerjaan dan kegiatan')}</p>${thumbs(r.photos, t('Work and activity', 'Pekerjaan dan kegiatan'))}</div>
        </div>
      </div>`;
  }

  function respondFlow(pid, sid) {
    const p = S.program(pid); const s = p.stages.find((x) => x.id === sid);
    modal({
      title: t('Answer the objections', 'Jawab keberatan'),
      body: `
        <p class="muted-p">${t('Your answer is posted on the public page under', 'Jawaban Anda tampil di halaman publik pada')} <b>${stageRef(p, s)}</b>. ${t('After the board answers, approvals can continue.', 'Setelah pengurus menjawab, persetujuan bisa dilanjutkan.')}</p>
        <label class="lbl" for="rs-text">${t('Public answer', 'Jawaban publik')}</label>
        <textarea id="rs-text" class="field area" rows="4" maxlength="500" placeholder="${t('Explain what was checked and what changes, if anything.', 'Jelaskan apa yang sudah dicek dan apa yang berubah, jika ada.')}"></textarea>`,
      actions: [
        { label: t('Cancel', 'Batal') },
        {
          label: t('Post answer', 'Kirim jawaban'), kind: 'primary', onClick: (close, root) => {
            const v = root.querySelector('#rs-text').value.trim();
            if (v.length < 20) { toast(t('Write at least a sentence or two.', 'Tulis setidaknya satu atau dua kalimat.'), 'bad'); return false; }
            S.respond(pid, sid, v);
            toast(t('Answer posted.', 'Jawaban terkirim.'));
          },
        },
      ],
    });
  }

  function eventHtml(e) {
    const p = e.program && S.program(e.program);
    const s = p && e.stage && p.stages.find((x) => x.id === e.stage);
    const ref = s ? stageRef(p, s) : p ? esc(tx(p.name)) : '';
    let what = '', meta = '', kind = '';
    switch (e.type) {
      case 'donation': kind = 'in';
        what = `${t('Donation', 'Donasi')} <span class="mono">${e.code}</span> ${t('from', 'dari')} ${esc(e.city)}`;
        meta = `${rp(e.amount)} · ${ref}`; break;
      case 'submit': what = `${who(e.by)} ${t('requested release of', 'mengajukan pencairan')} ${ref}`; break;
      case 'approve': what = `${who(e.by)} ${t('approved', 'menyetujui')} ${ref}`; meta = `${e.n} ${t('of', 'dari')} ${e.need}`; break;
      case 'hold': what = `${who(e.by)} ${t('held', 'menahan')} ${ref}`; meta = `“${esc(e.reason)}”`; break;
      case 'payout': kind = 'out';
        what = `${rp(e.amount)} ${t('paid to', 'dibayar ke')} ${esc(e.payee)}`;
        meta = `${ref} · ${t('via Gaian', 'lewat Gaian')} · <span class="mono">tx ${e.tx}</span>`; break;
      case 'plan': what = `${who(e.by)} ${e.plan === 'premium' ? t('switched to Premium (simulated)', 'beralih ke Premium (simulasi)') : t('went back to the free plan', 'kembali ke paket gratis')}`; break;
      case 'report': what = `${who(e.by)} ${t('posted the report for', 'mengirim laporan untuk')} ${ref}`; break;
      case 'objection': kind = 'warn'; what = `${t('Anonymous objection on', 'Keberatan anonim untuk')} ${ref}`; break;
      case 'response': what = `${who(e.by)} ${t('answered objections on', 'menjawab keberatan pada')} ${ref}`; break;
      case 'program': {
        const verb = { published: t('published', 'menerbitkan'), drafted: t('drafted', 'membuat draf'), completed: t('completed', 'menyelesaikan') }[e.action];
        what = e.action === 'completed' ? `${ref} ${t('is complete. Every stage is paid.', 'selesai. Semua tahap sudah dibayar.')}` : `${who(e.by)} ${verb} ${ref}`; break;
      }
      case 'profile': what = `${who(e.by)} ${t('updated the house profile', 'memperbarui profil rumah ibadah')}`; break;
      case 'proposal': what = {
        proposed: `${who(e.by)} ${t('proposed a new approval rule', 'mengusulkan aturan persetujuan baru')}`,
        approved: `${who(e.by)} ${t('approved the new approval rule', 'menyetujui aturan persetujuan baru')}`,
        applied: t('The new approval rule is in effect for new programs', 'Aturan persetujuan baru berlaku untuk program baru'),
      }[e.action]; break;
      case 'name': what = {
        changed: `${who(e.by)} ${t('renamed the house to', 'mengganti nama menjadi')} “${esc(e.to)}”`,
        requested: `${who(e.by)} ${t('asked central review to rename the house to', 'meminta review pusat untuk ganti nama menjadi')} “${esc(e.to)}”`,
        approved: `${t('Central review approved the new name', 'Review pusat menyetujui nama baru')} “${esc(e.to)}”`,
        declined: `${t('Central review declined the name', 'Review pusat menolak nama')} “${esc(e.to)}”`,
      }[e.action]; break;
      case 'committee': what = {
        created: `${who(e.by)} ${t('formed', 'membentuk')} ${esc(e.name)}`,
        started: `${esc(e.name)} ${t('is now active. The main board supervises.', 'kini aktif. Pengurus utama mengawasi.')}`,
        ended: `${who(e.by)} ${t('ended', 'mengakhiri')} ${esc(e.name)}. ${t('Temporary accounts deleted.', 'Akun sementara dihapus.')}`,
        expired: `${esc(e.name)} ${t('ended on schedule. Temporary accounts deleted.', 'berakhir sesuai jadwal. Akun sementara dihapus.')}`,
      }[e.action]; break;
      case 'branch': what = {
        requested: `${who(e.by)} ${t('requested a new branch:', 'mengajukan cabang baru:')} ${esc(e.name)}`,
        approved: `${who(e.by)} ${t('approved the branch', 'menyetujui cabang')} ${esc(e.name)}`,
        created: `${t('Branch opened:', 'Cabang dibuka:')} ${esc(e.name)}`,
        declined: `${who(e.by)} ${t('declined the branch', 'menolak cabang')} ${esc(e.name)}`,
      }[e.action]; break;
      default: what = e.type;
    }
    return `
      <li class="ev">
        <span class="ev-dot${kind ? ' ev-' + kind : ''}"></span>
        <p class="ev-what">${what}</p>
        <p class="ev-when">${date(e.at, true)}${meta ? ' · ' + meta : ''}</p>
      </li>`;
  }

  function forMeCount() {
    const me = S.me();
    let n = S.pendingStages().filter(({ p, s }) => S.canApprove(me, p, s)).length;
    n += S.db.proposals.filter((x) => x.status === 'open' && S.isMain(me) && !x.approvals.some((a) => a.by === me.id)).length;
    n += S.db.branchRequests.filter((r) => S.canApproveBranch(me, r)).length;
    n += S.reportsMissing().filter(({ p }) => S.canRequest(me, p)).length;
    return n;
  }

  const empty = (title, body, cta) => `<div class="empty"><p class="empty-title">${title}</p>${body ? `<p>${body}</p>` : ''}${cta || ''}</div>`;

  window.IJD = { stageNo, stageRef, who, pill, programPill, stateNote, track, signers, approveFlow, holdFlow, requestFlow, respondFlow, reportFlow, reportHtml, eventHtml, forMeCount, empty, PRESET_NAMES };

  // ---------- Shell ----------
  const NAV = [
    ['', 'overview', { en: 'Overview', id: 'Ringkasan' }],
    ['programs', 'programs', { en: 'Programs', id: 'Program' }],
    ['approvals', 'approvals', { en: 'Approvals', id: 'Persetujuan' }],
    ['donations', 'donations', { en: 'Donations', id: 'Donasi' }],
    ['payouts', 'payouts', { en: 'Payouts', id: 'Pencairan' }],
    ['objections', 'objections', { en: 'Objections', id: 'Keberatan' }],
    ['activity', 'activity', { en: 'Activity log', id: 'Riwayat' }],
    ['board', 'board', { en: 'Board and preset', id: 'Pengurus dan preset' }],
    ['profile', 'profile', { en: 'House profile', id: 'Profil rumah ibadah' }],
    ['plan', 'plan', { en: 'Plan', id: 'Paket' }],
  ];

  const app = document.getElementById('app');

  function shellHtml() {
    const h = S.db.house; const me = S.me();
    const counts = {
      approvals: forMeCount(),
      objections: S.pendingStages().filter(({ p, s }) => S.paused(p, s)).length,
    };
    return `
      <a class="skip" href="#main">${t('Skip to content', 'Langsung ke isi')}</a>
      <div class="shell">
        <aside class="side" aria-label="${t('Main navigation', 'Navigasi utama')}">
          <div class="side-head">
            <a class="brand" href="#/">${ring}intereliJ</a>
            <button class="icon-btn side-close" type="button" aria-label="${t('Close menu', 'Tutup menu')}" data-nav-close>${icon('close')}</button>
          </div>
          <div class="pop-anchor">
            <button class="house" type="button" data-pop="house" aria-haspopup="true" aria-expanded="false">
              ${h.cover ? `<img class="house-mark" src="${h.cover}" alt="">` : `<span class="house-mark" aria-hidden="true">${esc(window.IJ.initials(h.name))}</span>`}
              <span class="house-text">
                <span class="house-name">${esc(h.name)}</span>
                <span class="house-place">${esc(h.village.replace(/^(Desa|Kel\.)\s+/, ''))}, ${esc(h.city.replace(/^Kabupaten\s+|^Kota\s+/, ''))}</span>
              </span>
              ${icon('chev', 'chev')}
            </button>
            <div class="pop" data-pop-body="house" hidden>
              <p class="pop-label">${t('Houses of worship (sample data)', 'Rumah ibadah (data contoh)')}</p>
              ${S.houses().map((x) => `<button class="pop-item${x.id === S.activeId() ? ' is-on' : ''}" type="button" data-house="${x.id}">${x.cover ? `<img class="avatar avatar-sm" src="${x.cover}" alt="">` : `<span class="avatar avatar-sm" aria-hidden="true">${esc(window.IJ.initials(x.name))}</span>`}<span><span class="pop-strong">${esc(x.name)}</span><span class="pop-meta">${esc(window.IJ.FAITHS[x.faith].label)} · ${esc(x.city)}</span></span></button>`).join('')}
              <hr>
              <a class="pop-item" href="#/profile">${icon('edit')}${t('Edit house profile', 'Ubah profil rumah ibadah')}</a>
              <a class="pop-item" href="public.html?h=${S.activeId()}" target="_blank" rel="noopener">${icon('eye')}${t('See what donors see', 'Lihat seperti donatur')}</a>
              <a class="pop-item" href="#/profile?section=branches">${icon('branch')}${t('Branches', 'Cabang')} <span class="pop-meta">${S.db.branches.length}</span></a>
              <hr>
              <button class="pop-item" type="button" data-reset>${icon('reset')}${t('Reset demo data', 'Reset data demo')}</button>
            </div>
          </div>
          <nav class="nav">
            ${NAV.map(([path, ic, label]) => `
              <a class="nav-item" href="#/${path}" data-nav="${path}">
                ${icon(ic)}${tx(label)}
                ${counts[ic] ? `<span class="count">${counts[ic]}</span>` : ''}
              </a>`).join('')}
          </nav>
          <a class="nav-item nav-out" href="public.html?h=${S.activeId()}" target="_blank" rel="noopener">${icon('external')}${t('Public page', 'Halaman publik')}</a>
          <div class="side-foot">
            <p class="testnet"><span class="dot" aria-hidden="true"></span>${t('Stellar testnet. No real money moves.', 'Stellar testnet. Belum ada uang sungguhan yang berpindah.')}</p>
            <div class="pop-anchor">
              <button class="me" type="button" data-pop="me" aria-haspopup="true" aria-expanded="false">
                ${avatar(me)}
                <span class="me-text">
                  <span class="me-name">${esc(me.name)}</span>
                  <span class="me-role">${esc(tx(me.title))}</span>
                </span>
                ${icon('swap', 'chev')}
              </button>
              <div class="pop pop-up" data-pop-body="me" hidden>
                <p class="pop-label">${t('Prototype: test as another board member', 'Prototipe: coba sebagai pengurus lain')}</p>
                ${S.db.members.filter((m) => m.can === 'approve').map((m) => `
                  <button class="pop-item${m.id === me.id ? ' is-on' : ''}" type="button" data-as="${m.id}">
                    ${avatar(m, 'avatar-sm')}<span><span class="pop-strong">${esc(m.name)}${m.temp ? ` <span class="tag tag-temp">${t('Temporary', 'Sementara')}</span>` : ''}</span><span class="pop-meta">${esc(tx(m.title))}${m.temp ? ' · ' + esc(S.committee(m.committee)?.name || '') : ''}</span></span>
                  </button>`).join('')}
              </div>
            </div>
          </div>
        </aside>
        <div class="scrim" data-nav-close></div>
        <div class="main-col">
          ${me.temp ? (() => { const c = S.committee(me.committee); const p = c && S.program(c.program); return `<div class="temp-bar">${icon('info')}<p>${t(`Temporary account for <b>${esc(c.name)}</b>. You can approve only <a href="#/programs/${p.id}">${esc(tx(p.name))}</a>. This account is deleted automatically on ${window.IJ.dateLong(c.endsAt)}.`, `Akun sementara untuk <b>${esc(c.name)}</b>. Anda hanya bisa menyetujui <a href="#/programs/${p.id}">${esc(tx(p.name))}</a>. Akun ini otomatis dihapus pada ${window.IJ.dateLong(c.endsAt)}.`)}</p></div>`; })() : ''}
          <header class="top">
            <button class="icon-btn menu-btn" type="button" aria-label="${t('Open menu', 'Buka menu')}" data-nav-open>${icon('menu')}</button>
            <form class="search" data-search role="search">
              ${icon('search')}
              <label class="sr" for="q">${t('Find a receipt code', 'Cari kode kuitansi')}</label>
              <input id="q" type="search" placeholder="${t('Find a receipt code, e.g. IJ-7K3F', 'Cari kode kuitansi, mis. IJ-7K3F')}" spellcheck="false" autocomplete="off">
            </form>
            <div class="top-actions">
              ${window.IJ.langSwitch()}
              ${S.isMain(me) ? `<a class="btn btn-quiet hide-sm" href="#/programs/new">${icon('plus')}${t('New program', 'Program baru')}</a>` : ''}
              <button class="btn btn-primary" type="button" data-share>${t('Share', 'Bagikan')}</button>
            </div>
          </header>
          <main id="main" class="main" tabindex="-1"></main>
        </div>
      </div>`;
  }

  let current = null; // { name, ctx, cleanup }

  function parse() {
    const raw = location.hash.replace(/^#\/?/, '');
    const [path, qs] = raw.split('?');
    const query = new URLSearchParams(qs || '');
    const routes = [
      [/^$/, 'overview'], [/^programs$/, 'programs'], [/^programs\/new$/, 'programNew'], [/^programs\/([\w-]+)$/, 'program'],
      [/^approvals$/, 'approvals'], [/^donations$/, 'donations'], [/^payouts$/, 'payouts'], [/^objections$/, 'objections'],
      [/^activity$/, 'activity'], [/^board$/, 'board'], [/^profile$/, 'profile'], [/^plan$/, 'plan'],
    ];
    for (const [re, name] of routes) {
      const m = path.match(re);
      if (m) return { name, params: m.slice(1), query, path };
    }
    return { name: 'notFound', params: [], query, path };
  }

  function renderShell() {
    const keepScroll = window.scrollY;
    const main = document.getElementById('main');
    const mainHtml = main ? main.innerHTML : '';
    app.innerHTML = shellHtml();
    const ctx = current && current.ctx;
    const first = ctx ? ctx.path.split('/')[0] : '';
    app.querySelectorAll('[data-nav]').forEach((a) => {
      const on = a.dataset.nav === first;
      a.classList.toggle('is-active', on);
      if (on) a.setAttribute('aria-current', 'page');
    });
    return { keepScroll, mainHtml };
  }

  function renderView(routeChange) {
    const ctx = parse();
    const view = window.IJViews[ctx.name] || window.IJViews.notFound;
    if (current && current.cleanup) current.cleanup();
    current = { name: ctx.name, ctx, view };
    const y = window.scrollY;
    renderShell();
    const main = document.getElementById('main');
    main.innerHTML = view.render(ctx);
    current.cleanup = view.mount ? view.mount(main, ctx) : null;
    const title = view.title ? view.title(ctx) : '';
    document.title = `${title ? title + ' · ' : ''}${S.db.house.name} · intereliJ`;
    if (routeChange) {
      window.scrollTo(0, 0);
      document.body.classList.remove('nav-open');
      main.focus({ preventScroll: true });
    } else {
      window.scrollTo(0, y);
    }
  }

  window.IJDash = { rerender: () => renderView(false) };
  let lastMe = S.db.me;

  window.addEventListener('hashchange', () => renderView(true));
  window.addEventListener('ij:lang', () => renderView(false));
  S.subscribe((info) => {
    if (info.error === 'quota') return toast(t('Browser storage is full. Use smaller photos or remove some.', 'Penyimpanan browser penuh. Pakai foto yang lebih kecil atau hapus sebagian.'), 'bad');
    const meChanged = lastMe !== S.db.me;
    lastMe = S.db.me;
    if (current && current.view && current.view.live === false && !meChanged) {
      // Forms keep their own state; only refresh the shell counts
      const main = document.getElementById('main');
      const y = window.scrollY;
      renderShell();
      document.getElementById('main').replaceWith(main);
      window.scrollTo(0, y);
      return;
    }
    renderView(false);
  });

  // ---------- Shell events ----------
  function closePops(except) {
    document.querySelectorAll('[data-pop-body]').forEach((p) => {
      if (p.dataset.popBody !== except) { p.hidden = true; const b = document.querySelector(`[data-pop="${p.dataset.popBody}"]`); b && b.setAttribute('aria-expanded', 'false'); }
    });
  }

  document.addEventListener('click', (e) => {
    const t0 = e.target;
    if (t0.closest('[data-nav-open]')) document.body.classList.add('nav-open');
    if (t0.closest('[data-nav-close]')) document.body.classList.remove('nav-open');

    const popBtn = t0.closest('[data-pop]');
    if (popBtn) {
      const body = document.querySelector(`[data-pop-body="${popBtn.dataset.pop}"]`);
      const open = body.hidden;
      closePops(popBtn.dataset.pop);
      body.hidden = !open;
      popBtn.setAttribute('aria-expanded', String(open));
      return;
    }
    if (!t0.closest('.pop')) closePops();

    const hb = t0.closest('[data-house]');
    if (hb) {
      closePops();
      if (hb.dataset.house !== S.activeId()) {
        if (window.__ijGlobe) { window.__ijGlobe.api && window.__ijGlobe.api.destroy(); window.__ijGlobe = null; }
        S.useHouse(hb.dataset.house, true);
        location.hash = '#/';
        toast(t(`Now viewing ${S.db.house.name}.`, `Sekarang membuka ${S.db.house.name}.`));
      }
      return;
    }
    const as = t0.closest('[data-as]');
    if (as) {
      closePops();
      S.setMe(as.dataset.as);
      toast(t(`You’re now testing as ${S.me().name} (${tx(S.me().title)}).`, `Sekarang Anda mencoba sebagai ${S.me().name} (${tx(S.me().title)}).`));
    }

    if (t0.closest('[data-reset]')) {
      closePops();
      modal({
        title: t('Reset demo data?', 'Reset data demo?'),
        body: `<p class="muted-p">${t('Everything you changed in this browser goes back to the sample mosque: approvals, donations, photos, profile and programs. Other browsers are not affected.', 'Semua yang Anda ubah di browser ini kembali ke contoh masjid: persetujuan, donasi, foto, profil dan program. Browser lain tidak terpengaruh.')}</p>`,
        actions: [
          { label: t('Cancel', 'Batal') },
          { label: t('Reset', 'Reset'), kind: 'danger', onClick: () => { S.reset(); location.hash = '#/'; toast(t('Demo data reset.', 'Data demo sudah direset.')); } },
        ],
      });
    }

    if (t0.closest('[data-share]')) shareModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { document.body.classList.remove('nav-open'); closePops(); }
  });

  document.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-search]');
    if (!f) return;
    e.preventDefault();
    const q = f.querySelector('input').value.trim();
    location.hash = '#/donations' + (q ? '?q=' + encodeURIComponent(q) : '');
  });

  function shareModal(pid) {
    const url = new URL('public.html?h=' + S.activeId(), location.href).href + (pid ? '#program-' + pid : '');
    const h = S.db.house;
    const open = S.db.programs.filter((p) => p.status === 'open');
    const msg = t(
      `${h.name} is raising funds for ${open.map((p) => tx(p.name)).join(' and ') || 'its programs'}. Every rupiah is public, and each stage is released only after ${S.db.governance.approve} board members approve. ${url}`,
      `${h.name} sedang menggalang dana untuk ${open.map((p) => tx(p.name)).join(' dan ') || 'programnya'}. Setiap rupiah bisa dilihat publik, dan tiap tahap baru cair setelah ${S.db.governance.approve} pengurus menyetujui. ${url}`,
    );
    modal({
      title: t('Share with the congregation', 'Bagikan ke umat'),
      body: `
        <label class="lbl" for="sh-url">${t('Public page', 'Halaman publik')}</label>
        <div class="copy-row"><input id="sh-url" class="field mono" readonly value="${esc(url)}"><button class="btn btn-quiet" type="button" data-copy="#sh-url">${icon('copy')}${t('Copy', 'Salin')}</button></div>
        <label class="lbl" for="sh-msg">${t('Message for WhatsApp groups', 'Pesan untuk grup WhatsApp')}</label>
        <textarea id="sh-msg" class="field area" rows="5">${esc(msg)}</textarea>
        <div class="copy-row end"><button class="btn btn-quiet" type="button" data-copy="#sh-msg">${icon('copy')}${t('Copy message', 'Salin pesan')}</button>
        <a class="btn btn-primary" href="${esc(url)}" target="_blank" rel="noopener">${icon('external')}${t('Open public page', 'Buka halaman publik')}</a></div>`,
    });
  }
  window.IJD.shareModal = shareModal;

  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-copy]');
    if (!b) return;
    const src = document.querySelector(b.dataset.copy);
    try { await navigator.clipboard.writeText(src.value); toast(t('Copied.', 'Tersalin.')); }
    catch (err) { src.select(); toast(t('Select and copy it manually.', 'Pilih lalu salin secara manual.'), 'bad'); }
  });

  window.IJViews.notFound = {
    title: () => t('Not found', 'Tidak ditemukan'),
    render: () => `<div class="page-head"><h1>${t('This page doesn’t exist', 'Halaman ini tidak ada')}</h1><p class="lead"><a href="#/">${t('Back to the overview', 'Kembali ke ringkasan')}</a></p></div>`,
  };

  // Start after all view scripts are parsed
  window.addEventListener('DOMContentLoaded', () => renderView(true));
})();
