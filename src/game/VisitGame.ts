import type { TableScene } from "../scene/TableScene";
import type { DungeonSynth } from "../audio/DungeonSynth";
import type { TableProjection } from "../scene/tableLayout";
import { Hud } from "../ui/Hud";
import { DEPTHS } from "./enemies";
import { cardDef } from "./cards";
import { newRunSeed } from "./runStorage";
import { VisitSession, readVisit, writeVisit, patternForRound } from "./visitSession";
import type { ActionResult, DrawPile, GameEvent } from "./types";
import { VisitIntro } from "./visitIntro";

/** A visit, not an eight-boss descent. The old director/opponents are retained
 * in their files; production boots this domestic conversation/album loop. */
export class VisitGame {
  private hud: Hud;
  private intro=new VisitIntro();
  private visit = new VisitSession(newRunSeed());
  private selected: number | null = null;
  private sacrifices: number[] = [];
  private busy = true;
  private placing = false;
  private generation = 0;
  private disposed = false;
  private abort = new AbortController();
  constructor(private table:TableScene,private audio:DungeonSynth) {
    this.hud=new Hud({
      onPhysicalDeal:(uid,pile,index)=>table.dealCard(uid,pile,index),onPhysicalPlay:(uid,lane)=>table.playHeldCard(uid,lane),onPhysicalClear:()=>table.clearCardMotion(),
      onPhysicalBoardEvent:event=>table.animateBoardEvent(event),
      onHandChanged:cards=>table.setHand(cards),onHandHover:(uid,x,y)=>table.setHandHover(uid,x,y),onHandCardVisible:(uid,visible)=>table.setHandCardVisible(uid,visible),
      onAudioMix:mix=>audio.setLevels(mix),
      onAuntExpression:expression=>table.setAuntExpression(expression),
      onBoardChanged:(frame,uid,sacrifices,valid,bloodPrice)=>table.setBoard(frame,uid,sacrifices,valid,bloodPrice),onBoardCardVisible:(uid,visible)=>table.setBoardCardVisible(uid,visible),
      onTableView:view=>{if(!this.busy)table.setView(view);},onCancelSelection:()=>this.cancelSelection(),
      onCardClick:uid=>this.onCardClicked(uid),onSacrifice:uid=>this.onSacrifice(uid),onPlace:lane=>this.onPlace(lane),
      onDraw:pile=>void this.act(()=>this.visit.draw(pile)),onEndTurn:()=>void this.bell(),onMusicToggle:()=>this.toggleMusic(),
      onHelp:()=>this.hud.showHelp(),onDeck:()=>this.openAlbum(),onCollection:()=>this.openAlbum(),onAuntTalk:()=>this.talk(),
      onGraveyard:()=>this.hud.showDeck(this.visit.engine.graveyard,"Карты, сыгранные в этой партии"),
      onRestart:()=>{if(!this.busy)this.hud.confirmRestart(this.visit.snapshot().seed,seed=>void this.restart(seed));},
      onOverlayClosed:()=>queueMicrotask(()=>{if(!this.disposed && !this.busy && !this.hud.hasOverlay && this.visit.stage!=="playing")this.present();}),
    });
    window.addEventListener("keydown",event=>this.key(event),{signal:this.abort.signal});
  }
  setTableProjection(projection:TableProjection):void {if(!this.disposed)this.hud.setTableProjection(projection);}
  async start(reveal?:()=>Promise<void>):Promise<void> {
    const read=readVisit();if(read.visit)this.visit=VisitSession.restore(read.visit);
    this.audio.setMuted(true);this.hud.setMusicMuted(true);this.hud.clearLog();
    this.table.setDepth("В гостях у тёти",String(this.visit.snapshot().round),false);
    this.sync(true);this.hud.setHint("");await this.table.spawnEnemy(this.visit.engine.enemyDef);await reveal?.();if(this.disposed)return;
    this.busy=false;this.sync(true);this.checkpoint();
    if(read.issue==="invalid")this.hud.log("Не удалось прочесть коллекцию. Исходная запись сохранена отдельно для восстановления.","sys");
    if(read.issue==="unavailable")this.hud.log("Хранилище недоступно. Партия и коллекция пока живут только в этой вкладке.","bad");
    this.present();
    if(this.visit.stage==="playing")this.introduce();
  }
  private checkpoint():void {const snapshot=this.visit.snapshot();this.hud.setRunInfo(snapshot.seed,writeVisit(snapshot));}
  private sync(instant=false):void {
    if(this.disposed)return;const e=this.visit.engine,s=this.visit.snapshot();
    if(!this.busy || s.stage!=="playing")this.placing=s.stage==="playing" && this.selected!==null;
    this.table.setInteraction(this.busy || s.stage!=="playing",e.drawPending);
    this.table.setPlacementMode(this.placing);this.table.setPiles(e.drawPile.length,e.sideRemaining);this.table.setScale(e.scale);
    this.hud.sync(e,{placing:this.placing,depth:DEPTHS[patternForRound(s.round)],selectedUid:this.selected,sacrifices:this.sacrifices,
      busy:this.busy || s.stage!=="playing",deckTotal:s.battleDeck.length,teeth:0,instantHand:instant});
    if(s.stage==="welcome")this.hud.renderBoard({playerBoard:[null,null,null,null],enemyBoard:[null,null,null,null],queue:[null,null,null,null],bones:0,scale:0});
    this.hud.setVisitInfo(s);this.audio.intensity=.23+(s.stage==="playing"?.12:0);
  }
  private present():void {
    const s=this.visit.snapshot();
    if(s.stage==="welcome")this.hud.showAuntConversation(s,()=>void this.begin(),()=>this.openAlbum(),true);
    else if(s.stage==="gift")this.hud.showVisitGift(s,id=>{
      if(this.busy || !this.visit.claim(id))return;
      this.checkpoint();this.audio.reward();this.hud.hideOverlays();this.sync(true);this.present();
    });
    else if(s.stage==="between" || s.stage==="complete")this.hud.showVisitBetween(s,()=>void this.begin(),()=>this.openAlbum());
    else this.hint();
  }
  private talk():void {
    if(this.busy)return;const s=this.visit.snapshot();
    this.hud.showAuntConversation(s,()=>{if(s.stage==="welcome")void this.begin();},()=>this.openAlbum(),s.stage==="welcome");
  }
  private openAlbum():void {
    if(this.busy)return;
    const back=this.visit.stage==="playing"?undefined:()=>this.present();
    this.hud.showCollection(this.visit.snapshot(),ids=>{if(!this.visit.setDeck(ids))return false;this.checkpoint();this.sync(true);return true;},back);
  }
  private async begin():Promise<void> {
    if(this.busy || !["welcome","between","complete"].includes(this.visit.stage))return;
    const generation=++this.generation;this.busy=true;this.selected=null;this.sacrifices=[];this.hud.clearHandInstant();this.hud.hideOverlays();
    if(!this.visit.begin()){this.busy=false;return;}
    this.checkpoint();this.table.setDepth("В гостях у тёти",String(this.visit.snapshot().round),false);this.sync();this.audio.draw();
    await this.hud.whenHandSettled();if(this.disposed || generation!==this.generation)return;
    this.busy=false;this.sync();this.hint();
    if(!this.introduce() && this.visit.snapshot().round>1)this.hud.auntSays("Начинай. Посмотрим, что ты задумал.");
  }
  private async restart(seed:number):Promise<void> {
    const generation=++this.generation;this.busy=true;this.selected=null;this.sacrifices=[];this.hud.clearHandInstant();this.hud.hideOverlays();
    this.visit.newVisit(seed);this.checkpoint();this.table.setDepth("В гостях у тёти",String(this.visit.snapshot().round),false);this.sync();
    await this.hud.whenHandSettled();if(this.disposed || generation!==this.generation)return;
    this.busy=false;this.sync();this.hint();this.hud.auntSays("Начнём с чистого стола. Твои карты, конечно, остаются у тебя.");
  }
  private canAct():boolean {return !this.busy && !this.disposed && !this.hud.hasOverlay && this.visit.stage==="playing" && this.visit.engine.phase==="player";}
  private reject(message:string):void {this.audio.error();this.hud.setHint(message);}
  private introduce():boolean {
    const s=this.visit.snapshot();if(this.busy || s.stage!=="playing" || s.wins>0 || s.round!==1)return false;
    const e=this.visit.engine,card=e.hand.find(c=>c.uid===this.selected);
    const text=this.intro.next({turn:e.turn,drawPending:e.drawPending,board:e.playerBoard.flatMap(u=>u?[u.defId]:[]),selected:card?cardDef(card.defId):null,blood:e.bloodValue(this.sacrifices)});
    if(text)this.hud.auntSays(text,"explain");return !!text;
  }
  private hint():void {this.hud.setHint("");}
  onCardClicked(uid:number):void {
    if(!this.canAct())return;const e=this.visit.engine;
    if(e.drawPending){this.reject("Сначала возьми одну карту справа.");return;}
    if(!e.hand.some(c=>c.uid===uid))return;
    if(this.selected===uid){this.cancelSelection();return;}
    this.selected=uid;this.sacrifices=[];this.audio.select();this.hud.hideTooltip();this.sync();this.hint();this.introduce();
  }
  onSacrifice(uid:number):void {
    if(!this.canAct() || this.selected===null)return;const e=this.visit.engine,card=e.hand.find(c=>c.uid===this.selected),unit=e.playerBoard.find(c=>c?.uid===uid);
    if(!card || !unit)return;
    if(cardDef(card.defId).costType!=="blood"){this.reject("Этой карте не нужна жертва.");return;}
    if(!cardDef(unit.defId).sacrificable){this.reject("Эту карту нельзя отдать в жертву.");return;}
    this.sacrifices=this.sacrifices.includes(uid)?this.sacrifices.filter(id=>id!==uid):[...this.sacrifices,uid];this.audio.select();this.sync();this.hint();this.introduce();
  }
  onPlace(lane:number):void {
    if(!this.canAct() || this.selected===null)return;const uid=this.selected,sacrifices=[...this.sacrifices];
    const check=this.visit.engine.canPlay(uid,lane,sacrifices);if(!check.ok){this.reject(check.reason??"Здесь нельзя сыграть карту.");return;}
    void this.act(()=>this.visit.play(uid,lane,sacrifices));
  }
  private async bell():Promise<void> {
    if(!this.canAct())return;if(this.visit.engine.drawPending){this.reject("Сначала добор — затем колокол.");return;}
    this.table.ringBell();await this.act(()=>this.visit.bell());
  }
  private async act(action:()=>ActionResult):Promise<void> {
    if(!this.canAct())return;const generation=this.generation;this.busy=true;this.selected=null;this.sacrifices=[];this.hud.hideTooltip();this.sync();this.hud.setHint("");
    const result=action();if(!result.ok){this.busy=false;this.sync();this.reject(result.reason??"Не получилось сыграть карту.");return;}
    this.hud.freezeHand(true);this.checkpoint(); // Whole rules action AND any gift offer, before presentation.
    await this.table.whenViewSettled();if(this.disposed || generation!==this.generation)return;
    await this.events(result.events,generation);if(this.disposed || generation!==this.generation)return;
    this.hud.freezeHand(false);this.sync();await this.hud.whenHandSettled();if(this.disposed || generation!==this.generation)return;
    this.busy=false;this.sync();
    if(this.visit.stage!=="playing"){if(this.visit.engine.phase==="won")this.audio.victory();this.present();return;}
    this.hint();
    const introduced=this.introduce();
    if(!introduced && result.events.some(e=>e.type==="turnStart") && (this.visit.engine.turn+this.visit.snapshot().round)%3===0){
      const lines=["Ты всё-таки умеешь удивлять. В прошлый раз ход был совсем другой.","Не торопись. Я никуда не спешу.","Эту карту я помню ещё с тех времён, когда ты до стола еле доставал.","Чай, кажется, уже можно пить. Но сначала закончим ход."];
      this.hud.auntSays(lines[(this.visit.engine.turn+this.visit.snapshot().round)%lines.length]);
    }
  }
  private async events(events:GameEvent[],generation:number):Promise<void> {
    for(const event of events){
      if(this.disposed || generation!==this.generation)return;
      if(event.type==="summon")this.audio.playCard();else if(event.type==="sacrifice" || event.type==="death")this.audio.rotSfx();
      else if(event.type==="strike")event.amount?this.audio.hit():this.audio.blockedHit();else if(event.type==="draw" || event.type==="return")this.audio.draw();
      await this.hud.animateEvent(event);if(this.disposed || generation!==this.generation)return;
      this.table.setScale(event.frame.scale);
      const message=event.type==="won"?"Тётина свеча погасла. Выбери новую карту в подарок.":event.type==="lost"?"Твоя свеча погасла. Альбом и колода остаются у тебя.":event.type==="scale"?`${event.side==="player"?"Твой прямой удар":"Прямой удар тёти"}: ${event.amount}.`:event.message.replace(/на весы|по весам|весы/g,"напрямую");
      this.hud.log(message);
      if(event.type==="scale"){if(event.side==="enemy")this.table.playerHitAnim();const point=this.hud.projectLane(event.side==="player"?"enemy":"player",event.lane??0);this.hud.floatText(point.x,point.y,String(event.amount),event.side==="player"?"info":"dmg");}
    }
  }
  cancelSelection():void {
    if(!this.canAct())return;this.selected=null;this.sacrifices=[];this.table.setHandHover(null);this.hud.hideTooltip();this.sync();this.table.setView(this.visit.engine.drawPending?"decks":"seated");this.hint();
  }
  private key(event:KeyboardEvent):void {
    if(event.repeat || event.ctrlKey || event.metaKey || event.altKey || this.hud.hasOverlay || document.body.classList.contains("inspecting") || (event.target as HTMLElement)?.closest("input,select,textarea,[contenteditable=true]"))return;
    const key=event.key.toLowerCase();if(key==="m" || key==="ь"){this.toggleMusic();return;}
    if(!this.canAct())return;
    if(key==="h" || key==="р"){this.hud.showHelp();return;}
    if(key==="escape" || key==="backspace"){event.preventDefault();this.cancelSelection();return;}
    if(key>="1" && key<="9"){const card=this.visit.engine.hand[Number(key)-1];if(card){event.preventDefault();this.onCardClicked(card.uid);}return;}
    if(key==="e" || key==="у"){event.preventDefault();void this.bell();return;}
    if(key==="q" || key==="й" || key==="r" || key==="к"){event.preventDefault();void this.act(()=>this.visit.draw(key==="q" || key==="й"?"main":"side"));return;}
    const lane=["a","s","d","f"].includes(key)?["a","s","d","f"].indexOf(key):["ф","ы","в","а"].indexOf(key);if(lane<0 || this.selected===null)return;
    event.preventDefault();const unit=this.visit.engine.playerBoard[lane];if(unit && !this.sacrifices.includes(unit.uid))this.onSacrifice(unit.uid);else this.onPlace(lane);
  }
  toggleMusic():void {this.audio.start();this.audio.setMuted(!this.audio.muted);this.hud.setMusicMuted(this.audio.muted);}
  onEnemyClicked():void {this.talk();}
  on3DEnemyHover(hover:boolean):void {const canvas=this.table.engine.getRenderingCanvas();if(canvas)canvas.style.cursor=hover?"pointer":"default";}
  dispose():void {this.disposed=true;this.generation++;this.abort.abort();this.hud.dispose();document.body.classList.remove("visiting");}
}
