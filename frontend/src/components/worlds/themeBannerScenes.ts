// Layered cutout & physics-driven canvas scenes for ink, sky, ember, and astra.
// Matches valleyScene.ts: clean inpainted backdrop plates + real painted cutouts
// extracted via pixel difference, animated with strip-wave cloth/creature physics,
// pivoting foliage, articulated birds, flowing waterfalls, and token-resolved light.
// Coordinates are in each theme painting's 1344 × 756 artboard.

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
  keepPixel?: (r: number, g: number, b: number, lx: number, ly: number) => boolean;
}

/**
 * Extract a real painted entity cleanly from `(image, backdrop)` inside `(x, y, w, h)`
 * by comparing RGB deltas against the seamless backdrop plate, using a 3×3 local max
 * to keep dark/bright interior cores pinhole-free with crisp anti-aliased edges.
 */
function extractCutout(
  image: HTMLImageElement,
  backdrop: HTMLImageElement,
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
  bg.drawImage(backdrop, x, y, w, h, 0, 0, w, h);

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
      let alpha = clamp((m - low) / span);
      if (alpha > 0 && opts.keepPixel && !opts.keepPixel(oData[idx]!, oData[idx + 1]!, oData[idx + 2]!, lx, ly)) {
        alpha = 0;
      }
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
  image: HTMLImageElement,
  backdrop: HTMLImageElement,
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

  const fallsMask = new Path2D();
  fallsMask.rect(144, 326, 102, 192);
  fallsMask.rect(1038, 344, 92, 114);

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
      ctx.globalAlpha = band.alpha * fade;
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
// 2. THIÊN HẢI (sky.webp — 1344 × 756)
// Undulating white sky dragon swimming through sunlit clouds, swaying white
// blossom branches + drifting real petals, 3 cliff waterfalls, sunlit ocean,
// and articulated sea gulls.
// ============================================================================

export function createSkyScene(
  ctx: Brush,
  image: HTMLImageElement,
  backdrop: HTMLImageElement,
): (time: number) => void {
  const styles = getComputedStyle(ctx.canvas);
  const glintColor = readToken(styles, '--surface');
  const goldColor = readToken(styles, '--warning');
  const cloudColor = readToken(styles, '--bg');

  // Real painted cutouts — diagonal partition y = 0.75*x + 110 keeps dragon
  // and upper-left blossom branch 100% disjoint with zero shared pixels.
  const dragon = extractCutout(image, backdrop, 30, 36, 704, 200, {
    low: 12,
    span: 18,
    keepPixel: (_r, _g, _b, lx, ly) => (ly + 36) < (lx + 30) * 0.75 + 110,
  });
  const dragonBuf = surface(704, 256);

  const upperBranch = extractCutout(image, backdrop, 0, 145, 215, 240, {
    keepPixel: (_r, _g, _b, lx, ly) => (ly + 145) >= lx * 0.75 + 110,
  });
  const lowerBranch = extractCutout(image, backdrop, 0, 460, 270, 296);

  // Real white blossom petals sampled from the foreground cluster with soft petal mask
  const petalBoxes = [
    [102, 672, 26, 22],
    [178, 564, 24, 20],
    [108, 534, 24, 20],
    [52, 564, 22, 18],
  ] as const;
  const realPetals = petalBoxes.map(([px, py, pw, ph]) => {
    const c = surface(pw, ph);
    c.beginPath();
    c.ellipse(pw / 2, ph / 2, pw * 0.46, ph * 0.42, -0.2, 0, PI * 2);
    c.clip();
    c.drawImage(lowerBranch, px, py - 460, pw, ph, 0, 0, pw, ph);
    // Keep only bright white/cream blossom pixels so surrounding dark green leaves drop out
    const imgData = c.getImageData(0, 0, pw, ph);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = (d[i]! + d[i + 1]! + d[i + 2]!) / 3;
      const keep = clamp((lum - 165) / 45);
      d[i + 3] = Math.round(d[i + 3]! * keep);
    }
    c.putImageData(imgData, 0, 0);
    return c.canvas;
  });

  const fallsMask = new Path2D();
  fallsMask.rect(438, 362, 68, 142);
  fallsMask.rect(624, 418, 66, 98);
  fallsMask.rect(816, 444, 184, 108);

  const glints = Array.from({ length: 42 }, (_, i) => {
    const depth = (i * 0.6180339887) % 1;
    return {
      x: ((i * 0.271 + 0.06) % 0.9) + 0.05,
      y: 0.63 + depth * 0.33,
      len: (16 + depth * 38),
      thick: 1.0 + depth * 1.7,
      speed: 1.5 + (i % 5) * 0.35,
      phase: i * 1.73,
      warm: i % 5 === 0,
    };
  });

  const clouds = [
    { y: 108, rx: 230, ry: 44, speed: 0.007, offset: 0.05, alpha: 0.2 },
    { y: 188, rx: 280, ry: 52, speed: 0.0055, offset: 0.38, alpha: 0.17 },
    { y: 78, rx: 190, ry: 36, speed: 0.009, offset: 0.72, alpha: 0.16 },
    { y: 236, rx: 215, ry: 40, speed: 0.006, offset: 0.9, alpha: 0.13 },
  ];

  const drawGulls = makeArticulatedFlock(glintColor, {
    count: 7,
    xStart: 690,
    xSpan: 540,
    yBase: 225,
    yRise: 62,
    speedDiv: 19,
    scale: 0.78,
    maxAlpha: 0.74,
  });

  return (time: number) => {
    const breeze = 0.68 * sin(time * 1.35) + 0.34 * sin(time * 2.4 - 0.7) + 0.2 * sin(time * 0.6);
    ctx.drawImage(backdrop, 0, 0, 1344, 756);

    // 1. Drifting sunlit cloud wisps
    ctx.save();
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i]!;
      const p = ((c.offset + time * c.speed) % 1.35) - 0.15;
      const cx = p * 1344;
      const cy = c.y + 6 * sin(time * 0.4 + i);
      const fade = clamp(min((p + 0.15) * 4, (1.2 - p) * 4));

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, c.ry / c.rx);
      const grad = ctx.createRadialGradient(0, 0, c.rx * 0.1, 0, 0, c.rx);
      grad.addColorStop(0, cloudColor);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = c.alpha * fade;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, c.rx, 0, PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 2. All 3 coastal cliff waterfalls + splash foam mist
    ctx.save();
    ctx.clip(fallsMask);
    ctx.strokeStyle = glintColor;
    ctx.lineCap = 'round';
    for (let i = 0; i < 34; i++) {
      const zone = i < 10 ? 0 : i < 18 ? 1 : 2;
      const t = (time * (0.85 + (i % 4) * 0.1) + i * 0.31) % 1;
      const x = zone === 0
        ? 444 + (i % 10) * 5.6
        : zone === 1
          ? 632 + (i % 8) * 6.8
          : 824 + (i % 16) * 10.6;
      const yStart = zone === 0 ? 364 : zone === 1 ? 420 : 446;
      const span = zone === 0 ? 132 : zone === 1 ? 92 : 98;
      const y = yStart + span * t * t;
      ctx.globalAlpha = 0.48 * sin(PI * t);
      ctx.lineWidth = 1.2 + (i % 3) * 0.65;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 1.5 * t, y + 9 + 16 * t);
      ctx.stroke();
    }
    ctx.restore();

    for (const [fx, fy, fr] of [[470, 498, 56], [656, 514, 48], [906, 542, 92]] as const) {
      const grad = ctx.createRadialGradient(fx, fy, fr * 0.08, fx, fy, fr);
      grad.addColorStop(0, glintColor);
      grad.addColorStop(1, 'transparent');
      ctx.save();
      ctx.globalAlpha = 0.24 + 0.07 * sin(time * 1.5 + fx);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(fx + 5 * sin(time * 0.8 + fx), fy - ((time * 10) % 12), fr, 0, PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Shimmering turquoise sea glints
    ctx.save();
    ctx.lineCap = 'round';
    for (const g of glints) {
      const shimmer = 0.5 + 0.5 * sin(time * g.speed + g.phase);
      const pulse = shimmer * shimmer;
      if (pulse < 0.08) continue;
      const x = g.x * 1344 + sin(time * 0.8 + g.phase) * 9;
      const y = g.y * 756;
      ctx.strokeStyle = g.warm ? goldColor : glintColor;
      ctx.lineWidth = g.thick;
      ctx.globalAlpha = pulse * (g.warm ? 0.38 : 0.6);
      ctx.beginPath();
      ctx.moveTo(x - g.len * 0.5 * pulse, y);
      ctx.lineTo(x + g.len * 0.5 * pulse, y);
      ctx.stroke();
    }
    ctx.restore();

    // 4. Distant sunlit sea gulls
    drawGulls(ctx, time);

    // 5. White Sky Dragon: full-body sinusoidal flight undulation + gentle soaring bob
    dragonBuf.clearRect(0, 0, 704, 256);
    const soarY = 4.2 * sin(time * 1.25);
    for (let i = 0; i < 704; i++) {
      const xNorm = i / 704; // 0 = far left tail/cloud, 1 = dragon head on right
      const cloudTaper = clamp(xNorm / 0.16);
      // Traveling wave flows backward from head toward tail so the dragon swims forward!
      const wave = time * 2.95 + xNorm * 6.6;
      const bodyAmp = (1 - xNorm * 0.42) * 10.5 * cloudTaper;
      const dy = bodyAmp * sin(wave) + 2.8 * sin(wave * 1.7 + 0.8) * cloudTaper + soarY * cloudTaper;
      const stretch = 3.2 * cos(wave - 1.1) * cloudTaper;
      dragonBuf.drawImage(dragon, i, 0, 1, 200, i, 28 + dy, 1, 200 + stretch);
    }
    ctx.drawImage(dragonBuf.canvas, 30 + 3.5 * sin(time * 0.85), 8);

    // Subtle sunlit air motes trailing from the dragon's mane
    ctx.save();
    ctx.fillStyle = glintColor;
    for (let i = 0; i < 14; i++) {
      const t = (time * 0.11 + i * 0.173) % 1;
      const x = 130 + (1 - t) * 560;
      const y = 96 + 38 * sin(t * PI * 2 + i) + (i % 3) * 18;
      const r = 1.3 + (i % 2) * 0.8;
      ctx.globalAlpha = 0.48 * sin(PI * t);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 6. Swaying foreground white blossom branches
    ctx.save();
    pivot(ctx, 0, 285, 0.024 * breeze + 0.01 * sin(time * 1.9));
    ctx.drawImage(upperBranch, 0, 145);
    ctx.restore();

    ctx.save();
    pivot(ctx, 0, 720, 0.019 * breeze + 0.008 * sin(time * 2.15 - 1.0));
    ctx.drawImage(lowerBranch, 0, 460);
    ctx.restore();

    // 7. Real white blossom petals drifting on the ocean breeze
    for (let i = 0; i < 10; i++) {
      const petal = realPetals[i % realPetals.length]!;
      const age = (time / (7.5 + (i % 4) * 1.2) + i * 0.382) % 1;
      const spin = age * 9 + i;
      const x = 40 + ((i * 89) % 210) + age * 460 + 22 * sin(spin) + breeze * 12;
      const y = 240 + ((i * 107) % 360) + age * 140 + 28 * cos(spin);
      const size = 0.36 + (i % 4) * 0.12;
      ctx.save();
      ctx.globalAlpha = clamp(min(age, 1 - age) * 5.5) * 0.88;
      ctx.translate(x, y);
      ctx.rotate(spin * 0.62);
      ctx.scale(size, size * (0.62 + 0.38 * sin(spin * 1.25)));
      ctx.drawImage(petal, -petal.width / 2, -petal.height / 2);
      ctx.restore();
    }
  };
}

// ============================================================================
// 3. TÀN HỎA (ember.webp — 1344 × 756)
// Dark armored knight breathing on the cliff with fiercely billowing tattered
// crimson cloak, living solar eclipse corona, flickering cathedral firelight,
// rolling chasm ash smoke, and rising wind-driven embers.
// ============================================================================

export function createEmberScene(
  ctx: Brush,
  image: HTMLImageElement,
  backdrop: HTMLImageElement,
): (time: number) => void {
  const styles = getComputedStyle(ctx.canvas);
  const accentColor = readToken(styles, '--accent');
  const secondaryColor = readToken(styles, '--secondary');
  const smokeColor = readToken(styles, '--surface-2');

  // Real painted knight + tattered crimson cloak cutout
  const knight = extractCutout(image, backdrop, 6, 302, 394, 244);
  const knightBuf = surface(394, 304);
  // Armored torso, boots, and sword stay pinned on the right (x: 274..394);
  // the 274px tattered crimson cloak billows fiercely to the left!
  const capeSplit = 274;
  knightBuf.drawImage(knight, capeSplit, 0, 394 - capeSplit, 244, capeSplit, 30, 394 - capeSplit, 244);

  const embers = Array.from({ length: 40 }, (_, i) => ({
    baseX: ((i * 0.371 + 0.04) % 0.94) + 0.03,
    speed: 0.06 + (i % 5) * 0.02,
    offset: (i * 0.618) % 1,
    swayAmp: 0.015 + (i % 4) * 0.007,
    swayFreq: 1.2 + (i % 3) * 0.5,
    radius: 1.1 + (i % 3) * 0.9,
    bright: i % 3 === 0,
  }));

  const smokePlumes = [
    { y: 558, rx: 320, ry: 84, speed: 0.009, offset: 0.1, alpha: 0.25 },
    { y: 635, rx: 380, ry: 92, speed: 0.012, offset: 0.46, alpha: 0.26 },
    { y: 484, rx: 270, ry: 68, speed: 0.007, offset: 0.78, alpha: 0.2 },
    { y: 588, rx: 295, ry: 76, speed: 0.01, offset: 0.92, alpha: 0.22 },
  ];

  // Cathedral glowing windows & furnace arches
  const hearths = [
    { x: 980, y: 175, r: 105, freq: 1.6, phase: 0.4 },
    { x: 985, y: 245, r: 135, freq: 2.3, phase: 1.3 },
    { x: 990, y: 332, r: 95, freq: 3.1, phase: 2.6 },
    { x: 805, y: 348, r: 58, freq: 2.7, phase: 4.1 },
    { x: 1098, y: 336, r: 62, freq: 2.1, phase: 5.2 },
  ];

  return (time: number) => {
    const gale = 0.78 * sin(time * 1.68) + 0.4 * sin(time * 3.15 - 1.1) + 0.24 * sin(time * 0.72);
    ctx.drawImage(backdrop, 0, 0, 1344, 756);

    // 1. Living Solar Eclipse corona + rotating solar flares
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const ex = 460;
    const ey = 155;
    const eclipsePulse = 0.16 + 0.055 * sin(time * 1.1) + 0.025 * sin(time * 2.9);
    const er = 185 + 8 * sin(time * 1.1);
    const eGrad = ctx.createRadialGradient(ex, ey, 84, ex, ey, er);
    eGrad.addColorStop(0, secondaryColor);
    eGrad.addColorStop(0.32, accentColor);
    eGrad.addColorStop(1, 'transparent');
    ctx.globalAlpha = eclipsePulse;
    ctx.fillStyle = eGrad;
    ctx.beginPath();
    ctx.arc(ex, ey, er, 0, PI * 2);
    ctx.fill();

    // Subtle slow-drifting corona hot spots along the eclipse rim
    for (let i = 0; i < 6; i++) {
      const ang = time * (i % 2 === 0 ? 0.18 : -0.14) + i * (PI / 3);
      const fx = ex + cos(ang) * 96;
      const fy = ey + sin(ang) * 96;
      const fr = 48 + 12 * sin(time * 2.2 + i * 1.7);
      const fGrad = ctx.createRadialGradient(fx, fy, 4, fx, fy, fr);
      fGrad.addColorStop(0, secondaryColor);
      fGrad.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.14 + 0.06 * sin(time * 2.5 + i);
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, PI * 2);
      ctx.fill();
    }

    // 2. Flickering cathedral firelight
    for (const h of hearths) {
      const flicker = 0.1 + 0.04 * sin(time * h.freq + h.phase) + 0.02 * sin(time * h.freq * 2.3 + h.phase);
      const nGrad = ctx.createRadialGradient(h.x, h.y, h.r * 0.08, h.x, h.y, h.r);
      nGrad.addColorStop(0, secondaryColor);
      nGrad.addColorStop(0.45, accentColor);
      nGrad.addColorStop(1, 'transparent');
      ctx.globalAlpha = flicker;
      ctx.fillStyle = nGrad;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 3. Slow drifting volcanic ash smoke in the chasm
    ctx.save();
    for (let i = 0; i < smokePlumes.length; i++) {
      const s = smokePlumes[i]!;
      const p = ((s.offset + time * s.speed) % 1.35) - 0.15;
      const cx = p * 1344;
      const cy = s.y + 11 * sin(time * 0.38 + i * 2.1);
      const fade = clamp(min((p + 0.15) * 3.5, (1.2 - p) * 3.5));

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, s.ry / s.rx);
      const grad = ctx.createRadialGradient(0, 0, s.rx * 0.1, 0, 0, s.rx);
      grad.addColorStop(0, smokeColor);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = s.alpha * fade;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, s.rx, 0, PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 4. Dark Armored Knight + fiercely billowing tattered crimson cloak
    ctx.save();
    pivot(ctx, 306, 514, 0.008 * gale + 0.003 * sin(time * 1.4));
    ctx.translate(0, 514);
    ctx.scale(1, 1 + 0.005 * sin(time * 1.55));
    ctx.translate(0, -514);

    knightBuf.clearRect(0, 0, capeSplit, 304);
    for (let i = 0; i < capeSplit; i++) {
      const reach = (capeSplit - i) / capeSplit; // 0 at armored shoulder, 1 at tattered tips
      const wave = time * 4.25 - reach * 7.4;
      const lift = reach * (13.5 * sin(wave) + 5.8 * sin(wave * 1.82) - 10.5 * gale);
      const roll = reach * (12.5 * sin(wave - 1.35) - 5.5 * cos(wave * 1.58));
      knightBuf.drawImage(knight, i, 0, 1, 244, i, 30 + lift, 1, 244 + roll);
    }
    ctx.drawImage(knightBuf.canvas, 6, 272);

    // Subtle fiery glint running down the longsword blade
    const glintT = (time * 0.35) % 1;
    if (glintT < 0.35) {
      const u = glintT / 0.35;
      const sx = 342 + u * 44;
      const sy = 420 + u * 78;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const sGrad = ctx.createRadialGradient(sx, sy, 1, sx, sy, 14);
      sGrad.addColorStop(0, secondaryColor);
      sGrad.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.52 * sin(PI * u);
      ctx.fillStyle = sGrad;
      ctx.beginPath();
      ctx.arc(sx, sy, 14, 0, PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 5. Rising glowing embers with subtle wind-driven spark trails
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < embers.length; i++) {
      const e = embers[i]!;
      const age = (time * e.speed + e.offset) % 1;
      const x = (e.baseX + e.swayAmp * sin(time * e.swayFreq + i * 1.7) - age * 0.055) * 1344;
      const y = (0.97 - age * 0.86) * 756;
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

// ============================================================================
// 4. TINH ĐỒ (astra.webp — 1344 × 756)
// Levitating amethyst crystal inside stationary 3D golden armillary rings,
// 9 real floating enchanted parchment pages, 3D orbiting arcane motes,
// twinkling observatory stars + shooting star, shimmering floor reflection,
// and flickering candle flames.
// ============================================================================

export function createAstraScene(
  ctx: Brush,
  image: HTMLImageElement,
  backdrop: HTMLImageElement,
): (time: number) => void {
  const styles = getComputedStyle(ctx.canvas);
  const accentColor = readToken(styles, '--accent');
  const goldColor = readToken(styles, '--secondary');
  const starColor = readToken(styles, '--ink');

  // Crystal prism polygon (excludes halo glow & warm brass rings so crystal floats inside!)
  const crystalPolygon =
    'M905 66 L944 134 L954 196 L948 262 L906 318 L864 260 L856 196 L866 134 Z';
  const crystal = extractCutout(image, backdrop, 850, 62, 112, 262, {
    low: 14,
    span: 22,
    clipPath: crystalPolygon,
    // Keep cool lilac/white crystal facets; mask out warm golden brass ring pixels crossing y≈115
    keepPixel: (r, g, b, _lx, ly) => !(ly > 44 && ly < 78 && r > b + 16 && g > b - 10),
  });

  // Thin front-crossing golden brass ring slice from backdrop to layer ON TOP of the levitating crystal
  const frontRingSlice = surface(120, 40);
  frontRingSlice.drawImage(backdrop, 848, 102, 120, 40, 0, 0, 120, 40);
  const ringData = frontRingSlice.getImageData(0, 0, 120, 40);
  for (let i = 0; i < ringData.data.length; i += 4) {
    const r = ringData.data[i]!, g = ringData.data[i + 1]!, b = ringData.data[i + 2]!;
    // Keep only warm golden brass pixels (high warmth relative to blue)
    const warmth = clamp((r - b - 12) / 28) * clamp((r + g - 150) / 140);
    ringData.data[i + 3] = Math.round(255 * warmth);
  }
  frontRingSlice.putImageData(ringData, 0, 0);

  // All 9 real floating enchanted parchment pages extracted cleanly from astra.webp
  const pageSpecs = [
    { x: 56, y: 172, w: 106, h: 74, ampY: 8.5, ampX: 3.5, rot: 0.06, speed: 0.95, phase: 0.2 },
    { x: 126, y: 258, w: 156, h: 78, ampY: 9.5, ampX: 4.2, rot: 0.055, speed: 0.82, phase: 1.4 },
    { x: 280, y: 364, w: 102, h: 72, ampY: 7.8, ampX: 3.0, rot: 0.065, speed: 1.05, phase: 2.5 },
    { x: 424, y: 366, w: 140, h: 94, ampY: 8.2, ampX: 3.8, rot: 0.05, speed: 0.9, phase: 3.7 },
    { x: 672, y: 504, w: 138, h: 80, ampY: 10.0, ampX: 4.5, rot: 0.06, speed: 0.88, phase: 4.8 },
    { x: 934, y: 584, w: 102, h: 46, ampY: 7.0, ampX: 3.2, rot: 0.055, speed: 1.12, phase: 0.9 },
    { x: 1102, y: 540, w: 112, h: 68, ampY: 8.8, ampX: 4.0, rot: 0.065, speed: 0.92, phase: 2.1 },
    { x: 1170, y: 598, w: 164, h: 78, ampY: 9.2, ampX: 4.4, rot: 0.05, speed: 0.78, phase: 3.4 },
  ] as const;

  const pages = pageSpecs.map(spec => ({
    ...spec,
    canvas: extractCutout(image, backdrop, spec.x, spec.y, spec.w, spec.h, { low: 14, span: 20 }),
  }));

  // Stars strictly inside the tall starry gothic windows
  const stars = Array.from({ length: 34 }, (_, i) => ({
    x: 165 + ((i * 157) % 345),
    y: 44 + ((i * 239) % 410),
    r: 1.0 + (i % 3) * 0.65,
    speed: 1.35 + (i % 5) * 0.45,
    phase: i * 1.9,
    cross: i % 4 === 0,
  }));

  const centerX = 905;
  const centerY = 196;

  // 3 tilted 3D orbital rings aligned to the brass armillary sphere
  const orbits = [
    { rx: 215, ry: 96, tilt: -0.27, speed: 0.36, count: 9, gold: false },
    { rx: 268, ry: 76, tilt: 0.42, speed: -0.26, count: 9, gold: true },
    { rx: 165, ry: 138, tilt: 0.14, speed: 0.44, count: 7, gold: false },
  ];

  // Desk & candelabra candle flames
  const candles = [
    { x: 34, y: 386, r: 44, flameH: 13 },
    { x: 86, y: 454, r: 42, flameH: 12 },
    { x: 556, y: 518, r: 26, flameH: 7 },
    { x: 649, y: 558, r: 48, flameH: 14 },
    { x: 1260, y: 484, r: 34, flameH: 8 },
  ];

  return (time: number) => {
    ctx.drawImage(backdrop, 0, 0, 1344, 756);

    // 1. Twinkling observatory stars + periodic shooting star in the gothic window
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of stars) {
      const twinkle = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * sin(time * s.speed + s.phase), 2);
      ctx.fillStyle = starColor;
      ctx.globalAlpha = twinkle * 0.78;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, PI * 2);
      ctx.fill();

      if (s.cross && twinkle > 0.52) {
        const arm = s.r * 3.8 * twinkle;
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = max(0.9, s.r * 0.65);
        ctx.globalAlpha = twinkle * 0.52;
        ctx.beginPath();
        ctx.moveTo(s.x - arm, s.y);
        ctx.lineTo(s.x + arm, s.y);
        ctx.moveTo(s.x, s.y - arm);
        ctx.lineTo(s.x, s.y + arm);
        ctx.stroke();
      }
    }

    // Delicate shooting star across the starry cathedral window every 7.5s
    const shootCycle = time % 7.5;
    if (shootCycle < 1.1) {
      const u = shootCycle / 1.1;
      const sx = 205 + u * 240;
      const sy = 115 + u * 155;
      const grad = ctx.createLinearGradient(sx, sy, sx - 58, sy - 38);
      grad.addColorStop(0, starColor);
      grad.addColorStop(0.4, accentColor);
      grad.addColorStop(1, 'transparent');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.75 * sin(PI * u);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 58, sy - 38);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Back half of 3D orbiting arcane motes (behind crystal)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let ringIdx = 0; ringIdx < orbits.length; ringIdx++) {
      const ring = orbits[ringIdx]!;
      const cosT = cos(ring.tilt);
      const sinT = sin(ring.tilt);
      for (let i = 0; i < ring.count; i++) {
        const angle = time * ring.speed + (i / ring.count) * PI * 2 + ringIdx * 1.1;
        if (sin(angle) >= 0) continue; // back half only
        const lx = cos(angle) * ring.rx;
        const ly = sin(angle) * ring.ry;
        const x = centerX + lx * cosT - ly * sinT;
        const y = centerY + lx * sinT + ly * cosT;
        const depth = 0.5 + 0.5 * sin(angle);
        ctx.fillStyle = ring.gold ? goldColor : accentColor;
        ctx.globalAlpha = 0.22 + depth * 0.45;
        ctx.beginPath();
        ctx.arc(x, y, 1.3 + depth * 1.4, 0, PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // 3. Levitating Amethyst Crystal Prism inside the brass armillary sphere
    const floatY = 6.5 * sin(time * 1.45);
    const crystalAuraR = 135 + 14 * sin(time * 1.45);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const cGrad = ctx.createRadialGradient(centerX, centerY + floatY, 8, centerX, centerY + floatY, crystalAuraR);
    cGrad.addColorStop(0, starColor);
    cGrad.addColorStop(0.28, accentColor);
    cGrad.addColorStop(1, 'transparent');
    ctx.globalAlpha = 0.24 + 0.08 * sin(time * 1.45);
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.arc(centerX, centerY + floatY, crystalAuraR, 0, PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.drawImage(crystal, 850, 62 + floatY);
    // Keep the front-crossing golden brass ring visually in front of the crystal
    ctx.drawImage(frontRingSlice.canvas, 848, 102);
    ctx.restore();

    // 4. Front half of 3D orbiting arcane motes (in front of crystal)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let ringIdx = 0; ringIdx < orbits.length; ringIdx++) {
      const ring = orbits[ringIdx]!;
      const cosT = cos(ring.tilt);
      const sinT = sin(ring.tilt);
      for (let i = 0; i < ring.count; i++) {
        const angle = time * ring.speed + (i / ring.count) * PI * 2 + ringIdx * 1.1;
        if (sin(angle) < 0) continue; // front half
        const lx = cos(angle) * ring.rx;
        const ly = sin(angle) * ring.ry;
        const x = centerX + lx * cosT - ly * sinT;
        const y = centerY + lx * sinT + ly * cosT;
        const depth = 0.5 + 0.5 * sin(angle);
        const r = 1.6 + depth * 1.9;
        ctx.fillStyle = ring.gold ? goldColor : accentColor;
        ctx.globalAlpha = 0.38 + depth * 0.56;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, PI * 2);
        ctx.fill();
      }
    }

    // 5. Shimmering starlight reflection on the polished marble floor
    const fGrad = ctx.createRadialGradient(930, 672, 10, 930, 672, 115);
    fGrad.addColorStop(0, accentColor);
    fGrad.addColorStop(1, 'transparent');
    ctx.globalAlpha = 0.14 + 0.06 * sin(time * 1.45 - 0.5);
    ctx.fillStyle = fGrad;
    ctx.beginPath();
    ctx.ellipse(930, 672, 115, 58, 0, 0, PI * 2);
    ctx.fill();
    ctx.restore();

    // 6. All 9 real floating enchanted parchment pages bobbing & tilting in zero gravity
    for (let i = 0; i < pages.length; i++) {
      const p = pages[i]!;
      const t = time * p.speed + p.phase;
      const dy = p.ampY * sin(t);
      const dx = p.ampX * cos(t * 0.72);
      const angle = p.rot * sin(t * 0.85 + 0.6);
      const cx = p.x + p.w * 0.5 + dx;
      const cy = p.y + p.h * 0.5 + dy;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.scale(1, 1 + 0.03 * sin(t * 1.3));
      ctx.drawImage(p.canvas, -p.w * 0.5, -p.h * 0.5);
      ctx.restore();
    }

    // 7. Dancing warm candle flames & haloes
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i]!;
      const sway = sin(time * 5.2 + i * 2.1) * 1.2;
      const pulse = 0.19 + 0.06 * sin(time * 3.4 + i * 2.4) + 0.03 * sin(time * 7.8 + i);
      const grad = ctx.createRadialGradient(c.x + sway, c.y, 2, c.x + sway, c.y, c.r);
      grad.addColorStop(0, starColor);
      grad.addColorStop(0.28, goldColor);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = pulse;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(c.x + sway, c.y, c.r, 0, PI * 2);
      ctx.fill();

      // Subtle dancing bright flame core tip
      ctx.fillStyle = starColor;
      ctx.globalAlpha = 0.34 + 0.14 * sin(time * 6.5 + i * 1.9);
      ctx.beginPath();
      ctx.ellipse(c.x + sway * 0.6, c.y - c.flameH * 0.18, 2.2, c.flameH * 0.45, sway * 0.08, 0, PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };
}

export function createThemeBannerScene(
  theme: AmbientTheme,
  ctx: Brush,
  image: HTMLImageElement,
  backdrop: HTMLImageElement,
): (time: number) => void {
  switch (theme) {
    case 'ink':
      return createInkScene(ctx, image, backdrop);
    case 'sky':
      return createSkyScene(ctx, image, backdrop);
    case 'ember':
      return createEmberScene(ctx, image, backdrop);
    case 'astra':
      return createAstraScene(ctx, image, backdrop);
  }
}
