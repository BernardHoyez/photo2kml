/**
 * map.js — Carte Leaflet de vérification : fond OSM ou IGN Plan V2,
 * marqueurs "photo" avec pop-up vignette.
 */
(function (global) {
  'use strict';

  let map = null;
  let markersLayer = null;

  function exifDateToReadable(d) {
    if (!d) return null;
    const m = String(d).match(/^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/);
    if (!m) return null;
    return `${m[3]}/${m[2]}/${m[1]} à ${m[4]}:${m[5]}`;
  }

  function photoDivIcon() {
    return L.divIcon({
      className: 'photo-marker',
      html: '<span class="photo-marker-pin"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M9 3 7.17 5H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.17L15 3H9zm3 14a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9z"/></svg></span>',
      iconSize: [30, 38],
      iconAnchor: [15, 36],
      popupAnchor: [0, -32],
    });
  }

  function buildPopupHTML(photo) {
    const date = exifDateToReadable(photo.datetime);
    const alt = (typeof photo.alt === 'number') ? `${photo.alt.toFixed(0)} m` : '—';
    return `
      <div class="popup-photo">
        <img src="${photo.thumbnailDataURL}" alt="${escapeHTML(photo.name)}" />
        <div class="popup-photo-meta">
          <strong>${escapeHTML(photo.name)}</strong>
          ${date ? `<span>${date}</span>` : ''}
          <span>Lat ${photo.lat.toFixed(5)} · Lon ${photo.lon.toFixed(5)}</span>
          <span>Altitude : ${alt}</span>
        </div>
      </div>`;
  }

  function escapeHTML(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function init(containerId) {
    map = L.map(containerId, { zoomControl: true });
    map.setView([46.6, 2.4], 6); // centre France par défaut

    const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    });

    const ignPlanV2 = L.tileLayer(
      'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0' +
      '&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image/png' +
      '&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
      {
        maxZoom: 19,
        maxNativeZoom: 19,
        attribution: 'Plan IGN V2 — © IGN/Géoplateforme',
      }
    );

    osm.addTo(map);
    L.control.layers({ 'OpenStreetMap': osm, 'IGN Plan V2': ignPlanV2 }, {}, { collapsed: false }).addTo(map);

    markersLayer = L.layerGroup().addTo(map);
    return map;
  }

  function setPhotos(photos) {
    if (!map) return;
    markersLayer.clearLayers();
    if (!photos.length) return;

    const bounds = [];
    photos.forEach((p) => {
      const marker = L.marker([p.lat, p.lon], { icon: photoDivIcon() });
      marker.bindPopup(buildPopupHTML(p), { maxWidth: 260 });
      marker.addTo(markersLayer);
      bounds.push([p.lat, p.lon]);
    });

    if (bounds.length === 1) {
      map.setView(bounds[0], 14);
    } else {
      map.fitBounds(bounds, { padding: [40, 40] });
    }
  }

  function invalidateSize() {
    if (map) map.invalidateSize();
  }

  global.PhotoMap = { init, setPhotos, invalidateSize };
})(window);
