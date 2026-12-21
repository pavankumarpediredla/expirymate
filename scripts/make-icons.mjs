// Generates the PWA PNG icons (192 and 512) from the same design as icon.svg.
// Usage: bun scripts/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

function crc32(buf) {
  let c, table = [];
  for (let n = 0; n < 256; n++) {
    c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
function encodePng(size, rgba) {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

// Returns [r,g,b,a] at normalized point (x,y) in 0..1
function sample(x, y) {
  const cx = x - 0.5, cy = y - 0.5;

  // rounded square mask, radius 0.22
  const R = 0.22, bx = Math.abs(cx), by = Math.abs(cy);
  const qx = Math.max(bx - (0.5 - R), 0), qy = Math.max(by - (0.5 - R), 0);
  if (Math.hypot(qx, qy) > R) return [0, 0, 0, 0];

  // background diagonal gradient
  const t = Math.min(1, Math.max(0, (x + y) / 2));
  let col = mix(hex('#16222e'), hex('#070a0e'), t);

  // ring
  const dist = Math.hypot(cx, cy);
  const ringR = 0.293, ringW = 0.0215;
  if (Math.abs(dist - ringR) <= ringW) {
    let ang = Math.atan2(cy, cx) + Math.PI / 2; // 0 at top, clockwise
    if (ang < 0) ang += Math.PI * 2;
    const frac = ang / (Math.PI * 2);
    col = frac <= 0.7 ? hex('#2dd4a8') : mix(col, hex('#ffffff'), 0.08);
  }

  // capsule, rotated -45 degrees
  const ang = -Math.PI / 4;
  const u = cx * Math.cos(ang) + cy * Math.sin(ang);
  const v = -cx * Math.sin(ang) + cy * Math.cos(ang);
  const L = 0.215, T = 0.117;
  const du = Math.max(Math.abs(u) - (L - T), 0);
  if (Math.hypot(du, v) <= T) {
    const g = Math.min(1, Math.max(0, (u + L) / (2 * L)));
    let pill = mix(hex('#4ff0c6'), hex('#18a889'), g);
    if (u > 0) pill = mix(pill, hex('#0b0f14'), 0.55);
    col = pill;
  }

  // center dot
  if (Math.hypot(cx, cy) <= 0.023) col = hex('#eafff9');

  return [col[0], col[1], col[2], 255];
}

function render(size) {
  const buf = Buffer.alloc(size * size * 4);
  const S = 2; // 2x2 supersampling
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const p = sample((x + (sx + 0.5) / S) / size, (y + (sy + 0.5) / S) / size);
          const al = p[3] / 255;
          r += p[0] * al; g += p[1] * al; b += p[2] * al; a += al;
        }
      }
      const n = S * S;
      const alpha = a / n;
      const i = (y * size + x) * 4;
      buf[i] = alpha ? Math.round(r / a) : 0;
      buf[i + 1] = alpha ? Math.round(g / a) : 0;
      buf[i + 2] = alpha ? Math.round(b / a) : 0;
      buf[i + 3] = Math.round(alpha * 255);
    }
  }
  return encodePng(size, buf);
}

for (const size of [192, 512]) {
  const png = render(size);
  writeFileSync(new URL(`../icon-${size}.png`, import.meta.url), png);
  console.log(`icon-${size}.png`, png.length, 'bytes');
}
