// Génère de vrais PDF (mêmes pages HTML que l'application) pour contrôle visuel.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const F = require('../shared/vlr-form.js'), K = require('../desktop/src/kpi.js'), X = require('../desktop/src/exports.js');
let graine = 11; const alea = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
function fiche(n, slug, jours, q, ecart) {
  const rep = { date: new Date(Date.now() - jours * 864e5).toISOString().slice(0, 10), visiteur: ['Karim Abahmane', 'Sara El Idrissi', 'Youssef Benali'][n % 3], fonction: 'chef_chantier', entreprise: 'eurohinca', zone: 'Puits de lancement', activite: 'Fonçage du microtunnel', respZone: 'M. Alami', effectif: 12, type: 'planifiee', obsContexte: 'Visite en début de poste, météo favorable.', bp: n % 2 ? 'oui' : 'non', ecart: ecart ? 'oui' : 'non', ecarts: [] };
  if (rep.bp === 'oui') Object.assign(rep, { bpType: ['bonne_pratique', 'comportement'], bpQui: 'Équipe coffrage', bpReco: ['felicitations', 'causerie'], bpDesc: 'Arrêt spontané du levage après anomalie sur une élingue.' });
  F.GRID_SECTIONS.forEach(s => { rep[s.id] = {}; s.rows.forEach(r => { const x = alea(); rep[s.id][r.id] = x < q ? 'C' : x < q + .1 ? 'P' : x < q + .14 ? 'NA' : 'N'; }); rep[s.obs.id] = 'S7 – observation sur la rubrique ' + s.id; });
  rep.positif = 'Bonne tenue du chantier'; rep.risque = 'Travaux en hauteur'; rep.amelio = 'Renforcer les garde-corps'; rep.message = 'Port du harnais'; rep.engagement = 'Je vérifierai les élingues chaque semaine.'; rep.suivi = 'oui'; rep.obsFinale = 'Synthèse finale.';
  if (ecart) rep.ecarts = [{ nature: 'securite', niveau: 'critique', desc: 'Garde-corps absent au bord de la fouille.', mesure: 'Zone balisée immédiatement.', resp: 'M. Alami', delai: new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10) }];
  const iso = new Date(Date.now() - jours * 864e5).toISOString();
  return { id: '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), slug, creeLe: iso, recuLe: iso, visiteur: rep.visiteur, reponses: rep, photos: ecart ? [{ sec: 'ecart1', nom: 'garde-corps.jpg', local: 'x' }, { sec: 'secu', nom: 'zone.jpg', local: 'x' }] : [], masquee: false };
}
(async () => {
  const fiches = []; for (let i = 1; i <= 30; i++) fiches.push(fiche(i, i % 2 ? 'nswi' : 'dessalement', 120 - i * 4, 0.55 + i * 0.013, i % 3 === 1));
  const projets = [{ slug: 'nswi', nom: 'Projet NEW SEA WATER INTAKE' }, { slug: 'dessalement', nom: 'Projet DESSALEMENT CASABLANCA' }];
  const actions = fiches.flatMap(f => K.actionsDeFiche(f, 'x')); actions[0].statut = 'cloturee'; actions[0].cloture_le = K.aujourdhui();
  const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '../desktop/renderer/logo.png')).toString('base64');
  const jpg = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(__dirname, 'photo-test.jpg')).toString('base64');
  const f1 = fiches.find(f => f.reponses.ecarts.length && f.reponses.bp === 'oui') || fiches[0];
  const pages = {
    synthese: X.htmlSynthese({ fiches, actions, projets, filtres: {}, logo }),
    fiche: X.htmlFiche({ fiche: f1, projetNom: 'Projet NEW SEA WATER INTAKE', photos: f1.photos.map(p => Object.assign({}, p, { dataUrl: jpg })), actions: actions.filter(a => a.fiche_id === f1.id), logo }),
    affiche: X.htmlAffiche({ projetNom: 'Projet NEW SEA WATER INTAKE', url: 'https://eurohinca.github.io/vlr-hse/?p=nswi&c=abcdef012345', qr: 'data:image/png;base64,' + fs.readFileSync('/tmp/qr-test.png').toString('base64'), logo })
  };
  const b = await chromium.launch(); const out = process.argv[2] || '/tmp/vlr-pdf'; fs.mkdirSync(out, { recursive: true });
  for (const [n, html] of Object.entries(pages)) {
    const p = await b.newPage(); await p.setContent(html, { waitUntil: 'load' });
    await p.pdf({ path: out + '/' + n + '.pdf', format: 'A4', printBackground: true, preferCSSPageSize: true }); await p.close();
  }
  await b.close(); console.log('PDF générés dans', out);
})();
