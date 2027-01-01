import {describe,it,expect} from "vitest";
import {Color4} from "@babylonjs/core/Maths/math.color";
import type {Scene} from "@babylonjs/core/scene";
import type {Layer} from "@babylonjs/core/Layers/layer";
import {TableEntrance,entrancePose,advanceEntranceClock} from "./TableEntrance";

const mesh=(name:string,parent:any=null,visibility=1,enabled=true)=>({name,parent,visibility,enabled,isDisposed:()=>false,isEnabled(){return this.enabled;},setEnabled(value:boolean){this.enabled=value;}});
describe("Morana's entrance",()=>{
  it("has blackness, two ignitions and a real candle-only pause before the room and HUD",()=>{
    expect(entrancePose(0)).toEqual({player:0,enemy:0,room:0,hud:0});
    expect(entrancePose(.04).player).toBeGreaterThan(0);expect(entrancePose(.04).enemy).toBe(0);
    expect(entrancePose(.25)).toEqual({player:1,enemy:1,room:0,hud:0});
    expect(entrancePose(.5).room).toBeGreaterThan(0);expect(entrancePose(.5).hud).toBe(0);
    expect(entrancePose(1)).toEqual({player:1,enemy:1,room:1,hud:1});
    for(const progress of[-10,-1,2,10])for(const value of Object.values(entrancePose(progress)))expect(value).toBeGreaterThanOrEqual(0);
  });
  it("presents both ignitions, a candle-only pause and room-before-HUD on a slow GPU, without a minute-long physics cap",()=>{
    for(const duration of[3600,5200])for(const delta of[16,250,1000,8000]){
      let time=0,frames=0;const poses=[];
      while(time<duration && frames<400){time=advanceEntranceClock(time,delta,duration);poses.push(entrancePose(time/duration));frames++;}
      expect(time).toBe(duration);expect(frames*delta).toBeLessThanOrEqual(duration+delta*5);
      expect(poses.some(p=>p.player>0 && p.enemy===0 && p.room===0)).toBe(true);
      expect(poses.some(p=>p.player===1 && p.enemy===1 && p.room===0)).toBe(true);
      expect(poses.some(p=>p.room>0 && p.hud===0)).toBe(true);
      expect(advanceEntranceClock(time,-500,duration)).toBe(time);
    }
  });
  it("gates emissive portraits too, survives a furniture update, and restores invisible hitboxes and disabled stock",()=>{
    const root={name:"player life candle",metadata:{lifeCandle:true},parent:null};
    const candle=mesh("wick",root),portrait=mesh("emissive aunt"),hit=mesh("invisible hitbox",null,0),disabled=mesh("disabled",null,.6,false);
    const clear=new Color4(.1,.2,.3,1),scene={meshes:[candle,portrait,hit,disabled],clearColor:clear,metadata:{untouched:true}};
    const background={isEnabled:true,color:new Color4(0,0,0,.8)};let ignition=[1,1];
    const gate=new TableEntrance(scene as unknown as Scene,background as Layer,(a,b)=>{ignition=[a,b];});
    expect(ignition).toEqual([0,0]);expect(scene.meshes.every(m=>!m.enabled)).toBe(true);expect(background.isEnabled).toBe(false);
    gate.apply(.25);expect(candle.enabled).toBe(true);expect(candle.visibility).toBe(1);expect(portrait.enabled).toBe(false);expect(ignition).toEqual([1,1]);
    // A normal world update cannot expose an emissive portrait early.
    portrait.setEnabled(true);gate.apply(.3);expect(portrait.enabled).toBe(false);
    const late=mesh("new hand card");scene.meshes.push(late);gate.apply(.3);expect(late.enabled).toBe(false);
    gate.apply(.7);expect(portrait.visibility).toBeGreaterThan(0);expect(portrait.visibility).toBeLessThan(1);expect(hit.visibility).toBe(0);
    gate.finish();expect(portrait.enabled).toBe(true);expect(late.visibility).toBe(1);expect(disabled.enabled).toBe(false);expect(disabled.visibility).toBe(.6);expect(hit.visibility).toBe(0);
    expect(background.color.a).toBe(.8);expect(scene.clearColor).toEqual(clear);expect(scene.metadata.untouched).toBe(true);expect(ignition).toEqual([1,1]);
  });
});
