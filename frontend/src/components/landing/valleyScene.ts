import { renderPainting } from '../../design-system/painting';

// Coordinates are in valley.webp's 1672 × 941 artboard. The empty backdrop
// starts at (768, 0). Keep the original paper, architecture and ground fixed.
type Brush = CanvasRenderingContext2D;
const { sin, cos } = Math;
const clamp = (x: number) => Math.max(0, Math.min(1, x));

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d')!;
}

const traveler = `M1233 376 Q1212 379 1205 405 L1194 427 L1196 433
  Q1181 439 1189 443 L1177 483 L1182 488 L1178 504 L1171 514 L1172 523
  L1161 554 L1163 558 Q1150 584 1170 578 L1181 552 L1186 550 L1177 649
  L1183 652 L1179 680 L1188 679 L1185 723 L1164 731 Q1159 743 1206 742
  L1208 678 L1218 662 L1217 650 L1224 649 L1227 679 L1237 680 L1240 720
  Q1235 744 1259 738 L1259 720 L1256 679 L1263 677 L1267 708 L1301 698
  Q1315 724 1372 685 Q1401 663 1416 690 Q1450 695 1472 655 L1461 648
  Q1507 606 1521 650 Q1537 620 1465 594 Q1489 579 1497 558
  Q1520 531 1567 557 Q1570 564 1585 562 Q1614 557 1615 577
  Q1618 550 1564 534 Q1559 498 1517 503 L1483 502 Q1445 476 1374 504
  Q1359 477 1303 483 L1276 450 L1285 448 L1273 437 L1259 435 L1256 426
  Q1264 423 1248 411 Q1248 390 1233 376 Z`;
const lantern = 'M1164 572 Q1150 580 1162 592 L1147 603 L1148 639 L1165 650 L1180 639 L1181 602 L1166 592 Q1179 576 1164 572 Z';
const crown = `M1250 0 H1672 V469 H1630 V408 L1490 442 L1422 400 L1469 337
  L1536 346 L1528 304 L1600 302 L1620 274 L1652 282 L1630 243 L1554 273
  L1498 223 L1550 174 L1470 151 L1483 100 L1370 108 L1410 39 L1250 36 Z`;
const flags = [[1315, 50, 54], [1422, 145, 44], [1198, 182, 36], [1002, 259, 37]] as const;
const petals = [[1390, 428, 36, 24], [1480, 454, 34, 30], [1609, 502, 19, 19],
  [1633, 522, 34, 30], [1554, 576, 25, 20], [1072, 656, 30, 29]] as const;

// Extract the original ink and pigment once. The pale sky between twigs
// remains transparent as branches pivot and fabric lifts away from the cliff.
function removePaper(layer: Brush, x: number, width: number) {
  const pixels = layer.getImageData(x, 0, width, layer.canvas.height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const red = data[i]!, green = data[i + 1]!;
    data[i + 3] = data[i + 3]! * clamp(Math.max((red - green - 33) / 24, (149 - green) / 40));
  }
  layer.putImageData(pixels, x, 0);
}

function pigment(image: HTMLCanvasElement, x: number, y: number, width: number, height: number, outline?: string) {
  const layer = surface(width, height);
  layer.translate(-x, -y);
  if (outline) layer.clip(new Path2D(outline));
  layer.drawImage(image, 0, 0);
  removePaper(layer, 0, width);
  return layer.canvas;
}

function scenery(image: HTMLCanvasElement, backdrop: HTMLCanvasElement) {
  const base = surface(1672, 941);
  base.drawImage(image, 0, 0);
  const mask = surface(904, 752);
  mask.translate(-768, 0);
  const clear = new Path2D(crown + traveler + lantern);
  // Keep the painted edge of the sun between the two groups of swallows.
  clear.addPath(new Path2D('M987 185 L1024 150 L1068 139 L1090 171 L1065 199 Z M1115 194 L1177 175 L1145 190 Z'));
  for (const [x, y, w, h] of petals) clear.rect(x + 6, y + 6, w - 12, h - 12);
  mask.lineJoin = 'round';
  mask.lineWidth = 16;
  mask.shadowColor = String(mask.fillStyle);
  mask.shadowBlur = 8;
  mask.fill(clear);
  mask.stroke(clear);
  mask.shadowBlur = 0;
  for (const [x, y, width] of flags) mask.fillRect(x, y, width, 17);
  mask.globalCompositeOperation = 'source-in';
  mask.drawImage(backdrop, 768, 0);
  base.drawImage(mask.canvas, 768, 0);
  return base.canvas;
}

function pivot(ctx: Brush, x: number, y: number, angle: number) {
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.translate(-x, -y);
}

function makeTraveler(image: HTMLCanvasElement, light: string) {
  const body = surface(480, 380);
  body.translate(-1140, -370);
  const outline = new Path2D(traveler);
  body.fill(outline);
  body.save();
  body.beginPath();
  body.rect(1264, 370, 356, 380);
  body.clip();
  body.lineWidth = 13;
  body.lineJoin = 'round';
  body.stroke(outline);
  body.restore();
  body.globalCompositeOperation = 'source-in';
  body.drawImage(image, 0, 0);
  removePaper(body, 124, 356);
  // Composite the strips before rotating the figure to avoid seams between them.
  const cloth = surface(480, 440);
  cloth.drawImage(body.canvas, 0, 0, 100, 380, 0, 30, 100, 380);
  const lamp = new Path2D(lantern);
  return (ctx: Brush, time: number, wind: number) => {
    ctx.save();
    pivot(ctx, 1215, 733, .007 * wind + .003 * sin(time * 1.4));
    ctx.translate(0, 733);
    ctx.scale(1, 1 + .004 * sin(time * 1.65));
    ctx.translate(0, -733);

    // The handle hangs from the wrist and lags behind the shoulder.
    ctx.save();
    pivot(ctx, 1165, 576, -.045 - .054 * sin(time * 2.65 - .8) - .022 * wind);
    ctx.save();
    ctx.clip(lamp);
    ctx.drawImage(image, 1140, 570, 44, 83, 1140, 570, 44, 83);
    ctx.restore();
    const glow = ctx.createRadialGradient(1164, 621, 1, 1164, 621, 45);
    glow.addColorStop(0, light);
    glow.addColorStop(1, 'transparent');
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = .38 + .09 * sin(time * 6) + .06 * sin(time * 11);
    ctx.fillStyle = glow;
    ctx.fillRect(1119, 576, 90, 90);
    ctx.restore();

    // Pin the fabric at the shoulder. A gust travels to the trailing edge.
    // Top and lower folds respond out of phase, so the lining rolls into view.
    cloth.clearRect(100, 0, 380, 440);
    for (let i = 0; i < 380; i++) {
      const reach = i / 380;
      const wave = time * 3.45 - reach * 7;
      const lift = reach * (12 * sin(wave) + 5 * sin(wave * 1.74) - 11 * wind);
      const roll = reach * (13 * sin(wave - 1.4) - 6 * cos(wave * 1.56));
      cloth.drawImage(body.canvas, i + 100, 0, 1, 380, i + 100, 30 + lift, 1, 380 + roll);
    }
    ctx.drawImage(cloth.canvas, 1140, 340);
    ctx.restore();
  };
}

function makeTree(image: HTMLCanvasElement) {
  const branches = pigment(image, 1250, 0, 422, 469, crown);
  return (ctx: Brush, time: number, wind: number) => {
    ctx.save();
    pivot(ctx, 1672, 225, .018 * wind + .007 * sin(time * 2.1));
    ctx.drawImage(branches, 0, 0, 422, 270, 1250, 0, 422, 270);
    ctx.restore();
    ctx.save();
    pivot(ctx, 1672, 342, .035 * wind + .016 * sin(time * 2.65 - .9));
    ctx.drawImage(branches, 0, 270, 422, 199, 1250, 270, 422, 199);
    ctx.restore();
  };
}

function makeFlags(image: HTMLCanvasElement) {
  const ribbons = flags.map(([x, y, width]) => ({ x, y, width, ink: pigment(image, x, y, width, 17) }));
  return (ctx: Brush, time: number, wind: number) => {
    for (const { x, y, width, ink } of ribbons) {
      for (let i = 0; i < width; i++) {
        const dy = i / width * (3.3 * sin(time * 5 - i * .18 + x) - wind * 1.7);
        ctx.drawImage(ink, i, 0, 1, 17, x + i, y + dy, 1, 17);
      }
    }
  };
}

function makeLeaves(image: HTMLCanvasElement) {
  const leaves = petals.map(([x, y, w, h]) => pigment(image, x, y, w, h));
  return (ctx: Brush, time: number, wind: number) => {
    for (let i = 0; i < 14; i++) {
      const leaf = leaves[i % leaves.length]!;
      const age = (time / (6 + i % 4) + i * .382) % 1;
      const spin = age * 11 + i;
      const x = 857 + (i * 159 % 680) + age * 345 + 22 * sin(spin) + wind * 8;
      const y = 152 + (i * 113 % 320) + age * 214 + 32 * cos(spin);
      const size = .34 + (i % 5) * .15;
      ctx.save();
      ctx.globalAlpha = clamp(Math.min(age, 1 - age) * 6);
      ctx.translate(x, y);
      ctx.rotate(spin * .57);
      ctx.scale(size, size * (.66 + .34 * sin(spin * 1.3)));
      ctx.drawImage(leaf, -leaf.width / 2, -leaf.height / 2);
      ctx.restore();
    }
  };
}

function makeFlock(ink: string) {
  const swallow = new Path2D('M-9 -3 L-2 -1 Q2 -3 5 -1 L8 0 L5 1 Q3 3 -2 1 L-8 4 L-5 0 Z');
  return (ctx: Brush, time: number) => {
    ctx.save();
    ctx.fillStyle = ink;
    for (let i = 0; i < 12; i++) {
      const phase = i * 2.4;
      const far = i > 5;
      const progress = (time / 14 + (far ? .89 : .39) + .048 * (i % 6) + .025 * sin(phase)) % 1;
      const x = 784 + progress * 500;
      const y = 173 + 30 * sin(phase) - 52 * progress + 24 * sin(5 * progress - 1) + 6 * sin(time * 1.6 + phase);
      const size = (far ? .67 : 1.04) + .18 * cos(phase);
      const beats = clamp(1.6 * sin(time * 1.85 + phase) + .7);
      const stroke = time * (11 + i * .35) + phase;
      const wrist = beats * cos(stroke);
      const tips = beats * cos(stroke - .72);
      ctx.save();
      ctx.translate(x, y + wrist * 1.4);
      ctx.rotate(-.14 + .18 * sin(time * 1.4 + phase));
      ctx.scale(size, size);
      ctx.globalAlpha = (far ? .58 : .8) * clamp(Math.min(progress, 1 - progress) * 6);
      ctx.fill(swallow);
      // Separate shoulder and wrist beats, then hold both wings out to glide.
      for (const side of [-1, 1]) {
        const elbow = side * 5 + wrist * 3;
        const tip = side * (10 - 4 * Math.abs(tips)) + tips * 8;
        ctx.beginPath();
        ctx.moveTo(3, 0);
        ctx.quadraticCurveTo(4, elbow, -6 + 3 * tips, tip);
        ctx.quadraticCurveTo(0, elbow, -2, 0);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  };
}

function makeFalls(paper: string) {
  const water = new Path2D('M1094 391 Q1068 392 1059 494 L1086 497 Q1093 401 1094 391 Z M1045 568 Q1029 588 1029 632 H1044 L1053 565 Z');
  return (ctx: Brush, time: number) => {
    ctx.save();
    ctx.clip(water);
    ctx.strokeStyle = paper;
    ctx.lineCap = 'round';
    for (let i = 0; i < 24; i++) {
      const near = i >= 16;
      const t = (time * (.81 + .1 * (i % 4)) + .618 * i) % 1;
      const x = (near ? 1042 : 1084) + 8 * sin(i * 7) - (near ? 12 : 20) * t;
      const y = (near ? 568 : 393) + (near ? 62 : 100) * t * t;
      ctx.globalAlpha = .46 * sin(Math.PI * t);
      ctx.lineWidth = 1 + i % 3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 2, y + 5 + 18 * t);
      ctx.stroke();
    }
    ctx.restore();
  };
}

export function createValleyScene(ctx: Brush, poster: HTMLImageElement, background: HTMLImageElement) {
  const image = renderPainting(poster);
  const backdrop = renderPainting(background);
  const styles = getComputedStyle(ctx.canvas);
  const base = scenery(image, backdrop);
  const layers = [
    makeFlags(image), makeFlock(styles.getPropertyValue('--cover-type')), makeFalls(styles.getPropertyValue('--cover-sheet')),
    makeTree(image), makeTraveler(image, styles.getPropertyValue('--cover-glow')), makeLeaves(image),
  ];
  return (time: number) => {
    const wind = .74 * sin(time * 1.52) + .35 * sin(time * 2.83 - 1) + .24 * sin(time * .67);
    ctx.drawImage(base, 0, 0);
    for (const draw of layers) draw(ctx, time, wind);
  };
}
