import "./style.css";
import type { ApproachScene } from "./arrival/ApproachScene";
import {hasWalkSave,readWalk,consumeWalkSeed} from "./arrival/approachPlan";
import type { TableScene } from "./scene/TableScene";
import type { DungeonSynth } from "./audio/DungeonSynth";
import type { LacuradaGame } from "./game/LacuradaGame";
import type { VisitGame } from "./game/VisitGame";
import { FrontDoor } from "./ui/FrontDoor";
import { hasSeenPrologue } from "./game/prologue";
import { VISIT_SAVE_KEY, readVisit } from "./game/visitSession";
import { storyCue } from "./game/visitStory";
import { newRunSeed } from "./game/runStorage";
import { readPreferences, savePreferences } from "./preferences";
import { applyTextStyle, readTextStyle } from "./ui/textStyle";

const canvas = document.getElementById("renderCanvas") as HTMLCanvasElement;
const overlays = document.getElementById("overlays")!;
const legacy=import.meta.env.DEV && new URLSearchParams(location.search).has("legacy");
let table: TableScene | undefined;
let audio: DungeonSynth | undefined;
let game: LacuradaGame | VisitGame | undefined;
let front:FrontDoor|undefined;
let approach:ApproachScene|undefined;
let disposed=false,started=false,entering=false,failed=false;
let initialNewSeed:number|undefined;
let releaseEntry!:()=>void;
const entryRequested=new Promise<void>(resolve=>{releaseEntry=resolve;});
savePreferences(readPreferences());
applyTextStyle(readTextStyle());

/** A background tab must not skip the requested moment of total darkness. */
function visiblePause(milliseconds:number):Promise<void> {
  return new Promise(resolve=>{
    let elapsed=0,last=performance.now();
    const visibility=()=>{last=performance.now();};
    const finish=()=>{document.removeEventListener("visibilitychange",visibility);resolve();};
    document.addEventListener("visibilitychange",visibility);
    const frame=(now:number)=>{
      if(disposed){finish();return;}
      if(!document.hidden)elapsed+=Math.max(0,now-last);last=now;
      if(elapsed>=milliseconds)finish();else requestAnimationFrame(frame);
    };requestAnimationFrame(frame);
  });
}
async function arrival():Promise<void> {
  if(disposed || !front || !table)return;
  // A deferred cold-menu reset has already checkpointed by this callback.
  // Acknowledge it before the first await, never during an unfinished walk.
  acknowledgeWalkSeed();
  table.prepareEntrance();front.blackout();table.pausePresentation(false);
  await visiblePause(950);if(disposed)return;
  // The opaque DOM blackout goes away only after the WebGL world is gated.
  // The next light belongs to the actual two life candles, never an overlay.
  front.showCandles();await table.revealEntrance(amount=>front?.setHudReveal(amount));
  if(!disposed)await front.hide();
}
/** Existing table saves keep their exact continuation. A fresh visitor (or
 * an explicitly confirmed new game) takes the path; a half-finished walk
 * resumes its own pose without touching the card RNG or narrative trail. */
function acknowledgeWalkSeed():void {
  if(!hasWalkSave())return;
  const walk=readWalk();
  if(walk.complete && (walk.pendingSeed===undefined || readVisit().visit?.seed===walk.pendingSeed))consumeWalkSeed();
}
function needsApproach():boolean {
  return !!approach || (hasWalkSave()?!readWalk().complete:!readVisit().visit);
}
async function walkIn(reset:boolean,seed?:number):Promise<void> {
  if(!front || disposed)return;
  table?.pausePresentation(true);front.blackout();
  if(approach)approach.restart(seed);
  else {
    const {ApproachScene}=await import("./arrival/ApproachScene");if(disposed)return;
    approach=new ApproachScene({menu:openMenu,finished:()=>{void finishApproach().catch(reportFailure);}},reset,seed);
    await approach.ready();
  }
  if(disposed)return;
  await front.hide();document.getElementById("app")!.inert=true;
  approach.pause(false);entering=false;
}
async function finishApproach():Promise<void> {
  if(disposed || !approach || !front)return;
  entering=true;front.blackout();initialNewSeed=readWalk().pendingSeed;
  approach.pause(true);approach.dispose();approach=undefined;
  document.getElementById("app")!.inert=true;
  if(!started){releaseEntry();return;}
  await arrival();
  if(!disposed){table?.pausePresentation(false);(game as VisitGame|undefined)?.resumeFromMenu();}
  entering=false;
}
async function enter(replay:boolean,fresh=false):Promise<void> {
  if(entering || failed || disposed || !front)return;entering=true;
  const showStory=replay || fresh || (!started && !hasSeenPrologue());
  if(showStory && !await front.prologue()){entering=false;return;}
  if(disposed || failed)return;
  if(fresh){
    const seed=newRunSeed(readVisit().visit?.seed);
    if(started && !(game as VisitGame).startNewGame(seed)){
      await front.hide();table?.pausePresentation(false);(game as VisitGame).resumeFromMenu();entering=false;return;
    }
    if(!started)initialNewSeed=seed;
    await walkIn(true,started?undefined:seed);return;
  }
  if(approach){await front.hide();document.getElementById("app")!.inert=true;approach.pause(false);entering=false;return;}
  if(needsApproach()){await walkIn(false,readWalk().pendingSeed);return;}
  if(!started){initialNewSeed=readWalk().pendingSeed;front.blackout();releaseEntry();return;}
  if(replay)await arrival();else await front.hide();
  if(!disposed){table?.pausePresentation(false);(game as VisitGame|undefined)?.resumeFromMenu();}
  entering=false;
}
function openMenu():void {
  if(!disposed && (started || approach) && front && !entering){approach?.pause(true);table?.pausePresentation(true);front.showMenu(true);}
}
function reportFailure(error:unknown):void {
  if(disposed)return;failed=true;entering=false;
  console.error("[LACURADA] Unable to open Morana’s home:",error);
  approach?.dispose();approach=undefined;game?.dispose();table?.dispose();audio?.dispose();front?.error();
}

if(!legacy){
  front=new FrontDoor({
    enter:replay=>{void enter(replay).catch(reportFailure);},newGame:()=>{void enter(false,true).catch(reportFailure);},onMix:mix=>{audio?.setLevels(mix);approach?.setMix(mix);},
    resumeLabel:()=>needsApproach() && (approach || hasWalkSave())?"Продолжить путь":started?"Вернуться за стол":undefined,
    hasVisit:()=>{try{return started || hasWalkSave() || localStorage.getItem(VISIT_SAVE_KEY)!==null;}catch{return started || !!approach;}},
    hasPendingGift:()=>game && "hasPendingGift" in game?game.hasPendingGift:readVisit().visit?.stage==="gift",
    hasPendingStory:()=>{
      if(game && "hasPendingStory" in game)return game.hasPendingStory;
      const visit=readVisit().visit;return !!visit && visit.stage!=="playing" && visit.combat.started && !!storyCue(visit.story,visit.round);
    },
  });
}else{
  overlays.innerHTML='<div class="boot-screen"><span class="brand-word">Lacurada</span><p>Открываем прежний спуск.</p><div class="boot-line"></div></div>';
}

async function boot():Promise<void> {
  try {
    // The photographed title is already on screen while WebGL is imported.
    const [{TableScene},{DungeonSynth},{preloadArtwork}]=await Promise.all([
      import("./scene/TableScene"),import("./audio/DungeonSynth"),import("./scene/textures"),
    ]);
    if(disposed)return;
    await preloadArtwork(!legacy);if(disposed)return;
    table=TableScene.create(canvas,{
      onEnemyPicked:()=>game?.onEnemyClicked(),onEnemyHover:hover=>game?.on3DEnemyHover(hover),
      onProjected:projection=>game?.setTableProjection(projection),
    },!legacy);
    if(import.meta.env.DEV)Object.assign(window,{__lacuradaScene:table.scene});
    audio=new DungeonSynth();audio.setMuted(true);
    if(legacy){const {LacuradaGame}=await import("./game/LacuradaGame");game=new LacuradaGame(table,audio);}
    else {const {VisitGame}=await import("./game/VisitGame");game=new VisitGame(table,audio,openMenu);}
    if(disposed){game.dispose();return;}
    table.run();
    const ready=async()=>{await Promise.all([table!.scene.whenReadyAsync(),document.fonts.ready]);};
    if(legacy)await game.start(async()=>{await ready();if(!disposed)overlays.replaceChildren();});
    else await (game as VisitGame).start(arrival,async()=>{
      await ready();if(disposed)return;
      table!.pausePresentation(true);await entryRequested;return initialNewSeed;
    });
    if(disposed)return;if(!legacy)acknowledgeWalkSeed();started=true;entering=false;document.body.classList.add("ready");
  }catch(error){
    if(disposed)return;failed=true;entering=false;
    console.error("[LACURADA] Unable to light the chamber:",error);
    approach?.dispose();approach=undefined;game?.dispose();table?.dispose();audio?.dispose();
    if(front)front.error();
    else {
      overlays.innerHTML='<div class="boot-screen"><div class="boot-error"><h1>Не удалось зажечь свет.</h1><p>Чтобы увидеть стол, нужен WebGL. Проверь аппаратное ускорение браузера. Сохранённые карты остались на месте.</p><button class="primary-button" id="retryBoot">ПОПРОБОВАТЬ СНОВА ↻</button></div></div>';
      document.getElementById("retryBoot")!.addEventListener("click",()=>location.reload());
    }
  }
}
void boot();

if(import.meta.hot){
  import.meta.hot.dispose(()=>{
    disposed=true;releaseEntry();approach?.dispose();game?.dispose();audio?.dispose();table?.dispose();front?.dispose();
    document.body.classList.remove("ready");
  });
}
