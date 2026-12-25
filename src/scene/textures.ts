import type { CardDef, CardIcon } from "../game/types";
import { hashString, mulberry32 } from "../game/types";

/* ------------------------------------------------------------------ */
/*  Painted artwork assets (AI-illustrated plates generated for this   */
/*  game, stored under src/assets). Cards prefer their own plate;     */
/*  until a card's own plate exists, it borrows a tinted crop of the  */
/*  bestiary art. Enemy plates are black-keyed into cutout sprites.   */
/* ------------------------------------------------------------------ */

const cardModules = import.meta.glob("../assets/cards/*.jpg", {
  eager: true, query: "?url", import: "default",
}) as Record<string, string>;
const enemyModules = import.meta.glob("../assets/enemies/*.jpg", {
  eager: true, query: "?url", import: "default",
}) as Record<string, string>;
const chamberModules = import.meta.glob("../assets/chamber.jpg", {
  eager: true, query: "?url", import: "default",
}) as Record<string, string>;
export const CHAMBER_URL: string | undefined = Object.values(chamberModules)[0];

const cardBackModules = import.meta.glob("../assets/card_back.jpg", {
  eager: true, query: "?url", import: "default",
}) as Record<string, string>;
export const CARD_BACK_URL: string | undefined = Object.values(cardBackModules)[0];

const enemyUrls = new Map<string, string>();
for (const [path, url] of Object.entries(enemyModules)) {
  enemyUrls.set(path.split("/").pop()!.replace(/\.[a-z]+$/i, ""), url);
}
export function getEnemyImageURL(archetype: string): string | undefined {
  return enemyUrls.get(archetype);
}

const cardImages = new Map<string, HTMLImageElement>();
const enemyRawImages = new Map<string, HTMLImageElement>();
const enemyCutouts = new Map<string, HTMLCanvasElement>();
const enemyMasks = new Map<string, HTMLCanvasElement>();

function fileKey(path: string): string {
  const base = path.split("/").pop() ?? path;
  return base.replace(/\.[a-z]+$/i, "");
}

function loadImageEl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("failed to load " + url));
    img.src = url;
  });
}

/** cut black backgrounds to alpha (feathered luminance key) + build opacity mask */
export function makeCutoutCanvas(img: HTMLImageElement, maxSize = 1024): HTMLCanvasElement {
  const scale = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(2, Math.round(img.naturalWidth * scale));
  const h = Math.max(2, Math.round(img.naturalHeight * scale));
  const [c, ctx] = canvas(w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    const m = Math.max(px[i], px[i + 1], px[i + 2]);
    const a = m <= 12 ? 0 : Math.max(0, Math.min(255, (m - 12) * 8));
    px[i + 3] = Math.min(px[i + 3], a);
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

export function makeMaskCanvas(img: HTMLImageElement, maxSize = 1024): HTMLCanvasElement {
  const scale = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(2, Math.round(img.naturalWidth * scale));
  const h = Math.max(2, Math.round(img.naturalHeight * scale));
  const [c, ctx] = canvas(w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    const m = Math.max(px[i], px[i + 1], px[i + 2]);
    const a = m <= 12 ? 0 : Math.max(0, Math.min(255, (m - 12) * 8));
    px[i] = a; px[i + 1] = a; px[i + 2] = a; px[i + 3] = 255;
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

export async function preloadArtwork(): Promise<void> {
  const jobs: Promise<void>[] = [];
  for (const [path, url] of Object.entries(cardModules)) {
    jobs.push(loadImageEl(url).then((img) => { cardImages.set(fileKey(path), img); }).catch(() => {}));
  }
  for (const [path, url] of Object.entries(enemyModules)) {
    jobs.push(loadImageEl(url).then((img) => {
      const key = fileKey(path);
      enemyRawImages.set(key, img);
      enemyCutouts.set(key, makeCutoutCanvas(img));
      enemyMasks.set(key, makeMaskCanvas(img));
    }).catch(() => {}));
  }
  await Promise.all(jobs);
}

export function getEnemyCutoutCanvas(archetype: string): HTMLCanvasElement | null {
  return enemyCutouts.get(archetype) ?? null;
}

export function getEnemyMaskCanvas(archetype: string): HTMLCanvasElement | null {
  return enemyMasks.get(archetype) ?? null;
}

export function getEnemyRawImage(archetype: string): HTMLImageElement | null {
  return enemyRawImages.get(archetype) ?? null;
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, fx = 0.5, fy = 0.5, zoom = 1): void {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const cropW = Math.min(iw, iw / zoom), cropH = Math.min(ih, ih / zoom);
  // fit crop to destination aspect by narrowing the limiting dimension
  const destAspect = w / h, srcAspect = cropW / cropH;
  let sw = cropW, sh = cropH;
  if (srcAspect > destAspect) sw = cropH * destAspect; else sh = cropW / destAspect;
  let sx = fx * iw - sw / 2, sy = fy * ih - sh / 2;
  sx = Math.max(0, Math.min(iw - sw, sx));
  sy = Math.max(0, Math.min(ih - sh, sy));
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

/** where a card borrows its plate before its own illustration exists */
const CARD_ART_SOURCE: Record<string, { enemy: string; fx: number; fy: number; zoom: number }> = {
  rusted_blade: { enemy: "paladin", fx: 0.52, fy: 0.42, zoom: 1.7 },
  bone_strike: { enemy: "stench", fx: 0.32, fy: 0.55, zoom: 1.5 },
  spit_resin: { enemy: "goblin", fx: 0.5, fy: 0.28, zoom: 1.6 },
  pilgrim_mace: { enemy: "paladin", fx: 0.66, fy: 0.42, zoom: 1.6 },
  thief_dagger: { enemy: "goblin", fx: 0.34, fy: 0.55, zoom: 1.5 },
  ashen_shield: { enemy: "paladin", fx: 0.3, fy: 0.52, zoom: 1.6 },
  crack_in_stone: { enemy: "chamber", fx: 0.5, fy: 0.42, zoom: 1.3 },
  candle_crypt: { enemy: "chamber", fx: 0.22, fy: 0.62, zoom: 1.4 },
  lantern_oath: { enemy: "ghostmother", fx: 0.5, fy: 0.42, zoom: 1.5 },
  grave_prayer: { enemy: "dubious", fx: 0.5, fy: 0.42, zoom: 1.5 },
  deep_prayer: { enemy: "witch", fx: 0.5, fy: 0.34, zoom: 1.6 },
  ghost_mirror: { enemy: "ghostmother", fx: 0.5, fy: 0.36, zoom: 1.6 },
  necropolis_bell: { enemy: "chamber", fx: 0.5, fy: 0.3, zoom: 1.3 },
  dead_hand: { enemy: "stench", fx: 0.24, fy: 0.5, zoom: 1.5 },
  bone_to_bone: { enemy: "stench", fx: 0.68, fy: 0.5, zoom: 1.5 },
  flame_watch: { enemy: "paladin", fx: 0.5, fy: 0.3, zoom: 1.5 },
  reader_devour: { enemy: "king", fx: 0.5, fy: 0.42, zoom: 1.6 },
  dead_sun: { enemy: "chamber", fx: 0.5, fy: 0.38, zoom: 1.3 },
  immortal_blade: { enemy: "paladin", fx: 0.55, fy: 0.48, zoom: 1.8 },
  blind_fury: { enemy: "dubious", fx: 0.5, fy: 0.45, zoom: 1.5 },
  deep_reader: { enemy: "king", fx: 0.5, fy: 0.3, zoom: 1.6 },
  ash_to_ash: { enemy: "ghostmother", fx: 0.5, fy: 0.62, zoom: 1.4 },
  witch_tongue: { enemy: "witch", fx: 0.5, fy: 0.48, zoom: 1.6 },
  swamp_sickle: { enemy: "chamber", fx: 0.72, fy: 0.62, zoom: 1.4 },
};

let chamberImageEl: HTMLImageElement | null = null;
function cardSourceImage(def: CardDef): { img: HTMLImageElement; fx: number; fy: number; zoom: number } | null {
  const own = cardImages.get(def.id);
  if (own) return { img: own, fx: 0.5, fy: 0.45, zoom: 1 };
  const srcDef = CARD_ART_SOURCE[def.id];
  if (!srcDef) return null;
  if (srcDef.enemy === "chamber") {
    if (!chamberImageEl && CHAMBER_URL) {
      chamberImageEl = new Image();
      chamberImageEl.src = CHAMBER_URL;
    }
    if (chamberImageEl && chamberImageEl.complete && chamberImageEl.naturalWidth > 0) {
      return { img: chamberImageEl, fx: srcDef.fx, fy: srcDef.fy, zoom: srcDef.zoom };
    }
    return null;
  }
  const img = enemyRawImages.get(srcDef.enemy);
  return img ? { img, fx: srcDef.fx, fy: srcDef.fy, zoom: srcDef.zoom } : null;
}

/* ------------------------------------------------------------------ */
/*  Procedural Vermis-style artwork: every texture in the game is      */
/*  painted here on canvas at runtime — halftone dots (ref: the lime   */
/*  praying figure), grain, tomb-stone teal (ref: bstrqst), arterial   */
/*  red suns and bone-white ink. No image assets ship with the game.   */
/* ------------------------------------------------------------------ */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return [c, c.getContext("2d")!];
}

function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, rng: () => number, count: number, alpha: number): void {
  for (let i = 0; i < count; i++) {
    const v = rng() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${(rng() * alpha).toFixed(3)})`;
    ctx.fillRect(rng() * w, rng() * h, 1 + rng() * 2, 1 + rng() * 2);
  }
}

/** halftone dot field, denser toward a focal point — the lime-dot-matrix look */
function halftone(
  ctx: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number,
  accent: string, seed: string, focalY = 0.25,
): void {
  const rng = mulberry32(hashString(seed));
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();
  ctx.fillStyle = accent;
  const step = 13;
  for (let y = y0 + step / 2; y < y0 + h; y += step) {
    for (let x = x0 + step / 2 + (rng() - 0.5) * 2; x < x0 + w; x += step) {
      const dy = Math.abs((y - y0) / h - focalY);
      const density = Math.max(0, 1 - dy * 2.4) * (0.55 + rng() * 0.45);
      const r = density * step * 0.42;
      if (r < 0.4) continue;
      ctx.globalAlpha = 0.16 + density * 0.5;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

/* ---------------- stone / chamber ---------------- */

export function stoneCanvas(seed: string, w = 512, h = 512, rows = 6): HTMLCanvasElement {
  const [c, ctx] = canvas(w, h);
  const rng = mulberry32(hashString(seed));
  ctx.fillStyle = "#10151a"; ctx.fillRect(0, 0, w, h);
  const rowH = h / rows;
  const shades = ["#26343a", "#1d292e", "#2c3a3f", "#222f34", "#314248", "#1a242a"];
  for (let r = 0; r < rows; r++) {
    let x = -rng() * 90;
    while (x < w) {
      const bw = 90 + rng() * 120;
      ctx.fillStyle = shades[Math.floor(rng() * shades.length)];
      ctx.fillRect(x + 3, r * rowH + 3, bw - 6, rowH - 6);
      // chisel strokes
      ctx.strokeStyle = `rgba(0,0,0,${0.25 + rng() * 0.3})`;
      ctx.lineWidth = 1 + rng() * 1.5;
      for (let sLine = 0; sLine < 3; sLine++) {
        ctx.beginPath();
        const sx = x + 8 + rng() * (bw - 16);
        ctx.moveTo(sx, r * rowH + 6 + rng() * 10);
        ctx.lineTo(sx + (rng() - 0.5) * 26, r * rowH + rowH - 8 - rng() * 12);
        ctx.stroke();
      }
      // damp stains
      if (rng() > 0.6) {
        const g = ctx.createRadialGradient(x + bw / 2, r * rowH + rowH / 2, 4, x + bw / 2, r * rowH + rowH / 2, 60 + rng() * 60);
        g.addColorStop(0, "rgba(6,10,10,0.5)"); g.addColorStop(1, "rgba(6,10,10,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x, r * rowH, bw, rowH);
      }
      x += bw;
    }
  }
  speckle(ctx, w, h, rng, 2600, 0.16);
  return c;
}

export function archCanvas(w = 512, h = 768): HTMLCanvasElement {
  const [c, ctx] = canvas(w, h);
  ctx.clearRect(0, 0, w, h);
  // the black doorway
  ctx.fillStyle = "#020304";
  ctx.beginPath();
  const margin = 46;
  ctx.moveTo(margin, h);
  ctx.lineTo(margin, h * 0.42);
  ctx.quadraticCurveTo(margin, margin * 1.6, w / 2, margin * 0.7);
  ctx.quadraticCurveTo(w - margin, margin * 1.6, w - margin, h * 0.42);
  ctx.lineTo(w - margin, h);
  ctx.closePath(); ctx.fill();
  // tomb-teal rim light on the left jamb
  ctx.strokeStyle = "rgba(127,184,168,0.55)"; ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(margin + 7, h); ctx.lineTo(margin + 7, h * 0.42);
  ctx.quadraticCurveTo(margin + 7, margin * 1.6, w / 2, margin * 0.7);
  ctx.stroke();
  // two eyes deep in the dark (barely)
  ctx.fillStyle = "rgba(183,230,74,0.5)";
  ctx.beginPath(); ctx.arc(w / 2 - 26, h * 0.52, 4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(w / 2 + 26, h * 0.52, 4, 0, Math.PI * 2); ctx.fill();
  return c;
}

export function bannerCanvas(placeEn: string, depth: string): HTMLCanvasElement {
  const [c, ctx] = canvas(512, 256);
  const rng = mulberry32(hashString(placeEn));
  ctx.fillStyle = "#0b0e0d"; ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = "#8a9478"; ctx.lineWidth = 4; ctx.strokeRect(12, 12, 488, 232);
  ctx.strokeStyle = "rgba(183,230,74,0.6)"; ctx.lineWidth = 1.5; ctx.strokeRect(22, 22, 468, 212);
  ctx.fillStyle = "#b7e64a";
  ctx.font = "600 26px Georgia, serif"; ctx.textAlign = "center";
  ctx.fillText(`— ${depth} —`, 256, 66);
  ctx.fillStyle = "#ddd6b8";
  ctx.font = "700 34px Georgia, serif";
  const words = placeEn.split(" ");
  let line = ""; let y = 122;
  for (const word of words) {
    if ((line + " " + word).trim().length > 15 && line) { ctx.fillText(line, 256, y); line = word; y += 42; }
    else line = (line + " " + word).trim();
  }
  ctx.fillText(line, 256, y);
  // thorn ticks
  ctx.strokeStyle = "#5c6650"; ctx.lineWidth = 3;
  for (let x = 40; x < 480; x += 36) {
    ctx.beginPath(); ctx.moveTo(x, 226); ctx.lineTo(x + 8, 214 - rng() * 8); ctx.stroke();
  }
  speckle(ctx, 512, 256, rng, 700, 0.18);
  return c;
}

/* ---------------- table & runes ---------------- */

export function tableTopCanvas(): HTMLCanvasElement {
  const [c, ctx] = canvas(1024, 576);
  const rng = mulberry32(hashString("lacurada-table"));
  ctx.fillStyle = "#0c0b09"; ctx.fillRect(0, 0, 1024, 576);
  // stone slabs
  const shades = ["#141310", "#171510", "#100f0d", "#191712"];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 5; x++) {
    ctx.fillStyle = shades[Math.floor(rng() * shades.length)];
    ctx.fillRect(x * 205 + 4, y * 144 + 4, 197, 136);
  }
  // scratches & stains
  ctx.strokeStyle = "rgba(216,210,184,0.10)";
  for (let i = 0; i < 40; i++) {
    ctx.beginPath(); const x = rng() * 1024, y = rng() * 576;
    ctx.moveTo(x, y); ctx.lineTo(x + (rng() - 0.5) * 90, y + (rng() - 0.5) * 30); ctx.stroke();
  }
  // ritual circle — acid lime, like the reference figure
  const cx = 512, cy = 288;
  ctx.strokeStyle = "rgba(183,230,74,0.9)"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(cx, cy, 168, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(cx, cy, 150, 0, Math.PI * 2); ctx.stroke();
  // triangle of praying hands
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 142); ctx.lineTo(cx + 128, cy + 96); ctx.lineTo(cx - 128, cy + 96); ctx.closePath(); ctx.stroke();
  // eye at the apex
  ctx.fillStyle = "#b7e64a";
  ctx.beginPath(); ctx.ellipse(cx, cy - 92, 30, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#0a0d08";
  ctx.beginPath(); ctx.arc(cx, cy - 92, 10, 0, Math.PI * 2); ctx.fill();
  // glyph ticks around the ring
  const glyphs = "ᚠᚱᚨᚦᛟᛉᛊᛏᛒᛗᛚᛜᛞᛖ".split("");
  ctx.font = "26px Georgia, serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    ctx.fillStyle = i % 4 === 0 ? "rgba(255,70,50,0.95)" : "rgba(183,230,74,0.85)";
    ctx.fillText(glyphs[i % glyphs.length], cx + Math.cos(a) * 190, cy + Math.sin(a) * 190);
  }
  speckle(ctx, 1024, 576, rng, 3200, 0.14);
  return c;
}

/* ---------------- card art ---------------- */

function drawMotif(ctx: CanvasRenderingContext2D, icon: CardIcon, accent: string, s: number): void {
  ctx.save();
  ctx.translate(0, 0);
  ctx.strokeStyle = accent; ctx.fillStyle = accent;
  ctx.lineWidth = 7; ctx.lineCap = "round"; ctx.lineJoin = "round";
  const u = s / 100; // unit
  switch (icon) {
    case "sword": {
      ctx.beginPath(); ctx.moveTo(-34 * u, 38 * u); ctx.lineTo(30 * u, -36 * u); ctx.lineTo(38 * u, -26 * u); ctx.lineTo(-24 * u, 44 * u); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 8 * u; ctx.beginPath(); ctx.moveTo(-30 * u, 30 * u); ctx.lineTo(-4 * u, 4 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-44 * u, 18 * u); ctx.lineTo(-16 * u, 46 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-28 * u, 34 * u); ctx.lineTo(-46 * u, 52 * u); ctx.stroke();
      break;
    }
    case "mace": {
      ctx.beginPath(); ctx.moveTo(-38 * u, 44 * u); ctx.lineTo(14 * u, -8 * u); ctx.stroke();
      const cx = 26 * u, cy = -20 * u;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 20 * u, cy + Math.sin(a) * 20 * u);
        ctx.lineTo(cx + Math.cos(a) * 36 * u, cy + Math.sin(a) * 36 * u); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(cx, cy, 21 * u, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "shield": {
      ctx.beginPath();
      ctx.moveTo(0, -44 * u); ctx.lineTo(36 * u, -36 * u); ctx.lineTo(36 * u, 4 * u);
      ctx.quadraticCurveTo(36 * u, 34 * u, 0, 48 * u);
      ctx.quadraticCurveTo(-36 * u, 34 * u, -36 * u, 4 * u);
      ctx.lineTo(-36 * u, -36 * u); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, -2 * u, 17 * u, 10 * u, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -2 * u, 5 * u, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "candle": {
      ctx.fillRect(-13 * u, -2 * u, 26 * u, 48 * u);
      ctx.beginPath(); ctx.moveTo(0, -44 * u); ctx.quadraticCurveTo(14 * u, -24 * u, 0, -8 * u); ctx.quadraticCurveTo(-14 * u, -24 * u, 0, -44 * u); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-13 * u, 4 * u); ctx.quadraticCurveTo(-20 * u, 16 * u, -13 * u, 22 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-26 * u, 46 * u); ctx.lineTo(26 * u, 46 * u); ctx.stroke();
      break;
    }
    case "flame": {
      ctx.beginPath();
      ctx.moveTo(0, -48 * u);
      ctx.quadraticCurveTo(28 * u, -10 * u, 20 * u, 18 * u);
      ctx.quadraticCurveTo(14 * u, 42 * u, 0, 44 * u);
      ctx.quadraticCurveTo(-22 * u, 40 * u, -22 * u, 12 * u);
      ctx.quadraticCurveTo(-22 * u, -6 * u, -8 * u, 2 * u);
      ctx.quadraticCurveTo(-6 * u, -22 * u, 0, -48 * u);
      ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.beginPath(); ctx.moveTo(2 * u, 6 * u); ctx.quadraticCurveTo(12 * u, 20 * u, 4 * u, 32 * u); ctx.quadraticCurveTo(-6 * u, 24 * u, 2 * u, 6 * u); ctx.fill();
      break;
    }
    case "eye": {
      ctx.beginPath(); ctx.ellipse(0, 0, 46 * u, 24 * u, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 15 * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#060807";
      ctx.beginPath(); ctx.arc(0, 0, 7 * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = accent;
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI * 0.85 + i * 0.28;
        ctx.beginPath(); ctx.arc(Math.cos(a) * 58 * u, Math.sin(a) * 42 * u - 6 * u, 2.6 * u, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case "sun": {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 30 * u, Math.sin(a) * 30 * u);
        ctx.lineTo(Math.cos(a + 0.13) * 52 * u, Math.sin(a + 0.13) * 52 * u);
        ctx.lineTo(Math.cos(a) * 34 * u, Math.sin(a) * 34 * u);
        ctx.closePath(); ctx.fill();
      }
      ctx.beginPath(); ctx.arc(0, 0, 27 * u, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 5 * u;
      ctx.beginPath(); ctx.arc(-10 * u, -4 * u, 6 * u, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
      ctx.beginPath(); ctx.arc(10 * u, -4 * u, 6 * u, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 11 * u, 8 * u, Math.PI * 0.1, Math.PI * 0.7); ctx.stroke();
      break;
    }
    case "hands": {
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dir * 6 * u, 40 * u);
        ctx.quadraticCurveTo(dir * 34 * u, 10 * u, dir * 22 * u, -34 * u);
        ctx.quadraticCurveTo(dir * 12 * u, -44 * u, dir * 5 * u, -30 * u);
        ctx.quadraticCurveTo(dir * 1 * u, 4 * u, dir * 3 * u, 40 * u);
        ctx.stroke();
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(dir * (10 + i * 7) * u, 24 * u - i * 14 * u);
          ctx.quadraticCurveTo(dir * (16 + i * 6) * u, (14 - i * 14) * u, dir * (12 + i * 5) * u, (2 - i * 15) * u);
          ctx.lineWidth = 4 * u; ctx.stroke(); ctx.lineWidth = 7 * u;
        }
      }
      break;
    }
    case "serpent": {
      ctx.beginPath();
      ctx.moveTo(-44 * u, 30 * u);
      ctx.bezierCurveTo(-16 * u, -30 * u, 10 * u, 34 * u, 34 * u, -18 * u);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(40 * u, -26 * u, 10 * u, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 4 * u;
      ctx.beginPath(); ctx.moveTo(48 * u, -30 * u); ctx.lineTo(60 * u, -34 * u); ctx.moveTo(48 * u, -26 * u); ctx.lineTo(60 * u, -22 * u); ctx.stroke();
      break;
    }
    case "skull": {
      ctx.beginPath(); ctx.arc(0, -8 * u, 32 * u, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
      ctx.strokeRect(-18 * u, 14 * u, 36 * u, 24 * u);
      ctx.fillStyle = "#060807";
      ctx.beginPath(); ctx.arc(-13 * u, 2 * u, 9 * u, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(13 * u, 2 * u, 9 * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = accent;
      for (let i = -1; i <= 1; i++) { ctx.fillRect(i * 11 * u - 2 * u, 18 * u, 4 * u, 14 * u); }
      ctx.beginPath(); ctx.moveTo(0, 8 * u); ctx.lineTo(-5 * u, 18 * u); ctx.lineTo(5 * u, 18 * u); ctx.closePath(); ctx.fill();
      break;
    }
    case "bell": {
      ctx.beginPath();
      ctx.moveTo(-30 * u, 26 * u);
      ctx.quadraticCurveTo(-26 * u, -22 * u, 0, -30 * u);
      ctx.quadraticCurveTo(26 * u, -22 * u, 30 * u, 26 * u);
      ctx.lineTo(38 * u, 34 * u); ctx.lineTo(-38 * u, 34 * u); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 44 * u, 7 * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.beginPath(); ctx.moveTo(10 * u, -24 * u); ctx.lineTo(16 * u, -6 * u); ctx.lineTo(9 * u, 4 * u); ctx.lineTo(18 * u, 18 * u); ctx.lineWidth = 3 * u; ctx.strokeStyle = "rgba(0,0,0,0.6)"; ctx.stroke();
      break;
    }
    case "mirror": {
      ctx.beginPath(); ctx.ellipse(0, 0, 26 * u, 40 * u, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 0, 18 * u, 31 * u, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 4 * u;
      ctx.beginPath(); ctx.moveTo(-12 * u, -22 * u); ctx.lineTo(8 * u, 14 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 40 * u); ctx.lineTo(0, 52 * u); ctx.stroke();
      break;
    }
    case "crown": {
      ctx.beginPath();
      ctx.moveTo(-42 * u, 26 * u); ctx.lineTo(-46 * u, -22 * u); ctx.lineTo(-20 * u, 2 * u);
      ctx.lineTo(0, -34 * u); ctx.lineTo(20 * u, 2 * u); ctx.lineTo(46 * u, -22 * u); ctx.lineTo(42 * u, 26 * u);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#060807";
      for (const gx of [-24, 0, 24]) { ctx.beginPath(); ctx.arc(gx * u, 14 * u, 5 * u, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case "book": {
      ctx.strokeRect(-30 * u, -40 * u, 60 * u, 80 * u);
      ctx.beginPath(); ctx.moveTo(-8 * u, -40 * u); ctx.lineTo(-8 * u, 40 * u); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(11 * u, -6 * u, 13 * u, 8 * u, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(11 * u, -6 * u, 4 * u, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 4 * u;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-24 * u, (14 + i * 9) * u); ctx.lineTo(20 * u, (14 + i * 9) * u); ctx.stroke(); }
      break;
    }
    case "tongue": {
      ctx.beginPath();
      ctx.moveTo(-12 * u, -40 * u);
      ctx.quadraticCurveTo(-16 * u, 10 * u, -8 * u, 30 * u);
      ctx.lineTo(-3 * u, 46 * u); ctx.lineTo(0, 34 * u); ctx.lineTo(3 * u, 46 * u); ctx.lineTo(8 * u, 30 * u);
      ctx.quadraticCurveTo(16 * u, 10 * u, 12 * u, -40 * u);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 4 * u;
      ctx.beginPath(); ctx.moveTo(0, -30 * u); ctx.lineTo(0, 26 * u); ctx.stroke();
      break;
    }
    case "bone": {
      ctx.rotate(-0.6);
      ctx.beginPath();
      ctx.moveTo(-30 * u, 0);
      ctx.arc(-38 * u, -10 * u, 12 * u, 0, Math.PI * 2);
      ctx.arc(-38 * u, 10 * u, 12 * u, 0, Math.PI * 2);
      ctx.arc(38 * u, -10 * u, 12 * u, 0, Math.PI * 2);
      ctx.arc(38 * u, 10 * u, 12 * u, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-34 * u, -8 * u, 68 * u, 16 * u);
      break;
    }
    case "reed": {
      for (const [x, lean, tall] of [[-26, -14, 1], [-8, -4, 1.15], [12, 6, 1], [28, 16, 0.9]] as const) {
        ctx.beginPath();
        ctx.moveTo(x * u, 48 * u);
        ctx.quadraticCurveTo((x + lean * 0.4) * u, 0, (x + lean) * u, -38 * tall * u);
        ctx.stroke();
        ctx.beginPath(); ctx.ellipse((x + lean) * u, -34 * tall * u, 6 * u, 13 * u, lean * 0.02, 0, Math.PI * 2); ctx.fill();
      }
      ctx.beginPath(); ctx.moveTo(-36 * u, 40 * u); ctx.quadraticCurveTo(0, 48 * u, 36 * u, 38 * u); ctx.stroke();
      break;
    }
    case "claw": {
      for (let i = 0; i < 3; i++) {
        const x = -28 + i * 28;
        ctx.beginPath();
        ctx.moveTo(x * u, -40 * u);
        ctx.quadraticCurveTo((x + 16) * u, 0, (x + 4) * u, 42 * u);
        ctx.quadraticCurveTo((x - 4) * u, 0, (x - 8) * u, -40 * u);
        ctx.closePath(); ctx.fill();
      }
      break;
    }
    case "door": {
      ctx.beginPath();
      ctx.moveTo(-34 * u, 46 * u); ctx.lineTo(-34 * u, -10 * u);
      ctx.quadraticCurveTo(-34 * u, -42 * u, 0, -44 * u);
      ctx.quadraticCurveTo(34 * u, -42 * u, 34 * u, -10 * u);
      ctx.lineTo(34 * u, 46 * u); ctx.stroke();
      ctx.fillStyle = "rgba(0,0,0,0.75)";
      ctx.fillRect(-24 * u, -26 * u, 48 * u, 70 * u);
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(-9 * u, -8 * u, 3.4 * u, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(9 * u, -8 * u, 3.4 * u, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "star": {
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
        const r = (i % 2 === 0 ? 46 : 19) * u;
        const x = Math.cos(a) * r, y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, 10 * u, 0, Math.PI * 2); ctx.fillStyle = "#060807"; ctx.fill();
      break;
    }
    case "hook": {
      ctx.lineWidth = 11 * u;
      ctx.beginPath();
      ctx.moveTo(-6 * u, -44 * u); ctx.lineTo(-6 * u, 16 * u);
      ctx.quadraticCurveTo(-6 * u, 44 * u, 20 * u, 40 * u);
      ctx.quadraticCurveTo(42 * u, 36 * u, 42 * u, 12 * u);
      ctx.stroke();
      ctx.lineWidth = 7 * u;
      ctx.beginPath(); ctx.moveTo(42 * u, 12 * u); ctx.lineTo(30 * u, 22 * u); ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

/** the art window only — used as <img> header in the DOM hand */
export function cardArtCanvas(def: CardDef): HTMLCanvasElement {
  const [c, ctx] = canvas(512, 400);
  const grad = ctx.createLinearGradient(0, 0, 0, 400);
  grad.addColorStop(0, "#0c0f0c"); grad.addColorStop(1, "#141a12");
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 512, 400);
  const srcImg = cardSourceImage(def);
  if (srcImg) {
    drawCover(ctx, srcImg.img, 0, 0, 512, 400, srcImg.fx, srcImg.fy, srcImg.zoom);
    ctx.globalCompositeOperation = "overlay";
    ctx.fillStyle = def.accent + "30";
    ctx.fillRect(0, 0, 512, 400);
    ctx.globalCompositeOperation = "source-over";
    const vig = ctx.createRadialGradient(256, 200, 120, 256, 200, 340);
    vig.addColorStop(0, "rgba(0,0,0,0)"); vig.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = vig; ctx.fillRect(0, 0, 512, 400);
    speckle(ctx, 512, 400, mulberry32(hashString(def.id + "art")), 700, 0.12);
    return c;
  }
  const glow = ctx.createRadialGradient(256, 200, 20, 256, 200, 240);
  glow.addColorStop(0, def.accent + "55"); glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, 0, 512, 400);
  halftone(ctx, 0, 0, 512, 400, def.accent, def.id, 0.45);
  ctx.save();
  ctx.translate(256, 200); ctx.scale(2.6, 2.6);
  drawMotif(ctx, def.icon, def.accent, 100);
  ctx.restore();
  speckle(ctx, 512, 400, mulberry32(hashString(def.id + "art")), 900, 0.15);
  return c;
}

const artUrlCache = new Map<string, string>();
export function cardArtURL(def: CardDef): string {
  let url = artUrlCache.get(def.id);
  if (!url) { url = cardArtCanvas(def).toDataURL(); artUrlCache.set(def.id, url); }
  return url;
}

/** full card face for the 3D mesh: art + engraved name, cost gem, rules */
export function cardFaceCanvas(def: CardDef): HTMLCanvasElement {
  const [c, ctx] = canvas(512, 720);
  const rng = mulberry32(hashString(def.id + "face"));
  const grad = ctx.createLinearGradient(0, 0, 0, 720);
  grad.addColorStop(0, "#15170f"); grad.addColorStop(0.55, "#0d100b"); grad.addColorStop(1, "#11140e");
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 512, 720);
  // parchment-dark border frame
  ctx.strokeStyle = def.accent; ctx.lineWidth = 6; ctx.strokeRect(16, 16, 480, 688);
  ctx.strokeStyle = "rgba(216,210,184,0.75)"; ctx.lineWidth = 2; ctx.strokeRect(28, 28, 456, 664);
  // thorn corners
  ctx.strokeStyle = def.accent; ctx.lineWidth = 5;
  for (const [x, y, sx, sy] of [[28, 28, 1, 1], [484, 28, -1, 1], [28, 692, 1, -1], [484, 692, -1, -1]] as const) {
    ctx.beginPath(); ctx.moveTo(x, y + 44 * sy); ctx.lineTo(x, y); ctx.lineTo(x + 44 * sx, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 16 * sx, y); ctx.lineTo(x + 26 * sx, y + 12 * sy); ctx.stroke();
  }
  // art window
  const art = cardArtCanvas(def);
  ctx.drawImage(art, 44, 104, 424, 330);
  ctx.strokeStyle = def.accent; ctx.lineWidth = 3; ctx.strokeRect(44, 104, 424, 330);
  // name
  ctx.fillStyle = "#e6dec0"; ctx.textAlign = "center";
  ctx.font = "700 34px Georgia, 'Times New Roman', serif";
  let name = def.name;
  while (ctx.measureText(name).width > 400 && name.length > 4) name = name.slice(0, -2);
  ctx.fillText(name, 256, 78);
  // cost gem
  ctx.beginPath(); ctx.arc(64, 64, 30, 0, Math.PI * 2);
  ctx.fillStyle = "#0a0c09"; ctx.fill();
  ctx.strokeStyle = def.accent; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = def.cost === 0 ? "#9a9580" : "#ffd75e";
  ctx.font = "700 38px Georgia, serif";
  ctx.fillText(String(def.cost), 64, 78);
  // type + rarity pips
  ctx.font = "600 22px Georgia, serif"; ctx.fillStyle = def.accent;
  const typeLabel = def.type === "attack" ? "АТАКА" : def.type === "skill" ? "НАВЫК" : "СИЛА";
  ctx.fillText(`· ${typeLabel} ·`, 256, 470);
  const pipColors = { common: "#b9c4c9", uncommon: "#b7e64a", rare: "#ff4a3a", curse: "#c86aff" } as const;
  const pips = def.rarity === "rare" ? 3 : def.rarity === "uncommon" ? 2 : 1;
  for (let i = 0; i < pips; i++) {
    ctx.fillStyle = pipColors[def.rarity];
    ctx.beginPath(); ctx.arc(236 + i * 20, 496, 6, 0, Math.PI * 2); ctx.fill();
  }
  // rules text (wrapped)
  ctx.fillStyle = "#ddd5b5";
  ctx.font = "26px Georgia, serif";
  const words = def.text.split(" ");
  const lines: string[] = []; let cur = "";
  for (const w of words) {
    if (ctx.measureText(cur + " " + w).width > 390 && cur) { lines.push(cur); cur = w; }
    else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  lines.slice(0, 3).forEach((l, i) => ctx.fillText(l, 256, 548 + i * 34));
  // flavor in italic whisper
  if (def.flavor) {
    ctx.font = "italic 20px Georgia, serif"; ctx.fillStyle = "rgba(200,192,160,0.65)";
    const fw = def.flavor.split(" "); const flines: string[] = []; let fcur = "";
    for (const w of fw) {
      if (ctx.measureText(fcur + " " + w).width > 400 && fcur) { flines.push(fcur); fcur = w; }
      else fcur = (fcur + " " + w).trim();
    }
    if (fcur) flines.push(fcur);
    flines.slice(0, 2).forEach((l, i) => ctx.fillText(`«${l}»`, 256, 656 + i * 26));
  }
  speckle(ctx, 512, 720, rng, 1500, 0.12);
  return c;
}

/** card back — the lime dot-matrix praying figure with the eye (reference 1) */
export function cardBackCanvas(): HTMLCanvasElement {
  const [c, ctx] = canvas(512, 720);
  const rng = mulberry32(1337);
  ctx.fillStyle = "#050606"; ctx.fillRect(0, 0, 512, 720);
  ctx.strokeStyle = "#b7e64a"; ctx.lineWidth = 6; ctx.strokeRect(18, 18, 476, 702);
  ctx.strokeStyle = "rgba(183,230,74,0.45)"; ctx.lineWidth = 2; ctx.strokeRect(32, 32, 448, 688);
  // great triangle of hands
  const apex = { x: 256, y: 84 }, bl = { x: 88, y: 560 }, br = { x: 424, y: 560 };
  ctx.lineWidth = 10; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(apex.x, apex.y); ctx.lineTo(bl.x, bl.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(apex.x, apex.y); ctx.lineTo(br.x, br.y); ctx.stroke();
  // halftone fill inside the triangle
  ctx.save();
  ctx.beginPath(); ctx.moveTo(apex.x, apex.y + 30); ctx.lineTo(bl.x + 40, bl.y); ctx.lineTo(br.x - 40, bl.y); ctx.closePath(); ctx.clip();
  ctx.fillStyle = "#b7e64a";
  const step = 15;
  for (let y = apex.y + 40; y < bl.y; y += step) {
    const t = (y - apex.y) / (bl.y - apex.y);
    const half = 20 + t * 140;
    for (let x = apex.x - half; x <= apex.x + half; x += step) {
      const r = (0.5 + t * 0.9) * step * 0.4 * (0.6 + rng() * 0.6);
      ctx.globalAlpha = 0.35 + t * 0.5;
      ctx.beginPath(); ctx.arc(x + (rng() - 0.5) * 3, y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  // the eye at the apex
  ctx.fillStyle = "#b7e64a";
  ctx.beginPath(); ctx.ellipse(256, 150, 44, 22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#050606";
  ctx.beginPath(); ctx.arc(256, 150, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#b7e64a";
  ctx.beginPath(); ctx.arc(256, 150, 5, 0, Math.PI * 2); ctx.fill();
  // praying figure below: hooded silhouette of dots
  ctx.fillStyle = "#8fae4a";
  for (let y = 470; y < 660; y += 13) {
    for (let x = 180; x < 332; x += 13) {
      const dx = (x - 256) / 80, dy = (y - 560) / 105;
      if (dx * dx + dy * dy < 1 - Math.abs(dx) * 0.35 * Math.max(0, dy)) {
        ctx.globalAlpha = 0.4 + rng() * 0.5;
        ctx.beginPath(); ctx.arc(x, y, 2.6 + rng() * 2, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#b7e64a"; ctx.font = "600 24px Georgia, serif"; ctx.textAlign = "center";
  ctx.fillText("✦ LACURADA ✦", 256, 696);
  speckle(ctx, 512, 720, rng, 1800, 0.14);
  return c;
}

/* ---------------- misc sprites ---------------- */

export function flameCanvas(): HTMLCanvasElement {
  const [c, ctx] = canvas(128, 224);
  ctx.clearRect(0, 0, 128, 224);
  const tongue = (baseX: number, lean: number, wdt: number, hgt: number, grad: CanvasGradient) => {
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(baseX - wdt / 2, 208);
    ctx.quadraticCurveTo(baseX - wdt * 0.85, 208 - hgt * 0.45, baseX + lean, 208 - hgt);
    ctx.quadraticCurveTo(baseX + wdt * 0.7, 208 - hgt * 0.5, baseX + wdt / 2, 208);
    ctx.closePath(); ctx.fill();
  };
  const gOuter = ctx.createLinearGradient(0, 20, 0, 210);
  gOuter.addColorStop(0, "rgba(255,64,8,0)");
  gOuter.addColorStop(0.35, "rgba(255,84,12,0.75)");
  gOuter.addColorStop(0.8, "rgba(255,140,24,0.98)");
  gOuter.addColorStop(1, "rgba(255,170,40,1)");
  tongue(64, -6, 62, 190, gOuter);
  tongue(50, -16, 34, 150, gOuter);
  tongue(80, 12, 30, 128, gOuter);
  const gMid = ctx.createLinearGradient(0, 60, 0, 210);
  gMid.addColorStop(0, "rgba(255,170,40,0)");
  gMid.addColorStop(0.5, "rgba(255,190,60,0.95)");
  gMid.addColorStop(1, "rgba(255,214,110,1)");
  tongue(62, -4, 36, 120, gMid);
  const gCore = ctx.createLinearGradient(0, 120, 0, 210);
  gCore.addColorStop(0, "rgba(255,240,190,0)");
  gCore.addColorStop(1, "rgba(255,246,210,1)");
  tongue(62, 0, 18, 74, gCore);
  // blue root
  const gRoot = ctx.createRadialGradient(64, 204, 2, 64, 204, 20);
  gRoot.addColorStop(0, "rgba(120,170,255,0.85)");
  gRoot.addColorStop(1, "rgba(80,120,255,0)");
  ctx.fillStyle = gRoot;
  ctx.beginPath(); ctx.ellipse(64, 204, 20, 10, 0, 0, Math.PI * 2); ctx.fill();
  return c;
}

export function softDotCanvas(): HTMLCanvasElement {
  const [c, ctx] = canvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.4, "rgba(255,255,255,0.5)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  return c;
}

export function intentCanvas(label: string, accent: string): HTMLCanvasElement {
  const [c, ctx] = canvas(256, 128);
  const rng = mulberry32(hashString(label));
  ctx.fillStyle = "rgba(6,7,6,0.92)";
  ctx.beginPath();
  ctx.roundRect(6, 20, 244, 88, 16); ctx.fill();
  ctx.strokeStyle = accent; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(6, 20, 244, 88, 16); ctx.stroke();
  ctx.fillStyle = "#e6dec0"; ctx.textAlign = "center";
  ctx.font = "700 44px Georgia, serif";
  ctx.fillText(label, 128, 82);
  speckle(ctx, 256, 128, rng, 260, 0.2);
  return c;
}

export function moonCanvas(): HTMLCanvasElement {
  const [c, ctx] = canvas(256, 256);
  const rng = mulberry32(99);
  const g = ctx.createRadialGradient(128, 128, 20, 128, 128, 126);
  g.addColorStop(0, "rgba(150,24,18,1)");
  g.addColorStop(0.75, "rgba(105,14,12,1)");
  g.addColorStop(1, "rgba(60,6,6,1)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(128, 128, 124, 0, Math.PI * 2); ctx.fill();
  // crater / face blotches
  for (let i = 0; i < 26; i++) {
    const a = rng() * Math.PI * 2, r = rng() * 95;
    ctx.fillStyle = `rgba(40,4,4,${0.15 + rng() * 0.3})`;
    ctx.beginPath(); ctx.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 4 + rng() * 16, 0, Math.PI * 2); ctx.fill();
  }
  return c;
}
