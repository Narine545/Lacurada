import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HudCallbacks, HudInfo } from "../ui/Hud";
import type { TableScene } from "../scene/TableScene";
import type { DungeonSynth } from "../audio/DungeonSynth";
import type { GameEvent } from "./types";
import type { RunSnapshot } from "./runStorage";
import { RUN_SAVE_KEY } from "./runStorage";
import { readVisit, patternForRound, type VisitSnapshot } from "./visitSession";
import { VisitGame } from "./VisitGame";
import { planTurn, type ReaderAction } from "../../tests/support/reader";

const view=vi.hoisted(()=>({
  cb:null as HudCallbacks|null,overlay:false,info:null as HudInfo|null,visit:null as VisitSnapshot|null,
  begin:null as (()=>void)|null,next:null as (()=>void)|null,claim:null as ((id:string)=>void)|null,
  change:null as ((ids:string[])=>boolean)|null,offered:[] as string[],wait:null as Promise<void>|null,
  events:[] as GameEvent[],remarks:[] as string[],saved:false,
}));
vi.mock("../ui/Hud",()=>({Hud:class{
  constructor(cb:HudCallbacks){view.cb=cb;}
  get hasOverlay(){return view.overlay;}
  sync(_engine:unknown,info:HudInfo){view.info=info;}
  setVisitInfo(visit:VisitSnapshot){view.visit=visit;}
  showAuntConversation(_visit:VisitSnapshot,begin:()=>void){view.overlay=true;view.begin=begin;}
  showVisitGift(visit:VisitSnapshot,claim:(id:string)=>void){view.overlay=true;view.offered=[...visit.offered];view.claim=claim;}
  showVisitBetween(_visit:VisitSnapshot,next:()=>void){view.overlay=true;view.next=next;}
  showCollection(_visit:VisitSnapshot,change:(ids:string[])=>boolean){view.overlay=true;view.change=change;}
  hideOverlays(){view.overlay=false;}
  auntSays(text:string){view.remarks.push(text);}
  setRunInfo(_seed:number,saved:boolean){view.saved=saved;}
  whenHandSettled(){return Promise.resolve();}
  animateEvent(event:GameEvent){view.events.push(event);return view.wait??Promise.resolve();}
  projectLane(){return{x:0,y:0};}
  clearHandInstant(){} freezeHand(){} setTableProjection(){} setMusicMuted(){} clearLog(){} log(){} hideTooltip(){} setHint(){} floatText(){} renderBoard(){}
  showHelp(){view.overlay=true;} showDeck(){} confirmRestart(){}
  dispose(){view.overlay=false;}
}}));
const saved=()=>{const state=readVisit().visit;expect(state,"every checkpoint must survive strict hydration").not.toBeNull();return state!;};
const cb=()=>view.cb!;
const flush=()=>vi.runAllTimersAsync();
let current:VisitGame|undefined;
const keys=new Map<string,(event:any)=>void>();
function presentation(){
  const table={
    engine:{getRenderingCanvas:()=>({style:{cursor:"default"}})},
    setHand:vi.fn(),setHandHover:vi.fn(),setHandCardVisible:vi.fn(),setBoard:vi.fn(),setBoardCardVisible:vi.fn(),
    dealCard:vi.fn(async()=>{}),playHeldCard:vi.fn(async()=>{}),clearCardMotion:vi.fn(),animateBoardEvent:vi.fn(async()=>{}),
    setView:vi.fn(),setInteraction:vi.fn(),setPlacementMode:vi.fn(),setPiles:vi.fn(),setScale:vi.fn(),setDepth:vi.fn(),
    spawnEnemy:vi.fn(async()=>{}),whenViewSettled:vi.fn(async()=>{}),ringBell:vi.fn(),playerHitAnim:vi.fn(),
  };
  const audio={muted:true,intensity:0,start:vi.fn(),setMuted(value:boolean){this.muted=value;},draw(){},select(){},error(){},playCard(){},blockedHit(){},hit(){},rotSfx(){},reward:vi.fn(),victory:vi.fn()};
  const game=new VisitGame(table as unknown as TableScene,audio as unknown as DungeonSynth);current=game;return{game,table,audio};
}
async function begin(game:VisitGame){await game.start();view.overlay=false;view.begin!();await flush();expect(saved().stage).toBe("playing");}
async function execute(game:VisitGame,action:ReaderAction){
  if(action.type==="draw")cb().onDraw(action.pile);
  else if(action.type==="bell")cb().onEndTurn();
  else{game.onCardClicked(action.uid);for(const uid of action.sacrifices)game.onSacrifice(uid);game.onPlace(action.lane);}
  await flush();saved();
}
async function win(game:VisitGame){
  for(let turn=0;turn<20 && saved().stage==="playing";turn++){
    const s=saved();for(const action of planTurn({...s,depthIndex:patternForRound(s.round)} as unknown as RunSnapshot))await execute(game,action);
  }
  expect(saved().stage).toBe("gift");
}
beforeEach(()=>{
  vi.useFakeTimers();vi.setSystemTime(4242);keys.clear();
  vi.stubGlobal("window",{addEventListener:(name:string,listener:(event:any)=>void)=>keys.set(name,listener)});
  const memory=new Map<string,string>();vi.stubGlobal("localStorage",{getItem:(key:string)=>memory.get(key)??null,setItem:(key:string,value:string)=>memory.set(key,value)});
  vi.stubGlobal("document",{body:{classList:{contains:()=>false,remove:vi.fn()}}});
  Object.assign(view,{cb:null,overlay:false,info:null,visit:null,begin:null,next:null,claim:null,change:null,offered:[],wait:null,events:[],remarks:[],saved:false});
});
afterEach(()=>{current?.dispose();current=undefined;vi.useRealTimers();vi.unstubAllGlobals();});

describe("the aunt visit director",()=>{
  it("welcomes the player before dealing, starts muted and does not touch the archived campaign",async()=>{
    localStorage.setItem(RUN_SAVE_KEY,"archived descent");const{game,audio}=presentation();await game.start();
    expect(saved().stage).toBe("welcome");expect(saved().combat.hand).toEqual([]);expect(view.overlay).toBe(true);expect(audio.start).not.toHaveBeenCalled();
    game.onCardClicked(1);game.onPlace(0);expect(saved().stage).toBe("welcome");
    view.overlay=false;view.begin!();await flush();expect(saved().combat.hand).toHaveLength(4);expect(saved().stage).toBe("playing");
    expect(localStorage.getItem(RUN_SAVE_KEY)).toBe("archived descent");expect(view.remarks).toHaveLength(1);
    const before=saved();game.onEnemyClicked();expect(view.overlay).toBe(true);game.onCardClicked(before.combat.hand[3].uid);expect(saved()).toEqual(before);
  });
  it("cancels a plan by callback and Backspace without paying or leaving the camera stuck",async()=>{
    const{game,table}=presentation();await begin(game);const before=saved(),ember=before.combat.hand[3];
    game.onCardClicked(ember.uid);expect(view.info?.selectedUid).toBe(ember.uid);cb().onCancelSelection();expect(view.info?.selectedUid).toBeNull();expect(saved()).toEqual(before);
    game.onCardClicked(ember.uid);const preventDefault=vi.fn();keys.get("keydown")!({key:"Backspace",target:{closest:()=>null},preventDefault});
    expect(preventDefault).toHaveBeenCalled();expect(view.info?.selectedUid).toBeNull();expect(table.setView).toHaveBeenLastCalledWith("seated");expect(saved()).toEqual(before);
  });
  it("commits before camera/flight awaits, ignores double placement and never writes stale presentation after reload",async()=>{
    const{game,table}=presentation();await begin(game);let release!:()=>void;table.whenViewSettled.mockReturnValueOnce(new Promise<void>(resolve=>release=resolve));
    const ember=saved().combat.hand[3];game.onCardClicked(ember.uid);game.onPlace(2);game.onPlace(2);
    const committed=saved();expect(committed.combat.playerBoard[2]?.uid).toBe(ember.uid);expect(committed.combat.hand).toHaveLength(3);expect(view.events).toEqual([]);
    game.dispose();const resumed=presentation();await resumed.game.start();expect(saved()).toEqual(committed);
    release();await flush();expect(saved()).toEqual(committed);expect(view.events).toEqual([]);
  });
  it("restores the exact three gifts, claims one atomically and deals the enlarged next deck",async()=>{
    const{game,audio}=presentation();await begin(game);await win(game);const victory=saved(),offered=[...view.offered];
    expect(offered).toEqual(victory.offered);expect(audio.victory).toHaveBeenCalledOnce();
    game.dispose();const resumed=presentation();await resumed.game.start();expect(view.offered).toEqual(offered);
    const claim=view.claim!;claim(offered[1]);const awarded=saved();claim(offered[0]);expect(saved()).toEqual(awarded);
    expect(awarded.owned).toHaveLength(9);expect(awarded.deck.at(-1)).toBe(offered[1]);expect(resumed.audio.reward).toHaveBeenCalledOnce();
    expect(view.next).not.toBeNull();view.overlay=false;view.next!();await flush();const next=saved();expect(next.round).toBe(2);expect(next.battleDeck).toHaveLength(9);expect(next.owned).toEqual(awarded.owned);
    expect(resumed.table.setDepth).toHaveBeenLastCalledWith("В гостях у тёти","2",false);
  });
  it("does not permit a mid-match album edit, while a between-match edit is saved for the next deal",async()=>{
    const{game}=presentation();await begin(game);cb().onCollection!();expect(view.change!([...saved().deck].reverse())).toBe(false);view.overlay=false;
    await win(game);view.claim!(saved().offered[0]);cb().onCollection!();const next=[...saved().deck].reverse();expect(view.change!(next)).toBe(true);expect(saved().deck).toEqual(next);
    view.overlay=false;view.next!();await flush();expect(saved().battleDeck.map(c=>c.defId)).toEqual(next);
  });
});
