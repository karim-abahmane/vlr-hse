# VLR HSE – EUROHINCA MAROC
## Guide de mise en service (pas à pas)

**Ce que vous obtenez** : les visiteurs scannent le QR code du projet, remplissent la fiche VLR sur leur téléphone (sans application, sans compte) et l'envoient. Votre application Windows la reçoit **automatiquement, en temps réel**, avec une notification, les observations, les constats et les photos. Tout est centralisé dans une base cloud, copié sur votre PC, et exportable en Excel et PDF.

```
Téléphone (QR code)  →  Formulaire web  →  Base cloud (Supabase)  →  Application Windows (votre PC)
   sans installation      GitHub Pages        temps réel, sécurisée      notification, tableau de bord, exports
```

**Ce qu'il vous faut** : une adresse e-mail (pour le compte administrateur) et deux comptes gratuits : **Supabase** et **GitHub**. Comptez environ 45 minutes la première fois. Si vous préférez, Claude peut faire les étapes 1 à 6 à votre place dans votre navigateur : il suffit de lui indiquer que vous êtes connecté à Supabase et à GitHub.

---

### Étape 1 – Créer la base cloud (Supabase) · 10 min
1. Allez sur **supabase.com**, créez un compte gratuit, puis **New project**.
2. Nom : `vlr-hse-eurohinca`. Choisissez un **mot de passe de base de données** (conservez-le), la région **Europe (Paris ou Irlande)**, le plan **Free**. Cliquez sur **Create new project** et attendez environ 2 minutes.

### Étape 2 – Créer les tables et la sécurité · 5 min
1. Dans le dossier du projet, ouvrez `supabase/schema.sql` avec le Bloc-notes.
2. **Tout en bas**, remplacez `votre.adresse@exemple.com` par **votre adresse e-mail administrateur**. Enregistrez.
3. Dans Supabase : menu **SQL Editor** → **New query** → collez tout le contenu du fichier → **Run**. Le message « Success » doit apparaître. Les deux projets (NEW SEA WATER INTAKE et DESSALEMENT CASABLANCA) sont créés automatiquement.

### Étape 3 – Créer votre compte administrateur · 2 min
1. Menu **Authentication** → **Users** → **Add user** → **Create new user**.
2. Saisissez **la même adresse e-mail que celle de l'étape 2**, choisissez un mot de passe solide (10 caractères minimum) et cochez **Auto Confirm User**.
3. (Recommandé) Dans **Authentication**, désactivez l'option qui autorise les nouvelles inscriptions (« Allow new users to sign up »). Même sans cela, seule l'adresse inscrite dans le script peut lire les données.

### Étape 4 – Relever l'adresse et la clé de la base · 2 min
Menu **Project Settings** → **API** (ou « API Keys ») : notez
- **Project URL** (ressemble à `https://abcdefgh.supabase.co`) ;
- la **clé publique** : « publishable key » (commence par `sb_publishable_`) ou « anon public key ». *Ne copiez jamais la clé « secret » ou « service_role ».*

### Étape 5 – Renseigner le formulaire · 3 min
Ouvrez `docs/config.js` avec le Bloc-notes et remplacez les deux valeurs par celles de l'étape 4. Enregistrez.

### Étape 6 – Publier le formulaire en ligne (GitHub Pages) · 10 min
1. Créez un compte sur **github.com**, puis **New repository** : nom `vlr-hse`, visibilité **Public** (nécessaire pour l'hébergement gratuit ; le dépôt ne contient aucun secret : la clé publique n'est pas un secret), **Create repository**.
2. **uploading an existing file** : glissez-déposez **tout le contenu** du dossier `vlr-hse` (y compris les dossiers `docs`, `desktop`, `shared`, `supabase`, `.github`) puis **Commit changes**.
   *Si le dossier `.github` n'apparaît pas :* **Add file → Create new file**, nom `.github/workflows/construire-application-windows.yml`, collez le contenu du fichier du même nom.
3. **Settings → Pages** → Source : **Deploy from a branch** → Branch : `main`, dossier **/docs** → **Save**.
4. Après 1 à 2 minutes, l'adresse du formulaire s'affiche : `https://VOTRE-COMPTE.github.io/vlr-hse/`. **Notez-la.**

*Variante sans GitHub pour le formulaire uniquement : glissez le dossier `docs` sur app.netlify.com/drop.*

### Étape 7 – Construire l'application Windows · 10 min (sans rien installer sur votre PC)
1. Sur GitHub, onglet **Actions** → acceptez d'activer les workflows → **Construire l'application Windows (VLR HSE)** → **Run workflow**.
2. Attendez 5 à 10 minutes (pastille verte). Ouvrez l'exécution terminée → section **Artifacts** → téléchargez **VLR-HSE-EUROHINCA-Installateur-Windows** → décompressez.
3. Double-cliquez sur le fichier `.exe`. Windows peut afficher « Windows a protégé votre ordinateur » (le programme n'est pas signé numériquement) : **Informations complémentaires → Exécuter quand même**. L'installation ne demande pas de droits administrateur.

### Étape 8 – Premier démarrage · 5 min
1. Lancez **VLR HSE EUROHINCA**. Saisissez l'adresse Supabase et la clé publique (étape 4), l'adresse du formulaire (étape 6), puis votre e-mail et mot de passe administrateur.
2. **Réglages** :
   - cochez **Lancer VLR HSE au démarrage de Windows** et laissez les notifications actives ;
   - **Sauvegarde** : choisissez un dossier (disque externe ou OneDrive) : une sauvegarde est faite chaque jour.
3. Fermer la fenêtre **réduit** l'application près de l'horloge : la réception continue. Pour l'arrêter : clic droit sur l'icône → Quitter.

### Étape 9 – Imprimer les QR codes · 2 min
Menu **Projets et QR** : pour chaque projet, **Imprimer l'affiche (PDF)** (affiche A4 avec logo, QR code et consignes en français, anglais et espagnol). Affichez-la à l'entrée du chantier et sur les zones de travail.

### Étape 10 – Essai complet · 5 min
1. Scannez le QR avec un téléphone, remplissez une fiche avec une photo, envoyez.
2. Dans les secondes qui suivent : notification Windows, la fiche apparaît dans **Fiches** avec ses photos, le **tableau de bord** se met à jour.
3. Testez aussi un envoi **sans réseau** : la fiche part toute seule au retour du réseau.
4. Masquez les fiches d'essai (bouton **Masquer la fiche**) avant la diffusion.

---

## Bon à savoir
- **Temps réel** : l'application doit être ouverte ou réduite. Si le PC est éteint, les fiches attendent dans le cloud et sont reçues au prochain démarrage : rien n'est perdu.
- **Plan gratuit Supabase** (conditions vérifiées sur supabase.com/pricing) : 500 Mo de base, **1 Go de photos** (environ 2 000 photos), et **mise en pause après 1 semaine sans aucune activité** (l'application qui tourne compte comme activité ; si le projet est mis en pause, bouton **Resume project** dans Supabase). **Pas de sauvegarde automatique côté cloud** : c'est pourquoi l'application garde une copie complète sur votre PC et fait une sauvegarde quotidienne.
- **Si l'espace photos approche 1 Go** : passage au plan Pro de Supabase (environ 25 $ par mois) ou demande d'une fonction de nettoyage à Claude.
- **Visiteurs sans compte** : ils indiquent seulement leur nom, qui n'est pas vérifié. Si un QR est diffusé hors du chantier, utilisez **Projets et QR → Nouveau QR code** (l'ancien cesse de fonctionner aussitôt) ou **Désactiver**, et **Masquer** les fiches douteuses.
- **Risque critique** : la fiche ne remplace jamais l'intervention immédiate sur place.
- **Mot de passe administrateur** : Réglages → Changer le mot de passe. Seule une empreinte non réversible du mot de passe est conservée sur ce PC, pour permettre l'ouverture de l'application hors ligne.
- **Un seul PC administrateur** par défaut. Pour un second poste : installez l'application et connectez-vous avec le même compte (les données sont dans le cloud).
- **Mises à jour** : modifiez les fichiers sur GitHub ; relancez « Construire l'application Windows » et réinstallez le nouvel `.exe` par-dessus (vos données sont conservées).
