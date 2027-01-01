import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HudCallbacks, HudInfo } from "../ui/Hud";
import type { TableScene } from "../scene/TableScene";
import type { DungeonSynth } from "../audio/DungeonSynth";
import type { GameEvent } from "./types";
import type { RunSnapshot } from "./runStorage";
import { RUN_SAVE_KEY } from "./runStorage";
import { readVisit, patternForRound, VisitSession, VISIT_SAVE_KEY, type VisitSnapshot } from "./visitSession";
import type {StoryBeat} from "./visitStory";
import { VisitGame } from "./VisitGame";
import { planTurn, type ReaderAction } from "../../tests/support/reader";

const view=vi.hoisted(()=>({
  cb:null as HudCallbacks|null,overlay:false,info:null as HudInfo|null,visit:null as VisitSnapshot|null,
  begin:null as (()=>void)|null,next:null as (()=>void)|null,claim:null as ((id:string)=>void)|null,
  change:null as ((ids:string[])=>boolean)|null,offered:[] as string[],wait:null as Promise<void>|null,
  events:[] as GameEvent[],remarks:[] as string[],saved:false,story:null as StoryBeat|null,asideDone:null as (()=>void)|null,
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
  showVisitStory(beat:StoryBeat){view.story=beat;}
  hideVisitStory(){view.story=null;}
  focusVisitStory(){} hideAuntLine(){}
  auntSays(text:string,_expression:unknown,done?:()=>void){view.remarks.push(text);view.asideDone=done??null;}
  setRunInfo(_seed:number,saved:boolean){view.saved=saved;}
  whenHandSettled(){return Promise.resolve();}
  animateEvent(event:GameEvent){view.events.push(event);return view.wait??Promise.resolve();}
  projectLane(){return{x:0,y:0};}
  clearHandInstant(){} freezeHand(){} setTableProjection(){} setMusicMuted(){} clearLog(){} log(){} hideTooltip(){} setHint(){} floatText(){} renderBoard(){}
  showHelp(){view.overlay=true;} showDeck(){} confirmRestart(){}
  dispose(){view.overlay=false;view.story=null;}
}}));
const saved=()=>{const state=readVisit().visit;expect(state,"every checkpoint must survive strict hydration").not.toBeNull();return state!;};
const cb=()=>view.cb!;
const flush=()=>vi.runAllTimersAsync();
let current:VisitGame|undefined;
const keys=new Map<string,(event:any)=>void>();
function presentation(onMainMenu?:()=>void){
  const table={
    engine:{getRenderingCanvas:()=>({style:{cursor:"default"}})},
    setHand:vi.fn(),setHandHover:vi.fn(),setHandCardVisible:vi.fn(),setBoard:vi.fn(),setBoardCardVisible:vi.fn(),
    dealCard:vi.fn(async()=>{}),playHeldCard:vi.fn(async()=>{}),clearCardMotion:vi.fn(),animateBoardEvent:vi.fn(async()=>{}),
    setView:vi.fn(),setAuntExpression:vi.fn(),setInteraction:vi.fn(),setPlacementMode:vi.fn(),setPiles:vi.fn(),setScale:vi.fn(),setDepth:vi.fn(),
    spawnEnemy:vi.fn(async()=>{}),whenViewSettled:vi.fn(async()=>{}),ringBell:vi.fn(),playerHitAnim:vi.fn(),
  };
  const audio={muted:true,intensity:0,start:vi.fn(),setMuted(value:boolean){this.muted=value;},draw(){},select(){},error(){},playCard(){},blockedHit(){},hit(){},rotSfx(){},reward:vi.fn(),victory:vi.fn()};
  const game=new VisitGame(table as unknown as TableScene,audio as unknown as DungeonSynth,onMainMenu);current=game;return{game,table,audio};
}
async function begin(game:VisitGame){await game.start();view.overlay=false;view.begin!();await flush();expect(saved().stage).toBe("playing");}
async function execute(game:VisitGame,action:ReaderAction){
  if(action.type==="draw")cb().onDraw(action.pile);
  else if(action.type==="bell")cb().onEndTurn();
  else{game.onCardClicked(action.uid);for(const uid of action.sacrifices)game.onSacrifice(uid);game.onPlace(action.lane);}
  await flush();saved();
}
function readStory(){
  for(let i=0;i<40 && view.story;i++){const beat=view.story;expect(cb().onStoryReply!(beat.id,beat.replies?.[0].id??"next")).toBe(true);}
  expect(view.story).toBeNull();
}
async function win(game:VisitGame,read=true){
  for(let turn=0;turn<20 && saved().stage==="playing";turn++){
    const s=saved();for(const action of planTurn({...s,depthIndex:patternForRound(s.round)} as unknown as RunSnapshot))await execute(game,action);
  }
  expect(saved().stage).toBe("gift");if(read)readStory();
}
beforeEach(()=>{
  vi.useFakeTimers();vi.setSystemTime(4242);keys.clear();
  vi.stubGlobal("window",{addEventListener:(name:string,listener:(event:any)=>void)=>keys.set(name,listener)});
  const memory=new Map<string,string>();vi.stubGlobal("localStorage",{getItem:(key:string)=>memory.get(key)??null,setItem:(key:string,value:string)=>memory.set(key,value)});
  vi.stubGlobal("document",{body:{classList:{contains:()=>false,remove:vi.fn()}}});
  Object.assign(view,{cb:null,overlay:false,info:null,visit:null,begin:null,next:null,claim:null,change:null,offered:[],wait:null,events:[],remarks:[],saved:false,story:null,asideDone:null});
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
    const committed=saved();expect(game.startNewGame(13)).toBe(false);expect(saved()).toEqual(committed);expect(committed.combat.playerBoard[2]?.uid).toBe(ember.uid);expect(committed.combat.hand).toHaveLength(3);expect(view.events).toEqual([]);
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
  it("returns through the title without changing a selected plan, saved cards, seed or RNG",async()=>{
    const menu=vi.fn(),{game,audio,table}=presentation(menu);await begin(game);
    const before=saved(),uid=before.combat.hand[3].uid;game.onCardClicked(uid);
    cb().onMainMenu!();expect(menu).toHaveBeenCalledOnce();expect(view.overlay).toBe(false);
    expect(table.setInteraction).toHaveBeenLastCalledWith(true,before.combat.drawPending);
    cb().onEndTurn();cb().onDraw("side");game.onCardClicked(before.combat.hand[0].uid);game.onPlace(2);
    keys.get("keydown")!({key:"m",target:{closest:()=>null}});
    expect(saved()).toEqual(before);expect(audio.start).not.toHaveBeenCalled();
    game.resumeFromMenu();expect(view.info?.selectedUid).toBe(uid);expect(saved()).toEqual(before);
    game.onPlace(2);await flush();expect(saved().combat.playerBoard[2]?.uid).toBe(uid);
  });

  it("starts a confirmed new game behind the menu without erasing the album or edited deck",async()=>{
    localStorage.setItem(RUN_SAVE_KEY,"archived descent");localStorage.setItem("lacurada.print-preferences.v2","preferences untouched");
    const{game,table}=presentation(vi.fn());await begin(game);await win(game);view.claim!(saved().offered[0]);
    cb().onCollection!();const deck=[...saved().deck].reverse();expect(view.change!(deck)).toBe(true);
    view.overlay=false;view.next!();await flush();
    const before=saved(),uid=before.combat.hand.at(-1)!.uid;game.onCardClicked(uid);expect(view.info?.selectedUid).toBe(uid);
    cb().onMainMenu!();expect(game.startNewGame(0)).toBe(true);const fresh=saved();
    expect(fresh.seed).toBe(0);expect(fresh.stage).toBe("playing");expect(fresh.round).toBe(before.round);
    expect(fresh.story).toEqual({version:1,firstRound:fresh.round,trail:[]});expect(before.story.trail.length).toBeGreaterThan(0);
    expect(fresh.owned).toEqual(before.owned);expect(fresh.deck).toEqual(deck);expect(fresh.battleDeck.map(c=>c.defId)).toEqual(deck);
    expect([fresh.wins,fresh.losses]).toEqual([before.wins,before.losses]);
    expect(fresh.combat.turn).toBe(1);expect(fresh.combat.hand).toHaveLength(4);expect(fresh.combat.playerBoard).toEqual([null,null,null,null]);
    expect(view.info?.selectedUid).toBeNull();expect(view.info?.sacrifices).toEqual([]);expect(view.info?.instantHand).toBe(true);
    expect(table.setInteraction).toHaveBeenLastCalledWith(true,false);expect(table.setView).toHaveBeenLastCalledWith("seated");
    expect(table.setAuntExpression).toHaveBeenLastCalledWith("crossed");
    expect(localStorage.getItem(RUN_SAVE_KEY)).toBe("archived descent");expect(localStorage.getItem("lacurada.print-preferences.v2")).toBe("preferences untouched");
    cb().onEndTurn();expect(saved()).toEqual(fresh);game.resumeFromMenu();expect(saved()).toEqual(fresh);
    expect(table.setInteraction).toHaveBeenLastCalledWith(false,false);expect(view.remarks.at(-1)).toContain("уголька");
  });
  it("refuses a new game with an unclaimed gift and resumes that exact offer from the menu",async()=>{
    const{game}=presentation(vi.fn());await begin(game);await win(game);const won=saved();
    expect(game.hasPendingGift).toBe(true);cb().onMainMenu!();expect(view.overlay).toBe(false);
    expect(game.startNewGame(13)).toBe(false);expect(saved()).toEqual(won);expect(view.overlay).toBe(false);
    game.resumeFromMenu();expect(view.overlay).toBe(true);expect(view.offered).toEqual(won.offered);expect(saved()).toEqual(won);
    view.claim!(won.offered[1]);expect(game.hasPendingGift).toBe(false);
    cb().onMainMenu!();expect(game.startNewGame(13)).toBe(true);expect(saved().owned).toEqual([...won.owned,won.offered[1]]);
  });
  it("keeps card and lane keyboard actions live while the eye hides the interface",async()=>{
    const{game}=presentation();await begin(game);
    vi.stubGlobal("document",{body:{classList:{contains:(key:string)=>key==="inspecting",remove:vi.fn()}}});
    const ember=saved().combat.hand.find(c=>c.defId==="ember")!,index=saved().combat.hand.findIndex(c=>c.uid===ember.uid);
    const press=(key:string)=>keys.get("keydown")!({key,preventDefault:vi.fn()});
    press(String(index+1));expect(view.info?.selectedUid).toBe(ember.uid);press("a");await flush();
    expect(saved().combat.playerBoard[0]?.uid).toBe(ember.uid);
  });
  it("honours a new-game choice during cold boot before revealing the old saved hand or any native dialog",async()=>{
    const old=new VisitSession(4242);old.begin();old.play(old.snapshot().combat.hand[3].uid,2);
    const before=old.snapshot();localStorage.setItem(VISIT_SAVE_KEY,JSON.stringify(before));
    const{game}=presentation(vi.fn());let release!:(seed:number|undefined)=>void;
    const choice=new Promise<number|undefined>(resolve=>{release=resolve;});
    const reveal=vi.fn(async()=>{
      expect(saved().seed).toBe(0);expect(saved().owned).toEqual(before.owned);expect(saved().combat.playerBoard).toEqual([null,null,null,null]);
      expect(view.overlay).toBe(false);expect(view.info?.instantHand).toBe(true);
    });
    const starting=game.start(reveal,()=>choice);expect(reveal).not.toHaveBeenCalled();expect(saved()).toEqual(before);
    release(0);await starting;expect(reveal).toHaveBeenCalledOnce();expect(saved().seed).toBe(0);expect(saved().stage).toBe("playing");
    expect(saved().combat.hand).toHaveLength(4);expect(view.overlay).toBe(false);
  });

  it("lets cards move during the authored conversation and checkpoints an answer before any new reveal",async()=>{
    localStorage.setItem("lacurada.aunt-introduction.v1",JSON.stringify({complete:true}));
    const{game}=presentation();await begin(game);expect(view.story?.id).toBe("potion.question");expect(view.overlay).toBe(false);
    const before=saved();expect(cb().onStoryReply!("potion.question","next")).toBe(true);
    expect({...saved(),story:before.story}).toEqual(before);expect(view.story?.id).toBe("potion.rhetorical");
    game.onCardClicked(before.combat.hand[3].uid);game.onPlace(0);await flush();expect(saved().combat.playerBoard[0]?.uid).toBe(before.combat.hand[3].uid);
    expect(view.story?.id).toBe("potion.rhetorical");expect(cb().onStoryReply!("potion.question","next")).toBe(false);
    expect(cb().onStoryReply!("potion.rhetorical","next")).toBe(true);expect(cb().onStoryReply!("potion.choice","joke")).toBe(true);
    const answered=saved();expect(answered.story.trail.at(-1)?.reply).toBe("joke");game.dispose();
    const resumed=presentation();await resumed.game.start();expect(saved()).toEqual(answered);expect(view.story?.id).toBe("potion.liar");expect(view.overlay).toBe(false);
  });
  it("does not discard a conversation after an early win or let a menu reset bypass it",async()=>{
    const{game}=presentation(vi.fn());await begin(game);await win(game,false);const won=saved();
    expect(game.hasPendingGift).toBe(true);expect(game.hasPendingStory).toBe(true);expect(view.overlay).toBe(false);expect(view.offered).toEqual([]);expect(view.story?.part).toBe(0);
    cb().onMainMenu!();expect(view.story).toBeNull();expect(game.startNewGame(77)).toBe(false);expect(saved()).toEqual(won);
    game.resumeFromMenu();expect(view.story?.part).toBe(0);expect(view.overlay).toBe(false);
    readStory();expect(view.offered).toEqual(won.offered);expect(game.hasPendingStory).toBe(false);expect(view.overlay).toBe(true);
    view.claim!(won.offered[0]);view.overlay=false;view.next!();await flush();expect(view.story?.id).toBe("persistence");expect(saved().round).toBe(2);
  });

  it("waits until the final rules instruction is read before starting the first plot line",async()=>{
    const{game}=presentation();await begin(game);expect(view.story).toBeNull();
    expect(view.remarks.at(-1)).toContain("уголька");await execute(game,{type:"bell"});
    expect(saved().combat.turn).toBe(2);expect(view.remarks.at(-1)).toContain("одну карту");expect(view.story).toBeNull();
    const before=saved();expect(view.asideDone).not.toBeNull();view.asideDone!();
    expect(view.story?.id).toBe("potion.question");expect(view.overlay).toBe(false);expect(saved()).toEqual(before);
  });
  it("commits a story choice even while the already-committed card action is still animating",async()=>{
    localStorage.setItem("lacurada.aunt-introduction.v1",JSON.stringify({complete:true}));
    const{game,table}=presentation();await begin(game);let release!:()=>void;
    table.whenViewSettled.mockReturnValueOnce(new Promise<void>(resolve=>{release=resolve;}));
    const ember=saved().combat.hand[3];game.onCardClicked(ember.uid);game.onPlace(0);const committed=saved();expect(view.info?.busy).toBe(true);
    expect(cb().onStoryReply!("potion.question","next")).toBe(true);const answered=saved();expect({...answered,story:committed.story}).toEqual(committed);
    release();await flush();expect(saved()).toEqual(answered);expect(view.story?.id).toBe("potion.rhetorical");expect(view.info?.busy).toBe(false);
  });

});
