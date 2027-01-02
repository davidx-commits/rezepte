import { buendle, daheim, istDrogerie, reihe, rhythmus, schluessel, vorschlaege, zerlege } from './einkauf.js';
import { rechne } from './menge.js';
import { ausDatei, ladeBild, lies, male, standbilder, ton } from './medien.js';

const app = document.getElementById('app');
let ich = null, kategorien = [], rezepte = [], suche = '', filter = 'Alle', entwurf = null, sperre = null, listeY = 0, plan = [], versatz = 0, herkunft = '', korb = [], haken = new Map(), kuhr, oft = [], markt = '', oftAuf = false;
try { oftAuf = localStorage.getItem('oftAuf') === '1'; } catch { }
try { markt = localStorage.getItem('markt') === 'dm' ? 'dm' : ''; } catch { }

/* ---------- Helfer ---------- */
function h(tag, eig = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(eig)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kinder.flat().filter(x => x != null && x !== false));
  return e;
}
const I = {
  topf: '<path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM2 12h2m16 0h2M3 10h18"/><g class="dampf"><path d="M9 7c-1-1.3 1-2 0-3.5M15 7c-1-1.3 1-2 0-3.5M12 6.5c-1-1.3 1-2 0-3.5"/></g>',
  bild: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.7"/><path d="m4 18 5.5-5 3.5 3 3-2.5 4.5 4"/>',
  zahn: '<path d="M4 7h9m5 0h2M4 17h2m5 0h9"/><circle cx="15.5" cy="7" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/>',
  zurueck: '<path d="M15 5l-7 7 7 7"/>', herz: '<path d="M12 20S4 15 4 9.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.2C20 15 12 20 12 20z"/>',
  buch: '<path d="M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5V20"/>',
  kalender: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4m8-4v4"/>', plus: '<path d="M12 5v14M5 12h14"/>', vor: '<path d="M9 5l7 7-7 7"/>',
  korb: '<path d="M5 9h14l-1.3 9.2a2 2 0 0 1-2 1.8H8.3a2 2 0 0 1-2-1.8zM8.5 9l2.5-5m4.5 5L13 4"/>', haken: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', lupe: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>', flamme: '<path d="M12 3c.5 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2 1-3.5 2-4.5.3 1.5 1 2.2 1.8 2.5C10 9 10.5 5.5 12 3z"/>',
  stift: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>', zu: '<path d="M6 6l12 12M18 6L6 18"/>',
};
const icon = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = I[n]; return s; };
const rund = (n, name, onclick, k = '') => h('button', { class: 'rund ' + k, type: 'button', 'aria-label': name, title: name, onclick }, icon(n));
async function api(pfad, methode = 'GET', daten) {
  let r;
  try { r = await fetch('/api/' + pfad, { method: methode, ...(daten !== undefined && { headers: { 'content-type': 'application/json' }, body: typeof daten === 'string' ? daten : JSON.stringify(daten) }) }); }
  catch { throw new Error('Keine Verbindung. Bist du online?'); }
  const o = await r.json().catch(() => ({}));
  if (!r.ok) { if (o.code === 'anmelden') { ich = null; zeige(); } throw Object.assign(new Error(o.fehler || 'Das hat nicht geklappt.'), { code: o.code }); }
  return o;
}
let tuhr;
function toast(text, knopf, tun) {
  const t = document.getElementById('toast'); clearTimeout(tuhr);
  t.replaceChildren(h('span', {}, text), knopf ? h('button', { onclick: () => { t.className = ''; tun(); } }, knopf) : '');
  t.className = 'da'; tuhr = setTimeout(() => t.className = '', knopf ? 8000 : 2200);
}
const dauer = m => m ? m < 60 ? `${m} Min.` : `${Math.floor(m / 60)} Std.${m % 60 ? ` ${m % 60} Min.` : ''}` : '';
const domain = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const istGruppe = z => /:$/.test(z) && z.length < 60;
const bildweg = (id, klein) => `/api/bilder/${id}${klein ? '?klein' : ''}`;
const platz = () => h('div', { class: 'platz' }, icon('topf'));
const gehe = x => { if (location.hash === x) zeige(); else location.hash = x; };
function dialog(...inhalt) {
  const d = h('dialog', { onclose: () => d.remove() }, h('div', {}, ...inhalt)); document.body.append(d); d.showModal(); return d;
}

/* ---------- Start ---------- */
const teil = (() => { // Geteilter Link: Android (?url/text) oder iPhone-Kurzbefehl (/?url=…, auch unkodiert)
  const roh = location.search; if (!roh) return '';
  history.replaceState(null, '', '/' + location.hash);
  const p = new URLSearchParams(roh), einfach = /[?&]url=(https?:\/\/.*)$/.exec(roh);
  return einfach ? einfach[1] : [p.get('url'), p.get('text'), p.get('title')].filter(Boolean).join('\n');
})();
let geteilt = teil;
async function start() {
  try {
    const s = await api('start'); kategorien = s.kategorien; ich = s.name;
    if (!ich) return tor(s.eingerichtet);
    await laden(); zeige();
    if (geteilt) { const g = geteilt; geteilt = ''; einlesen({ eingabe: g }); }
  } catch (e) { app.replaceChildren(h('div', { class: 'tor' }, h('form', {}, h('h1', {}, 'Gerade nicht erreichbar'), h('p', {}, e.message), h('button', { class: 'haupt', type: 'button', onclick: start }, 'Noch einmal versuchen')))); }
}
const laden = async () => { rezepte = await api('rezepte'); };
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !ich) return;
  if (document.querySelector('.koch')) return wach();
  if (location.hash === '#plan') { if (!document.querySelector('dialog')) planer(); return; }
  if (location.hash === '#einkauf') return holeKorb();
  try { await laden(); if (!location.hash && !document.querySelector('dialog,.lade')) malListe(); } catch { }
});
const ruhig = matchMedia('(prefers-reduced-motion:reduce)');
addEventListener('hashchange', () => { document.startViewTransition && !ruhig.matches ? document.startViewTransition(() => { zeige(); }) : zeige(); });
addEventListener('beforeunload', e => { if (/^#(neu|bearb)/.test(location.hash) && entwurf) e.preventDefault(); });

function tor(da) {
  const f = h('p', { class: 'fehler', role: 'alert' });
  const name = h('input', { id: 'name', required: true, maxlength: 30, autocomplete: 'given-name' });
  const code = h('input', { id: 'code', type: 'password', required: true, minlength: da ? null : 8, autocomplete: da ? 'current-password' : 'new-password' });
  app.replaceChildren(h('div', { class: 'tor' }, h('form', {
    onsubmit: async e => {
      e.preventDefault(); const b = e.submitter; b.disabled = true; f.textContent = '';
      try { await api(da ? 'anmelden' : 'einrichten', 'POST', { name: name.value, code: code.value }); await start(); }
      catch (x) { f.textContent = x.message; b.disabled = false; }
    },
  }, icon('topf'), h('h1', {}, 'Unsere Rezepte'),
    h('p', {}, da ? 'Mit dem Haushaltscode kommst du hinein.' : 'Leg einen Code für euren Haushalt fest. Alle melden sich damit und mit ihrem Namen an.'),
    h('label', {}, 'Dein Name', name), h('label', {}, 'Haushaltscode', code, da ? null : h('small', {}, 'Mindestens 8 Zeichen')), f,
    h('button', { class: 'haupt' }, da ? 'Anmelden' : 'Rezeptbuch anlegen'))));
}

function zeige() {
  document.querySelectorAll('dialog').forEach(d => d.close()); sperre?.release?.().catch(() => { }); sperre = null;
  if (!ich) return start();
  const w = location.hash;
  if (!w || w === '#' || w === '#plan') herkunft = w === '#plan' ? w : '';
  if (w === '#neu' || w.startsWith('#bearbeiten-')) return formular(w === '#neu' ? null : rezepte.find(r => r.id === w.slice(12)));
  clearInterval(kuhr); document.body.dataset.ort = w.slice(1).split('-')[0] || 'start';
  if (w === '#plan') return planer();
  if (w === '#einkauf') return einkauf();
  if (w.startsWith('#r-')) { const r = rezepte.find(x => x.id === w.slice(3)); if (r) return detail(r); }
  uebersicht();
}

/* ---------- Übersicht ---------- */
function hinzu() {
  const feld = h('textarea', {
    id: 'eingabe', rows: 3, 'aria-label': 'Link oder Rezepttext', placeholder: 'Link oder Rezepttext einfügen',
    onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && /^\s*https?:\S+\s*$/.test(feld.value)) { e.preventDefault(); los(); } },
  });
  const los = () => feld.value.trim() ? einlesen({ eingabe: feld.value }) : feld.focus();
  const datei = h('input', { type: 'file', id: 'dateien', accept: 'image/*,video/*', multiple: true, hidden: true, onchange: () => { if (datei.files.length) einlesen({ dateien: [...datei.files] }); } });
  const d = dialog(h('h2', {}, 'Neues Rezept'), h('div', { class: 'neu' }, feld, h('button', { class: 'haupt', type: 'button', onclick: los }, 'Übernehmen')), datei,
    h('div', { class: 'kacheln' }, h('button', { type: 'button', onclick: () => datei.click() }, icon('bild'), 'Screenshot, Video'), h('button', { type: 'button', onclick: () => { d.close(); entwurf = null; gehe('#neu'); } }, icon('stift'), 'Selbst eintippen')));
}
async function heuteKarte() {
  const s = iso(tagPlus(0)), p = (await api(`plan?von=${s}&bis=${s}`))[0], z = document.getElementById('heute'); if (!z) return;
  const r = p && rezepte.find(x => x.id === p.rezept);
  z.replaceChildren(h('button', { type: 'button', class: 'heutekarte' + (r?.bild ? ' foto' : ''), onclick: () => p ? r ? gehe('#r-' + r.id) : gehe('#plan') : waehlen(s) },
    r?.bild && h('img', { src: bildweg(r.bild), alt: '' }), h('span', {}, 'Heute'), h('b', {}, p ? r?.titel || p.text : 'Was gibt’s?')));
}
function uebersicht() {
  app.replaceChildren(
    h('header', { class: 'kopf breit' }, h('h1', {}, 'Rezepte'), h('button', { class: 'ich', type: 'button', 'aria-label': 'Einstellungen', title: 'Einstellungen', onclick: einstellungen }, ich[0].toUpperCase())),
    h('main', { class: 'breit' }, rezepte.length > 0 && h('div', { id: 'heute' }),
      h('div', { class: 'filter' }, h('div', { class: 'suchfeld' }, icon('lupe'), h('input', { id: 'suche', type: 'search', placeholder: 'Name oder Zutat', 'aria-label': 'Rezepte durchsuchen', value: suche, oninput: e => { suche = e.target.value; malListe(); } })), h('div', { class: 'chips', id: 'chips' })),
      h('div', { id: 'liste' })), leiste(''));
  malListe(); scrollTo(0, listeY); if (rezepte.length) heuteKarte().catch(() => { });
}
function malListe() {
  const l = document.getElementById('liste'); if (!l) return;
  const arten = ['Alle', ...(rezepte.some(r => r.favorit) ? ['Lieblinge'] : []), ...kategorien.filter(k => rezepte.some(r => r.kategorie === k))];
  if (!arten.includes(filter)) filter = 'Alle';
  document.querySelector('.filter').hidden = !rezepte.length;
  document.querySelector('.filter').style.display = rezepte.length ? '' : 'none';
  document.getElementById('chips').replaceChildren(...arten.map(a => h('button', { type: 'button', 'aria-pressed': String(a === filter), onclick: () => { filter = a; malListe(); } }, a)));
  const worte = suche.toLowerCase().split(/\s+/).filter(Boolean);
  const treffer = rezepte.filter(r => (filter === 'Alle' || (filter === 'Lieblinge' ? r.favorit : r.kategorie === filter)) && worte.every(w => [r.titel, r.kategorie, r.beschreibung, r.von, ...r.zutaten].join(' ').toLowerCase().includes(w)));
  if (!treffer.length) return l.replaceChildren(h('div', { class: 'leer' }, rezepte.length
    ? h('p', {}, 'Dazu habt ihr noch kein Rezept.')
    : [h('h2', {}, 'Noch ist hier nichts'), h('p', { class: 'leise' }, 'Füge einen Link zu einer Rezeptseite, einem Reel oder einem Video ein. Oder lade einen Screenshot hoch.'), h('div', {}, h('button', { class: 'haupt', type: 'button', onclick: hinzu }, 'Erstes Rezept hinzufügen'))]));
  l.replaceChildren(h('div', { class: 'gitter' }, treffer.map(r => h('a', { class: 'karte', href: '#r-' + r.id, onclick: () => { listeY = scrollY; } },
    h('div', { class: 'bild' }, r.bild ? h('img', { src: bildweg(r.bild, true), alt: '', loading: 'lazy' }) : platz(), r.favorit && h('span', { class: 'herz' }, icon('herz'))),
    h('b', {}, r.titel), h('span', { class: 'leise' }, dauer(r.zeit) || r.kategorie)))));
}

/* ---------- Ein Rezept ---------- */
function detail(r) {
  let p = r.portionen || 1; const ab = new Set();
  const zl = h('ul', { class: 'zutaten' }), pa = h('b'), zahlen = () => {
    pa.textContent = r.portionen ? `${p} ${p === 1 ? 'Portion' : 'Portionen'}` : `${p}-fach`;
    zl.replaceChildren(...r.zutaten.map((z, i) => istGruppe(z) ? h('li', { class: 'gruppe' }, z) : h('li', {}, h('button', { type: 'button', 'aria-pressed': String(ab.has(i)), onclick: e => { ab.has(i) ? ab.delete(i) : ab.add(i); e.currentTarget.setAttribute('aria-pressed', String(ab.has(i))); } }, rechne(z, p / (r.portionen || 1))))));
  };
  const herz = rund('herz', 'Liebling', async () => {
    try { Object.assign(r, await api(`rezepte/${r.id}/favorit`, 'POST', { favorit: !r.favorit })); herz.classList.toggle('an', r.favorit); herz.setAttribute('aria-pressed', String(r.favorit)); } catch (e) { toast(e.message); }
  }, r.favorit ? 'an' : '');
  herz.setAttribute('aria-pressed', String(!!r.favorit));
  zahlen();
  app.replaceChildren(h('main', { class: 'detail' },
    h('div', { class: 'bild' }, r.bild ? h('img', { src: bildweg(r.bild), alt: r.titel }) : platz(),
      h('div', { class: 'leiste' }, rund('zurueck', 'Zurück', () => gehe(herkunft)), h('span', { class: 'luecke' }), herz, rund('stift', 'Bearbeiten', () => gehe('#bearbeiten-' + r.id)))),
    h('div', { class: 'breit' },
      h('div', { class: 'titel' }, h('h1', {}, r.titel), r.beschreibung && h('p', {}, r.beschreibung),
        h('p', { class: 'marken' }, [dauer(r.zeit), r.kategorie, r.von && `von ${r.von}`].filter(Boolean).map(x => h('span', {}, x)), r.quelle && h('a', { href: r.quelle, target: '_blank', rel: 'noreferrer' }, domain(r.quelle))),
        h('div', { class: 'aktionen' }, r.schritte.length > 0 && h('button', { class: 'haupt', type: 'button', onclick: () => kochen(r) }, icon('flamme'), 'Kochen'),
          h('button', { type: 'button', onclick: () => einplanen(r) }, icon('kalender'), 'Einplanen'),
          r.zutaten.length > 0 && h('button', { type: 'button', onclick: () => aufListe([{ r, p, an: true }]) }, icon('korb'), 'Einkaufen'),
          h('button', { type: 'button', onclick: () => ergaenzen({ id: r.id, rezept: r, bild: '', quellen: [] }) }, icon('plus'), 'Ergänzen'))),
      h('div', { class: 'zwei' },
        h('section', {}, h('h2', {}, 'Zutaten'), h('div', { class: 'portion' }, h('button', { type: 'button', 'aria-label': 'Weniger', onclick: () => { if (p > 1) { p--; zahlen(); } } }, '–'), pa, h('button', { type: 'button', 'aria-label': 'Mehr', onclick: () => { if (p < 100) { p++; zahlen(); } } }, '+')), zl),
        h('section', {}, h('h2', {}, 'Zubereitung'), h('ol', { class: 'schritte' }, r.schritte.map(s => h('li', { class: istGruppe(s) ? 'gruppe' : null }, s))), r.notizen && h('div', { class: 'notiz' }, r.notizen))))));
  scrollTo(0, 0);
}
async function wach() { try { sperre = await navigator.wakeLock?.request('screen'); } catch { } }
function kochen(r) {
  const s = []; let g = '';
  for (const x of r.schritte) istGruppe(x) ? g = x.slice(0, -1) : s.push([g, x]);
  let i = 0; const text = h('p'), stand = h('span'), zur = h('button', { type: 'button', onclick: () => geh(-1) }, 'Zurück'), vor = h('button', { class: 'haupt', type: 'button', onclick: () => geh(1) });
  const taste = e => { if (e.key === 'ArrowRight') geh(1); if (e.key === 'ArrowLeft') geh(-1); if (e.key === 'Escape') zu(); };
  const zu = () => { k.remove(); removeEventListener('keydown', taste); removeEventListener('hashchange', zu); document.body.style.overflow = ''; sperre?.release?.().catch(() => { }); sperre = null; };
  const geh = d => {
    if (d > 0 && i === s.length - 1) { zu(); return toast('Guten Appetit!'); }
    i = Math.max(0, i + d); text.textContent = s[i][1]; stand.textContent = `Schritt ${i + 1} von ${s.length}${s[i][0] ? `, ${s[i][0]}` : ''}`; zur.disabled = !i; vor.textContent = i === s.length - 1 ? 'Fertig' : 'Weiter';
  };
  const k = h('div', { class: 'koch' }, h('div', { class: 'reihe', style: 'justify-content:space-between;flex-wrap:nowrap' }, stand, rund('zu', 'Kochansicht schließen', zu)), h('div', { class: 'mitte' }, text), h('div', { class: 'unten' }, zur, vor));
  if (!s.length) return; geh(0); document.body.append(k); document.body.style.overflow = 'hidden'; addEventListener('keydown', taste); addEventListener('hashchange', zu); wach(); vor.focus();
}

/* ---------- Übernehmen ---------- */
let laeuft = false;
async function einlesen({ eingabe = '', dateien = [], zusatz = null, basis = null }) {
  if (laeuft) return; laeuft = true; document.querySelectorAll('dialog').forEach(d => d.close());
  const stand = h('h2', {}, basis ? 'Rezept wird ergänzt' : 'Rezept wird gelesen'), l = h('div', { class: 'lade', role: 'status' }, icon('topf'), stand, h('p', { class: 'leise' }, 'Das dauert ein paar Sekunden.'));
  document.body.append(l);
  let url = zusatz?.url || '';
  try {
    let text = eingabe.trim(); const bilder = [];
    if (text) {
      url = /https?:\/\/[^\s<>"]+/.exec(text)?.[0].replace(/[).,;]+$/, '') || '';
      text = text.replace(/https?:\/\/[^\s<>"]+/g, '').trim(); if (url && text.length < 200) text = '';
      if (!url && text.length < 30) throw new Error('Das ist weder ein Link noch ein Rezepttext.');
    }
    for (const f of dateien) {
      if (f.type.startsWith('video/')) {
        stand.textContent = 'Video wird angeschaut'; bilder.push(...await standbilder(f, dateien.length > 1 ? 6 : 9));
        stand.textContent = 'Ton wird abgehört';
        const t = (await Promise.all((await ton(f)).map(s => api('ton', 'POST', s).then(o => o.text, () => '')))).join(' ').trim();
        if (t) text += `\n\nABSCHRIFT DES TONS:\n${t}`;
        stand.textContent = 'Rezept wird aufgeschrieben';
      } else bilder.push(await ausDatei(f));
    }
    if (bilder.length > 10) bilder.length = 10;
    const a = await api('einlesen', 'POST', { url, text, bilder, ...(basis && { basis: basis.rezept }) });
    const bekannt = !basis && a.rezept.quelle && rezepte.find(r => r.quelle === a.rezept.quelle);
    entwurf = { rezept: a.rezept, hinweis: [bekannt && `Diesen Link habt ihr schon als „${bekannt.titel}“ gespeichert.`, a.hinweis].filter(Boolean).join(' '), quellen: bilder, bild: '' };
    if (basis) { Object.assign(entwurf, { id: basis.id, rezept: { ...basis.rezept, ...a.rezept }, vorher: basis }); }
    if (a.bildUrl) try {
      const r = await fetch('/api/fremdbild?u=' + encodeURIComponent(a.bildUrl)); if (!r.ok) throw 0;
      const o = URL.createObjectURL(await r.blob()); try { entwurf.bild = male(await ladeBild(o), 1600, .85); } finally { URL.revokeObjectURL(o); }
      entwurf.quellen = [entwurf.bild, ...bilder];
    } catch { if (!bilder.length) entwurf.hinweis += ' Das Bild ließ sich nicht laden, du kannst eins hinzufügen.'; }
    if (!entwurf.bild && a.bildWahl) {
      const b = bilder[(a.bildWahl.nr | 0) - 1], x = a.bildWahl.box_2d;
      if (b) { const i = await ladeBild(b), W = i.width, H = i.height, k = Array.isArray(x) && x.length === 4 && x.every(n => n >= 0 && n <= 1000) && x[2] - x[0] > 80 && x[3] - x[1] > 80; entwurf.bild = male(i, 1600, .85, k ? { x: x[1] * W / 1000, y: x[0] * H / 1000, w: (x[3] - x[1]) * W / 1000, h: (x[2] - x[0]) * H / 1000 } : null); }
    }
    if (basis) { // Das bisherige Bild bleibt, neue stehen zur Auswahl
      const hatte = basis.bild || basis.id && basis.rezept.bild;
      entwurf.quellen = [...basis.quellen, ...entwurf.quellen]; if (hatte) entwurf.bild = basis.bild;
    }
    gehe(basis?.id ? '#bearbeiten-' + basis.id : '#neu');
  } catch (e) { if (ich) hilfe(e, url, basis); } finally { l.remove(); laeuft = false; }
}
function ergaenzen(basis) {
  const feld = h('textarea', { id: 'zusatz', rows: 3, placeholder: 'Link oder Text einfügen', 'aria-label': 'Link oder Text' });
  const los = x => { d.close(); einlesen({ ...x, basis }); };
  const datei = h('input', { type: 'file', accept: 'image/*,video/*', multiple: true, hidden: true, onchange: () => { if (datei.files.length) los({ eingabe: feld.value, dateien: [...datei.files] }); } });
  const d = dialog(h('h2', {}, 'Rezept ergänzen'), h('p', {}, 'Füge einen weiteren Link, Screenshot oder ein Video hinzu. Was fehlt, wird eingebaut, was schon da ist, bleibt.'), feld, datei,
    h('div', { class: 'reihe' }, h('button', { class: 'haupt', type: 'button', onclick: () => feld.value.trim() ? los({ eingabe: feld.value }) : feld.focus() }, 'Ergänzen'), h('button', { type: 'button', onclick: () => datei.click() }, 'Screenshot, Video'), h('button', { class: 'text', type: 'button', onclick: () => d.close() }, 'Abbrechen')));
}
function hilfe(e, url, basis) {
  const video = ['instagram', 'video'].includes(e.code), sperr = e.code === 'gesperrt';
  if (!video && !sperr) return toast(e.message);
  const datei = h('input', { type: 'file', accept: 'image/*,video/*', multiple: true, hidden: true, onchange: () => { if (datei.files.length) { d.close(); einlesen({ dateien: [...datei.files], zusatz: { url }, basis }); } } });
  const d = dialog(h('h2', {}, e.message), h('p', {}, video
    ? 'So klappt es trotzdem: Mach einen Screenshot der Beschreibung oder nimm das Video mit Ton als Bildschirmaufnahme auf. Das Rezept wird dann daraus gelesen, der Link bleibt dabei.'
    : 'Mach einen Screenshot vom Rezept oder kopiere den Text ins Eingabefeld. Der Link bleibt beim Screenshot dabei.'), datei,
    h('div', { class: 'reihe' }, h('button', { class: 'haupt', type: 'button', onclick: () => datei.click() }, 'Screenshot oder Video wählen'), h('button', { type: 'button', onclick: () => d.close() }, 'Abbrechen')));
}
// Screenshots direkt einfügen oder hineinziehen
const annehmen = dt => { const f = [...(dt?.files || [])].filter(x => /^(image|video)\//.test(x.type)); if (!f.length || !ich || location.hash) return false; einlesen({ dateien: f }); return true; };
addEventListener('paste', e => { if (annehmen(e.clipboardData)) e.preventDefault(); });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); annehmen(e.dataTransfer); });

/* ---------- Formular ---------- */
function formular(alt) {
  if (location.hash !== '#neu' && !alt) return gehe('');
  if (entwurf && (entwurf.id || '') !== (alt?.id || '') || alt && entwurf?.rezept.geaendert !== alt.geaendert) entwurf = null;
  if (!alt) entwurf ||= { rezept: { titel: '', beschreibung: '', kategorie: 'Hauptgericht', zutaten: [], schritte: [], notizen: '', quelle: '' }, hinweis: '', quellen: [], bild: '' };
  const e = alt && !entwurf ? { rezept: alt, hinweis: '', quellen: [], bild: '' } : entwurf, r = e.rezept;
  let bild = e.bild, alteId = e.ohneBild ? '' : alt?.bild || '';
  const F = (id, el) => (el.id = id, el), hoch = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 4 + 'px'; };
  const titel = F('f-titel', h('input', { value: r.titel, maxlength: 150, required: true })), besch = F('f-besch', h('input', { value: r.beschreibung, maxlength: 400 })),
    kat = F('f-kat', h('select', {}, kategorien.map(k => h('option', {}, k)))), port = F('f-port', h('input', { type: 'number', inputmode: 'numeric', min: 1, max: 100, value: r.portionen ?? '' })), zeit = F('f-zeit', h('input', { type: 'number', inputmode: 'numeric', min: 1, max: 20000, value: r.zeit ?? '' })),
    zut = F('f-zut', h('textarea', { rows: 6, value: r.zutaten.join('\n'), oninput: x => hoch(x.target) })), sch = F('f-sch', h('textarea', { rows: 8, value: r.schritte.join('\n\n'), oninput: x => hoch(x.target) })),
    not = F('f-not', h('textarea', { rows: 3, value: r.notizen })), que = F('f-que', h('input', { type: 'url', value: r.quelle }));
  kat.value = r.kategorie;
  const vor = h('div', { class: 'vorschau' }), wahl = h('div', { class: 'auswahl' }), knoepfe = h('div', { class: 'reihe' });
  const datei = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { try { const b = await ausDatei(datei.files[0]); e.quellen.push(b); bild = b; malBild(); } catch (x) { toast(x.message); } } });
  const malBild = () => {
    e.bild = bild; e.ohneBild = !alteId;
    vor.replaceChildren(bild || alteId ? h('img', { src: bild || bildweg(alteId), alt: 'Vorschau' }) : platz());
    wahl.hidden = e.quellen.length < (alteId ? 1 : 2); wahl.style.display = wahl.hidden ? 'none' : '';
    wahl.replaceChildren(...e.quellen.map((q, i) => h('button', { type: 'button', 'aria-label': `Bild ${i + 1} nehmen`, 'aria-pressed': String(q === bild), onclick: () => { bild = q; malBild(); } }, h('img', { src: q, alt: '' }))));
    knoepfe.replaceChildren(...[h('button', { type: 'button', onclick: () => datei.click() }, bild || alteId ? 'Anderes Bild' : 'Bild hinzufügen'),
      (bild || alteId) && h('button', { type: 'button', onclick: async () => { try { const n = await zuschneiden(bild || bildweg(alteId)); if (n) { bild = n; malBild(); } } catch (x) { toast(x.message); } } }, 'Zuschneiden'),
      (bild || alteId) && h('button', { type: 'button', onclick: () => { bild = ''; alteId = ''; malBild(); } }, 'Entfernen')].filter(Boolean));
  };
  malBild();
  const lesen = () => ({ ...r, titel: titel.value, beschreibung: besch.value, kategorie: kat.value, portionen: +port.value || null, zeit: +zeit.value || null, zutaten: zut.value.split('\n').map(s => s.trim()).filter(Boolean), schritte: sch.value.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean), notizen: not.value, quelle: que.value.trim() });
  const f = h('form', {
    class: 'breit form', id: 'form', oninput: () => { e.rezept = lesen(); },
    onsubmit: async x => {
      x.preventDefault(); const b = document.querySelector('.sichern .haupt'); b.disabled = true; b.textContent = 'Wird gespeichert';
      try {
        let id = alteId;
        if (bild) { const i = await ladeBild(bild); id = (await api('bilder', 'POST', { gross: male(i, 1400, .8), klein: male(i, 520, .76) })).id; }
        const neu = await api(alt ? 'rezepte/' + alt.id : 'rezepte', alt ? 'PUT' : 'POST', { ...lesen(), bild: id });
        rezepte = alt ? rezepte.map(y => y.id === neu.id ? neu : y) : [neu, ...rezepte];
        entwurf = null; listeY = alt ? listeY : 0; location.replace('#r-' + neu.id); toast('Gespeichert');
      } catch (y) { toast(y.message); b.disabled = false; b.textContent = 'Speichern'; }
    },
  }, h('h1', {}, alt ? 'Rezept bearbeiten' : r.titel ? 'Passt alles?' : 'Neues Rezept'), e.hinweis && h('p', { class: 'hinweis' }, e.hinweis, e.vorher && h('button', { class: 'text', type: 'button', onclick: () => { const v = e.vorher; entwurf = { ...v, hinweis: '' }; zeige(); } }, 'Ergänzung zurücknehmen')),
    h('div', {}, h('button', { type: 'button', onclick: () => ergaenzen({ id: alt?.id, rezept: lesen(), bild, quellen: e.quellen }) }, 'Mit Link oder Screenshot ergänzen')),
    vor, wahl, knoepfe, datei,
    h('label', {}, 'Name', titel), h('label', {}, 'Kurz beschrieben', besch),
    h('div', { class: 'drei' }, h('label', {}, 'Kategorie', kat), h('label', {}, 'Portionen', port), h('label', {}, 'Minuten', zeit)),
    h('label', {}, 'Zutaten', h('small', {}, 'Eine pro Zeile. Überschriften enden mit Doppelpunkt, z. B. „Für die Soße:“'), zut),
    h('label', {}, 'Zubereitung', h('small', {}, 'Leerzeile zwischen den Schritten'), sch),
    h('label', {}, 'Notizen', not), h('label', {}, 'Link zum Original', que),
    alt && h('div', {}, h('button', { class: 'text fehler', type: 'button', onclick: () => loeschen(alt) }, 'Rezept löschen')));
  app.replaceChildren(f, h('div', { class: 'sichern' }, h('div', { class: 'breit reihe' }, h('button', { type: 'button', onclick: () => { entwurf = null; gehe(alt ? '#r-' + alt.id : ''); } }, 'Verwerfen'), h('button', { class: 'haupt', form: 'form' }, 'Speichern'))));
  hoch(zut); hoch(sch); scrollTo(0, 0);
}
async function loeschen(r) {
  try {
    await api('rezepte/' + r.id, 'DELETE', {}); rezepte = rezepte.filter(x => x.id !== r.id); location.replace('#');
    toast('Rezept gelöscht', 'Rückgängig', async () => { try { rezepte = [await api(`rezepte/${r.id}/zurueck`, 'POST', {}), ...rezepte].sort((a, b) => b.erstellt - a.erstellt); malListe(); } catch (e) { toast(e.message); } });
  } catch (e) { toast(e.message); }
}
async function zuschneiden(src) {
  const i = await ladeBild(src);
  return new Promise(ok => {
    const bild = h('img', { src, alt: '' }), rahmen = h('i'), box = h('div', { class: 'schnitt' }, bild, rahmen); let a = null, s = null, aus = null;
    const pos = e => { const r = box.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]; };
    box.onpointerdown = e => { s = pos(e); box.setPointerCapture(e.pointerId); };
    box.onpointermove = e => { if (!s) return; const p = pos(e); a = { x: Math.min(s[0], p[0]), y: Math.min(s[1], p[1]), w: Math.abs(p[0] - s[0]), h: Math.abs(p[1] - s[1]) }; Object.assign(rahmen.style, { left: a.x * 100 + '%', top: a.y * 100 + '%', width: a.w * 100 + '%', height: a.h * 100 + '%' }); };
    box.onpointerup = box.onpointercancel = () => { s = null; };
    const d = dialog(h('h2', {}, 'Ausschnitt wählen'), h('p', {}, 'Zieh mit dem Finger einen Rahmen um das Essen.'), box, h('div', { class: 'reihe' },
      h('button', { class: 'haupt', type: 'button', onclick: () => { if (!a || a.w < .05 || a.h < .05) return toast('Zieh erst einen Rahmen auf.'); aus = male(i, 1600, .85, { x: a.x * i.width, y: a.y * i.height, w: a.w * i.width, h: a.h * i.height }); d.close(); } }, 'Übernehmen'),
      h('button', { type: 'button', onclick: () => d.close() }, 'Abbrechen')));
    d.addEventListener('close', () => ok(aus));
  });
}

/* ---------- Wochenplan: sieben Tage, immer ab heute ---------- */
const leiste = hier => h('div', { class: 'dock' }, h('nav', { class: 'nav', 'aria-label': 'Bereiche' }, [['', 'buch', 'Rezepte'], ['#plan', 'kalender', 'Woche'], ['#einkauf', 'korb', 'Einkauf']].map(([z, i, t]) =>
  h('button', { type: 'button', 'aria-current': z === hier ? 'page' : null, onclick: () => { if (z !== hier) { versatz = 0; gehe(z); } else scrollTo({ top: 0, behavior: 'smooth' }); } }, icon(i), t))),
  h('button', { class: 'plusknopf', type: 'button', 'aria-label': 'Rezept hinzufügen', title: 'Rezept hinzufügen', onclick: hinzu }, icon('plus')));
const tagPlus = n => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const wtag = (d, w = 'long') => d.toLocaleDateString('de-DE', { weekday: w });
const kurz = d => d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
const tagName = s => { const n = [0, 1].find(x => iso(tagPlus(x)) === s); return n === 0 ? 'heute' : n === 1 ? 'morgen' : wtag(new Date(s + 'T12:00')); };
async function planer() {
  const von = tagPlus(versatz), bis = tagPlus(versatz + 6), schieb = n => { versatz += n; planer(); scrollTo(0, 0); };
  if (!document.querySelector('.woche')) app.replaceChildren(h('p', { class: 'breit leer' }, 'Wochenplan wird geladen'), leiste('#plan'));
  const v = versatz;
  try { const [p] = await Promise.all([api(`plan?von=${iso(von)}&bis=${iso(bis)}`), laden()]); if (v !== versatz) return; plan = p; }
  catch (e) { if (ich) toast(e.message); return; }
  if (location.hash === '#plan') malPlan(von, bis, schieb);
}
function malPlan(von, bis, schieb) {
  const y = scrollY;
  app.replaceChildren(h('header', { class: 'kopf plankopf breit' }, h('div', {}, h('h1', {}, 'Woche'), h('p', { class: 'leise' }, `${kurz(von)} bis ${kurz(bis)}`)),
    h('div', { class: 'reihe eng' }, versatz !== 0 && h('button', { type: 'button', onclick: () => schieb(-versatz) }, 'Heute'), rund('zurueck', '7 Tage früher', () => schieb(-7)), rund('vor', '7 Tage später', () => schieb(7)))),
    h('main', { class: 'breit woche' }, [...Array(7)].map((_, i) => {
      const d = tagPlus(versatz + i), s = iso(d), da = plan.filter(p => p.tag === s), heute = s === iso(tagPlus(0));
      const foto = da.map(p => rezepte.find(r => r.id === p.rezept)?.bild).find(Boolean);
      return h('section', { class: `tag f${d.getDay()}${heute ? ' heute' : ''}${da.length ? '' : ' offen'}${foto ? ' foto' : ''}` },
        foto && h('img', { src: bildweg(foto, !heute), alt: '' }),
        h('div', { class: 'info' }, h('h2', {}, heute ? 'Heute' : wtag(d)), h('p', { class: 'dat' }, heute ? `${wtag(d)}, ${kurz(d)}` : kurz(d)),
          da.map(p => h('button', { type: 'button', class: 'gericht', onclick: () => eintrag(p) }, rezepte.find(r => r.id === p.rezept)?.titel || p.text)),
          !da.length && h('button', { type: 'button', class: 'gericht', onclick: () => waehlen(s) }, 'Was gibt’s?')),
        h('button', { type: 'button', class: 'rund mehr', 'aria-label': `Gericht für ${wtag(d)} hinzufügen`, onclick: () => waehlen(s) }, icon('plus')));
    }), plan.some(p => rezepte.some(r => r.id === p.rezept)) && h('button', { type: 'button', class: 'haupt planeinkauf', onclick: () => ausPlan(plan) }, icon('korb'), 'Zutaten auf die Einkaufsliste')), leiste('#plan'));
  scrollTo(0, y);
}
async function plane(tag, was, text = 'Eingeplant') {
  try { await api('plan', 'POST', { tag, ...was }); toast(text); if (location.hash === '#plan') await planer(); else if (document.getElementById('heute')) await heuteKarte(); } catch (e) { toast(e.message); }
}
function waehlen(tag) {
  const l = h('div', { class: 'wahlliste' }), feld = h('input', { id: 'was', maxlength: 150, autocomplete: 'off', enterkeyhint: 'done', placeholder: 'Suchen oder eintippen', 'aria-label': 'Gericht suchen oder eintippen' });
  const nimm = was => { d.close(); plane(tag, was); };
  const mal = () => {
    const t = feld.value.trim(), w = t.toLowerCase().split(/\s+/), tr = rezepte.filter(r => w.every(x => (r.titel + ' ' + r.kategorie).toLowerCase().includes(x)));
    l.replaceChildren(...[t && h('button', { type: 'button', class: 'frei', onclick: () => nimm({ text: t }) }, icon('plus'), h('b', {}, `„${t}“ eintragen`)),
      ...tr.map(r => h('button', { type: 'button', onclick: () => nimm({ rezept: r.id }) }, r.bild ? h('img', { src: bildweg(r.bild, true), alt: '', loading: 'lazy' }) : h('span', { class: 'mini' }, icon('topf')), h('b', {}, r.titel)))].filter(Boolean));
  };
  feld.addEventListener('input', mal);
  const d = dialog(h('h2', {}, `Was gibt es ${/^(heute|morgen)$/.test(tagName(tag)) ? '' : 'am '}${tagName(tag)}?`),
    h('form', { onsubmit: e => { e.preventDefault(); const t = feld.value.trim(); if (!t) return; const g = rezepte.find(r => r.titel.toLowerCase() === t.toLowerCase()); nimm(g ? { rezept: g.id } : { text: t }); } }, feld), l, h('button', { type: 'button', onclick: () => d.close() }, 'Abbrechen'));
  d.classList.add('hoch'); mal();
}
const tageKnoepfe = (tun, aus) => h('div', { class: 'tage' }, [...Array(7)].map((_, i) => { const t = tagPlus(i), s = iso(t); return h('button', { type: 'button', disabled: s === aus, onclick: () => tun(s) }, h('b', {}, i ? wtag(t, 'short') : 'Heute'), `${t.getDate()}.${t.getMonth() + 1}.`); }));
function einplanen(r) {
  const d = dialog(h('h2', {}, 'Wann gibt es das?'), tageKnoepfe(s => { d.close(); plane(s, { rezept: r.id }, `Eingeplant für ${tagName(s)}`); }), h('button', { type: 'button', onclick: () => d.close() }, 'Abbrechen'));
}
function eintrag(p) {
  const r = rezepte.find(x => x.id === p.rezept);
  const tu = async (m, daten) => { d.close(); try { await api('plan/' + p.id, m, daten); await planer(); return true; } catch (e) { toast(e.message); } };
  const d = dialog(h('h2', {}, r?.titel || p.text), h('p', { class: 'leise' }, `Eingetragen von ${p.von}`),
    r && h('button', { class: 'haupt', type: 'button', onclick: () => { d.close(); gehe('#r-' + r.id); } }, 'Zum Rezept'),
    h('h3', {}, 'Verschieben auf'), tageKnoepfe(s => tu('PUT', { tag: s }), p.tag),
    h('div', { class: 'reihe' }, h('button', { type: 'button', onclick: async () => { if (await tu('DELETE', {})) toast('Entfernt', 'Rückgängig', () => plane(p.tag, r ? { rezept: r.id } : { text: p.text }, 'Wieder da')); } }, 'Entfernen'), h('button', { type: 'button', onclick: () => d.close() }, 'Schließen')));
}

/* ---------- Einkaufsliste ---------- */
const lade7 = () => api(`plan?von=${iso(tagPlus(0))}&bis=${iso(tagPlus(6))}`);
async function ausPlan(p) {
  try {
    p ||= await lade7();
    const g = p.map(x => ({ r: rezepte.find(r => r.id === x.rezept), plan: x.id, an: !x.gekauft, tag: x.tag, da: x.gekauft })).filter(x => x.r?.zutaten.length).map(x => ({ ...x, p: x.r.portionen || 1 }));
    if (!g.length) return toast('In den nächsten sieben Tagen ist kein Rezept geplant.', 'Zum Plan', () => gehe('#plan'));
    aufListe(g);
  } catch (e) { toast(e.message); }
}
// Auswahl: welche Gerichte, für wie viele, und was schon zu Hause ist
function aufListe(gerichte) {
  const wahl = new Map(), oben = h('div', { class: 'gerichte' }), unten = h('div', { class: 'posten' }), ok = h('button', { class: 'haupt', type: 'button' });
  const alle = () => gerichte.filter(g => g.an).flatMap(g => g.r.zutaten.filter(z => !istGruppe(z)).map(z => ({ ...zerlege(rechne(z, g.p / (g.r.portionen || 1))), herkunft: g.r.titel })));
  const an = b => wahl.get(b.k) ?? !daheim(b.name);
  const mal = () => {
    oben.replaceChildren(...gerichte.map(g => h('div', { class: 'gerichtzeile' },
      gerichte.length > 1 ? h('button', { type: 'button', class: 'haken', 'aria-pressed': String(g.an), onclick: () => { g.an = !g.an; mal(); } }, h('i', {}, icon('haken')), h('span', {}, h('b', {}, g.r.titel), h('small', {}, g.da ? 'schon auf der Liste' : tagName(g.tag)))) : h('b', {}, g.r.titel),
      h('div', { class: 'portion' }, h('button', { type: 'button', 'aria-label': 'Weniger', onclick: () => { if (g.p > 1) { g.p--; mal(); } } }, '–'), h('b', {}, g.r.portionen ? `${g.p} Port.` : `${g.p}-fach`), h('button', { type: 'button', 'aria-label': 'Mehr', onclick: () => { if (g.p < 100) { g.p++; mal(); } } }, '+')))));
    const b = buendle(alle()), n = b.filter(an).length;
    unten.replaceChildren(...b.map(x => h('button', { type: 'button', class: 'haken', 'aria-pressed': String(an(x)), onclick: () => { wahl.set(x.k, !an(x)); mal(); } }, h('i', {}, icon('haken')), h('span', {}, x.name), h('em', {}, x.menge))));
    ok.textContent = n ? `${n} ${n === 1 ? 'Zutat' : 'Zutaten'} auf die Liste` : 'Nichts ausgewählt'; ok.disabled = !n;
  };
  ok.onclick = async () => {
    const drin = new Set(buendle(alle()).filter(an).map(x => x.k)); ok.disabled = true;
    try {
      korb = await api('einkauf', 'POST', { posten: alle().filter(p => drin.has(schluessel(p.name))), plan: gerichte.filter(g => g.an && g.plan).map(g => g.plan) });
      d.close(); toast('Auf der Einkaufsliste', location.hash === '#einkauf' ? '' : 'Ansehen', () => { markt = ''; gehe('#einkauf'); }); malKorb();
      if (location.hash === '#plan') planer();
    } catch (e) { toast(e.message); ok.disabled = false; }
  };
  const d = dialog(h('h2', {}, 'Was müsst ihr kaufen?'), h('p', { class: 'leise' }, 'Nimm den Haken weg, wenn ihr etwas schon zu Hause habt.'), h('div', { class: 'rolle' }, oben, unten), ok);
  d.classList.add('hoch'); mal();
}
function einkauf() {
  const feld = h('input', { id: 'posten', maxlength: 120, autocomplete: 'off', enterkeyhint: 'done', placeholder: markt ? 'z. B. Zahnpasta' : 'z. B. 2 l Milch', 'aria-label': 'Etwas auf die Liste setzen', oninput: () => malOft() });
  app.replaceChildren(h('header', { class: 'kopf breit' }, h('h1', {}, 'Einkauf'), !markt && h('button', { type: 'button', onclick: () => ausPlan() }, 'Aus Wochenplan')),
    h('main', { class: 'breit korb' }, h('div', { class: 'maerkte', id: 'maerkte', role: 'group', 'aria-label': 'Liste wählen' }), h('form', { class: 'suchfeld', onsubmit: async e => {
      e.preventDefault(); const t = feld.value.trim(); if (!t) return; feld.value = ''; feld.focus(); malOft();
      try { korb = await api('einkauf', 'POST', { posten: [{ ...zerlege(t), markt }] }); malKorb(); } catch (x) { if (!feld.value) feld.value = t; toast(x.message); }
    } }, icon('plus'), feld), h('div', { id: 'oft' }), h('div', { id: 'korb' })), leiste('#einkauf'));
  malKorb(); scrollTo(0, 0); holeKorb(); holeOft(); kuhr = setInterval(() => { if (!document.hidden) holeKorb(); }, 6000);
}
const wechsle = m => { if (m === markt) return; markt = m; try { localStorage.setItem('markt', m); } catch { } korbBild = ''; clearInterval(kuhr); einkauf(); };
function malMaerkte() {
  const z = document.getElementById('maerkte'); if (!z) return;
  const n = m => buendle(sichtbar().filter(p => !p.erledigt && (p.markt || '') === m)).length;
  z.replaceChildren(...[['', 'Supermarkt'], ['dm', 'dm']].map(([m, t]) => h('button', { type: 'button', 'aria-pressed': String(m === markt), onclick: () => wechsle(m) }, t, n(m) > 0 && h('span', {}, String(n(m))))));
}
async function verschiebe(x) {
  try { korb = await api('einkauf', 'PUT', { ids: x.ids, markt: 'dm' }); malKorb(); toast(`${x.name} steht jetzt bei dm`, 'Ansehen', () => wechsle('dm')); } catch (e) { toast(e.message); }
}
/* Vorschläge: lernen aus dem, was abgehakt wird */
const holeOft = async () => { try { oft = await api('oft'); malOft(); } catch { } };
async function dazu(name) {
  try { korb = await api('einkauf', 'POST', { posten: [{ name, markt }] }); malKorb(); return true; } catch (e) { toast(e.message); }
}
function malOft() {
  const z = document.getElementById('oft'); if (!z) return;
  const v = vorschlaege(oft, sichtbar(), markt), t = document.getElementById('posten').value.trim(), w = zerlege(t || 'x').name.toLowerCase();
  const chip = x => h('button', { type: 'button', 'aria-label': `${x.name} auf die Liste`, onclick: async e => { e.currentTarget.disabled = true; if (await dazu(x.name) && t) { document.getElementById('posten').value = ''; } malOft(); } }, icon('plus'), x.name);
  if (t) { const l = v.alle.filter(x => !x.drauf && x.name.toLowerCase().includes(w)).slice(0, 8); return z.replaceChildren(l.length ? h('div', { class: 'vorrat' }, l.map(chip)) : ''); }
  const n = Math.max(4, 9 - v.faellig.length);
  z.replaceChildren(
    v.faellig.length ? h('section', {}, h('h2', {}, 'Wieder fällig?'), h('div', { class: 'vorrat faellig' }, v.faellig.slice(0, 8).map(chip))) : '',
    h('section', {}, h('h2', { class: 'klapp' }, h('button', { type: 'button', id: 'klapp', 'aria-expanded': String(oftAuf), onclick: () => { oftAuf = !oftAuf; try { localStorage.setItem('oftAuf', oftAuf ? '1' : '0'); } catch { } malOft(); document.getElementById('klapp')?.focus({ preventScroll: true }); } }, 'Oft gekauft', icon('vor'))), oftAuf && h('div', { class: 'vorrat' }, v.oft.slice(0, n).map(chip), h('button', { type: 'button', class: 'alle', onclick: alleArtikel }, 'Alle ansehen'))));
}
function alleArtikel() {
  const l = h('div', { class: 'rolle posten' }), feld = h('input', { id: 'artikelsuche', type: 'search', placeholder: 'Artikel suchen', 'aria-label': 'Artikel suchen', oninput: () => mal() });
  const mal = () => {
    const w = feld.value.trim().toLowerCase(), a = vorschlaege(oft, sichtbar(), markt).alle.filter(x => x.name.toLowerCase().includes(w));
    l.replaceChildren(...reihe(markt).map(r => [r, a.filter(x => x.art === r)]).filter(([, x]) => x.length).map(([r, x]) => h('section', {}, h('h3', {}, r), x.map(y => h('div', { class: 'artikel' },
      h('button', { type: 'button', class: 'haken', 'aria-pressed': String(y.drauf), onclick: async () => {
        if (!y.drauf) await dazu(y.name);
        else { const ids = sichtbar().filter(p => !p.erledigt && schluessel(p.name) === y.k), hand = ids.filter(p => !p.herkunft); if (hand.length < ids.length) return toast('Das kommt aus einem Rezept. Entfernen kannst du es auf der Liste.'); try { korb = await api('einkauf', 'DELETE', { ids: hand.map(p => p.id) }); malKorb(); } catch (e) { toast(e.message); } }
        mal(); malOft();
      } }, h('i', {}, icon('haken')), h('span', {}, h('b', {}, y.name), h('small', {}, rhythmus(y)))),
      rund('zu', `${y.name} nicht mehr vorschlagen`, async () => { try { await api('oft', 'PUT', { name: y.name, versteckt: true, markt }); await holeOft(); mal(); } catch (e) { toast(e.message); } }))))),
      a.length ? '' : h('p', { class: 'leise' }, 'Dazu gibt es noch nichts.'));
  };
  const d = dialog(h('h2', {}, markt ? 'Eure dm-Artikel' : 'Eure Artikel'), feld, l, h('button', { class: 'haupt', type: 'button', onclick: () => d.close() }, 'Fertig'));
  d.classList.add('hoch'); mal();
}
const sichtbar = () => korb.map(p => ({ ...p, erledigt: haken.get(p.id) ?? !!p.erledigt }));
// Haken gelten sofort und werden bei schlechtem Netz im Markt nachgereicht
let sendet = false;
async function holeKorb() {
  if (sendet) return; sendet = true;
  let neu = false;
  try {
    while (haken.size) {
      const wert = [...haken.values()][0], ids = [...haken].filter(([, v]) => v === wert).map(([k]) => k);
      await api('einkauf', 'PUT', { ids, erledigt: wert }); neu ||= wert; ids.forEach(i => { if (haken.get(i) === wert) haken.delete(i); });
    }
    korb = await api('einkauf'); malKorb(); if (neu) holeOft();
  } catch { } finally { sendet = false; }
}
let korbBild = '';
function malKorb() {
  const z = document.getElementById('korb'); if (!z) return;
  malMaerkte();
  const b = buendle(sichtbar().filter(p => (p.markt || '') === markt)), neu = JSON.stringify(b);
  if (neu === korbBild && z.childElementCount) return; korbBild = neu; malOft();
  const offen = b.filter(x => !x.erledigt), fertig = b.filter(x => x.erledigt);
  const zeile = x => h('li', {}, h('button', { type: 'button', class: 'haken gross', 'aria-pressed': String(x.erledigt), onclick: () => { x.ids.forEach(i => haken.set(i, !x.erledigt)); malKorb(); holeKorb(); } }, h('i', {}, icon('haken')), h('span', {}, h('b', {}, x.name), x.aus.length > 0 && h('small', {}, x.aus.join(', '))), h('em', {}, x.menge)),
    !x.erledigt && !markt && istDrogerie(x.name) && h('button', { type: 'button', class: 'zudm', 'aria-label': `${x.name} zu dm verschieben`, onclick: () => verschiebe(x) }, 'zu dm'),
    !x.erledigt && rund('zu', `${x.name} entfernen`, () => weg(x.ids)));
  if (!b.length) return z.replaceChildren(h('div', { class: 'leer' }, h('h2', {}, 'Alles da'), h('p', { class: 'leise' }, markt ? 'Was fehlt aus der Drogerie? Tippe oben etwas ein oder wähle einen Vorschlag.' : 'Übernimm die Zutaten aus dem Wochenplan oder tippe oben etwas ein. Alle im Haushalt sehen dieselbe Liste.')));
  z.replaceChildren(...reihe(markt).map(a => [a, offen.filter(x => x.art === a)]).filter(([, l]) => l.length).map(([a, l]) => h('section', {}, h('h2', {}, a), h('ul', {}, l.map(zeile)))),
    !offen.length ? h('p', { class: 'fertig' }, 'Alles im Wagen') : '',
    fertig.length ? h('section', { class: 'erledigt' }, h('div', { class: 'reihe' }, h('h2', {}, 'Erledigt'), h('button', { class: 'text', type: 'button', onclick: () => weg(fertig.flatMap(x => x.ids)) }, 'Entfernen')), h('ul', {}, fertig.map(zeile))) : '');
}
async function weg(ids) {
  const alt = korb.filter(p => ids.includes(p.id)).map(p => ({ ...p, erledigt: haken.get(p.id) ?? !!p.erledigt }));
  try { korb = await api('einkauf', 'DELETE', { ids }); ids.forEach(i => haken.delete(i)); malKorb(); toast('Entfernt', 'Rückgängig', async () => { try { korb = await api('einkauf', 'POST', { posten: alt }); malKorb(); } catch (e) { toast(e.message); } }); } catch (e) { toast(e.message); }
}

/* ---------- Einstellungen ---------- */
function einstellungen() {
  const code = h('input', { type: 'password', id: 'neucode', minlength: 8, required: true, autocomplete: 'new-password' }), adr = location.origin;
  const d = dialog(
    h('h2', {}, 'Einstellungen'), h('p', { class: 'leise' }, `Angemeldet als ${ich}`),
    h('h3', {}, 'Andere dazuholen'), h('p', {}, 'Schick ihnen diese Adresse. Den Haushaltscode sagst du ihnen am besten persönlich.'), h('p', {}, h('code', {}, adr)),
    h('div', {}, h('button', { type: 'button', onclick: async () => { try { navigator.share ? await navigator.share({ title: 'Unsere Rezepte', url: adr }) : (await navigator.clipboard.writeText(adr), toast('Adresse kopiert')); } catch { } } }, 'Adresse teilen')),
    h('h3', {}, 'Direkt aus Instagram und Safari teilen (iPhone)'),
    h('ol', { class: 'weg' }, h('li', {}, 'App „Kurzbefehle“ öffnen, neuen Kurzbefehl anlegen, „In Rezepte“ nennen.'), h('li', {}, 'In den Details „Im Share-Sheet anzeigen“ einschalten.'), h('li', {}, 'Aktion „URLs öffnen“ hinzufügen. Dort diesen Text eintragen und dahinter die Variable „Kurzbefehleingabe“ setzen: ', h('code', {}, adr + '/?url='))),
    h('p', { class: 'leise' }, 'Auf Android reicht es, die Seite zum Startbildschirm hinzuzufügen. Danach erscheint „Rezepte“ im Teilen-Menü.'),
    h('h3', {}, 'Haushaltscode ändern'),
    h('form', { onsubmit: async e => { e.preventDefault(); try { await api('code', 'POST', { code: code.value }); d.close(); toast('Neuer Code gilt. Alle anderen melden sich neu an.'); } catch (x) { toast(x.message); d.close(); } } }, h('label', {}, 'Neuer Code', code), h('div', {}, h('button', {}, 'Ändern'))),
    h('div', { class: 'reihe' }, h('a', { href: '/api/export' }, 'Alle Rezepte herunterladen'), h('button', { class: 'text', type: 'button', onclick: async () => { try { await api('abmelden', 'POST', {}); } catch { } ich = null; d.close(); history.replaceState(null, '', '/'); start(); } }, 'Abmelden')),
    h('button', { class: 'haupt', type: 'button', onclick: () => d.close() }, 'Fertig'));
}
start();
