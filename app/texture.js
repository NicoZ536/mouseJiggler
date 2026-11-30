/*
 * Textur-Erzeugung: eine nahtlos kachelbare Fläche (Tile) in Geräte-Pixeln.
 * Optische Maussensoren brauchen feine, kontrastreiche, nicht repetitive Strukturen –
 * deshalb zufallsbasiert und in voller Display-Auflösung, ohne Glättung.
 */
(function (root) {
  'use strict';

  const TILE_CSS = 256; // Kachelgröße in CSS-px (wird auf Geräte-Pixel hochgerechnet)
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const gray = (v) => `rgb(${v},${v},${v})`;

  /**
   * opts: { pattern: 'noise'|'dots'|'gravel'|'grid', size: 1…6 (CSS-px),
   *         brightness: 0…100, contrast: 0…100 }
   */
  function buildTile(opts, dpr) {
    const cell = Math.max(1, Math.round(opts.size * dpr));
    // Kachel = Vielfaches von 3 Zellen → Raster und Gitter schließen nahtlos an
    const n = Math.ceil((TILE_CSS * dpr) / (cell * 3)) * cell * 3;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = n;
    const ctx = canvas.getContext('2d');

    // Helligkeit = Mittelwert, Kontrast = Abstand zwischen dunkel und hell
    const mid = (opts.brightness / 100) * 255;
    const span = (opts.contrast / 100) * 255;
    const lo = clamp(mid - span / 2), hi = clamp(mid + span / 2);

    // Zeichnet eine Form auch an den gegenüberliegenden Kanten → nahtloses Tiling
    function wrapped(x, y, r, draw) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const px = x + dx * n, py = y + dy * n;
          if (px + r >= 0 && px - r <= n && py + r >= 0 && py - r <= n) draw(px, py);
        }
      }
    }

    switch (opts.pattern) {
      case 'dots': {
        ctx.fillStyle = gray(hi);
        ctx.fillRect(0, 0, n, n);
        ctx.fillStyle = gray(lo);
        const count = Math.round((n * n) / (cell * cell * 5));
        for (let i = 0; i < count; i++) {
          const r = cell * (0.35 + Math.random() * 0.4);
          wrapped(Math.random() * n, Math.random() * n, r, (x, y) => {
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
          });
        }
        break;
      }
      case 'gravel': {
        ctx.fillStyle = gray(Math.round((lo + hi) / 2));
        ctx.fillRect(0, 0, n, n);
        const count = Math.round((n * n) / (cell * cell * 2.5));
        for (let i = 0; i < count; i++) {
          const r = cell * (0.5 + Math.random() * 1.2);
          const q = Math.random();
          // überwiegend Schwarz/Weiß, etwas Grau für ein körniges Bild
          ctx.fillStyle = gray(q < 0.42 ? lo : q < 0.84 ? hi : clamp(lo + (hi - lo) * Math.random()));
          const corners = 5 + ((Math.random() * 3) | 0);
          const rot = Math.random() * Math.PI * 2;
          const radii = Array.from({ length: corners }, () => r * (0.6 + Math.random() * 0.4));
          wrapped(Math.random() * n, Math.random() * n, r, (x, y) => {
            ctx.beginPath();
            for (let k = 0; k < corners; k++) {
              const a = rot + (k / corners) * Math.PI * 2;
              ctx.lineTo(x + Math.cos(a) * radii[k], y + Math.sin(a) * radii[k]);
            }
            ctx.closePath();
            ctx.fill();
          });
        }
        break;
      }
      case 'grid': {
        ctx.fillStyle = gray(hi);
        ctx.fillRect(0, 0, n, n);
        ctx.fillStyle = gray(lo);
        for (let p = 0; p < n; p += cell * 3) {
          ctx.fillRect(p, 0, cell, n);
          ctx.fillRect(0, p, n, cell);
        }
        break;
      }
      default: { // 'noise': binäres Zufallsrauschen in Zellen der Strukturgröße
        const cells = n / cell;
        const values = new Uint8Array(cells * cells);
        for (let i = 0; i < values.length; i++) values[i] = Math.random() < 0.5 ? lo : hi;
        const img = ctx.createImageData(n, n);
        const d = img.data;
        for (let y = 0, o = 0; y < n; y++) {
          const row = ((y / cell) | 0) * cells;
          for (let x = 0; x < n; x++, o += 4) {
            const v = values[row + ((x / cell) | 0)];
            d[o] = d[o + 1] = d[o + 2] = v;
            d[o + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);
      }
    }
    return canvas;
  }

  // Füllt die Zielfläche mit der Kachel, verschoben um (offX, offY) Geräte-Pixel
  function drawTiled(ctx, tile, offX, offY, w, h) {
    const t = tile.width;
    const ox = ((Math.round(offX) % t) + t) % t;
    const oy = ((Math.round(offY) % t) + t) % t;
    for (let y = oy - t; y < h; y += t) {
      for (let x = ox - t; x < w; x += t) ctx.drawImage(tile, x, y);
    }
  }

  root.Texture = { buildTile, drawTiled };
})(window);
