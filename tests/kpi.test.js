const F = require('../shared/vlr-form.js'), K = require('../desktop/src/kpi.js');
const ok = (c, m) => { if (!c) { console.error('ÉCHEC :', m); process.exit(1); } console.log('  ok –', m); };
function fiche(id, slug, date, valeurs, extra) {
  const rep = { date, visiteur: 'Visiteur ' + id, fonction: 'chef_chantier', type: 'planifiee', effectif: 10, bp: 'non', ecart: 'non', ecarts: [] };
  F.GRID_SECTIONS.forEach(s => { rep[s.id] = {}; s.rows.forEach((r, i) => rep[s.id][r.id] = valeurs[i % valeurs.length]); });
  Object.assign(rep, extra || {});
  return { id, slug, creeLe: date + 'T08:00:00Z', recuLe: date + 'T08:01:00Z', visiteur: rep.visiteur, reponses: rep, photos: [{}, {}], masquee: false };
}
const fs = [
  fiche('a1', 'p1', '2026-11-10', ['C'], { bp: 'oui' }),
  fiche('a2', 'p1', '2026-12-02', ['C', 'P']),
  fiche('a3', 'p2', '2026-12-05', ['C', 'N', 'NA'], { ecart: 'oui', ecarts: [{ nature: 'securite', niveau: 'critique', desc: 'x', mesure: 'y', resp: 'Z', delai: '2026-12-06' }, { nature: 'sante', niveau: 'moyen', desc: 'x', mesure: 'y', resp: 'Z', delai: '2027-01-30' }] }),
  Object.assign(fiche('a4', 'p2', '2026-12-07', ['N']), { masquee: true })
];
console.log('Indicateurs');
const visibles = K.filtrer(fs, {});
ok(visibles.length === 3, 'les fiches masquées sont exclues');
ok(K.filtrer(fs, { projet: 'p1' }).length === 2, 'filtre par projet');
ok(K.filtrer(fs, { du: '2026-12-01', au: '2026-12-31' }).length === 2, 'filtre par période');
const acts = fs.flatMap(f => K.actionsDeFiche(f, 'pid'));
ok(acts.length === 2 && acts[0].id === 'a3:1' && acts[1].id === 'a3:2', 'actions déduites des écarts (identifiants stables)');
acts[1].statut = 'cloturee'; acts[1].cloture_le = '2026-12-20';
const r = K.calculer(visibles, acts, '2026-12-31');
ok(r.nbFiches === 3 && r.scoreMoyen > 0.5 && r.scoreMoyen < 1, 'score moyen cohérent : ' + K.pct(r.scoreMoyen));
ok(r.nbBonnesPratiques === 1 && r.nbEcarts === 2 && r.critiquesOuverts === 1, 'bonnes pratiques et écarts comptés');
ok(r.actions.total === 2 && r.actions.cloturees === 1 && r.actions.ouvertes === 1 && r.actions.enRetard === 1, 'actions : 1 clôturée, 1 ouverte en retard');
ok(r.actions.tauxCloture === 0.5 && r.actions.delaiMoyenJours === 15, 'taux de clôture 50 % et délai moyen 15 j');
ok(r.parMois.length === 2 && r.parMois[0].mois === '2026-11', 'évolution mensuelle triée');
ok(r.parProjet.length === 2 && r.parProjet[0].slug === 'p1', 'comparaison des projets');
ok(r.topNC.length > 0 && r.topNC[0].n >= 1 && r.topNC[0].libelle.length > 3, 'points non conformes classés avec libellé : ' + r.topNC[0].code + ' – ' + r.topNC[0].libelle);
ok(r.nbPhotos === 6 && r.nbVisiteurs === 3, 'photos et visiteurs distincts');
ok(K.calculer([], [], '2026-12-31').scoreMoyen === null, 'aucune fiche : pas d\'erreur');
console.log('INDICATEURS OK');
