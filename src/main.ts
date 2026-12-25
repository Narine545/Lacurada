import "./style.css";
import { TableScene } from "./scene/TableScene";
import { DungeonSynth } from "./audio/DungeonSynth";
import { LacuradaGame } from "./game/LacuradaGame";
import { preloadArtwork } from "./scene/textures";
import { readPreferences, savePreferences } from "./preferences";

const canvas = document.getElementById("renderCanvas") as HTMLCanvasElement;
const overlays = document.getElementById("overlays")!;
let table: TableScene | undefined;
let audio: DungeonSynth | undefined;
let game: LacuradaGame | undefined;

async function boot(): Promise<void> {
  savePreferences(readPreferences());
  overlays.innerHTML = `<div class="boot-screen"><span class="brand-word">Lacurada</span><p>Камень вспоминает ваше имя.</p><div class="boot-line"></div><span class="micro-label">СВЕЧИ ЗАЖИГАЮТСЯ</span></div>`;
  try {
    await preloadArtwork();
    table = TableScene.create(canvas, {
      onCardPicked: (uid) => game?.on3DCardPicked(uid),
      onCardHover: (uid, x, y) => game?.on3DCardHover(uid, x, y),
      onEnemyPicked: () => game?.onEnemyClicked(),
      onEnemyHover: (hover) => game?.on3DEnemyHover(hover),
    });
    if (import.meta.env.DEV) Object.assign(window, { __lacuradaScene: table.scene });
    audio = new DungeonSynth();
    audio.setMuted(true);
    game = new LacuradaGame(table, audio);
    table.run();
    await game.start();
    await table.scene.whenReadyAsync();
    overlays.innerHTML = "";
    document.body.classList.add("ready");
  } catch (error) {
    console.error("[LACURADA] Unable to light the chamber:", error);
    table?.dispose();
    game?.dispose();
    audio?.dispose();
    overlays.innerHTML = `<div class="boot-screen"><div class="boot-error"><span class="micro-label">ЗАПРЕТНЫЙ АРХИВ · СЦЕНА НЕДОСТУПНА</span><h1>Тьма не отвечает.</h1><p>Ритуальной камере нужен WebGL. Включите аппаратное ускорение или откройте её в актуальной версии Chrome, Firefox, Edge или Safari.</p><button class="primary-button" id="retryBoot">ПОПРОБОВАТЬ СНОВА ↻</button></div></div>`;
    document.getElementById("retryBoot")!.addEventListener("click", () => window.location.reload());
  }
}

void boot();

if (import.meta.hot) {
  import.meta.hot.dispose(() => { game?.dispose(); audio?.dispose(); table?.dispose(); });
}
