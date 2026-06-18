/**
 * app.js — Orchestrateur principal de photo2kml.
 */
(function () {
  'use strict';

  const state = {
    photos: [],      // photos géolocalisées exploitables
    nextId: 1,
  };

  // ---------- Utilitaires image / EXIF ----------

  function loadImageElement(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => resolve({ img, url });
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image illisible')); };
      img.src = url;
    });
  }

  function applyOrientationTransform(ctx, orientation, w, h) {
    switch (orientation) {
      case 2: ctx.transform(-1, 0, 0, 1, w, 0); break;
      case 3: ctx.transform(-1, 0, 0, -1, w, h); break;
      case 4: ctx.transform(1, 0, 0, -1, 0, h); break;
      case 5: ctx.transform(0, 1, 1, 0, 0, 0); break;
      case 6: ctx.transform(0, 1, -1, 0, h, 0); break;
      case 7: ctx.transform(0, -1, -1, 0, h, w); break;
      case 8: ctx.transform(0, -1, 1, 0, 0, w); break;
      default: break;
    }
  }

  async function createThumbnail(file, orientation, maxDim) {
    const { img, url } = await loadImageElement(file);
    try {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const drawW = Math.max(1, Math.round(img.width * scale));
      const drawH = Math.max(1, Math.round(img.height * scale));
      const swapped = orientation >= 5 && orientation <= 8;

      const canvas = document.createElement('canvas');
      canvas.width = swapped ? drawH : drawW;
      canvas.height = swapped ? drawW : drawH;
      const ctx = canvas.getContext('2d');
      applyOrientationTransform(ctx, orientation, drawW, drawH);
      ctx.drawImage(img, 0, 0, drawW, drawH);
      return canvas.toDataURL('image/jpeg', 0.82);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function isJPEG(file) {
    return /\.jpe?g$/i.test(file.name) || file.type === 'image/jpeg';
  }

  // ---------- Journal d'import ----------

  function logEntry(message, kind) {
    const log = document.getElementById('importLog');
    const li = document.createElement('li');
    li.className = `log-${kind || 'info'}`;
    li.textContent = message;
    log.prepend(li);
  }

  // ---------- Traitement d'un fichier ----------

  async function processFile(file, originURL) {
    if (!isJPEG(file)) {
      logEntry(`${file.name} — ignoré (pas un JPEG)`, 'warn');
      return;
    }
    let exif;
    try {
      exif = await ExifGPS.read(file);
    } catch (e) {
      exif = null;
    }
    if (!exif) {
      logEntry(`${file.name} — aucune donnée GPS trouvée`, 'warn');
      return;
    }
    let thumb;
    try {
      thumb = await createThumbnail(file, exif.orientation || 1, 320);
    } catch (e) {
      logEntry(`${file.name} — image illisible, ignorée`, 'error');
      return;
    }

    const photo = {
      id: state.nextId++,
      name: file.name,
      lat: exif.lat,
      lon: exif.lon,
      alt: exif.alt,
      datetime: exif.datetime,
      orientation: exif.orientation || 1,
      thumbnailDataURL: thumb,
      blob: file,
      sourceURL: originURL || null,
    };
    state.photos.push(photo);
    logEntry(`${file.name} — géolocalisée ✓`, 'ok');
  }

  async function processFileList(fileList) {
    const files = Array.from(fileList);
    setBusy(true, `Analyse de ${files.length} fichier(s)…`);
    for (const f of files) {
      await processFile(f);
    }
    setBusy(false);
    refreshUI();
  }

  function filenameFromURL(url) {
    try {
      const u = new URL(url);
      const parts = u.pathname.split('/').filter(Boolean);
      return decodeURIComponent(parts[parts.length - 1] || 'photo.jpg');
    } catch (e) {
      return 'photo.jpg';
    }
  }

  async function loadFromURLs(urls) {
    setBusy(true, `Téléchargement de ${urls.length} URL(s)…`);
    for (const rawUrl of urls) {
      const url = rawUrl.trim();
      if (!url) continue;
      try {
        const resp = await fetch(url, { mode: 'cors' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const blob = await resp.blob();
        const name = filenameFromURL(url);
        const file = new File([blob], name, { type: blob.type || 'image/jpeg' });
        await processFile(file, url);
      } catch (e) {
        logEntry(`${url} — échec (CORS non autorisé par le serveur, ou URL invalide)`, 'error');
      }
    }
    setBusy(false);
    refreshUI();
  }

  // ---------- UI ----------

  function setBusy(busy, message) {
    const banner = document.getElementById('busyBanner');
    if (busy) {
      banner.textContent = message || 'Traitement en cours…';
      banner.hidden = false;
    } else {
      banner.hidden = true;
    }
  }

  function refreshUI() {
    const count = state.photos.length;
    document.getElementById('photoCount').textContent =
      count === 0 ? 'Aucune photo géolocalisée chargée' :
      count === 1 ? '1 photo géolocalisée' :
      `${count} photos géolocalisées`;

    const hasPhotos = count > 0;
    document.getElementById('downloadKML').disabled = !hasPhotos;
    document.getElementById('downloadGPX').disabled = !hasPhotos;
    document.getElementById('downloadKMZ').disabled = !hasPhotos;
    document.getElementById('resetBtn').disabled = !hasPhotos;

    PhotoMap.setPhotos(state.photos);
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function baseFilename() {
    const v = document.getElementById('exportName').value.trim();
    return v || 'photo2kml_export';
  }

  function exportKML() {
    const kml = KMLBuilder.buildKML(state.photos, {
      docName: baseFilename(),
      imgSrcResolver: (p) => p.sourceURL || p.thumbnailDataURL,
    });
    const blob = new Blob([kml], { type: 'application/vnd.google-earth.kml+xml' });
    triggerDownload(blob, `${baseFilename()}.kml`);
  }

  function exportGPX() {
    const gpx = GPXBuilder.buildGPX(state.photos, {
      linkResolver: (p) => p.sourceURL || p.thumbnailDataURL,
    });
    const blob = new Blob([gpx], { type: 'application/gpx+xml' });
    triggerDownload(blob, `${baseFilename()}.gpx`);
  }

  async function exportKMZ() {
    setBusy(true, 'Construction du fichier KMZ…');
    try {
      const blob = await KMZBuilder.buildKMZ(state.photos, { docName: baseFilename() });
      triggerDownload(blob, `${baseFilename()}.kmz`);
    } catch (e) {
      logEntry(`Erreur lors de la génération du KMZ : ${e.message}`, 'error');
    } finally {
      setBusy(false);
    }
  }

  function resetAll() {
    state.photos = [];
    document.getElementById('importLog').innerHTML = '';
    refreshUI();
  }

  // ---------- Initialisation ----------

  document.addEventListener('DOMContentLoaded', () => {
    PhotoMap.init('map');

    document.getElementById('fileInput').addEventListener('change', (e) => {
      processFileList(e.target.files);
      e.target.value = '';
    });

    document.getElementById('folderInput').addEventListener('change', (e) => {
      processFileList(e.target.files);
      e.target.value = '';
    });

    document.getElementById('loadUrlsBtn').addEventListener('click', () => {
      const text = document.getElementById('urlInput').value;
      const urls = text.split('\n').map((s) => s.trim()).filter(Boolean);
      if (!urls.length) return;
      loadFromURLs(urls);
    });

    document.getElementById('downloadKML').addEventListener('click', exportKML);
    document.getElementById('downloadGPX').addEventListener('click', exportGPX);
    document.getElementById('downloadKMZ').addEventListener('click', exportKMZ);
    document.getElementById('resetBtn').addEventListener('click', resetAll);

    refreshUI();

    // Enregistrement du Service Worker (mode hors-ligne + brise-cache)
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('Service worker non enregistré :', err);
      });
    }
  });
})();
