/**
 * kml.js — Génération d'un document KML à partir des photos géolocalisées.
 */
(function (global) {
  'use strict';

  const CAMERA_ICON = 'http://maps.google.com/mapfiles/kml/shapes/camera.png';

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
    // "YYYY:MM:DD HH:MM:SS" -> "YYYY-MM-DDTHH:MM:SS"
    const m = String(d).match(/^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/);
    if (!m) return null;
    return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
  }

  /**
   * Construit l'élément <description> en HTML pour la pop-up Google Earth.
   * imgSrc : URL distante, ou data: URI (vignette intégrée), ou chemin relatif (KMZ).
   */
  function buildDescription(photo, imgSrc) {
    const iso = exifDateToISO(photo.datetime);
    const lines = [];
    lines.push(`<img src="${imgSrc}" width="320"/><br/>`);
    if (iso) lines.push(`Date : ${escapeXML(iso.replace('T', ' '))}<br/>`);
    lines.push(`Latitude : ${photo.lat.toFixed(6)}<br/>`);
    lines.push(`Longitude : ${photo.lon.toFixed(6)}<br/>`);
    if (typeof photo.alt === 'number') lines.push(`Altitude : ${photo.alt.toFixed(1)} m<br/>`);
    return lines.join('\n      ');
  }

  /**
   * options.imgSrcResolver(photo) -> chaîne à utiliser comme src de l'image
   * (permet de réutiliser ce module pour le KML autonome ET pour le KMZ,
   * où les chemins d'image diffèrent).
   */
  function buildKML(photos, options) {
    options = options || {};
    const docName = options.docName || 'photo2kml';
    const imgSrcResolver = options.imgSrcResolver || function (p) { return p.thumbnailDataURL; };

    const placemarks = photos.map((p) => {
      const iso = exifDateToISO(p.datetime);
      const altitude = (typeof p.alt === 'number') ? p.alt.toFixed(1) : '0';
      const imgSrc = imgSrcResolver(p);
      const desc = buildDescription(p, imgSrc);
      const timestamp = iso ? `\n      <TimeStamp><when>${iso}</when></TimeStamp>` : '';
      return `    <Placemark>
      <name>${escapeXML(p.name)}</name>
      <styleUrl>#photoIcon</styleUrl>${timestamp}
      <description><![CDATA[
      ${desc}
      ]]></description>
      <Point>
        <altitudeMode>${typeof p.alt === 'number' ? 'absolute' : 'clampToGround'}</altitudeMode>
        <coordinates>${p.lon},${p.lat},${altitude}</coordinates>
      </Point>
    </Placemark>`;
    }).join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escapeXML(docName)}</name>
    <Style id="photoIcon">
      <IconStyle>
        <scale>1.1</scale>
        <Icon><href>${CAMERA_ICON}</href></Icon>
      </IconStyle>
      <BalloonStyle>
        <text><![CDATA[$[description]]]></text>
      </BalloonStyle>
    </Style>
${placemarks}
  </Document>
</kml>`;
  }

  global.KMLBuilder = { buildKML, exifDateToISO, escapeXML, CAMERA_ICON };
})(window);
