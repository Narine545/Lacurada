import type { VisitSession } from "../../src/game/visitSession";
import { VISIT_STORY } from "../../src/game/visitStory";

/** Rules/collection fixtures explicitly read the current story, rather than
 * silently marking it complete in the application or auto-selecting at runtime. */
export function readStoryPart(visit:VisitSession):void {
  for(let i=0;i<VISIT_STORY.length;i++){
    const cue=visit.storyCue;if(!cue)return;
    if(!visit.advanceStory(cue.id,cue.replies?.[0].id??"next"))throw new Error("Fixture could not read a story beat");
  }
  if(visit.storyCue)throw new Error("Story graph did not terminate within its authored size");
}
