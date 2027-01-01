import type { CardDef } from "../game/types";
import { hashString, mulberry32 } from "../game/types";

const cards = import.meta.glob("../assets/cards/*.{jpg,webp}", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const thumbnails = import.meta.glob("../assets/card-thumbnails/*.webp", { eager: true, query: "?url", import: "default" }) as Record<string,string>;
const enemies = import.meta.glob("../assets/enemies/*.webp", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
export const CHAMBER_URL = new URL("../assets/visit/room.webp", import.meta.url).href;
export const CARD_BACK_URL = new URL("../assets/card_back.webp", import.meta.url).href;

export function cardArtURL(def: CardDef): string {
  const id = def.artId ?? def.id;
  return cards[`../assets/cards/${id}.jpg`] ?? cards[`../assets/cards/${id}.webp`] ?? CARD_BACK_URL;
}

/** Album derivatives only; table stock and the inspector still use originals. */
export function cardThumbnailURL(def:CardDef):string {
  return thumbnails[`../assets/card-thumbnails/${def.artId??def.id}.webp`]??cardArtURL(def);
}
const warmedThumbnails=new Map<string,Promise<void>>();
export function warmCardThumbnails(cards:readonly CardDef[]):Promise<void> {
  return Promise.all(cards.slice(0,24).map(def=>{
    const url=cardThumbnailURL(def);let task=warmedThumbnails.get(url);
    if(!task){task=new Promise<void>(resolve=>{
      const image=new Image();image.decoding="async";image.fetchPriority="low";
      image.onload=()=>{void image.decode().catch(()=>{}).then(()=>resolve());};image.onerror=()=>resolve();image.src=url;
    });warmedThumbnails.set(url,task);}return task;
  })).then(()=>{});
}

export function getEnemyImageURL(archetype: string): string {
  const key = archetype === "ghostMother" ? "ghostmother" : archetype === "kingOfBile" ? "king" : archetype;
  return enemies[`../assets/enemies/${key}.webp`];
}

/** The establishing plate and authored first deal are local critical assets. */
export async function preloadArtwork(atHome=true): Promise<void> {
  const opening = ["hero_huntress", "hero_gravedigger", "hero_paladin", "candle_crypt"].map(id => cards[`../assets/cards/${id}.jpg`] ?? cards[`../assets/cards/${id}.webp`]);
  const room=atHome?new URL("../assets/visit/Сидит умиротворённо закрыв глаза_new.webp",import.meta.url).href:CHAMBER_URL;
  await Promise.all([room, ...(atHome?[]:[getEnemyImageURL("dubious")]), CARD_BACK_URL, ...opening].map((url) => new Promise<void>((resolve) => {
    const image = new Image();
    image.onload = () => resolve();
    image.onerror = () => resolve();
    image.src = url;
  })));
}

export function canvas(width: number, height = width): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  const ctx = element.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is unavailable.");
  return [element, ctx];
}

/** Seeded chisel marks, fine mineral grain and hairline fractures. Tileable. */
export function stoneCanvas(seed: string): HTMLCanvasElement {
  const [image, ctx] = canvas(512);
  const rng = mulberry32(hashString(seed));
  const pixels = ctx.createImageData(512, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const value = 50 + Math.sin(x * 0.071 + Math.sin(y * 0.016) * 4) * 4 + Math.sin(y * 0.034) * 3 + (rng() - 0.5) * 26;
      const i = (y * 512 + x) * 4;
      pixels.data[i] = value * 0.82;
      pixels.data[i + 1] = value;
      pixels.data[i + 2] = value * 0.93;
      pixels.data[i + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  ctx.strokeStyle = "#101a18";
  for (let line = 0; line < 24; line++) {
    let x = rng() * 512, y = rng() * 512;
    ctx.lineWidth = rng() + 0.3;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let segment = 0; segment < 5; segment++) { x += (rng() - 0.5) * 40; y += rng() * 24; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  return image;
}

/** Transparent copperplate ritual inscription; rendered as a physical decal on the altar. */
export function sigilCanvas(): HTMLCanvasElement {
  const [image, ctx] = canvas(1024);
  const rng = mulberry32(1439);
  const cx = 512, cy = 512;
  ctx.strokeStyle = "#b7ce87";
  ctx.fillStyle = "#b7ce87";
  ctx.lineWidth = 3.3;
  for (const radius of [488, 481, 450, 443, 351, 346, 176]) {
    ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.stroke();
  }
  for (let i = 0; i < 96; i++) {
    const a = i / 96 * Math.PI * 2;
    const r = i % 4 === 0 ? 467 : 474;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.lineTo(cx + Math.cos(a) * 481, cy + Math.sin(a) * 481); ctx.stroke();
  }
  // Invented runes, deliberately drawn rather than relying on platform glyph coverage.
  for (let i = 0; i < 40; i++) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(i / 40 * Math.PI * 2); ctx.translate(0, -399);
    ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(0, 17);
    const sign = rng() > 0.5 ? 1 : -1;
    ctx.moveTo(0, -14); ctx.lineTo(11 * sign, -4); ctx.lineTo(0, 6);
    if (i % 3) { ctx.moveTo(-8, 9); ctx.lineTo(8, 9); }
    else { ctx.moveTo(-8, -9); ctx.lineTo(8, 9); }
    ctx.stroke(); ctx.restore();
  }
  for (let i = 0; i < 3; i++) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(i * Math.PI * 2 / 3);
    ctx.beginPath();
    for (let j = 0; j < 3; j++) { const a = j * Math.PI * 2 / 3 - Math.PI / 2; ctx.lineTo(Math.cos(a) * 333, Math.sin(a) * 333); }
    ctx.closePath(); ctx.stroke(); ctx.restore();
  }
  ctx.beginPath(); ctx.ellipse(cx, cy, 120, 46, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy - 40); ctx.lineTo(cx + 16, cy); ctx.lineTo(cx, cy + 40); ctx.lineTo(cx - 16, cy); ctx.closePath(); ctx.fill();
  return image;
}

/** Cut basalt voussoirs with mineral noise and fine branching fissures. */
export function altarTopCanvas(): HTMLCanvasElement {
  const [image, ctx] = canvas(768);
  const rng = mulberry32(9411);
  const pixels = ctx.createImageData(768, 768);
  for (let y = 0; y < 768; y++) {
    for (let x = 0; x < 768; x++) {
      const distance = Math.hypot(x - 384, y - 384);
      const vein = Math.sin(x * 0.025 + Math.sin(y * 0.011) * 4) * 5 + Math.cos(y * 0.041 + x * 0.009) * 2;
      const shade = 65 + vein + (rng() - 0.5) * 23 + Math.sin(distance * 0.07) * 2;
      const i = (y * 768 + x) * 4;
      pixels.data[i] = shade * 0.73; pixels.data[i + 1] = shade * 0.91;
      pixels.data[i + 2] = shade * 0.84; pixels.data[i + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  for (const radius of [367, 348, 291]) {
    ctx.beginPath(); ctx.arc(384, 384, radius, 0, Math.PI * 2);
    ctx.strokeStyle = "#101c16"; ctx.lineWidth = 5; ctx.stroke();
    ctx.beginPath(); ctx.arc(384, 384, radius - 3, 0, Math.PI * 2);
    ctx.strokeStyle = "#77806b55"; ctx.lineWidth = 1; ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2 + 0.12;
    ctx.beginPath(); ctx.moveTo(384 + Math.cos(a) * 290, 384 + Math.sin(a) * 290);
    ctx.lineTo(384 + Math.cos(a) * 375, 384 + Math.sin(a) * 375);
    ctx.strokeStyle = "#111d16"; ctx.lineWidth = 3; ctx.stroke();
  }
  for (let i = 0; i < 29; i++) {
    const a = rng() * Math.PI * 2;
    let x = 384 + Math.cos(a) * (100 + rng() * 270);
    let y = 384 + Math.sin(a) * (100 + rng() * 270);
    const path = new Path2D(); path.moveTo(x, y);
    for (let step = 0; step < 7; step++) { x += (rng() - 0.5) * 31; y += (rng() - 0.5) * 40; path.lineTo(x, y); }
    ctx.strokeStyle = "#84907244"; ctx.lineWidth = 2.8; ctx.stroke(path);
    ctx.strokeStyle = "#0a180e"; ctx.lineWidth = 1.3; ctx.stroke(path);
  }
  return image;
}

/** Central differences produce a real tangent-space normal texture, not a colour overlay. */
export function normalCanvas(source: HTMLCanvasElement, strength = 1): HTMLCanvasElement {
  const [image, ctx] = canvas(source.width, source.height);
  const input = source.getContext("2d")!.getImageData(0, 0, source.width, source.height).data;
  const output = ctx.createImageData(source.width, source.height);
  const { width, height } = source;
  const sample = (x: number, y: number) => input[(((y + height) % height) * width + (x + width) % width) * 4 + 1] / 255;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const dx = (sample(x - 1, y) - sample(x + 1, y)) * strength;
    const dy = (sample(x, y - 1) - sample(x, y + 1)) * strength;
    const length = Math.hypot(dx, dy, 1);
    const i = (y * width + x) * 4;
    output.data[i] = (dx / length * 0.5 + 0.5) * 255;
    output.data[i + 1] = (dy / length * 0.5 + 0.5) * 255;
    output.data[i + 2] = (1 / length * 0.5 + 0.5) * 255;
    output.data[i + 3] = 255;
  }
  ctx.putImageData(output, 0, 0);
  return image;
}

export function softDotCanvas(flame = false): HTMLCanvasElement {
  const [image, ctx] = canvas(64, flame ? 128 : 64);
  ctx.save();
  if (flame) ctx.scale(1, 2);
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, flame ? "rgba(255,255,228,1)" : "rgba(255,255,255,1)");
  gradient.addColorStop(0.12, flame ? "rgba(255,231,170,0.95)" : "rgba(255,255,255,0.95)");
  gradient.addColorStop(0.35, flame ? "rgba(255,168,70,0.55)" : "rgba(255,255,255,0.55)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 64, 64); ctx.restore();
  return image;
}

/** Split oak, scored edges and ink stains. Original procedural tabletop art. */
export function woodTableCanvas(): HTMLCanvasElement {
  const [image, ctx] = canvas(1024, 1024), rng = mulberry32(6806);
  const pixels = ctx.createImageData(1024, 1024);
  for (let y = 0; y < 1024; y++) for (let x = 0; x < 1024; x++) {
    const grain = Math.sin(x * .085 + Math.sin(y * .008) * 3.2) * 5 + Math.sin(x * .7 + y * .011) * 2;
    const plank = Math.floor(x / 128) % 3;
    const shade = 77 + grain + (rng() - .5) * 11 + plank * 3;
    const i = (y * 1024 + x) * 4;
    pixels.data[i] = shade * 1.12; pixels.data[i + 1] = shade; pixels.data[i + 2] = shade * .76; pixels.data[i + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  for (let x = 128; x < 1024; x += 128) { ctx.fillStyle = '#12140f'; ctx.fillRect(x, 0, 2, 1024); ctx.fillStyle = '#8e80652b'; ctx.fillRect(x + 2, 0, 1, 1024); }
  ctx.strokeStyle = '#b4a07955'; ctx.lineWidth = 1;
  ctx.strokeRect(24, 24, 976, 976); ctx.strokeRect(30, 30, 964, 964);
  for (let i = 0; i < 150; i++) {
    const x = rng() * 1024, y = rng() * 1024;
    ctx.strokeStyle = i % 3 ? '#d5ba7f15' : '#02060455';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rng() - .5) * 16, y + rng() * 85); ctx.stroke();
  }
  return image;
}
