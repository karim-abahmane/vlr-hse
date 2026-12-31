/* VLR HSE – lecture structurée d'une fiche (rubriques, réponses, écarts) pour l'écran et pour le PDF. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./vlr-form.js'));
  else root.VLR_VUE = factory(root.VLR_FORM);
})(typeof self !== 'undefined' ? self : this, function (F) {
  'use strict';
  const T = o => F.tr(o, 'fr');
  const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
  const dateFr = d => { const m = ISO.exec(d || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (d || ''); };
  const dateHeure = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };

  function valeur(champ, v) {
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return '';
    if (champ.type === 'select' || champ.type === 'radio') return F.listLabel(champ.list, v, 'fr');
    if (champ.type === 'checkbox') return v.map(x => F.listLabel(champ.list, x, 'fr')).join(', ');
    if (champ.type === 'date') return dateFr(v);
    return String(v);
  }

  // Retourne la liste des rubriques de la fiche, prête à afficher
  function rubriques(fiche) {
    const rep = fiche.reponses || {};
    return F.SECTIONS.map(sec => {
      const base = { id: sec.id, titre: T(sec.title), photoKey: sec.photoKey || null };
      if (sec.grid) {
        const vals = rep[sec.id] || {}, sc = F.tauxGrille(sec, vals);
        return Object.assign(base, {
          type: 'grille', taux: sc.taux, points: sc.pts, max: sc.max,
          lignes: sec.rows.map(r => {
            const o = F.GRIDS_OPTS[sec.grid].find(x => x.v === vals[r.id]);
            return { code: r.id, libelle: T(r.t), valeur: vals[r.id] || '', texte: o ? T(o.t) : 'Non renseigné', cls: o ? o.cls : 'na' };
          }),
          observation: rep[sec.obs.id] || ''
        });
      }
      if (sec.special === 'ecarts') {
        return Object.assign(base, {
          type: 'ecarts', aucun: rep.ecart !== 'oui',
          ecarts: (rep.ecarts || []).map((e, i) => ({
            n: i + 1, photoKey: 'ecart' + (i + 1), nature: F.listLabel('nature', e.nature, 'fr'), niveau: e.niveau, niveauTexte: F.listLabel('niveau', e.niveau, 'fr'),
            desc: e.desc || '', mesure: e.mesure || '', resp: e.resp || '', delai: dateFr(e.delai), delaiIso: e.delai || ''
          }))
        });
      }
      return Object.assign(base, {
        type: 'champs',
        champs: sec.fields.filter(f => F.visible(f, rep)).map(f => ({ libelle: T(f.t), valeur: valeur(f, rep[f.id]), long: f.type === 'textarea' })).filter(c => c.valeur !== '')
      });
    });
  }
  const photosDe = (fiche, cle) => (fiche.photos || []).filter(p => p.sec === cle);
  const titreFiche = fiche => dateFr((fiche.reponses && fiche.reponses.date) || String(fiche.creeLe).slice(0, 10)) + ' – ' + ((fiche.reponses && fiche.reponses.zone) || '');
  return { rubriques, photosDe, dateFr, dateHeure, valeur, titreFiche };
});
