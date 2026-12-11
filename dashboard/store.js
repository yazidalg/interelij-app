// intereliJ prototype store. All data lives in this browser (localStorage); there is no backend.
// Sample data lives in seed.js. Bilingual seed text is stored as { en, id }; text typed by users is a plain string.
(function () {
  const KEY = 'ij-db-v5';
  const { CITIES, RATE, usdc } = window.IJSeed;
  const listeners = new Set();

  // root holds every house of worship; db points at the one being viewed
  let root = load();
  let db = root.houses[root.active] || Object.values(root.houses)[0];

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const x = JSON.parse(raw);
        if (x && x.version === 5 && x.houses) return x.premium ? x : window.IJSeed.applyDisplay(x);
      }
    } catch (e) { /* fall through to seed */ }
    return window.IJSeed.applyDisplay(window.IJSeed.build());
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(root));
    } catch (e) {
      emit({ error: 'quota' });
      return false;
    }
    emit();
    return true;
  }

  function emit(info) { listeners.forEach((fn) => fn(info || {})); }

  let viewOnly = null; // public page can look at another house without changing the dashboard's choice
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) { root = load(); db = root.houses[viewOnly || root.active]; emit({ external: true }); }
  });

  // Run fn against another house without changing which one is being viewed
  function withHouse(id, fn) { const prev = db; db = root.houses[id]; try { return fn(); } finally { db = prev; } }

  function houses() { return Object.entries(root.houses).map(([id, h]) => ({ id, name: h.house.name, faith: h.house.faith, city: h.house.city, cover: h.house.cover })); }
  const activeId = () => viewOnly || root.active;
  function useHouse(id, persist) {
    if (!root.houses[id]) return false;
    db = root.houses[id];
    if (persist) { root.active = id; viewOnly = null; save(); } else { viewOnly = id; emit(); }
    return true;
  }

  // ---------- Reads ----------
  const program = (id) => db.programs.find((p) => p.id === id);
  const member = (id) => db.members.find((m) => m.id === id);
  const me = () => member(db.me);
  // Main board: permanent members with approval rights. Committees are temporary and per program.
  const approvers = () => db.members.filter((m) => m.can === 'approve' && !m.temp);
  const committee = (id) => db.committees.find((c) => c.id === id);
  const activeCommittee = (p) => { const c = p && p.committee && committee(p.committee); return c && c.status === 'active' ? c : null; };
  const approversFor = (p) => { const c = activeCommittee(p); return c ? db.members.filter((m) => m.committee === c.id && m.can === 'approve') : approvers(); };
  const isMain = (m) => !!m && !m.temp && m.can === 'approve';
  const donationsOf = (pid) => db.donations.filter((x) => x.program === pid);
  const raised = (p) => donationsOf(p.id).reduce((n, x) => n + x.amount, 0);
  const target = (p) => p.stages.reduce((n, s) => n + s.amount, 0);
  const released = (p) => p.stages.filter((s) => s.status === 'released').reduce((n, s) => n + s.amount, 0);
  const held = (p) => raised(p) - released(p);
  const donors = (p) => donationsOf(p.id).length;
  const threshold = (p) => Math.max(1, Math.ceil(donors(p) / 3));
  const objectionsOf = (pid, sid) => db.objections.filter((o) => o.program === pid && (!sid || o.stage === sid));
  const paused = (p, s) => s.status === 'pending' && objectionsOf(p.id, s.id).length >= threshold(p) && !(s.responses || []).length;

  // ready | locked-funds | locked-order | pending | released
  function stageState(p, s) {
    if (s.status === 'released') return 'released';
    if (s.status === 'pending') return 'pending';
    const i = p.stages.indexOf(s);
    if (i > 0 && p.stages[i - 1].status !== 'released') return 'locked-order';
    if (i > 0 && !p.stages[i - 1].report) return 'locked-report';
    const need = p.stages.slice(0, i + 1).reduce((n, x) => n + x.amount, 0);
    if (p.status !== 'open') return 'locked-draft';
    if (raised(p) < need) return 'locked-funds';
    return 'ready';
  }
  const fundsMissing = (p, s) => {
    const i = p.stages.indexOf(s);
    return Math.max(0, p.stages.slice(0, i + 1).reduce((n, x) => n + x.amount, 0) - raised(p));
  };

  const canApprove = (m, p, s) => !!m && approversFor(p).some((x) => x.id === m.id) && s.status === 'pending' && !s.approvals.some((a) => a.by === m.id) && !paused(p, s);
  const canRequest = (m, p) => !!m && approversFor(p).some((x) => x.id === m.id);
  // ---------- Plans (simulated; no payment) ----------
  const LIMITS = { free: { committees: 1, gallery: 6, csv: false }, premium: { committees: 3, gallery: 12, csv: true } };
  const plan = () => db.house.plan || 'free';
  const limits = () => LIMITS[plan()];
  const canEditProfile = (m) => !!m && !m.temp && (m.role === 'chair' || m.role === 'secretary');
  const canSeeProgram = (m, p) => !m.temp || p.committee === m.committee;

  function pendingStages() {
    const out = [];
    db.programs.forEach((p) => p.stages.forEach((s) => { if (s.status === 'pending') out.push({ p, s }); }));
    return out;
  }

  // Allocate donations in order across stages, to say where each rupiah is now
  function donationStatus(x) {
    const p = program(x.program);
    const list = donationsOf(p.id).slice().sort((a, b) => a.at.localeCompare(b.at));
    let start = 0;
    for (const y of list) { if (y.code === x.code) break; start += y.amount; }
    const end = start + x.amount;
    const paid = released(p);
    let acc = 0;
    let stage = p.stages[p.stages.length - 1];
    for (const s of p.stages) { acc += s.amount; if (start < acc) { stage = s; break; } }
    const status = end <= paid ? 'paid' : start >= paid ? 'escrow' : 'partly';
    return { status, stage };
  }

  // ---------- Writes ----------
  const now = () => new Date().toISOString();
  const pushEvent = (type, data) => db.events.push({ id: 'e' + Date.now() + Math.random().toString(16).slice(2, 6), type, at: now(), ...data });
  const hex = (n) => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');

  function approveStage(pid, sid) {
    const p = program(pid); const s = p.stages.find((x) => x.id === sid); const m = me();
    if (!canApprove(m, p, s)) return { ok: false };
    s.approvals.push({ by: m.id, at: now() });
    const need = p.rule.approve;
    pushEvent('approve', { program: pid, stage: sid, by: m.id, n: s.approvals.length, need });
    let didRelease = false;
    if (s.approvals.length >= need) {
      s.status = 'released'; s.releasedAt = now(); s.tx = hex(4) + '…' + hex(4);
      pushEvent('payout', { program: pid, stage: sid, amount: s.amount, payee: s.payee ? s.payee.name : '', tx: s.tx });
      didRelease = true;
      if (p.stages.every((x) => x.status === 'released')) { p.status = 'done'; pushEvent('program', { program: pid, action: 'completed', by: m.id }); }
    }
    save();
    return { ok: true, released: didRelease, stage: s };
  }

  function holdStage(pid, sid, reason) {
    const p = program(pid); const s = p.stages.find((x) => x.id === sid);
    s.holds.push({ by: db.me, at: now(), reason });
    pushEvent('hold', { program: pid, stage: sid, by: db.me, reason });
    save();
  }

  function submitStage(pid, sid, payload) {
    const p = program(pid); const s = p.stages.find((x) => x.id === sid);
    if (stageState(p, s) !== 'ready' || !canRequest(me(), p) || !(payload.photos || []).length) return false;
    Object.assign(s, { status: 'pending', payee: payload.payee, receipt: payload.receipt, requestPhotos: payload.photos, note: payload.note, submittedBy: db.me, submittedAt: now(), approvals: [], holds: [], responses: [] });
    pushEvent('submit', { program: pid, stage: sid, by: db.me });
    save();
    return true;
  }

  // After a stage is paid, the board must post the paid receipt and photos of the result.
  // Until then the next stage of that program cannot be requested.
  function submitReport(pid, sid, data) {
    const p = program(pid); const s = p && p.stages.find((x) => x.id === sid);
    if (!s || s.status !== 'released' || s.report || !canRequest(me(), p)) return false;
    if (!(data.receipts || []).length || !(data.photos || []).length) return false;
    s.report = { by: db.me, at: now(), receipts: data.receipts, photos: data.photos, note: data.note };
    pushEvent('report', { program: pid, stage: sid, by: db.me });
    save();
    return true;
  }

  function reportsMissing() {
    const out = [];
    db.programs.forEach((p) => p.stages.forEach((s) => { if (s.status === 'released' && !s.report) out.push({ p, s }); }));
    return out;
  }

  function respond(pid, sid, text) {
    const s = program(pid).stages.find((x) => x.id === sid);
    s.responses = s.responses || [];
    s.responses.push({ by: db.me, at: now(), text });
    pushEvent('response', { program: pid, stage: sid, by: db.me });
    save();
  }

  function slugify(s) { return s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'program'; }

  function saveProgram(data, publish) {
    if (!isMain(me())) return null;
    let p = data.id && program(data.id);
    const stages = data.stages.map((s, i) => ({ id: s.id || 's' + (i + 1) + hex(3), name: s.name, amount: s.amount, status: 'locked', approvals: [], holds: [], responses: [] }));
    if (!p) {
      p = { id: 'p' + hex(6), slug: slugify(data.name), status: 'draft', name: data.name, about: data.about, createdAt: now(), rule: { approve: db.governance.approve }, stages };
      db.programs.push(p);
      pushEvent('program', { program: p.id, action: 'drafted', by: db.me });
    } else {
      if (p.status !== 'draft') return null;
      Object.assign(p, { name: data.name, about: data.about, stages, slug: slugify(data.name) });
    }
    if (publish) { p.status = 'open'; p.publishedAt = now(); pushEvent('program', { program: p.id, action: 'published', by: db.me }); }
    save();
    return p;
  }

  function publishProgram(pid) {
    const p = program(pid);
    if (p.status !== 'draft' || !isMain(me())) return;
    p.status = 'open'; p.publishedAt = now(); p.rule = { approve: db.governance.approve };
    pushEvent('program', { program: pid, action: 'published', by: db.me });
    save();
  }

  function deleteDraft(pid) {
    const p = program(pid);
    if (!p || p.status !== 'draft' || !isMain(me())) return;
    db.programs = db.programs.filter((x) => x !== p);
    db.events = db.events.filter((e) => e.program !== pid);
    save();
  }

  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function newCode() {
    let c;
    do { c = 'IJ-' + Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join(''); }
    while (db.donations.some((x) => x.code === c));
    return c;
  }

  function donate(pid, amount, city, display) {
    const p = program(pid);
    if (!p || p.status !== 'open' || raised(p) >= target(p)) return null;
    // only what the donor chose to show is stored; nothing else about them
    const x = { code: newCode(), program: pid, city, amount, usdc: usdc(amount), at: now(), display: display ? String(display).slice(0, 40) : null };
    db.donations.push(x);
    pushEvent('donation', { code: x.code, program: pid, city, amount });
    save();
    return x;
  }

  const findDonation = (code) => db.donations.find((x) => x.code === String(code || '').trim().toUpperCase());

  function object(code, pid, sid) {
    const x = findDonation(code);
    if (!x) return { error: 'unknown' };
    if (x.program !== pid) return { error: 'other-program' };
    const p = program(pid); const s = p.stages.find((y) => y.id === sid);
    if (!s || s.status !== 'pending') return { error: 'closed' };
    // stand-in for a ZK nullifier: one objection per receipt per stage, without storing the receipt
    let h = 0; for (const ch of x.code + sid) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const nullifier = 'nf-' + h.toString(16).slice(0, 6);
    if (db.objections.some((o) => o.nullifier === nullifier)) return { error: 'twice' };
    db.objections.push({ id: 'o' + hex(5), program: pid, stage: sid, nullifier, at: now() });
    pushEvent('objection', { program: pid, stage: sid });
    save();
    return { ok: true, count: objectionsOf(pid, sid).length, threshold: threshold(p) };
  }

  function propose(config) {
    if (!isMain(me())) return null;
    const open = db.proposals.find((x) => x.status === 'open');
    if (open) open.status = 'replaced';
    const prop = { id: 'g' + hex(5), config, by: db.me, at: now(), approvals: [{ by: db.me, at: now() }], status: 'open' };
    db.proposals.push(prop);
    pushEvent('proposal', { action: 'proposed', by: db.me });
    maybeApply(prop);
    save();
    return prop;
  }

  function approveProposal(id) {
    const prop = db.proposals.find((x) => x.id === id);
    if (!prop || prop.status !== 'open' || prop.approvals.some((a) => a.by === db.me) || !isMain(me())) return;
    prop.approvals.push({ by: db.me, at: now() });
    pushEvent('proposal', { action: 'approved', by: db.me });
    maybeApply(prop);
    save();
  }

  function maybeApply(prop) {
    if (prop.approvals.length >= db.governance.approve) {
      prop.status = 'applied';
      db.governance = { ...prop.config };
      pushEvent('proposal', { action: 'applied', by: db.me });
    }
  }

  function updateProfile(house, members) {
    if (!canEditProfile(me())) return false;
    // name and location are not editable here (see changeName and requestBranch)
    const { name, address, village, district, city, province, lat, lng, registeredAt, nameHistory, nameRequests, ...rest } = house;
    // an uploaded photo replaces the illustration, so its credit line goes away
    if (rest.cover !== db.house.cover) rest.photoNote = null;
    db.house = { ...db.house, ...rest, updatedBy: db.me, updatedAt: now() };
    db.members = members;
    pushEvent('profile', { by: db.me });
    return save();
  }

  // ---------- Name changes ----------
  // Free changes: the 1st no sooner than 3 months after registering, the 2nd 6 months after the last change,
  // the 3rd 12 months after. Anything sooner, or a 4th change, goes to central review and has a fee.
  const NAME_RULE_MONTHS = [3, 6, 12];
  const addMonths = (iso, n) => { const x = new Date(iso); x.setMonth(x.getMonth() + n); return x.toISOString(); };

  function nameStatus() {
    const h = db.house;
    const freeUsed = h.nameHistory.filter((x) => !x.paid).length;
    const last = h.nameHistory.length ? h.nameHistory[h.nameHistory.length - 1].at : h.registeredAt;
    const pending = h.nameRequests.find((r) => r.status === 'review');
    if (freeUsed >= NAME_RULE_MONTHS.length) return { freeUsed, freeLeft: 0, free: false, reason: 'limit', pending };
    const earliest = addMonths(last, NAME_RULE_MONTHS[freeUsed]);
    const free = new Date() >= new Date(earliest);
    return { freeUsed, freeLeft: NAME_RULE_MONTHS.length - freeUsed, months: NAME_RULE_MONTHS[freeUsed], earliest, free, reason: free ? null : 'early', pending };
  }

  function changeName(to, why) {
    if (!canEditProfile(me())) return { error: 'role' };
    to = String(to || '').trim();
    if (!to || to === db.house.name) return { error: 'same' };
    const st = nameStatus();
    if (st.pending) return { error: 'pending' };
    if (st.free) {
      db.house.nameHistory.push({ from: db.house.name, to, at: now(), by: db.me, paid: false });
      db.house.name = to;
      pushEvent('name', { action: 'changed', to, by: db.me });
      save();
      return { ok: true };
    }
    db.house.nameRequests.push({ id: 'n' + hex(5), from: db.house.name, to, why, reason: st.reason, at: now(), by: db.me, status: 'review' });
    pushEvent('name', { action: 'requested', to, by: db.me });
    save();
    return { review: true };
  }

  // Prototype only: stands in for the central admin's decision
  function decideName(id, ok) {
    const r = db.house.nameRequests.find((x) => x.id === id);
    if (!r || r.status !== 'review') return;
    r.status = ok ? 'approved' : 'declined';
    r.decidedAt = now();
    if (ok) {
      db.house.nameHistory.push({ from: db.house.name, to: r.to, at: now(), by: r.by, paid: true });
      db.house.name = r.to;
    }
    pushEvent('name', { action: ok ? 'approved' : 'declined', to: r.to });
    save();
  }

  // ---------- Branches (extra locations) ----------
  // The location of a house never changes. A new location is a branch: whoever requests it cannot approve
  // the request, and becomes a watch-only observer in the branch, so no one gathers too many keys.
  const approverLoad = (name) => {
    const n = String(name || '').trim().toLowerCase();
    let count = db.members.some((m) => m.can === 'approve' && m.name.toLowerCase() === n) ? 1 : 0;
    db.committees.forEach((c) => { if (c.status === 'active' && db.members.some((m) => m.committee === c.id && m.name.toLowerCase() === n)) count++; });
    db.branches.forEach((b) => { if (b.approvers.some((a) => a.toLowerCase() === n)) count++; });
    return count;
  };
  const branchNeed = (r) => Math.min(db.governance.approve, approvers().filter((m) => m.id !== r.by).length);

  function requestBranch(data) {
    const m = me();
    if (!isMain(m)) return { error: 'role' };
    const list = (data.approvers || []).map((x) => String(x).trim()).filter(Boolean);
    if (list.some((x) => x.toLowerCase() === m.name.toLowerCase())) return { error: 'self' };
    if (list.length < 2) return { error: 'few' };
    const r = { id: 'b' + hex(5), ...data, approvers: list, by: m.id, at: now(), approvals: [], status: 'open' };
    db.branchRequests.push(r);
    pushEvent('branch', { action: 'requested', name: r.name, by: m.id });
    save();
    return { ok: true, request: r };
  }

  const canApproveBranch = (m, r) => isMain(m) && r.status === 'open' && m.id !== r.by && !r.approvals.some((a) => a.by === m.id);

  function approveBranch(id) {
    const r = db.branchRequests.find((x) => x.id === id);
    if (!canApproveBranch(me(), r)) return;
    r.approvals.push({ by: db.me, at: now() });
    pushEvent('branch', { action: 'approved', name: r.name, by: db.me });
    if (r.approvals.length >= branchNeed(r)) {
      r.status = 'approved';
      db.branches.push({ id: 'br' + hex(5), name: r.name, address: r.address, city: r.city, province: r.province, lat: r.lat, lng: r.lng, approvers: r.approvers, observers: [member(r.by).name], createdAt: now(), request: r.id });
      pushEvent('branch', { action: 'created', name: r.name });
    }
    save();
  }

  function declineBranch(id, reason) {
    const r = db.branchRequests.find((x) => x.id === id);
    if (!r || r.status !== 'open' || r.by === db.me || !isMain(me())) return;
    r.status = 'declined'; r.declinedBy = db.me; r.reason = reason;
    pushEvent('branch', { action: 'declined', name: r.name, by: db.me });
    save();
  }

  // ---------- Event committees (temporary accounts) ----------
  // A main board member forms a committee for one event and links it to one program. While it is active, only
  // the committee approves that program's stages and the main board supervises. When it ends, the temporary
  // accounts are deleted and approval goes back to the main board, so no money is left stuck.
  function createCommittee(data) {
    const m = me();
    if (!isMain(m)) return { error: 'role' };
    const people = (data.members || []).filter((x) => x.name && x.name.trim());
    if (people.length < 2) return { error: 'few' };
    if (data.approve < 2 || data.approve > people.length) return { error: 'rule' };
    if (!data.startsAt || !data.endsAt || new Date(data.endsAt) <= new Date(data.startsAt) || new Date(data.endsAt) <= new Date()) return { error: 'dates' };
    const p = program(data.program);
    if (!p || p.status === 'done') return { error: 'program' };
    if (db.committees.some((c) => c.program === p.id && c.status !== 'ended')) return { error: 'taken' };
    if (db.committees.filter((c) => c.status !== 'ended').length >= limits().committees) return { error: 'limit' };
    const c = { id: 'cm' + hex(5), name: data.name.trim(), program: p.id, approve: data.approve, startsAt: data.startsAt, endsAt: data.endsAt, createdBy: m.id, createdAt: now(), status: 'scheduled' };
    db.committees.push(c);
    p.committee = c.id;
    people.forEach((x) => db.members.push({ id: 'k' + hex(6), name: x.name.trim(), role: 'committee', temp: true, committee: c.id, title: (x.title || '').trim() || 'Panitia', can: 'approve', phone: (x.phone || '').trim(), email: '', photo: null, public: true }));
    pushEvent('committee', { action: 'created', name: c.name, by: m.id });
    tick(true);
    save();
    return { ok: true, committee: c };
  }

  function endCommittee(id) {
    const c = committee(id);
    if (!c || c.status === 'ended' || !isMain(me())) return;
    finish(c, 'early');
    save();
  }

  function finish(c, why) {
    const ids = db.members.filter((m) => m.committee === c.id).map((m) => m.id);
    c.status = 'ended'; c.endedAt = now(); c.endedWhy = why;
    c.names = db.members.filter((m) => m.committee === c.id).map((m) => m.name);
    const p = program(c.program);
    if (p) {
      p.rule = { approve: db.governance.approve };
      // approvals by deleted accounts no longer count on stages that are still waiting
      p.stages.forEach((s) => { if (s.status === 'pending') s.approvals = s.approvals.filter((a) => !ids.includes(a.by)); });
    }
    db.members = db.members.filter((m) => m.committee !== c.id);
    if (ids.includes(db.me)) db.me = (approvers()[0] || db.members[0]).id;
    pushEvent('committee', { action: why === 'early' ? 'ended' : 'expired', name: c.name, by: why === 'early' ? db.me : undefined });
  }

  // Start scheduled committees and expire finished ones
  function tick(silent) {
    let changed = false;
    const prev = db;
    Object.values(root.houses).forEach((h) => { db = h; changed = tickOne() || changed; });
    db = prev;
    if (changed && !silent) save();
    return changed;
  }

  function tickOne() {
    let changed = false;
    const t0 = new Date();
    db.committees.forEach((c) => {
      if (c.status === 'scheduled' && new Date(c.startsAt) <= t0) {
        c.status = 'active'; changed = true;
        const p = program(c.program); if (p) p.rule = { approve: c.approve };
        pushEvent('committee', { action: 'started', name: c.name });
      }
      if (c.status !== 'ended' && new Date(c.endsAt) <= t0) { finish(c, 'expired'); changed = true; }
    });
    return changed;
  }

  function setPlan(next) {
    if (!canEditProfile(me()) || !LIMITS[next] || next === plan()) return false;
    db.house.plan = next;
    pushEvent('plan', { plan: next, by: db.me });
    save();
    return true;
  }

  function setMe(id) { db.me = id; save(); }
  function reset() { localStorage.removeItem(KEY); root = window.IJSeed.applyDisplay(window.IJSeed.build()); db = root.houses[root.active]; viewOnly = null; save(); }

  setTimeout(() => tick(), 0);
  setInterval(() => tick(), 15000);

  window.IJStore = {
    get db() { return db; }, CITIES, RATE, usdcOf: usdc, houses, activeId, useHouse, withHouse, houseIds: () => Object.keys(root.houses),
    subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    program, member, me, approvers, donationsOf, raised, target, released, held, donors, threshold, objectionsOf, paused,
    stageState, fundsMissing, canApprove, canEditProfile, pendingStages, donationStatus, findDonation,
    approveStage, holdStage, submitStage, respond, saveProgram, publishProgram, deleteDraft, donate, object, propose, approveProposal, updateProfile, setMe, reset,
    NAME_RULE_MONTHS, nameStatus, changeName, decideName,
    submitReport, reportsMissing, LIMITS, plan, limits, setPlan,
    committee, activeCommittee, approversFor, isMain, canRequest, canSeeProgram, createCommittee, endCommittee, tick,
    approverLoad, branchNeed, requestBranch, canApproveBranch, approveBranch, declineBranch,
  };
})();
