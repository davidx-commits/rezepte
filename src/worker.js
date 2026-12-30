import { Fehler, KATEGORIEN, hole, istDeutsch, liesLink } from './lesen.js';
import { artikelName, schluessel as artikel } from '../public/einkauf.js';
import { kiRezept, kiTon } from './ki.js';

const json = (o, status = 200, kopf = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...kopf } });
const te = new TextEncoder();
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const zufall = n => b64(crypto.getRandomValues(new Uint8Array(n)));

/* ---------- Datenbank ---------- */
let bereit;
const db = env => bereit ||= env.DB.batch([
  'CREATE TABLE IF NOT EXISTS einstellungen (k TEXT PRIMARY KEY, v TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS rezepte (id TEXT PRIMARY KEY, daten TEXT NOT NULL, erstellt INTEGER NOT NULL, geaendert INTEGER NOT NULL, geloescht INTEGER)',
  'CREATE TABLE IF NOT EXISTS bilder (id TEXT PRIMARY KEY, gross TEXT NOT NULL, klein TEXT NOT NULL, erstellt INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS plan (id TEXT PRIMARY KEY, tag TEXT NOT NULL, rezept TEXT NOT NULL, text TEXT NOT NULL, von TEXT NOT NULL, erstellt INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS plan_tag ON plan (tag)',
  'CREATE TABLE IF NOT EXISTS einkauf (id TEXT PRIMARY KEY, name TEXT NOT NULL, menge REAL, einheit TEXT NOT NULL, herkunft TEXT NOT NULL, erledigt INTEGER NOT NULL DEFAULT 0, von TEXT NOT NULL, erstellt INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS oft (k TEXT PRIMARY KEY, name TEXT NOT NULL, anzahl INTEGER NOT NULL, erst INTEGER NOT NULL, zuletzt INTEGER NOT NULL, versteckt INTEGER NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS plan_gekauft (id TEXT PRIMARY KEY)',
  'CREATE TABLE IF NOT EXISTS versuche (ip TEXT NOT NULL, zeit INTEGER NOT NULL)',
].map(s => env.DB.prepare(s))).then(() => erweitere(env)).catch(e => { bereit = null; throw e; });
// Spalten, die nach dem ersten Start dazukamen. markt: '' = Supermarkt, 'dm' = Drogerie
async function erweitere(env) {
  if (+await wert(env, 'schema') >= 2) return;
  for (const s of ["ALTER TABLE einkauf ADD COLUMN markt TEXT NOT NULL DEFAULT ''", 'ALTER TABLE oft ADD COLUMN markt TEXT'])
    try { await env.DB.prepare(s).run(); } catch (e) { if (!/duplicate column/i.test(e?.message)) throw e; }
  await env.DB.prepare("INSERT OR REPLACE INTO einstellungen (k,v) VALUES ('schema','2')").run();
}
const markt = x => x === 'dm' ? 'dm' : '';
const wert = async (env, k) => (await env.DB.prepare('SELECT v FROM einstellungen WHERE k=?').bind(k).first())?.v;

/* ---------- Zugang: ein gemeinsamer Haushaltscode, dazu der eigene Name ---------- */
async function ableiten(code, salz) {
  const k = await crypto.subtle.importKey('raw', te.encode(code), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode(salz), iterations: 20000 }, k, 256));
}
const schluessel = async env => crypto.subtle.importKey('raw', unb64(await wert(env, 'geheim')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const JAHR = 365 * 864e5;
async function keks(env, name) {
  const p = b64(te.encode(JSON.stringify({ n: name, bis: Date.now() + JAHR })));
  const s = b64(await crypto.subtle.sign('HMAC', await schluessel(env), te.encode(p)));
  return { 'set-cookie': `rz=${p}.${s}; Path=/; Max-Age=${JAHR / 1000}; HttpOnly; Secure; SameSite=Lax` };
}
async function wer(req, env) {
  const m = /(?:^|;\s*)rz=([\w-]+)\.([\w-]+)/.exec(req.headers.get('cookie') || '');
  if (!m || !await wert(env, 'geheim')) return null;
  try {
    if (!await crypto.subtle.verify('HMAC', await schluessel(env), unb64(m[2]), te.encode(m[1]))) return null;
    const o = JSON.parse(new TextDecoder().decode(unb64(m[1])));
    return o.bis > Date.now() ? o.n : null;
  } catch { return null; }
}
const pruefName = n => { const s = String(n ?? '').trim().slice(0, 30); if (!s) throw new Fehler('Bitte deinen Namen eintragen.'); return s; };
const pruefCode = c => { const s = String(c ?? '').trim(); if (s.length < 8 || s.length > 100) throw new Fehler('Der Haushaltscode braucht mindestens 8 Zeichen.'); return s; };
const neuerCode = async code => { const salz = zufall(16); return [['salz', salz], ['code', await ableiten(code, salz)], ['geheim', zufall(32)]]; };

/* ---------- Rezepte ---------- */
const txt = (x, n) => String(x ?? '').trim().slice(0, n);
const zeilen = (x, n, l) => (Array.isArray(x) ? x : []).map(s => typeof s === 'string' ? txt(s, l) : '').filter(Boolean).slice(0, n);
const zahl = (x, max) => { const n = Math.round(+x); return n > 0 && n <= max ? n : null; };
const link = x => /^https?:\/\/\S+$/.test(x || '') ? x.slice(0, 1000) : '';
const sauber = r => ({
  titel: txt(r.titel, 150), beschreibung: txt(r.beschreibung, 400),
  kategorie: KATEGORIEN.includes(r.kategorie) ? r.kategorie : 'Hauptgericht',
  portionen: zahl(r.portionen, 100), zeit: zahl(r.zeit, 20000),
  zutaten: zeilen(r.zutaten, 150, 300), schritte: zeilen(r.schritte, 100, 4000),
  notizen: txt(r.notizen, 4000), quelle: link(r.quelle),
});
// Gültiges Datum im Format JJJJ-MM-TT
const datum = x => { const s = String(x ?? ''), d = new Date(s + 'T00:00:00Z'); if (!/^\d{4}-\d\d-\d\d$/.test(s) || isNaN(d) || d.toISOString().slice(0, 10) !== s) throw new Fehler('Ungültiger Tag.'); return s; };
const raus = z => ({ id: z.id, erstellt: z.erstellt, geaendert: z.geaendert, ...JSON.parse(z.daten) });

// Führt ein gespeichertes Rezept mit neuem Material zusammen. Name, Kategorie und Notizen bleiben unangetastet.
async function ergaenzen(env, alt, q, text, bilder) {
  const material = [q.fertig ? JSON.stringify({ ...q.fertig, bild: undefined }) : q.text, text].filter(Boolean).join('\n\n');
  if (!material && !bilder.length) throw new Fehler('Es gibt nichts zum Ergänzen.');
  const { titel, zutaten, schritte, portionen, zeit } = alt;
  const k = await kiRezept(env, { text: material, bilder, basis: { titel, zutaten, schritte, portionen, zeit } }), n = sauber(k);
  if (k.gefunden === false || !n.zutaten.length && !n.schritte.length) throw new Fehler('Darin war nichts, was das Rezept ergänzt.', 422, q.art === 'video' ? 'video' : 'leer');
  const neu = q.quelle && q.quelle !== alt.quelle ? q.quelle : '';
  const rezept = {
    ...alt, titel: alt.titel || n.titel, beschreibung: alt.beschreibung || n.beschreibung,
    zutaten: n.zutaten.length ? n.zutaten : zutaten, schritte: n.schritte.length ? n.schritte : schritte,
    portionen: portionen || n.portionen, zeit: zeit || n.zeit, quelle: alt.quelle || neu,
    notizen: alt.quelle && neu && !alt.notizen.includes(neu) ? [alt.notizen, `Ergänzt aus: ${neu}`].filter(Boolean).join('\n\n') : alt.notizen,
  };
  const weniger = rezept.zutaten.length < zutaten.length || rezept.schritte.length < schritte.length;
  return { rezept, bildUrl: q.fertig?.bild || q.bild || '', bildWahl: k.bild || null, hinweis: ['Ergänzt. Schau kurz drüber und speichere dann.', weniger && 'Achtung: Es sind jetzt weniger Einträge als vorher.', txt(k.unklar, 300)].filter(Boolean).join(' ') };
}

async function einlesen(env, b) {
  const alt = b.basis && typeof b.basis === 'object' ? sauber(b.basis) : null;
  const text = txt(b.text, 24000);
  const bilder = (Array.isArray(b.bilder) ? b.bilder : []).filter(x => /^data:image\/(jpeg|png|webp);base64,/.test(x) && x.length < 1.5e6).slice(0, 10);
  let q = {};
  if (b.url) {
    try { q = await liesLink(b.url); }
    catch (e) { if (!text && !bilder.length) throw e; q = { quelle: link(b.url) }; }
    if (q.fertig && !alt) {
      const f = q.fertig;
      if (istDeutsch([...f.zutaten, ...f.schritte].join(' '))) return { rezept: { ...sauber(f), quelle: q.quelle }, bildUrl: f.bild, hinweis: '' };
      try {
        const k = await kiRezept(env, { text: JSON.stringify({ ...f, bild: undefined }) });
        if (k.gefunden !== false && k.zutaten?.length) return { rezept: { ...sauber(k), quelle: q.quelle }, bildUrl: f.bild, hinweis: 'Automatisch übersetzt und umgerechnet.' };
      } catch { }
      return { rezept: { ...sauber(f), quelle: q.quelle }, bildUrl: f.bild, hinweis: 'Die Übersetzung hat nicht geklappt, das Rezept ist im Original übernommen.' };
    }
  }
  if (alt) return ergaenzen(env, alt, q, text, bilder);
  const alles = [q.text, text].filter(Boolean).join('\n\n');
  if (!alles && !bilder.length) throw new Fehler('Es gibt nichts zum Einlesen.');
  const k = await kiRezept(env, { text: alles, bilder });
  const rezept = { ...sauber(k), quelle: q.quelle || '' };
  if (k.gefunden === false || !rezept.zutaten.length && !rezept.schritte.length)
    throw new Fehler(q.art === 'video' ? 'In der Beschreibung des Videos steht kein Rezept.' : 'Darin war kein Rezept zu erkennen.', 422, q.art === 'video' ? 'video' : 'leer');
  return { rezept, bildUrl: q.bild || '', bildWahl: k.bild || null, hinweis: txt(k.unklar, 300) };
}

// Merkt sich Abgehaktes. Derselbe Artikel zählt höchstens einmal in 12 Stunden.
async function lerne(env, zeilen) {
  const m = new Map();
  for (const z of zeilen) { const n = artikelName(z.name), k = artikel(n); if (k) m.set(k, { k, n, markt: markt(z.markt), hand: m.get(k)?.hand || !z.herkunft ? 1 : 0 }); }
  if (!m.size) return;
  const t = Date.now();
  await env.DB.prepare(`INSERT INTO oft (k,name,anzahl,erst,zuletzt,markt) SELECT value->>'k', value->>'n', 1, ?1, ?1, value->>'markt' FROM json_each(?2) WHERE true
    ON CONFLICT(k) DO UPDATE SET name=excluded.name, markt=excluded.markt,
      versteckt=CASE WHEN k IN (SELECT value->>'k' FROM json_each(?2) WHERE value->>'hand'=1) THEN 0 ELSE versteckt END,
      erst=CASE WHEN anzahl=0 THEN ?1 ELSE erst END,
      zuletzt=CASE WHEN ?1-zuletzt>43200000 OR anzahl=0 THEN ?1 ELSE zuletzt END,
      anzahl=anzahl+(?1-zuletzt>43200000 OR anzahl=0)`).bind(t, JSON.stringify([...m.values()])).run();
}

async function api(req, env, url) {
  const pfad = url.pathname.slice(5), M = req.method;
  if (M !== 'GET' && req.headers.get('origin') !== url.origin) throw new Fehler('Nicht erlaubt.', 403);
  if (+req.headers.get('content-length') > 12e6) throw new Fehler('Die Datei ist zu groß.', 413);
  await db(env);
  const body = async () => { try { const o = await req.json(); if (o && typeof o === 'object') return o; } catch { } throw new Fehler('Ungültige Anfrage.'); };

  if (pfad === 'start' && M === 'GET') return json({ eingerichtet: !!await wert(env, 'code'), name: await wer(req, env), kategorien: KATEGORIEN });

  if (pfad === 'einrichten' && M === 'POST') {
    const b = await body(), name = pruefName(b.name), paare = await neuerCode(pruefCode(b.code));
    // Nur wer zuerst kommt, legt den Code fest
    const r = await env.DB.prepare("INSERT OR IGNORE INTO einstellungen (k,v) VALUES ('angelegt','1')").run();
    if (!r.meta.changes) throw new Fehler('Das Rezeptbuch ist schon eingerichtet.', 409);
    await env.DB.batch(paare.map(([k, v]) => env.DB.prepare('INSERT OR REPLACE INTO einstellungen (k,v) VALUES (?,?)').bind(k, v)));
    return json({ name }, 200, await keks(env, name));
  }
  if (pfad === 'anmelden' && M === 'POST') {
    const b = await body(), name = pruefName(b.name), ip = req.headers.get('cf-connecting-ip') || '-', jetzt = Date.now();
    await env.DB.prepare('DELETE FROM versuche WHERE zeit<?').bind(jetzt - 9e5).run();
    const { n } = await env.DB.prepare('SELECT COUNT(*) n FROM versuche WHERE ip=?').bind(ip).first();
    if (n >= 10) throw new Fehler('Zu viele Versuche. Bitte in 15 Minuten noch einmal.', 429);
    const soll = await wert(env, 'code');
    if (!soll || await ableiten(String(b.code ?? '').trim().slice(0, 100), await wert(env, 'salz')) !== soll) {
      await env.DB.prepare('INSERT INTO versuche (ip,zeit) VALUES (?,?)').bind(ip, jetzt).run();
      throw new Fehler('Der Haushaltscode stimmt nicht.', 401);
    }
    return json({ name }, 200, await keks(env, name));
  }

  const name = await wer(req, env);
  if (!name) throw new Fehler('Bitte anmelden.', 401, 'anmelden');

  if (pfad === 'abmelden' && M === 'POST') return json({}, 200, { 'set-cookie': 'rz=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax' });
  if (pfad === 'code' && M === 'POST') {
    const paare = await neuerCode(pruefCode((await body()).code));
    await env.DB.batch(paare.map(([k, v]) => env.DB.prepare('INSERT OR REPLACE INTO einstellungen (k,v) VALUES (?,?)').bind(k, v)));
    return json({}, 200, await keks(env, name));
  }

  if (pfad === 'rezepte' && M === 'GET') {
    const { results } = await env.DB.prepare('SELECT * FROM rezepte WHERE geloescht IS NULL ORDER BY erstellt DESC').all();
    return json(results.map(raus));
  }
  if (pfad === 'rezepte' && M === 'POST') {
    const b = await body(), r = { ...sauber(b), bild: /^[\w-]{10,40}$/.test(b.bild || '') ? b.bild : '', favorit: false, von: name }, jetzt = Date.now(), id = zufall(9);
    if (!r.titel) throw new Fehler('Das Rezept braucht einen Namen.');
    await env.DB.prepare('INSERT INTO rezepte (id,daten,erstellt,geaendert) VALUES (?,?,?,?)').bind(id, JSON.stringify(r), jetzt, jetzt).run();
    return json({ id, erstellt: jetzt, geaendert: jetzt, ...r });
  }
  const m = /^rezepte\/([\w-]+)(?:\/(favorit|zurueck))?$/.exec(pfad);
  if (m) {
    const [, id, tun] = m, z = await env.DB.prepare('SELECT * FROM rezepte WHERE id=?').bind(id).first();
    if (!z) throw new Fehler('Dieses Rezept gibt es nicht mehr.', 404);
    if (M === 'DELETE' && !tun) { await env.DB.prepare('UPDATE rezepte SET geloescht=? WHERE id=?').bind(Date.now(), id).run(); return json({}); }
    if (M === 'POST' && tun === 'zurueck') { await env.DB.prepare('UPDATE rezepte SET geloescht=NULL WHERE id=?').bind(id).run(); return json(raus(z)); }
    if (z.geloescht) throw new Fehler('Dieses Rezept wurde gelöscht.', 404);
    const alt = JSON.parse(z.daten);
    if (M === 'POST' && tun === 'favorit') {
      const neu = { ...alt, favorit: !!(await body()).favorit };
      await env.DB.prepare('UPDATE rezepte SET daten=? WHERE id=?').bind(JSON.stringify(neu), id).run();
      return json(raus({ ...z, daten: JSON.stringify(neu) }));
    }
    if (M === 'PUT' && !tun) {
      const b = await body();
      const neu = { ...alt, ...sauber(b), bild: /^[\w-]{10,40}$/.test(b.bild || '') ? b.bild : '' }, jetzt = Date.now();
      if (!neu.titel) throw new Fehler('Das Rezept braucht einen Namen.');
      const r = await env.DB.prepare('UPDATE rezepte SET daten=?, geaendert=? WHERE id=? AND geaendert=?').bind(JSON.stringify(neu), jetzt, id, +b.geaendert || 0).run();
      if (!r.meta.changes) throw new Fehler('Jemand anderes hat das Rezept gerade geändert. Bitte neu öffnen.', 409);
      return json({ id, erstellt: z.erstellt, geaendert: jetzt, ...neu });
    }
  }

  /* Wochenplan */
  if (pfad === 'plan' && M === 'GET') {
    const { results } = await env.DB.prepare('SELECT id,tag,rezept,text,von, id IN (SELECT id FROM plan_gekauft) gekauft FROM plan WHERE tag>=? AND tag<=? ORDER BY tag, erstellt').bind(datum(url.searchParams.get('von')), datum(url.searchParams.get('bis'))).all();
    return json(results);
  }
  if (pfad === 'plan' && M === 'POST') {
    const b = await body(), tag = datum(b.tag), id = zufall(9), rid = /^[\w-]{6,40}$/.test(b.rezept || '') ? b.rezept : '';
    let text = txt(b.text, 150);
    if (rid) { const z = await env.DB.prepare('SELECT daten FROM rezepte WHERE id=?').bind(rid).first(); if (!z) throw new Fehler('Dieses Rezept gibt es nicht mehr.', 404); text = JSON.parse(z.daten).titel; }
    if (!text) throw new Fehler('Was soll es geben?');
    await env.DB.prepare('INSERT INTO plan (id,tag,rezept,text,von,erstellt) VALUES (?,?,?,?,?,?)').bind(id, tag, rid, text, name, Date.now()).run();
    return json({ id, tag, rezept: rid, text, von: name });
  }
  const pm = /^plan\/([\w-]+)$/.exec(pfad);
  if (pm && M === 'PUT') {
    const tag = datum((await body()).tag), r = await env.DB.prepare('UPDATE plan SET tag=?, erstellt=? WHERE id=?').bind(tag, Date.now(), pm[1]).run();
    if (!r.meta.changes) throw new Fehler('Dieser Eintrag ist nicht mehr da.', 404);
    return json({});
  }
  if (pm && M === 'DELETE') { await env.DB.prepare('DELETE FROM plan WHERE id=?').bind(pm[1]).run(); return json({}); }

  /* Einkaufsliste */
  if (pfad === 'oft' && M === 'GET') {
    const alle = () => env.DB.prepare('SELECT k,name,anzahl,erst,zuletzt,versteckt,markt FROM oft ORDER BY anzahl DESC, zuletzt DESC LIMIT 400').all().then(r => r.results);
    let l = await alle();
    if (!l.length) { // Beim ersten Mal aus dem lernen, was schon abgehakt auf der Liste steht
      const { results } = await env.DB.prepare('SELECT name,herkunft,markt FROM einkauf WHERE erledigt=1').all();
      if (results.length) { await lerne(env, results); l = await alle(); }
    }
    return json(l);
  }
  if (pfad === 'oft' && M === 'PUT') {
    const b = await body(), n = artikelName(txt(b.name, 120)), k = artikel(n), weg = b.versteckt ? 1 : 0;
    if (!k) throw new Fehler('Welcher Artikel?');
    await env.DB.prepare('INSERT INTO oft (k,name,anzahl,erst,zuletzt,versteckt,markt) VALUES (?1,?2,0,0,0,?3,?4) ON CONFLICT(k) DO UPDATE SET versteckt=?3').bind(k, n, weg, markt(b.markt)).run();
    return json({});
  }
  if (pfad === 'einkauf') {
    const ids = b => { const l = (Array.isArray(b.ids) ? b.ids : []).filter(x => /^[\w-]{6,40}$/.test(x)).slice(0, 500); return JSON.stringify(l); };
    if (M === 'POST') {
      const b = await body(), jetzt = Date.now();
      const neu = (Array.isArray(b.posten) ? b.posten : []).slice(0, 300).map((p, i) => ({ id: zufall(9), name: txt(p?.name, 120), menge: p?.menge > 0 && p.menge < 1e6 ? +p.menge : null, einheit: txt(p?.einheit, 12), herkunft: txt(p?.herkunft, 150), erledigt: p?.erledigt ? 1 : 0, markt: markt(p?.markt), zeit: jetzt + i })).filter(p => p.name);
      if (!neu.length) throw new Fehler('Was soll auf die Liste?');
      const plan = JSON.stringify((Array.isArray(b.plan) ? b.plan : []).filter(x => /^[\w-]{6,40}$/.test(x)).slice(0, 100));
      await env.DB.batch([
        env.DB.prepare("INSERT INTO einkauf (id,name,menge,einheit,herkunft,erledigt,markt,von,erstellt) SELECT value->>'id', value->>'name', value->>'menge', value->>'einheit', value->>'herkunft', value->>'erledigt', value->>'markt', ?, value->>'zeit' FROM json_each(?)").bind(name, JSON.stringify(neu)),
        env.DB.prepare('INSERT OR IGNORE INTO plan_gekauft (id) SELECT value FROM json_each(?)').bind(plan),
      ]);
    } else if (M === 'PUT') {
      const b = await body(), an = b.erledigt ? 1 : 0;
      if ('markt' in b) await env.DB.prepare('UPDATE einkauf SET markt=? WHERE id IN (SELECT value FROM json_each(?))').bind(markt(b.markt), ids(b)).run();
      else {
      const { results: neu } = await env.DB.prepare('UPDATE einkauf SET erledigt=?1 WHERE erledigt<>?1 AND id IN (SELECT value FROM json_each(?2)) RETURNING name, herkunft, markt').bind(an, ids(b)).all();
      if (an) await lerne(env, neu);
      }
    } else if (M === 'DELETE') await env.DB.prepare('DELETE FROM einkauf WHERE id IN (SELECT value FROM json_each(?))').bind(ids(await body())).run();
    const { results } = await env.DB.prepare('SELECT id,name,menge,einheit,herkunft,erledigt,markt FROM einkauf ORDER BY erstellt').all();
    return json(results);
  }

  if (pfad === 'einlesen' && M === 'POST') return json(await einlesen(env, await body()));
  if (pfad === 'ton' && M === 'POST') {
    const s = await req.text();
    if (s.length > 4e6 || !/^[A-Za-z0-9+/=]+$/.test(s.slice(0, 200))) throw new Fehler('Der Ton ist nicht lesbar.');
    return json({ text: await kiTon(env, s) });
  }

  if (pfad === 'bilder' && M === 'POST') {
    const b = await body(), id = zufall(12);
    for (const s of [b.gross, b.klein]) if (!/^data:image\/jpeg;base64,/.test(s || '') || s.length > 1.6e6) throw new Fehler('Das Bild ist nicht lesbar oder zu groß.');
    await env.DB.prepare('INSERT INTO bilder (id,gross,klein,erstellt) VALUES (?,?,?,?)').bind(id, b.gross.slice(23), b.klein.slice(23), Date.now()).run();
    return json({ id });
  }
  const bm = /^bilder\/([\w-]+)$/.exec(pfad);
  if (bm && M === 'GET') {
    const spalte = url.searchParams.has('klein') ? 'klein' : 'gross';
    const z = await env.DB.prepare(`SELECT ${spalte} b FROM bilder WHERE id=?`).bind(bm[1]).first();
    if (!z) throw new Fehler('Bild fehlt.', 404);
    return new Response(unb64(z.b), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
  }
  // Fremdes Bild durchreichen, damit der Browser es verkleinern und speichern kann
  if (pfad === 'fremdbild' && M === 'GET') {
    const { r } = await hole(url.searchParams.get('u') || '', { accept: 'image/jpeg,image/png,image/webp,image/avif,*/*;q=0.5' });
    const typ = r.headers.get('content-type') || '';
    if (!r.ok || !/^image\/(jpeg|jpg|png|webp|avif|gif)/i.test(typ)) { await r.body?.cancel(); throw new Fehler('Das Bild ließ sich nicht laden.', 502); }
    return new Response(r.body, { headers: { 'content-type': typ, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" } });
  }
  if (pfad === 'export' && M === 'GET') {
    const { results } = await env.DB.prepare('SELECT * FROM rezepte WHERE geloescht IS NULL ORDER BY erstellt').all();
    return json(results.map(raus), 200, { 'content-disposition': 'attachment; filename="rezepte.json"' });
  }
  throw new Fehler('Nicht gefunden.', 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return new Response('Nicht gefunden', { status: 404 });
    try { return await api(req, env, url); }
    catch (e) {
      if (e instanceof Fehler) return json({ fehler: e.message, code: e.code }, e.status);
      console.error(e?.stack || e);
      return json({ fehler: 'Da ist etwas schiefgelaufen. Bitte noch einmal versuchen.' }, 500);
    }
  },
};
