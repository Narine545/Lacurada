import { describe, expect, it } from "vitest";
import { CARDS, STARTER_IDS } from "./cards";
import { ENCOUNTERS } from "./enemies";
import { RUN_SAVE_KEY, type RunSnapshot } from "./runStorage";
import { mulberry32 } from "./types";
import { VisitSession, COLLECTION_SIZE, MAX_DECK, VISIT_SAVE_KEY, VISIT_RECOVERY_KEY, auntOpponent, giftChoices, parseVisit, patternForRound, readVisit, writeVisit } from "./visitSession";
import {readStoryPart} from "../../tests/support/visit-story";
import {visitCalendar} from "./visitStory";
import { planTurn } from "../../tests/support/reader";

const checked=(visit:VisitSession)=>{const snapshot=visit.snapshot();expect(parseVisit(snapshot)).toEqual(snapshot);return snapshot;};
function win(visit:VisitSession):void {
  if(visit.stage==="welcome")visit.begin();
  for(let turn=0;turn<20 && visit.stage==="playing";turn++){
    const state=visit.snapshot();
    for(const action of planTurn({...state,depthIndex:patternForRound(state.round)} as unknown as RunSnapshot)){
      const result=action.type==="play"?visit.play(action.uid,action.lane,action.sacrifices):action.type==="draw"?visit.draw(action.pile):visit.bell();
      expect(result.ok).toBe(true);checked(visit);
    }
  }
  expect(visit.stage).toBe("gift");readStoryPart(visit);
}
const memory=()=>{const values=new Map<string,string>();return{values,getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);}};};

describe("an aunt's table and a permanent collection",()=>{
  it("starts with a conversation, exactly eight owned cards and no silent deal",()=>{
    const visit=new VisitSession(4242),initial=checked(visit);
    expect(initial.stage).toBe("welcome");expect(initial.owned).toEqual(STARTER_IDS);expect(initial.combat.started).toBe(false);expect(initial.combat.hand).toEqual([]);
    expect(visit.play(1,0).ok).toBe(false);expect(visit.snapshot()).toEqual(initial);
    expect(visit.begin()).toBe(true);const begun=checked(visit);expect(begun.combat.hand).toHaveLength(4);expect(visit.begin()).toBe(false);expect(visit.snapshot()).toEqual(begun);
  });
  it("retains the old eight opponents without exposing them as the visible aunt",()=>{
    expect(ENCOUNTERS).toHaveLength(8);expect(ENCOUNTERS[7].boss).toBe(true);
    for(let round=1;round<=200;round++){const aunt=auntOpponent(round);expect(aunt.name).toBe("Тётя");expect(aunt.boss).toBe(false);expect(aunt.id).toBe(ENCOUNTERS[patternForRound(round)].id);}
    expect(ENCOUNTERS[0].name).not.toBe("Тётя");
  });
  it("can legally win, persists the exact gift offer and commits only one new card",()=>{
    const visit=new VisitSession(4242);win(visit);const won=checked(visit);
    expect(won.wins).toBe(1);expect(won.offered).toHaveLength(3);expect(won.offered.every(id=>!won.owned.includes(id))).toBe(true);
    const restored=VisitSession.restore(won);expect(restored.snapshot()).toEqual(won);
    const id=won.offered[1];expect(restored.claim(id)).toBe(true);const claimed=checked(restored);
    expect(claimed.owned).toEqual([...won.owned,id]);expect(claimed.deck).toEqual([...won.deck,id]);expect(claimed.battleDeck).toEqual(won.battleDeck);
    expect(restored.claim(id)).toBe(false);expect(restored.claim(won.offered[0])).toBe(false);expect(restored.snapshot()).toEqual(claimed);
    expect(restored.begin()).toBe(true);const next=checked(restored);expect(next.round).toBe(2);expect(next.owned).toEqual(claimed.owned);expect(next.battleDeck.map(c=>c.defId)).toEqual(claimed.deck);
  });
  it("covers every collectible without duplicate gifts or an eight-round stopping point",()=>{
    const owned:string[]=[...STARTER_IDS],rng=mulberry32(37);
    while(owned.length<COLLECTION_SIZE){const offer=giftChoices(owned,rng);expect(offer.length).toBe(Math.min(3,COLLECTION_SIZE-owned.length));expect(offer.every(id=>!owned.includes(id))).toBe(true);owned.push(offer[0]);}
    expect(owned).toHaveLength(201);expect(new Set(owned).size).toBe(201);expect(giftChoices(owned,rng)).toEqual([]);
  });
  it("loss, a new seed and reloading never erase ownership",()=>{
    const visit=new VisitSession(4242);win(visit);visit.claim(visit.snapshot().offered[0]);visit.begin();const owned=checked(visit).owned;
    for(let turn=0;turn<20 && visit.stage==="playing";turn++){if(visit.engine.drawPending)visit.draw("side");visit.bell();}
    const lost=checked(visit);expect(lost.stage).toBe("between");expect(lost.losses).toBe(1);expect(lost.owned).toEqual(owned);
    const restored=VisitSession.restore(lost);readStoryPart(restored);expect(restored.newVisit(0)).toBe(true);const restarted=checked(restored);expect(restarted.seed).toBe(0);expect(restarted.owned).toEqual(owned);expect(restarted.wins).toBe(1);expect(restarted.losses).toBe(1);
  });
  it("edits the next deck only between matches, with no sixteen-card gift cutoff",()=>{
    const visit=new VisitSession(4242);expect(visit.setDeck([...STARTER_IDS].reverse())).toBe(true);
    expect(visit.setDeck(STARTER_IDS.slice(0,7))).toBe(false);expect(visit.setDeck([...STARTER_IDS,"hero_huntress"])).toBe(false);
    expect(visit.setDeck([...STARTER_IDS,Object.keys(CARDS).find(id=>!STARTER_IDS.includes(id as never))!])).toBe(false);
    visit.begin();const before=checked(visit);expect(before.battleDeck.map(c=>c.defId)).toEqual([...STARTER_IDS].reverse());expect(visit.setDeck([...STARTER_IDS])).toBe(false);expect(visit.snapshot()).toEqual(before);expect(MAX_DECK).toBe(201);
  });
  it("adds every gift to the deck, even the seventeenth, 128th and final 201st card",()=>{
    const won=new VisitSession(4242);win(won);const base=checked(won),all=Object.keys(CARDS),extra=all.filter(id=>!STARTER_IDS.includes(id as never));
    for(const size of[16,127,200]){
      const owned=[...STARTER_IDS,...extra.slice(0,size-STARTER_IDS.length)],last=extra[size-STARTER_IDS.length];
      const state={...base,round:size-STARTER_IDS.length+1,wins:size-STARTER_IDS.length+1,owned,deck:[...owned],offered:[last,...extra.slice(size-STARTER_IDS.length+1,size-STARTER_IDS.length+3)].slice(0,201-size)};
      // Use a real battle with this round's authored pattern and a valid win.
      state.combat={...state.combat,enemyId:auntOpponent(state.round).id};
      expect(parseVisit(state)).not.toBeNull();const visit=VisitSession.restore(state);readStoryPart(visit);
      expect(visit.claim(last)).toBe(true);expect(checked(visit).deck).toEqual([...owned,last]);
      expect(visit.begin()).toBe(true);const next=checked(visit);expect(next.battleDeck).toHaveLength(size+1);expect(next.combat.drawPile).toHaveLength(size-2);
      expect(VisitSession.restore(next).snapshot()).toEqual(next);
    }
  });
  it("a confirmed New Game replays the authored story from day one without erasing lifetime results, deck or gifts",()=>{
    const visit=new VisitSession(4242);win(visit);const gift=visit.snapshot().offered[0];expect(visit.claim(gift)).toBe(true);
    const before=checked(visit);expect(before.story.trail.length).toBeGreaterThan(0);
    expect(visit.newVisit(0)).toBe(true);const fresh=checked(visit);
    expect(fresh.story).toEqual({version:1,firstRound:fresh.round,trail:[]});
    expect(fresh.owned).toEqual(before.owned);expect(fresh.deck).toEqual(before.deck);expect([fresh.wins,fresh.losses]).toEqual([before.wins,before.losses]);
    expect(visit.storyCue?.id).toBe("potion.question");expect(visit.storyCue?.part).toBe(0);
    const restored=VisitSession.restore(fresh);expect(restored.storyCue?.id).toBe("potion.question");expect(restored.snapshot()).toEqual(fresh);
    const cue=restored.storyCue!;expect(restored.advanceStory(cue.id,"next")).toBe(true);
    const checkpoint=checked(restored);expect({...checkpoint,story:fresh.story}).toEqual(fresh);
    expect(VisitSession.restore(checkpoint).storyCue?.id).toBe("potion.rhetorical");
    expect(visitCalendar(fresh.round,fresh.story.firstRound)).toEqual({day:1,match:1,lastMatch:false});
  });
  it("never forgets an unclaimed win on a restart request",()=>{
    const visit=new VisitSession(4242);win(visit);const before=checked(visit);expect(visit.newVisit(13)).toBe(false);expect(visit.snapshot()).toEqual(before);
  });
  it("rejects corrupt album, gifts, counters, deck ownership and battle conservation",()=>{
    const visit=new VisitSession(4242);visit.begin();const save=checked(visit);
    const corruptions=[{owned:[...save.owned,save.owned[0]]},{deck:[...save.deck,"__proto__"]},{wins:3},{stage:"gift",offered:[save.owned[0]]},{round:-1},{battleDeck:[]},{rngState:-1}];
    for(const patch of corruptions)expect(parseVisit({...save,...patch})).toBeNull();
    const bad=structuredClone(save);bad.combat.hand[0].uid=bad.combat.hand[1].uid;expect(parseVisit(bad)).toBeNull();
  });
  it("archives a damaged collection and never modifies the old descent save",()=>{
    const store=memory();store.values.set(RUN_SAVE_KEY,"untouched old run");store.values.set(VISIT_SAVE_KEY,"{broken");
    expect(readVisit(store)).toEqual({visit:null,issue:"invalid"});expect(store.values.get(VISIT_RECOVERY_KEY)).toBe("{broken");
    const snapshot=new VisitSession(44).snapshot();expect(writeVisit(snapshot,store)).toBe(true);expect(readVisit(store).visit).toEqual(snapshot);expect(store.values.get(RUN_SAVE_KEY)).toBe("untouched old run");
    const blocked={getItem:()=>{throw new Error("blocked");},setItem:()=>{throw new Error("quota");}};
    expect(readVisit(blocked).issue).toBe("unavailable");expect(writeVisit(snapshot,blocked)).toBe(false);
  });
  it("reading a branch never touches combat, draws, the seed or RNG; an early win waits for that part",()=>{
    const visit=new VisitSession(4242);visit.begin();const before=visit.snapshot();
    const cue=visit.storyCue!;expect(visit.advanceStory(cue.id,"next")).toBe(true);
    const read=checked(visit);expect({...read,story:before.story}).toEqual(before);
    expect(visit.advanceStory(cue.id,"next")).toBe(false);expect(checked(visit)).toEqual(read);
    for(let turn=0;turn<20 && visit.stage==="playing";turn++){
      const s=visit.snapshot();for(const a of planTurn({...s,depthIndex:patternForRound(s.round)} as unknown as RunSnapshot)){
        if(a.type==="play")visit.play(a.uid,a.lane,a.sacrifices);else if(a.type==="draw")visit.draw(a.pile);else visit.bell();
      }
    }
    const won=checked(visit);expect(won.stage).toBe("gift");expect(visit.hasPendingStory).toBe(true);
    expect(visit.claim(won.offered[0])).toBe(false);expect(visit.begin()).toBe(false);expect(visit.newVisit(77)).toBe(false);expect(checked(visit)).toEqual(won);
    readStoryPart(visit);expect(visit.hasPendingStory).toBe(false);expect(visit.claim(won.offered[0])).toBe(true);expect(visit.begin()).toBe(true);
    expect(visit.storyCue?.part).toBe(1);expect(checked(visit).owned).toEqual([...won.owned,won.offered[0]]);
  });
  it("adopts an old collection without wiping it or consuming a pending gift",()=>{
    const visit=new VisitSession(4242);win(visit);const snapshot=visit.snapshot();
    const {story:_,...legacy}=snapshot;const adopted=parseVisit(legacy)!;
    expect(adopted.story).toEqual({version:1,firstRound:2,trail:[]});expect({...adopted,story:snapshot.story}).toEqual(snapshot);
    const restored=VisitSession.restore(adopted);expect(restored.hasPendingStory).toBe(false);expect(restored.claim(adopted.offered[1])).toBe(true);
    expect(restored.begin()).toBe(true);expect(restored.storyCue?.id).toBe("potion.question");expect(restored.snapshot().round).toBe(2);
    const broken=parseVisit({...snapshot,story:{version:1,firstRound:1,trail:[{at:"mages.just-live",reply:"thinking"}]}})!;
    expect(broken.owned).toEqual(snapshot.owned);expect(broken.offered).toEqual(snapshot.offered);expect(broken.combat).toEqual(snapshot.combat);expect(broken.story.firstRound).toBe(2);
  });

});
