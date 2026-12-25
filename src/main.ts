import "./style.css";
import { TableScene } from "./scene/TableScene";
import { DungeonSynth } from "./audio/DungeonSynth";
import { LacuradaGame } from "./game/LacuradaGame";

/* ------------------------------------------------------------------ */
/*  LACURADA — entry point. Babylon.js 9 (physical lights, ES modules) */
/* ------------------------------------------------------------------ */

const canvas = document.getElementById("renderCanvas") as HTMLCanvasElement;

let game: LacuradaGame | null = null;
const table = TableScene.create(canvas, {
  onCardPicked: (uid) => game?.on3DCardPicked(uid),
  onCardHover: (uid, x, y) => game?.on3DCardHover(uid, x, y),
  onEnemyPicked: () => game?.onEnemyClicked(),
  onEnemyHover: (hover) => game?.on3DEnemyHover(hover),
});
const audio = new DungeonSynth();
game = new LacuradaGame(table, audio);

table.run();
window.addEventListener("resize", () => table.resize());

void game.showTitle().catch((err) => {
  console.error("[LACURADA] failed to start:", err);
  const el = document.getElementById("overlays");
  if (el) {
    el.innerHTML = `
      <div class="overlay">
        <div class="panelCard">
          <h2>Тьма не отвечает</h2>
          <p class="loreWhisper">WebGL не смог проснуться в этом браузере. Попробуйте Chrome, Edge, Firefox или Safari с включённым аппаратным ускорением.</p>
          <p class="loreWhisper" style="font-size:13px;opacity:.6">${err instanceof Error ? err.message : String(err)}</p>
        </div>
      </div>`;
  }
});
