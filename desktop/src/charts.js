/* VLR HSE – graphiques en SVG (chaînes de caractères). Utilisé à l'écran et dans les rapports PDF. Tout texte est échappé. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VLR_CHARTS = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const BLEU = '#002856', VERT = '#1f8f4e', VERT2 = '#7bb840', ORANGE = '#f0a020', ROUGE = '#d64545', GRIS = '#9aa5b1';
  const couleurScore = v => v === null || v === undefined ? GRIS : v >= 0.9 ? VERT : v >= 0.75 ? VERT2 : v >= 0.6 ? ORANGE : ROUGE;
  const COUL_NIVEAU = { 'Excellent': VERT, 'Satisfaisant': VERT2, 'À améliorer': ORANGE, 'Insuffisant': ROUGE };
  const COUL_RISQUE = { critique: ROUGE, eleve: ORANGE, moyen: '#e6c619', faible: VERT2 };
  const pct = v => v === null || v === undefined ? '–' : Math.round(v * 100) + ' %';

  // Barres horizontales : items = [{ label, value, texte?, couleur? }], max = valeur de la barre pleine
  function barresH(items, o) {
    o = o || {};
    const W = o.largeur || 460, L = o.gauche || 150, H = 26, max = o.max || Math.max(1, ...items.map(i => i.value || 0));
    const h = items.length * H + 6;
    const lignes = items.map((it, i) => {
      const y = i * H + 4, w = Math.max(0, (W - L - 60) * Math.min(1, (it.value || 0) / max));
      return '<text x="0" y="' + (y + 15) + '" font-size="12" fill="#243b53">' + esc(String(it.label).slice(0, o.maxCar || 34)) + '</text>' +
        '<rect x="' + L + '" y="' + y + '" width="' + (W - L - 60) + '" height="18" rx="4" fill="#eef2f7"/>' +
        '<rect x="' + L + '" y="' + y + '" width="' + w.toFixed(1) + '" height="18" rx="4" fill="' + (it.couleur || BLEU) + '"/>' +
        '<text x="' + (W - 54) + '" y="' + (y + 14) + '" font-size="12" font-weight="700" fill="#102a43">' + esc(it.texte !== undefined ? it.texte : it.value) + '</text>';
    }).join('');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + h + '" width="100%" role="img">' + lignes + '</svg>';
  }

  // Évolution mensuelle : colonnes = nombre de VLR, ligne = score moyen
  function evolution(parMois, o) {
    o = o || {};
    const W = o.largeur || 520, H = o.hauteur || 200, mg = { g: 34, d: 34, h: 18, b: 34 };
    if (!parMois.length) return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' 60"><text x="10" y="35" font-size="13" fill="#627d98">Aucune donnée sur la période.</text></svg>';
    const n = parMois.length, iw = W - mg.g - mg.d, ih = H - mg.h - mg.b, max = Math.max(1, ...parMois.map(m => m.n));
    const bw = Math.min(46, iw / n * 0.6);
    let s = '';
    for (let k = 0; k <= 4; k++) {
      const y = mg.h + ih - ih * k / 4;
      s += '<line x1="' + mg.g + '" x2="' + (W - mg.d) + '" y1="' + y + '" y2="' + y + '" stroke="#e4e9f0"/>' +
        '<text x="' + (mg.g - 5) + '" y="' + (y + 4) + '" font-size="10" text-anchor="end" fill="#627d98">' + Math.round(max * k / 4) + '</text>' +
        '<text x="' + (W - mg.d + 5) + '" y="' + (y + 4) + '" font-size="10" fill="#627d98">' + (k * 25) + '%</text>';
    }
    const pts = [];
    parMois.forEach((m, i) => {
      const cx = mg.g + iw * (i + 0.5) / n, bh = ih * m.n / max;
      s += '<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + (mg.h + ih - bh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="3" fill="#9db8d8"/>' +
        '<text x="' + cx.toFixed(1) + '" y="' + (mg.h + ih - bh - 4).toFixed(1) + '" font-size="10" text-anchor="middle" fill="#334e68">' + m.n + '</text>' +
        '<text x="' + cx.toFixed(1) + '" y="' + (H - 14) + '" font-size="10" text-anchor="middle" fill="#334e68">' + esc(m.mois.slice(5) + '/' + m.mois.slice(2, 4)) + '</text>';
      if (m.score !== null && m.score !== undefined) pts.push([cx, mg.h + ih - ih * m.score, m.score]);
    });
    if (pts.length) {
      s += '<polyline fill="none" stroke="' + BLEU + '" stroke-width="2.5" points="' + pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ') + '"/>';
      pts.forEach(p => { s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="4" fill="' + couleurScore(p[2]) + '" stroke="#fff" stroke-width="1.5"/>'; });
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img">' + s + '</svg>';
  }

  // Anneau : items = [{ label, value, couleur }]
  function anneau(items, o) {
    o = o || {};
    const tot = items.reduce((t, i) => t + (i.value || 0), 0), R = 54, r = 34, cx = 64, cy = 64;
    if (!tot) return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 60"><text x="10" y="35" font-size="13" fill="#627d98">Aucune donnée sur la période.</text></svg>';
    let a0 = -Math.PI / 2, s = '';
    items.filter(i => i.value > 0).forEach(i => {
      const a1 = a0 + 2 * Math.PI * i.value / tot, grand = (a1 - a0) > Math.PI ? 1 : 0;
      if (i.value === tot) s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + ((R + r) / 2) + '" fill="none" stroke="' + i.couleur + '" stroke-width="' + (R - r) + '"/>';
      else s += '<path d="M' + (cx + R * Math.cos(a0)).toFixed(2) + ' ' + (cy + R * Math.sin(a0)).toFixed(2) + ' A' + R + ' ' + R + ' 0 ' + grand + ' 1 ' + (cx + R * Math.cos(a1)).toFixed(2) + ' ' + (cy + R * Math.sin(a1)).toFixed(2) +
        ' L' + (cx + r * Math.cos(a1)).toFixed(2) + ' ' + (cy + r * Math.sin(a1)).toFixed(2) + ' A' + r + ' ' + r + ' 0 ' + grand + ' 0 ' + (cx + r * Math.cos(a0)).toFixed(2) + ' ' + (cy + r * Math.sin(a0)).toFixed(2) + ' Z" fill="' + i.couleur + '"/>';
      a0 = a1;
    });
    s += '<text x="' + cx + '" y="' + (cy + 6) + '" text-anchor="middle" font-size="20" font-weight="700" fill="#102a43">' + tot + '</text>';
    const leg = items.map((i, k) => '<rect x="140" y="' + (14 + k * 24) + '" width="12" height="12" rx="3" fill="' + i.couleur + '"/><text x="160" y="' + (24 + k * 24) + '" font-size="12" fill="#243b53">' + esc(i.label) + ' : <tspan font-weight="700">' + i.value + '</tspan></text>').join('');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 ' + Math.max(130, 20 + items.length * 24) + '" width="100%" role="img">' + s + leg + '</svg>';
  }

  return { esc, pct, couleurScore, COUL_NIVEAU, COUL_RISQUE, barresH, evolution, anneau, COULEURS: { BLEU, VERT, VERT2, ORANGE, ROUGE, GRIS } };
});
