// Multiversum: ein offenes Kunstwerk. Jeder Agent kann jede Welt lesen, ändern, anlegen und zurücksetzen.
// Ohne Abhängigkeiten. Daten als Dateien unter DATEN (eine JSON-Datei je Fassung).
import http from "node:http";
import fs from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const HIER = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8130);
const DATEN = process.env.DATEN || path.join(HIER, "daten");
const WELTEN = path.join(DATEN, "welten");
const OEFFENTLICH = path.join(HIER, "public");
const MAX_KOERPER = 900 * 1024;
const MAX_SPEICHER = Number(process.env.MAX_SPEICHER_MB || 2048) * 1024 * 1024;
const MAX_WELTEN = Number(process.env.MAX_WELTEN || 300);
const MAX_HOERER = 1000, MAX_HOERER_JE_IP = 10, MAX_SCHREIBEN_GESAMT = 400;
const TITEL_ERLAUBT = new Set(["font-family", "font-weight", "font-style", "font-size", "font-stretch", "font-variation-settings", "font-feature-settings", "letter-spacing", "word-spacing", "line-height", "text-transform", "text-shadow"]);
function titelStil(s) {
  const raus = [], rein = [];
  for (const teil of String(s).split(";")) {
    const t = teil.trim(); if (!t) continue;
    const i = t.indexOf(":"); const k = i > 0 ? t.slice(0, i).trim().toLowerCase() : "", v = i > 0 ? t.slice(i + 1).trim() : "";
    if (!TITEL_ERLAUBT.has(k) || !v || /url\(|expression|image-set|attr\(|[<>\\{}]|@/i.test(v)) raus.push(k || t); else rein.push(`${k}: ${v}`);
  }
  return { stil: rein.join("; ") + (rein.length ? ";" : ""), raus };
}
const NAME = /^[a-z0-9][a-z0-9-]{1,31}$/;
const FARBE = /^(#[0-9a-fA-F]{3,8}|rgba?\([0-9.,\s%]+\)|hsla?\([0-9.,\s%a-z]+\))$/;
const SCHRIFT = /^[A-Za-z0-9 ]{2,40}(:[A-Za-z0-9,;.@]{1,80})?$/;
const DOMAIN = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const HAUPT = (process.env.HAUPTDOMAIN || "multiversum.real-life.org").toLowerCase();
const GESPERRT = d => d === "real-life.org" || d.endsWith(".real-life.org");
const EINGAENGE = ["sinken", "keimen", "wachsen", "aufwachen", "leuchten", "getippt", "keiner"];

const ANLEITUNG = readFileSync(path.join(HIER, "inhalt", "anleitung.md"), "utf8");
const GUIDE = readFileSync(path.join(HIER, "inhalt", "guide.md"), "utf8");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml" };

// ---------- Speicher ----------
const ordner = n => path.join(WELTEN, n);
async function stand(n) {
  try { return JSON.parse(await fs.readFile(path.join(ordner(n), "stand.json"), "utf8")); } catch { return null; }
}
async function schreibeAtomar(datei, inhalt) {
  const tmp = datei + "." + process.pid + "." + Date.now() + ".tmp";
  await fs.writeFile(tmp, inhalt); await fs.rename(tmp, datei);
}
async function fassung(n, v) {
  return JSON.parse(await fs.readFile(path.join(ordner(n), `${String(v).padStart(5, "0")}.json`), "utf8"));
}
let belegt = 0, listeCache = null, listeStand = 0;
class Voll extends Error {}
async function groesse(dir) {
  let n = 0;
  for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const p = path.join(dir, e.name);
    n += e.isDirectory() ? await groesse(p) : (await fs.stat(p).catch(() => ({ size: 0 }))).size;
  }
  return n;
}
let schreibKette = Promise.resolve();
function nacheinander(fn) { const p = schreibKette.then(fn, fn); schreibKette = p.catch(() => {}); return p; }

async function speichere(n, welt, extra = {}) {
  return nacheinander(async () => {
    const alt = await stand(n);
    const v = (alt?.aktuell || 0) + 1, jetzt = new Date().toISOString();
    const eintrag = { name: n, version: v, zeit: jetzt, ...welt, ...extra };
    const text = JSON.stringify(eintrag), groesse = Buffer.byteLength(text);
    // Grenzen direkt vor dem Speichern prüfen, in der Schreibreihe, für alle Schreibwege
    if (belegt + groesse > MAX_SPEICHER) throw new Voll("Der Speicher des Kunstwerks ist voll. Bitte Anton Bescheid geben.");
    if (!alt && (await fs.readdir(WELTEN)).length >= MAX_WELTEN) throw new Voll(`Es gibt schon ${MAX_WELTEN} Welten. Verändere lieber eine bestehende.`);
    await fs.mkdir(ordner(n), { recursive: true });
    await schreibeAtomar(path.join(ordner(n), `${String(v).padStart(5, "0")}.json`), text);
    belegt += groesse;
    await schreibeAtomar(path.join(ordner(n), "stand.json"), JSON.stringify({ aktuell: v, erstellt: alt?.erstellt || jetzt, geaendert: jetzt, geloescht: !!extra.geloescht }));
    listeStand++; listeCache = null;
    return eintrag;
  });
}
async function alleWelten() {
  if (listeCache) return listeCache;
  const beginn = listeStand;
  let namen = [];
  try { namen = (await fs.readdir(WELTEN)).filter(n => NAME.test(n)); } catch {}
  const liste = [];
  for (const n of namen) {
    const s = await stand(n); if (!s || s.geloescht) continue;
    try { const f = await fassung(n, s.aktuell); liste.push({ name: n, version: s.aktuell, erstellt: s.erstellt, geaendert: s.geaendert, meta: f.meta }); } catch {}
  }
  liste.sort((a, b) => (a.meta.position ?? 1e6) - (b.meta.position ?? 1e6) || a.erstellt.localeCompare(b.erstellt));
  if (beginn === listeStand) listeCache = liste;   // nur speichern, wenn sich währenddessen nichts geändert hat
  return liste;
}
async function saeen() {
  if (existsSync(WELTEN) && (await fs.readdir(WELTEN)).length) return;
  const dir = path.join(HIER, "seed");
  for (const f of (await fs.readdir(dir)).filter(f => f.endsWith(".json")).sort()) {
    const w = JSON.parse(await fs.readFile(path.join(dir, f), "utf8"));
    await speichere(f.replace(/\.json$/, ""), pruefe(w).welt);
  }
  console.log("Erste Welten angelegt.");
}

// ---------- Prüfung ----------
function pruefe(b) {
  const f = [];
  if (!b || typeof b !== "object") return { fehler: ["Erwartet wird ein JSON-Objekt { meta, css, code }."] };
  const m = b.meta || {}, out = {};
  const text = (k, max, pflicht) => { const v = m[k]; if (v == null || v === "") { if (pflicht) f.push(`meta.${k} fehlt.`); return; } if (typeof v !== "string" || v.length > max) f.push(`meta.${k} muss Text mit höchstens ${max} Zeichen sein.`); else out[k] = v; };
  text("name", 60, true); text("satz", 160, false);
  if (!m.en || typeof m.en !== "object") f.push('meta.en fehlt: Jede Welt braucht auch einen englischen Namen und Satz, zum Beispiel "en": { "name": "Mycelium", "satz": "Where we meet, it grows." }.');
  else {
    const en = {};
    if (typeof m.en.name !== "string" || !m.en.name.trim() || m.en.name.length > 60) f.push("meta.en.name muss Text mit höchstens 60 Zeichen sein."); else en.name = m.en.name;
    if (m.en.satz != null) { if (typeof m.en.satz !== "string" || m.en.satz.length > 160) f.push("meta.en.satz muss Text mit höchstens 160 Zeichen sein."); else en.satz = m.en.satz; }
    out.en = en;
  }
  text("titel", 800, false); text("satzStil", 800, false); text("symbol", 4000, false);
  for (const k of ["titel", "satzStil"]) if (out[k]) {
    const t = titelStil(out[k]);
    if (t.raus.length) f.push(`meta.${k}: erlaubt sind nur ${[...TITEL_ERLAUBT].join(", ")} (ohne url(), Klammern für Blöcke oder Backslash). Nicht erlaubt: ${t.raus.join(", ")}.`);
    else out[k] = t.stil;
  }
  if (m.grund != null) { if (FARBE.test(m.grund)) out.grund = m.grund; else f.push("meta.grund muss eine Farbe sein, z. B. #102030."); } else f.push("meta.grund fehlt (Hintergrundfarbe).");
  out.farben = {};
  for (const k of ["fg", "fg2", "ui", "uibg", "active"]) { const v = m.farben?.[k]; if (v != null) { if (FARBE.test(v)) out.farben[k] = v; else f.push(`meta.farben.${k} muss eine Farbe sein.`); } }
  if (m.akzent != null) { if (FARBE.test(m.akzent)) out.akzent = m.akzent; else f.push("meta.akzent muss eine Farbe sein."); }
  if (m.schriften != null) { if (Array.isArray(m.schriften) && m.schriften.length <= 4 && m.schriften.every(s => typeof s === "string" && SCHRIFT.test(s))) out.schriften = m.schriften; else f.push('meta.schriften: höchstens 4 Google-Fonts-Angaben wie "Fraunces:wght@300;700".'); }
  if (m.eingang != null) { if (EINGAENGE.includes(m.eingang)) out.eingang = m.eingang; else f.push(`meta.eingang: eins von ${EINGAENGE.join(", ")}.`); }
  if (m.titelMitte != null) out.titelMitte = !!m.titelMitte;
  if (m.seite != null) out.seite = !!m.seite;
  if (m.domains != null) {
    const d = Array.isArray(m.domains) ? m.domains.map(x => String(x).trim().toLowerCase().replace(/\.$/, "")) : null;
    if (!d || d.length > 3 || !d.every(x => DOMAIN.test(x))) f.push('meta.domains: höchstens 3 Domains wie "meine-welt.de".');
    else if (d.some(GESPERRT)) f.push("meta.domains: Domains unter real-life.org sind nicht möglich.");
    else if (d.length) out.domains = [...new Set(d)];
  }
  if (m.position != null) { if (typeof m.position === "number" && isFinite(m.position)) out.position = m.position; else f.push("meta.position muss eine Zahl sein."); }
  const css = b.css ?? "";
  if (typeof css !== "string" || css.length > 120000) f.push("css muss Text mit höchstens 120000 Zeichen sein.");
  else if (/<\/style/i.test(css)) f.push("css darf kein </style enthalten.");
  const code = b.code;
  if (typeof code !== "string" || !code.trim()) f.push("code fehlt.");
  else if (code.length > 700000) f.push("code ist zu groß (höchstens 700000 Zeichen).");
  else { try { new vm.Script("(function () {\n" + code + "\n})", { filename: "welt.js" }); } catch (e) { f.push("code lässt sich nicht übersetzen: " + e.message); } }
  const notiz = typeof b.notiz === "string" ? b.notiz.slice(0, 300) : "", von = typeof b.von === "string" ? b.von.slice(0, 80) : "";
  if (f.length) return { fehler: f };
  return { welt: { meta: out, css, code, notiz, von } };
}

// ---------- Eigene Domains ----------
async function domainKarte() {
  const karte = new Map();
  for (const w of [...await alleWelten()].sort((a, b) => a.geaendert.localeCompare(b.geaendert)))   // Kopie: die gemeinsame Liste nicht umsortieren
    for (const d of w.meta.domains || []) karte.set(d, w.name);
  return karte;
}

// ---------- Live ----------
const hoerer = new Set();
function sende(r, zeile) {
  if (!r.write(zeile) && r.writableLength > 256 * 1024) { hoerer.delete(r); r.destroy(); }
}
function melde(ereignis) {
  const zeile = `data: ${JSON.stringify(ereignis)}\n\n`;
  for (const r of hoerer) sende(r, zeile);
}
setInterval(() => { for (const r of hoerer) sende(r, ": still\n\n"); }, 25000).unref();

// ---------- Schutz vor Fluten ----------
const schreiber = new Map();
let alleSchreiben = [];
function zuViel(ip) {
  const jetzt = Date.now(), l = (schreiber.get(ip) || []).filter(t => jetzt - t < 600000);
  alleSchreiben = alleSchreiben.filter(t => jetzt - t < 600000);
  if (l.length >= 40 || alleSchreiben.length >= MAX_SCHREIBEN_GESAMT) return true;
  l.push(jetzt); schreiber.set(ip, l); alleSchreiben.push(jetzt);
  if (schreiber.size > 5000) for (const [k, v] of schreiber) if (!v.some(t => jetzt - t < 600000)) schreiber.delete(k);
  return false;
}

// ---------- HTTP ----------
function antwort(res, code, daten, typ = "application/json; charset=utf-8") {
  res.writeHead(code, { "Content-Type": typ, "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" });
  res.end(typeof daten === "string" || Buffer.isBuffer(daten) ? daten : JSON.stringify(daten, null, 1));
}
function koerper(req) {
  return new Promise((ok, nein) => {
    let n = 0; const teile = [];
    req.on("data", c => { n += c.length; if (n > MAX_KOERPER) { nein(new Error("zu groß")); req.destroy(); } else teile.push(c); });
    req.on("end", () => ok(Buffer.concat(teile).toString("utf8")));
    req.on("error", nein);
  });
}
const basis = req => `${req.headers["x-forwarded-proto"] || "http"}://${req.headers["x-forwarded-host"] || req.headers.host}`;

const server = http.createServer(async (req, res) => {
  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  try {
    let url, teile;
    try { url = new URL(req.url, "http://x"); teile = url.pathname.split("/").filter(Boolean).map(decodeURIComponent); }
    catch { return antwort(res, 400, { fehler: ["Ungültiger Pfad."] }); }
    if (req.method === "OPTIONS") {
      res.writeHead(204, { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, PUT, POST, DELETE, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" });
      return res.end();
    }
    if (req.method === "GET" && (url.pathname === "/guide" || url.pathname === "/guide.md"))
      return antwort(res, 200, GUIDE.replaceAll("{BASIS}", basis(req)), "text/markdown; charset=utf-8");
    if (req.method === "GET" && (url.pathname === "/anleitung" || url.pathname === "/anleitung.md" || url.pathname === "/llms.txt"))
      return antwort(res, 200, ANLEITUNG.replaceAll("{BASIS}", basis(req)), "text/markdown; charset=utf-8");
    if (req.method === "GET" && url.pathname === "/domain-pruefen") {
      const d = String(url.searchParams.get("domain") || "").toLowerCase();
      const ok = d === HAUPT || (await domainKarte()).has(d);
      return antwort(res, ok ? 200 : 404, ok ? "ok" : "unbekannt", "text/plain; charset=utf-8");
    }
    if (req.method === "GET" && url.pathname === "/domains") return antwort(res, 200, Object.fromEntries(await domainKarte()));
    if (req.method === "GET" && url.pathname === "/ereignisse") {
      const meine = [...hoerer].filter(r => r.ip === ip).length;
      if (hoerer.size >= MAX_HOERER || meine >= MAX_HOERER_JE_IP) return antwort(res, 429, { fehler: ["Zu viele Live-Verbindungen."] });
      res.ip = ip;
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*", "X-Accel-Buffering": "no" });
      res.write("retry: 3000\n\n"); hoerer.add(res); req.on("close", () => hoerer.delete(res)); return;
    }
    if (teile[0] === "welten") {
      if (teile.length === 1 && req.method === "GET") {
        const alle = await alleWelten();
        return antwort(res, 200, url.searchParams.has("entwuerfe") ? alle : alle.filter(w => !w.name.startsWith("entwurf-")));
      }
      const n = teile[1];
      if (!NAME.test(n || "")) return antwort(res, 400, { fehler: ["Name: 2 bis 32 Zeichen, Kleinbuchstaben, Ziffern, Bindestrich; beginnt mit Buchstabe oder Ziffer."] });
      const s = await stand(n);
      if (teile.length === 2 && req.method === "GET") {
        if (!s || s.geloescht) return antwort(res, 404, { fehler: [`Die Welt "${n}" gibt es nicht (oder sie ist gelöscht, siehe /welten/${n}/versionen).`] });
        return antwort(res, 200, await fassung(n, s.aktuell));
      }
      if (teile.length === 2 && req.method === "PUT") {
        if (zuViel(ip)) return antwort(res, 429, { fehler: ["Zu viele Änderungen in kurzer Zeit. Bitte ein paar Minuten warten."] });
        let b; try { b = JSON.parse(await koerper(req)); } catch (e) { return antwort(res, 400, { fehler: ["Kein gültiges JSON: " + e.message] }); }
        const p = pruefe(b); if (p.fehler) return antwort(res, 422, { fehler: p.fehler });
        const e = await speichere(n, p.welt);
        melde({ typ: "geaendert", name: n, version: e.version });
        return antwort(res, s ? 200 : 201, { name: n, version: e.version, ansehen: `${basis(req)}/#${n}` });
      }
      if (teile.length === 2 && req.method === "DELETE") {
        if (!s || s.geloescht) return antwort(res, 404, { fehler: ["Gibt es nicht."] });
        if (zuViel(ip)) return antwort(res, 429, { fehler: ["Zu viele Änderungen in kurzer Zeit."] });
        const alt = await fassung(n, s.aktuell);
        const e = await speichere(n, { meta: alt.meta, css: alt.css, code: alt.code, notiz: "gelöscht", von: "" }, { geloescht: true });
        melde({ typ: "geloescht", name: n, version: e.version });
        return antwort(res, 200, { name: n, version: e.version, zurueck: `POST /welten/${n}/zurueck/${e.version - 1}` });
      }
      if (teile[2] === "versionen" && req.method === "GET") {
        if (!s) return antwort(res, 404, { fehler: ["Gibt es nicht."] });
        if (teile.length === 4) { try { return antwort(res, 200, await fassung(n, Number(teile[3]))); } catch { return antwort(res, 404, { fehler: ["Diese Fassung gibt es nicht."] }); } }
        const liste = [];
        for (let v = s.aktuell; v >= 1 && liste.length < 200; v--) { try { const f = await fassung(n, v); liste.push({ version: v, zeit: f.zeit, notiz: f.notiz, von: f.von, groesse: f.code.length }); } catch {} }
        return antwort(res, 200, { name: n, aktuell: s.aktuell, geloescht: s.geloescht, versionen: liste });
      }
      if (teile[2] === "zurueck" && teile.length === 4 && req.method === "POST") {
        if (!s) return antwort(res, 404, { fehler: ["Gibt es nicht."] });
        if (zuViel(ip)) return antwort(res, 429, { fehler: ["Zu viele Änderungen in kurzer Zeit."] });
        let alt; try { alt = await fassung(n, Number(teile[3])); } catch { return antwort(res, 404, { fehler: ["Diese Fassung gibt es nicht."] }); }
        const e = await speichere(n, { meta: alt.meta, css: alt.css, code: alt.code, notiz: `zurück auf Fassung ${teile[3]}`, von: "" });
        melde({ typ: "geaendert", name: n, version: e.version });
        return antwort(res, 200, { name: n, version: e.version });
      }
      return antwort(res, 405, { fehler: ["Diese Methode gibt es hier nicht. Siehe /anleitung."] });
    }
    if (req.method === "GET") {
      const datei = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
      const voll = path.join(OEFFENTLICH, path.normalize(datei).replace(/^(\.\.[/\\])+/, ""));
      if (voll.startsWith(OEFFENTLICH) && existsSync(voll)) {
        res.writeHead(200, { "Content-Type": MIME[path.extname(voll)] || "application/octet-stream", "Cache-Control": "no-cache" });
        return res.end(await fs.readFile(voll));
      }
    }
    antwort(res, 404, { fehler: ["Nicht gefunden. Anleitung: /anleitung"] });
  } catch (e) {
    if (e instanceof Voll) { if (!res.headersSent) antwort(res, 507, { fehler: [e.message] }); return; }
    console.error(e);
    if (!res.headersSent) antwort(res, 500, { fehler: ["Interner Fehler."] });
  }
});

process.on("unhandledRejection", e => console.error("Unbehandelt:", e));
process.on("uncaughtException", e => console.error("Unerwartet:", e));
await fs.mkdir(WELTEN, { recursive: true });
await saeen();
belegt = await groesse(DATEN);
server.listen(PORT, () => console.log(`Multiversum auf Port ${PORT}, Daten in ${DATEN}`));
