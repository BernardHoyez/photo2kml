/**
 * gpx.js — Génération d'un document GPX (waypoints) à partir des photos géolocalisées.
 */
(function (global) {
  'use strict';

  function escapeXML(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function exifDateToISO(d) {
    if (!d) return null;
    const m = String(d).match(/^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/);
    if (!m) return null;
    return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
  }

  function buildGPX(photos, options) {
    options = options || {};
    const creator = options.creator || 'photo2kml';
    const linkResolver = options.linkResolver || function (p) { return p.thumbnailDataURL; };

    const waypoints = photos.map((p) => {
      const iso = exifDateToISO(p.datetime);
      const ele = (typeof p.alt === 'number') ? `\n    <ele>${p.alt.toFixed(1)}</ele>` : '';
      const time = iso ? `\n    <time>${iso}</time>` : '';
      const link = linkResolver(p);
      return `  <wpt lat="${p.lat}" lon="${p.lon}">${ele}${time}
    <name>${escapeXML(p.name)}</name>
    <desc>${escapeXML('Photo géolocalisée — ' + p.name)}</desc>
    <link href="${link}">
      <text>Vignette</text>
    </link>
  </wpt>`;
    }).join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="${escapeXML(creator)}" xmlns="http://www.topografix.com/GPX/1/1"
     xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
     xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd">
${waypoints}
</gpx>`;
  }

  global.GPXBuilder = { buildGPX, exifDateToISO, escapeXML };
})(window);
