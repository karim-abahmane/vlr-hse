/* VLR HSE – écrans : tableau de bord, fiches, détail, actions, projets et QR, rapports, réglages. */
(function () {
  'use strict';
  const { h, svg, toast, modal, confirmer, copier, slugDe, hex } = window.UI;
  const F = window.VLR_FORM, K = window.VLR_KPI, C = window.VLR_CHARTS, V = window.VLR_VUE;
  const LIB_STATUT = { ouverte: 'Ouverte', en_cours: 'En cours', cloturee: 'Clôturée' };

  const nomProjet = (A, slug) => { const p = A.data.projets.find(x => x.slug === slug); return p ? p.nom : slug; };
  const jour = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  function filtreActif(A) {
    const f = A.filtre, o = { projet: f.projet };
    const auj = new Date();
    if (f.periode === 'perso') { o.du = f.du; o.au = f.au; }
    else if (f.periode !== 'tout') { const d = new Date(); d.setDate(auj.getDate() - parseInt(f.periode, 10)); o.du = jour(d); }
    return o;
  }
  const chipScore = v => h('span', { class: 'chip', style: 'background:' + C.couleurScore(v) }, K.pct(v));
  const chipRisque = n => h('span', { class: 'chip', style: 'background:' + (C.COUL_RISQUE[n] || '#9aa5b1') }, F.listLabel('niveau', n, 'fr'));
  const dateRecu = f => V.dateHeure(f.recuLe);

  function barreFiltres(A, o) {
    o = o || {};
    const f = A.filtre, rer = () => A.rendre();
    const nodes = [];
    if (o.projet !== false) nodes.push(h('label', {}, 'Projet', h('select', { onchange: e => { f.projet = e.target.value; rer(); } },
      h('option', { value: '' }, 'Tous les projets'), A.data.projets.map(p => h('option', { value: p.slug, selected: f.projet === p.slug }, p.nom)))));
    if (o.periode !== false) {
      nodes.push(h('label', {}, 'Période', h('select', { onchange: e => { f.periode = e.target.value; rer(); } },
        [['30', '30 derniers jours'], ['90', '3 derniers mois'], ['365', '12 derniers mois'], ['tout', 'Tout l\'historique'], ['perso', 'Personnalisée…']].map(([v, l]) => h('option', { value: v, selected: f.periode === v }, l)))));
      if (f.periode === 'perso') {
        nodes.push(h('label', {}, 'Du', h('input', { type: 'date', value: f.du, onchange: e => { f.du = e.target.value; rer(); } })));
        nodes.push(h('label', {}, 'Au', h('input', { type: 'date', value: f.au, onchange: e => { f.au = e.target.value; rer(); } })));
      }
    }
    return h('div', { class: 'barre' }, nodes, o.extra || null);
  }
  const entete = (titre, sous) => [h('h1', {}, titre), h('div', { class: 'sous' }, sous || '')];

  // ===================== TABLEAU DE BORD =====================
  function dashboard(A) {
    const o = filtreActif(A), sel = K.filtrer(A.data.fiches, o);
    const k = K.calculer(sel, A.data.actions, K.aujourdhui());
    const tuile = (v, l, cls) => h('div', { class: 'tuile ' + (cls || '') }, h('b', {}, v), h('span', {}, l));
    const racine = h('div', {});
    racine.append(...entete('Tableau de bord HSE', 'Visites de Leadership et de Responsabilité – tous les projets, mis à jour en temps réel.'), barreFiltres(A));
    if (!sel.length) { racine.append(h('div', { class: 'carte vide' }, 'Aucune VLR sur cette période. Dès qu\'un visiteur enverra une fiche, elle apparaîtra ici automatiquement.')); }
    racine.append(h('div', { class: 'tuiles' },
      tuile(k.nbFiches, 'VLR réalisées'),
      tuile(K.pct(k.scoreMoyen), 'Score moyen · ' + (k.niveauMoyen || '–'), k.scoreMoyen !== null && k.scoreMoyen < 0.75 ? 'alerte' : 'bon'),
      tuile(k.nbEcarts, 'Écarts signalés (' + k.critiquesOuverts + ' critiques)', k.critiquesOuverts ? 'alerte' : ''),
      tuile(k.nbBonnesPratiques, 'Bonnes pratiques valorisées', 'bon'),
      tuile(k.actions.ouvertes, 'Actions ouvertes'),
      tuile(k.actions.enRetard, 'Actions en retard', k.actions.enRetard ? 'alerte' : 'bon'),
      tuile(K.pct(k.actions.tauxCloture), 'Taux de clôture des actions'),
      tuile(k.nbVisiteurs, 'Responsables distincts')));
    racine.append(h('div', { class: 'grille2' },
      h('div', { class: 'carte' }, h('h2', {}, 'Conformité par rubrique'), svg(C.barresH(K.RUBRIQUES.map(([c, l]) => ({ label: l, value: k.parRubrique[c] || 0, max: 1, texte: K.pct(k.parRubrique[c]), couleur: C.couleurScore(k.parRubrique[c]) })), { largeur: 460, gauche: 150 }))),
      h('div', { class: 'carte' }, h('h2', {}, 'Niveau de conformité des VLR'), svg(C.anneau(K.NIVEAUX.map(n => ({ label: n, value: k.niveaux[n], couleur: C.COUL_NIVEAU[n] })))))));
    racine.append(h('div', { class: 'carte', style: 'margin-bottom:14px' }, h('h2', {}, 'Évolution mensuelle (barres : nombre de VLR · courbe : score moyen)'), svg(C.evolution(k.parMois, { largeur: 900, hauteur: 220 }))));
    racine.append(h('div', { class: 'grille2' },
      h('div', { class: 'carte' }, h('h2', {}, 'Écarts par niveau de risque'), svg(C.barresH(['critique', 'eleve', 'moyen', 'faible'].map(n => ({ label: F.listLabel('niveau', n, 'fr'), value: k.parNiveau[n] || 0, couleur: C.COUL_RISQUE[n] })), { largeur: 460, gauche: 100 }))),
      h('div', { class: 'carte' }, h('h2', {}, 'Points les plus souvent non conformes'), k.topNC.length ? svg(C.barresH(k.topNC.slice(0, 6).map(t => ({ label: t.code + ' ' + t.libelle, value: t.n, couleur: C.COULEURS.ROUGE })), { largeur: 460, gauche: 250 })) : h('div', { class: 'vide' }, 'Aucune non-conformité.'))));
    racine.append(h('div', { class: 'grille2' },
      h('div', { class: 'carte' }, h('h2', {}, 'Comparaison des projets'),
        k.parProjet.length ? h('table', { class: 't' }, h('tr', {}, ['Projet', 'VLR', 'Score', 'Écarts'].map(t => h('th', {}, t))),
          k.parProjet.map(p => h('tr', {}, h('td', {}, nomProjet(A, p.slug)), h('td', {}, p.n), h('td', {}, chipScore(p.score)), h('td', {}, p.ecarts)))) : h('div', { class: 'vide' }, '–')),
      h('div', { class: 'carte' }, h('h2', {}, 'Dernières VLR reçues'),
        sel.length ? h('table', { class: 't' }, sel.slice().sort((a, b) => String(b.recuLe).localeCompare(String(a.recuLe))).slice(0, 7).map(f => {
          const s = F.scores(f.reponses);
          return h('tr', { class: 'clic' + (f.lu ? '' : ' nonlue'), onclick: () => A.aller('fiche', { id: f.id }) }, h('td', {}, V.dateFr(K.dateVisite(f))), h('td', {}, nomProjet(A, f.slug)), h('td', {}, f.visiteur), h('td', {}, chipScore(s.global)));
        })) : h('div', { class: 'vide' }, '–'))));
    const urgentes = A.data.actions.filter(a => a.statut !== 'cloturee' && (K.retard(a) || a.niveau === 'critique')).sort((a, b) => String(a.delai).localeCompare(String(b.delai))).slice(0, 6);
    if (urgentes.length) racine.append(h('div', { class: 'carte' }, h('h2', {}, 'Actions urgentes (critiques ou en retard)'),
      h('table', { class: 't' }, urgentes.map(a => h('tr', { class: 'clic', onclick: () => A.aller('actions') }, h('td', {}, chipRisque(a.niveau)), h('td', {}, String(a.description).slice(0, 110)), h('td', {}, a.responsable), h('td', { style: K.retard(a) ? 'color:#d64545;font-weight:700' : '' }, V.dateFr(a.delai)))))));
    return racine;
  }

  // ===================== FICHES (historique) =====================
  function fiches(A) {
    const q = A.recherche || '', o = filtreActif(A);
    let liste = K.filtrer(A.data.fiches, Object.assign({}, o, { masquees: A.afficherMasquees }));
    if (A.seulementNonLues) liste = liste.filter(f => !f.lu);
    if (A.filtreNiveau) liste = liste.filter(f => F.scores(f.reponses).niveau === A.filtreNiveau);
    if (q) { const m = q.toLowerCase(); liste = liste.filter(f => [f.visiteur, f.reponses.zone, f.reponses.activite, f.reponses.respZone].join(' ').toLowerCase().includes(m)); }
    liste.sort((a, b) => String(b.recuLe).localeCompare(String(a.recuLe)));
    const limite = A.limiteFiches || 100;
    const extra = [
      h('label', {}, 'Recherche', h('input', { type: 'search', value: q, placeholder: 'visiteur, zone, activité…', oninput: e => { A.recherche = e.target.value; clearTimeout(A._t); A._t = setTimeout(() => { A.rendre(); const i = document.querySelector('input[type=search]'); if (i) { i.focus(); i.setSelectionRange(1e4, 1e4); } }, 250); } })),
      h('label', {}, 'Niveau', h('select', { onchange: e => { A.filtreNiveau = e.target.value; A.rendre(); } }, h('option', { value: '' }, 'Tous'), K.NIVEAUX.map(n => h('option', { value: n, selected: A.filtreNiveau === n }, n)))),
      h('label', {}, '\u00a0', h('span', {}, h('input', { type: 'checkbox', checked: !!A.seulementNonLues, onchange: e => { A.seulementNonLues = e.target.checked; A.rendre(); } }), ' Non lues seulement')),
      h('label', {}, '\u00a0', h('span', {}, h('input', { type: 'checkbox', checked: !!A.afficherMasquees, onchange: e => { A.afficherMasquees = e.target.checked; A.rendre(); } }), ' Afficher les fiches masquées'))
    ];
    const racine = h('div', {});
    racine.append(...entete('Historique des VLR', liste.length + ' fiche(s) · cliquez sur une ligne pour consulter les observations, constats et photos.'), barreFiltres(A, { extra }));
    if (!liste.length) { racine.append(h('div', { class: 'carte vide' }, 'Aucune fiche ne correspond à ces critères.')); return racine; }
    racine.append(h('div', { class: 'carte', style: 'padding:6px 8px' }, h('table', { class: 't' },
      h('tr', {}, ['Date visite', 'Projet', 'Visiteur', 'Zone', 'Score', 'Écarts', 'BP', 'Photos', 'Reçue le'].map(t => h('th', {}, t))),
      liste.slice(0, limite).map(f => {
        const s = F.scores(f.reponses), ec = (f.reponses.ecarts || []);
        return h('tr', { class: 'clic' + (f.lu ? '' : ' nonlue'), style: f.masquee ? 'opacity:.5' : '', onclick: () => A.aller('fiche', { id: f.id }) },
          h('td', {}, V.dateFr(K.dateVisite(f))), h('td', {}, nomProjet(A, f.slug)), h('td', {}, f.visiteur + (f.masquee ? ' (masquée)' : '')), h('td', {}, f.reponses.zone), h('td', {}, chipScore(s.global)),
          h('td', {}, ec.length ? h('span', { class: 'chip', style: 'background:' + (ec.some(e => e.niveau === 'critique') ? '#d64545' : '#f0a020') }, ec.length) : '–'), h('td', {}, f.reponses.bp === 'oui' ? '★' : ''), h('td', {}, (f.photos || []).length || ''), h('td', { class: 'petit' }, dateRecu(f)));
      }))));
    if (liste.length > limite) racine.append(h('div', { style: 'text-align:center;margin-top:10px' }, h('button', { class: 'btn sec', onclick: () => { A.limiteFiches = limite + 100; A.rendre(); } }, 'Afficher plus (' + (liste.length - limite) + ' restantes)')));
    return racine;
  }

  // ===================== DÉTAIL D'UNE FICHE =====================
  function photosNode(A, f, cle) {
    const l = V.photosDe(f, cle); if (!l.length) return null;
    const box = h('div', { class: 'photos' });
    l.forEach(p => {
      const img = h('img', { alt: p.nom, title: p.nom }); box.append(img);
      if (p.local) window.vlr.photo.url(p.local).then(u => { if (u) { img.src = u; img.addEventListener('click', () => modal(p.nom, h('img', { src: u, style: 'max-width:100%;border-radius:8px' }), [{ t: 'Fermer', sec: true }], true)); } else img.replaceWith(h('span', { class: 'petit' }, 'Photo introuvable sur ce PC')); });
      else img.replaceWith(h('span', { class: 'petit' }, '📷 ' + p.nom + ' (téléchargement en attente de connexion)'));
    });
    return box;
  }
  function fiche(A, id) {
    const f = A.data.fiches.find(x => x.id === id);
    if (!f) return h('div', { class: 'carte vide' }, 'Fiche introuvable.');
    if (!f.lu) { window.vlr.store.patchFiche(id, { lu: true }).then(() => A.rafraichirBadge()); f.lu = true; }
    const s = F.scores(f.reponses), projet = nomProjet(A, f.slug);
    const racine = h('div', {});
    racine.append(h('div', { class: 'barre' },
      h('button', { class: 'btn sec', onclick: () => A.aller('fiches') }, '← Retour à l\'historique'),
      h('button', { class: 'btn', onclick: async () => { try { const r = await window.vlr.exporter.pdfFiche(id); if (r) { toast('PDF enregistré.', 'ok'); window.vlr.ouvrirDossier(r.chemin); } } catch (e) { toast('Export impossible : ' + e.message, 'err'); } } }, 'Exporter en PDF'),
      h('button', { class: 'btn sec', onclick: async () => {
        if (!f.masquee && !(await confirmer('Masquer cette fiche ?', 'Elle sera exclue du tableau de bord et des exports (utile en cas de faux nom ou de fiche d\'essai). Vous pourrez l\'afficher de nouveau.', 'Masquer', true))) return;
        try { await window.Sync.masquer(id, !f.masquee); toast(f.masquee ? 'Fiche réaffichée.' : 'Fiche masquée.', 'ok'); } catch (e) { toast('Impossible : ' + e.message, 'err'); }
      } }, f.masquee ? 'Réafficher la fiche' : 'Masquer la fiche')));
    racine.append(...entete('VLR – ' + projet, V.titreFiche(f) + ' · visiteur : ' + f.visiteur + ' · reçue le ' + dateRecu(f)));
    if (f.anomalie) racine.append(h('div', { class: 'carte', style: 'border-color:#f0a020;margin-bottom:12px' }, '⚠ Cette fiche présente des anomalies de saisie (' + f.anomalie + '). Les données reçues sont conservées telles quelles.'));
    racine.append(h('div', { class: 'tuiles' },
      h('div', { class: 'tuile', style: 'border-left-color:' + C.couleurScore(s.global) }, h('b', {}, K.pct(s.global)), h('span', {}, 'Score global · ' + (s.niveau || '–'))),
      ...K.RUBRIQUES.map(([c, l]) => h('div', { class: 'tuile' }, h('b', {}, K.pct(s[c])), h('span', {}, l))),
      h('div', { class: 'tuile' }, h('b', {}, s.nbNC), h('span', {}, 'Non-conformités'))));
    V.rubriques(f).forEach(sec => {
      const carte = h('div', { class: 'carte', style: 'margin-bottom:12px' }, h('h2', {}, sec.titre + (sec.type === 'grille' ? ' — ' + K.pct(sec.taux) : '')));
      if (sec.type === 'champs') {
        carte.append(h('table', { class: 't' }, sec.champs.map(c => h('tr', {}, h('td', { class: 'lbl', style: 'width:32%' }, c.libelle), h('td', {}, c.long ? h('div', { class: 'obs' }, c.valeur) : c.valeur)))));
      } else if (sec.type === 'grille') {
        carte.append(h('table', { class: 't' }, sec.lignes.map(l => h('tr', {}, h('td', { style: 'width:6%;font-weight:700' }, l.code), h('td', {}, l.libelle), h('td', { style: 'width:22%' }, h('span', { class: 'chip ' + l.cls }, l.texte))))));
        if (sec.observation) carte.append(h('div', { class: 'obs' }, h('b', {}, 'Observation : '), sec.observation));
      } else {
        if (sec.aucun) carte.append(h('div', { class: 'petit' }, 'Aucun écart ni situation dangereuse constaté.'));
        sec.ecarts.forEach(e => {
          const a = A.data.actions.find(x => x.id === f.id + ':' + e.n);
          carte.append(h('div', { class: 'ecart' }, h('div', {}, h('b', {}, 'Écart n°' + e.n + ' '), h('span', { class: 'chip', style: 'background:#9aa5b1' }, e.nature), ' ', chipRisque(e.niveau)),
            h('div', { class: 'obs' }, e.desc),
            h('table', { class: 't' }, [['Mesure immédiate', e.mesure], ['Responsable', (a && a.responsable) || e.resp], ['Délai', V.dateFr((a && a.delai) || e.delaiIso)], ['Statut de l\'action', a ? LIB_STATUT[a.statut] + (a.commentaire ? ' — ' + a.commentaire : '') : 'Ouverte']].map(([l, v]) => h('tr', {}, h('td', { class: 'lbl', style: 'width:28%' }, l), h('td', {}, v)))),
            a ? h('button', { class: 'btn sec petit', style: 'margin-top:8px', onclick: () => A.modifierAction(a.id) }, 'Suivre / clôturer cette action') : null, photosNode(A, f, e.photoKey)));
        });
      }
      if (sec.photoKey) { const p = photosNode(A, f, sec.photoKey); if (p) carte.append(h('div', { class: 'lbl petit' }, '📷 Photos – ' + F.tr(F.PHOTO_LABELS[sec.photoKey], 'fr')), p); }
      racine.append(carte);
    });
    return racine;
  }

  // ===================== ACTIONS CORRECTIVES =====================
  function actions(A) {
    const f = A.filtre, today = K.aujourdhui();
    const statutF = A.filtreStatut || 'ouvertes';
    let liste = A.data.actions.filter(a => { const fi = A.data.fiches.find(x => x.id === a.fiche_id); return fi && !fi.masquee && (!f.projet || fi.slug === f.projet); });
    if (statutF === 'ouvertes') liste = liste.filter(a => a.statut !== 'cloturee');
    else if (statutF === 'retard') liste = liste.filter(a => K.retard(a, today));
    else if (statutF === 'cloturees') liste = liste.filter(a => a.statut === 'cloturee');
    const ordre = { critique: 0, eleve: 1, moyen: 2, faible: 3 };
    liste.sort((a, b) => (K.retard(b, today) - K.retard(a, today)) || ((ordre[a.niveau] || 9) - (ordre[b.niveau] || 9)) || String(a.delai).localeCompare(String(b.delai)));
    const extra = h('label', {}, 'Statut', h('select', { onchange: e => { A.filtreStatut = e.target.value; A.rendre(); } },
      [['ouvertes', 'Ouvertes et en cours'], ['retard', 'En retard'], ['cloturees', 'Clôturées'], ['toutes', 'Toutes']].map(([v, l]) => h('option', { value: v, selected: statutF === v }, l))));
    const racine = h('div', {});
    racine.append(...entete('Actions correctives', 'Créées automatiquement à partir des écarts signalés ; suivez-les jusqu\'à la clôture.'), barreFiltres(A, { periode: false, extra }));
    if (!liste.length) { racine.append(h('div', { class: 'carte vide' }, 'Aucune action dans cette sélection.')); return racine; }
    racine.append(h('div', { class: 'carte', style: 'padding:6px 8px' }, h('table', { class: 't' },
      h('tr', {}, ['Risque', 'Description', 'Responsable', 'Délai', 'Statut', 'Projet', ''].map(t => h('th', {}, t))),
      liste.map(a => {
        const fi = A.data.fiches.find(x => x.id === a.fiche_id), late = K.retard(a, today);
        return h('tr', {}, h('td', {}, chipRisque(a.niveau)), h('td', { style: 'max-width:380px' }, String(a.description).slice(0, 160)), h('td', {}, a.responsable),
          h('td', { style: late ? 'color:#d64545;font-weight:700' : '' }, V.dateFr(a.delai) + (late ? ' ⚠' : '')),
          h('td', {}, h('span', { class: 'chip ' + (a.statut === 'cloturee' ? 'ok' : a.statut === 'en_cours' ? 'bleu' : 'mid') }, LIB_STATUT[a.statut])), h('td', { class: 'petit' }, fi ? nomProjet(A, fi.slug) : ''),
          h('td', { style: 'white-space:nowrap' }, h('button', { class: 'btn petit', onclick: () => A.modifierAction(a.id) }, 'Suivre'), ' ', h('button', { class: 'btn sec petit', onclick: () => A.aller('fiche', { id: a.fiche_id }) }, 'Fiche')));
      }))));
    return racine;
  }
  function modifierAction(A, id) {
    const a = A.data.actions.find(x => x.id === id); if (!a) return;
    const st = h('select', {}, Object.entries(LIB_STATUT).map(([v, l]) => h('option', { value: v, selected: a.statut === v }, l)));
    const resp = h('input', { type: 'text', value: a.responsable }), del = h('input', { type: 'date', value: a.delai || '' }), clo = h('input', { type: 'date', value: a.cloture_le || '' }), com = h('textarea', {}, a.commentaire || '');
    com.value = a.commentaire || '';
    modal('Suivi de l\'action ' + a.id.slice(-2).replace(':', 'n°'), h('div', {},
      h('div', { class: 'obs' }, a.description), h('div', { class: 'petit' }, 'Mesure immédiate : ' + a.mesure),
      h('div', { class: 'champ' }, h('label', {}, 'Statut'), st), h('div', { class: 'champ' }, h('label', {}, 'Responsable'), resp), h('div', { class: 'champ' }, h('label', {}, 'Délai'), del),
      h('div', { class: 'champ' }, h('label', {}, 'Date de clôture'), clo), h('div', { class: 'champ' }, h('label', {}, 'Commentaire de suivi'), com)),
      [{ t: 'Annuler', sec: true }, { t: 'Enregistrer', fn: async () => {
        const patch = { statut: st.value, responsable: resp.value.trim().slice(0, 120), delai: del.value || null, commentaire: com.value.trim().slice(0, 1500), cloture_le: st.value === 'cloturee' ? (clo.value || K.aujourdhui()) : null };
        await window.Sync.modifierAction(a.id, patch); toast('Action enregistrée' + (navigator.onLine ? '.' : ' (sera envoyée dans le cloud au retour du réseau).'), 'ok');
      } }]);
  }

  // ===================== PROJETS ET QR CODES =====================
  function lienProjet(A, p) { const b = A.cfg.formUrl; return b ? b.replace(/\/?$/, '/') + '?p=' + encodeURIComponent(p.slug) + '&c=' + p.code : ''; }
  function projets(A) {
    const racine = h('div', {});
    racine.append(...entete('Projets et QR codes', 'Un QR code par projet : affichez-le sur le chantier. Les visiteurs scannent, remplissent et envoient — sans installer d\'application.'));
    if (!A.cfg.formUrl) racine.append(h('div', { class: 'carte', style: 'border-color:#f0a020;margin-bottom:12px' }, '⚠ L\'adresse du formulaire en ligne n\'est pas encore renseignée. Allez dans Réglages → « Adresse du formulaire » (ex. https://votre-compte.github.io/vlr-hse/).'));
    racine.append(h('div', { class: 'barre' }, h('button', { class: 'btn', onclick: () => ajouterProjet(A) }, '+ Ajouter un projet')));
    A.data.projets.forEach(p => {
      const lien = lienProjet(A, p), img = h('img', { class: 'qr', alt: 'QR code' });
      if (lien && p.actif) window.vlr.qr(lien).then(u => { img.src = u; });
      const nb = A.data.fiches.filter(f => f.slug === p.slug && !f.masquee).length;
      racine.append(h('div', { class: 'carte', style: 'margin-bottom:14px' }, h('div', { class: 'proj' },
        lien && p.actif ? img : h('div', { class: 'vide' }, p.actif ? 'QR indisponible' : 'QR désactivé'),
        h('div', {}, h('h2', {}, p.nom, ' ', h('span', { class: 'chip ' + (p.actif ? 'ok' : 'na') }, p.actif ? 'Actif' : 'Désactivé')),
          h('div', { class: 'petit' }, nb + ' VLR reçue(s)'), lien ? h('div', { class: 'lien' }, lien) : null,
          h('div', { class: 'ligne-r' },
            lien ? h('button', { class: 'btn', onclick: async () => { try { const r = await window.vlr.exporter.affiche({ slug: p.slug, url: lien }); if (r) { toast('Affiche enregistrée.', 'ok'); window.vlr.ouvrirDossier(r.chemin); } } catch (e) { toast('Impossible : ' + e.message, 'err'); } } }, 'Imprimer l\'affiche (PDF)') : null,
            lien ? h('button', { class: 'btn sec', onclick: () => copier(lien) }, 'Copier le lien') : null,
            h('button', { class: 'btn sec', onclick: async () => { try { await window.Sync.majProjet(p.id, { actif: !p.actif }); toast(p.actif ? 'Projet désactivé : le QR n\'accepte plus de fiches.' : 'Projet réactivé.', 'ok'); } catch (e) { toast(e.message, 'err'); } } }, p.actif ? 'Désactiver' : 'Réactiver'),
            h('button', { class: 'btn sec', onclick: async () => {
              if (!(await confirmer('Générer un nouveau QR code ?', 'L\'ancien QR code (et toutes les affiches déjà imprimées) cessera immédiatement de fonctionner. À utiliser seulement si le QR a été diffusé à des personnes non autorisées.', 'Générer un nouveau QR', true))) return;
              try { await window.Sync.majProjet(p.id, { code: hex(6) }); toast('Nouveau QR créé : réimprimez l\'affiche.', 'ok'); } catch (e) { toast(e.message, 'err'); }
            } }, 'Nouveau QR code'))))));
    });
    return racine;
  }
  function ajouterProjet(A) {
    const nom = h('input', { type: 'text', placeholder: 'Ex. Projet STATION DE POMPAGE' });
    modal('Nouveau projet', h('div', { class: 'champ' }, h('label', {}, 'Nom du projet'), nom), [{ t: 'Annuler', sec: true }, { t: 'Créer', fn: async () => {
      const n = nom.value.trim(); if (n.length < 3) { toast('Saisissez le nom du projet.', 'err'); return false; }
      let slug = slugDe(n); if (A.data.projets.some(p => p.slug === slug)) slug = (slug + '-' + hex(2)).slice(0, 40);
      try { await window.Sync.ajouterProjet(n, slug); toast('Projet créé : son QR code est prêt.', 'ok'); } catch (e) { toast('Impossible : ' + e.message, 'err'); return false; }
    } }]);
  }

  // ===================== RAPPORTS ET EXPORTS =====================
  function rapports(A) {
    const o = filtreActif(A), sel = K.filtrer(A.data.fiches, o);
    const lancer = async (fn, ok) => { try { const r = await fn(o); if (r) { toast(ok, 'ok'); window.vlr.ouvrirDossier(r.chemin); } } catch (e) { toast('Export impossible : ' + e.message, 'err'); } };
    const racine = h('div', {});
    racine.append(...entete('Rapports et exports', 'Choisissez le projet et la période, puis exportez.'), barreFiltres(A));
    racine.append(h('div', { class: 'grille2' },
      h('div', { class: 'carte' }, h('h2', {}, 'Export Excel'), h('p', {}, 'Classeur complet : synthèse, toutes les fiches, écarts et actions, bonnes pratiques, observations. Prêt pour vos tableaux croisés dynamiques.'),
        h('div', { class: 'petit' }, sel.length + ' fiche(s) dans la sélection'), h('div', { class: 'ligne-r' }, h('button', { class: 'btn', onclick: () => lancer(window.vlr.exporter.excel, 'Classeur Excel enregistré.') }, 'Exporter en Excel'))),
      h('div', { class: 'carte' }, h('h2', {}, 'Rapport de synthèse PDF'), h('p', {}, 'Rapport mis en page avec indicateurs, graphiques, comparaison des projets et actions en retard : à présenter à la direction.'),
        h('div', { class: 'ligne-r' }, h('button', { class: 'btn', onclick: () => lancer(window.vlr.exporter.pdfSynthese, 'Rapport PDF enregistré.') }, 'Générer le rapport PDF')))));
    racine.append(h('div', { class: 'carte petit' }, 'Pour une fiche en particulier (avec ses photos), ouvrez-la dans « Fiches » puis « Exporter en PDF ».'));
    return racine;
  }

  // ===================== RÉGLAGES =====================
  function reglages(A) {
    const c = A.cfg, racine = h('div', {});
    racine.append(...entete('Réglages', 'Version ' + c.version));
    const url = h('input', { type: 'text', value: c.formUrl, placeholder: 'https://votre-compte.github.io/vlr-hse/', style: 'width:100%' });
    racine.append(h('div', { class: 'carte', style: 'margin-bottom:12px' }, h('h2', {}, 'Formulaire en ligne'),
      h('div', { class: 'petit' }, 'Adresse du site où est publié le formulaire (celle que contiennent les QR codes).'), url,
      h('div', { class: 'ligne-r' }, h('button', { class: 'btn', onclick: async () => { A.cfg = await window.vlr.config.set({ formUrl: url.value }); toast('Adresse enregistrée.', 'ok'); } }, 'Enregistrer'))));
    const notif = h('input', { type: 'checkbox', checked: c.notifications, onchange: async e => { A.cfg = await window.vlr.config.set({ notifications: e.target.checked }); } });
    const auto = h('input', { type: 'checkbox', checked: c.autoStart, onchange: async e => { A.cfg = await window.vlr.config.set({ autoStart: e.target.checked }); toast(e.target.checked ? 'L\'application démarrera avec Windows (réduite près de l\'horloge).' : 'Démarrage automatique désactivé.', 'ok'); } });
    racine.append(h('div', { class: 'carte', style: 'margin-bottom:12px' }, h('h2', {}, 'Réception en temps réel'),
      h('p', {}, h('label', {}, notif, ' Afficher une notification Windows à chaque nouvelle VLR')),
      h('p', {}, h('label', {}, auto, ' Lancer VLR HSE au démarrage de Windows (recommandé : pour ne manquer aucune fiche, laissez l\'application ouverte ou réduite)')),
      h('div', { class: 'petit' }, 'Fermer la fenêtre réduit l\'application près de l\'horloge : la réception continue. « Quitter » dans le menu de l\'icône l\'arrête.')));
    racine.append(h('div', { class: 'carte', style: 'margin-bottom:12px' }, h('h2', {}, 'Sauvegarde de vos données'),
      h('p', { class: 'petit' }, 'Les fiches sont déjà conservées dans le cloud ET sur ce PC. Une sauvegarde quotidienne automatique dans un dossier de votre choix (disque externe, OneDrive…) ajoute une troisième copie.'),
      h('div', { class: 'lien' }, c.backupDir ? c.backupDir : 'Aucun dossier choisi'), c.derniereSauvegarde ? h('div', { class: 'petit' }, 'Dernière sauvegarde : ' + V.dateHeure(c.derniereSauvegarde)) : null,
      h('div', { class: 'ligne-r' },
        h('button', { class: 'btn sec', onclick: async () => { A.cfg = await window.vlr.config.dossierSauvegarde(); A.rendre(); } }, 'Choisir le dossier…'),
        h('button', { class: 'btn', disabled: !c.backupDir, onclick: async () => { const r = await window.vlr.sauvegarde(); if (r.ok) { toast('Sauvegarde effectuée (' + r.photosCopiees + ' nouvelle(s) photo(s)).', 'ok'); A.cfg = await window.vlr.config.get(); A.rendre(); } else toast(r.erreur, 'err'); } }, 'Sauvegarder maintenant'))));
    racine.append(h('div', { class: 'carte', style: 'margin-bottom:12px' }, h('h2', {}, 'Données sur ce PC'), h('div', { class: 'lien' }, c.dataDir),
      h('div', { class: 'ligne-r' }, h('button', { class: 'btn sec', onclick: () => window.vlr.ouvrirDossier(c.dataDir) }, 'Ouvrir le dossier'),
        h('button', { class: 'btn sec', onclick: async () => { if (await confirmer('Déplacer les données ?', 'Les données seront copiées dans le dossier choisi puis l\'application redémarrera.', 'Choisir le dossier')) await window.vlr.config.dossierDonnees(); } }, 'Déplacer…'),
        h('button', { class: 'btn sec', onclick: async () => { await window.Sync.toutResynchroniser(); toast('Resynchronisation terminée.', 'ok'); } }, 'Tout resynchroniser depuis le cloud'))));
    const m1 = h('input', { type: 'password', placeholder: 'Nouveau mot de passe (10 caractères minimum)' });
    racine.append(h('div', { class: 'carte', style: 'margin-bottom:12px' }, h('h2', {}, 'Compte administrateur'), h('div', { class: 'petit' }, 'Connecté : ' + (c.comptes || '')), m1,
      h('div', { class: 'ligne-r' },
        h('button', { class: 'btn', onclick: async () => { if (m1.value.length < 10) { toast('10 caractères minimum.', 'err'); return; } try { await window.Sync.changerMotDePasse(m1.value); await window.vlr.auth.set(c.comptes, m1.value); m1.value = ''; toast('Mot de passe modifié.', 'ok'); } catch (e) { toast(e.message, 'err'); } } }, 'Changer le mot de passe'),
        h('button', { class: 'btn sec', onclick: () => A.deconnecter() }, 'Se déconnecter'))));
    racine.append(h('div', { class: 'carte petit' }, 'Base cloud : ' + c.supabaseUrl));
    return racine;
  }

  window.Views = { dashboard, fiches, fiche, actions, projets, rapports, reglages, modifierAction, filtreActif };
})();
