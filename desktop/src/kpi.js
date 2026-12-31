/*
 * VLR HSE – calcul des indicateurs (fonctions pures : aucune lecture de fichier, aucun réseau).
 * Utilisé par le tableau de bord, les exports Excel et les rapports PDF.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./vlr-form.js'));
  else root.VLR_KPI = factory(root.VLR_FORM);
})(typeof self !== 'undefined' ? self : this, function (F) {
  'use strict';
  const RUBRIQUES = [['sante', 'Santé et hygiène'], ['secu', 'Sécurité'], ['env', 'Environnement'], ['lead', 'Leadership et échanges']];
  const NIVEAUX = ['Excellent', 'Satisfaisant', 'À améliorer', 'Insuffisant'];
  const ISO = /^\d{4}-\d{2}-\d{2}$/;

  const dateVisite = f => (f.reponses && ISO.test(f.reponses.date || '')) ? f.reponses.date : String(f.creeLe || '').slice(0, 10);
  const aujourdhui = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const moyenne = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  const compter = (arr, cle) => { const m = {}; arr.forEach(x => { const k = cle(x); if (k !== undefined && k !== null && k !== '') m[k] = (m[k] || 0) + 1; }); return m; };
  const enTableau = m => Object.keys(m).map(k => ({ cle: k, n: m[k] })).sort((a, b) => b.n - a.n);

  // Période : { projet: slug|'' , du: 'AAAA-MM-JJ'|'' , au: 'AAAA-MM-JJ'|'' , masquees: bool }
  function filtrer(fiches, o) {
    o = o || {};
    return fiches.filter(f => {
      if (f.masquee && !o.masquees) return false;
      if (o.projet && f.slug !== o.projet) return false;
      const d = dateVisite(f);
      if (o.du && d < o.du) return false;
      if (o.au && d > o.au) return false;
      return true;
    });
  }

  function retard(a, today) { return a.statut !== 'cloturee' && !!a.delai && a.delai < (today || aujourdhui()); }

  // Actions correctives déduites des écarts d'une fiche (identifiant stable : jamais de doublon)
  function actionsDeFiche(f, projetId) {
    const out = [];
    ((f.reponses && f.reponses.ecarts) || []).forEach((e, i) => out.push({
      id: f.id + ':' + (i + 1), fiche_id: f.id, projet_id: projetId, nature: e.nature || '', niveau: e.niveau || '',
      description: e.desc || '', mesure: e.mesure || '', responsable: e.resp || '', delai: ISO.test(e.delai || '') ? e.delai : null,
      statut: 'ouverte', cloture_le: null, commentaire: '', maj_le: new Date().toISOString()
    }));
    return out;
  }

  function calculer(fiches, actions, today) {
    today = today || aujourdhui();
    const ids = new Set(fiches.map(f => f.id));
    const acts = (actions || []).filter(a => ids.has(a.fiche_id));
    const sc = fiches.map(f => ({ f, s: F.scores(f.reponses || {}) }));
    const globaux = sc.map(x => x.s.global).filter(v => v !== null);
    const moy = moyenne(globaux);

    const parRubrique = {};
    RUBRIQUES.forEach(([k]) => { parRubrique[k] = moyenne(sc.map(x => x.s[k]).filter(v => v !== null && v !== undefined)); });

    const niveaux = {}; NIVEAUX.forEach(n => niveaux[n] = 0);
    sc.forEach(x => { if (x.s.niveau) niveaux[x.s.niveau]++; });

    // Points non conformes les plus fréquents
    const nc = {};
    sc.forEach(x => x.s.ncCodes.forEach(c => nc[c] = (nc[c] || 0) + 1));
    const topNC = enTableau(nc).slice(0, 8).map(o => {
      const sec = F.GRID_SECTIONS.find(s => s.rows.some(r => r.id === o.cle));
      return { code: o.cle, rubrique: sec ? sec.id : '', libelle: sec ? F.rowLabel(sec.id, o.cle, 'fr') : o.cle, n: o.n };
    });

    // Écarts
    const ecarts = [];
    fiches.forEach(f => ((f.reponses && f.reponses.ecarts) || []).forEach((e, i) => ecarts.push({ fiche: f, i, e })));
    const parNiveau = compter(ecarts, x => x.e.niveau), parNature = compter(ecarts, x => x.e.nature);

    // Évolution mensuelle
    const mois = {};
    sc.forEach(x => { const m = dateVisite(x.f).slice(0, 7); if (m.length === 7) { (mois[m] = mois[m] || { n: 0, sc: [] }).n++; if (x.s.global !== null) mois[m].sc.push(x.s.global); } });
    const parMois = Object.keys(mois).sort().map(m => ({ mois: m, n: mois[m].n, score: moyenne(mois[m].sc) }));

    // Par projet / fonction / type
    const slugs = {}; sc.forEach(x => { (slugs[x.f.slug] = slugs[x.f.slug] || []).push(x); });
    const parProjet = Object.keys(slugs).map(s => ({ slug: s, n: slugs[s].length, score: moyenne(slugs[s].map(x => x.s.global).filter(v => v !== null)), ecarts: slugs[s].reduce((t, x) => t + (((x.f.reponses || {}).ecarts) || []).length, 0) })).sort((a, b) => b.n - a.n);
    const parFonction = enTableau(compter(fiches, f => f.reponses && f.reponses.fonction)).map(o => ({ cle: o.cle, libelle: F.listLabel('fonction', o.cle, 'fr'), n: o.n }));
    const parType = enTableau(compter(fiches, f => f.reponses && f.reponses.type)).map(o => ({ cle: o.cle, libelle: F.listLabel('type', o.cle, 'fr'), n: o.n }));

    // Actions
    const ouvertes = acts.filter(a => a.statut !== 'cloturee');
    const cloturees = acts.filter(a => a.statut === 'cloturee');
    const delais = cloturees.filter(a => a.cloture_le && a.maj_le).map(a => {
      const fi = fiches.find(f => f.id === a.fiche_id); if (!fi) return null;
      const d = (Date.parse(a.cloture_le) - Date.parse(dateVisite(fi))) / 86400000; return isFinite(d) && d >= 0 ? d : null;
    }).filter(v => v !== null);

    return {
      nbFiches: fiches.length,
      scoreMoyen: moy, niveauMoyen: moy === null ? '' : F.niveauGlobal(moy),
      parRubrique, niveaux, topNC,
      nbEcarts: ecarts.length, parNiveau, parNature,
      critiquesOuverts: ecarts.filter(x => x.e.niveau === 'critique').length,
      nbBonnesPratiques: fiches.filter(f => f.reponses && f.reponses.bp === 'oui').length,
      nbPhotos: fiches.reduce((t, f) => t + ((f.photos || []).length), 0),
      nbVisiteurs: new Set(fiches.map(f => String((f.visiteur || (f.reponses && f.reponses.visiteur) || '')).trim().toLowerCase()).filter(Boolean)).size,
      effectifMoyen: moyenne(fiches.map(f => parseInt(f.reponses && f.reponses.effectif, 10)).filter(v => isFinite(v))),
      parMois, parProjet, parFonction, parType,
      actions: {
        total: acts.length, ouvertes: ouvertes.length, enCours: acts.filter(a => a.statut === 'en_cours').length, cloturees: cloturees.length,
        enRetard: ouvertes.filter(a => retard(a, today)).length, critiquesOuvertes: ouvertes.filter(a => a.niveau === 'critique').length,
        tauxCloture: acts.length ? cloturees.length / acts.length : null, delaiMoyenJours: moyenne(delais)
      }
    };
  }

  const pct = v => v === null || v === undefined ? '–' : Math.round(v * 100) + ' %';
  return { RUBRIQUES, NIVEAUX, dateVisite, aujourdhui, filtrer, retard, actionsDeFiche, calculer, pct, moyenne };
});
