/*
 * VLR HSE – exports : classeur Excel (exceljs) + pages HTML mises en forme pour les PDF (impression par Electron).
 * Tout texte saisi par un visiteur est échappé avant d'entrer dans une page.
 */
'use strict';
const F = require('./vlr-form.js'), K = require('./kpi.js'), C = require('./charts.js'), V = require('./fiche-vue.js');
const { esc, pct } = C;

const BLEU = 'FF002856';
const PROJET_NOM = (projets, slug) => { const p = (projets || []).find(x => x.slug === slug); return p ? p.nom : slug; };
const LIB_STATUT = { ouverte: 'Ouverte', en_cours: 'En cours', cloturee: 'Clôturée' };
const dateExcel = iso => /^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? new Date(iso + 'T00:00:00Z') : '';
const COUL = { rouge: 'FFF8D7D7', orange: 'FFFCE8C8', vert: 'FFD8F0DF', jaune: 'FFFFF6C2' };
const remplir = (cell, argb) => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb } }; };
function colScore(v) { return v === null || v === undefined || v === '' ? null : v >= 0.9 ? COUL.vert : v >= 0.75 ? 'FFE6F3D2' : v >= 0.6 ? COUL.orange : COUL.rouge; }

function feuille(wb, nom, colonnes, lignes, opts) {
  const ws = wb.addWorksheet(nom, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = colonnes.map(c => ({ header: c.t, key: c.k, width: c.w || 16, style: c.fmt ? { numFmt: c.fmt } : {} }));
  const hr = ws.getRow(1); hr.height = 30;
  hr.eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; remplir(c, BLEU); c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }; });
  lignes.forEach(l => {
    const r = ws.addRow(l);
    r.alignment = { vertical: 'top', wrapText: true };
    if (opts && opts.colorier) opts.colorier(r, l);
  });
  if (lignes.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: colonnes.length } };
  return ws;
}

async function exporterExcel(o) {
  const ExcelJS = require('exceljs');
  const { fiches, actions, projets, filtres, fichier } = o;
  const today = K.aujourdhui();
  const sel = K.filtrer(fiches, filtres);
  const ids = new Set(sel.map(f => f.id));
  const acts = actions.filter(a => ids.has(a.fiche_id));
  const kpi = K.calculer(sel, acts, today);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'VLR HSE – EUROHINCA MAROC'; wb.created = new Date();

  // ---- Synthèse ----
  const ws = wb.addWorksheet('Synthèse', { views: [{ showGridLines: false }] });
  ws.columns = [{ width: 44 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }];
  ws.mergeCells('A1:E1'); ws.getCell('A1').value = 'EUROHINCA MAROC – VLR HSE : synthèse des Visites de Leadership et de Responsabilité';
  ws.getCell('A1').font = { bold: true, size: 15, color: { argb: 'FFFFFFFF' } }; remplir(ws.getCell('A1'), BLEU); ws.getRow(1).height = 32; ws.getCell('A1').alignment = { vertical: 'middle' };
  const f = filtres || {};
  ws.getCell('A2').value = 'Projet : ' + (f.projet ? PROJET_NOM(projets, f.projet) : 'Tous les projets') + '   |   Période : ' + (f.du ? V.dateFr(f.du) : 'début') + ' → ' + (f.au ? V.dateFr(f.au) : 'aujourd\'hui') + '   |   Édité le ' + V.dateFr(today);
  ws.getCell('A2').font = { italic: true, color: { argb: 'FF486581' } };
  let y = 4;
  const titre = t => { ws.getCell('A' + y).value = t; ws.getCell('A' + y).font = { bold: true, size: 12, color: { argb: BLEU } }; ws.getCell('A' + y).border = { bottom: { style: 'medium', color: { argb: BLEU } } }; y++; };
  const ligne = (a, b, fmt, argb) => { ws.getCell('A' + y).value = a; const c = ws.getCell('B' + y); c.value = b; if (fmt) c.numFmt = fmt; c.font = { bold: true }; c.alignment = { horizontal: 'right' }; if (argb) remplir(c, argb); y++; };
  titre('Indicateurs clés');
  ligne('Nombre de VLR réalisées', kpi.nbFiches);
  ligne('Score moyen de conformité', kpi.scoreMoyen === null ? '–' : kpi.scoreMoyen, '0%', colScore(kpi.scoreMoyen));
  ligne('Niveau moyen', kpi.niveauMoyen || '–');
  ligne('Visiteurs (responsables) distincts', kpi.nbVisiteurs);
  ligne('Bonnes pratiques valorisées', kpi.nbBonnesPratiques);
  ligne('Écarts et situations dangereuses signalés', kpi.nbEcarts);
  ligne('   dont risque critique', kpi.critiquesOuverts, null, kpi.critiquesOuverts ? COUL.rouge : null);
  ligne('Photos jointes', kpi.nbPhotos);
  y++; titre('Actions correctives');
  ligne('Actions créées', kpi.actions.total); ligne('Ouvertes ou en cours', kpi.actions.ouvertes);
  ligne('En retard', kpi.actions.enRetard, null, kpi.actions.enRetard ? COUL.rouge : COUL.vert);
  ligne('Clôturées', kpi.actions.cloturees); ligne('Taux de clôture', kpi.actions.tauxCloture === null ? '–' : kpi.actions.tauxCloture, '0%');
  ligne('Délai moyen de clôture (jours)', kpi.actions.delaiMoyenJours === null ? '–' : Math.round(kpi.actions.delaiMoyenJours * 10) / 10);
  y++; titre('Conformité par rubrique');
  K.RUBRIQUES.forEach(([k, lib]) => ligne(lib, kpi.parRubrique[k] === null ? '–' : kpi.parRubrique[k], '0%', colScore(kpi.parRubrique[k])));
  y++; titre('Répartition par niveau de conformité');
  K.NIVEAUX.forEach(n => ligne(n, kpi.niveaux[n]));
  y++; titre('Comparaison des projets');
  ['Projet', 'VLR', 'Score moyen', 'Écarts'].forEach((t, i) => { const c = ws.getCell(y, i + 1); c.value = t; c.font = { bold: true }; remplir(c, 'FFE4EBF5'); }); y++;
  kpi.parProjet.forEach(p => {
    ws.getCell(y, 1).value = PROJET_NOM(projets, p.slug); ws.getCell(y, 2).value = p.n;
    const c = ws.getCell(y, 3); c.value = p.score === null ? '–' : p.score; c.numFmt = '0%'; const col = colScore(p.score); if (col) remplir(c, col);
    ws.getCell(y, 4).value = p.ecarts; y++;
  });
  y++; titre('Points les plus souvent non conformes');
  kpi.topNC.forEach(t => ligne(t.code + ' – ' + t.libelle, t.n + ' fois'));

  // ---- Fiches ----
  const cols = [
    { t: 'Date visite', k: 'date', w: 12, fmt: 'dd/mm/yyyy' }, { t: 'Projet', k: 'projet', w: 26 }, { t: 'Visiteur (responsable)', k: 'visiteur', w: 24 },
    { t: 'Fonction', k: 'fonction', w: 20 }, { t: 'Entreprise', k: 'entreprise', w: 18 }, { t: 'Zone visitée', k: 'zone', w: 22 }, { t: 'Activité observée', k: 'activite', w: 28 },
    { t: 'Responsable de zone', k: 'respZone', w: 20 }, { t: 'Effectif', k: 'effectif', w: 9 }, { t: 'Type de visite', k: 'type', w: 12 },
    { t: 'Score global', k: 'global', w: 11, fmt: '0%' }, { t: 'Niveau', k: 'niveau', w: 14 },
    { t: 'Santé', k: 'sante', w: 9, fmt: '0%' }, { t: 'Sécurité', k: 'secu', w: 9, fmt: '0%' }, { t: 'Environnement', k: 'env', w: 13, fmt: '0%' }, { t: 'Leadership', k: 'lead', w: 11, fmt: '0%' },
    { t: 'Nb non-conformités', k: 'nbNC', w: 13 }, { t: 'Codes non conformes', k: 'ncCodes', w: 22 }, { t: 'Bonne pratique', k: 'bp', w: 11 }, { t: 'Nb écarts', k: 'nbEcarts', w: 9 }, { t: 'Nb photos', k: 'nbPhotos', w: 9 },
    { t: 'Visite de suivi', k: 'suivi', w: 11 }, { t: 'Engagement du responsable', k: 'engagement', w: 40 }, { t: 'Langue', k: 'langue', w: 8 }, { t: 'Reçue le', k: 'recu', w: 17 }
  ];
  const rows = sel.slice().sort((a, b) => K.dateVisite(b).localeCompare(K.dateVisite(a))).map(fi => {
    const r = fi.reponses || {}, s = F.scores(r);
    return {
      date: dateExcel(K.dateVisite(fi)), projet: PROJET_NOM(projets, fi.slug), visiteur: fi.visiteur || r.visiteur, fonction: F.listLabel('fonction', r.fonction, 'fr'),
      entreprise: F.listLabel('entreprise', r.entreprise, 'fr'), zone: r.zone, activite: r.activite, respZone: r.respZone, effectif: r.effectif === '' ? null : r.effectif,
      type: F.listLabel('type', r.type, 'fr'), global: s.global, niveau: s.niveau, sante: s.sante, secu: s.secu, env: s.env, lead: s.lead, nbNC: s.nbNC, ncCodes: s.ncCodes.join(', '),
      bp: r.bp === 'oui' ? 'Oui' : 'Non', nbEcarts: (r.ecarts || []).length, nbPhotos: (fi.photos || []).length, suivi: r.suivi === 'oui' ? 'Oui' : 'Non',
      engagement: r.engagement, langue: String(fi.langue || '').toUpperCase(), recu: V.dateHeure(fi.recuLe)
    };
  });
  feuille(wb, 'Fiches VLR', cols, rows, { colorier: (r, l) => {
    ['global', 'sante', 'secu', 'env', 'lead'].forEach(k => { const c = colScore(l[k]); if (c) remplir(r.getCell(k), c); });
  } });

  // ---- Écarts et actions ----
  const ecartLignes = [];
  sel.forEach(fi => ((fi.reponses || {}).ecarts || []).forEach((e, i) => {
    const a = acts.find(x => x.id === fi.id + ':' + (i + 1)) || {};
    ecartLignes.push({
      date: dateExcel(K.dateVisite(fi)), projet: PROJET_NOM(projets, fi.slug), visiteur: fi.visiteur, nature: F.listLabel('nature', e.nature, 'fr'), niveau: F.listLabel('niveau', e.niveau, 'fr'),
      desc: e.desc, mesure: e.mesure, resp: a.responsable || e.resp, delai: dateExcel(a.delai || e.delai), statut: LIB_STATUT[a.statut || 'ouverte'],
      cloture: dateExcel(a.cloture_le), retard: K.retard({ statut: a.statut || 'ouverte', delai: a.delai || e.delai }, today) ? 'OUI' : 'Non', commentaire: a.commentaire || '', _niv: e.niveau
    });
  }));
  feuille(wb, 'Écarts et actions', [
    { t: 'Date visite', k: 'date', w: 12, fmt: 'dd/mm/yyyy' }, { t: 'Projet', k: 'projet', w: 26 }, { t: 'Visiteur', k: 'visiteur', w: 22 }, { t: 'Nature', k: 'nature', w: 14 }, { t: 'Niveau de risque', k: 'niveau', w: 13 },
    { t: 'Description de l\'écart', k: 'desc', w: 50 }, { t: 'Mesure immédiate', k: 'mesure', w: 36 }, { t: 'Responsable de l\'action', k: 'resp', w: 22 }, { t: 'Délai', k: 'delai', w: 12, fmt: 'dd/mm/yyyy' },
    { t: 'Statut', k: 'statut', w: 11 }, { t: 'Clôturée le', k: 'cloture', w: 12, fmt: 'dd/mm/yyyy' }, { t: 'En retard', k: 'retard', w: 10 }, { t: 'Commentaire de suivi', k: 'commentaire', w: 36 }
  ], ecartLignes, { colorier: (r, l) => {
    const m = { critique: COUL.rouge, eleve: COUL.orange, moyen: COUL.jaune, faible: COUL.vert }[l._niv]; if (m) remplir(r.getCell('niveau'), m);
    if (l.retard === 'OUI') remplir(r.getCell('retard'), COUL.rouge);
    if (l.statut === 'Clôturée') remplir(r.getCell('statut'), COUL.vert);
  } });

  // ---- Bonnes pratiques ----
  const bp = sel.filter(fi => fi.reponses && fi.reponses.bp === 'oui').map(fi => {
    const r = fi.reponses;
    return { date: dateExcel(K.dateVisite(fi)), projet: PROJET_NOM(projets, fi.slug), visiteur: fi.visiteur, type: (r.bpType || []).map(x => F.listLabel('bpType', x, 'fr')).join(', '), qui: r.bpQui, reco: (r.bpReco || []).map(x => F.listLabel('bpReco', x, 'fr')).join(', '), desc: r.bpDesc };
  });
  feuille(wb, 'Bonnes pratiques', [
    { t: 'Date visite', k: 'date', w: 12, fmt: 'dd/mm/yyyy' }, { t: 'Projet', k: 'projet', w: 26 }, { t: 'Visiteur', k: 'visiteur', w: 22 }, { t: 'Type', k: 'type', w: 34 },
    { t: 'Collaborateur(s) / équipe', k: 'qui', w: 28 }, { t: 'Reconnaissance proposée', k: 'reco', w: 38 }, { t: 'Description', k: 'desc', w: 60 }
  ], bp);

  // ---- Observations ----
  const obs = [];
  sel.forEach(fi => {
    const r = fi.reponses || {}, base = { date: dateExcel(K.dateVisite(fi)), projet: PROJET_NOM(projets, fi.slug), visiteur: fi.visiteur };
    if (r.obsContexte) obs.push(Object.assign({ rub: 'Informations générales', txt: r.obsContexte }, base));
    F.GRID_SECTIONS.forEach(s => { if (r[s.obs.id]) obs.push(Object.assign({ rub: V.rubriques(fi).find(x => x.id === s.id).titre, txt: r[s.obs.id] }, base)); });
    if (r.obsFinale) obs.push(Object.assign({ rub: 'Engagement du responsable', txt: r.obsFinale }, base));
  });
  feuille(wb, 'Observations', [
    { t: 'Date visite', k: 'date', w: 12, fmt: 'dd/mm/yyyy' }, { t: 'Projet', k: 'projet', w: 26 }, { t: 'Visiteur', k: 'visiteur', w: 22 }, { t: 'Rubrique', k: 'rub', w: 36 }, { t: 'Observation', k: 'txt', w: 90 }
  ], obs);

  await wb.xlsx.writeFile(fichier);
  return { fiches: sel.length, ecarts: ecartLignes.length };
}

/* ======================= Pages HTML pour les PDF ======================= */
const CSS = `
@page { size: A4; margin: 14mm 12mm; }
* { box-sizing: border-box; } body { font: 11px/1.45 "Segoe UI", Arial, sans-serif; color: #102a43; margin: 0; }
header.rapport { display: flex; align-items: center; justify-content: space-between; border-bottom: 3px solid #002856; padding-bottom: 8px; margin-bottom: 12px; }
header.rapport img { height: 46px; } header.rapport .t { text-align: right; } header.rapport h1 { margin: 0; font-size: 17px; color: #002856; } header.rapport .s { color: #486581; font-size: 10.5px; }
h2 { font-size: 13px; color: #002856; border-bottom: 1.5px solid #9db8d8; padding-bottom: 3px; margin: 14px 0 8px; break-after: avoid; }
.tuiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; } .tuile { border: 1px solid #d9e2ec; border-radius: 8px; padding: 8px 10px; background: #f7fafc; }
.tuile b { display: block; font-size: 20px; color: #002856; } .tuile span { color: #486581; font-size: 10px; }
.deux { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; } .bloc { break-inside: avoid; }
table { border-collapse: collapse; width: 100%; } th { background: #002856; color: #fff; text-align: left; padding: 4px 6px; font-size: 10px; } td { border-bottom: 1px solid #e4e9f0; padding: 4px 6px; vertical-align: top; }
tr { break-inside: avoid; }
.puce { display: inline-block; padding: 1px 7px; border-radius: 10px; font-size: 10px; font-weight: 600; color: #fff; }
.ok { background: #1f8f4e; } .mid { background: #f0a020; } .ko { background: #d64545; } .na { background: #9aa5b1; }
.obs { background: #f7fafc; border-left: 3px solid #9db8d8; padding: 6px 8px; margin: 6px 0; white-space: pre-wrap; }
.ecart { border: 1px solid #f0c0c0; border-left: 5px solid #d64545; border-radius: 6px; padding: 8px 10px; margin: 8px 0; break-inside: avoid; }
.photos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 6px 0; } .photos figure { margin: 0; break-inside: avoid; } .photos img { width: 100%; height: 120px; object-fit: cover; border-radius: 4px; border: 1px solid #d9e2ec; }
.photos figcaption { font-size: 9px; color: #627d98; }
footer.pied { margin-top: 14px; border-top: 1px solid #d9e2ec; padding-top: 5px; color: #627d98; font-size: 9.5px; }
.score { font-size: 24px; font-weight: 800; }
`;
const page = (corps, titre) => '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>' + esc(titre) + '</title><style>' + CSS + '</style></head><body>' + corps + '</body></html>';
const entete = (logo, titre, sous) => '<header class="rapport">' + (logo ? '<img src="' + logo + '" alt="EUROHINCA MAROC">' : '<b>EUROHINCA MAROC</b>') + '<div class="t"><h1>' + esc(titre) + '</h1><div class="s">' + esc(sous) + '</div></div></header>';

function htmlSynthese(o) {
  const { fiches, actions, projets, filtres, logo } = o, today = K.aujourdhui();
  const sel = K.filtrer(fiches, filtres), ids = new Set(sel.map(f => f.id)), acts = actions.filter(a => ids.has(a.fiche_id));
  const k = K.calculer(sel, acts, today), f = filtres || {};
  const sous = (f.projet ? PROJET_NOM(projets, f.projet) : 'Tous les projets') + ' · ' + (f.du ? V.dateFr(f.du) : 'début') + ' → ' + (f.au ? V.dateFr(f.au) : V.dateFr(today));
  const tuile = (v, l) => '<div class="tuile"><b>' + esc(v) + '</b><span>' + esc(l) + '</span></div>';
  let h = entete(logo, 'Rapport de synthèse VLR HSE', sous);
  h += '<div class="tuiles">' + tuile(k.nbFiches, 'VLR réalisées') + tuile(pct(k.scoreMoyen), 'Score moyen · ' + (k.niveauMoyen || '–')) + tuile(k.nbEcarts + ' (' + k.critiquesOuverts + ' critiques)', 'Écarts signalés') + tuile(k.nbBonnesPratiques, 'Bonnes pratiques valorisées') +
    tuile(k.actions.ouvertes, 'Actions ouvertes') + tuile(k.actions.enRetard, 'Actions en retard') + tuile(pct(k.actions.tauxCloture), 'Taux de clôture des actions') + tuile(k.nbVisiteurs, 'Responsables ayant réalisé une VLR') + '</div>';
  h += '<div class="deux"><div class="bloc"><h2>Conformité par rubrique</h2>' + C.barresH(K.RUBRIQUES.map(([c, l]) => ({ label: l, value: k.parRubrique[c] || 0, max: 1, texte: pct(k.parRubrique[c]), couleur: C.couleurScore(k.parRubrique[c]) })), { largeur: 340, gauche: 150 }) + '</div>' +
    '<div class="bloc"><h2>Niveaux de conformité des VLR</h2>' + C.anneau(K.NIVEAUX.map(n => ({ label: n, value: k.niveaux[n], couleur: C.COUL_NIVEAU[n] }))) + '</div></div>';
  h += '<h2>Évolution mensuelle (barres : nombre de VLR · courbe : score moyen)</h2>' + C.evolution(k.parMois);
  h += '<div class="deux"><div class="bloc"><h2>Écarts par niveau de risque</h2>' + C.barresH(['critique', 'eleve', 'moyen', 'faible'].map(n => ({ label: F.listLabel('niveau', n, 'fr'), value: k.parNiveau[n] || 0, couleur: C.COUL_RISQUE[n] })), { largeur: 340, gauche: 90 }) + '</div>' +
    '<div class="bloc"><h2>Écarts par nature</h2>' + C.barresH(['securite', 'sante', 'environnement'].map(n => ({ label: F.listLabel('nature', n, 'fr'), value: k.parNature[n] || 0, couleur: C.COULEURS.BLEU })), { largeur: 340, gauche: 110 }) + '</div></div>';
  h += '<div class="bloc"><h2>Points les plus souvent non conformes</h2>' + (k.topNC.length ? C.barresH(k.topNC.slice(0, 8).map(t => ({ label: t.code + ' – ' + t.libelle, value: t.n, couleur: C.COULEURS.ROUGE })), { largeur: 720, gauche: 480, maxCar: 70 }) : '<p>Aucune non-conformité sur la période.</p>') + '</div>';
  h += '<h2>Comparaison des projets</h2><table><tr><th>Projet</th><th>VLR</th><th>Score moyen</th><th>Écarts</th></tr>' + k.parProjet.map(p => '<tr><td>' + esc(PROJET_NOM(projets, p.slug)) + '</td><td>' + p.n + '</td><td>' + pct(p.score) + '</td><td>' + p.ecarts + '</td></tr>').join('') + '</table>';
  const enRetard = acts.filter(a => K.retard(a, today)).sort((a, b) => String(a.delai).localeCompare(String(b.delai)));
  h += '<h2>Actions correctives en retard (' + enRetard.length + ')</h2>' + (enRetard.length ? '<table><tr><th>Délai</th><th>Niveau</th><th>Description</th><th>Responsable</th></tr>' + enRetard.slice(0, 25).map(a => '<tr><td>' + V.dateFr(a.delai) + '</td><td>' + esc(F.listLabel('niveau', a.niveau, 'fr')) + '</td><td>' + esc(String(a.description).slice(0, 160)) + '</td><td>' + esc(a.responsable) + '</td></tr>').join('') + '</table>' : '<p>Aucune action en retard.</p>');
  h += '<footer class="pied">EUROHINCA MAROC · Système de management HSE · Rapport généré le ' + V.dateFr(today) + ' à partir de ' + k.nbFiches + ' fiche(s) VLR.</footer>';
  return page(h, 'Rapport de synthèse VLR HSE');
}

// photos = [{ sec, nom, dataUrl }]
function htmlFiche(o) {
  const { fiche, projetNom, photos, actions, logo } = o;
  const r = fiche.reponses || {}, s = F.scores(r);
  const galerie = cle => { const l = photos.filter(p => p.sec === cle && p.dataUrl); return l.length ? '<div class="photos">' + l.map(p => '<figure><img src="' + p.dataUrl + '" alt=""><figcaption>' + esc(p.nom) + '</figcaption></figure>').join('') + '</div>' : ''; };
  let h = entete(logo, 'Fiche VLR HSE – ' + projetNom, V.titreFiche(fiche));
  h += '<div class="tuiles">' + '<div class="tuile"><b style="color:' + C.couleurScore(s.global) + '">' + pct(s.global) + '</b><span>Score global · ' + esc(s.niveau || '–') + '</span></div>' +
    '<div class="tuile"><b>' + s.nbNC + '</b><span>Non-conformités</span></div><div class="tuile"><b>' + (r.ecarts || []).length + '</b><span>Écarts signalés</span></div><div class="tuile"><b>' + photos.length + '</b><span>Photos</span></div></div>';
  V.rubriques(fiche).forEach(sec => {
    h += '<h2>' + esc(sec.titre) + (sec.type === 'grille' ? ' — ' + pct(sec.taux) : '') + '</h2>';
    if (sec.type === 'champs') {
      h += '<table>' + sec.champs.map(c => '<tr><td style="width:34%;color:#486581">' + esc(c.libelle) + '</td><td>' + (c.long ? '<div class="obs">' + esc(c.valeur) + '</div>' : esc(c.valeur)) + '</td></tr>').join('') + '</table>';
    } else if (sec.type === 'grille') {
      h += '<table>' + sec.lignes.map(l => '<tr><td style="width:7%"><b>' + esc(l.code) + '</b></td><td>' + esc(l.libelle) + '</td><td style="width:22%"><span class="puce ' + l.cls + '">' + esc(l.texte) + '</span></td></tr>').join('') + '</table>';
      if (sec.observation) h += '<div class="obs"><b>Observation :</b> ' + esc(sec.observation) + '</div>';
    } else {
      if (sec.aucun) h += '<p>Aucun écart ni situation dangereuse constaté.</p>';
      sec.ecarts.forEach(e => {
        const a = (actions || []).find(x => x.id === fiche.id + ':' + e.n) || {};
        h += '<div class="ecart"><b>Écart n°' + e.n + '</b> — ' + esc(e.nature) + ' — risque <b>' + esc(e.niveauTexte) + '</b><div class="obs">' + esc(e.desc) + '</div>' +
          '<table><tr><td style="width:30%;color:#486581">Mesure immédiate</td><td>' + esc(e.mesure) + '</td></tr><tr><td style="color:#486581">Responsable</td><td>' + esc(a.responsable || e.resp) + '</td></tr><tr><td style="color:#486581">Délai</td><td>' + esc(V.dateFr(a.delai || e.delaiIso)) + '</td></tr><tr><td style="color:#486581">Statut de l\'action</td><td>' + esc(LIB_STATUT[a.statut || 'ouverte']) + (a.commentaire ? ' — ' + esc(a.commentaire) : '') + '</td></tr></table>' + galerie(e.photoKey) + '</div>';
      });
    }
    if (sec.photoKey) h += galerie(sec.photoKey);
  });
  h += '<footer class="pied">EUROHINCA MAROC · Fiche reçue le ' + esc(V.dateHeure(fiche.recuLe)) + ' · Identifiant ' + esc(fiche.id) + '</footer>';
  return page(h, 'Fiche VLR HSE');
}

function htmlAffiche(o) {
  const { projetNom, url, qr, logo } = o;
  const h = '<div style="text-align:center;padding-top:6mm">' + (logo ? '<img src="' + logo + '" style="height:70px" alt="EUROHINCA MAROC">' : '') +
    '<div style="margin:14px auto 4px;font-size:30px;font-weight:800;color:#002856">VLR HSE</div><div style="font-size:15px;color:#486581">Visite de Leadership et de Responsabilité</div>' +
    '<div style="margin:16px auto;display:inline-block;background:#002856;color:#fff;padding:8px 22px;border-radius:30px;font-size:18px;font-weight:700">' + esc(projetNom) + '</div>' +
    '<div><img src="' + qr + '" style="width:300px;height:300px" alt="QR code"></div>' +
    '<div style="font-size:19px;font-weight:700;margin-top:8px;color:#102a43">Scannez avec votre téléphone pour remplir la fiche VLR</div>' +
    '<div style="font-size:14px;color:#334e68">Scan with your phone to fill in the VLR form · Escanee con su teléfono para rellenar la ficha VLR</div>' +
    '<div style="margin:14px auto;max-width:150mm;font-size:12px;color:#486581;border-top:1px solid #d9e2ec;padding-top:8px">Aucune application à installer et aucun compte nécessaire : indiquez simplement votre nom. Français · English · Español. Un risque critique exige une intervention immédiate sur place : n\'attendez pas l\'envoi de la fiche.</div>' +
    '<div style="font-size:10px;color:#829ab1;word-break:break-all;margin-top:6px">' + esc(url) + '</div></div>';
  return page(h, 'Affiche QR – ' + projetNom);
}

module.exports = { exporterExcel, htmlSynthese, htmlFiche, htmlAffiche };
