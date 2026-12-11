// cobe globe, same setup as the company profile's flow globe. Exposes window.IJGlobe.mount(el, { cities, home }).
import createGlobe from 'https://cdn.jsdelivr.net/npm/cobe@2/+esm';

const INK = [6 / 255, 82 / 255, 92 / 255];
const phiFor = (lon) => (3 * Math.PI) / 2 - (lon * Math.PI) / 180;

function mount(wrap, { cities, home }) {
  const canvas = wrap.querySelector('canvas');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let globe = null, raf = 0, visible = false, lastW = 0;
  let phi = phiFor(home[1] + 4), target = null, dragX = null, dragPhi = 0, pulse = null;

  const markers = (id, swell = 0) => [
    ...cities.map((c) => ({ location: c.location, size: 0.012 + Math.min(c.donors, 5) * 0.003 + (c.id === id ? swell : 0), id: c.id })),
    { location: home, size: 0.03 + (id === 'home' ? swell : 0), id: 'home' },
  ];

  function init() {
    const width = canvas.offsetWidth;
    if (!width || globe) return;
    try {
      globe = createGlobe(canvas, {
        devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2), width, height: width,
        phi, theta: 0.18, dark: 0, diffuse: 1.5, mapSamples: 16000, mapBrightness: 10,
        baseColor: [0.98, 0.985, 0.98], markerColor: INK, glowColor: [0.95, 0.965, 0.96], markerElevation: 0.02,
        markers: markers(), arcs: cities.map((c) => ({ from: c.location, to: home, id: 'arc-' + c.id })),
        arcColor: INK, arcWidth: 0.5, arcHeight: 0.25, opacity: 0.7,
      });
    } catch (e) { wrap.classList.add('no-webgl'); return; }
    wrap.classList.add('is-ready');
    loop();
  }
  function loop() {
    if (target !== null) { phi += (target - phi) * 0.08; if (Math.abs(target - phi) < 0.002) target = null; }
    else if (dragX === null && !still) phi += 0.0015;
    globe.update({ phi: phi + dragPhi });
    if (pulse) {
      const k = Math.min((performance.now() - pulse.t0) / 1400, 1);
      globe.update({ markers: markers(pulse.id, Math.sin(Math.PI * k) * 0.03) });
      if (k >= 1) pulse = null;
    }
    raf = requestAnimationFrame(loop);
  }
  function teardown() { cancelAnimationFrame(raf); raf = 0; if (globe) globe.destroy(); globe = null; wrap.classList.remove('is-ready'); }

  const onDown = (e) => { dragX = e.clientX; target = null; canvas.setPointerCapture(e.pointerId); };
  const onMove = (e) => { if (dragX !== null) dragPhi = (e.clientX - dragX) / 200; };
  const onUp = () => { if (dragX === null) return; phi += dragPhi; dragPhi = 0; dragX = null; };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);

  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !globe) init();
    else if (visible && globe && !raf) loop();
    else if (!visible && raf) { cancelAnimationFrame(raf); raf = 0; }
  }, { rootMargin: '120px' });
  io.observe(wrap);
  const ro = new ResizeObserver(([e]) => {
    const w = Math.round(e.contentRect.width);
    if (!w || Math.abs(w - lastW) < 2) return;
    lastW = w;
    if (globe) teardown();
    if (visible) init();
  });
  ro.observe(canvas);

  return {
    focus(id) {
      const c = cities.find((x) => x.id === id);
      if (!c) return;
      let goal = phiFor((c.location[1] + home[1]) / 2);
      const full = Math.PI * 2;
      goal += Math.round((phi - goal) / full) * full;
      target = goal;
      pulse = { id, t0: performance.now() };
    },
    pulse(id) { pulse = { id, t0: performance.now() }; },
    destroy() { io.disconnect(); ro.disconnect(); teardown(); },
  };
}

window.IJGlobe = { mount };
window.dispatchEvent(new Event('ij:globe'));
