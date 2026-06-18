# photo2kml

Application web progressive (PWA) qui transforme un ensemble de photos JPEG
géolocalisées en fichier **KML**, **GPX** ou **KMZ**, directement importable
dans Google Earth, avec une carte **Leaflet** de vérification (fond OSM ou
IGN Plan V2).

Démo prévue : **https://BernardHoyez.github.io/photo2kml**

## Fonctionnalités

- Import de photos JPEG géolocalisées (tag EXIF GPS) :
  - fichiers individuels ou multiples,
  - dossier complet (navigateurs basés sur Chromium : Chrome, Edge — l'attribut
    `webkitdirectory` n'est pas supporté par Firefox ni Safari),
  - URLs web (le serveur distant doit autoriser le chargement cross-origin, CORS).
- Lecture EXIF entièrement côté client (aucun envoi de photo à un serveur),
  avec un parseur minimaliste maison (`js/exif-gps.js`), sans dépendance externe.
- Génération de fichiers :
  - **KML** — vignette intégrée en base64 dans la pop-up (ou URL distante si la
    photo provient du Web), icône "appareil photo" standard Google Earth ;
  - **GPX** 1.1 — waypoints avec altitude, horodatage et lien vers la vignette ;
  - **KMZ** — archive contenant le `doc.kml` et les photos d'origine dans
    `files/`, pour un paquet entièrement autonome.
- Carte de vérification Leaflet : fond **OpenStreetMap** ou **IGN Plan V2**
  (service Géoplateforme `data.geopf.fr`, sans clé d'API), marqueurs
  "photo" avec pop-up vignette, date et coordonnées.
- PWA installable, avec Service Worker "brise-cache" : fonctionne hors-ligne
  après un premier chargement, et force le renouvellement du cache à chaque
  nouvelle version (voir `sw.js`, constante `VERSION`).
- Leaflet et JSZip sont **vendorisés** localement (`js/vendor/`) : aucune
  dépendance à un CDN externe au moment de l'exécution.

## Structure du projet

```
photo2kml/
├── index.html
├── manifest.webmanifest
├── sw.js
├── .nojekyll
├── css/
│   └── style.css
├── js/
│   ├── app.js            orchestrateur principal (UI, import, export)
│   ├── exif-gps.js        lecteur EXIF/GPS maison
│   ├── kml.js              générateur KML
│   ├── gpx.js              générateur GPX
│   ├── kmz.js              générateur KMZ (via JSZip)
│   ├── map.js               carte Leaflet
│   └── vendor/
│       ├── leaflet/        Leaflet 1.9.4 (JS + CSS + images des marqueurs)
│       └── jszip/           JSZip 3.10.1
└── icons/
    ├── icon192.png         icône PWA 192×192 (placeholder à remplacer)
    └── icon512.png         icône PWA 512×512 (placeholder à remplacer)
```

## Déploiement sur GitHub Pages

1. Créer un dépôt nommé **`photo2kml`** sur le compte `BernardHoyez`.
2. Placer l'intégralité du contenu de ce dossier à la racine du dépôt
   (le fichier `index.html` doit être à la racine, pas dans un sous-dossier).
3. Pousser sur la branche `main`.
4. Dans **Settings → Pages**, choisir la branche `main` et le dossier `/ (root)`.
5. L'application sera servie à l'adresse :
   `https://BernardHoyez.github.io/photo2kml/`

Comme tous les chemins du projet (`./css/...`, `./js/...`, `start_url` du
manifeste, enregistrement du Service Worker) sont **relatifs**, le projet
fonctionne aussi bien à la racine d'un domaine que sous un sous-chemin comme
`/photo2kml/`, sans modification.

## Remplacer les icônes

`icons/icon192.png` et `icons/icon512.png` sont des images de substitution
(placeholder). Remplacez-les par vos propres visuels carrés aux mêmes
dimensions exactes (192×192 et 512×512 px), fond plein conseillé (pas de
transparence) pour un bon rendu en icône d'écran d'accueil.

## Limites connues

- Le sélecteur de **dossier** (`webkitdirectory`) ne fonctionne que sur les
  navigateurs basés sur Chromium ; sur Firefox/Safari, utilisez la sélection
  multiple de fichiers.
- Le chargement d'images **depuis le Web** dépend entièrement de la politique
  CORS du serveur distant : si celui-ci ne renvoie pas d'en-tête
  `Access-Control-Allow-Origin` adapté, le navigateur bloque la requête (le
  journal d'import l'indique).
- L'horodatage EXIF (`DateTimeOriginal`) ne précise pas le fuseau horaire ;
  il est repris tel quel dans le KML/GPX, sans conversion.
- Pour les photos chargées en local (pas via URL), la vignette intégrée au
  KML/GPX est une image redimensionnée (encodée en base64), afin de garder
  des fichiers KML/GPX légers. Le fichier KMZ, lui, embarque la photo
  d'origine en taille réelle.

## Confidentialité

Tout le traitement (lecture EXIF, génération de vignettes, construction des
fichiers KML/GPX/KMZ) se fait **dans le navigateur**. Aucune photo n'est
envoyée à un serveur, à l'exception des URLs explicitement saisies dans le
champ "Depuis le Web", qui sont récupérées directement par le navigateur.
