import { renderPainting } from '../../design-system/painting';

// Scene coordinates are native painting pixels. Ink uses a full backdrop,
// sky and ember use small inpainted patches, and astra uses the poster alone.

type Brush = CanvasRenderingContext2D;

const { sin, cos, abs, max, min, PI } = Math;
const clamp = (x: number) => max(0, min(1, x));

export type AmbientTheme = 'ink' | 'sky' | 'ember' | 'astra';

function readToken(styles: CSSStyleDeclaration, name: string): string {
  return styles.getPropertyValue(name).trim();
}

function surface(width: number, height: number): Brush {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d')!;
}

function pivot(ctx: Brush, x: number, y: number, angle: number) {
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.translate(-x, -y);
}

interface CutoutOptions {
  low?: number;
  span?: number;
  clipPath?: string;
  patch?: boolean;
}

/**
 * Extract a real painted entity cleanly from `(image, backdrop)` inside `(x, y, w, h)`
 * by comparing RGB deltas against the seamless backdrop plate, using a 3×3 local max
 * to keep dark/bright interior cores pinhole-free with crisp anti-aliased edges.
 */
function extractCutout(
  image: HTMLCanvasElement,
  backdrop: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: CutoutOptions = {},
): HTMLCanvasElement {
  const low = opts.low ?? 14;
  const span = opts.span ?? 20;

  const orig = surface(w, h);
  orig.drawImage(image, x, y, w, h, 0, 0, w, h);
  const bg = surface(w, h);
  bg.drawImage(backdrop, opts.patch ? 0 : x, opts.patch ? 0 : y, w, h, 0, 0, w, h);

  const oImg = orig.getImageData(0, 0, w, h);
  const bImg = bg.getImageData(0, 0, w, h);
  const oData = oImg.data;
  const bData = bImg.data;

  const raw = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < oData.length; i += 4, p++) {
    const dr = abs(oData[i]! - bData[i]!);
    const dg = abs(oData[i + 1]! - bData[i + 1]!);
    const db = abs(oData[i + 2]! - bData[i + 2]!);
    raw[p] = dr > dg ? (dr > db ? dr : db) : (dg > db ? dg : db);
  }

  for (let ly = 0; ly < h; ly++) {
    const rowOff = ly * w;
    for (let lx = 0; lx < w; lx++) {
      const p = rowOff + lx;
      let m = raw[p]!;
      if (m < low + span) {
        const y0 = ly > 0 ? ly - 1 : 0;
        const y1 = ly < h - 1 ? ly + 1 : h - 1;
        const x0 = lx > 0 ? lx - 1 : 0;
        const x1 = lx < w - 1 ? lx + 1 : w - 1;
        for (let ny = y0; ny <= y1; ny++) {
          const nRow = ny * w;
          for (let nx = x0; nx <= x1; nx++) {
            const v = raw[nRow + nx]!;
            if (v > m) m = v;
          }
        }
      }
      const idx = p * 4;
      const alpha = clamp((m - low) / span);
      oData[idx + 3] = Math.round(oData[idx + 3]! * alpha);
    }
  }
  orig.putImageData(oImg, 0, 0);

  if (opts.clipPath) {
    const clipped = surface(w, h);
    clipped.translate(-x, -y);
    clipped.clip(new Path2D(opts.clipPath));
    clipped.translate(x, y);
    clipped.drawImage(orig.canvas, 0, 0);
    return clipped.canvas;
  }

  return orig.canvas;
}

/** Articulated two-joint wing-beat birds (shoulder + wrist + glide cycle). */
function makeArticulatedFlock(
  color: string,
  opts: {
    count: number;
    xStart: number;
    xSpan: number;
    yBase: number;
    yRise: number;
    speedDiv: number;
    scale: number;
    maxAlpha: number;
  },
) {
  const bodyShape = new Path2D('M-8 -2.4 L-1.8 -0.9 Q1.8 -2.5 4.4 -0.9 L7 0 L4.4 0.9 Q2.4 2.5 -1.8 0.9 L-7 3.2 L-4.4 0 Z');
  return (ctx: Brush, time: number) => {
    ctx.save();
    ctx.fillStyle = color;
    for (let i = 0; i < opts.count; i++) {
      const phase = i * 2.35;
      const far = i >= Math.ceil(opts.count / 2);
      const progress = (time / opts.speedDiv + (far ? 0.56 : 0.1) + (i % 5) * 0.068 + 0.02 * sin(phase)) % 1;
      const x = opts.xStart + progress * opts.xSpan;
      const y = opts.yBase + 24 * sin(phase) - opts.yRise * progress + 18 * sin(progress * 4.8 - 0.8) + 5 * sin(time * 1.5 + phase);
      const size = opts.scale * ((far ? 0.62 : 0.96) + 0.14 * cos(phase));
      const beats = clamp(1.55 * sin(time * 1.75 + phase) + 0.68);
      const stroke = time * (10.5 + i * 0.35) + phase;
      const wrist = beats * cos(stroke);
      const tips = beats * cos(stroke - 0.7);
      const fade = clamp(min(progress, 1 - progress) * 5.5);

      ctx.save();
      ctx.translate(x, y + wrist * 1.25);
      ctx.rotate(-0.14 + 0.15 * sin(time * 1.3 + phase));
      ctx.scale(size, size);
      ctx.globalAlpha = (far ? opts.maxAlpha * 0.66 : opts.maxAlpha) * fade;
      ctx.fill(bodyShape);
      for (const side of [-1, 1]) {
        const elbow = side * 4.6 + wrist * 2.8;
        const tip = side * (9.4 - 3.4 * abs(tips)) + tips * 7.2;
        ctx.beginPath();
        ctx.moveTo(2.6, 0);
        ctx.quadraticCurveTo(3.6, elbow, -5.5 + 2.6 * tips, tip);
        ctx.quadraticCurveTo(0, elbow, -1.8, 0);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  };
}

// ============================================================================
// 1. THỦY MẶC (ink.webp — 1344 × 756)
// Wuxia wanderer + fluttering vermilion robe & hair, swaying overhanging pine
// boughs, twin cascading waterfalls, drifting mountain mist, articulated birds.
// ============================================================================

export function createInkScene(
  ctx: Brush,
  image: HTMLCanvasElement,
  backdrop: HTMLCanvasElement,
): (time: number) => void {
  const styles = getComputedStyle(ctx.canvas);
  const mistColor = readToken(styles, '--bg');
  const paperColor = readToken(styles, '--surface');
  const inkColor = readToken(styles, '--ink');
  const crimsonColor = readToken(styles, '--accent');

  // Real painted cutouts from ink.webp vs ink-backdrop.webp
  const wanderer = extractCutout(image, backdrop, 740, 384, 194, 148);
  const wandererBuf = surface(194, 188);
  // Pin torso/stance on the right (x: 136..194); trailing robe & hair ripple on the left (0..136)
  const robeSplit = 136;
  wandererBuf.drawImage(wanderer, robeSplit, 0, 194 - robeSplit, 148, robeSplit, 20, 194 - robeSplit, 148);

  // Keep pine canopy (y: 0..240) and right-cliff trunk (x: 1110..1344, y: 228..506)
  // strictly disjoint from the wanderer (x: 740..934, y: 384..532) — zero double-draw!
  // 12px overlap at y=228..240 prevents any hairline gap when the upper canopy flexes.
  const pineCanopy = extractCutout(image, backdrop, 670, 0, 674, 240);
  const pineTrunk = extractCutout(image, backdrop, 1110, 228, 234, 278);

  const fallsMask = new Path2D(
    'M152 327 Q188 352 190 504 H245 Q235 368 202 339 Z M1060 370 L1044 443 H1082 L1108 356 Z',
  );

  const mistBands = [
    { y: 492, rx: 320, ry: 66, speed: 0.011, offset: 0.06, alpha: 0.28 },
    { y: 425, rx: 370, ry: 60, speed: 0.008, offset: 0.41, alpha: 0.22 },
    { y: 558, rx: 300, ry: 64, speed: 0.013, offset: 0.74, alpha: 0.25 },
    { y: 332, rx: 260, ry: 46, speed: 0.006, offset: 0.25, alpha: 0.16 },
    { y: 454, rx: 250, ry: 54, speed: 0.0095, offset: 0.89, alpha: 0.21 },
  ];

  const drawFlock = makeArticulatedFlock(inkColor, {
    count: 9,
    xStart: 190,
    xSpan: 600,
    yBase: 205,
    yRise: 74,
    speedDiv: 17,
    scale: 0.92,
    maxAlpha: 0.72,
  });

  // Falling crimson flecks & dark ink pine needles
  const flecks = Array.from({ length: 14 }, (_, i) => ({
    x0: 660 + ((i * 117) % 620),
    y0: 25 + ((i * 79) % 280),
    speed: 7.2 + (i % 4) * 1.4,
    offset: (i * 0.382) % 1,
    crimson: i % 4 === 0,
    size: 2.2 + (i % 3) * 0.9,
  }));

  return (time: number) => {
    const wind = 0.72 * sin(time * 1.48) + 0.34 * sin(time * 2.75 - 0.9) + 0.22 * sin(time * 0.65);
    ctx.drawImage(backdrop, 0, 0, 1344, 756);

    // 1. Twin cascading waterfalls + rising plunge spray
    ctx.save();
    ctx.clip(fallsMask);
    ctx.strokeStyle = paperColor;
    ctx.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const right = i >= 17;
      const t = (time * (0.78 + (i % 4) * 0.09) + i * 0.37) % 1;
      const x = right
        ? 1046 + (i % 9) * 8.2 + 2.5 * sin(i * 4)
        : 158 + (i % 17) * 4.8 + 4 * sin(i * 6);
      const yStart = right ? 348 : 328;
      const span = right ? 104 : 182;
      const y = yStart + span * t * t;
      ctx.globalAlpha = 0.44 * sin(PI * t);
      ctx.lineWidth = 1.2 + (i % 3) * 0.7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 2.5 * t, y + 10 + 18 * t);
      ctx.stroke();
    }
    ctx.restore();

    for (const [bx, by, br] of [[198, 504, 62], [1082, 448, 48]] as const) {
      const grad = ctx.createRadialGradient(bx, by, br * 0.08, bx, by, br);
      grad.addColorStop(0, paperColor);
      grad.addColorStop(1, 'transparent');
      ctx.save();
      ctx.globalAlpha = 0.24 + 0.07 * sin(time * 1.7 + bx);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bx + 4 * sin(time * 0.9), by - ((time * 9) % 10), br, 0, PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Drifting valley mist
    ctx.save();
    for (let i = 0; i < mistBands.length; i++) {
      const band = mistBands[i]!;
      const p = ((band.offset + time * band.speed) % 1.4) - 0.2;
      const cx = p * 1344;
      const cy = band.y + 9 * sin(time * 0.35 + i * 1.9);
      const fade = clamp(min((p + 0.2) * 3.5, (1.2 - p) * 3.5));

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, band.ry / band.rx);
      const grad = ctx.createRadialGradient(0, 0, band.rx * 0.08, 0, 0, band.rx);
      grad.addColorStop(0, mistColor);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = band.alpha * fade * 0.55;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, band.rx, 0, PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 3. Articulated ink swallows
    drawFlock(ctx, time);

    // 4. Wuxia wanderer on the bridge: breathing + strip-wave crimson robe & long hair
    ctx.save();
    pivot(ctx, 898, 526, 0.008 * wind + 0.004 * sin(time * 1.45));
    ctx.translate(0, 526);
    ctx.scale(1, 1 + 0.006 * sin(time * 1.7));
    ctx.translate(0, -526);

    wandererBuf.clearRect(0, 0, robeSplit, 188);
    for (let i = 0; i < robeSplit; i++) {
      const reach = (robeSplit - i) / robeSplit; // 0 at torso, 1 at trailing left tips
      const wave = time * 3.85 - reach * 6.8;
      const lift = reach * (8.5 * sin(wave) + 3.6 * sin(wave * 1.78) - 6.5 * wind);
      const roll = reach * (7.5 * sin(wave - 1.35) - 3.5 * cos(wave * 1.5));
      wandererBuf.drawImage(wanderer, i, 0, 1, 148, i, 20 + lift, 1, 148 + roll);
    }
    ctx.drawImage(wandererBuf.canvas, 740, 364);
    ctx.restore();

    // 5. Overhanging ink pine tree: trunk anchored on cliff, upper boughs flexing in wind
    ctx.save();
    pivot(ctx, 1218, 468, 0.005 * wind + 0.002 * sin(time * 1.5));
    ctx.drawImage(pineTrunk, 1110, 228);
    ctx.restore();

    ctx.save();
    pivot(ctx, 1285, 232, 0.022 * wind + 0.009 * sin(time * 2.05 - 0.5));
    ctx.drawImage(pineCanopy, 670, 0);
    ctx.restore();

    // 6. Drifting pine needles & rare crimson flecks caught in mountain breeze
    ctx.save();
    for (let i = 0; i < flecks.length; i++) {
      const f = flecks[i]!;
      const age = (time / f.speed + f.offset) % 1;
      const spin = age * 9 + i;
      const x = f.x0 - age * 260 + 18 * sin(spin) - wind * 14;
      const y = f.y0 + age * 220 + 22 * cos(spin * 0.8);
      ctx.save();
      ctx.globalAlpha = clamp(min(age, 1 - age) * 5) * (f.crimson ? 0.72 : 0.48);
      ctx.translate(x, y);
      ctx.rotate(spin * 0.7);
      ctx.fillStyle = f.crimson ? crimsonColor : inkColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, f.size * 1.8, f.size * 0.55, 0, 0, PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  };
}

// ============================================================================
// The mask is shared by the moving paint and the hole it leaves. Only replace
// covered pixels, preserving the original grain, clouds and structures around it.
function movingLayer(
  image: HTMLCanvasElement, patch: HTMLCanvasElement, x: number, y: number,
  clipPath: string, low: number,
) {
  const { width, height } = patch;
  const layer = extractCutout(image, patch, x, y, width, height, { clipPath, low, span: 16, patch: true });
  const plate = patch.getContext('2d')!;
  plate.globalCompositeOperation = 'destination-in';
  plate.drawImage(layer, 0, 0);
  image.getContext('2d')!.drawImage(patch, x, y);

  // Composite at native resolution so adjacent columns can't separate at
  // fractional display scales. Reserve room for the full travel at both ends.
  const pad = 32;
  const buf = surface(width, height + pad * 2);
  return (ctx: Brush, offset: (u: number) => number) => {
    buf.clearRect(0, 0, width, buf.canvas.height);
    for (let i = 0; i < width; i++) {
      buf.drawImage(layer, i, 0, 1, height, i, pad + offset(i / (width - 1)), 1, height);
    }
    ctx.drawImage(buf.canvas, x, y - pad);
  };
}

function glow(ctx: Brush, x: number, y: number, radius: number, color: string, alpha: number) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, 'transparent');
  ctx.fillStyle = light;
  ctx.globalAlpha = alpha;
  ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

// Thiên Hải · 1672 × 941
export function createSkyScene(ctx: Brush, image: HTMLCanvasElement, patch: HTMLCanvasElement) {
  const styles = getComputedStyle(ctx.canvas);
  const pearl = readToken(styles, '--surface');
  const dragon = movingLayer(image, patch, 120, 32,
    'M138 104 L240 81 L335 77 L440 95 L490 39 L799 36 L911 134 V205 L680 219 '
    + 'L548 268 L410 239 L280 182 L217 196 L175 154 L138 132 Z', 30);
  const birds = makeArticulatedFlock(readToken(styles, '--ink'), {
    count: 6, xStart: 400, xSpan: 470, yBase: 321, yRise: 63, speedDiv: 16, scale: 0.78, maxAlpha: 0.64,
  });

  // The tall waterfall continues behind the bridge. Leave its stonework intact.
  const cascades = new Path2D(
    'M707 469 L742 462 Q717 495 707 604 L665 615 Q681 508 707 469 Z '
    + 'M1209 368 L1254 360 Q1222 393 1217 541 L1166 535 Q1173 402 1209 368 Z '
    + 'M1171 589 Q1197 542 1214 577 L1173 634 Z',
  );
  const water = new Path2D(
    'M226 560 L339 560 L273 611 L574 630 L760 645 L760 672 L1230 696 L1672 727 '
    + 'V791 L1140 797 L924 876 L706 795 L720 750 L369 727 L226 666 Z',
  );

  return (time: number) => {
    ctx.drawImage(image, 0, 0);
    birds(ctx, time);
    dragon(ctx, u => {
      // Keep the head rigid and let the wave travel back along the spine.
      const tail = clamp((0.85 - u) / 0.72);
      return 6 * sin(time * 1.2) + tail * (14 * sin(time * 2.4 - 6.8 * tail) + 3 * cos(time * 4 - 11 * tail));
    });

    ctx.save();
    ctx.strokeStyle = pearl;
    ctx.lineCap = 'round';
    ctx.save();
    ctx.clip(cascades);
    for (let i = 0; i < 48; i++) {
      const right = i >= 20;
      const t = (time * (right ? 0.72 : 0.96) + i * 0.38197) % 1;
      const x = (right ? 1212 : 708) + ((i * 17) % (right ? 43 : 33)) - (right ? 46 : 38) * t;
      const y = (right ? 363 : 465) + (right ? 272 : 145) * t * t;
      ctx.globalAlpha = 0.56 * sin(PI * t);
      ctx.lineWidth = 1.4 + (i % 4) * 0.7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 3, y + 8 + 34 * t);
      ctx.stroke();
    }
    ctx.restore();
    glow(ctx, 684, 610, 48, pearl, 0.23 + 0.11 * sin(time * 2.3));

    ctx.clip(water);
    for (let i = 0; i < 46; i++) {
      const t = time * (1.7 + (i % 5) * 0.42) + i * 2.7;
      const x = 247 + (i * 383) % 1400 + 13 * sin(t * 0.33);
      const y = 591 + (i * 71) % 226 + 2 * sin(t);
      const pulse = (0.5 + 0.5 * cos(t)) ** 2;
      ctx.globalAlpha = pulse * 0.68;
      ctx.lineWidth = 1.2 + (i % 3) * 0.65;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + pulse * (16 + i % 6 * 6), y);
      ctx.stroke();
    }
    ctx.restore();

    // Petals released by the white blossom branch turn edge-on in the breeze.
    ctx.save();
    ctx.fillStyle = pearl;
    for (let i = 0; i < 12; i++) {
      const age = (time / (10 + i % 4) + i * 0.618) % 1;
      const turn = age * 13 + i * 1.7;
      ctx.save();
      ctx.translate(130 + age * 740 + 25 * cos(turn), 120 + (i * 93) % 320 + age * 273 + 32 * sin(turn));
      ctx.rotate(turn * 0.8);
      ctx.scale(1, 0.75 * cos(turn * 1.5));
      ctx.globalAlpha = 0.8 * sin(age * PI);
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.bezierCurveTo(1, -1, 4, -11, 9, -2);
      ctx.bezierCurveTo(8, 5, 0, 6, -9, 0);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  };
}

// Tàn Hỏa · 1672 × 941
export function createEmberScene(ctx: Brush, image: HTMLCanvasElement, patch: HTMLCanvasElement) {
  const styles = getComputedStyle(ctx.canvas);
  const accentColor = readToken(styles, '--accent');
  const secondaryColor = readToken(styles, '--secondary');
  const cape = movingLayer(image, patch, 0, 324,
    'M0 334 H195 L275 375 L368 370 V639 H277 L190 649 H93 L88 615 L0 592 Z', 25);
  const windows = [[1203, 232, 68], [1204, 310, 94], [1209, 435, 59],
    [1076, 426, 38], [1326, 380, 31]] as const;

  const embers = Array.from({ length: 40 }, (_, i) => ({
    baseX: ((i * 0.371 + 0.04) % 0.94) + 0.03,
    speed: 0.06 + (i % 5) * 0.02,
    offset: (i * 0.618) % 1,
    swayAmp: 0.015 + (i % 4) * 0.007,
    swayFreq: 1.2 + (i % 3) * 0.5,
    radius: 1.1 + (i % 3) * 0.9,
    bright: i % 3 === 0,
  }));

  return (time: number) => {
    const gale = 0.78 * sin(time * 1.68) + 0.4 * sin(time * 3.15 - 1.1) + 0.24 * sin(time * 0.72);
    ctx.drawImage(image, 0, 0);
    cape(ctx, u => {
      // Anchor the folds against the armor and delay each gust at the hem.
      const reach = 1 - u;
      const phase = time * 3.65 - reach * 7.8;
      return reach ** 1.25 * (13 * sin(phase) + 4 * sin(phase * 1.85) - 7 * gale);
    });

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Confine the corona to the visible arc, above the bank of clouds.
    for (let i = 0; i < 6; i++) {
      const a = 1.66 + i * 0.84 + 0.23 * sin(time * 0.73 + i);
      glow(ctx, 568 + 117 * cos(a), 185 + 117 * sin(a), 45 + 12 * sin(time + i),
        accentColor, 0.13 + 0.07 * sin(time * 2 + i));
    }
    windows.forEach(([x, y, r], i) => {
      const pulse = 0.09 + 0.04 * sin(time * (2.8 + i * 0.44)) + 0.02 * cos(time * 7 + i);
      glow(ctx, x, y, r, secondaryColor, pulse);
    });
    const shine = (time / 5.4) % 1;
    if (shine < 0.27) {
      const t = shine / 0.27;
      glow(ctx, 474 + 52 * t, 526 + 119 * t, 13, secondaryColor, 0.48 * sin(PI * t));
    }
    ctx.restore();

    // Rising glowing embers with subtle wind-driven spark trails
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < embers.length; i++) {
      const e = embers[i]!;
      const age = (time * e.speed + e.offset) % 1;
      const x = (e.baseX + e.swayAmp * sin(time * e.swayFreq + i * 1.7) - age * 0.055) * 1672;
      const y = (0.97 - age * 0.86) * 941;
      const flicker = 0.6 + 0.4 * sin(time * 4.6 + i * 3.1);
      const alpha = sin(PI * age) * flicker * (e.bright ? 0.9 : 0.62);
      if (alpha <= 0.03) continue;

      const color = e.bright ? secondaryColor : accentColor;
      const r = max(1, e.radius * (1 - age * 0.32));
      ctx.strokeStyle = color;
      ctx.lineWidth = r * 1.1;
      ctx.globalAlpha = alpha * 0.45;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 4 + gale * 2, y + 6 + e.speed * 35);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };
}

// Tinh Đồ · 1672 × 941
export function createAstraScene(ctx: Brush, image: HTMLCanvasElement) {
  const styles = getComputedStyle(ctx.canvas);
  const violet = readToken(styles, '--accent');
  const gold = readToken(styles, '--secondary');
  const light = readToken(styles, '--ink');
  const crystal = new Path2D('M1104 115 L1161 221 V329 L1105 427 L1045 329 V221 Z');
  // Keep the stars and meteor behind the leaded panes.
  const panes = new Path2D(
    'M213 244 Q246 153 282 247 V466 H213 Z M290 248 Q325 151 357 248 V555 H290 Z '
    + 'M388 261 Q426 175 455 269 V585 H388 Z M464 279 Q495 193 524 291 V582 H464 Z',
  );
  const candles = [[66, 482, 54], [134, 566, 49], [794, 455, 22], [1514, 241, 28],
    [1588, 178, 25], [1548, 576, 35], [1397, 502, 22], [1348, 510, 21]] as const;
  // Trace the visible segments of the hand-painted rings. Fade at the
  // crossings behind the crystal and the frame.
  const rails = [
    'M1091 411 C1012 410 946 397 864 363 C783 339 728 305 729 246 C729 150 866 85 987 54',
    'M1270 139 C1466 200 1458 298 1321 355 Q1226 402 1117 410',
    'M1104 455 C930 451 740 379 746 298 Q744 232 848 181',
    'M941 125 Q1090 75 1244 125',
    'M1136 166 C1232 175 1348 205 1340 297',
  ].map(d => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    return { path, length: path.getTotalLength() };
  });
  const stars = Array.from({ length: 44 }, (_, i) => ({
    x: 215 + (i * 137) % 303, y: 234 + (i * 83) % 310, phase: i * 1.72,
  }));

  return (time: number) => {
    ctx.drawImage(image, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.save();
    ctx.clip(panes);
    ctx.fillStyle = light;
    for (const star of stars) {
      const pulse = (0.5 + 0.5 * sin(time * 2.3 + star.phase)) ** 2;
      ctx.globalAlpha = 0.64 * pulse;
      ctx.beginPath();
      ctx.arc(star.x, star.y, 0.8 + pulse * 1.5, 0, PI * 2);
      ctx.fill();
    }
    const shoot = (time % 8.5) / 1.35;
    if (shoot < 1) {
      const x = 207 + 370 * shoot;
      const y = 235 + 187 * shoot;
      const trail = ctx.createLinearGradient(x, y, x - 73, y - 37);
      trail.addColorStop(0, light);
      trail.addColorStop(1, 'transparent');
      ctx.strokeStyle = trail;
      ctx.globalAlpha = 0.85 * sin(shoot * PI);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 73, y - 37);
      ctx.stroke();
    }
    ctx.restore();

    // The prism is fixed to two pins. Refract a ribbon of light inside the
    // facets instead of shifting the entire stone away from the mount.
    const pulse = 0.5 + 0.5 * sin(time * 1.45);
    glow(ctx, 1104, 273, 188, violet, 0.06 + 0.10 * pulse);
    ctx.save();
    ctx.clip(crystal);
    const t = (time / 4.8) % 1;
    const y = 520 - 525 * t;
    const ray = ctx.createLinearGradient(1050, y, 1083, y + 72);
    ray.addColorStop(0, 'transparent');
    ray.addColorStop(0.5, light);
    ray.addColorStop(1, 'transparent');
    ctx.fillStyle = ray;
    ctx.globalAlpha = 0.27;
    ctx.fillRect(1040, 110, 130, 320);
    ctx.restore();

    rails.forEach(({ path, length }, index) => {
      const phase = (time * (58 + 8 * index) / length + index * 0.38) % 1;
      const { x, y } = path.getPointAtLength(phase * length);
      const brightness = sin(PI * phase);
      glow(ctx, x, y, 21, gold, 0.45 * brightness);
      ctx.fillStyle = light;
      ctx.globalAlpha = 0.9 * brightness;
      ctx.beginPath();
      ctx.arc(x, y, 3.4, 0, PI * 2);
      ctx.fill();
    });

    candles.forEach(([x, y, r], i) => {
      const sway = 1.7 * sin(time * 5.4 + i);
      const flicker = 0.17 + 0.08 * sin(time * 3.4 + i) + 0.045 * cos(time * 8 + i);
      glow(ctx, x + sway, y, r, gold, flicker);
      ctx.fillStyle = light;
      ctx.globalAlpha = flicker * 1.45;
      ctx.beginPath();
      ctx.ellipse(x + sway, y - r * 0.19, r * 0.08, r * 0.34, sway * 0.14, 0, PI * 2);
      ctx.fill();
    });
    glow(ctx, 1105, 809, 98, violet, 0.04 + pulse * 0.07);
    ctx.restore();
  };
}

export function createThemeBannerScene(
  theme: AmbientTheme,
  ctx: Brush,
  poster: HTMLImageElement,
  background: HTMLImageElement | null,
): (time: number) => void {
  const image = renderPainting(poster);
  if (theme === 'astra') return createAstraScene(ctx, image);
  if (!background) throw new Error('Missing painting layer');
  const backdrop = renderPainting(background);
  switch (theme) {
    case 'ink':
      return createInkScene(ctx, image, backdrop);
    case 'sky':
      return createSkyScene(ctx, image, backdrop);
    case 'ember':
      return createEmberScene(ctx, image, backdrop);
  }
}
