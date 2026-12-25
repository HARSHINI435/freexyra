/* Renders a photo-like test image with an corner-style watermark, saves as JPG,
   and smoke-tests module imports. */
import { writeFileSync } from 'node:fs';

const W = 1200, H = 800;
const canvas = { width: W, height: H };

// Simple JPEG via canvas isn't available in node without extra deps.
// Instead emit a valid PNG using zlib.
import zlib from 'node:zlib';

function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
  }
  let c = 0xFFFFFFFF;
  for (const b of buf) c = table[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 3)] = 0;
  for (let x = 0; x < W; x++) {
    const o = y * (1 + W * 3) + 1 + x * 3;
    // sky gradient + sun + ground band to give inpainting texture to reconstruct
    const skyT = Math.min(1, y / (H * 0.65));
    raw[o] = Math.round(250 - 60 * skyT + 30 * (x % 50 < 4 ? 1 : 0));
    raw[o + 1] = Math.round(215 - 100 * skyT + 20 * (y % 40 < 3 ? 1 : 0));
    raw[o + 2] = Math.round(160 - 90 * skyT);
    if (y > H * 0.65) {
      const g = (y - H * 0.65) / (H * 0.35);
      raw[o] = Math.round(96 + 60 * g + 25 * ((x + y) % 30 < 5 ? 1 : 0));
      raw[o + 1] = Math.round(140 - 70 * g);
      raw[o + 2] = Math.round(74 + 30 * g);
    }
    // sun
    const dx = x - W * 0.78, dy = y - H * 0.22;
    if (dx * dx + dy * dy < 90 * 90) { raw[o] = 255; raw[o + 1] = 240; raw[o + 2] = 210; }
  }
}
// corner-style watermark text box bottom-right
function rect(x0, y0, w, h, r, g, b) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    const o = y * (1 + W * 3) + 1 + x * 3;
    raw[o] = r; raw[o + 1] = g; raw[o + 2] = b;
  }
}
rect(W - 190, H - 70, 170, 44, 255, 255, 255);
rect(W - 182, H - 62, 60, 8, 178, 31, 53);
rect(W - 182, H - 46, 120, 8, 48, 35, 38);
rect(W - 182, H - 30, 90, 8, 48, 35, 38);

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw)),
  chunk('IEND', Buffer.alloc(0)),
]);
writeFileSync('test-assets/test-photo.png', png);
console.log('wrote test-assets/test-photo.png', png.length, 'bytes');
