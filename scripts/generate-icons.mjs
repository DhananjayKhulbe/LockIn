#!/usr/bin/env node
/**
 * Generates the PWA icon set without pulling in an image library.
 * Shapes are drawn as signed distance fields and rasterised with 3x3 supersampling,
 * then encoded as 8-bit RGBA PNGs using zlib (part of Node core).
 *
 * Run with: npm run icons
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '../public/icons');

const CANVAS = [0x0d, 0x11, 0x17];
const BORDER = [0x30, 0x36, 0x3d];
const ACCENT = [0x3f, 0xb9, 0x50];

const SAMPLES = 3;

function sdRoundedRect(px, py, halfW, halfH, r) {
  const qx = Math.abs(px) - halfW + r;
  const qy = Math.abs(py) - halfH + r;
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
}

function sdRing(px, py, radius, thickness) {
  return Math.abs(Math.hypot(px, py) - radius) - thickness / 2;
}

function sdSegment(px, py, ax, ay, bx, by, radius) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = Math.min(1, Math.max(0, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h) - radius;
}

function angleDeg(px, py) {
  return (Math.atan2(py, px) * 180) / Math.PI;
}

function angularDistance(a, b) {
  let d = Math.abs(a - b) % 360;
  if (d > 180) d = 360 - d;
  return d;
}

/** Returns the colour of the icon at normalised coordinates (-1..1), or null for transparent. */
function sample(x, y, { maskable }) {
  const scale = maskable ? 0.62 : 1;
  const bx = x / scale;
  const by = y / scale;

  // Check mark sweeping out of the ring's gap.
  const check =
    Math.min(
      sdSegment(bx, by, -0.34, 0.06, -0.08, 0.32, 0.1),
      sdSegment(bx, by, -0.08, 0.32, 0.56, -0.5, 0.1),
    ) < 0;
  if (check) return ACCENT;

  // Open activity ring (gap in the upper right where the check exits).
  const ring = sdRing(bx, by, 0.72, 0.15) < 0;
  if (ring && angularDistance(angleDeg(bx, by), -48) > 30) return ACCENT;

  if (maskable) return CANVAS;

  // Rounded app tile with a hairline border.
  const tile = sdRoundedRect(x, y, 0.97, 0.97, 0.42);
  if (tile < 0) return tile > -0.02 ? BORDER : CANVAS;
  return null;
}

function render(size, options) {
  const pixels = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let hits = 0;
      for (let sy = 0; sy < SAMPLES; sy += 1) {
        for (let sx = 0; sx < SAMPLES; sx += 1) {
          const x = ((px + (sx + 0.5) / SAMPLES) / size) * 2 - 1;
          const y = ((py + (sy + 0.5) / SAMPLES) / size) * 2 - 1;
          const colour = sample(x, y, options);
          if (colour) {
            r += colour[0];
            g += colour[1];
            b += colour[2];
            hits += 1;
          }
        }
      }
      const total = SAMPLES * SAMPLES;
      const offset = (py * size + px) * 4;
      if (hits === 0) continue;
      // Pre-multiplied average over covered samples keeps edges clean.
      pixels[offset] = Math.round(r / hits);
      pixels[offset + 1] = Math.round(g / hits);
      pixels[offset + 2] = Math.round(b / hits);
      pixels[offset + 3] = Math.round((hits / total) * 255);
    }
  }
  return pixels;
}

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

function encodePng(size, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // colour type: RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0; // no filter
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function write(name, size, options) {
  const png = encodePng(size, render(size, options));
  writeFileSync(resolve(outDir, name), png);
  console.log(`${name} (${size}x${size}, ${(png.length / 1024).toFixed(1)} kB)`);
}

mkdirSync(outDir, { recursive: true });
write('icon-192.png', 192, { maskable: false });
write('icon-512.png', 512, { maskable: false });
write('maskable-512.png', 512, { maskable: true });
write('apple-touch-icon.png', 180, { maskable: true });
