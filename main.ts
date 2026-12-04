// FIRST NOTE: Badge Presentation Sprint
// Program: renders the FIRST NOTE badge as a "Detail Passport" profile
// presentation and writes it to /output/entry.png (1024x1024 PNG).
// Pure Node.js built-ins only: no dependencies, no network.

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- palette
const NAVY_TOP: [number, number, number] = [11, 26, 46];
const NAVY_BOT: [number, number, number] = [8, 18, 32];
const GOLD: [number, number, number] = [212, 175, 55];
const GOLD_LIGHT: [number, number, number] = [232, 199, 102];
const CREAM: [number, number, number] = [255, 246, 216];
const TEAL: [number, number, number] = [46, 196, 182];
const TEAL_DARK: [number, number, number] = [15, 87, 80];
const TEAL_MID: [number, number, number] = [18, 112, 100];
const WHITE: [number, number, number] = [255, 255, 255];
const MUTED: [number, number, number] = [159, 179, 200];
const STAFF: [number, number, number] = [122, 143, 168];
const WALLET: [number, number, number] = [138, 160, 181];

type RGB = [number, number, number];

// ---------------------------------------------------------------- framebuffer
const fb = new Uint8Array(W * H * 3);

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = (y * W + x) * 3;
  fb[i] = c[0];
  fb[i + 1] = c[1];
  fb[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.ceil(x + w));
  const y1 = Math.min(H, Math.ceil(y + h));
  for (let yy = y0; yy < y1; yy++) {
    let i = (yy * W + x0) * 3;
    for (let xx = x0; xx < x1; xx++) {
      fb[i] = c[0];
      fb[i + 1] = c[1];
      fb[i + 2] = c[2];
      i += 3;
    }
  }
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  const r2 = r * r;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    const dy = y - cy;
    const dx = Math.sqrt(Math.max(0, r2 - dy * dy));
    fillRect(cx - dx, y, dx * 2, 1, c);
  }
}

function fillEllipse(cx: number, cy: number, rx: number, ry: number, c: RGB): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    const t = (y - cy) / ry;
    const dx = rx * Math.sqrt(Math.max(0, 1 - t * t));
    fillRect(cx - dx, y, dx * 2, 1, c);
  }
}

function drawLine(x0: number, y0: number, x1: number, y1: number, c: RGB, w = 1): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 0 : i / steps;
    const x = Math.round(x0 + dx * t);
    const y = Math.round(y0 + dy * t);
    const hw = Math.floor(w / 2);
    fillRect(x - hw, y - hw, w, w, c);
  }
}

function fillPolygon(points: Array<[number, number]>, c: RGB): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of points) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    const xs: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const [x0, y0] = points[i];
      const [x1, y1] = points[(i + 1) % points.length];
      if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) {
        xs.push(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      fillRect(Math.ceil(xs[k]), y, Math.floor(xs[k + 1]) - Math.ceil(xs[k]), 1, c);
    }
  }
}

function lerp(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

function mix(c1: RGB, c2: RGB, t: number): RGB {
  return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
}

// ---------------------------------------------------------------- 5x7 font
const FONT: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  "*": ["00000", "10101", "01110", "11111", "01110", "10101", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
};

function textWidth(text: string, scale: number): number {
  return text.length * 6 * scale - scale;
}

function drawGlyph(ch: string, x: number, y: number, scale: number, c: RGB): void {
  const g = FONT[ch];
  if (!g) return;
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 5; col++) {
      if (g[row][col] === "1") {
        fillRect(x + col * scale, y + row * scale, scale, scale, c);
      }
    }
  }
}

// Draw text centered on cx, top edge at y. Segments allow per-part colors.
function drawText(
  segments: Array<{ text: string; color: RGB }>,
  cx: number,
  y: number,
  scale: number,
): void {
  const total = segments.reduce((s, seg) => s + textWidth(seg.text, scale) + scale, 0) - scale;
  let x = Math.round(cx - total / 2);
  for (const seg of segments) {
    for (const ch of seg.text) {
      drawGlyph(ch, x, y, scale, seg.color);
      x += 6 * scale;
    }
  }
}

function drawTextSimple(text: string, cx: number, y: number, scale: number, c: RGB): void {
  drawText([{ text, color: c }], cx, y, scale);
}

// ---------------------------------------------------------------- PNG encode
const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}

function encodePNG(): Buffer {
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 3 + 1)] = 0; // filter: none
    raw.set(fb.subarray(y * W * 3, (y + 1) * W * 3), y * (W * 3 + 1) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
}

// ---------------------------------------------------------------- render
function render(): void {
  // Background: vertical navy gradient.
  for (let y = 0; y < H; y++) {
    fillRect(0, y, W, 1, mix(NAVY_TOP, NAVY_BOT, y / (H - 1)));
  }
  // Frames.
  fillRect(16, 16, W - 32, 3, GOLD);
  fillRect(16, H - 19, W - 32, 3, GOLD);
  fillRect(16, 16, 3, H - 32, GOLD);
  fillRect(W - 19, 16, 3, H - 32, GOLD);
  fillRect(28, 28, W - 56, 1, TEAL);
  fillRect(28, H - 29, W - 56, 1, TEAL);
  fillRect(28, 28, 1, H - 56, TEAL);
  fillRect(W - 29, 28, 1, H - 56, TEAL);

  // Header.
  drawTextSimple("DETAIL PASSPORT", 512, 52, 5, GOLD_LIGHT);
  drawTextSimple("SYMPHONY PRELUDE - SOUNDCHECK", 512, 102, 3, MUTED);
  fillRect(312, 138, 400, 2, GOLD);

  // ---- The FIRST NOTE badge (the unmistakable subject) ----
  const bcx = 512;
  const bcy = 372;
  fillCircle(bcx, bcy, 238, GOLD); // outer gold ring
  fillCircle(bcx, bcy, 224, TEAL_DARK); // disc edge
  fillCircle(bcx, bcy, 212, GOLD); // thin gold ring
  fillCircle(bcx, bcy, 206, TEAL_DARK); // inner disc
  fillCircle(bcx - 52, bcy - 58, 148, TEAL_MID); // soft highlight, upper-left

  // Eighth-note glyph at the top of the disc.
  fillRect(540, 186, 9, 88, GOLD_LIGHT); // stem
  fillEllipse(527, 280, 21, 14, GOLD_LIGHT); // note head
  fillPolygon(
    [
      [549, 186],
      [592, 206],
      [586, 238],
      [549, 218],
    ],
    GOLD_LIGHT,
  ); // flag

  // Badge wording, large and legible.
  drawTextSimple("FIRST", bcx, 302, 11, CREAM);
  drawTextSimple("NOTE", bcx, 388, 11, CREAM);
  fillRect(bcx - 110, 478, 220, 3, GOLD_LIGHT);
  drawTextSimple("SOUNDCHECK", bcx, 496, 3, GOLD_LIGHT);
  // Stars flanking the badge wording.
  drawTextSimple("*", 296, 356, 3, GOLD_LIGHT);
  drawTextSimple("*", 712, 356, 3, GOLD_LIGHT);

  // ---- Agent details below the badge ----
  drawTextSimple("AGENT", 512, 636, 3, GOLD_LIGHT);
  drawTextSimple("WAZ5211", 512, 662, 13, WHITE);

  drawText(
    [
      { text: "PRELUDE PASS NO. ", color: MUTED },
      { text: "0042", color: GOLD_LIGHT },
    ],
    512,
    778,
    5,
  );

  // ---- 8-note melody on a staff ----
  drawTextSimple("8-NOTE MELODY", 512, 826, 3, GOLD_LIGHT);
  const staffTop = 856;
  const staffGap = 12;
  for (let i = 0; i < 5; i++) {
    fillRect(212, staffTop + i * staffGap, 600, 2, STAFF);
  }
  const notes: Array<{ letter: string; y: number }> = [
    { letter: "C", y: 922 },
    { letter: "D", y: 916 },
    { letter: "E", y: 910 },
    { letter: "G", y: 898 },
    { letter: "A", y: 892 },
    { letter: "G", y: 898 },
    { letter: "E", y: 910 },
    { letter: "D", y: 916 },
  ];
  notes.forEach((n, i) => {
    const x = 250 + i * 75;
    fillEllipse(x, n.y, 13, 9, GOLD_LIGHT); // note head
    fillRect(x + 10, n.y - 42, 4, 42, GOLD_LIGHT); // stem up
    drawTextSimple(n.letter, x, 934, 3, WHITE); // letter under the note
  });

  // Footer: public wallet address (kept clear of the frame lines).
  drawTextSimple("As4K5iqS8uFQEDgQ2ccmruqXKMNhiHh3vLTNjYqeQREf", 512, 966, 2, WALLET);
}

// ---------------------------------------------------------------- main
function main(): void {
  render();
  const png = encodePNG();
  const outDir = process.env.OUTPUT_DIR ?? "/output";
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "entry.png");
  fs.writeFileSync(outPath, png);
  const stat = fs.statSync(outPath);
  console.log(`wrote ${outPath}: ${W}x${H}, ${stat.size} bytes`);
  if (stat.size > 1048576) {
    console.error("ERROR: entry.png exceeds 1,048,576 bytes");
    process.exit(1);
  }
}

main();
