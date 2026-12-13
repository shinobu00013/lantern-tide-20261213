// Lantern Tide art: every pixel is drawn with canvas paths at runtime —
// no image files. The scene lerps from a peach dusk to a lantern-lit night
// as `evening` goes 0 -> 1, and the fish are drawn species by species.

const W = 1280;
const H = 720;
const WATER_Y = 438;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(c1, c2, t) {
  const a = hexRgb(c1), b = hexRgb(c2);
  const r = Math.round(lerp(a[0], b[0], t));
  const g = Math.round(lerp(a[1], b[1], t));
  const bl = Math.round(lerp(a[2], b[2], t));
  return `rgb(${r},${g},${bl})`;
}
function rgba(hex, alpha) {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, { fill = "rgba(10,16,34,0.88)", stroke = "rgba(255,196,110,0.45)", r = 16 } = {}) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 6;
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, { size = 16, color = "#f6e7c8", align = "left", weight = "", font = "Georgia, serif", alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `${weight} ${size}px ${font}`.trim();
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

function meter(ctx, x, y, w, h, frac, { from = "#ffb35c", to = "#ff7847", back = "rgba(255,255,255,0.14)", stroke = "rgba(255,220,170,0.5)" } = {}) {
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = back;
  ctx.fill();
  const fw = Math.max(0, Math.min(1, frac)) * w;
  if (fw > 2) {
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, from);
    grad.addColorStop(1, to);
    roundRect(ctx, x, y, fw, h, h / 2);
    ctx.fillStyle = grad;
    ctx.fill();
  }
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1;
  ctx.stroke();
}

// Deterministic pseudo-random from an integer seed, for stars and pines.
function seeded(n) {
  let x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function drawSky(ctx, evening, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, WATER_Y + 30);
  grad.addColorStop(0, mix("#3d4a7a", "#070d26", evening));
  grad.addColorStop(0.42, mix("#8a5a7d", "#16204a", evening));
  grad.addColorStop(0.72, mix("#e07a4e", "#2c2a55", evening));
  grad.addColorStop(1, mix("#ffc06b", "#4a3a63", evening));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, WATER_Y + 2);

  // Setting sun, sinking as the evening deepens.
  const sunX = 952, sunY = lerp(352, 452, evening);
  if (evening < 0.92) {
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 240);
    glow.addColorStop(0, `rgba(255,214,140,${0.75 * (1 - evening)})`);
    glow.addColorStop(0.35, `rgba(255,150,80,${0.32 * (1 - evening)})`);
    glow.addColorStop(1, "rgba(255,120,60,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 260, sunY - 260, 520, 520);
    ctx.beginPath();
    ctx.arc(sunX, sunY, 44, 0, Math.PI * 2);
    ctx.fillStyle = mix("#ffe9b0", "#ff9a5c", evening);
    ctx.fill();
  }

  // Moon rising opposite, with a soft halo.
  const moonX = 1085, moonY = lerp(150, 92, evening);
  const halo = ctx.createRadialGradient(moonX, moonY, 10, moonX, moonY, 130);
  halo.addColorStop(0, `rgba(220,232,255,${0.16 + evening * 0.3})`);
  halo.addColorStop(1, "rgba(220,232,255,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(moonX - 140, moonY - 140, 280, 280);
  ctx.beginPath();
  ctx.arc(moonX, moonY, 30, 0, Math.PI * 2);
  ctx.fillStyle = mix("#e8e2cc", "#f7f3df", evening);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(moonX - 13, moonY - 7, 25, 0, Math.PI * 2);
  ctx.fillStyle = mix("#7d6483", "#0d1533", evening);
  ctx.globalAlpha = 0.55 + evening * 0.4;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Stars fade in with the night; a few twinkle.
  for (let i = 0; i < 150; i++) {
    const sx = seeded(i * 3 + 1) * W;
    const sy = seeded(i * 3 + 2) * 330;
    const tw = 0.55 + 0.45 * Math.sin(time * (1 + seeded(i) * 2) + i);
    const a = evening * tw * (0.35 + seeded(i * 7) * 0.65);
    if (a <= 0.02) continue;
    ctx.fillStyle = `rgba(240,244,255,${a.toFixed(3)})`;
    const r = seeded(i * 11) > 0.92 ? 2 : 1.2;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Aurora ribbons on the deepest nights.
  if (evening > 0.62) {
    const strength = (evening - 0.62) / 0.38;
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      for (let x = 0; x <= W; x += 16) {
        const y = 58 + band * 34 + Math.sin(x / 210 + time * 0.25 + band * 1.7) * 22
          + Math.sin(x / 67 - time * 0.4) * 6;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      for (let x = W; x >= 0; x -= 16) {
        const y = 118 + band * 34 + Math.sin(x / 210 + time * 0.25 + band * 1.7) * 22;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      const colors = ["rgba(90,255,190,", "rgba(120,200,255,", "rgba(190,140,255,"];
      ctx.fillStyle = `${colors[band]}${(0.1 * strength).toFixed(3)})`;
      ctx.fill();
    }
  }

  // Drifting dusk clouds, lit from below early on.
  for (let i = 0; i < 7; i++) {
    const cx = ((seeded(i * 13) * 1500 + time * (4 + i)) % 1500) - 110;
    const cy = 52 + seeded(i * 17) * 190;
    const cw = 130 + seeded(i * 19) * 190;
    ctx.fillStyle = evening < 0.5
      ? `rgba(255,${170 - Math.round(evening * 90)},140,${0.16 - evening * 0.1})`
      : `rgba(40,48,90,${0.12 + evening * 0.14})`;
    for (let puff = 0; puff < 4; puff++) {
      ctx.beginPath();
      ctx.ellipse(cx + puff * cw * 0.22, cy + Math.sin(puff * 2.1 + i) * 6,
        cw * (0.34 - puff * 0.045), 13 + seeded(i + puff) * 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function ridge(ctx, baseY, amp, seedBase, color) {
  ctx.beginPath();
  ctx.moveTo(0, WATER_Y + 2);
  for (let x = 0; x <= W; x += 14) {
    const y = baseY
      - Math.abs(Math.sin(x / 260 + seedBase)) * amp
      - Math.sin(x / 83 + seedBase * 2) * amp * 0.32
      - seeded(Math.floor(x / 14) + seedBase * 100) * 7;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, WATER_Y + 2);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function pine(ctx, x, baseY, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x - 1.5, baseY - h * 0.22, 3, h * 0.22);
  for (let tier = 0; tier < 3; tier++) {
    const tw = h * (0.42 - tier * 0.1);
    const ty = baseY - h * (0.16 + tier * 0.27);
    ctx.beginPath();
    ctx.moveTo(x - tw / 2, ty);
    ctx.lineTo(x + tw / 2, ty);
    ctx.lineTo(x, ty - h * 0.4);
    ctx.closePath();
    ctx.fill();
  }
}

function drawShore(ctx, evening) {
  ridge(ctx, 392, 118, 1.3, mix("#5d4a72", "#141c3d", evening));
  ridge(ctx, 424, 74, 4.1, mix("#42365c", "#0e1631", evening));
  // Far shore pines.
  const pineColor = mix("#2e2a4a", "#0a1128", evening);
  for (let i = 0; i < 46; i++) {
    const x = seeded(i * 23) * W;
    if (x > 330 && x < 560) continue; // keep the cast lane open
    pine(ctx, x, WATER_Y + 2, 26 + seeded(i * 29) * 44, pineColor);
  }
  // A distant lighthouse-ish watchtower with a blinking lamp, right shore.
  const tx = 1196;
  ctx.fillStyle = mix("#332b4e", "#0b1229", evening);
  ctx.fillRect(tx, 330, 16, WATER_Y - 330);
  ctx.beginPath();
  ctx.moveTo(tx - 5, 332); ctx.lineTo(tx + 21, 332); ctx.lineTo(tx + 8, 312);
  ctx.closePath(); ctx.fill();
  const blink = 0.35 + 0.65 * Math.max(0, Math.sin(performance.now() / 900));
  const lamp = ctx.createRadialGradient(tx + 8, 340, 2, tx + 8, 340, 42);
  lamp.addColorStop(0, `rgba(255,220,150,${0.85 * blink})`);
  lamp.addColorStop(1, "rgba(255,220,150,0)");
  ctx.fillStyle = lamp;
  ctx.fillRect(tx - 36, 298, 88, 88);
  ctx.fillStyle = "#ffe6ae";
  ctx.beginPath(); ctx.arc(tx + 8, 340, 4, 0, Math.PI * 2); ctx.fill();
}

function drawWater(ctx, evening, time, glowStrength) {
  const grad = ctx.createLinearGradient(0, WATER_Y, 0, H);
  grad.addColorStop(0, mix("#b0624f", "#1d2a52", evening));
  grad.addColorStop(0.1, mix("#6d5570", "#16244a", evening));
  grad.addColorStop(0.45, mix("#33506e", "#0d1d3d", evening));
  grad.addColorStop(1, mix("#16283f", "#050f24", evening));
  ctx.fillStyle = grad;
  ctx.fillRect(0, WATER_Y, W, H - WATER_Y);

  // Sun / moon glitter path.
  const pathX = evening < 0.55 ? 952 : 1085;
  for (let i = 0; i < 90; i++) {
    const yy = WATER_Y + 6 + seeded(i * 31) * 210;
    const spread = 26 + (yy - WATER_Y) * 0.55;
    const xx = pathX + (seeded(i * 37 + Math.floor(time * 2)) - 0.5) * spread * 2;
    const wob = Math.sin(time * 2.2 + i * 1.7) * 6;
    const alpha = (1 - (yy - WATER_Y) / 260) * (evening < 0.55 ? 0.5 : 0.34);
    ctx.strokeStyle = evening < 0.55
      ? `rgba(255,205,130,${alpha.toFixed(3)})`
      : `rgba(205,225,255,${alpha.toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(xx + wob, yy);
    ctx.lineTo(xx + wob + 12 + seeded(i * 41) * 26, yy);
    ctx.stroke();
  }

  // General surface shimmer.
  for (let i = 0; i < 70; i++) {
    const yy = WATER_Y + 4 + seeded(i * 43) * 250;
    const xx = (seeded(i * 47) * W + Math.sin(time * 0.7 + i) * 14 + W) % W;
    ctx.strokeStyle = `rgba(190,220,255,${(0.05 + seeded(i) * 0.09).toFixed(3)})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(xx, yy);
    ctx.lineTo(xx + 16 + seeded(i * 53) * 34, yy);
    ctx.stroke();
  }

  // Lantern light spilling from the houseboat.
  const spill = ctx.createRadialGradient(215, WATER_Y + 26, 10, 215, WATER_Y + 26, 330 * glowStrength);
  spill.addColorStop(0, `rgba(255,190,100,${0.34 * Math.min(1.4, glowStrength)})`);
  spill.addColorStop(0.55, `rgba(255,160,80,${0.13 * Math.min(1.4, glowStrength)})`);
  spill.addColorStop(1, "rgba(255,150,70,0)");
  ctx.fillStyle = spill;
  ctx.fillRect(0, WATER_Y, 640, H - WATER_Y);

  // Underwater light shafts under the boat.
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 4; i++) {
    const sx = 130 + i * 62 + Math.sin(time * 0.6 + i * 1.9) * 10;
    const shaft = ctx.createLinearGradient(0, WATER_Y, 0, H);
    shaft.addColorStop(0, `rgba(255,205,130,${0.1 * glowStrength})`);
    shaft.addColorStop(1, "rgba(255,205,130,0)");
    ctx.fillStyle = shaft;
    ctx.beginPath();
    ctx.moveTo(sx, WATER_Y);
    ctx.lineTo(sx + 34, WATER_Y);
    ctx.lineTo(sx + 78, H);
    ctx.lineTo(sx - 8, H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Mist bands hugging the surface.
  for (let i = 0; i < 3; i++) {
    const my = WATER_Y - 6 + i * 15;
    const drift = Math.sin(time * 0.16 + i * 2.2) * 60;
    const mist = ctx.createLinearGradient(0, my - 12, 0, my + 14);
    mist.addColorStop(0, "rgba(230,235,250,0)");
    mist.addColorStop(0.5, `rgba(230,235,250,${0.1 + evening * 0.07})`);
    mist.addColorStop(1, "rgba(230,235,250,0)");
    ctx.fillStyle = mist;
    ctx.fillRect(-80 + drift, my - 12, W + 160, 26);
  }

  // Surface line.
  ctx.strokeStyle = `rgba(255,230,190,${0.35 + (1 - evening) * 0.3})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 10) {
    const y = WATER_Y + Math.sin(x / 46 + time * 1.6) * 1.6;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

// One fish, facing +x when dir=1. `len` is nose-to-tail in pixels.
function drawFish(ctx, x, y, len, dir, species, time, { alpha = 1, struggle = 0, silhouette = false } = {}) {
  const hgt = len * (species.pattern === "eel" ? 0.16 : 0.34);
  const wiggle = Math.sin(time * (6 + struggle * 9) + x * 0.02) * (0.1 + struggle * 0.22);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  ctx.rotate(wiggle * 0.35);
  ctx.globalAlpha = alpha;

  const body = silhouette ? "#2a4470" : species.body;
  const belly = silhouette ? "#3a5a8c" : species.belly;
  const fin = silhouette ? "#1d3257" : species.fin;
  const accent = silhouette ? "#54749f" : species.accent;

  if (species.pattern === "eel") {
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const ex = len / 2 - t * len;
      const ey = Math.sin(t * 7 - time * 7) * hgt * (0.4 + t * 0.9);
      if (i === 0) ctx.moveTo(ex, ey); else ctx.lineTo(ex, ey);
    }
    ctx.strokeStyle = body;
    ctx.lineWidth = hgt * 1.5;
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const ex = len / 2 - t * len;
      const ey = Math.sin(t * 7 - time * 7) * hgt * (0.4 + t * 0.9) - hgt * 0.5;
      if (i === 0) ctx.moveTo(ex, ey); else ctx.lineTo(ex, ey);
    }
    ctx.stroke();
  } else {
    // Tail fin, swept by the wiggle.
    ctx.beginPath();
    ctx.moveTo(-len * 0.34, 0);
    ctx.quadraticCurveTo(-len * 0.52, -hgt * (0.75 + wiggle), -len * 0.58, -hgt * 0.95);
    ctx.quadraticCurveTo(-len * 0.48, 0, -len * 0.58, hgt * 0.95);
    ctx.quadraticCurveTo(-len * 0.52, hgt * (0.75 - wiggle), -len * 0.34, 0);
    ctx.closePath();
    ctx.fillStyle = fin;
    ctx.globalAlpha = alpha * 0.92;
    ctx.fill();
    ctx.globalAlpha = alpha;

    // Body.
    const grad = ctx.createLinearGradient(0, -hgt / 2, 0, hgt / 2);
    grad.addColorStop(0, body);
    grad.addColorStop(0.62, body);
    grad.addColorStop(1, belly);
    ctx.beginPath();
    ctx.moveTo(len * 0.5, 0);
    ctx.quadraticCurveTo(len * 0.28, -hgt * 0.58, -len * 0.08, -hgt * 0.5);
    ctx.quadraticCurveTo(-len * 0.34, -hgt * 0.34, -len * 0.4, 0);
    ctx.quadraticCurveTo(-len * 0.34, hgt * 0.34, -len * 0.08, hgt * 0.5);
    ctx.quadraticCurveTo(len * 0.28, hgt * 0.58, len * 0.5, 0);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Pattern, clipped to the body.
    ctx.save();
    ctx.clip();
    if (species.pattern === "stripe") {
      ctx.strokeStyle = accent;
      ctx.lineWidth = hgt * 0.16;
      ctx.beginPath();
      ctx.moveTo(-len * 0.42, hgt * 0.05);
      ctx.quadraticCurveTo(0, -hgt * 0.12, len * 0.46, -hgt * 0.02);
      ctx.stroke();
    } else if (species.pattern === "bands") {
      ctx.fillStyle = accent;
      ctx.globalAlpha = alpha * 0.5;
      for (let i = 0; i < 4; i++) ctx.fillRect(-len * 0.3 + i * len * 0.18, -hgt / 2, len * 0.07, hgt);
      ctx.globalAlpha = alpha;
    } else if (species.pattern === "spots" || species.pattern === "stars") {
      ctx.fillStyle = accent;
      for (let i = 0; i < 16; i++) {
        const px = -len * 0.36 + seeded(i * 3 + len) * len * 0.78;
        const py = -hgt * 0.42 + seeded(i * 5 + len) * hgt * 0.7;
        ctx.beginPath();
        ctx.arc(px, py, species.pattern === "stars" ? 2.1 : 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (species.pattern === "koi") {
      ctx.fillStyle = accent;
      for (let i = 0; i < 5; i++) {
        const px = -len * 0.32 + seeded(i * 7 + 2) * len * 0.72;
        const py = -hgt * 0.36 + seeded(i * 11 + 4) * hgt * 0.66;
        ctx.beginPath();
        ctx.ellipse(px, py, len * 0.11, hgt * 0.24, i, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (species.pattern === "scales") {
      ctx.strokeStyle = accent;
      ctx.globalAlpha = alpha * 0.55;
      ctx.lineWidth = 1.6;
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 6; col++) {
          ctx.beginPath();
          ctx.arc(-len * 0.32 + col * len * 0.13 + (row % 2) * 6, -hgt * 0.3 + row * hgt * 0.3, hgt * 0.2, 0.15 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = alpha;
    } else if (species.pattern === "aurora") {
      const bands = ["rgba(110,255,200,0.75)", "rgba(120,200,255,0.7)", "rgba(200,150,255,0.75)"];
      bands.forEach((color, i) => {
        ctx.strokeStyle = silhouette ? accent : color;
        ctx.lineWidth = hgt * 0.17;
        ctx.beginPath();
        ctx.moveTo(-len * 0.44, hgt * (0.22 - i * 0.2));
        ctx.quadraticCurveTo(0, -hgt * (0.3 - i * 0.16), len * 0.46, hgt * (0.05 - i * 0.18));
        ctx.stroke();
      });
    }
    // Back sheen.
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.beginPath();
    ctx.ellipse(len * 0.05, -hgt * 0.34, len * 0.34, hgt * 0.13, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Dorsal + pectoral fins.
    ctx.beginPath();
    ctx.moveTo(-len * 0.12, -hgt * 0.46);
    ctx.quadraticCurveTo(len * 0.02, -hgt * 0.85, len * 0.16, -hgt * 0.44);
    ctx.closePath();
    ctx.fillStyle = fin;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(len * 0.16, hgt * 0.18);
    ctx.quadraticCurveTo(len * 0.02, hgt * 0.62, -len * 0.06, hgt * 0.3);
    ctx.closePath();
    ctx.globalAlpha = alpha * 0.9;
    ctx.fill();
    ctx.globalAlpha = alpha;

    // Gill curve.
    ctx.strokeStyle = "rgba(0,0,0,0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(len * 0.3, 0, hgt * 0.42, -1.1, 1.1);
    ctx.stroke();
  }

  // Eye + mouth (catfish get whiskers).
  const eyeX = len * 0.36, eyeY = -hgt * 0.14;
  ctx.beginPath(); ctx.arc(eyeX, eyeY, Math.max(2.4, len * 0.035), 0, Math.PI * 2);
  ctx.fillStyle = "#10131f"; ctx.fill();
  ctx.beginPath(); ctx.arc(eyeX + 1.2, eyeY - 1.2, Math.max(1, len * 0.013), 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff"; ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.45)";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(len * 0.47, hgt * 0.06, len * 0.045, 0.4, 2.4);
  ctx.stroke();
  if (species.id === "starback-catfish") {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(len * 0.46, hgt * 0.1 * s);
      ctx.quadraticCurveTo(len * 0.62, hgt * 0.34 * s, len * 0.72, hgt * 0.2 * s);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// The little houseboat: hull, cabin, string of lanterns, crates, and the
// fisher whose rod the game logic aims. Returns the hand position.
function drawBoat(ctx, time, evening, glowStrength, lean) {
  const bob = Math.sin(time * 1.1) * 3;
  const baseY = WATER_Y + 14 + bob;
  ctx.save();
  ctx.translate(0, bob * 0.4);

  // Reflection smear under the hull.
  ctx.fillStyle = "rgba(20,16,34,0.35)";
  ctx.beginPath();
  ctx.ellipse(215, WATER_Y + 44, 185, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hull.
  const hull = ctx.createLinearGradient(0, baseY - 46, 0, baseY + 26);
  hull.addColorStop(0, "#6e4630");
  hull.addColorStop(0.55, "#54331f");
  hull.addColorStop(1, "#38200f");
  ctx.beginPath();
  ctx.moveTo(52, baseY - 44);
  ctx.lineTo(392, baseY - 44);
  ctx.quadraticCurveTo(376, baseY + 14, 322, baseY + 24);
  ctx.lineTo(128, baseY + 24);
  ctx.quadraticCurveTo(74, baseY + 12, 52, baseY - 44);
  ctx.closePath();
  ctx.fillStyle = hull;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,190,120,0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(52, baseY - 44);
  ctx.lineTo(392, baseY - 44);
  ctx.stroke();
  // Plank lines.
  ctx.strokeStyle = "rgba(0,0,0,0.3)";
  ctx.lineWidth = 1.4;
  for (let i = 1; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(66, baseY - 44 + i * 17);
    ctx.lineTo(380, baseY - 44 + i * 17);
    ctx.stroke();
  }
  // Painted name board.
  text(ctx, "LANTERN TIDE", 222, baseY - 14, { size: 15, color: "#ffd9a0", align: "center", weight: "bold" });

  // Deck.
  ctx.fillStyle = "#7d5535";
  ctx.fillRect(58, baseY - 52, 330, 9);

  // Cabin with a warm window.
  const cabX = 86, cabY = baseY - 148;
  ctx.fillStyle = "#4c3524";
  ctx.fillRect(cabX, cabY, 128, 96);
  ctx.fillStyle = "#5d4230";
  for (let i = 0; i < 4; i++) ctx.fillRect(cabX, cabY + 12 + i * 22, 128, 3);
  // Roof.
  ctx.beginPath();
  ctx.moveTo(cabX - 14, cabY + 4);
  ctx.lineTo(cabX + 64, cabY - 34);
  ctx.lineTo(cabX + 142, cabY + 4);
  ctx.closePath();
  ctx.fillStyle = "#2e3a5c";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,200,140,0.4)";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Window glow.
  const win = ctx.createRadialGradient(cabX + 42, cabY + 44, 4, cabX + 42, cabY + 44, 58);
  win.addColorStop(0, "rgba(255,214,140,0.95)");
  win.addColorStop(1, "rgba(255,180,90,0)");
  ctx.fillStyle = win;
  ctx.fillRect(cabX - 20, cabY - 16, 124, 124);
  roundRect(ctx, cabX + 20, cabY + 22, 44, 44, 5);
  ctx.fillStyle = "#ffd98f";
  ctx.fill();
  ctx.strokeStyle = "#3a2817";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cabX + 42, cabY + 22); ctx.lineTo(cabX + 42, cabY + 66);
  ctx.moveTo(cabX + 20, cabY + 44); ctx.lineTo(cabX + 64, cabY + 44);
  ctx.stroke();
  // Door + hanging sign.
  roundRect(ctx, cabX + 82, cabY + 30, 34, 66, 4);
  ctx.fillStyle = "#3c2a1a";
  ctx.fill();
  ctx.beginPath(); ctx.arc(cabX + 108, cabY + 64, 3, 0, Math.PI * 2);
  ctx.fillStyle = "#ffcf87"; ctx.fill();

  // Mast + string of lanterns to the bow.
  const mastX = 248, mastTop = baseY - 196;
  ctx.strokeStyle = "#3a2817";
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(mastX, baseY - 50); ctx.lineTo(mastX, mastTop); ctx.stroke();
  const lanternPts = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const lx = lerp(mastX, 386, t);
    const ly = lerp(mastTop + 6, baseY - 92, t) + Math.sin(t * Math.PI) * 26;
    lanternPts.push([lx, ly]);
  }
  ctx.strokeStyle = "rgba(30,22,16,0.8)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  lanternPts.forEach(([lx, ly], i) => { if (i === 0) ctx.moveTo(lx, ly); else ctx.lineTo(lx, ly); });
  ctx.stroke();
  const lanternColors = ["#ffb35c", "#ff8a6b", "#ffd98f", "#ff9ec4", "#ffb35c", "#ffd98f", "#ff8a6b"];
  lanternPts.forEach(([lx, ly], i) => {
    const sway = Math.sin(time * 1.7 + i * 1.3) * 2.4;
    const flicker = 0.85 + 0.15 * Math.sin(time * 7 + i * 2.7);
    const glow = ctx.createRadialGradient(lx + sway, ly + 13, 2, lx + sway, ly + 13, 44 * glowStrength);
    glow.addColorStop(0, `rgba(255,205,130,${0.55 * flicker})`);
    glow.addColorStop(1, "rgba(255,180,90,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(lx + sway - 48, ly - 34, 96, 96);
    ctx.strokeStyle = "rgba(30,22,16,0.9)";
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + sway, ly + 5); ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(lx + sway, ly + 14, 8.5, 10.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = lanternColors[i];
    ctx.globalAlpha = 0.92;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(120,60,20,0.65)";
    ctx.lineWidth = 1;
    for (const off of [-4.5, 0, 4.5]) {
      ctx.beginPath();
      ctx.ellipse(lx + sway + off * 0.4, ly + 14, 4.5, 10.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = "#5a3a1c";
    ctx.fillRect(lx + sway - 4, ly + 2.5, 8, 3);
    ctx.fillRect(lx + sway - 4, ly + 23, 8, 3);
  });

  // Crates, barrel and a coiled rope on deck.
  ctx.fillStyle = "#6e4c2c";
  ctx.fillRect(222, baseY - 78, 34, 27);
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.strokeRect(222, baseY - 78, 34, 27);
  ctx.beginPath();
  ctx.moveTo(222, baseY - 78); ctx.lineTo(256, baseY - 51);
  ctx.moveTo(256, baseY - 78); ctx.lineTo(222, baseY - 51);
  ctx.stroke();
  ctx.fillStyle = "#5d4230";
  ctx.beginPath();
  ctx.ellipse(274, baseY - 66, 13, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#c9a86a";
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(352, baseY - 54, 15 - i * 3.4, 5.4 - i * 1.2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // The fisher: seated at the bow, leaning with the cast/reel.
  const fx = 318, fy = baseY - 52;
  ctx.save();
  ctx.translate(fx, fy);
  ctx.rotate(lean);
  // Legs + boots.
  ctx.strokeStyle = "#2c3550";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(20, -14); ctx.lineTo(24, 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-4, -26); ctx.lineTo(10, -10); ctx.lineTo(12, 4); ctx.stroke();
  ctx.fillStyle = "#241a12";
  ctx.fillRect(18, -2, 15, 7);
  ctx.fillRect(6, 1, 15, 7);
  // Coat body.
  const coat = ctx.createLinearGradient(0, -86, 0, -20);
  coat.addColorStop(0, "#31536e");
  coat.addColorStop(1, "#1f3850");
  ctx.beginPath();
  ctx.moveTo(-14, -22);
  ctx.quadraticCurveTo(-18, -62, -8, -80);
  ctx.quadraticCurveTo(4, -90, 14, -80);
  ctx.quadraticCurveTo(20, -56, 14, -22);
  ctx.closePath();
  ctx.fillStyle = coat;
  ctx.fill();
  // Scarf.
  ctx.strokeStyle = "#d6492f";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-6, -78);
  ctx.quadraticCurveTo(6, -72, 14, -78);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-8, -76);
  ctx.quadraticCurveTo(-20, -62 + Math.sin(time * 2.4) * 3, -16, -46);
  ctx.stroke();
  // Head + wide hat.
  ctx.beginPath(); ctx.arc(4, -92, 11.5, 0, Math.PI * 2);
  ctx.fillStyle = "#e8b48c"; ctx.fill();
  ctx.beginPath();
  ctx.ellipse(4, -100, 24, 6, -0.08, 0, Math.PI * 2);
  ctx.fillStyle = "#c98f2e"; ctx.fill();
  ctx.beginPath();
  ctx.ellipse(3, -105, 12.5, 8, -0.05, Math.PI, Math.PI * 2);
  ctx.fillStyle = "#a8741f"; ctx.fill();
  ctx.fillStyle = "#7a5212";
  ctx.fillRect(-9, -104, 25, 4);
  // Arms reaching to the rod grip.
  ctx.strokeStyle = "#2a4a63";
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(8, -72); ctx.lineTo(30, -58); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, -64); ctx.lineTo(24, -48); ctx.stroke();
  ctx.beginPath(); ctx.arc(31, -57, 5, 0, Math.PI * 2);
  ctx.fillStyle = "#e8b48c"; ctx.fill();
  ctx.restore();

  ctx.restore();
  return { handX: fx + 31, handY: fy - 57 + bob * 0.4, deckY: baseY - 52 };
}

function drawFireflies(ctx, time, evening, glowStrength) {
  const count = Math.floor(10 + evening * 26);
  for (let i = 0; i < count; i++) {
    const fx = (seeded(i * 61) * W + Math.sin(time * 0.35 + i * 2.4) * 46 + W) % W;
    const fy = 300 + seeded(i * 67) * 170 + Math.cos(time * 0.5 + i * 1.8) * 22;
    const pulse = Math.max(0, Math.sin(time * (1.4 + seeded(i) * 1.6) + i * 2.9));
    const a = pulse * (0.25 + evening * 0.75);
    if (a < 0.04) continue;
    const glow = ctx.createRadialGradient(fx, fy, 0.5, fx, fy, 13 * glowStrength);
    glow.addColorStop(0, `rgba(255,240,170,${a.toFixed(3)})`);
    glow.addColorStop(1, "rgba(255,240,170,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(fx - 15, fy - 15, 30, 30);
    ctx.fillStyle = `rgba(255,248,200,${Math.min(1, a + 0.2).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(fx, fy, 1.7, 0, Math.PI * 2); ctx.fill();
  }
}

function drawReeds(ctx, time, evening) {
  const color = mix("#2c3a4a", "#0c1626", evening);
  for (const clusterX of [18, 46, 1236, 1264]) {
    for (let i = 0; i < 7; i++) {
      const rx = clusterX + (seeded(clusterX + i * 3) - 0.5) * 34;
      const rh = 74 + seeded(clusterX * 2 + i) * 76;
      const sway = Math.sin(time * 1.2 + rx * 0.05) * 5;
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(rx, WATER_Y + 26);
      ctx.quadraticCurveTo(rx + sway * 0.4, WATER_Y + 26 - rh * 0.6, rx + sway, WATER_Y + 26 - rh);
      ctx.stroke();
      if (i % 3 === 0) {
        ctx.fillStyle = mix("#5a4030", "#241a20", evening);
        ctx.beginPath();
        ctx.ellipse(rx + sway, WATER_Y + 22 - rh, 4.4, 13, sway * 0.02, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Lily pads with one pale bloom.
  for (let i = 0; i < 6; i++) {
    const lx = 560 + seeded(i * 71) * 620;
    const ly = WATER_Y + 16 + seeded(i * 73) * 46;
    const bobY = Math.sin(time * 1.3 + i * 2) * 1.6;
    ctx.fillStyle = mix("#2e5c46", "#14301f", evening);
    ctx.beginPath();
    ctx.ellipse(lx, ly + bobY, 21, 6.5, 0, 0.35, Math.PI * 2 - 0.35);
    ctx.lineTo(lx, ly + bobY);
    ctx.closePath();
    ctx.fill();
    if (i === 2) {
      ctx.fillStyle = "#f2c4d8";
      for (let petal = 0; petal < 5; petal++) {
        const ang = (petal / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(lx + Math.cos(ang) * 5, ly + bobY - 4 + Math.sin(ang) * 2.4, 5.5, 3.4, ang, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#ffd98f";
      ctx.beginPath(); ctx.arc(lx, ly + bobY - 4, 3, 0, Math.PI * 2); ctx.fill();
    }
  }
}
