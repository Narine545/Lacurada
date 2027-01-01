export const INTRO_LINES = {
  ember: "Начни с уголька. Он бесплатный — выбери его в руке.",
  place: "А теперь положи его на пустое место с твоей стороны стола.",
  blood: "Теперь возьми карту с каплей. За неё нужна кровь — не кости.",
  sacrifice: "На угольке появилась капля. Нажми на него, чтобы отметить жертву. Пока он никуда не исчезнет.",
  commit: "Видишь отметку? Теперь положи новую карту. Передумал — отложи её, и жертва останется жива.",
  bones: "Этой карте нужны кости, не жертвы. Кости остаются после гибели твоих существ.",
  bell: "Вот и всё. Когда закончишь расстановку, потяни колокольчик слева — твои карты атакуют.",
  draw: "В начале хода возьми одну карту справа. Из колоды — или ещё уголёк. Дальше ты сам, а я рядом.",
} as const;
export type IntroCue=keyof typeof INTRO_LINES;
export interface IntroContext { turn:number; drawPending:boolean; board:string[]; selected:{costType:string;cost:number}|null; blood:number }
export function firstVisitCue(context:IntroContext):IntroCue|null {
  const {turn,drawPending,board,selected,blood}=context;
  if(drawPending)return "draw";
  if(turn>1)return null;
  if(selected?.costType==="bones")return "bones";
  if(!board.length)return selected && !selected.cost?"place":"ember";
  if(selected?.costType==="blood" && selected.cost)return blood>0?"commit":"sacrifice";
  return board.some(id=>id!=="ember")?"bell":"blood";
}
const KEY="lacurada.aunt-introduction.v1";
/** Presentation memory is separate from the rules/collection save. No tutorial
 * moves, compulsory action, extra resources or RNG enter a real match. */
export class VisitIntro {
  private seen=new Set<IntroCue>();
  private complete=false;
  constructor(){
    try{
      const saved=JSON.parse(localStorage.getItem(KEY)??"null");this.complete=saved?.complete===true;
      if(Array.isArray(saved?.seen))for(const key of saved.seen)if(typeof key==="string" && Object.hasOwn(INTRO_LINES,key))this.seen.add(key as IntroCue);
    }catch{/* Blocked storage does not block the visit. */}
  }
  get finished():boolean{return this.complete;}
  /** Only a confirmed New Game clears this presentation memory. Resume does not. */
  reset():void {this.seen.clear();this.complete=false;this.save();}
  private save():void {
    try{localStorage.setItem(KEY,JSON.stringify({seen:[...this.seen],complete:this.complete}));}catch{/* Session memory is enough. */}
  }
  next(context:IntroContext):string|null {
    if(this.complete)return null;
    const cue=firstVisitCue(context);if(!cue || this.seen.has(cue))return null;
    this.seen.add(cue);if(cue==="draw")this.complete=true;
    this.save();return INTRO_LINES[cue];
  }
}
