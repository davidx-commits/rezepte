// Holt Rezepte aus Links: Rezeptseiten (schema.org), Instagram, TikTok, YouTube, sonstige Seiten.

export class Fehler extends Error {
  constructor(text, status = 400, code = '') { super(text); this.status = status; this.code = code; }
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é', egrave: 'è', deg: '°', ndash: '–', mdash: '–', frac12: '½', frac14: '¼', frac34: '¾', hellip: '…', bdquo: '„', ldquo: '“', rdquo: '”', rsquo: '’' };
const zeichen = n => { try { return String.fromCodePoint(n); } catch { return ''; } };
export const entities = s => String(s ?? '').replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) =>
  e[0] === '#' ? zeichen(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m);

export const zuText = html => entities(String(html ?? '')
  .replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<(script|style|noscript|svg|nav|footer|iframe|template)\b[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<(br|\/p|\/li|\/div|\/h\d|\/tr|\/section)\b[^>]*>/gi, '\n')
  .replace(/<[^>]+>/g, ' '))
  .replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

const zeile = s => zuText(entities(s)).replace(/\s+/g, ' ').trim();

// Nur öffentliche Webadressen, keine IPs oder internen Namen
export function pruefeUrl(s) {
  let u;
  try { u = new URL(s); } catch { throw new Fehler('Das ist kein gültiger Link.'); }
  const h = u.hostname;
  if (!/^https?:$/.test(u.protocol) || u.port || u.username || !h.includes('.') || h.startsWith('[') || /^[\d.]+$/.test(h) || /\.(local|internal|localhost)$/i.test(h))
    throw new Fehler('Dieser Link lässt sich nicht öffnen.');
  return u;
}

export async function hole(url, kopf = {}) {
  let u = pruefeUrl(url);
  for (let i = 0; i < 6; i++) {
    let r;
    try {
      r = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; Haushalts-Rezeptbuch/1.0)', 'accept-language': 'de-DE,de;q=0.9,en;q=0.6', accept: 'text/html,application/json;q=0.9,*/*;q=0.8', ...kopf } });
    } catch { throw new Fehler('Die Seite antwortet nicht.', 502, 'gesperrt'); }
    const ziel = r.headers.get('location');
    if (r.status >= 300 && r.status < 400 && ziel) { u = pruefeUrl(new URL(ziel, u)); continue; }
    return { r, url: u };
  }
  throw new Fehler('Der Link leitet endlos weiter.', 502);
}

async function seite(url) {
  const { r, url: ziel } = await hole(url);
  if (!r.ok) { await r.body?.cancel(); throw new Fehler(`Die Seite lässt sich nicht automatisch lesen (Antwort ${r.status}).`, 502, 'gesperrt'); }
  if (+r.headers.get('content-length') > 6e6) throw new Fehler('Die Seite ist zu groß.', 502);
  return { html: (await r.text()).slice(0, 3e6), url: ziel };
}

const meta = (html, name) => {
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi))
    if (new RegExp(`(?:property|name)\\s*=\\s*["']${name}["']`, 'i').test(tag)) {
      const m = tag.match(/content\s*=\s*"([^"]*)"/i) || tag.match(/content\s*=\s*'([^']*)'/i);
      if (m) return entities(m[1]).trim();
    }
  return '';
};

/* ---------- schema.org-Rezepte ---------- */
const liste = x => x == null ? [] : Array.isArray(x) ? x : [x];
const istRezept = o => liste(o?.['@type']).some(t => /(^|\/)Recipe$/.test(t));
function suche(o, tiefe = 0) {
  if (!o || typeof o !== 'object' || tiefe > 6) return null;
  if (Array.isArray(o)) { for (const x of o) { const f = suche(x, tiefe + 1); if (f) return f; } return null; }
  if (istRezept(o)) return o;
  return suche(o['@graph'], tiefe + 1) || suche(o.mainEntity, tiefe + 1) || suche(o.mainEntityOfPage, tiefe + 1);
}
function schritte(x) {
  if (typeof x === 'string') return zuText(entities(x)).split(/\n+/).map(s => s.replace(/^\s*(\d+[.)]|[-•*])\s+/, '').trim()).filter(Boolean);
  if (Array.isArray(x)) return x.flatMap(schritte);
  if (!x || typeof x !== 'object') return [];
  if (x.itemListElement) return [...(x.name ? [zeile(x.name).replace(/:?$/, ':')] : []), ...schritte(x.itemListElement)];
  return schritte(x.text || x.name || '');
}
const bildUrl = x => { const b = liste(x)[0]; return typeof b === 'string' ? b : b?.url ? bildUrl(b.url) : b?.contentUrl || ''; };
export function minuten(s) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?)?/i.exec(String(s ?? ''));
  return m ? Math.round((+m[1] || 0) * 1440 + (+m[2] || 0) * 60 + (+m[3] || 0)) || null : null;
}
export function ausSchema(html, basis) {
  for (const [, roh] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let o;
    try { o = JSON.parse(roh.trim()); } catch { try { o = JSON.parse(roh.replace(/[\u0000-\u001f]+/g, ' ').trim()); } catch { continue; } }
    const r = suche(o);
    if (!r) continue;
    const zutaten = liste(r.recipeIngredient || r.ingredients).map(zeile).filter(Boolean), s = schritte(r.recipeInstructions);
    if (!zutaten.length || !s.length) continue;
    const portionen = liste(r.recipeYield).map(y => /\d+/.exec(String(y?.value ?? y))?.[0]).find(Boolean);
    let bild = bildUrl(r.image); try { bild = bild ? new URL(entities(bild), basis).href : ''; } catch { bild = ''; }
    return {
      titel: zeile(r.name), beschreibung: zeile(r.description).slice(0, 400), zutaten, schritte: s,
      portionen: +portionen || null, zeit: minuten(r.totalTime) || (minuten(r.prepTime) || 0) + (minuten(r.cookTime) || 0) || null,
      kategorie: rateKategorie([r.name, ...liste(r.recipeCategory), ...liste(r.keywords)].join(' ')), bild,
    };
  }
  return null;
}
export const KATEGORIEN = ['Frühstück', 'Hauptgericht', 'Beilage', 'Salat', 'Suppe', 'Backen', 'Dessert', 'Snack', 'Getränk', 'Soße & Dip'];
export function rateKategorie(s) {
  const regeln = [['Frühstück', /frühstück|breakfast|porridge|müsli|granola/i], ['Getränk', /getränk|smoothie|cocktail|drink|limonade/i], ['Suppe', /suppe|eintopf|soup/i], ['Salat', /salat|salad/i], ['Backen', /kuchen|torte|brot|brötchen|gebäck|plätzchen|muffin|backen|cake|bread|cookie/i], ['Dessert', /dessert|nachtisch|nachspeise|\beis\b|pudding|creme/i], ['Soße & Dip', /soße|sauce|dip|pesto|aufstrich|dressing/i], ['Beilage', /beilage|side dish/i], ['Snack', /snack|fingerfood|vorspeise|häppchen|appetizer/i]];
  // Der Titel steht vorn, ein Hauptgericht-Hinweis schlägt Nebenbegriffe wie "Sauce"
  if (/hauptgericht|hauptspeise|main course|main dish/i.test(s)) return 'Hauptgericht';
  return regeln.find(([, r]) => r.test(s))?.[0] || 'Hauptgericht';
}
export const istDeutsch = s => {
  const z = r => (s.match(r) || []).length;
  return z(/\b(und|mit|die|der|den|das|dem|in|zu|auf|etwas)\b/gi) >= z(/\b(and|the|with|of|to|until|e|con|di|il|la|et|le|les|avec|y|el|los)\b/gi);
};

/* ---------- Link -> { fertig?, text?, bild, quelle, art } ---------- */
export async function liesLink(eingabe) {
  let u = pruefeUrl(eingabe);
  // Kurzlinks aus den Apps erst auflösen
  if (/(^|\.)instagram\.com$/.test(u.hostname) && /^\/share\//.test(u.pathname) || /^(vm|vt)\.tiktok\.com$/.test(u.hostname) || /(^|\.)tiktok\.com$/.test(u.hostname) && /^\/t\//.test(u.pathname) || u.hostname === 'pin.it') {
    const { r, url } = await hole(u.href); await r.body?.cancel(); u = url;
  }
  const h = u.hostname.replace(/^(www|m)\./, '');
  if (h === 'instagram.com') return instagram(u);
  if (h.endsWith('tiktok.com')) return tiktok(u);
  if (h === 'youtu.be' || h.endsWith('youtube.com')) return youtube(u);
  const { html, url } = await seite(u.href);
  const quelle = url.href, bild = (() => { try { return new URL(meta(html, 'og:image'), url).href; } catch { return ''; } })();
  const fertig = ausSchema(html, url);
  if (fertig) return { fertig: { ...fertig, bild: fertig.bild || (meta(html, 'og:image') ? bild : '') }, quelle, art: 'web' };
  const text = [meta(html, 'og:title'), meta(html, 'og:description'), zuText(html.replace(/^[\s\S]*?<body/i, '<body'))].filter(Boolean).join('\n\n').slice(0, 24000);
  if (text.length < 80) throw new Fehler('Auf der Seite war kein lesbarer Text.', 422, 'gesperrt');
  return { text, bild: meta(html, 'og:image') ? bild : '', quelle, art: 'web' };
}

async function instagram(u) {
  const code = /\/(?:p|reels?|tv)\/([\w-]+)/.exec(u.pathname)?.[1];
  if (!code) throw new Fehler('Bitte den Link zu einem einzelnen Beitrag oder Reel nehmen.');
  const quelle = `https://www.instagram.com/p/${code}/`;
  let text = '', bild = '';
  try {
    const { html } = await seite(`${quelle}embed/captioned/`);
    text = zuText(/<div class="Caption"[^>]*>([\s\S]*?)(?:<div class="CaptionComments"|<\/div>)/.exec(html)?.[1] || '');
    bild = entities(/<img[^>]*class="EmbeddedMediaImage"[^>]*?src="([^"]+)"/.exec(html)?.[1] || '');
  } catch { }
  if (text.length < 40) try {
    const { html } = await seite(quelle);
    text = meta(html, 'og:description') || text; bild ||= meta(html, 'og:image');
  } catch { }
  if (text.length < 40) throw new Fehler('Instagram gibt diesen Beitrag nicht automatisch heraus.', 422, 'instagram');
  return { text, bild, quelle, art: 'video' };
}

async function tiktok(u) {
  const quelle = u.origin + u.pathname;
  const { r } = await hole('https://www.tiktok.com/oembed?url=' + encodeURIComponent(quelle));
  const o = r.ok ? await r.json().catch(() => null) : null;
  if (!o?.title) throw new Fehler('TikTok gibt dieses Video nicht automatisch heraus.', 422, 'video');
  return { text: o.title, bild: o.thumbnail_url || '', quelle, art: 'video' };
}

async function youtube(u) {
  const id = u.hostname === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v') || /\/(?:shorts|embed|live)\/([\w-]+)/.exec(u.pathname)?.[1];
  if (!/^[\w-]{6,20}$/.test(id || '')) throw new Fehler('Bitte den Link zu einem einzelnen Video nehmen.');
  const quelle = `https://www.youtube.com/watch?v=${id}`;
  let titel = '', text = '';
  try { const { r } = await hole('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(quelle)); if (r.ok) titel = (await r.json()).title || ''; } catch { }
  try {
    const { html } = await seite(quelle);
    const m = /"shortDescription":("(?:[^"\\]|\\.)*")/.exec(html);
    text = m ? JSON.parse(m[1]) : meta(html, 'og:description');
    titel ||= meta(html, 'og:title');
  } catch { }
  if ((titel + text).length < 60) throw new Fehler('YouTube gibt die Beschreibung nicht heraus.', 422, 'video');
  return { text: `${titel}\n\n${text}`.slice(0, 12000), bild: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, quelle, art: 'video' };
}
