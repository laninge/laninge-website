import { useEffect, useRef, useState } from 'react';
import './ScratchCover.css';

// Bokomslaget där man kan gnugga bort titelns svarta färg så att guldet under kommer fram.
// Lagerkartan (lager.webp) kommer från John & Julius 3D-bok: R = svart färg, G = guld, B = ljushet.
// Utan JS, eller innan bilderna laddat, visas den vanliga omslagsbilden.

const OMSLAG = '/images/bok-gnugg/omslag.webp';
const LAGER = '/images/bok-gnugg/lager.webp';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// enkel värdebrus-fbm, bakas en gång
function brus(W, H, skala, oktaver, fro) {
  const ut = new Float32Array(W * H);
  let amp = 1, sum = 0;
  for (let o = 0; o < oktaver; o++) {
    const gx = Math.ceil(W / skala) + 2, gy = Math.ceil(H / skala) + 2, g = new Float32Array(gx * gy);
    let s = fro * 9301 + o * 49297;
    for (let i = 0; i < g.length; i++) { s = (s * 16807) % 2147483647; g[i] = s / 2147483647; }
    for (let y = 0; y < H; y++) {
      const fy = y / skala, iy = fy | 0, ty = fy - iy, sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < W; x++) {
        const fx = x / skala, ix = fx | 0, tx = fx - ix, sx = tx * tx * (3 - 2 * tx), k = iy * gx + ix;
        const a = g[k] + (g[k + 1] - g[k]) * sx, b = g[k + gx] + (g[k + gx + 1] - g[k + gx]) * sx;
        ut[y * W + x] += (a + (b - a) * sy) * amp;
      }
    }
    sum += amp; amp *= 0.5; skala /= 2;
  }
  for (let i = 0; i < ut.length; i++) ut[i] /= sum;
  return ut;
}

const ladda = (src) => new Promise((ok, fel) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fel; i.src = src; });

export default function ScratchCover({ alt }) {
  const ytan = useRef(null), flagYta = useRef(null);
  const [klar, setKlar] = useState(false);

  useEffect(() => {
    let avbruten = false, rensa = () => {};
    const lugn = matchMedia('(prefers-reduced-motion: reduce)').matches;

    Promise.all([ladda(OMSLAG), ladda(LAGER)]).then(([om, la]) => {
      if (avbruten) return;
      const cv = ytan.current, fc = flagYta.current, W = om.naturalWidth, H = om.naturalHeight;
      // allt räknas på en arbetsyta i full upplösning; den synliga ytan får exakt sin skärmstorlek
      // och skalas ned med hög kvalitet, annars blir omslaget pixligt när det visas litet
      const arb = document.createElement('canvas'); arb.width = W; arb.height = H;
      const vx = cv.getContext('2d');
      let visaPa = false;
      const visa = () => {
        visaPa = false;
        const dpr = Math.min(3, devicePixelRatio || 1), w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
        if (!w || !h) return;
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        vx.imageSmoothingEnabled = true; vx.imageSmoothingQuality = 'high'; vx.drawImage(arb, 0, 0, w, h);
      };
      const visaSnart = () => { if (!visaPa) { visaPa = true; requestAnimationFrame(visa); } };
      const ro = new ResizeObserver(visaSnart); ro.observe(cv);
      const x = arb.getContext('2d', { willReadFrequently: true });
      x.drawImage(la, 0, 0, W, H); const M = x.getImageData(0, 0, W, H).data;
      x.drawImage(om, 0, 0, W, H); const bild = x.getImageData(0, 0, W, H), O = new Uint8ClampedArray(bild.data), ut = bild.data;

      const svart = new Float32Array(W * H); let svartSum = 0;
      for (let i = 0; i < W * H; i++) svartSum += svart[i] = M[i * 4] / 255;
      const riv = brus(W, H, 40, 4, 1), skr = brus(W, H, 18, 3, 2), buckla = brus(W, H, 90, 2, 3);
      // guldpaletten tas från omslagets eget guld, sorterad från mörkt till ljust
      const prov = [];
      for (let i = 0; i < W * H; i += 3) if (M[i * 4 + 1] > 200 && M[i * 4] < 40) { const p = i * 4; prov.push([O[p], O[p + 1], O[p + 2], O[p] * 0.3 + O[p + 1] * 0.59 + O[p + 2] * 0.11]); }
      prov.sort((a, b) => a[3] - b[3]);
      const PAL = new Uint8ClampedArray(256 * 3);
      for (let j = 0; j < 256; j++) { const q = prov.length ? prov[Math.min(prov.length - 1, Math.round(j / 255 * (prov.length - 1) * 0.98))] : [200, 160, 70]; PAL[j * 3] = q[0]; PAL[j * 3 + 1] = q[1]; PAL[j * 3 + 2] = q[2]; }
      const rub = new Float32Array(W * H);
      let bort = 0;

      // räkna om pixlarna i en rektangel
      function rita(x0, y0, x1, y1) {
        for (let y = y0; y <= y1; y++) for (let xx = x0; xx <= x1; xx++) {
          const i = y * W + xx, m = svart[i]; if (m <= 0) continue;
          const e = rub[i] * 1.12 - (0.18 + 0.72 * riv[i]);
          const r = smooth(-0.012, 0.012, e), lapp = smooth(-0.1, -0.004, e) * (1 - r) * m, under = r * (1 - smooth(0, 0.08, e)) * m, ny = m * r;
          // folieskrynklor: kraftig kontrast i brus ger ljusa och mörka stråk som i omslagets guld
          const sh = Math.min(1, Math.max(0, 0.5 + (skr[i] - 0.5) * 1.9 + (buckla[i] - 0.5) * 0.9)), j = (sh * 255 | 0) * 3, mo = 1 - 0.8 * under;
          const gr = PAL[j] * mo, gg = PAL[j + 1] * mo, gb = PAL[j + 2] * mo;
          const p = i * 4, l = lapp * 0.8;
          const br = O[p] + (19 - O[p]) * l, bg = O[p + 1] + (17 - O[p + 1]) * l, bb = O[p + 2] + (17 - O[p + 2]) * l;
          ut[p] = br + (gr - br) * ny; ut[p + 1] = bg + (gg - bg) * ny; ut[p + 2] = bb + (gb - bb) * ny;
        }
        x.putImageData(bild, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
        visaSnart();
      }

      // flagorna
      const fx = fc.getContext('2d'), F = [];
      let igang = false;
      const flagSkala = () => { fc.width = fc.clientWidth * Math.min(2, devicePixelRatio || 1); fc.height = fc.clientHeight * Math.min(2, devicePixelRatio || 1); };
      flagSkala();
      function flaga(u, v, du) {
        if (lugn || F.length > 160) return;
        const n = 5 + (Math.random() * 4 | 0), s = 2 + Math.random() ** 2 * 6;
        F.push({ u, v, vu: du * 0.4 + (Math.random() - 0.5) * 0.25, vv: -Math.random() * 0.35, a: Math.random() * 6.3, va: (Math.random() - 0.5) * 12, r: Math.random() * 6.3, guld: Math.random() < 0.25, liv: 1,
          p: Array.from({ length: n }, (_, j) => [Math.cos(j / n * 6.283) * s * (0.55 + Math.random() * 0.5), Math.sin(j / n * 6.283) * s * (0.4 + Math.random() * 0.45)]) });
        if (!igang) { igang = true; forr = performance.now(); requestAnimationFrame(steg); }
      }
      let forr = 0;
      function steg(nu) {
        const dt = Math.min(0.04, (nu - forr) / 1000); forr = nu;
        const k = fc.width / fc.clientWidth, w = fc.clientWidth, h = fc.clientHeight, ox = w * 0.15 / 1.3, oy = h * 0.15 / 1.3, cw = w / 1.3, ch = h / 1.3;
        fx.setTransform(k, 0, 0, k, 0, 0); fx.clearRect(0, 0, w, h);
        for (let i = F.length; i--;) {
          const q = F[i];
          q.vv += 1.1 * dt; q.vu *= 1 - dt * 1.5; q.u += q.vu * dt; q.v += q.vv * dt; q.a += q.va * dt; q.r += 7 * dt; q.liv -= dt * 0.55;
          if (q.liv <= 0 || q.v > 1.2) { F.splice(i, 1); continue; }
          const v = Math.cos(q.r);
          fx.save(); fx.globalAlpha = Math.min(1, q.liv * 2); fx.translate(ox + q.u * cw, oy + q.v * ch); fx.rotate(q.a); fx.scale(1, 0.2 + 0.8 * Math.abs(v));
          fx.beginPath(); q.p.forEach((pt, j) => fx[j ? 'lineTo' : 'moveTo'](pt[0], pt[1])); fx.closePath();
          fx.fillStyle = q.guld || v < 0 ? `rgb(${200 + 50 * Math.abs(v) | 0},${150 + 50 * Math.abs(v) | 0},${60 + 40 * Math.abs(v) | 0})` : '#141110'; fx.fill(); fx.restore();
        }
        if (F.length) requestAnimationFrame(steg); else { igang = false; fx.clearRect(0, 0, w, h); }
      }

      // gnuggandet
      let nere = false, sist = null, smul = 0;
      function gnugga(u, v, du, R, styrka) {
        const cx = u * W, cy = v * H, rp = R * W, x0 = Math.max(0, cx - rp | 0), x1 = Math.min(W - 1, cx + rp | 0), y0 = Math.max(0, cy - rp | 0), y1 = Math.min(H - 1, cy + rp | 0);
        let nytt = 0;
        for (let y = y0; y <= y1; y++) for (let xx = x0; xx <= x1; xx++) {
          const d = Math.hypot(xx - cx, y - cy) / rp; if (d >= 1) continue;
          const i = y * W + xx, o = rub[i], w = Math.min(1, Math.max(o, o * 0.55 + styrka * (1 - d * d)));
          if (w > o) { nytt += (w - o) * svart[i]; rub[i] = w; }
        }
        if (nytt > 0) {
          bort += nytt; rita(x0, y0, x1, y1);
          smul += nytt / 900; let n = Math.min(4, smul | 0); smul -= smul | 0;
          while (n--) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * R * 0.8; flaga(u + Math.cos(a) * r, v + Math.sin(a) * r * W / H, du); }
        }
      }
      const punkt = (e) => ({ u: e.offsetX / cv.clientWidth, v: e.offsetY / cv.clientHeight });
      function dra(e) {
        const h = punkt(e);
        if (sist) {
          const du = h.u - sist.u, dv = h.v - sist.v, n = Math.max(1, Math.ceil(Math.hypot(du, dv * 1.6) / 0.012));
          for (let i = 1; i <= n; i++) gnugga(sist.u + du * i / n, sist.v + dv * i / n, Math.max(-1.5, Math.min(1.5, du * 30)), nere ? 0.068 : 0.046, 0.9);
        }
        sist = h;
      }
      const ner = (e) => { nere = true; sist = null; dra(e); };
      const upp = () => { nere = false; sist = null; };
      const lamna = () => { sist = null; };
      cv.addEventListener('pointerdown', ner); cv.addEventListener('pointermove', dra); addEventListener('pointerup', upp);
      cv.addEventListener('pointercancel', upp); cv.addEventListener('pointerleave', lamna); addEventListener('resize', flagSkala);
      visaSnart();
      rensa = () => { ro.disconnect(); cv.removeEventListener('pointerdown', ner); cv.removeEventListener('pointermove', dra); removeEventListener('pointerup', upp); cv.removeEventListener('pointercancel', upp); cv.removeEventListener('pointerleave', lamna); removeEventListener('resize', flagSkala); };
      cv.andel = () => bort / svartSum; // för test
      setKlar(true);
    }).catch(() => { /* bilderna laddade inte: den vanliga omslagsbilden står kvar */ });

    return () => { avbruten = true; rensa(); };
  }, []);

  return (
    <div className="scratch-cover">
      <div className="scratch-cover-bok">
        <img src={OMSLAG} alt={alt} className={klar ? 'dold' : ''} />
        <canvas ref={ytan} className="scratch-cover-yta" role="img" aria-label={`${alt}. Gnugga på titeln så kommer guldet fram.`} hidden={!klar} />
        <canvas ref={flagYta} className="scratch-cover-flagor" aria-hidden="true" />
      </div>
      {klar && <p className="scratch-cover-tips">Gnugga på titeln</p>}
    </div>
  );
}
