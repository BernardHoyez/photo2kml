/**
 * kmz.js — Génération d'une archive KMZ (KML + photos embarquées) via JSZip.
 */
(function (global) {
  'use strict';

  function sanitizeFileName(name, usedNames) {
    let base = name.replace(/[^a-zA-Z0-9._-]/g, '_');
    if (!base) base = 'photo.jpg';
    let candidate = base;
    let i = 1;
    while (usedNames.has(candidate)) {
      const dot = base.lastIndexOf('.');
      candidate = dot > -1 ? `${base.slice(0, dot)}_${i}${base.slice(dot)}` : `${base}_${i}`;
      i++;
    }
    usedNames.add(candidate);
    return candidate;
  }

  /**
   * photos[i].blob doit être un Blob/File contenant les données JPEG d'origine
   * (ou une version redimensionnée) à embarquer dans l'archive.
   */
  async function buildKMZ(photos, options) {
    options = options || {};
    const docName = options.docName || 'photo2kml';

    if (typeof JSZip === 'undefined') {
      throw new Error('JSZip introuvable — vérifier que js/vendor/jszip/jszip.min.js est chargé.');
    }

    const zip = new JSZip();
    const filesFolder = zip.folder('files');
    const usedNames = new Set();
    const fileNameByPhotoId = {};

    for (const p of photos) {
      const fname = sanitizeFileName(p.name, usedNames);
      fileNameByPhotoId[p.id] = fname;
      const blob = p.blob || dataURLToBlob(p.thumbnailDataURL);
      filesFolder.file(fname, blob);
    }

    const kml = KMLBuilder.buildKML(photos, {
      docName: docName,
      imgSrcResolver: (p) => `files/${fileNameByPhotoId[p.id]}`,
    });

    zip.file('doc.kml', kml);

    return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  }

  function dataURLToBlob(dataURL) {
    const [header, b64] = dataURL.split(',');
    const mime = header.match(/data:(.*?);base64/)[1];
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  global.KMZBuilder = { buildKMZ, dataURLToBlob };
})(window);
