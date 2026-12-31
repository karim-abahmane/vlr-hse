/* Passerelle sécurisée entre l'interface et le processus principal : seules ces fonctions sont exposées. */
'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const inv = (c) => (...a) => ipcRenderer.invoke(c, ...a);
contextBridge.exposeInMainWorld('vlr', {
  config: { get: inv('config:get'), set: inv('config:set'), dossierSauvegarde: inv('config:dossierSauvegarde'), dossierDonnees: inv('config:dossierDonnees') },
  sauvegarde: inv('backup:now'),
  store: {
    tout: inv('store:tout'), projets: inv('store:projets'), fiches: inv('store:fiches'), patchFiche: inv('store:patchFiche'),
    actions: inv('store:actions'), modifierAction: inv('store:modifierAction'), propres: inv('store:propres'), meta: inv('store:meta')
  },
  photo: { save: inv('photo:save'), has: inv('photo:has'), url: inv('photo:url') },
  badge: inv('badge'), notifier: inv('notif'),
  auth: { set: inv('auth:set'), check: inv('auth:check') },
  ouvrirDossier: inv('shell:dossier'),
  qr: inv('qr:data'),
  exporter: { excel: inv('export:excel'), pdfSynthese: inv('export:pdfSynthese'), pdfFiche: inv('export:pdfFiche'), affiche: inv('export:affiche') },
  onNav: cb => ipcRenderer.on('nav', (_e, d) => cb(d))
});
