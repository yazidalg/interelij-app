// Board and preset (rule, proposal, event committees) and house profile
(function () {
  const S = window.IJStore;
  const { t, tx, rp, date, dateLong, esc, icon, toast, modal, passkey, readPhoto, avatar, FAITHS, mapEmbed, mapLink } = window.IJ;
  const D = window.IJD;
  const V = window.IJViews;

  // ---------- Presets ----------
  const PRESETS = {
    collective: {
      local: 'Amanah kolektif', fits: { en: 'Mosques, prayer rooms, UPZ', id: 'Masjid, musala, UPZ' },
      basis: { en: 'The trust (amanah) placed in mosque boards, UPZ and LAZ', id: 'Amanah pengurus masjid, UPZ dan LAZ' },
      roles: [['Board chair', 'Ketua', 1, 'approve'], ['Treasurer', 'Bendahara', 1, 'approve'], ['Secretary', 'Sekretaris', 1, 'approve']], approve: 2,
    },
    split: {
      local: '2 pengumpul, 3 penyalur', fits: { en: 'Synagogues, or any community that wants two checks', id: 'Sinagoga, atau komunitas yang ingin dua lapis pemeriksaan' },
      basis: { en: 'Talmud, Bava Batra 8b', id: 'Talmud, Bava Batra 8b' },
      roles: [['Collector', 'Pengumpul', 2, 'confirm'], ['Distributor', 'Penyalur', 3, 'approve']], approve: 3, confirm: 2,
    },
    council: {
      local: 'Persetujuan majelis', fits: { en: 'Churches, Hindu pura, Chinese klenteng', id: 'Gereja, pura, klenteng' },
      basis: { en: 'Governance of churches, pura and klenteng', id: 'Tata kelola gereja, pura dan klenteng' },
      roles: [['Council chair', 'Ketua majelis', 1, 'approve'], ['Treasurer', 'Bendahara', 1, 'approve'], ['Secretary', 'Sekretaris', 1, 'approve'], ['Council member', 'Anggota majelis', 2, 'approve']], approve: 3,
    },
    clergy: {
      local: 'Pemuka agama tanpa kunci', fits: { en: 'Buddhist viharas, or any community where clergy stay out of money', id: 'Vihara, atau komunitas yang rohaniwannya tidak memegang uang' },
      basis: { en: 'Vinaya: monks assisted by lay stewards (kappiya)', id: 'Vinaya: bhikkhu dibantu petugas awam (kappiya)' },
      roles: [['Resident monk', 'Bhikkhu', 1, 'watch', true], ['Foundation chair', 'Ketua yayasan', 1, 'approve'], ['Lay steward', 'Petugas awam', 2, 'approve']], approve: 2,
    },
  };
  const FAITH_ROLES = {
    masjid: ['collective', [['Ketua takmir', 'Board chair', 1, 'approve'], ['Bendahara', 'Treasurer', 1, 'approve'], ['Sekretaris', 'Secretary', 1, 'approve']]],
    gereja: ['council', [['Ketua majelis', 'Council chair', 1, 'approve'], ['Bendahara majelis', 'Treasurer', 1, 'approve'], ['Sekretaris majelis', 'Secretary', 1, 'approve'], ['Penatua', 'Elder', 2, 'approve']]],
    vihara: ['clergy', [['Bhikkhu', 'Resident monk', 1, 'watch', true], ['Ketua yayasan', 'Foundation chair', 1, 'approve'], ['Kappiya', 'Lay steward', 2, 'approve']]],
    pura: ['council', [['Kelian pengempon', 'Head of custodians', 1, 'approve'], ['Petengen', 'Treasurer', 1, 'approve'], ['Penyarikan', 'Secretary', 1, 'approve'], ['Pengempon', 'Custodian', 2, 'approve']]],
    klenteng: ['council', [['Ketua pengurus', 'Board chair', 1, 'approve'], ['Bendahara', 'Treasurer', 1, 'approve'], ['Sekretaris', 'Secretary', 1, 'approve'], ['Anggota pengurus', 'Board member', 2, 'approve']]],
    sinagoga: ['split', [['Gabbai tzedakah', 'Collector', 2, 'confirm'], ['Gabbai', 'Distributor', 3, 'approve']]],
  };
  const CAN = { approve: { en: 'Approve releases', id: 'Setujui pencairan' }, confirm: { en: 'Confirm donations', id: 'Konfirmasi donasi' }, watch: { en: 'Watch only', id: 'Hanya melihat' } };

  function baseRoles(faith, preset) {
    const [sug, local] = FAITH_ROLES[faith];
    if (sug === preset) return local.map(([name, gloss, seats, can, clergy]) => ({ name, gloss, seats, can, clergy: !!clergy }));
    return PRESETS[preset].roles.map(([en, id, seats, can, clergy]) => ({ name: window.IJ.lang === 'id' ? id : en, gloss: '', seats, can, clergy: !!clergy }));
  }

  let ps = null; // editor state
  function loadEditor(faith, preset) {
    const p = PRESETS[preset];
    ps = { faith, preset, roles: baseRoles(faith, preset), approve: p.approve, confirm: p.confirm || 0, mustInclude: '', lang: window.IJ.lang };
  }
  function initEditor() {
    const g = S.db.governance;
    loadEditor(g.faith, g.preset);
    if (g.roles) ps.roles = g.roles.map((r) => ({ ...r }));
    ps.approve = g.approve; ps.confirm = g.confirm || 0; ps.mustInclude = g.mustInclude || '';
  }
  const seatsFor = (can) => ps.roles.filter((r) => r.can === can).reduce((n, r) => n + r.seats, 0);
  const label = (r) => r.name || t('Unnamed role', 'Peran tanpa nama');

  function checks() {
    const a = seatsFor('approve'); const c = seatsFor('confirm'); const list = []; const n = ps.approve;
    if (a === 0) list.push(['bad', t('No one can release funds yet.', 'Belum ada yang bisa mencairkan dana.')]);
    else if (n < 2) list.push(['bad', t('One person could release a stage alone. intereliJ needs at least 2 signatures.', 'Satu orang bisa mencairkan tahap sendirian. intereliJ butuh minimal 2 tanda tangan.')]);
    else list.push(['ok', t('No one can release funds alone.', 'Tidak ada yang bisa mencairkan dana sendirian.')]);
    if (a > 1 && n >= 2) {
      if (n === a) list.push(['warn', t('Every approver has to sign. If one is away or ill, the stage waits.', 'Semua penyetuju harus tanda tangan. Jika satu orang pergi atau sakit, tahapnya tertahan.')]);
      else list.push(['ok', t(`Still works if ${a - n === 1 ? 'one approver is' : `${a - n} approvers are`} away.`, `Tetap jalan meski ${a - n === 1 ? 'satu' : a - n} penyetuju berhalangan.`)]);
    }
    if (c === 1) list.push(['warn', t('One collector confirms donations alone. Add a second seat.', 'Satu pengumpul mengonfirmasi donasi sendirian. Tambahkan kursi kedua.')]);
    if (c > 1 && ps.confirm < 2) list.push(['warn', t('Donations are confirmed by one person. Two is safer.', 'Donasi dikonfirmasi satu orang saja. Dua orang lebih aman.')]);
    if (ps.roles.some((r) => r.clergy && r.can === 'approve')) list.push(['warn', t('In this preset, clergy do not hold keys to funds. Consider setting the monk to watch only.', 'Di preset ini, rohaniwan tidak memegang kunci dana. Sebaiknya bhikkhu diatur ke hanya melihat.')]);
    else if (ps.roles.some((r) => r.clergy)) list.push(['ok', t('Clergy can see every step but hold no keys.', 'Rohaniwan bisa melihat setiap langkah, tapi tidak memegang kunci.')]);
    if (ps.roles.some((r) => !r.name.trim())) list.push(['warn', t('A role has no name yet.', 'Ada peran yang belum diberi nama.')]);
    return list;
  }

  function editorHtml(readonly) {
    const sug = FAITH_ROLES[ps.faith][0];
    const a = seatsFor('approve'); const c = seatsFor('confirm');
    if (c) ps.confirm = Math.min(Math.max(ps.confirm || c, 1), c);
    if (a) ps.approve = Math.min(Math.max(ps.approve, 1), a);
    const approveRoles = ps.roles.filter((r) => r.can === 'approve');
    if (!approveRoles.some((r) => label(r) === ps.mustInclude)) ps.mustInclude = '';
    const list = checks();
    const blocked = list.some(([k]) => k === 'bad');
    const stepper = (key, v, max, text) => `
      <div class="rule"><p class="rule-text">${text}</p><div class="rule-ctl"><div class="stepper stepper-lg" role="group" aria-label="${text}">
        <button type="button" data-rule="${key}" data-d="-1" ${v <= 1 || readonly ? 'disabled' : ''} aria-label="${t('Fewer', 'Kurangi')}">−</button><span class="mono">${v}</span>
        <button type="button" data-rule="${key}" data-d="1" ${v >= max || readonly ? 'disabled' : ''} aria-label="${t('More', 'Tambah')}">+</button></div><span class="rule-of mono">${t('of', 'dari')} ${max}</span></div></div>`;
    let sentence = '';
    if (c) sentence += t(`Donations are confirmed by <b>${ps.confirm} of ${c}</b> collectors. `, `Donasi dikonfirmasi oleh <b>${ps.confirm} dari ${c}</b> pengumpul. `);
    sentence += a ? t(`Each stage is released when <b>${ps.approve} of ${a}</b> approvers sign${ps.mustInclude ? `, including the ${esc(ps.mustInclude)}` : ''}.`, `Setiap tahap dicairkan saat <b>${ps.approve} dari ${a}</b> penyetuju tanda tangan${ps.mustInclude ? `, termasuk ${esc(ps.mustInclude)}` : ''}.`) : t('No stage can be released yet.', 'Belum ada tahap yang bisa dicairkan.');
    const watchers = ps.roles.filter((r) => r.can === 'watch');
    if (watchers.length) sentence += ' ' + t(`${watchers.map((r) => esc(label(r))).join(' and ')} can follow every step without signing.`, `${watchers.map((r) => esc(label(r))).join(' dan ')} bisa memantau setiap langkah tanpa ikut tanda tangan.`);
    return `
      <div class="preset-layout" data-editor>
        <div class="preset-steps">
          <section class="panel step">
            <header class="step-head"><span class="step-no">1</span><div><h3>${t('Type of house of worship', 'Jenis rumah ibadah')}</h3><p class="panel-sub">${t('This sets the suggested preset and the local names for each role.', 'Ini menentukan preset yang disarankan dan nama lokal tiap peran.')}</p></div></header>
            <div class="scroller" role="radiogroup">${Object.entries(FAITHS).map(([k, f]) => `
              <button class="choice${k === ps.faith ? ' is-on' : ''}" type="button" role="radio" aria-checked="${k === ps.faith}" data-faith="${k}" ${readonly ? 'disabled' : ''}><span class="choice-name">${f.label}</span><span class="choice-sub">${tx(f.sub)}</span></button>`).join('')}</div>
          </section>
          <section class="panel step">
            <header class="step-head"><span class="step-no">2</span><div><h3>${t('Preset', 'Preset')}</h3><p class="panel-sub">${t('A starting point. You can change everything in step 3.', 'Titik awal saja. Semuanya bisa diubah di langkah 3.')}</p></div></header>
            <div class="preset-grid" role="radiogroup">${Object.entries(PRESETS).map(([k, p]) => {
              const n = p.roles.filter((r) => r[3] === 'approve').reduce((x, r) => x + r[2], 0);
              return `<button class="preset${k === ps.preset ? ' is-on' : ''}" type="button" role="radio" aria-checked="${k === ps.preset}" data-preset="${k}" ${readonly ? 'disabled' : ''}>
                <span class="preset-top"><span class="preset-rule mono">${p.approve} ${t('of', 'dari')} ${n}</span>${k === sug ? `<span class="tag">${t('Suggested for', 'Disarankan untuk')} ${FAITHS[ps.faith].label.toLowerCase()}</span>` : ''}</span>
                <span class="preset-name">${tx(D.PRESET_NAMES[k])}</span>${window.IJ.lang === 'en' ? `<span class="preset-local">${p.local}</span>` : ''}
                <span class="preset-meta"><b>${t('Fits', 'Cocok untuk')}</b> ${tx(p.fits)}</span><span class="preset-meta"><b>${t('Basis', 'Dasar')}</b> ${tx(p.basis)}</span></button>`;
            }).join('')}</div>
          </section>
          <section class="panel step">
            <header class="step-head"><span class="step-no">3</span><div><h3>${t('Roles', 'Peran')}</h3><p class="panel-sub">${t('Use the names your board already uses. Seats are how many people hold that role.', 'Pakai nama yang sudah dipakai pengurus Anda. Kursi adalah jumlah orang yang memegang peran itu.')}</p></div></header>
            <div class="roles-head" aria-hidden="true"><span>${t('Role', 'Peran')}</span><span>${t('Seats', 'Kursi')}</span><span>${t('Can', 'Hak')}</span><span></span></div>
            <ol class="roles">${ps.roles.map((r, i) => `
              <li class="role${r.can === 'watch' ? ' is-watch' : ''}" data-i="${i}">
                <div class="role-names"><label class="sr" for="rn${i}">${t('Role name', 'Nama peran')}</label><input id="rn${i}" class="field role-name" value="${esc(r.name)}" data-field="name" autocomplete="off" ${readonly ? 'disabled' : ''}>
                  <label class="sr" for="rg${i}">${t('English label', 'Label bahasa Inggris')}</label><input id="rg${i}" class="field field-quiet" value="${esc(r.gloss)}" placeholder="${t('English label (optional)', 'Label bahasa Inggris (opsional)')}" data-field="gloss" autocomplete="off" ${readonly ? 'disabled' : ''}></div>
                <div class="stepper" role="group"><button type="button" data-step="-1" ${r.seats <= 1 || readonly ? 'disabled' : ''} aria-label="${t('One fewer seat', 'Kurangi kursi')}">−</button><span class="mono">${r.seats}</span><button type="button" data-step="1" ${r.seats >= 9 || readonly ? 'disabled' : ''} aria-label="${t('One more seat', 'Tambah kursi')}">+</button></div>
                <label class="sr" for="rc${i}">${t('What this role can do', 'Hak peran ini')}</label>
                <select id="rc${i}" class="field select" data-field="can" ${readonly ? 'disabled' : ''}>${Object.entries(CAN).map(([k, v]) => `<option value="${k}"${k === r.can ? ' selected' : ''}>${tx(v)}</option>`).join('')}</select>
                <button class="icon-btn role-del" type="button" data-del ${ps.roles.length <= 1 || readonly ? 'disabled' : ''} aria-label="${t('Remove', 'Hapus')} ${esc(label(r))}">${icon('close')}</button>
              </li>`).join('')}</ol>
            ${readonly ? '' : `<button class="btn btn-quiet btn-sm add-role" type="button" data-add-role>${icon('plus')}${t('Add a role', 'Tambah peran')}</button>`}
          </section>
          <section class="panel step">
            <header class="step-head"><span class="step-no">4</span><div><h3>${t('Release rule', 'Aturan pencairan')}</h3><p class="panel-sub">${t('How many signatures a stage needs before the rupiah goes out.', 'Berapa tanda tangan yang dibutuhkan sebelum rupiah dicairkan.')}</p></div></header>
            <div class="rules">
              ${c ? stepper('confirm', ps.confirm, c, t('Donations are confirmed by', 'Donasi dikonfirmasi oleh')) : ''}
              ${a ? stepper('approve', ps.approve, a, t('Signatures to release one stage', 'Tanda tangan untuk mencairkan satu tahap')) + `
                <div class="rule"><label class="rule-text" for="must">${t('Signatures must include', 'Tanda tangan wajib termasuk')}</label>
                <select id="must" class="field select" data-must ${readonly ? 'disabled' : ''}><option value="">${t('Anyone with approval rights', 'Siapa saja yang berhak menyetujui')}</option>${approveRoles.map((r) => `<option${label(r) === ps.mustInclude ? ' selected' : ''}>${esc(label(r))}</option>`).join('')}</select></div>`
                : `<p class="rule-empty">${t('No role can approve releases yet.', 'Belum ada peran yang bisa menyetujui pencairan.')}</p>`}
            </div>
          </section>
        </div>
        <aside class="summary">
          <div class="summary-card">
            <p class="eyebrow">${t('How a stage gets released', 'Cara sebuah tahap dicairkan')}</p>
            <p class="sum-preset">${tx(D.PRESET_NAMES[ps.preset])}</p>
            <div class="seats" aria-hidden="true">${ps.roles.map((r) => `<div class="seat-group seat-${r.can}"><span class="seat-dots">${'<i></i>'.repeat(r.seats)}</span><span class="seat-name">${esc(label(r))}</span></div>`).join('')}
              <div class="flow-line"><span>Escrow</span><span>${t('Rupiah to the store’s QR', 'Rupiah ke QR toko')}</span></div></div>
            <p class="sum-sentence">${sentence}</p>
            <ul class="checks">${list.map(([k, x]) => `<li class="check check-${k}"><span class="check-mark" aria-hidden="true">${k === 'ok' ? icon('check') : '!'}</span><span>${x}</span></li>`).join('')}</ul>
            <div class="sum-note">${icon('info')}<p>${t('Changes apply to new programs. Programs already published keep their rules, because they are written into their escrow.', 'Perubahan berlaku untuk program baru. Program yang sudah terbit tetap memakai aturannya, karena sudah tertulis di escrow.')}</p></div>
            ${readonly ? '' : `<button class="btn btn-primary btn-block" type="button" data-propose ${blocked ? 'disabled' : ''}>${t('Propose this change', 'Ajukan perubahan ini')}</button>
            <p class="sum-foot">${t(`The current board approves it the same way it approves a stage: ${S.db.governance.approve} of ${S.approvers().length}.`, `Pengurus sekarang menyetujuinya dengan cara yang sama seperti mencairkan tahap: ${S.db.governance.approve} dari ${S.approvers().length}.`)}</p>`}
          </div>
        </aside>
      </div>
      ${readonly ? '' : `<div class="dock"><p class="dock-text"><span class="mono">${a ? `${ps.approve} ${t('of', 'dari')} ${a}` : '—'}</span> · ${blocked ? t('fix the rule first', 'perbaiki aturannya dulu') : tx(D.PRESET_NAMES[ps.preset])}</p><button class="btn btn-primary btn-sm" type="button" data-propose ${blocked ? 'disabled' : ''}>${t('Propose', 'Ajukan')}</button></div>`}`;
  }

  // ---------- Committees ----------
  const toLocalInput = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
  function countdown(iso) {
    const ms = new Date(iso) - new Date();
    if (ms <= 0) return t('now', 'sekarang');
    const m = Math.round(ms / 60000);
    if (m < 60) return t(`in ${m} min`, `${m} menit lagi`);
    const h = Math.round(m / 60);
    if (h < 48) return t(`in ${h} h`, `${h} jam lagi`);
    return t(`in ${Math.round(h / 24)} days`, `${Math.round(h / 24)} hari lagi`);
  }

  function committeesHtml() {
    const main = S.isMain(S.me());
    const list = S.db.committees.slice().sort((a, b) => (a.status === 'ended') - (b.status === 'ended') || b.createdAt.localeCompare(a.createdAt));
    return `
      <section class="panel" id="committees">
        <header class="panel-head"><div><h2>${t('Event committees', 'Panitia acara')}</h2>
          <p class="panel-sub">${t('Temporary accounts for one event and one program. While a committee is active, only it approves that program and the main board supervises. When it ends, its accounts are deleted and approval returns to the main board.', 'Akun sementara untuk satu acara dan satu program. Selama panitia aktif, hanya panitia yang menyetujui program itu dan pengurus utama mengawasi. Saat berakhir, akunnya dihapus dan persetujuan kembali ke pengurus utama.')}</p></div>
          ${main ? `<button class="btn btn-primary btn-sm" type="button" data-new-committee>${icon('plus')}${t('Form a committee', 'Bentuk panitia')}</button>` : ''}</header>
        ${list.length ? `<ul class="clist">${list.map((c) => {
          const p = S.program(c.program);
          const people = S.db.members.filter((m) => m.committee === c.id);
          const status = c.status === 'active' ? `<span class="pill pill-released">${t('Active', 'Aktif')}</span>` : c.status === 'scheduled' ? `<span class="pill pill-pending">${t('Starts', 'Mulai')} ${countdown(c.startsAt)}</span>` : `<span class="pill pill-locked">${t('Ended', 'Berakhir')}</span>`;
          return `
            <li class="citem">
              <div class="citem-head"><div><h3>${esc(c.name)}</h3><p class="subtle">${p ? `<a href="#/programs/${p.id}">${esc(tx(p.name))}</a> · ` : ''}${date(c.startsAt)} – ${date(c.endsAt, true)} · ${c.approve} ${t('of', 'dari')} ${people.length || (c.names || []).length}</p></div>${status}</div>
              ${c.status !== 'ended' ? `
                <ul class="people">${people.map((m) => `<li>${avatar(m, 'avatar-sm')}<span><b>${esc(m.name)}</b><span class="subtle">${esc(tx(m.title))}${m.phone ? ' · ' + esc(m.phone) : ''}</span></span></li>`).join('')}</ul>
                <p class="hint">${t(`Accounts are deleted automatically ${countdown(c.endsAt)} (${dateLong(c.endsAt)}).`, `Akun otomatis dihapus ${countdown(c.endsAt)} (${dateLong(c.endsAt)}).`)}</p>
                ${main ? `<div class="stage-actions"><button class="btn btn-quiet btn-sm" type="button" data-end-committee="${c.id}">${t('End now and delete accounts', 'Akhiri sekarang dan hapus akun')}</button></div>` : ''}`
                : `<p class="hint">${t(`Ended ${date(c.endedAt, true)}${c.endedWhy === 'early' ? ' (early)' : ''}. Deleted accounts: ${(c.names || []).map(esc).join(', ')}.`, `Berakhir ${date(c.endedAt, true)}${c.endedWhy === 'early' ? ' (lebih awal)' : ''}. Akun yang dihapus: ${(c.names || []).map(esc).join(', ')}.`)}</p>`}
            </li>`;
        }).join('')}</ul>` : D.empty(t('No committees yet', 'Belum ada panitia'))}
      </section>`;
  }

  function committeeModal() {
    const progs = S.db.programs.filter((p) => p.status !== 'done' && !S.db.committees.some((c) => c.program === p.id && c.status !== 'ended'));
    if (!progs.length) return toast(t('Every program already has a committee or is finished. Create a program first.', 'Semua program sudah punya panitia atau sudah selesai. Buat program dulu.'), 'bad');
    const start = new Date(); const end = new Date(Date.now() + 30 * 864e5);
    const row = (i) => `<li class="crow"><input class="field" data-cm="name" placeholder="${t('Name', 'Nama')}" aria-label="${t('Name', 'Nama')} ${i + 1}"><input class="field" data-cm="title" placeholder="${t('Role, e.g. Committee chair', 'Jabatan, mis. Ketua panitia')}" aria-label="${t('Role', 'Jabatan')} ${i + 1}"><input class="field" data-cm="phone" placeholder="WhatsApp" inputmode="tel" aria-label="WhatsApp ${i + 1}"></li>`;
    modal({
      wide: true,
      title: t('Form an event committee', 'Bentuk panitia acara'),
      body: `
        <div class="form-grid">
          <div class="span-2"><label class="lbl" for="cm-name">${t('Committee name', 'Nama panitia')}</label><input id="cm-name" class="field" placeholder="${t('e.g. Panitia Qurban 1448 H', 'mis. Panitia Qurban 1448 H')}"></div>
          <div class="span-2"><label class="lbl" for="cm-prog">${t('Program it runs', 'Program yang dikelola')}</label><select id="cm-prog" class="field select">${progs.map((p) => `<option value="${p.id}">${esc(tx(p.name))} · ${p.status === 'draft' ? t('draft', 'draf') : t('raising', 'menggalang')}</option>`).join('')}</select></div>
          <div><label class="lbl" for="cm-start">${t('Starts', 'Mulai')}</label><input id="cm-start" class="field" type="datetime-local" value="${toLocalInput(start)}"></div>
          <div><label class="lbl" for="cm-end">${t('Ends, accounts deleted', 'Berakhir, akun dihapus')}</label><input id="cm-end" class="field" type="datetime-local" value="${toLocalInput(end)}">
            <p class="hint"><button class="link-btn" type="button" data-quick="5">${t('Test: end in 5 minutes', 'Tes: berakhir 5 menit lagi')}</button></p></div>
        </div>
        <p class="lbl">${t('Temporary accounts', 'Akun sementara')}</p>
        <ol class="crows" data-crows>${[0, 1, 2].map(row).join('')}</ol>
        <button class="btn btn-quiet btn-sm" type="button" data-add-crow>${icon('plus')}${t('Add a person', 'Tambah orang')}</button>
        <div class="rule"><p class="rule-text">${t('Signatures to release one stage', 'Tanda tangan untuk mencairkan satu tahap')}</p>
          <div class="rule-ctl"><div class="stepper"><button type="button" data-cstep="-1">−</button><span class="mono" data-capprove>2</span><button type="button" data-cstep="1">+</button></div><span class="rule-of mono" data-cof>${t('of', 'dari')} 3</span></div></div>
        <div class="sum-note">${icon('info')}<p>${t('The main board becomes supervisor for this program: it sees everything but cannot sign. Approval returns to the main board when the committee ends, so nothing gets stuck.', 'Pengurus utama menjadi pengawas program ini: bisa melihat semuanya tapi tidak bisa tanda tangan. Persetujuan kembali ke pengurus utama saat panitia berakhir, jadi tidak ada dana yang tersangkut.')}</p></div>
        <p class="form-err" data-err role="alert"></p>`,
      onMount(root) {
        let approve = 2;
        const people = () => [...root.querySelectorAll('.crow')].filter((r) => r.querySelector('[data-cm="name"]').value.trim()).length;
        const sync = () => { const n = Math.max(people(), 2); approve = Math.min(Math.max(approve, 2), n); root.querySelector('[data-capprove]').textContent = approve; root.querySelector('[data-cof]').textContent = `${t('of', 'dari')} ${people()}`; };
        root.addEventListener('input', sync);
        root.addEventListener('click', (e) => {
          if (e.target.closest('[data-add-crow]')) { const ol = root.querySelector('[data-crows]'); ol.insertAdjacentHTML('beforeend', row(ol.children.length)); }
          const st = e.target.closest('[data-cstep]'); if (st) { approve += +st.dataset.cstep; sync(); }
          const q = e.target.closest('[data-quick]'); if (q) { root.querySelector('#cm-start').value = toLocalInput(new Date()); root.querySelector('#cm-end').value = toLocalInput(new Date(Date.now() + 5 * 60000)); }
        });
        root.__approve = () => approve;
        sync();
      },
      actions: [
        { label: t('Cancel', 'Batal') },
        {
          label: t('Create committee', 'Buat panitia'), kind: 'primary', onClick: (close, root) => {
            const members = [...root.querySelectorAll('.crow')].map((r) => ({ name: r.querySelector('[data-cm="name"]').value, title: r.querySelector('[data-cm="title"]').value, phone: r.querySelector('[data-cm="phone"]').value }));
            const name = root.querySelector('#cm-name').value.trim();
            const err = root.querySelector('[data-err]');
            if (!name) { err.textContent = t('Name the committee.', 'Beri nama panitia.'); return false; }
            const res = S.createCommittee({ name, program: root.querySelector('#cm-prog').value, startsAt: new Date(root.querySelector('#cm-start').value).toISOString(), endsAt: new Date(root.querySelector('#cm-end').value).toISOString(), members, approve: root.__approve() });
            const msg = { few: t('Add at least two people.', 'Tambahkan minimal dua orang.'), rule: t('The rule needs at least 2 signatures and no more than the number of people.', 'Aturan butuh minimal 2 tanda tangan dan tidak lebih dari jumlah orang.'), dates: t('The end must be after the start, and in the future.', 'Waktu berakhir harus setelah mulai, dan di masa depan.'), taken: t('That program already has a committee.', 'Program itu sudah punya panitia.'), role: t('Only the main board can form committees.', 'Hanya pengurus utama yang bisa membentuk panitia.'), program: t('Pick a program that isn’t finished.', 'Pilih program yang belum selesai.'), limit: t(`Your plan allows ${S.limits().committees} active committee(s) at once. End one, or try Premium under Plan.`, `Paket Anda membolehkan ${S.limits().committees} panitia aktif sekaligus. Akhiri salah satu, atau coba Premium di menu Paket.`) };
            if (res.error) { err.textContent = msg[res.error] || res.error; return false; }
            toast(t('Committee formed. Its members appear in “test as”.', 'Panitia dibentuk. Anggotanya muncul di pilihan “coba sebagai”.'));
          },
        },
      ],
    });
  }

  V.board = {
    title: () => t('Board and preset', 'Pengurus dan preset'),
    render(ctx) {
      if (!ps || ps.lang !== window.IJ.lang && !ps.touched) initEditor();
      const g = S.db.governance; const me = S.me(); const main = S.isMain(me);
      const prop = S.db.proposals.find((x) => x.status === 'open');
      return `
        <div class="page-head"><p class="eyebrow">${t('Board and preset', 'Pengurus dan preset')}</p><h1>${t('Who approves, and how many', 'Siapa yang menyetujui, dan berapa orang')}</h1>
          <p class="lead">${t('Every community already has its own way of deciding on funds. This page holds yours.', 'Setiap komunitas sudah punya cara sendiri dalam memutuskan dana. Halaman ini menyimpan cara Anda.')}</p></div>
        <section class="panel current-rule">
          <div><p class="eyebrow">${t('In force now', 'Berlaku sekarang')}</p><h2>${tx(D.PRESET_NAMES[g.preset])} · <span class="mono">${g.approve} ${t('of', 'dari')} ${S.approvers().length}</span></h2>
            <p class="panel-sub">${t('Main board members with approval rights. Their names and contacts are edited in the house profile.', 'Pengurus utama yang berhak menyetujui. Nama dan kontaknya diubah di profil rumah ibadah.')}</p></div>
          <ul class="people">${S.approvers().map((m) => `<li>${avatar(m, 'avatar-sm')}<span><b>${esc(m.name)}</b><span class="subtle">${esc(tx(m.title))}</span></span></li>`).join('')}</ul>
          <a class="link-quiet" href="#/profile">${t('Edit people in the house profile', 'Ubah orang di profil rumah ibadah')}</a>
        </section>
        ${prop ? `<a class="notice" href="#/approvals?tab=${prop.approvals.some((a) => a.by === me.id) ? 'others' : ''}">${icon('info')}<span>${t(`A rule change by ${S.member(prop.by)?.name || '—'} is waiting: ${prop.approvals.length} of ${g.approve} approvals.`, `Perubahan aturan dari ${S.member(prop.by)?.name || '—'} sedang menunggu: ${prop.approvals.length} dari ${g.approve} persetujuan.`)}</span>${icon('right')}</a>` : ''}
        ${committeesHtml()}
        <h2 class="section-h">${main ? t('Propose a different rule', 'Usulkan aturan lain') : t('Rule details', 'Rincian aturan')}</h2>
        ${main ? '' : `<p class="muted-p">${t('Temporary accounts can read the rule but not change it.', 'Akun sementara bisa membaca aturan tapi tidak bisa mengubahnya.')}</p>`}
        ${editorHtml(!main)}`;
    },
    mount(root, ctx) {
      document.body.classList.toggle('has-dock', S.isMain(S.me()));
      if (ctx.query.get('section') === 'committees') setTimeout(() => root.querySelector('#committees')?.scrollIntoView({ block: 'start' }), 0);
      const redraw = () => { ps.touched = true; window.IJDash.rerender(); };
      root.addEventListener('click', async (e) => {
        if (e.target.closest('[data-new-committee]')) return committeeModal();
        const end = e.target.closest('[data-end-committee]');
        if (end) {
          const c = S.committee(end.dataset.endCommittee);
          return modal({
            title: t('End this committee now?', 'Akhiri panitia ini sekarang?'),
            body: `<p class="muted-p">${t(`The temporary accounts of ${esc(c.name)} are deleted now. Approvals they gave on stages that are still waiting stop counting, and the main board approves the program from here on.`, `Akun sementara ${esc(c.name)} dihapus sekarang. Persetujuan mereka pada tahap yang masih menunggu tidak dihitung lagi, dan pengurus utama yang menyetujui program ini selanjutnya.`)}</p>`,
            actions: [{ label: t('Cancel', 'Batal') }, { label: t('End and delete', 'Akhiri dan hapus'), kind: 'danger', onClick: () => { S.endCommittee(c.id); window.IJDash.rerender(); toast(t('Committee ended. Accounts deleted.', 'Panitia diakhiri. Akun dihapus.')); } }],
          });
        }
        const f = e.target.closest('[data-faith]');
        if (f) { loadEditor(f.dataset.faith, FAITH_ROLES[f.dataset.faith][0]); return redraw(); }
        const p = e.target.closest('[data-preset]');
        if (p) { loadEditor(ps.faith, p.dataset.preset); return redraw(); }
        const li = e.target.closest('[data-i]');
        const st = e.target.closest('[data-step]');
        if (st && li) { const r = ps.roles[+li.dataset.i]; r.seats = Math.min(9, Math.max(1, r.seats + +st.dataset.step)); return redraw(); }
        if (e.target.closest('[data-del]') && li) { ps.roles.splice(+li.dataset.i, 1); return redraw(); }
        if (e.target.closest('[data-add-role]')) { ps.roles.push({ name: '', gloss: '', seats: 1, can: 'approve' }); redraw(); return setTimeout(() => document.getElementById('rn' + (ps.roles.length - 1))?.focus(), 0); }
        const rule = e.target.closest('[data-rule]');
        if (rule) { ps[rule.dataset.rule] += +rule.dataset.d; return redraw(); }
        const pr = e.target.closest('[data-propose]');
        if (pr) {
          await passkey(pr);
          S.propose({ faith: ps.faith, preset: ps.preset, approve: ps.approve, confirm: ps.confirm, mustInclude: ps.mustInclude, roles: ps.roles.map((r) => ({ ...r })) });
          ps = null;
          window.IJDash.rerender();
          toast(S.db.proposals[S.db.proposals.length - 1].status === 'applied'
            ? t('Applied. It is in force for new programs.', 'Diterapkan. Berlaku untuk program baru.')
            : t('Proposed. It applies once enough of the current board approves.', 'Diusulkan. Berlaku setelah cukup pengurus sekarang menyetujui.'));
        }
      });
      root.addEventListener('input', (e) => {
        const li = e.target.closest('[data-i]'); const k = e.target.dataset.field;
        if (li && (k === 'name' || k === 'gloss')) { ps.roles[+li.dataset.i][k] = e.target.value; ps.touched = true; refreshSummary(root); }
      });
      root.addEventListener('change', (e) => {
        const li = e.target.closest('[data-i]');
        if (li && e.target.dataset.field === 'can') { ps.roles[+li.dataset.i].can = e.target.value; redraw(); }
        if (e.target.matches('[data-must]')) { ps.mustInclude = e.target.value; redraw(); }
      });
      return () => document.body.classList.remove('has-dock');
    },
  };

  // Update only the summary while typing, so the input keeps focus
  function refreshSummary(root) {
    const tmp = document.createElement('div');
    tmp.innerHTML = editorHtml(false);
    const fresh = tmp.querySelector('.summary');
    root.querySelector('[data-editor] .summary').replaceWith(fresh);
    const dock = tmp.querySelector('.dock');
    if (dock) root.querySelector('.dock')?.replaceWith(dock);
  }

  // ---------- House profile ----------
  let pd = null; // profile draft: { house, members, dirty }
  const editableHouse = (h) => ({ faith: h.faith, founded: h.founded, families: h.families, entity: h.entity, registration: h.registration, about: tx(h.about), activities: tx(h.activities), cover: h.cover, gallery: [...(h.gallery || [])] });
  const startDraft = () => {
    pd = { house: editableHouse(S.db.house), members: S.db.members.filter((m) => !m.temp).map((m) => ({ ...m, title: tx(m.title) })), dirty: false, lang: window.IJ.lang };
  };

  function nameModal() {
    const st = S.nameStatus();
    const h = S.db.house;
    const freeNow = st.free;
    modal({
      title: t('Change the name', 'Ganti nama'),
      body: `
        <ul class="rules-list">
          <li class="${st.freeUsed >= 1 ? 'done' : ''}">${t('1st change: free, at least 3 months after registering', 'Ganti ke-1: gratis, minimal 3 bulan setelah mendaftar')}</li>
          <li class="${st.freeUsed >= 2 ? 'done' : ''}">${t('2nd change: free, at least 6 months after the last change', 'Ganti ke-2: gratis, minimal 6 bulan setelah ganti terakhir')}</li>
          <li class="${st.freeUsed >= 3 ? 'done' : ''}">${t('3rd change: free, at least 12 months after the last change', 'Ganti ke-3: gratis, minimal 12 bulan setelah ganti terakhir')}</li>
          <li>${t('Sooner, or a 4th change: reviewed by intereliJ central admin, with a fee', 'Lebih cepat, atau ganti ke-4: direview admin pusat intereliJ, berbayar')}</li>
        </ul>
        <div class="banner ${freeNow ? '' : 'banner-warn'}">${icon('info')}<p>${freeNow
          ? t(`This change is free. You have ${st.freeLeft} free ${st.freeLeft === 1 ? 'change' : 'changes'} left.`, `Perubahan ini gratis. Sisa ${st.freeLeft} kali ganti gratis.`)
          : st.reason === 'limit' ? t('All 3 free changes are used. This one goes to central review and has a fee.', 'Ketiga jatah gratis sudah terpakai. Perubahan ini masuk review pusat dan berbayar.')
            : t(`The next free change opens on ${dateLong(st.earliest)}. Changing now goes to central review and has a fee.`, `Ganti gratis berikutnya mulai ${dateLong(st.earliest)}. Ganti sekarang masuk review pusat dan berbayar.`)}</p></div>
        <label class="lbl" for="nm-new">${t('New name', 'Nama baru')}</label>
        <input id="nm-new" class="field" value="${esc(h.name)}" maxlength="80">
        ${freeNow ? '' : `<label class="lbl" for="nm-why">${t('Why it can’t wait (for the reviewer)', 'Kenapa tidak bisa menunggu (untuk peninjau)')}</label><textarea id="nm-why" class="field area" rows="2"></textarea>
        <p class="hint">${t('The fee is set by central admin after review. The name doesn’t change until the request is approved.', 'Biaya ditentukan admin pusat setelah review. Nama belum berubah sampai pengajuan disetujui.')}</p>`}
        <p class="hint">${t('Donors see past names on the public page, so a rename can’t hide history.', 'Donatur melihat nama-nama sebelumnya di halaman publik, jadi ganti nama tidak bisa menyembunyikan riwayat.')}</p>`,
      actions: [
        { label: t('Cancel', 'Batal') },
        {
          label: freeNow ? t('Change name', 'Ganti nama') : t('Send for review', 'Kirim untuk review'), kind: 'primary', onClick: (close, root) => {
            const res = S.changeName(root.querySelector('#nm-new').value, root.querySelector('#nm-why')?.value.trim());
            if (res.error === 'same') { toast(t('Type a different name.', 'Ketik nama yang berbeda.'), 'bad'); return false; }
            if (res.error === 'pending') { toast(t('A name request is already waiting for review.', 'Masih ada pengajuan nama yang menunggu review.'), 'bad'); return false; }
            if (res.error) { toast(t('Only the chair or secretary can do this.', 'Hanya ketua atau sekretaris yang bisa melakukan ini.'), 'bad'); return false; }
            window.IJDash.rerender();
            toast(res.review ? t('Sent to central review.', 'Dikirim ke review pusat.') : t('Name changed.', 'Nama sudah diganti.'));
          },
        },
      ],
    });
  }

  function branchModal() {
    const me = S.me();
    const others = S.approvers().filter((m) => m.id !== me.id);
    modal({
      wide: true,
      title: t('Request a new location (branch)', 'Ajukan lokasi baru (cabang)'),
      body: `
        <div class="banner">${icon('info')}<p>${t(`The location of ${esc(S.db.house.name)} can’t be changed. A new location is a branch with its own approvers. You can’t approve this request, and in the branch you’ll be an observer only, so no one gathers too many keys or too much to sign.`, `Lokasi ${esc(S.db.house.name)} tidak bisa diubah. Lokasi baru adalah cabang dengan penyetujunya sendiri. Anda tidak bisa menyetujui pengajuan ini, dan di cabang Anda hanya menjadi pengamat, supaya tidak ada yang memegang terlalu banyak kunci atau terlalu banyak yang harus ditandatangani.`)}</p></div>
        <div class="form-grid">
          <div class="span-2"><label class="lbl" for="br-name">${t('Branch name', 'Nama cabang')}</label><input id="br-name" class="field" placeholder="${t('e.g. Musala Al-Ikhlas Dusun Karanganyar', 'mis. Musala Al-Ikhlas Dusun Karanganyar')}"></div>
          <div class="span-2"><label class="lbl" for="br-addr">${t('Street address', 'Alamat')}</label><input id="br-addr" class="field"></div>
          <div><label class="lbl" for="br-city">${t('Regency or city', 'Kabupaten atau kota')}</label><input id="br-city" class="field" value="${esc(S.db.house.city)}"></div>
          <div><label class="lbl" for="br-prov">${t('Province', 'Provinsi')}</label><input id="br-prov" class="field" value="${esc(S.db.house.province)}"></div>
          <div><label class="lbl" for="br-lat">${t('Latitude', 'Lintang')}</label><input id="br-lat" class="field mono" inputmode="decimal" placeholder="-7.64"></div>
          <div><label class="lbl" for="br-lng">${t('Longitude', 'Bujur')}</label><input id="br-lng" class="field mono" inputmode="decimal" placeholder="109.25"></div>
          <div class="span-2"><label class="lbl" for="br-why">${t('Why a branch is needed', 'Kenapa perlu cabang')}</label><textarea id="br-why" class="field area" rows="2"></textarea></div>
        </div>
        <p class="lbl">${t('Proposed approvers for the branch (at least 2, not you)', 'Usulan penyetuju cabang (minimal 2, bukan Anda)')}</p>
        <div class="form-grid" data-br-people>
          ${[0, 1, 2].map((i) => `<div><input class="field" data-br-person placeholder="${t('Name', 'Nama')} ${i + 1}" aria-label="${t('Approver', 'Penyetuju')} ${i + 1}"></div>`).join('')}
        </div>
        <p class="form-err" data-load role="status"></p>
        <p class="hint">${t(`Approved by ${S.branchNeed({ by: me.id })} of: ${others.map((m) => esc(m.name)).join(', ')}.`, `Disetujui oleh ${S.branchNeed({ by: me.id })} dari: ${others.map((m) => esc(m.name)).join(', ')}.`)}</p>`,
      onMount(root) {
        root.querySelector('[data-br-people]').addEventListener('input', () => {
          const heavy = [...root.querySelectorAll('[data-br-person]')].map((i) => i.value.trim()).filter((n) => n && S.approverLoad(n) >= 2);
          root.querySelector('[data-load]').textContent = heavy.length ? t(`${heavy.join(', ')} already approves in 2 or more places. Spreading keys keeps money from getting stuck.`, `${heavy.join(', ')} sudah menjadi penyetuju di 2 tempat atau lebih. Membagi kunci mencegah dana tersangkut.`) : '';
        });
      },
      actions: [
        { label: t('Cancel', 'Batal') },
        {
          label: t('Send to the board', 'Kirim ke pengurus'), kind: 'primary', onClick: (close, root) => {
            const v = (id) => root.querySelector(id).value.trim();
            if (!v('#br-name') || !v('#br-addr')) { toast(t('Fill in the branch name and address.', 'Isi nama dan alamat cabang.'), 'bad'); return false; }
            const res = S.requestBranch({ name: v('#br-name'), address: v('#br-addr'), city: v('#br-city'), province: v('#br-prov'), lat: parseFloat(v('#br-lat')) || null, lng: parseFloat(v('#br-lng')) || null, reason: v('#br-why'), approvers: [...root.querySelectorAll('[data-br-person]')].map((i) => i.value) });
            if (res.error === 'self') { toast(t('You can’t be an approver of a branch you request.', 'Anda tidak bisa menjadi penyetuju cabang yang Anda ajukan.'), 'bad'); return false; }
            if (res.error === 'few') { toast(t('Name at least two approvers.', 'Isi minimal dua penyetuju.'), 'bad'); return false; }
            if (res.error) { toast(t('Only the main board can request branches.', 'Hanya pengurus utama yang bisa mengajukan cabang.'), 'bad'); return false; }
            window.IJDash.rerender();
            toast(t('Sent. Another board member has to approve it.', 'Terkirim. Pengurus lain harus menyetujuinya.'));
          },
        },
      ],
    });
  }

  V.profile = {
    live: false,
    title: () => t('House profile', 'Profil rumah ibadah'),
    render(ctx) {
      if (!pd || (!pd.dirty && pd.lang !== window.IJ.lang)) startDraft();
      const me = S.me();
      const can = S.canEditProfile(me);
      const h = S.db.house; const d = pd.house;
      const dis = can ? '' : 'disabled';
      const st = S.nameStatus();
      const pendingName = h.nameRequests.filter((r) => r.status === 'review');
      const brReq = S.db.branchRequests.filter((r) => r.status === 'open');
      const field = (id, lbl, val, extra = '') => `<div><label class="lbl" for="${id}">${lbl}</label><input id="${id}" class="field" value="${esc(val ?? '')}" ${extra} ${dis}></div>`;
      return `
        <div class="page-head row"><div><p class="eyebrow">${t('House profile', 'Profil rumah ibadah')}</p><h1>${esc(h.name)}</h1>
          <p class="lead">${t('This is what donors see before they give. Only the chair and the secretary can edit it.', 'Inilah yang dilihat donatur sebelum berdonasi. Hanya ketua dan sekretaris yang bisa mengubahnya.')}</p>
          <p class="meta-line">${t('Last updated by', 'Terakhir diubah oleh')} ${D.who(h.updatedBy)} · ${date(h.updatedAt, true)}</p></div>
          <a class="btn btn-quiet" href="public.html?h=${S.activeId()}" target="_blank" rel="noopener">${icon('eye')}${t('See it as donors do', 'Lihat seperti donatur')}</a></div>
        ${can ? '' : `<div class="banner banner-warn">${icon('lock')}<p>${t(`You’re signed in as ${esc(me.name)} (${esc(tx(me.title))}). Only the chair and the secretary can edit this page. Switch person at the bottom of the menu to try it.`, `Anda masuk sebagai ${esc(me.name)} (${esc(tx(me.title))}). Hanya ketua dan sekretaris yang bisa mengubah halaman ini. Ganti orang di bagian bawah menu untuk mencobanya.`)}</p></div>`}

        <section class="panel">
          <h2 class="form-h">${t('Photos', 'Foto')}</h2>
          <div class="cover-edit ${d.cover ? 'has-img' : ''}">
            ${d.cover ? `<img src="${d.cover}" alt="${t('Cover photo', 'Foto sampul')}">` : `<div class="cover-empty">${icon('camera')}<p>${t('A wide photo of the building, taken from the front in daylight, works best.', 'Foto lebar bangunan dari depan di siang hari paling bagus.')}</p></div>`}
            ${can ? `<div class="cover-actions"><label class="btn btn-quiet btn-sm">${icon('camera')}${d.cover ? t('Replace cover', 'Ganti sampul') : t('Add cover photo', 'Tambah foto sampul')}<input type="file" accept="image/*" data-photo="cover" hidden></label>${d.cover ? `<button class="btn btn-quiet btn-sm" type="button" data-remove-cover>${icon('trash')}${t('Remove', 'Hapus')}</button>` : ''}</div>` : ''}
          </div>
          ${h.photoNote && d.cover === h.cover ? `<p class="hint">${esc(tx(h.photoNote))} ${t('Upload your own photo to replace it.', 'Unggah foto sendiri untuk menggantinya.')}</p>` : ''}
          <p class="lbl">${t('Gallery', 'Galeri')} <span class="subtle">${d.gallery.length}/${S.limits().gallery}</span>${S.plan() === 'free' ? ` <a class="tag tag-premium" href="#/plan">${t('12 with Premium', '12 dengan Premium')}</a>` : ''}</p>
          <ul class="gallery">
            ${d.gallery.map((src, i) => `<li><img src="${src}" alt="">${can ? `<button class="icon-btn gal-del" type="button" data-gal-del="${i}" aria-label="${t('Remove photo', 'Hapus foto')}">${icon('close')}</button>` : ''}</li>`).join('')}
            ${can && d.gallery.length < S.limits().gallery ? `<li><label class="gal-add">${icon('plus')}<span>${t('Add photo', 'Tambah foto')}</span><input type="file" accept="image/*" data-photo="gallery" multiple hidden></label></li>` : ''}
          </ul>
        </section>

        <section class="panel">
          <h2 class="form-h">${t('Name and details', 'Nama dan rincian')}</h2>
          <div class="name-row">
            <div><p class="lbl">${t('Name', 'Nama')}</p><p class="name-now">${esc(h.name)}</p>
              <p class="hint">${st.freeLeft ? t(`${st.freeLeft} free ${st.freeLeft === 1 ? 'change' : 'changes'} left`, `Sisa ${st.freeLeft} kali ganti gratis`) : t('No free changes left', 'Jatah ganti gratis habis')}${st.free ? ' · ' + t('free change available now', 'bisa ganti gratis sekarang') : st.earliest ? ' · ' + t('next free change', 'ganti gratis berikutnya') + ' ' + dateLong(st.earliest) : ''}</p></div>
            ${can ? `<button class="btn btn-quiet btn-sm" type="button" data-rename ${st.pending ? 'disabled' : ''}>${icon('edit')}${t('Change name', 'Ganti nama')}</button>` : ''}
          </div>
          ${pendingName.map((r) => `<div class="banner banner-warn">${icon('info')}<p>${t(`“${esc(r.to)}” is waiting for central review (${r.reason === 'limit' ? 'free changes used up' : 'sooner than the free schedule'}). Fee set by central admin.`, `“${esc(r.to)}” menunggu review pusat (${r.reason === 'limit' ? 'jatah gratis habis' : 'lebih cepat dari jadwal gratis'}). Biaya ditentukan admin pusat.`)}</p>
            <span class="proto-actions"><span class="tag">${t('Prototype', 'Prototipe')}</span><button class="link-btn" type="button" data-decide="${r.id}" data-ok="1">${t('approve as central', 'setujui sebagai pusat')}</button><button class="link-btn" type="button" data-decide="${r.id}" data-ok="0">${t('decline', 'tolak')}</button></span></div>`).join('')}
          ${h.nameHistory.length ? `<p class="hint">${t('Earlier names', 'Nama sebelumnya')}: ${h.nameHistory.map((x) => `${esc(x.from)} (${t('until', 'sampai')} ${date(x.at)}${x.paid ? ', ' + t('reviewed', 'direview') : ''})`).join(' · ')}</p>` : ''}
          <div class="form-grid">
            <div><label class="lbl" for="pf-faith">${t('Type', 'Jenis')}</label><select id="pf-faith" class="field select" data-h="faith" ${dis}>${Object.entries(FAITHS).map(([k, f]) => `<option value="${k}"${k === d.faith ? ' selected' : ''}>${f.label} · ${tx(f.sub)}</option>`).join('')}</select></div>
            ${field('pf-founded', t('Year founded', 'Tahun berdiri'), d.founded, 'data-h="founded" inputmode="numeric" maxlength="4"')}
            ${field('pf-families', t('Families in the congregation (approx.)', 'Jumlah keluarga jamaah (kira-kira)'), d.families, 'data-h="families" inputmode="numeric"')}
            ${field('pf-entity', t('Legal entity', 'Badan hukum'), d.entity, 'data-h="entity"')}
            <div class="span-2">${field('pf-reg', t('Registration number (AHU)', 'Nomor pengesahan (AHU)'), d.registration, 'data-h="registration"')}</div>
          </div>
        </section>

        <section class="panel">
          <h2 class="form-h">${t('About', 'Tentang')}</h2>
          <label class="lbl" for="pf-about">${t('Description for donors', 'Keterangan untuk donatur')}</label>
          <textarea id="pf-about" class="field area" rows="5" maxlength="700" data-h="about" ${dis}>${esc(d.about)}</textarea>
          <p class="hint" data-about-n>${d.about.length}/700</p>
          <label class="lbl" for="pf-act">${t('Regular activities and times', 'Kegiatan rutin dan waktunya')}</label>
          <textarea id="pf-act" class="field area" rows="2" maxlength="300" data-h="activities" ${dis}>${esc(d.activities)}</textarea>
        </section>

        <section class="panel" id="location">
          <header class="panel-head"><div><h2 class="form-h">${t('Location', 'Lokasi')}</h2><p class="panel-sub">${icon('lock', 'inline-ic')}${t('Locked. The location of a house of worship can’t be changed; a new location is a branch.', 'Dikunci. Lokasi rumah ibadah tidak bisa diubah; lokasi baru adalah cabang.')}</p></div>
            ${S.isMain(me) ? `<button class="btn btn-quiet btn-sm" type="button" data-branch>${icon('branch')}${t('Request a branch', 'Ajukan cabang')}</button>` : ''}</header>
          <div class="loc">
            <dl class="kv">
              <div><dt>${t('Address', 'Alamat')}</dt><dd>${esc(h.address)}</dd></div>
              <div><dt>${t('Village, district', 'Desa, kecamatan')}</dt><dd>${esc(h.village)}, ${esc(h.district)}</dd></div>
              <div><dt>${t('Regency, province', 'Kabupaten, provinsi')}</dt><dd>${esc(h.city)}, ${esc(h.province)}</dd></div>
              <div><dt>${t('Coordinates', 'Koordinat')}</dt><dd class="mono">${h.lat}, ${h.lng} · <a href="${h.mapsUrl || mapLink(h.lat, h.lng)}" target="_blank" rel="noopener">${t('Open in Google Maps', 'Buka di Google Maps')}</a></dd></div>
            </dl>
            <iframe class="map" title="${t('Map', 'Peta')}" loading="lazy" src="${mapEmbed(h.lat, h.lng)}"></iframe>
          </div>
          <h3 class="sub-h" id="branches">${t('Branches', 'Cabang')}</h3>
          ${S.db.branches.length ? `<ul class="blist">${S.db.branches.map((b) => `<li><b>${esc(b.name)}</b><span class="subtle">${esc(b.address)}, ${esc(b.city)} · ${t('approvers', 'penyetuju')}: ${b.approvers.map(esc).join(', ')} · ${t('observer', 'pengamat')}: ${b.observers.map(esc).join(', ')}</span></li>`).join('')}</ul>` : `<p class="muted-p">${t('No branches yet.', 'Belum ada cabang.')}</p>`}
          ${brReq.length ? `<a class="notice" href="#/approvals${brReq.some((r) => S.canApproveBranch(me, r)) ? '' : '?tab=others'}">${icon('info')}<span>${brReq.length} ${t('branch request waiting for approval', 'pengajuan cabang menunggu persetujuan')}</span>${icon('right')}</a>` : ''}
        </section>

        <section class="panel">
          <header class="panel-head"><div><h2 class="form-h">${t('Board and contacts', 'Pengurus dan kontak')}</h2><p class="panel-sub">${t('Donors can reach the people marked public. Approval rights are changed in Board and preset, not here.', 'Donatur bisa menghubungi orang yang ditandai publik. Hak menyetujui diubah di Pengurus dan preset, bukan di sini.')}</p></div></header>
          <ol class="contacts">${pd.members.map((m, i) => `
            <li class="contact" data-m="${i}">
              <div class="contact-photo">${avatar(m, 'avatar-lg')}${can ? `<label class="photo-btn" aria-label="${t('Change photo', 'Ganti foto')}">${icon('camera')}<input type="file" accept="image/*" data-photo="member" hidden></label>` : ''}</div>
              <div class="contact-fields form-grid">
                <div><label class="lbl" for="mn${i}">${t('Name', 'Nama')}</label><input id="mn${i}" class="field" data-mf="name" value="${esc(m.name)}" ${dis}></div>
                <div><label class="lbl" for="mt${i}">${t('Role', 'Jabatan')}</label><input id="mt${i}" class="field" data-mf="title" value="${esc(m.title)}" ${dis}></div>
                <div><label class="lbl" for="mp${i}">WhatsApp</label><input id="mp${i}" class="field" data-mf="phone" value="${esc(m.phone)}" inputmode="tel" ${dis}></div>
                <div><label class="lbl" for="me${i}">Email</label><input id="me${i}" class="field" data-mf="email" value="${esc(m.email)}" inputmode="email" ${dis}></div>
              </div>
              <div class="contact-side">
                ${m.can === 'approve' ? `<span class="tag">${icon('lock', 'inline-ic')}${t('Approves releases', 'Menyetujui pencairan')}</span>` : ''}
                <label class="switch"><input type="checkbox" data-mf="public" ${m.public ? 'checked' : ''} ${dis}><span>${t('Show on public page', 'Tampil di halaman publik')}</span></label>
                ${can && m.can !== 'approve' ? `<button class="link-btn danger" type="button" data-m-del="${i}">${t('Remove', 'Hapus')}</button>` : ''}
              </div>
            </li>`).join('')}</ol>
          ${can ? `<button class="btn btn-quiet btn-sm" type="button" data-m-add>${icon('plus')}${t('Add a contact, e.g. imam or caretaker', 'Tambah kontak, mis. imam atau marbot')}</button>` : ''}
        </section>

        ${can ? `<div class="savebar${pd.dirty ? ' is-on' : ''}" data-savebar><p>${t('Unsaved changes', 'Ada perubahan yang belum disimpan')}</p><button class="btn btn-quiet btn-sm" type="button" data-discard>${t('Discard', 'Buang')}</button><button class="btn btn-primary btn-sm" type="button" data-save-profile>${t('Save', 'Simpan')}</button></div>` : ''}`;
    },
    mount(root, ctx) {
      if (ctx.query.get('section') === 'branches') setTimeout(() => root.querySelector('#branches')?.scrollIntoView({ block: 'center' }), 0);
      const dirty = () => { pd.dirty = true; root.querySelector('[data-savebar]')?.classList.add('is-on'); };
      root.addEventListener('input', (e) => {
        const k = e.target.dataset.h;
        if (k) { pd.house[k] = e.target.value; if (k === 'about') root.querySelector('[data-about-n]').textContent = `${e.target.value.length}/700`; dirty(); }
        const mf = e.target.dataset.mf;
        if (mf && mf !== 'public') { pd.members[+e.target.closest('[data-m]').dataset.m][mf] = e.target.value; dirty(); }
      });
      root.addEventListener('change', async (e) => {
        if (e.target.dataset.mf === 'public') { pd.members[+e.target.closest('[data-m]').dataset.m].public = e.target.checked; dirty(); }
        const ph = e.target.dataset.photo;
        if (!ph) return;
        try {
          if (ph === 'cover') pd.house.cover = await readPhoto(e.target.files[0], 1600, 0.8);
          if (ph === 'gallery') for (const f of [...e.target.files].slice(0, Math.max(0, S.limits().gallery - pd.house.gallery.length))) pd.house.gallery.push(await readPhoto(f, 1200, 0.78));
          if (ph === 'member') pd.members[+e.target.closest('[data-m]').dataset.m].photo = await readPhoto(e.target.files[0], 320, 0.85);
          pd.dirty = true;
          window.IJDash.rerender();
        } catch (err) { toast(t('That file isn’t a photo we can read.', 'File itu bukan foto yang bisa dibaca.'), 'bad'); }
      });
      root.addEventListener('click', (e) => {
        if (e.target.closest('[data-remove-cover]')) { pd.house.cover = null; pd.dirty = true; window.IJDash.rerender(); }
        const g = e.target.closest('[data-gal-del]'); if (g) { pd.house.gallery.splice(+g.dataset.galDel, 1); pd.dirty = true; window.IJDash.rerender(); }
        if (e.target.closest('[data-m-add]')) { pd.members.push({ id: 'c' + Date.now().toString(36), name: '', role: 'contact', title: '', can: 'watch', phone: '', email: '', photo: null, public: true }); pd.dirty = true; window.IJDash.rerender(); setTimeout(() => document.getElementById('mn' + (pd.members.length - 1))?.focus(), 0); }
        const md = e.target.closest('[data-m-del]'); if (md) { pd.members.splice(+md.dataset.mDel, 1); pd.dirty = true; window.IJDash.rerender(); }
        if (e.target.closest('[data-rename]')) nameModal();
        if (e.target.closest('[data-branch]')) branchModal();
        const dc = e.target.closest('[data-decide]'); if (dc) { S.decideName(dc.dataset.decide, dc.dataset.ok === '1'); window.IJDash.rerender(); }
        if (e.target.closest('[data-discard]')) { startDraft(); window.IJDash.rerender(); toast(t('Changes discarded.', 'Perubahan dibuang.')); }
        if (e.target.closest('[data-save-profile]')) {
          const d = pd.house;
          if (pd.members.some((m) => !m.name.trim())) return toast(t('Every contact needs a name.', 'Setiap kontak perlu nama.'), 'bad');
          const year = +d.founded;
          if (d.founded && (year < 1000 || year > new Date().getFullYear())) return toast(t('Check the year founded.', 'Cek tahun berdiri.'), 'bad');
          const temp = S.db.members.filter((m) => m.temp);
          const members = pd.members.map((m) => {
            const orig = S.member(m.id);
            const title = orig && typeof orig.title === 'object' && tx(orig.title) === m.title ? orig.title : m.title;
            return { ...m, name: m.name.trim(), title, can: orig ? orig.can : 'watch', role: orig ? orig.role : 'contact' };
          });
          const ok = S.updateProfile({ ...d, founded: year || null, families: +String(d.families).replace(/\D/g, '') || null, about: d.about === tx(S.db.house.about) ? S.db.house.about : d.about, activities: d.activities === tx(S.db.house.activities) ? S.db.house.activities : d.activities }, [...members, ...temp]);
          if (ok) { startDraft(); window.IJDash.rerender(); toast(t('Profile saved. The public page shows it now.', 'Profil tersimpan. Halaman publik sudah menampilkannya.')); }
        }
      });
    },
  };
})();
