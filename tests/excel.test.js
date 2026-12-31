// Test réel de l'export Excel (exceljs) : le fichier est ensuite relu avec openpyxl (voir excel-check.py).
const F = require('../shared/vlr-form.js'), K = require('../desktop/src/kpi.js'), X = require('../desktop/src/exports.js');
let g = 5; const al = () => { g = (g * 16807) % 2147483647; return g / 2147483647; };
function fiche(n, slug, j, q, ec) {
  const rep = { date: new Date(Date.now() - j * 864e5).toISOString().slice(0, 10), visiteur: 'Visiteur ' + n, fonction: 'chef_chantier', entreprise: 'eurohinca', zone: 'Zone ' + n, activite: 'Activité', respZone: 'R', effectif: 10, type: 'planifiee', bp: n % 2 ? 'oui' : 'non', ecart: ec ? 'oui' : 'non', ecarts: [], obsFinale: 'Fin ' + n, engagement: 'Engagement' };
  if (rep.bp === 'oui') Object.assign(rep, { bpType: ['bonne_pratique'], bpQui: 'Eq', bpReco: ['felicitations'], bpDesc: 'Desc BP' });
  F.GRID_SECTIONS.forEach(s => { rep[s.id] = {}; s.rows.forEach(r => { const x = al(); rep[s.id][r.id] = x < q ? 'C' : x < q + .1 ? 'P' : 'N'; }); rep[s.obs.id] = 'Obs ' + s.id; });
  if (ec) rep.ecarts = [{ nature: 'securite', niveau: 'critique', desc: 'Écart <b>x</b> =SUM(A1)', mesure: 'm', resp: 'R', delai: '2026-12-10' }];
  const iso = new Date(Date.now() - j * 864e5).toISOString();
  return { id: '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), slug, creeLe: iso, recuLe: iso, visiteur: rep.visiteur, reponses: rep, photos: ec ? [{}, {}] : [], masquee: false, langue: 'fr' };
}
(async () => {
  const fiches = []; for (let i = 1; i <= 12; i++) fiches.push(fiche(i, i % 2 ? 'a' : 'b', 80 - i * 5, .6 + i * .03, i % 3 === 0));
  const projets = [{ slug: 'a', nom: 'Projet A' }, { slug: 'b', nom: 'Projet B' }];
  const actions = fiches.flatMap(f => K.actionsDeFiche(f, 'x')); actions[0].statut = 'cloturee'; actions[0].cloture_le = '2026-12-20';
  const r = await X.exporterExcel({ fiches, actions, projets, filtres: { projet: '', du: '', au: '' }, fichier: '/tmp/vlr-test.xlsx' });
  console.log('export écrit', JSON.stringify(r));
  const r2 = await X.exporterExcel({ fiches: [], actions: [], projets, filtres: {}, fichier: '/tmp/vlr-vide.xlsx' });
  console.log('export vide écrit', JSON.stringify(r2));
})().catch(e => { console.error(e); process.exit(1); });
