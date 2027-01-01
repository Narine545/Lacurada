import { CARDS, STARTER_IDS, OPENING_HAND, deckEntry } from "./cards";
import { CombatEngine, type CombatSnapshot } from "./combatEngine";
import { ENCOUNTERS } from "./enemies";
import type { RunStorage } from "./runStorage";
import { parseBattle } from "./combatStorage";
import { advanceVisitStory, newVisitStory, parseVisitStory, storyCue, type VisitStoryProgress } from "./visitStory";
import { mulberry32, shuffle, type ActionResult, type DeckEntry, type DrawPile, type EnemyDef, type SeededRandom } from "./types";

export const VISIT_SAVE_KEY = "lacurada.aunt-visit.v1";
export const VISIT_RECOVERY_KEY = "lacurada.aunt-visit.recovery.v1";
export const VISIT_FORMAT = { version: 1, rules: "aunt-table-1" } as const;
export const COLLECTION_SIZE = Object.keys(CARDS).length;
export const MIN_DECK = 8, MAX_DECK = COLLECTION_SIZE;
export type VisitStage = "welcome" | "playing" | "gift" | "between" | "complete";
export interface VisitSnapshot {
  version: 1; rules: typeof VISIT_FORMAT.rules;
  seed: number; rngState: number; round: number; wins: number; losses: number; stage: VisitStage;
  owned: string[]; deck: string[]; battleDeck: DeckEntry[]; offered: string[]; combat: CombatSnapshot;
  story: VisitStoryProgress;
}
const PATTERNS = [0, 1, 0, 2, 1, 3, 0, 4] as const;
export const patternForRound = (round: number): number => PATTERNS[(round - 1) % PATTERNS.length];
/** Old opponents remain authored rules data. Only their card patterns are used
 * here; the visible person, conversation and long-term goal are always Aunt. */
export function auntOpponent(round: number): EnemyDef {
  return { ...ENCOUNTERS[patternForRound(round)], name: "Тётя", title: "Ещё одна партия, пока не остыл чай", boss: false, elite: false,
    intro: "Проходи. Я как раз достала карты.", flavor: "За этим столом всегда найдётся место для тебя." };
}
export function giftChoices(owned: readonly string[], rng: () => number): string[] {
  const have = new Set(owned);
  return shuffle(Object.keys(CARDS).filter(id => !have.has(id)), rng).slice(0, 3);
}
const record = (v: unknown): v is Record<string, any> => !!v && typeof v === "object" && !Array.isArray(v);
const int = (v: unknown, min = 0, max = 1_000_000): v is number => Number.isSafeInteger(v) && (v as number) >= min && (v as number) <= max;
const cardIds = (v: unknown): v is string[] => Array.isArray(v) && v.length <= COLLECTION_SIZE && v.every(id => typeof id === "string" && Object.hasOwn(CARDS,id)) && new Set(v).size === v.length;

/** Validate the album and battle together. No shuffling constructor runs
 * during hydration; the legacy campaign envelope is not involved. */
export function parseVisit(value: unknown): VisitSnapshot | null {
  const v=value;if(!record(v) || v.version!==1 || v.rules!==VISIT_FORMAT.rules || !int(v.seed,0,0xffffffff) || !int(v.rngState,0,0xffffffff))return null;
  if(!int(v.round,1) || !int(v.wins) || !int(v.losses) || !["welcome","playing","gift","between","complete"].includes(v.stage))return null;
  if(!cardIds(v.owned) || !STARTER_IDS.every(id=>v.owned.includes(id)) || !cardIds(v.deck) || v.deck.length<MIN_DECK || v.deck.length>MAX_DECK || v.deck.some(id=>!v.owned.includes(id)))return null;
  if(!Array.isArray(v.battleDeck) || v.battleDeck.length<MIN_DECK || v.battleDeck.length>MAX_DECK || v.battleDeck.some((c:unknown)=>!record(c) || !v.owned.includes(c.defId) || c.attackBonus!==0 || c.healthBonus!==0))return null;
  if(new Set(v.battleDeck.map((c:DeckEntry)=>c.defId)).size!==v.battleDeck.length || !cardIds(v.offered) || !record(v.combat))return null;
  if(v.owned.length<COLLECTION_SIZE && v.wins!==v.owned.length-STARTER_IDS.length+(v.stage==="gift"?1:0))return null;
  const ended=v.combat.phase==="won" || v.combat.phase==="lost";
  if(v.round!==v.wins+v.losses+(ended?0:1))return null;
  if(v.stage==="welcome" && (v.round!==1 || v.combat.started) || v.stage==="playing" && (!v.combat.started || ended))return null;
  if(v.stage==="between" && !ended || v.stage==="complete" && (v.owned.length!==COLLECTION_SIZE || v.combat.phase!=="won"))return null;
  if(v.stage==="gift"){
    if(v.combat.phase!=="won" || v.offered.length!==Math.min(3,COLLECTION_SIZE-v.owned.length) || !v.offered.length || v.offered.some(id=>v.owned.includes(id)))return null;
  }else if(v.offered.length)return null;
  const phase=v.combat.phase==="won"?"won":v.combat.phase==="lost"?"lost":v.combat.started?"player":"before";
  if(v.stage!=="welcome" && !v.combat.started)return null;
  const validated=parseBattle(v.combat,v.battleDeck,auntOpponent(v.round).id,phase,MAX_DECK);
  if(!validated)return null;
  return structuredClone({...VISIT_FORMAT,seed:v.seed,rngState:v.rngState,round:v.round,wins:v.wins,losses:v.losses,stage:v.stage,
    owned:[...v.owned],deck:[...v.deck],battleDeck:validated.deck,offered:[...v.offered],combat:validated.combat,
    story:parseVisitStory(v.story,v.round,ended)}) as VisitSnapshot;
}
export function readVisit(storage?:RunStorage): {visit:VisitSnapshot|null;issue?:"invalid"|"unavailable"} {
  try{
    const store=storage??localStorage,raw=store.getItem(VISIT_SAVE_KEY);if(raw===null)return{visit:null};
    let value:unknown=null;try{if(raw.length<=1_000_000)value=JSON.parse(raw);}catch{/* Back up, never silently erase a damaged collection. */}
    const visit=parseVisit(value);if(visit)return{visit};
    if(!store.getItem(VISIT_RECOVERY_KEY))store.setItem(VISIT_RECOVERY_KEY,raw);
    return{visit:null,issue:"invalid"};
  }catch{return{visit:null,issue:"unavailable"};}
}
export function writeVisit(visit:VisitSnapshot,storage?:RunStorage):boolean {
  try{(storage??localStorage).setItem(VISIT_SAVE_KEY,JSON.stringify(visit));return true;}catch{return false;}
}

/** Persistent album + one atomic match. Gift choice, ownership and the next
 * deck live in the SAME save, so reload/double click cannot grant a second gift. */
export class VisitSession {
  private rng:SeededRandom;
  private data:Omit<VisitSnapshot,"rngState"|"combat">;
  engine:CombatEngine;
  constructor(seed:number) {
    this.rng=mulberry32(seed);const deck=[...STARTER_IDS];
    this.data={...VISIT_FORMAT,seed,round:1,wins:0,losses:0,stage:"welcome",owned:[...deck],deck:[...deck],battleDeck:deck.map(deckEntry),offered:[],story:newVisitStory()};
    this.engine=new CombatEngine({deck:this.data.battleDeck,enemy:auntOpponent(1),openingHand:OPENING_HAND},this.rng);
  }
  static restore(visit:VisitSnapshot):VisitSession {
    const session=Object.create(VisitSession.prototype) as VisitSession;
    const {rngState,combat,...data}=structuredClone(visit);session.data=data;session.rng=mulberry32(rngState);
    session.engine=CombatEngine.restore(combat,auntOpponent(data.round),session.rng);return session;
  }
  get stage():VisitStage{return this.data.stage;}
  get storyCue(){return this.engine.started?storyCue(this.data.story,this.data.round):null;}
  get hasPendingStory():boolean{return this.storyCue!==null;}
  advanceStory(at:string,reply:string):boolean {
    if(!this.engine.started)return false;
    const next=advanceVisitStory(this.data.story,this.data.round,at,reply);if(!next)return false;
    this.data.story=next;return true;
  }
  snapshot():VisitSnapshot{return structuredClone({...this.data,rngState:this.rng.state,combat:this.engine.snapshot()});}
  begin():boolean {
    if(!["welcome","between","complete"].includes(this.data.stage) || this.engine.started && this.hasPendingStory)return false;
    if(this.engine.started)this.data.round++;
    if(this.engine.started || this.data.deck.some((id,i)=>this.data.battleDeck[i]?.defId!==id) || this.data.deck.length!==this.data.battleDeck.length){
      this.data.battleDeck=this.data.deck.map(deckEntry);
      this.engine=new CombatEngine({deck:this.data.battleDeck,enemy:auntOpponent(this.data.round),openingHand:this.data.round===1?OPENING_HAND:undefined},this.rng);
    }
    this.data.stage="playing";this.engine.startCombat();return true;
  }
  private resolve(result:ActionResult):ActionResult {
    if(!result.ok)return result;
    if(this.engine.phase==="won"){
      this.data.wins++;this.data.offered=giftChoices(this.data.owned,this.rng);
      this.data.stage=this.data.offered.length?"gift":"complete";
    }else if(this.engine.phase==="lost"){this.data.losses++;this.data.stage="between";}
    return result;
  }
  play(uid:number,lane:number,sacrifices:readonly number[]=[]):ActionResult {
    return this.stage==="playing"?this.resolve(this.engine.playCard(uid,lane,sacrifices)):this.closed();
  }
  draw(pile:DrawPile):ActionResult{return this.stage==="playing"?this.resolve(this.engine.draw(pile)):this.closed();}
  bell():ActionResult{if(this.engine.drawPending)return{ok:false,events:[],reason:"Сначала возьми карту из одной из двух стопок."};return this.stage==="playing"?this.resolve({ok:true,events:this.engine.endPlayerTurn()}):this.closed();}
  private closed():ActionResult{return{ok:false,events:[],reason:"Эта партия уже завершена."};}
  claim(id:string):boolean {
    if(this.stage!=="gift" || this.hasPendingStory || !this.data.offered.includes(id) || this.data.owned.includes(id))return false;
    this.data.owned.push(id);this.data.deck.push(id);
    this.data.offered=[];this.data.stage=this.data.owned.length===COLLECTION_SIZE?"complete":"between";return true;
  }
  setDeck(ids:readonly string[]):boolean {
    if(this.stage==="playing" || ids.length<MIN_DECK || ids.length>MAX_DECK || new Set(ids).size!==ids.length || ids.some(id=>!this.data.owned.includes(id)))return false;
    this.data.deck=[...ids];return true;
  }
  /** Restart day-one narrative at a fresh table; lifetime album/results stay. */
  newVisit(seed:number):boolean {
    if(this.stage==="gift" || (this.engine.phase==="won" || this.engine.phase==="lost") && this.hasPendingStory)return false;
    this.data.seed=seed>>>0;this.rng=mulberry32(this.data.seed);
    this.data.round=this.data.wins+this.data.losses+1;this.data.stage="playing";this.data.offered=[];this.data.battleDeck=this.data.deck.map(deckEntry);
    this.data.story=newVisitStory(this.data.round);
    this.engine=new CombatEngine({deck:this.data.battleDeck,enemy:auntOpponent(this.data.round),openingHand:OPENING_HAND},this.rng);this.engine.startCombat();return true;
  }
}
