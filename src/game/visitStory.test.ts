import {describe,expect,it} from "vitest";
import {VISIT_STORY,advanceVisitStory,newVisitStory,parseVisitStory,storyBeat,storyCue,visitCalendar,type VisitStoryProgress} from "./visitStory";

const step=(state:VisitStoryProgress,round:number,reply?:string)=>{
  const cue=storyCue(state,round);expect(cue).not.toBeNull();
  return advanceVisitStory(state,round,cue!.id,reply??cue!.replies?.[0].id??"next")!;
};
const finishPart=(state:VisitStoryProgress,round:number)=>{while(storyCue(state,round))state=step(state,round);return state;};

describe("the user's three-match first day",()=>{
  it("has a connected, finite graph with every authored answer and no missing branch",()=>{
    const reached=new Set<string>(),edges=new Set<string>();let endings=0;
    const walk=(state:VisitStoryProgress)=>{
      const beat=storyBeat(state);expect(beat).not.toBeUndefined();if(!beat){endings++;return;}
      expect(state.trail.length).toBeLessThanOrEqual(VISIT_STORY.length);reached.add(beat.id);
      const keys=beat.replies?.map(r=>r.id)??["next"];
      for(const key of keys){edges.add(`${beat.id}/${key}`);const next=advanceVisitStory(state,3,beat.id,key);expect(next).not.toBeNull();const after=storyBeat(next!);if(after)expect(after.part).toBeGreaterThanOrEqual(beat.part);walk(next!);}
    };
    expect(new Set(VISIT_STORY.map(b=>b.id)).size).toBe(VISIT_STORY.length);walk(newVisitStory());
    expect(reached.size).toBe(VISIT_STORY.length);expect(edges.size).toBe(VISIT_STORY.reduce((n,b)=>n+(b.replies?.length??1),0));expect(endings).toBe(128);
  });
  it("reveals only this match's part, even if the player reads faster than they play",()=>{
    let state=newVisitStory();expect(storyCue(state,0)).toBeNull();
    state=finishPart(state,1);expect(storyCue(state,1)).toBeNull();expect(storyBeat(state)?.id).toBe("persistence");
    state=finishPart(state,2);expect(storyCue(state,2)).toBeNull();expect(storyBeat(state)?.id).toBe("family.deflection");
    state=finishPart(state,3);expect(storyBeat(state)).toBeNull();expect(storyCue(state,600)).toBeNull();
    expect(advanceVisitStory(state,600,"mages.just-live","thinking")).toBeNull();
  });
  it("keeps both chosen branches through reload and rejects double/stale or invented answers",()=>{
    let state=newVisitStory(20);state=step(step(state,20),20);expect(storyBeat(state)?.id).toBe("potion.choice");
    expect(advanceVisitStory(state,20,"potion.choice","invented")).toBeNull();expect(advanceVisitStory(state,19,"potion.choice","joke")).toBeNull();
    state=step(state,20,"joke");expect(state.trail.at(-1)).toEqual({at:"potion.choice",reply:"joke"});
    expect(advanceVisitStory(state,20,"potion.choice","invisible")).toBeNull();
    expect(parseVisitStory(JSON.parse(JSON.stringify(state)),20,false)).toEqual(state);
    state=finishPart(state,20);state=step(state,21);state=step(state,21,"necessary");
    expect(storyBeat(state)?.id).toBe("house-rules");expect(parseVisitStory(state,21,false)).toEqual(state);
  });
  it("migrates an old live match without skipping the plot, or waits until after an already-earned result",()=>{
    expect(parseVisitStory(undefined,47,false)).toEqual(newVisitStory(47));
    expect(parseVisitStory(undefined,47,true)).toEqual(newVisitStory(48));
    for(const invalid of[{},null,{version:1,firstRound:1,trail:[{at:"mages.just-live",reply:"thinking"}]},{version:1,firstRound:90,trail:[]}])expect(parseVisitStory(invalid,47,false)).toEqual(newVisitStory(47));
  });
  it("counts exactly three completed matches per day, without a fixed day/card ceiling",()=>{
    for(const first of[1,47])for(let index=0;index<1200;index++){
      expect(visitCalendar(first+index,first)).toEqual({day:Math.floor(index/3)+1,match:index%3+1,lastMatch:index%3===2});
    }
    expect(visitCalendar(46,47).lastMatch).toBe(false);
  });
  it("keeps the family reveal, adult age and single-reply ending instead of inventing a chosen-one quest",()=>{
    const all=VISIT_STORY.map(b=>[b.text,...b.replies?.map(r=>r.text)??[]].join(" ")).join(" ");
    for(const phrase of["восемнадцать","Нам по триста лет","не избранный","не уверен","маме всего сорок","когда тебе было десять"])expect(all).toContain(phrase);
    expect(VISIT_STORY.find(b=>b.id==="mages.lifespan")?.replies).toHaveLength(1);
    expect(VISIT_STORY.find(b=>b.id==="mages.just-live")?.replies?.[0].next).toBeNull();
  });
});
