import { $, reduced } from './lib/dom.js';

export function confetti() {
  if (reduced) return;
  const cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:50';
  document.body.appendChild(cv);
  const W = (cv.width = innerWidth), H = (cv.height = innerHeight), x = cv.getContext('2d');
  const cols = ['#c8223d', '#f4c65a', '#eef4f0', '#6fd39a', '#ff6b80'];
  const ps = [];
  for (let i = 0; i < 160; i++) {
    ps.push({
      x: Math.random() * W, y: -20 - Math.random() * H * 0.5,
      vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 4,
      s: 5 + Math.random() * 7, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3,
      c: cols[i % cols.length],
    });
  }
  const t0 = performance.now();
  (function f(t) {
    x.clearRect(0, 0, W, H);
    ps.forEach((p) => {
      p.x += p.vx; p.y += p.vy; p.r += p.vr;
      x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c;
      x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore();
    });
    if (t - t0 < 4200) requestAnimationFrame(f);
    else cv.remove();
  })(t0);
}

export function startSnow() {
  const cv = $('#snow');
  if (!cv || reduced) return;
  const x = cv.getContext('2d');
  let W, H;
  const size = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; };
  size();
  addEventListener('resize', size);
  const fl = [];
  for (let i = 0; i < 70; i++) {
    fl.push({ x: Math.random() * 2000, y: Math.random() * 1200, r: 1 + Math.random() * 2.2, v: 0.25 + Math.random() * 0.7, d: Math.random() * 6 });
  }
  (function f() {
    x.clearRect(0, 0, W, H);
    x.fillStyle = 'rgba(238,244,240,.5)';
    fl.forEach((p) => {
      p.y += p.v; p.d += 0.01; p.x += Math.sin(p.d) * 0.3;
      if (p.y > H + 5) { p.y = -5; p.x = Math.random() * W; }
      x.beginPath(); x.arc(p.x % W, p.y, p.r, 0, 6.283); x.fill();
    });
    requestAnimationFrame(f);
  })();
}

/* ---------- drumroll ----------
   Made in the browser with Web Audio (no sound files): a snare roll that builds while it
   plays, and a cymbal crash for the reveal. Starting needs a click, which the host gives. */
let ac = null;
let roll = null;

function noise(seconds) {
  const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * seconds), ac.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function hit(t, vol, { len = 0.12, freq = 1800, q = 0.8, type = 'bandpass' } = {}) {
  const src = ac.createBufferSource();
  src.buffer = noise(len);
  const f = ac.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  src.connect(f).connect(g).connect(ac.destination);
  src.start(t);
}

export function startDrumroll() {
  stopDrumroll();
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  ac.resume?.();
  const t0 = ac.currentTime + 0.05;
  let next = t0;
  roll = setInterval(() => {
    // Schedule a little ahead so the roll stays even; it swells over the first 8 seconds.
    while (next < ac.currentTime + 0.2) {
      const swell = Math.min(1, (next - t0) / 8);
      hit(next, (0.05 + 0.2 * swell) * (0.8 + Math.random() * 0.4), { len: 0.08 });
      next += 0.045 + Math.random() * 0.008;
    }
  }, 50);
}

export function stopDrumroll() {
  if (roll) { clearInterval(roll); roll = null; }
}

export function crash() {
  stopDrumroll();
  if (!ac) return;
  const t = ac.currentTime + 0.02;
  hit(t, 0.5, { len: 0.25, freq: 120, q: 1, type: 'lowpass' }); // the bass drum under it
  hit(t, 0.35, { len: 2.2, freq: 6000, q: 0.5, type: 'highpass' }); // the cymbal
}
