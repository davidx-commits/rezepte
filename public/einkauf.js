// Zerlegt Zutatenzeilen in Menge, Einheit und Name und zählt Gleiches zusammen.
import { schreib, zahl, Z } from './menge.js';
const EINHEIT = { g: 'g', gramm: 'g', kg: 'kg', kilo: 'kg', kilogramm: 'kg', ml: 'ml', cl: 'cl', dl: 'dl', l: 'l', liter: 'l', el: 'EL', esslöffel: 'EL', tl: 'TL', teelöffel: 'TL', prise: 'Prise', prisen: 'Prise', bund: 'Bund', dose: 'Dose', dosen: 'Dose', pck: 'Packung', pkg: 'Packung', päckchen: 'Packung', packung: 'Packung', packungen: 'Packung', pack: 'Packung', zehe: 'Zehe', zehen: 'Zehe', stück: 'Stück', stk: 'Stück', scheibe: 'Scheibe', scheiben: 'Scheibe', becher: 'Becher', glas: 'Glas', gläser: 'Glas', tasse: 'Tasse', tassen: 'Tasse', handvoll: 'Handvoll', stange: 'Stange', stangen: 'Stange', zweig: 'Zweig', zweige: 'Zweig', würfel: 'Würfel', kugel: 'Kugel', kugeln: 'Kugel', msp: 'Msp.', messerspitze: 'Msp.', tüte: 'Tüte', tüten: 'Tüte', flasche: 'Flasche', flaschen: 'Flasche' };
const MEHRZAHL = { Prise: 'Prisen', Dose: 'Dosen', Packung: 'Packungen', Zehe: 'Zehen', Scheibe: 'Scheiben', Glas: 'Gläser', Tasse: 'Tassen', Stange: 'Stangen', Zweig: 'Zweige', Kugel: 'Kugeln', Tüte: 'Tüten', Flasche: 'Flaschen' };
const FAKTOR = { kg: ['g', 1000], l: ['ml', 1000], cl: ['ml', 10], dl: ['ml', 100] };
const MENGE = new RegExp(`^(${Z})(?:\\s*(?:-|–|bis)\\s*(${Z}))?\\s*`, 'i');
const EINH = new RegExp(`^(${Object.keys(EINHEIT).sort((a, b) => b.length - a.length).join('|')})\\.?(?=\\s|$)\\s*`, 'i');
const ART = /,\s*(?=[^,]*(gehackt|gewürfelt|geschnitten|gerieben|geschält|gepresst|geschmolzen|abgetropft|gewaschen|entkernt|zerdrückt|halbiert|zimmertemperatur|optional|\b(zum|zur|in|nach|fein|grob|weich|kalt|warm|davon|oder|je)\b)).*$/i;

export function zerlege(zeile) {
  let s = zeile.replace(/\([^)]*\)/g, ' ').replace(/^\s*(ca\.?|circa|etwa|etwas|evtl\.?|je)\s+/i, '').replace(/\s+/g, ' ').trim(), mal = 1, menge = null, einheit = '';
  s = s.replace(/^(\d+)\s*[x×]\s*(?=\d)/i, (_, n) => { mal = +n; return ''; }).replace(/^eine?n?\s+/i, '1 ');
  const m = MENGE.exec(s);
  if (m && s.length > m[0].length) { menge = zahl(m[2] || m[1]) * mal; s = s.slice(m[0].length); }
  const e = EINH.exec(s);
  if (e && s.length > e[0].length) { einheit = EINHEIT[e[1].toLowerCase()]; s = s.slice(e[0].length); if (menge == null) menge = 1; }
  if (FAKTOR[einheit]) { menge *= FAKTOR[einheit][1]; einheit = FAKTOR[einheit][0]; }
  return { menge, einheit, name: s.replace(ART, '').trim().slice(0, 120) || zeile.trim().slice(0, 120) };
}
export const artikelName = n => String(n).replace(/^(klein|groß|mittelgroß|mittler|frisch|reif)(e[rsnm]?)\s+/i, '').trim();
export const schluessel = name => name.toLowerCase()
  .replace(/\b(frisch|klein|groß|mittelgroß|mittler|rot|gehackt|gerieben|fein|grob|reif|getrocknet|bio)(e|er|es|en|em)?(?=\s)\s*/g, m => /^(rot|getrocknet|gehackt)/.test(m) ? m : '')
  .split(' ').map(w => w.length > 3 ? w.replace(/(en|er|n|e)$/, '') : w).join(' ').trim();
export function mengenText(liste) {
  const summe = new Map();
  for (const { menge, einheit } of liste) if (menge != null) summe.set(einheit, (summe.get(einheit) || 0) + menge);
  // Stückware gibt es nur ganz zu kaufen
  for (const [e, n] of summe) if (!e || MEHRZAHL[e] && e !== 'Prise' || /^(Bund|Becher|Stück|Würfel)$/.test(e)) summe.set(e, Math.ceil(n - .01));
  return [...summe].map(([e, n]) => e === 'g' && n >= 1000 ? `${schreib2(n / 1000)} kg` : e === 'ml' && n >= 1000 ? `${schreib2(n / 1000)} l` : `${schreib(n)}${e ? ' ' + (n > 1 && MEHRZAHL[e] || e) : ''}`).join(' + ');
}
const schreib2 = n => String(+n.toFixed(2)).replace('.', ',');

const ABTEILUNG = [
  ['Tiefkühl', /tiefkühl|\btk\b|gefroren|speiseeis/],
  ['Vorrat', /mark\b|passiert|stückige|dose|kokosmilch|brühe|fond\b|mehl|zucker|nudel|pasta|spaghetti|penne|lasagne|reis\b|linse|kichererbse|bohnen|couscous|bulgur|quinoa|haferflocken|öl\b|essig|sojaso|soja|senf|ketchup|honig|sirup|backpulver|hefe|vanille|schokolade|kakao|nüsse|nuss|mandel|sesam|stärke|konserve|mais\b|oliven|kapern|pesto|tahin|erdnuss|puddingpulver|gelatine|semmelbrösel|paniermehl/],
  ['Gewürze', /salz|pfeffer\b|pulver|curry|kümmel|zimt|muskat|oregano|gewürz|lorbeer|chiliflocken|kurkuma|garam|nelken|edelsüß/],
  ['Fleisch & Fisch', /hack|fleisch|hähnchen|huhn|pute|rind|schwein|speck|schinken|wurst|würstchen|salami|chorizo|lachs|fisch|thunfisch|garnele|filet|lamm|kabeljau/],
  ['Kühlregal', /milch|butter|sahne|joghurt|quark|käse|mozzarella|parmesan|feta|schmand|crème|creme fra|\bei(er)?\b|eigelb|eiweiß|frischkäse|ricotta|mascarpone|tofu|halloumi|gouda|skyr|blätterteig/],
  ['Obst & Gemüse', /tomate|zwiebel|knoblauch|kartoffel|möhre|karotte|paprika|zucchini|gurke|salat|spinat|brokkoli|blumenkohl|kohl|lauch|porree|sellerie|pilz|champignon|aubergine|kürbis|avocado|ingwer|chili|petersilie|basilikum|koriander|schnittlauch|dill|minze|rosmarin|thymian|zitrone|limette|apfel|äpfel|birne|banane|beere|orange|mango|traube|kräuter|rucola|fenchel|spargel|radieschen|rote bete|erbsen|frühlingszwiebel|schalotte|granatapfel/],
  ['Brot', /brot|brötchen|toast|baguette|wrap|tortilla|ciabatta|naan/],
  ['Getränke', /wasser|saft|wein\b|bier|cola|limo|kaffee|tee\b/],
];
const DROGERIE = [
  ['Baby & Kind', /windel|pampers|feuchttücher|baby|schnuller|pre-?milch|folgemilch|kindermilch|quetschie|wundschutz/],
  ['Papier & Beutel', /klopapier|toilettenpapier|küchenrolle|küchenpapier|taschentücher|tempos|müllbeutel|müllsäcke|backpapier|alufolie|frischhaltefolie|gefrierbeutel|servietten/],
  ['Putzen & Waschen', /waschmittel|weichspüler|spülmittel|spülmaschinen|geschirrspül|klarspüler|spülschw|reiniger|entkalker|schwämme|schwamm|putz|fleckenent|raumduft|staubsauger|akkus\b|batterien/],
  ['Gesundheit', /pflaster|vitamin|magnesium|nasenspray|desinfektion|verband|fieberthermometer|hustenbonbon|ohrstöpsel/],
  ['Pflege & Bad', /zahn|mundspül|duschgel|duschbad|shampoo|spülung|haarspray|haargel|haarkur|\bdeo\b|deodorant|seife|handcreme|gesichtscreme|nachtcreme|tagescreme|bodylotion|körperlotion|sonnencreme|sonnenmilch|lippenpflege|labello|rasier|wattepads|wattestäbchen|kosmetik|make-?up|mascara|nagellack|tampons|\bbinden\b|slipeinlagen|kondome|parfum/],
];
export const istDrogerie = name => DROGERIE.some(([, r]) => r.test(name.toLowerCase()));
const REIHE_DM = ['Pflege & Bad', 'Baby & Kind', 'Gesundheit', 'Putzen & Waschen', 'Papier & Beutel', 'Lebensmittel', 'Sonstiges'];
export const reihe = markt => markt === 'dm' ? REIHE_DM : REIHE;
const REIHE = ['Obst & Gemüse', 'Brot', 'Fleisch & Fisch', 'Kühlregal', 'Vorrat', 'Gewürze', 'Tiefkühl', 'Getränke', 'Drogerie', 'Sonstiges'];
export const abteilung = (name, markt = '') => {
  const s = name.toLowerCase(), d = DROGERIE.find(([, r]) => r.test(s))?.[0];
  if (markt === 'dm') return d || (ABTEILUNG.some(([, r]) => r.test(s)) ? 'Lebensmittel' : 'Sonstiges');
  return d ? 'Drogerie' : ABTEILUNG.find(([, r]) => r.test(s))?.[0] || 'Sonstiges';
};
export const daheim = name => /^(salz|pfeffer|salz (und|&) pfeffer|salz, pfeffer|(heißes |kaltes |warmes |lauwarmes )?wasser)$/i.test(name.trim());

// Zeilen mit gleichem Namen werden eine Zeile; abgehakte bleiben getrennt.
export function buendle(posten) {
  const m = new Map();
  for (const p of posten) { const k = schluessel(p.name) + (p.erledigt ? '|x' : ''); (m.get(k) || m.set(k, []).get(k)).push(p); }
  return [...m].map(([k, l]) => ({ k, name: l.map(p => new Set(l.map(q => q.name)).size > 1 ? artikelName(p.name) : p.name).sort((a, b) => b.length - a.length)[0], menge: mengenText(l), aus: [...new Set(l.map(p => p.herkunft).filter(Boolean))], ids: l.map(p => p.id), erledigt: !!l[0].erledigt, art: abteilung(l[0].name, l[0].markt) }));
}

/* ---------- Gelernte Vorschläge ---------- */
const TAG = 864e5;
const START_DM = ['Klopapier', 'Küchenrolle', 'Taschentücher', 'Zahnpasta', 'Duschgel', 'Shampoo', 'Deo', 'Handseife', 'Waschmittel', 'Spülmittel', 'Spülmaschinentabs', 'Müllbeutel', 'Windeln', 'Feuchttücher'];
const START = ['Milch', 'Eier', 'Butter', 'Brot', 'Käse', 'Joghurt', 'Äpfel', 'Bananen', 'Tomaten', 'Zwiebeln', 'Kartoffeln', 'Nudeln', 'Kaffee', 'Mineralwasser'];
// Rhythmus = mittlerer Abstand zwischen den Käufen. Ab drei Käufen gilt er als bekannt.
export function vorschlaege(oft, korb, markt = '', jetzt = Date.now()) {
  const drauf = new Set(korb.filter(p => !p.erledigt).map(p => schluessel(p.name))), bekannt = new Set(oft.map(o => o.k));
  const gelernt = oft.filter(o => o.anzahl > 0 && !o.versteckt && (o.markt ?? (istDrogerie(o.name) ? 'dm' : '')) === markt).map(o => {
    const her = (jetzt - o.zuletzt) / TAG, alle = o.anzahl >= 3 ? Math.max(1, (o.zuletzt - o.erst) / TAG / (o.anzahl - 1)) : null;
    return { k: o.k, name: o.name, anzahl: o.anzahl, her, alle, faellig: alle != null && her >= alle * .85 && her < Math.max(alle * 5, 30), wert: o.anzahl * .5 ** (her / 60) };
  }).sort((a, b) => b.wert - a.wert);
  const start = (markt === 'dm' ? START_DM : START).map(name => ({ k: schluessel(name), name, anzahl: 0 })).filter(s => !bekannt.has(s.k));
  const frei = x => !drauf.has(x.k);
  return {
    faellig: gelernt.filter(x => x.faellig && frei(x)),
    // gerade erst Gekauftes nicht gleich wieder anbieten
    oft: [...gelernt.filter(x => !x.faellig && frei(x) && x.her > .5), ...(gelernt.length < 14 ? start.filter(frei) : [])],
    alle: [...gelernt, ...start].map(x => ({ ...x, drauf: drauf.has(x.k), art: abteilung(x.name, markt) })),
  };
}
export const rhythmus = x => !x.anzahl ? 'Vorschlag zum Start' : x.alle ? x.alle < 1.6 ? 'fast täglich' : x.alle < 13 ? `etwa alle ${Math.round(x.alle)} Tage` : `etwa alle ${Math.round(x.alle / 7)} Wochen` : `${x.anzahl}-mal gekauft`;
