/* Laufzeit einer Welt. Läuft in einem abgeschotteten iframe (sandbox="allow-scripts", ohne Netz).
   Stellt jeder Welt dieselben Werkzeuge bereit: Leinwand, Ebene, Schreibtisch, Masse, Hilfsfunktionen. */
const TAU = Math.PI * 2;
const R = (a, b) => a + Math.random() * (b - a);
const RI = (a, b) => Math.floor(R(a, b + 1));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
// Sprache des Betrachters: "de" für deutsche Browser, sonst "en". T("Deutsch", "English") wählt passend.
const __sprache = typeof SPRACHE === "string" && SPRACHE === "en" ? "en" : "de";
const T = (de, en) => (__sprache === "en" && en != null ? en : de);

const stage = document.getElementById("stage");
const cv = document.getElementById("scene");
const ctx = cv.getContext("2d");
const layer = document.createElement("canvas");
const lx = layer.getContext("2d");
const desk = document.getElementById("desk");
const seite = document.getElementById("seite");
const S = { W: 0, H: 0, t: 0, safe: { x: 0, y: 0, w: 0, h: 0 } };
let DPR = 1;

function inSafe(x, y, pad) {
  const s = S.safe;
  return x > s.x - pad && x < s.x + s.w + pad && y > s.y - pad && y < s.y + s.h + pad;
}
function freeSpot(minD, pts, pad, bottom = 130) {
  for (let i = 0; i < 80; i++) {
    const x = R(40, S.W - 40), y = R(40, S.H - bottom);
    if (inSafe(x, y, pad)) continue;
    if (pts.some(p => Math.hypot(p.x - x, p.y - y) < minD)) continue;
    return { x, y };
  }
  return null;
}
function mst(pts) {
  const n = pts.length, edges = [];
  if (n < 2) return edges;
  const inT = new Array(n).fill(false); inT[0] = true;
  for (let k = 1; k < n; k++) {
    let best = null, bd = Infinity;
    for (let i = 0; i < n; i++) if (inT[i]) for (let j = 0; j < n; j++) if (!inT[j]) {
      const d = dist(pts[i], pts[j]);
      if (d < bd) { bd = d; best = [i, j]; }
    }
    inT[best[1]] = true; edges.push(best);
  }
  return edges;
}
function mix(a, b, t) {
  const pa = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16)), pb = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16));
  return "rgb(" + pa.map((v, i) => Math.round(lerp(v, pb[i], t))).join(",") + ")";
}
const foto = n => (typeof FOTOS === "object" ? FOTOS[String(n).split(" ")[0]] : undefined);

const __melde = (typ, daten) => { try { parent.postMessage(Object.assign({ typ }, daten), "*"); } catch (e) {} };
let __welt = null, __laeuft = false, __gemeldet = false;
// einmal(name, zeichne): zeichnet etwas Teures (etwa einen Hintergrund) einmal auf eine eigene Leinwand
// in Bildschirmgröße und gibt sie zurück; danach nur noch ctx.drawImage(einmal(...), 0, 0, S.W, S.H).
// Wird bei jedem Betreten der Welt und bei jeder Größenänderung neu gezeichnet.
const __einmal = new Map();
function einmal(name, zeichne) {
  let c = __einmal.get(name);
  if (!c) {
    c = document.createElement("canvas"); c.width = Math.round(S.W * DPR); c.height = Math.round(S.H * DPR);
    const x = c.getContext("2d"); x.setTransform(DPR, 0, 0, DPR, 0, 0); zeichne(x);
    __einmal.set(name, c);
  }
  return c;
}
function __fehler(e) {
  if (__gemeldet) return; __gemeldet = true;
  __melde("fehler", { text: String(e && e.message || e).slice(0, 300) });
}
addEventListener("error", e => __fehler(e.error || e.message));
addEventListener("unhandledrejection", e => __fehler(e.reason));

function size() {
  S.W = stage.clientWidth; S.H = stage.clientHeight;
  // Pixel-Obergrenze: auf sehr großen Bildschirmen höchstens etwa 2,4 Millionen Leinwandpixel
  DPR = Math.max(.75, Math.min(1.5, window.devicePixelRatio || 1, Math.sqrt(2.4e6 / Math.max(1, S.W * S.H))));
  for (const c of [cv, layer]) { c.width = Math.round(S.W * DPR); c.height = Math.round(S.H * DPR); }
  cv.style.width = S.W + "px"; cv.style.height = S.H + "px";
}
function resetCtx(c) {
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; c.setLineDash([]); c.lineDashOffset = 0;
  c.shadowBlur = 0; c.lineCap = "butt"; c.lineJoin = "miter";
}
function __szene() {
  try {
    resetCtx(ctx); resetCtx(lx);
    lx.clearRect(0, 0, S.W, S.H);
    __einmal.clear();
    S.t = 0;
    __welt.init();
    if (reduced) for (let i = 0; i < 700; i++) { S.t += 1 / 30; resetCtx(ctx); __welt.frame(1 / 30); }
  } catch (e) { __fehler(e); __laeuft = false; }
}
// 30 Bilder pro Sekunde (eine Welt kann mit fps: 60 im zurückgegebenen Objekt mehr verlangen);
// braucht ein Bild auf diesem Rechner zu lange, geht die Laufzeit auf 20 zurück.
let __last = 0, __acc = 0, __last_arbeit = 0, __fps = 30;
function __schleife(now) {
  __acc += Math.min(.25, (now - __last) / 1000); __last = now;
  const ziel = (__welt && __welt.fps) || __fps;
  if (__laeuft && !reduced && __acc >= 1 / ziel - .004) {
    const dt = Math.min(.05, __acc); __acc = 0;
    const t0 = performance.now();
    try { S.t += dt; resetCtx(ctx); __welt.frame(dt); }
    catch (e) { __fehler(e); __laeuft = false; }
    __last_arbeit = __last_arbeit * .95 + (performance.now() - t0) * .05;
    if (!(__welt && __welt.fps) && __fps > 20 && __last_arbeit > 18) __fps = 20;
  }
  requestAnimationFrame(__schleife);
}
addEventListener("resize", () => size());
// Links öffnet der Rahmen (nur http und https), die Welt selbst darf keine Fenster öffnen.
document.addEventListener("click", e => {
  const a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
  if (!a) return;
  e.preventDefault();
  __melde("link", { url: a.href });
}, true);
let __scrollWartet = false;
addEventListener("scroll", () => {
  if (__scrollWartet) return; __scrollWartet = true;
  requestAnimationFrame(() => { __scrollWartet = false; __melde("scroll", { y: scrollY }); });
}, { passive: true });
addEventListener("message", e => {
  if (e.source !== parent || !e.data || !__welt) return;
  const d = e.data;
  if (d.typ === "start" || d.typ === "safe") S.safe = d.safe || S.safe;
  if (d.typ === "start") {
    size(); __szene(); __laeuft = true;
    requestAnimationFrame(t => { __last = t; __schleife(t); });
  } else if (d.typ === "safe") {
    size(); __einmal.clear();
    try { if (typeof __welt.keep === "function") { resetCtx(ctx); resetCtx(lx); __welt.keep(); } else __szene(); }
    catch (err) { __fehler(err); }
  }
});
function __bereit(w) {
  if (!w || typeof w.init !== "function" || typeof w.frame !== "function") { __fehler("Die Welt muss ein Objekt mit init() und frame(dt) zurückgeben."); return; }
  __welt = w;
  const fonts = document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))]) : Promise.resolve();
  fonts.then(() => __melde("bereit", {}));
}
