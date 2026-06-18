/**
 * exif-gps.js
 * Lecteur EXIF minimaliste, dédié à l'extraction des données de géolocalisation
 * (GPS), de la date de prise de vue et de l'orientation, directement depuis les
 * octets binaires d'un JPEG. Aucune librairie externe n'est nécessaire.
 *
 * Usage :
 *   const info = await ExifGPS.read(file); // file = File ou Blob
 *   // info = { lat, lon, alt, datetime, orientation } ou null si pas de GPS
 */
(function (global) {
  'use strict';

  const TYPE_SIZES = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

  function readString(view, offset, length) {
    let s = '';
    for (let i = 0; i < length; i++) {
      const c = view.getUint8(offset + i);
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    return s;
  }

  function readValue(view, type, count, valueOffset, little, tiffStart) {
    const size = (TYPE_SIZES[type] || 1) * count;
    const dataOffset = size <= 4 ? valueOffset : tiffStart + view.getUint32(valueOffset, little);

    if (type === 2) { // ASCII
      return readString(view, dataOffset, count);
    }
    if (type === 5 || type === 10) { // RATIONAL / SRATIONAL
      const out = [];
      for (let i = 0; i < count; i++) {
        const num = type === 5
          ? view.getUint32(dataOffset + i * 8, little)
          : view.getInt32(dataOffset + i * 8, little);
        const den = type === 5
          ? view.getUint32(dataOffset + i * 8 + 4, little)
          : view.getInt32(dataOffset + i * 8 + 4, little);
        out.push(den === 0 ? 0 : num / den);
      }
      return count === 1 ? out[0] : out;
    }
    if (type === 3) { // SHORT
      const out = [];
      for (let i = 0; i < count; i++) out.push(view.getUint16(dataOffset + i * 2, little));
      return count === 1 ? out[0] : out;
    }
    if (type === 4) { // LONG
      const out = [];
      for (let i = 0; i < count; i++) out.push(view.getUint32(dataOffset + i * 4, little));
      return count === 1 ? out[0] : out;
    }
    if (type === 1 || type === 7) { // BYTE / UNDEFINED
      const out = [];
      for (let i = 0; i < count; i++) out.push(view.getUint8(dataOffset + i));
      return count === 1 ? out[0] : out;
    }
    return null;
  }

  function readIFD(view, ifdOffset, tiffStart, little) {
    const entries = {};
    const entryCount = view.getUint16(ifdOffset, little);
    for (let i = 0; i < entryCount; i++) {
      const entryOffset = ifdOffset + 2 + i * 12;
      const tag = view.getUint16(entryOffset, little);
      const type = view.getUint16(entryOffset + 2, little);
      const count = view.getUint32(entryOffset + 4, little);
      const valueOffset = entryOffset + 8;
      try {
        entries[tag] = readValue(view, type, count, valueOffset, little, tiffStart);
      } catch (e) {
        // tag illisible : on l'ignore plutôt que de faire échouer tout le parsing
      }
    }
    const nextIFDOffset = view.getUint32(ifdOffset + 2 + entryCount * 12, little);
    return { entries, nextIFDOffset };
  }

  function dmsToDecimal(dms, ref) {
    if (!Array.isArray(dms) || dms.length < 3) return null;
    const decimal = dms[0] + dms[1] / 60 + dms[2] / 3600;
    return (ref === 'S' || ref === 'W') ? -decimal : decimal;
  }

  function parseExifBuffer(buffer) {
    const view = new DataView(buffer);
    if (view.getUint16(0, false) !== 0xFFD8) return null; // pas un JPEG

    let offset = 2;
    let exifOffset = null;

    while (offset < view.byteLength - 4) {
      const marker = view.getUint16(offset, false);
      if (marker === 0xFFE1) {
        // APP1 - potentiellement EXIF
        const segLength = view.getUint16(offset + 2, false);
        const headerStr = readString(view, offset + 4, 6);
        if (headerStr === 'Exif\0\0' || headerStr.indexOf('Exif') === 0) {
          exifOffset = offset + 4 + 6;
          break;
        }
        offset += 2 + segLength;
      } else if ((marker & 0xFF00) !== 0xFF00) {
        break; // plus de marqueurs valides
      } else if (marker === 0xFFD9 || marker === 0xFFDA) {
        break; // fin d'image / début des données de scan
      } else {
        const segLength = view.getUint16(offset + 2, false);
        offset += 2 + segLength;
      }
    }

    if (exifOffset === null) return null;

    const tiffStart = exifOffset;
    const byteOrder = readString(view, tiffStart, 2);
    const little = byteOrder === 'II';
    const firstIFDOffset = view.getUint32(tiffStart + 4, little);

    const { entries: ifd0 } = readIFD(view, tiffStart + firstIFDOffset, tiffStart, little);

    const result = { lat: null, lon: null, alt: null, datetime: null, orientation: 1 };

    if (ifd0[0x0112]) result.orientation = ifd0[0x0112];
    if (ifd0[0x0132]) result.datetime = ifd0[0x0132];

    // Exif SubIFD (0x8769) -> DateTimeOriginal (0x9003)
    if (ifd0[0x8769]) {
      try {
        const { entries: exifIFD } = readIFD(view, tiffStart + ifd0[0x8769], tiffStart, little);
        if (exifIFD[0x9003]) result.datetime = exifIFD[0x9003];
        else if (exifIFD[0x9004]) result.datetime = exifIFD[0x9004];
      } catch (e) { /* ignore */ }
    }

    // GPS IFD (0x8825)
    if (ifd0[0x8825]) {
      try {
        const { entries: gps } = readIFD(view, tiffStart + ifd0[0x8825], tiffStart, little);
        const latRef = gps[0x0001];
        const lat = gps[0x0002];
        const lonRef = gps[0x0003];
        const lon = gps[0x0004];
        const altRef = gps[0x0005];
        const alt = gps[0x0006];

        if (lat && lon) {
          result.lat = dmsToDecimal(lat, latRef);
          result.lon = dmsToDecimal(lon, lonRef);
        }
        if (typeof alt === 'number') {
          result.alt = (altRef === 1) ? -alt : alt;
        }
      } catch (e) { /* pas de GPS exploitable */ }
    }

    if (result.lat === null || result.lon === null) return null;
    return result;
  }

  function read(file) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = function (e) {
        try {
          resolve(parseExifBuffer(e.target.result));
        } catch (err) {
          resolve(null);
        }
      };
      reader.onerror = function () { resolve(null); };
      // EXIF se trouve toujours dans les premiers Ko du fichier
      reader.readAsArrayBuffer(file.slice(0, 256 * 1024));
    });
  }

  global.ExifGPS = { read, parseExifBuffer };
})(window);
