// Sample data for the prototype. The two houses of worship are real places in Tarakan (name, address and
// Google Maps coordinates are real); they are NOT registered on intereliJ. Board names, programs, donations
// and photos are sample data, and the pages say so.
(function () {
  const RATE = 16600;
  const usdc = (idr) => Math.round((idr / RATE) * 100) / 100;
  const d = (s) => new Date(s).toISOString();

  // Donor cities, chosen for Tarakan's diaspora: Sabah and Brunei next door, plus the usual migrant-work cities
  const CITIES = {
    'Tawau': { country: 'Malaysia', location: [4.2448, 117.8912] },
    'Kota Kinabalu': { country: 'Malaysia', location: [5.9804, 116.0735] },
    'Sandakan': { country: 'Malaysia', location: [5.8394, 118.1172] },
    'Kuala Lumpur': { country: 'Malaysia', location: [3.14, 101.69] },
    'Bandar Seri Begawan': { country: 'Brunei', location: [4.9031, 114.9398] },
    'Singapore': { country: 'Singapore', location: [1.35, 103.82] },
    'Taipei': { country: 'Taiwan', location: [25.03, 121.56] },
    'Hong Kong': { country: 'Hong Kong', location: [22.32, 114.17] },
    'Seoul': { country: 'South Korea', location: [37.57, 126.98] },
    'Riyadh': { country: 'Saudi Arabia', location: [24.71, 46.68] },
    'Jeddah': { country: 'Saudi Arabia', location: [21.49, 39.19] },
    'Dubai': { country: 'United Arab Emirates', location: [25.2, 55.27] },
  };

  // Labelled placeholder, so sample photos never pass for real receipts or real buildings
  const sample = (label) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#dce3d6"/>` +
    `<rect x="24" y="24" width="352" height="252" rx="14" fill="none" stroke="#06525c" stroke-opacity=".25" stroke-dasharray="6 6"/>` +
    `<circle cx="200" cy="118" r="26" fill="none" stroke="#06525c" stroke-width="10"/>` +
    `<text x="200" y="190" font-family="sans-serif" font-size="18" fill="#06525c" text-anchor="middle">${label}</text>` +
    `<text x="200" y="218" font-family="monospace" font-size="13" fill="#2f737d" text-anchor="middle">FOTO CONTOH · SAMPLE PHOTO</text></svg>`);

  // Freely licensed photos from Wikimedia Commons, loaded straight from Commons (illustrations, not the actual buildings)
  const commons = (file, w = 1600) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=${w}`;
  const filePage = (file) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, '_'))}`;

  const don = (code, program, city, amount, at) => ({ code, program, city, amount, usdc: usdc(amount), at: d(at) });
  const stage = (id, en, id_, amount, extra = {}) => ({ id, name: { en, id: id_ }, amount, status: 'locked', approvals: [], holds: [], responses: [], ...extra });

  // Build the activity log from the data, so it always matches
  function withEvents(ds) {
    const ev = [];
    const push = (type, at, data) => ev.push({ type, at, ...data });
    ds.programs.forEach((p) => {
      push('program', p.publishedAt || p.createdAt, { program: p.id, action: p.publishedAt ? 'published' : 'drafted', by: p.by });
      p.stages.forEach((s) => {
        if (s.submittedAt) push('submit', s.submittedAt, { program: p.id, stage: s.id, by: s.submittedBy });
        s.approvals.forEach((a, i) => push('approve', a.at, { program: p.id, stage: s.id, by: a.by, n: i + 1, need: p.rule.approve }));
        if (s.status === 'released') push('payout', s.releasedAt, { program: p.id, stage: s.id, amount: s.amount, payee: s.payee.name, tx: s.tx });
        if (s.report) push('report', s.report.at, { program: p.id, stage: s.id, by: s.report.by });
      });
      if (p.status === 'done') push('program', p.stages[p.stages.length - 1].report?.at || p.stages[p.stages.length - 1].releasedAt, { program: p.id, action: 'completed', by: p.by });
    });
    ds.donations.forEach((x) => push('donation', x.at, { code: x.code, program: x.program, city: x.city, amount: x.amount }));
    ds.objections.forEach((o) => push('objection', o.at, { program: o.program, stage: o.stage }));
    ds.committees.forEach((c) => push('committee', c.createdAt, { action: 'created', name: c.name, by: c.createdBy }));
    ev.sort((a, b) => a.at.localeCompare(b.at));
    ds.events = ev.map((e, i) => ({ id: 'e' + i, ...e }));
    return ds;
  }

  // ---------- Masjid Kampus Nurul Ilmi, Universitas Borneo Tarakan ----------
  function mosque() {
    const donations = [
      don('IJ-9H6B', 'roof', 'Kuala Lumpur', 750000, '2026-11-20T08:12'),
      don('IJ-3QK8', 'roof', 'Tawau', 5000000, '2026-11-21T20:05'),
      don('IJ-7PLD', 'roof', 'Kota Kinabalu', 4000000, '2026-11-22T19:40'),
      don('IJ-7K3F', 'roof', 'Taipei', 1250000, '2026-11-23T21:15'),
      don('IJ-8WQA', 'roof', 'Tawau', 4000000, '2026-11-24T18:22'),
      don('IJ-4HJS', 'roof', 'Hong Kong', 3500000, '2026-11-25T13:03'),
      don('IJ-5R1T', 'roof', 'Sandakan', 3000000, '2026-11-26T20:48'),
      don('IJ-6TZM', 'roof', 'Tawau', 3000000, '2026-11-27T22:10'),
      don('IJ-2M9Q', 'roof', 'Riyadh', 500000, '2026-11-28T16:35'),
      don('IJ-5DFE', 'roof', 'Jeddah', 2500000, '2026-11-29T17:12'),
      don('IJ-4W2N', 'roof', 'Kota Kinabalu', 5000000, '2026-11-30T19:58'),
      don('IJ-1BXR', 'roof', 'Bandar Seri Begawan', 2000000, '2026-12-01T21:30'),
      don('IJ-2VNC', 'roof', 'Tawau', 3000000, '2026-12-02T20:17'),
      don('IJ-8D4V', 'roof', 'Hong Kong', 2000000, '2026-12-08T21:47'),
      don('IJ-K2M7', 'wudu', 'Kota Kinabalu', 1000000, '2026-12-01T11:20'),
      don('IJ-P9QR', 'wudu', 'Tawau', 1500000, '2026-12-02T09:44'),
      don('IJ-T4WX', 'wudu', 'Taipei', 500000, '2026-12-03T22:05'),
      don('IJ-D8LN', 'wudu', 'Dubai', 400000, '2026-12-04T15:31'),
      don('IJ-H3VB', 'wudu', 'Hong Kong', 800000, '2026-12-05T12:12'),
      don('IJ-Z6CQ', 'wudu', 'Kuala Lumpur', 300000, '2026-12-06T08:50'),
      don('IJ-F1JY', 'wudu', 'Sandakan', 700000, '2026-12-07T20:26'),
      don('IJ-R7GS', 'wudu', 'Riyadh', 500000, '2026-12-08T17:03'),
      don('IJ-N5EU', 'wudu', 'Jeddah', 500000, '2026-12-09T14:40'),
      don('IJ-W3AK', 'isra', 'Tawau', 1000000, '2026-12-04T20:10'),
      don('IJ-B6YT', 'isra', 'Hong Kong', 1500000, '2026-12-06T13:25'),
      don('IJ-M8CX', 'isra', 'Riyadh', 500000, '2026-12-08T18:02'),
    ];
    const programs = [
      {
        id: 'roof', slug: 'renovasi-atap', status: 'open', by: 'm1',
        name: { en: 'Roof renovation', id: 'Renovasi atap' },
        about: { en: 'Sample program: replacing the leaking roof over the prayer hall, in three stages.', id: 'Program contoh: mengganti atap ruang salat yang bocor, dalam tiga tahap.' },
        createdAt: d('2026-11-18T10:00'), publishedAt: d('2026-11-19T08:00'), rule: { approve: 2 },
        stages: [
          stage('s1', 'Roofing materials', 'Material atap', 18500000, {
            status: 'released', payee: { name: 'Toko Bangunan Sumber Rejeki', type: 'store', nmid: 'ID1024…3307' }, receipt: '1 foto nota',
            requestPhotos: [sample('Nota toko bangunan')], submittedBy: 'm1', submittedAt: d('2026-12-03T08:30'),
            approvals: [{ by: 'm1', at: d('2026-12-03T09:14') }, { by: 'm2', at: d('2026-12-03T10:02') }], releasedAt: d('2026-12-03T10:05'), tx: '7c3f…a91e',
            report: { by: 'm3', at: d('2026-12-05T15:10'), receipts: [sample('Kwitansi lunas toko')], photos: [sample('Material diantar'), sample('Rangka atap baru')],
              note: { en: 'All materials arrived on Dec 4: clay tiles, battens and nails. The store’s paid receipt is attached.', id: 'Semua material tiba 4 Des: genteng tanah liat, reng dan paku. Kwitansi lunas dari toko terlampir.' } },
          }),
          stage('s2', "Builders' wages", 'Upah tukang', 12000000, {
            status: 'pending', payee: { name: 'Pak Darto', type: 'contractor', nmid: 'ID1024…8812' }, receipt: '1 foto nota',
            requestPhotos: [sample('Nota upah minggu 1–4')], note: { en: 'Four weeks for three builders, as agreed on Nov 30.', id: 'Empat minggu untuk tiga tukang, sesuai kesepakatan 30 Nov.' },
            submittedBy: 'm1', submittedAt: d('2026-12-09T08:50'), approvals: [{ by: 'm1', at: d('2026-12-09T09:20') }],
          }),
          stage('s3', 'Ceiling and paint', 'Plafon dan cat', 9000000),
        ],
      },
      {
        id: 'wudu', slug: 'perbaikan-tempat-wudu', status: 'open', by: 'm3',
        name: { en: 'Wudu area repair', id: 'Perbaikan tempat wudu' },
        about: { en: 'Sample program: new pipes, taps, tiles and a proper drain for the ablution area.', id: 'Program contoh: pipa, keran, keramik dan saluran air baru untuk tempat wudu.' },
        createdAt: d('2026-11-28T10:00'), publishedAt: d('2026-11-30T08:00'), rule: { approve: 2 },
        stages: [stage('s1', 'Pipes and taps', 'Pipa dan keran', 7000000), stage('s2', 'Tiles and drainage', 'Keramik dan saluran air', 8000000)],
      },
      {
        id: 'iftar', slug: 'buka-puasa-ramadan-1448', status: 'draft', by: 'm3',
        name: { en: 'Ramadan iftar 1448 H', id: 'Buka puasa Ramadan 1448 H' },
        about: { en: 'Sample program: iftar for students who stay on campus during Ramadan.', id: 'Program contoh: buka puasa untuk mahasiswa yang tinggal di kampus selama Ramadan.' },
        createdAt: d('2026-12-06T10:00'), rule: { approve: 2 },
        stages: [stage('s1', 'Food for 30 nights', 'Makanan untuk 30 malam', 8000000)],
      },
      {
        id: 'isra', slug: 'isra-miraj-1448', status: 'open', committee: 'cm1', by: 'k1',
        name: { en: 'Isra Mi’raj 1448 H gathering', id: 'Peringatan Isra Mi’raj 1448 H' },
        about: { en: 'Sample program: an evening talk and shared meal on 27 Rajab, run by a committee formed for this event.', id: 'Program contoh: pengajian malam dan makan bersama pada 27 Rajab, dikelola panitia yang dibentuk khusus untuk acara ini.' },
        createdAt: d('2026-12-01T10:00'), publishedAt: d('2026-12-02T08:00'), rule: { approve: 2 },
        stages: [stage('s1', 'Tent and sound system', 'Tenda dan sound system', 4500000), stage('s2', 'Meals for 300 guests', 'Konsumsi 300 tamu', 3500000)],
      },
    ];
    return withEvents({
      me: 'm2',
      house: {
        name: 'Masjid Kampus Nurul Ilmi', faith: 'masjid', sample: true,
        address: 'Jl. Gunung Amal, Kampus Universitas Borneo Tarakan', village: 'Kel. Pantai Amal', district: 'Kec. Tarakan Timur', city: 'Kota Tarakan', province: 'Kalimantan Utara',
        lat: 3.3024629, lng: 117.648064,
        mapsUrl: 'https://www.google.com/maps/place/Masjid+Kampus+Nurul+Ilmi+Universitas+Borneo+Tarakan/@3.3024629,117.648064,17z/data=!3m1!4b1!4m6!3m5!1s0x321389f414be68e7:0x5baf9b309442bb97!8m2!3d3.3024629!4d117.648064',
        founded: null, families: null, entity: '', registration: '',
        about: {
          en: 'The campus mosque of Universitas Borneo Tarakan, on Jl. Gunung Amal in Pantai Amal. Students, lecturers and neighbours use it for daily prayers and campus religious activities. Programs, people and amounts on this page are sample data.',
          id: 'Masjid kampus Universitas Borneo Tarakan, di Jl. Gunung Amal, Pantai Amal. Dipakai mahasiswa, dosen dan warga sekitar untuk salat berjamaah dan kegiatan keagamaan kampus. Program, nama pengurus dan jumlah di halaman ini adalah data contoh.',
        },
        activities: { en: 'Sample schedule: five daily prayers · Friday prayer · student study circles', id: 'Jadwal contoh: salat lima waktu · salat Jumat · kajian mahasiswa' },
        cover: commons('Masjid Agung Tarakan.jpg'),
        gallery: [commons('TarakanBorneoUniGate.jpg', 1000), commons('Gedung Rektorat Universitas Borneo Tarakan.JPG', 1000), commons('AmalBeachTarakan.jpg', 1000)],
        photoNote: {
          en: 'Illustration: the cover is Masjid Agung Tarakan, not the campus mosque. Gallery: UBT gate, UBT rectorate and Amal Beach. Photos from Wikimedia Commons.',
          id: 'Foto ilustrasi: sampul adalah Masjid Agung Tarakan, bukan masjid kampus. Galeri: gerbang UBT, gedung rektorat UBT dan Pantai Amal. Sumber: Wikimedia Commons.',
          url: filePage('Masjid Agung Tarakan.jpg'),
        },
        updatedBy: 'm3', updatedAt: d('2026-12-05T16:20'), registeredAt: d('2026-06-02T10:00'), nameHistory: [], nameRequests: [],
      },
      members: [
        { id: 'm1', name: 'Ahmad Fauzi', role: 'chair', title: { en: 'Board chair', id: 'Ketua takmir' }, can: 'approve', phone: '+62 812-0000-0101', email: 'ketua@example.com', photo: null, public: true },
        { id: 'm2', name: 'Siti Aminah', role: 'treasurer', title: { en: 'Treasurer', id: 'Bendahara' }, can: 'approve', phone: '+62 812-0000-0102', email: 'bendahara@example.com', photo: null, public: true },
        { id: 'm3', name: 'Rudi Hartono', role: 'secretary', title: { en: 'Secretary', id: 'Sekretaris' }, can: 'approve', phone: '+62 812-0000-0103', email: 'sekretaris@example.com', photo: null, public: true },
        { id: 'c1', name: 'Imam Rawatib', role: 'contact', title: { en: 'Imam', id: 'Imam' }, can: 'watch', phone: '+62 812-0000-0104', email: '', photo: null, public: true },
        { id: 'k1', name: 'Fajar Nugroho', role: 'committee', temp: true, committee: 'cm1', title: { en: 'Committee chair', id: 'Ketua panitia' }, can: 'approve', phone: '+62 812-0000-0201', email: '', photo: null, public: true },
        { id: 'k2', name: 'Dewi Lestari', role: 'committee', temp: true, committee: 'cm1', title: { en: 'Committee treasurer', id: 'Bendahara panitia' }, can: 'approve', phone: '+62 812-0000-0202', email: '', photo: null, public: true },
        { id: 'k3', name: 'Imam Santoso', role: 'committee', temp: true, committee: 'cm1', title: { en: 'Events lead', id: 'Seksi acara' }, can: 'approve', phone: '+62 812-0000-0203', email: '', photo: null, public: true },
      ],
      committees: [{ id: 'cm1', name: 'Panitia Isra Mi’raj 1448 H', program: 'isra', approve: 2, startsAt: d('2026-12-01T00:00'), endsAt: d('2027-01-13T23:59'), createdBy: 'm1', createdAt: d('2026-12-01T09:30'), status: 'active' }],
      governance: { faith: 'masjid', preset: 'collective', approve: 2, confirm: 0, mustInclude: '', roles: null },
      proposals: [], branches: [], branchRequests: [],
      donations, programs,
      objections: [{ id: 'o1', program: 'roof', stage: 's2', nullifier: 'nf-3a91c0', at: d('2026-12-07T19:30') }],
    });
  }

  // ---------- Gereja GPSI El Shaddai I, Tarakan ----------
  function church() {
    const donations = [
      don('IJ-S7A2', 'sound', 'Tawau', 2000000, '2026-11-02T19:10'),
      don('IJ-S3KQ', 'sound', 'Hong Kong', 1500000, '2026-11-04T12:30'),
      don('IJ-S9PD', 'sound', 'Kota Kinabalu', 1500000, '2026-11-06T20:05'),
      don('IJ-S4WM', 'sound', 'Taipei', 1000000, '2026-11-08T21:40'),
      don('IJ-S6EX', 'sound', 'Singapore', 1500000, '2026-11-10T11:15'),
      don('IJ-C2VB', 'chairs', 'Tawau', 3000000, '2026-11-24T19:30'),
      don('IJ-C8HN', 'chairs', 'Kuala Lumpur', 1500000, '2026-11-25T13:10'),
      don('IJ-C5TR', 'chairs', 'Hong Kong', 2000000, '2026-11-27T12:45'),
      don('IJ-C1LZ', 'chairs', 'Kota Kinabalu', 1200000, '2026-11-29T20:20'),
      don('IJ-C7QF', 'chairs', 'Seoul', 1500000, '2026-12-01T09:05'),
      don('IJ-C3YD', 'chairs', 'Taipei', 1000000, '2026-12-03T22:30'),
      don('IJ-C9MK', 'chairs', 'Tawau', 2000000, '2026-12-05T18:50'),
      don('IJ-C4GP', 'chairs', 'Singapore', 1000000, '2026-12-07T10:40'),
      don('IJ-N6XA', 'natal', 'Tawau', 2000000, '2026-11-20T19:00'),
      don('IJ-N2RC', 'natal', 'Hong Kong', 1500000, '2026-11-26T12:20'),
      don('IJ-N8JE', 'natal', 'Kota Kinabalu', 1000000, '2026-12-02T20:35'),
      don('IJ-N4UB', 'natal', 'Taipei', 1500000, '2026-12-06T21:10'),
      don('IJ-N9SW', 'natal', 'Sandakan', 1000000, '2026-12-08T18:15'),
    ];
    const programs = [
      {
        id: 'sound', slug: 'perbaikan-sound-system', status: 'done', by: 'g3',
        name: { en: 'Sound system repair', id: 'Perbaikan sound system' },
        about: { en: 'Sample program: a new mixer and microphones for Sunday services.', id: 'Program contoh: mixer dan mikrofon baru untuk ibadah Minggu.' },
        createdAt: d('2026-10-28T10:00'), publishedAt: d('2026-10-30T08:00'), rule: { approve: 3 },
        stages: [stage('s1', 'Mixer and microphones', 'Mixer dan mikrofon', 7500000, {
          status: 'released', payee: { name: 'Toko Elektronik Sinar Jaya', type: 'store', nmid: 'ID2031…4410' }, receipt: '1 foto nota',
          requestPhotos: [sample('Penawaran toko elektronik')], submittedBy: 'g3', submittedAt: d('2026-11-12T09:00'),
          approvals: [{ by: 'g1', at: d('2026-11-12T10:20') }, { by: 'g2', at: d('2026-11-12T13:05') }, { by: 'g4', at: d('2026-11-13T08:40') }],
          releasedAt: d('2026-11-13T08:42'), tx: '3b8e…77c1',
          report: { by: 'g3', at: d('2026-11-16T14:00'), receipts: [sample('Kwitansi lunas toko')], photos: [sample('Mixer terpasang'), sample('Ibadah Minggu 15 Nov')],
            note: { en: 'Installed on Nov 14 and used for the first time on Sunday, Nov 15.', id: 'Dipasang 14 Nov dan dipakai pertama kali pada ibadah Minggu, 15 Nov.' } },
        })],
      },
      {
        id: 'chairs', slug: 'kursi-ibadah-baru', status: 'open', by: 'g1',
        name: { en: 'New chairs for the sanctuary', id: 'Kursi ibadah baru' },
        about: { en: 'Sample program: 120 stackable chairs and a storage rack.', id: 'Program contoh: 120 kursi susun dan rak penyimpanan.' },
        createdAt: d('2026-11-20T10:00'), publishedAt: d('2026-11-22T08:00'), rule: { approve: 3 },
        stages: [stage('s1', '120 stackable chairs', '120 kursi susun', 18000000), stage('s2', 'Storage rack and delivery', 'Rak penyimpanan dan pengiriman', 4000000)],
      },
      {
        id: 'natal', slug: 'ibadah-natal-2026', status: 'open', committee: 'cn1', by: 'n1',
        name: { en: 'Christmas service 2026', id: 'Ibadah Natal 2026' },
        about: { en: 'Sample program: decorations, a tent and a shared meal for the Christmas service, run by the Christmas committee.', id: 'Program contoh: dekorasi, tenda dan makan bersama untuk ibadah Natal, dikelola Panitia Natal.' },
        createdAt: d('2026-11-16T10:00'), publishedAt: d('2026-11-18T08:00'), rule: { approve: 2 },
        stages: [stage('s1', 'Decorations and tent', 'Dekorasi dan tenda', 6000000), stage('s2', 'Meal for the congregation', 'Konsumsi jemaat', 5000000)],
      },
    ];
    return withEvents({
      me: 'g2',
      house: {
        name: 'Gereja GPSI El Shaddai I', faith: 'gereja', sample: true,
        address: 'Pamusian (Plus Code 8H6X+T9V)', village: 'Kel. Pamusian', district: 'Kec. Tarakan Tengah', city: 'Kota Tarakan', province: 'Kalimantan Utara',
        lat: 3.3107425, lng: 117.5984297,
        mapsUrl: 'https://www.google.com/maps/place/Gereja+GPSI+EL-SHADDAI+I/@3.3107425,117.5984297,17z/data=!4m6!3m5!1s0x32138a7d161229bf:0xab2251e044e66d8e!8m2!3d3.3107425!4d117.5984297',
        founded: null, families: null, entity: '', registration: '',
        about: {
          en: 'A congregation of the Gereja Pantekosta Serikat di Indonesia (GPSI) in Pamusian, Central Tarakan. Programs, people and amounts on this page are sample data.',
          id: 'Jemaat Gereja Pantekosta Serikat di Indonesia (GPSI) di Pamusian, Tarakan Tengah. Program, nama pengurus dan jumlah di halaman ini adalah data contoh.',
        },
        activities: { en: 'Sample schedule: Sunday service · prayer meeting · youth service', id: 'Jadwal contoh: ibadah Minggu · persekutuan doa · ibadah pemuda' },
        cover: commons('GPDI Green Bethany.jpg'),
        gallery: [commons('Gereja Protestan Muara Badak by IDS WB4.0.jpg', 1000), commons('GPIB Pancaran Kasih Muara Kate.jpg', 1000)],
        photoNote: {
          en: 'Illustration: the cover is GPdI Green Bethany (East Kalimantan), not GPSI El Shaddai I. Gallery: other churches in East Kalimantan. Photos from Wikimedia Commons.',
          id: 'Foto ilustrasi: sampul adalah GPdI Green Bethany (Kalimantan Timur), bukan GPSI El Shaddai I. Galeri: gereja lain di Kalimantan Timur. Sumber: Wikimedia Commons.',
          url: filePage('GPDI Green Bethany.jpg'),
        },
        updatedBy: 'g3', updatedAt: d('2026-12-02T11:00'), registeredAt: d('2026-05-20T10:00'), nameHistory: [], nameRequests: [],
      },
      members: [
        { id: 'g1', name: 'Yohanes Pakpahan', role: 'chair', title: { en: 'Council chair', id: 'Ketua majelis' }, can: 'approve', phone: '+62 812-0000-0301', email: 'ketua.majelis@example.com', photo: null, public: true },
        { id: 'g2', name: 'Debora Sihombing', role: 'treasurer', title: { en: 'Council treasurer', id: 'Bendahara majelis' }, can: 'approve', phone: '+62 812-0000-0302', email: 'bendahara@example.com', photo: null, public: true },
        { id: 'g3', name: 'Markus Lewerissa', role: 'secretary', title: { en: 'Council secretary', id: 'Sekretaris majelis' }, can: 'approve', phone: '+62 812-0000-0303', email: 'sekretaris@example.com', photo: null, public: true },
        { id: 'g4', name: 'Ruth Wenas', role: 'elder', title: { en: 'Elder', id: 'Penatua' }, can: 'approve', phone: '+62 812-0000-0304', email: '', photo: null, public: true },
        { id: 'g5', name: 'Stefanus Lim', role: 'elder', title: { en: 'Elder', id: 'Penatua' }, can: 'approve', phone: '+62 812-0000-0305', email: '', photo: null, public: true },
        { id: 'n1', name: 'Kevin Tandiono', role: 'committee', temp: true, committee: 'cn1', title: { en: 'Committee chair', id: 'Ketua panitia' }, can: 'approve', phone: '+62 812-0000-0401', email: '', photo: null, public: true },
        { id: 'n2', name: 'Grace Manuputty', role: 'committee', temp: true, committee: 'cn1', title: { en: 'Committee treasurer', id: 'Bendahara panitia' }, can: 'approve', phone: '+62 812-0000-0402', email: '', photo: null, public: true },
        { id: 'n3', name: 'Andreas Kolondam', role: 'committee', temp: true, committee: 'cn1', title: { en: 'Events lead', id: 'Seksi acara' }, can: 'approve', phone: '+62 812-0000-0403', email: '', photo: null, public: true },
      ],
      committees: [{ id: 'cn1', name: 'Panitia Natal 2026', program: 'natal', approve: 2, startsAt: d('2026-11-15T00:00'), endsAt: d('2027-01-10T23:59'), createdBy: 'g1', createdAt: d('2026-11-15T09:00'), status: 'active' }],
      governance: { faith: 'gereja', preset: 'council', approve: 3, confirm: 0, mustInclude: '', roles: null },
      proposals: [], branches: [], branchRequests: [],
      donations, programs, objections: [],
    });
  }

  const applyDisplay = (root) => {
    Object.values(root.houses).forEach((h) => h.donations.forEach((x) => { if (x.display === undefined) x.display = window.IJSeed.DISPLAY[x.code] || null; }));
    Object.values(root.houses).forEach((h) => { if (!h.house.plan) h.house.plan = 'free'; });
    root.premium = true;
    return root;
  };

  window.IJSeed = {
    applyDisplay,
    CITIES, RATE, usdc, sample,
    // sample donors who chose to show a name (everyone else stays anonymous)
    DISPLAY: { 'IJ-3QK8': 'Hamba Allah', 'IJ-4W2N': 'Rahmat S.', 'IJ-1BXR': 'Keluarga Yusuf', 'IJ-P9QR': 'NN', 'IJ-W3AK': 'Alumni UBT 2015', 'IJ-C2VB': 'NN', 'IJ-N6XA': 'Keluarga Simanjuntak', 'IJ-S7A2': 'Pemuda GPSI' },
    build: () => ({ version: 5, active: 'ubt', houses: { ubt: mosque(), gpsi: church() } }),
  };
})();
