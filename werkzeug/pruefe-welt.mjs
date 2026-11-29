// Prüft eine Welt ohne Browser: lädt Laufzeit und Welt in einer nachgebildeten Umgebung
// und lässt sie eine Minute (3600 Bilder) laufen. Aufruf: node pruefe-welt.mjs welt.json [...]
// Prüft nur, ob die Welt ohne Fehler läuft, nicht, wie sie aussieht.
// KEINE Sandbox: Die Welt läuft in einem eigenen Prozess mit Nodes Rechtemodell (Lesen nur des Prüfordners,
// kein Schreiben, keine Unterprozesse), Netzzugriff bleibt aber möglich. Nur eigenen oder gelesenen Code prüfen.
import fs from "node:fs"; import vm from "node:vm"; import path from "node:path"; import os from "node:os"; import { spawnSync } from "node:child_process"; import { fileURLToPath } from "node:url";
// Holt Laufzeit und Fotos neben dem Skript oder vom Dienst (BASIS, Standard https://multiversum.real-life.org).
const HIER = path.dirname(fileURLToPath(import.meta.url));
const BASIS = process.env.BASIS || "https://multiversum.real-life.org";
async function hole(datei) {
  for (const p of [path.join(HIER, datei), path.join(HIER, "../public", datei)]) if (fs.existsSync(p)) return fs.readFileSync(p, "utf8");
  const r = await fetch(`${BASIS}/${datei}`); if (!r.ok) throw new Error(`${datei} nicht erreichbar`); return r.text();
}

const noop = () => {}, grad = { addColorStop: noop };
function kontext2d() { return new Proxy({}, { get: (t, k) => k in t ? t[k] : (k === "createRadialGradient" || k === "createLinearGradient" ? () => grad : k === "measureText" ? () => ({ width: 40 }) : noop), set: (t, k, v) => (t[k] = v, true) }); }
function element(tag = "div") {
  const e = { tagName: tag, style: { setProperty: noop }, dataset: {}, children: [], classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    setAttribute: noop, getAttribute: () => null, appendChild: c => c, append: noop, remove: noop, replaceChildren: noop, insertAdjacentHTML: noop,
    addEventListener: noop, removeEventListener: noop, querySelector: () => element(), querySelectorAll: () => [element(), element(), element()], closest: () => null, setPointerCapture: noop,
    getContext: () => kontext2d(), getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }), clientWidth: 1280, clientHeight: 800,
    offsetWidth: 240, offsetHeight: 180, scrollHeight: 0, innerHTML: "", textContent: "", firstElementChild: null };
  return e;
}
async function pruefe(welt, LAUFZEIT, FOTOS, datei) {
  for (const sprache of ["de", "en"]) await pruefeSprache(welt, LAUFZEIT, FOTOS, `${datei} (${sprache})`, sprache);
}
async function pruefeSprache(welt, LAUFZEIT, FOTOS, datei, sprache) {
  let fehler = null, nachrichten = [], raf = [], hoerer = {}, zeit = 0;
  const g = {
    console, Math, JSON, Object, Array, Number, String, Boolean, Date, Map, Set, Promise, Symbol, Error, Proxy, Infinity, NaN, isFinite, parseInt, parseFloat,
    matchMedia: () => ({ matches: false }), devicePixelRatio: 1, performance: { now: () => zeit },
    document: { getElementById: () => element(), createElement: t => element(t), addEventListener: noop, fonts: { ready: Promise.resolve() } },
    Image: function () { this.complete = false; }, Path2D: function () {}, CSS: { escape: s => s },
    setTimeout: (f) => 0, clearTimeout: noop, setInterval: () => 0, clearInterval: noop,
    requestAnimationFrame: f => raf.push(f), addEventListener: (n, f) => (hoerer[n] = hoerer[n] || []).push(f),
  };
  g.window = g; g.parent = { postMessage: m => nachrichten.push(m) }; g.self = g;
  vm.createContext(g);
  try {
    vm.runInContext(`const FOTOS = ${FOTOS}; const SPRACHE = ${JSON.stringify(sprache)};`, g);
    vm.runInContext(LAUFZEIT, g, { filename: "laufzeit.js" });
    vm.runInContext(`__bereit((function () {\n${welt.code}\n})());`, g, { filename: datei });
    await new Promise(r => setTimeout(r, 30));
    const msg = f => (hoerer.message || []).forEach(h => h({ source: g.parent, data: f }));
    msg({ typ: "start", safe: { x: 76, y: 80, w: 640, h: 200 } });
    for (let i = 0; i < 3600; i++) { zeit += 16.7; const f = raf; raf = []; f.forEach(x => x(zeit)); if (nachrichten.some(m => m.typ === "fehler")) break; }
    msg({ typ: "safe", safe: { x: 76, y: 80, w: 500, h: 180 } });
    for (let i = 0; i < 120; i++) { zeit += 16.7; const f = raf; raf = []; f.forEach(x => x(zeit)); }
  } catch (e) { fehler = e; }
  const f = nachrichten.find(m => m.typ === "fehler");
  const bereit = nachrichten.some(m => m.typ === "bereit");
  console.log(`${path.basename(datei)}: ${fehler ? "FEHLER " + fehler.message : f ? "FEHLER " + f.text : bereit ? "läuft eine Minute ohne Fehler" : "meldet sich nicht bereit"}`);
}

if (process.argv[2] === "--kind") {
  // Innerer Teil: läuft mit Nodes Rechtemodell und liest nur den Prüfordner.
  const dir = process.argv[3], name = process.argv[4];
  await pruefe(JSON.parse(fs.readFileSync(path.join(dir, "welt.json"), "utf8")), fs.readFileSync(path.join(dir, "laufzeit.js"), "utf8"), fs.readFileSync(path.join(dir, "fotos.json"), "utf8"), name);
} else {
  // Äußerer Teil: Dateien holen, je Welt einen Prüfordner anlegen, inneren Teil abgeschottet starten.
  const LAUFZEIT = await hole("laufzeit.js"), FOTOS = await hole("fotos.json");
  const major = Number(process.versions.node.split(".")[0]);
  const recht = major >= 22 ? "--permission" : "--experimental-permission";
  let fehler = false;
  for (const datei of process.argv.slice(2)) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "welt-"));
    fs.writeFileSync(path.join(dir, "laufzeit.js"), LAUFZEIT); fs.writeFileSync(path.join(dir, "fotos.json"), FOTOS);
    fs.writeFileSync(path.join(dir, "welt.json"), fs.readFileSync(datei, "utf8"));
    const selbst = fileURLToPath(import.meta.url);
    const r = spawnSync(process.execPath, [recht, `--allow-fs-read=${dir}`, `--allow-fs-read=${selbst}`, selbst, "--kind", dir, path.basename(datei)], { encoding: "utf8", timeout: 120000, env: {} });   // leere Umgebung: keine Zugangsdaten aus Variablen
    const aus = (r.stdout || "").trim().split("\n").join(" | ") || `${path.basename(datei)}: FEHLER ${(r.stderr || "kein Ergebnis").trim().split("\n").slice(-1)[0]}`;
    console.log(aus); if (/FEHLER|meldet sich nicht/.test(aus)) fehler = true;
    fs.rmSync(dir, { recursive: true, force: true });
  }
  process.exitCode = fehler ? 1 : 0;
}
