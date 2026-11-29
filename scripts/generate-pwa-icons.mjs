import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// CRC32 lookup table for valid PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function generatePngIcon(size, isMaskable = false) {
  const rawData = Buffer.alloc(size * (size * 4 + 1));

  // Lightning bolt polygon in normalized [0..512] coordinates
  const scale = isMaskable ? 0.78 : 0.92;
  const transform = (pt) => [
    256 + (pt[0] - 256) * scale,
    256 + (pt[1] - 256) * scale,
  ];
  const boltPoly = [
    [286, 92],
    [152, 276],
    [244, 276],
    [224, 420],
    [358, 236],
    [266, 236],
  ].map(transform);

  const cornerRadius = isMaskable ? 0 : size * 0.21;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    rawData[rowStart] = 0; // filter type 0

    const ny = (y / size) * 512;
    const tGrad = (y / size) * 0.65;

    for (let x = 0; x < size; x++) {
      const pxOffset = rowStart + 1 + x * 4;
      const nx = (x / size) * 512;
      const sGrad = (x / size) * 0.35 + tGrad;

      // Rounded rect mask for non-maskable icons
      let alpha = 255;
      if (!isMaskable && cornerRadius > 0) {
        const dx = Math.max(cornerRadius - x, 0, x - (size - 1 - cornerRadius));
        const dy = Math.max(cornerRadius - y, 0, y - (size - 1 - cornerRadius));
        const dist = Math.hypot(dx, dy);
        if (dist > cornerRadius + 0.8) {
          alpha = 0;
        } else if (dist > cornerRadius - 0.8) {
          alpha = Math.round(255 * (1 - (dist - (cornerRadius - 0.8)) / 1.6));
        }
      }

      if (alpha === 0) {
        rawData[pxOffset] = 0;
        rawData[pxOffset + 1] = 0;
        rawData[pxOffset + 2] = 0;
        rawData[pxOffset + 3] = 0;
        continue;
      }

      // Background gradient: Emerald (#059669) -> Teal (#0d9488) -> Sky (#0284c7)
      let r = Math.round(5 * (1 - sGrad) + 2 * sGrad);
      let g = Math.round(150 * (1 - sGrad) + 132 * sGrad);
      let b = Math.round(105 * (1 - sGrad) + 199 * sGrad);

      // Subtle inner ring
      const distCenter = Math.hypot(nx - 256, ny - 256);
      const ringRadius = 178 * scale;
      if (Math.abs(distCenter - ringRadius) < 6) {
        r = Math.min(255, r + 32);
        g = Math.min(255, g + 38);
        b = Math.min(255, b + 35);
      }

      // Check lightning bolt emblem
      if (pointInPolygon(nx, ny, boltPoly)) {
        // Golden amber gradient (#fde047 -> #f59e0b)
        const bt = Math.min(1, Math.max(0, (ny - 90) / 330));
        r = Math.round(254 * (1 - bt) + 245 * bt);
        g = Math.round(240 * (1 - bt) + 158 * bt);
        b = Math.round(138 * (1 - bt) + 11 * bt);
      }

      rawData[pxOffset] = r;
      rawData[pxOffset + 1] = g;
      rawData[pxOffset + 2] = b;
      rawData[pxOffset + 3] = alpha;
    }
  }

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth 8
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(rawData, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const publicDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(publicDir, { recursive: true });

fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), generatePngIcon(180, false));
fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), generatePngIcon(192, false));
fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), generatePngIcon(512, false));
fs.writeFileSync(path.join(publicDir, 'pwa-maskable-512x512.png'), generatePngIcon(512, true));

console.log('Generated PWA PNG icons in public/');
