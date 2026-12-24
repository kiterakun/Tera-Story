// Art-directed ambient canvas scenes for the 4 theme banners (ink, sky, ember, astra).
// Each scene draws the untouched WebP artwork as the base layer and adds restrained,
// anchored motion aligned to features of the painting. Zero hardcoded colors: every
// tint is resolved from active CSS custom properties on the canvas element.

type Brush = CanvasRenderingContext2D;

const { sin, cos, PI } = Math;
const clamp = (x: number) => Math.max(0, Math.min(1, x));

export type AmbientTheme = 'ink' | 'sky' | 'ember' | 'astra';

function readToken(styles: CSSStyleDeclaration, name: string): string {
  return styles.getPropertyValue(name).trim();
}

/**
 * Ink (Thủy Mặc — ink.webp):
 * - Soft drifting mountain valley mist
 * - Subtle waterfall spray clipped to left + temple cascades
 * - Small flock of ink-brush swallows gliding in the upper-left mountain sky
 */
export function createInkScene(ctx: Brush, image: HTMLImageElement): (time: number) => void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const styles = getComputedStyle(ctx.canvas);
  const mistColor = readToken(styles, '--bg');
  const paperColor = readToken(styles, '--surface');
  const inkColor = readToken(styles, '--ink');

  const birdShape = new Path2D('M-7 -2 L-1.5 -0.8 Q1.5 -2.2 4 -0.8 L6.5 0 L4 0.8 Q2 2.2 -1.5 0.8 L-6.5 3 L-4 0 Z');

  const mistBands = [
    { y: 0.64, rx: 0.24, ry: 0.09, speed: 0.011, offset: 0.05, alpha: 0.24 },
    { y: 0.56, rx: 0.28, ry: 0.08, speed: 0.008, offset: 0.42, alpha: 0.20 },
    { y: 0.72, rx: 0.22, ry: 0.08, speed: 0.013, offset: 0.75, alpha: 0.22 },
    { y: 0.44, rx: 0.20, ry: 0.06, speed: 0.006, offset: 0.28, alpha: 0.16 },
    { y: 0.34, rx: 0.18, ry: 0.055, speed: 0.007, offset: 0.62, alpha: 0.13 },
    { y: 0.60, rx: 0.19, ry: 0.07, speed: 0.0095, offset: 0.91, alpha: 0.19 },
  ];

  // Two waterfall basins in ink.webp (left cliff cascade & temple bridge cascade)
  const fallsMask = new Path2D();
  fallsMask.rect(w * 0.125, h * 0.47, w * 0.055, h * 0.24);
  fallsMask.rect(w * 0.775, h * 0.51, w * 0.045, h * 0.14);

  return (time: number) => {
    ctx.drawImage(image, 0, 0, w, h);

    // 1. Waterfall cascade shimmer
    ctx.save();
    ctx.clip(fallsMask);
    ctx.strokeStyle = paperColor;
    ctx.lineCap = 'round';
    for (let i = 0; i < 18; i++) {
      const right = i >= 12;
      const t = (time * (0.72 + (i % 4) * 0.08) + i * 0.37) % 1;
      const x = right
        ? w * (0.785 + (i % 6) * 0.0055)
        : w * (0.132 + (i % 12) * 0.0038 + 0.004 * sin(i * 5));
      const yStart = right ? h * 0.51 : h * 0.475;
      const span = right ? h * 0.13 : h * 0.21;
      const y = yStart + span * t * t;
      ctx.globalAlpha = 0.34 * sin(PI * t);
      ctx.lineWidth = Math.max(1, (w / 1000) * (1 + (i % 2)));
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w * 0.003 * t, y + h * (0.015 + 0.025 * t));
      ctx.stroke();
    }
    ctx.restore();

    // 2. Drifting ink-wash valley mist
    ctx.save();
    for (let i = 0; i < mistBands.length; i++) {
      const band = mistBands[i]!;
      const p = (band.offset + time * band.speed) % 1.4 - 0.2;
      const cx = p * w;
      const cy = (band.y + 0.012 * sin(time * 0.35 + i * 1.9)) * h;
      const rx = band.rx * w;
      const ry = band.ry * h;
      const fade = clamp(Math.min((p + 0.2) * 3.5, (1.2 - p) * 3.5));

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      const grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
      grad.addColorStop(0, mistColor);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = band.alpha * fade;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 3. Flying ink birds in the upper-left mountain sky
    ctx.save();
    ctx.fillStyle = inkColor;
    const scaleBase = w / 1280;
    for (let i = 0; i < 7; i++) {
      const phase = i * 2.15;
      const far = i > 3;
      const progress = (time / 18 + (far ? 0.52 : 0.08) + i * 0.065) % 1;
      const x = w * (0.14 + progress * 0.44);
      const y = h * (0.28 - 0.13 * progress + 0.022 * sin(progress * 4.5 + phase) + 0.008 * sin(time * 1.2 + phase));
      const size = scaleBase * (far ? 0.62 : 0.92);
      const beatPower = clamp(1.4 * sin(time * 1.5 + phase) + 0.6);
      const stroke = time * (9.5 + i * 0.4) + phase;
      const wrist = beatPower * cos(stroke);
      const tipWave = beatPower * cos(stroke - 0.68);
      const edgeFade = clamp(Math.min(progress, 1 - progress) * 5.5);

      ctx.save();
      ctx.translate(x, y + wrist * 1.1);
      ctx.rotate(-0.18 + 0.12 * sin(time * 1.1 + phase));
      ctx.scale(size, size);
      ctx.globalAlpha = (far ? 0.45 : 0.68) * edgeFade;
      ctx.fill(birdShape);
      for (const side of [-1, 1]) {
        const elbow = side * 4.2 + wrist * 2.4;
        const tip = side * (8.5 - 3 * Math.abs(tipWave)) + tipWave * 6;
        ctx.beginPath();
        ctx.moveTo(2, 0);
        ctx.quadraticCurveTo(3, elbow, -5 + 2.2 * tipWave, tip);
        ctx.quadraticCurveTo(0, elbow, -1.5, 0);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  };
}

/**
 * Sky (Thiên Hải — sky.webp):
 * - Shimmering sunlight glints across the turquoise sea surface
 * - Gentle sunlit cloud wisps drifting eastward across the upper sky
 * - Soft waterfall sea-spray and sunlit air motes along the dragon's path
 */
export function createSkyScene(ctx: Brush, image: HTMLImageElement): (time: number) => void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const styles = getComputedStyle(ctx.canvas);
  const glintColor = readToken(styles, '--surface');
  const goldColor = readToken(styles, '--warning');
  const cloudColor = readToken(styles, '--bg');

  const glints = Array.from({ length: 36 }, (_, i) => {
    const depth = (i * 0.6180339887) % 1; // 0 near horizon, 1 foreground
    return {
      x: ((i * 0.293 + 0.07) % 0.92) + 0.04,
      y: 0.61 + depth * 0.34,
      len: (0.012 + depth * 0.028) * w,
      thick: Math.max(1, (0.8 + depth * 1.4) * (h / 520)),
      speed: 1.4 + (i % 5) * 0.35,
      phase: i * 1.73,
      warm: i % 5 === 0,
    };
  });

  const clouds = [
    { y: 0.14, rx: 0.17, ry: 0.055, speed: 0.007, offset: 0.04, alpha: 0.17 },
    { y: 0.25, rx: 0.21, ry: 0.065, speed: 0.0055, offset: 0.35, alpha: 0.15 },
    { y: 0.10, rx: 0.14, ry: 0.045, speed: 0.009, offset: 0.68, alpha: 0.14 },
    { y: 0.31, rx: 0.16, ry: 0.05, speed: 0.006, offset: 0.88, alpha: 0.12 },
  ];

  return (time: number) => {
    ctx.drawImage(image, 0, 0, w, h);

    // 1. Drifting sunlit cloud wisps
    ctx.save();
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i]!;
      const p = (c.offset + time * c.speed) % 1.35 - 0.15;
      const cx = p * w;
      const cy = (c.y + 0.008 * sin(time * 0.4 + i)) * h;
      const rx = c.rx * w;
      const ry = c.ry * h;
      const fade = clamp(Math.min((p + 0.15) * 4, (1.2 - p) * 4));

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      const grad = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
      grad.addColorStop(0, cloudColor);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = c.alpha * fade;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 2. Sea surface specular glints
    ctx.save();
    ctx.lineCap = 'round';
    for (const g of glints) {
      const shimmer = 0.5 + 0.5 * sin(time * g.speed + g.phase);
      const pulse = shimmer * shimmer;
      if (pulse < 0.08) continue;
      const driftX = g.x * w + sin(time * 0.7 + g.phase) * w * 0.006;
      const y = g.y * h;
      ctx.strokeStyle = g.warm ? goldColor : glintColor;
      ctx.lineWidth = g.thick;
      ctx.globalAlpha = pulse * (g.warm ? 0.32 : 0.55);
      ctx.beginPath();
      ctx.moveTo(driftX - g.len * 0.5 * pulse, y);
      ctx.lineTo(driftX + g.len * 0.5 * pulse, y);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Soft sea-spray mist at waterfall bases + dragon-wake wind motes
    ctx.save();
    for (const [fx, fy, fr] of [
      [0.345, 0.65, 0.055],
      [0.665, 0.70, 0.08],
    ] as const) {
      const cx = fx * w + sin(time * 0.9 + fx * 10) * w * 0.005;
      const cy = fy * h - ((time * 0.015) % 0.02) * h;
      const r = fr * w;
      const grad = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
      grad.addColorStop(0, glintColor);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.16 + 0.05 * sin(time * 1.4 + fx * 8);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = glintColor;
    for (let i = 0; i < 12; i++) {
      const t = (time * 0.09 + i * 0.173) % 1;
      const x = w * (0.10 + t * 0.46);
      const y = h * (0.14 + 0.05 * sin(t * PI * 2 + i) + (i % 3) * 0.025);
      const r = Math.max(1, (w / 900) * (1.2 + (i % 2) * 0.7));
      ctx.globalAlpha = 0.42 * sin(PI * t);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };
}

/**
 * Ember (Tàn Hỏa — ember.webp):
 * - Restrained breathing warmth on the solar eclipse rim & ruined cathedral hearth
 * - Slow low-lying ash smoke drifting through the chasm
 * - Rising glowing embers drifting upward with subtle wind sway
 */
export function createEmberScene(ctx: Brush, image: HTMLImageElement): (time: number) => void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const styles = getComputedStyle(ctx.canvas);
  const accentColor = readToken(styles, '--accent');
  const secondaryColor = readToken(styles, '--secondary');
  const smokeColor = readToken(styles, '--surface-2');

  const embers = Array.from({ length: 30 }, (_, i) => ({
    baseX: ((i * 0.371 + 0.05) % 0.94) + 0.03,
    speed: 0.055 + (i % 5) * 0.018,
    offset: (i * 0.618) % 1,
    swayAmp: 0.012 + (i % 4) * 0.006,
    swayFreq: 1.1 + (i % 3) * 0.45,
    radius: (1.0 + (i % 3) * 0.75) * (w / 1024),
    bright: i % 3 === 0,
  }));

  const smokePlumes = [
    { y: 0.74, rx: 0.24, ry: 0.11, speed: 0.008, offset: 0.10, alpha: 0.22 },
    { y: 0.84, rx: 0.28, ry: 0.12, speed: 0.011, offset: 0.46, alpha: 0.24 },
    { y: 0.64, rx: 0.20, ry: 0.09, speed: 0.0065, offset: 0.78, alpha: 0.18 },
    { y: 0.78, rx: 0.22, ry: 0.10, speed: 0.0095, offset: 0.92, alpha: 0.20 },
  ];

  return (time: number) => {
    ctx.drawImage(image, 0, 0, w, h);

    // 1. Subtle breathing eclipse corona & cathedral window warmth (no flashing)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const eclipsePulse = 0.11 + 0.035 * sin(time * 0.95);
    const ex = w * 0.342;
    const ey = h * 0.145;
    const er = h * 0.24;
    const eGrad = ctx.createRadialGradient(ex, ey, er * 0.35, ex, ey, er);
    eGrad.addColorStop(0, accentColor);
    eGrad.addColorStop(1, 'transparent');
    ctx.globalAlpha = eclipsePulse;
    ctx.fillStyle = eGrad;
    ctx.beginPath();
    ctx.arc(ex, ey, er, 0, PI * 2);
    ctx.fill();

    const navePulse = 0.09 + 0.03 * sin(time * 1.4 + 1.2);
    const nx = w * 0.725;
    const ny = h * 0.33;
    const nr = h * 0.18;
    const nGrad = ctx.createRadialGradient(nx, ny, nr * 0.08, nx, ny, nr);
    nGrad.addColorStop(0, secondaryColor);
    nGrad.addColorStop(1, 'transparent');
    ctx.globalAlpha = navePulse;
    ctx.fillStyle = nGrad;
    ctx.beginPath();
    ctx.arc(nx, ny, nr, 0, PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Slow drifting ash smoke in the lower valley
    ctx.save();
    for (let i = 0; i < smokePlumes.length; i++) {
      const s = smokePlumes[i]!;
      const p = (s.offset + time * s.speed) % 1.35 - 0.15;
      const cx = p * w;
      const cy = (s.y + 0.015 * sin(time * 0.35 + i * 2.1)) * h;
      const rx = s.rx * w;
      const ry = s.ry * h;
      const fade = clamp(Math.min((p + 0.15) * 3.5, (1.2 - p) * 3.5));

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      const grad = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
      grad.addColorStop(0, smokeColor);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = s.alpha * fade;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 3. Rising glowing embers
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < embers.length; i++) {
      const e = embers[i]!;
      const age = (time * e.speed + e.offset) % 1;
      const x = (e.baseX + e.swayAmp * sin(time * e.swayFreq + i * 1.7) + age * 0.04) * w;
      const y = (0.96 - age * 0.84) * h;
      const flicker = 0.62 + 0.38 * sin(time * 4.2 + i * 3.1);
      const alpha = sin(PI * age) * flicker * (e.bright ? 0.82 : 0.56);
      if (alpha <= 0.03) continue;

      ctx.fillStyle = e.bright ? secondaryColor : accentColor;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.9, e.radius * (1 - age * 0.35)), 0, PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };
}

/**
 * Astra (Tinh Đồ — astra.webp):
 * - Delicate twinkling stars anchored inside the arched gothic windows
 * - Arcane light motes orbiting along tilted elliptical paths around the armillary crystal
 * - Gentle breathing glow on the central prism and desk candles
 */
export function createAstraScene(ctx: Brush, image: HTMLImageElement): (time: number) => void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const styles = getComputedStyle(ctx.canvas);
  const accentColor = readToken(styles, '--accent');
  const goldColor = readToken(styles, '--secondary');
  const starColor = readToken(styles, '--ink');

  // Stars anchored inside the starry gothic windows on the left half
  const stars = Array.from({ length: 26 }, (_, i) => ({
    x: 0.12 + ((i * 0.431) % 0.25),
    y: 0.08 + ((i * 0.618) % 0.50),
    r: (0.9 + (i % 3) * 0.55) * (w / 1024),
    speed: 1.3 + (i % 5) * 0.45,
    phase: i * 1.9,
    cross: i % 4 === 0,
  }));

  // Armillary crystal center in astra.webp
  const centerX = w * 0.66;
  const centerY = h * 0.257;

  // 3 tilted orbital rings matching the brass armillary sphere geometry
  const orbits = [
    { rx: w * 0.155, ry: h * 0.12, tilt: -0.28, speed: 0.34, count: 7, gold: false },
    { rx: w * 0.195, ry: h * 0.095, tilt: 0.42, speed: -0.25, count: 7, gold: true },
    { rx: w * 0.12, ry: h * 0.175, tilt: 0.15, speed: 0.42, count: 6, gold: false },
  ];

  // Desk candles
  const candles = [
    { x: 0.026, y: 0.545 },
    { x: 0.066, y: 0.618 },
    { x: 0.483, y: 0.778 },
  ];

  return (time: number) => {
    ctx.drawImage(image, 0, 0, w, h);

    // 1. Twinkling observatory stars
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of stars) {
      const twinkle = 0.28 + 0.72 * Math.pow(0.5 + 0.5 * sin(time * s.speed + s.phase), 2);
      const sx = s.x * w;
      const sy = s.y * h;
      ctx.fillStyle = starColor;
      ctx.globalAlpha = twinkle * 0.72;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(0.8, s.r), 0, PI * 2);
      ctx.fill();

      if (s.cross && twinkle > 0.55) {
        const arm = s.r * 3.4 * twinkle;
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = Math.max(0.8, s.r * 0.65);
        ctx.globalAlpha = twinkle * 0.45;
        ctx.beginPath();
        ctx.moveTo(sx - arm, sy);
        ctx.lineTo(sx + arm, sy);
        ctx.moveTo(sx, sy - arm);
        ctx.lineTo(sx, sy + arm);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 2. Central crystal breathing aura + orbiting arcane motes
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const crystalRadius = h * (0.16 + 0.015 * sin(time * 1.3));
    const cGrad = ctx.createRadialGradient(centerX, centerY, crystalRadius * 0.06, centerX, centerY, crystalRadius);
    cGrad.addColorStop(0, accentColor);
    cGrad.addColorStop(1, 'transparent');
    ctx.globalAlpha = 0.17 + 0.05 * sin(time * 1.3);
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.arc(centerX, centerY, crystalRadius, 0, PI * 2);
    ctx.fill();

    for (let ringIdx = 0; ringIdx < orbits.length; ringIdx++) {
      const ring = orbits[ringIdx]!;
      const cosT = cos(ring.tilt);
      const sinT = sin(ring.tilt);
      for (let i = 0; i < ring.count; i++) {
        const angle = time * ring.speed + (i / ring.count) * PI * 2 + ringIdx * 1.1;
        const lx = cos(angle) * ring.rx;
        const ly = sin(angle) * ring.ry;
        const x = centerX + lx * cosT - ly * sinT;
        const y = centerY + lx * sinT + ly * cosT;
        // Depth cue: front half brighter and slightly larger
        const depth = 0.5 + 0.5 * sin(angle);
        const r = Math.max(1.0, (1.2 + depth * 1.4) * (w / 1024));
        ctx.fillStyle = ring.gold ? goldColor : accentColor;
        ctx.globalAlpha = 0.25 + depth * 0.58;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // 3. Soft candle halos
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i]!;
      const cx = c.x * w;
      const cy = c.y * h;
      const r = h * 0.055;
      const grad = ctx.createRadialGradient(cx, cy, r * 0.05, cx, cy, r);
      grad.addColorStop(0, goldColor);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.16 + 0.05 * sin(time * 3.1 + i * 2.4);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };
}

export function createThemeBannerScene(
  theme: AmbientTheme,
  ctx: Brush,
  image: HTMLImageElement,
): (time: number) => void {
  switch (theme) {
    case 'ink':
      return createInkScene(ctx, image);
    case 'sky':
      return createSkyScene(ctx, image);
    case 'ember':
      return createEmberScene(ctx, image);
    case 'astra':
      return createAstraScene(ctx, image);
  }
}
