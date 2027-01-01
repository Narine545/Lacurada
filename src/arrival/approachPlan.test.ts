import {describe,it,expect} from 'vitest';
import {areaAt,floorHeight,freshWalk,groundHeight,houseLocal,houseWorld,HOUSE_YAW,moveVisitor,nearestTarget,normalizeWalk,TARGETS,valueNoise,type WalkState} from './approachPlan';
import {DEFAULT_WALK_GRAPHICS,normalizeWalkGraphics,WALK_PRESETS} from './walkGraphics';

const at=(x:number,z:number,patch:Partial<WalkState>={}):WalkState=>({...freshWalk(),...houseWorld(x,z),door:true,...patch});
function go(state:WalkState,x:number,z:number):WalkState {
  const goal=houseWorld(x,z),m=moveVisitor(state,goal.x-state.x,goal.z-state.z);return {...state,...m};
}
function near(state:WalkState,x:number,z:number):void {const q=houseLocal(state.x,state.z);expect(q.x).toBeCloseTo(x,3);expect(q.z).toBeCloseTo(z,3);}

describe('the isolated straight approach and actual shop circulation',()=>{
  it('has one continuous level ribbon and deterministic bank geometry',()=>{
    for(let z=-6;z<18;z+=.17){expect(groundHeight(0,z)).toBe(0);expect(groundHeight(1.4,z)).toBe(0);}
    for(let x=-10;x<10;x+=.73){expect(valueNoise(x,12)).toBe(valueNoise(x,12));expect(valueNoise(x,12)).toBeGreaterThanOrEqual(0);expect(valueNoise(x,12)).toBeLessThanOrEqual(1);}
  });
  it('keeps both shoulders and the portal nontraversable, even after a large frame',()=>{
    for(const dx of[-90,90]){const q=moveVisitor(freshWalk(),dx,0);expect(Math.abs(q.x)).toBeLessThanOrEqual(1.26+.001);}
    const q=moveVisitor(freshWalk(),0,40);expect(q.z).toBeLessThanOrEqual(18.1);expect(q.z).toBeGreaterThan(18);
    expect(nearestTarget({...freshWalk(),z:18,yaw:0})).toBeNull();
  });
  it('opens a real front aperture; a closed door cannot be crossed by a slow frame',()=>{
    const s={...freshWalk(),z:-6.6},m=moveVisitor(s,0,-9);expect(areaAt(m.z,m.x)).toBe('forest');
    expect(nearestTarget(s)).toBe('front-door');
    const open=go({...s,door:true},0,-10.8);near(open,0,-10.8);expect(areaAt(open.z,open.x)).toBe('shop');
    expect(floorHeight(open.x,open.z)).toBeCloseTo(.45);
  });
  it('uses one coordinate frame for a slightly turned house, its collision and saved pose',()=>{
    for(const[x,z]of[[0,-8.6],[-3.2,-11],[3,-22.8],[4,-17]]){
      const w=houseWorld(x,z),q=houseLocal(w.x,w.z);expect(q.x).toBeCloseTo(x,8);expect(q.z).toBeCloseTo(z,8);
    }
    const state=at(2.95,-21,{cellar:true,yaw:Math.PI+HOUSE_YAW,pitch:.15,pendingSeed:4242});expect(normalizeWalk(state)).toEqual(state);
  });
  it('blocks the counter and gated upper flight without tunnelling through either',()=>{
    let state=go(at(0,-12.3),0,-16.4),q=houseLocal(state.x,state.z);expect(q.z).toBeGreaterThanOrEqual(-13.99);
    state=go(at(-3.27,-10.8),-3.27,-17);q=houseLocal(state.x,state.z);expect(q.z).toBeGreaterThanOrEqual(-11.40);
    const stair=at(-3.27,-10.9,{yaw:Math.PI+HOUSE_YAW});expect(nearestTarget(stair)).toBe('stairs');
  });
  it('leaves a continuous human-sized route around the counter to the cellar, not a teleport',()=>{
    let state=at(0,-10.8);
    for(const[x,z]of[[0,-12.4],[-1.7,-12.4],[-1.7,-16.1],[2.95,-16.1],[2.95,-17.3]]){state=go(state,x,z);near(state,x,z);}
    state.yaw=Math.PI+HOUSE_YAW;expect(nearestTarget(state)).toBe('cellar-door');
    const stopped=go(state,2.95,-22.8);expect(houseLocal(stopped.x,stopped.z).z).toBeGreaterThan(-17.96);
    state=go({...state,cellar:true},2.95,-22.8);near(state,2.95,-22.8);expect(areaAt(state.z,state.x)).toBe('cellar');
    expect(floorHeight(state.x,state.z)).toBeLessThan(-1.9);
  });
  it('can leave the shop again through the same open door',()=>{
    const state=go(at(0,-10.8),0,-7.3);near(state,0,-7.3);expect(areaAt(state.z,state.x)).toBe('forest');
  });
  it('does not offer the cellar through the front of the counter or activate distant doors',()=>{
    expect(nearestTarget(freshWalk())).toBeNull();
    const s=at(2.95,-13.9,{yaw:Math.PI+HOUSE_YAW});expect(nearestTarget(s)).not.toBe('cellar-door');
    expect(TARGETS['cellar-door'].label).toContain('подвал');
  });
  it('recovers malformed/colliding walk data without altering the card save',()=>{
    expect(normalizeWalk(null)).toEqual(freshWalk());
    const result=normalizeWalk({...at(0,-14.7),pendingSeed:42,pitch:NaN,yaw:Infinity});expect(result).toEqual({...freshWalk(42),door:true});
    const extreme=normalizeWalk({version:1,x:Infinity,z:NaN,pendingSeed:NaN});expect(extreme).toEqual(freshWalk());
  });
});

describe('CastleMage optical values belong only to the disposable walk',()=>{
  it('retains the original three resolutions and uses native HD by default',()=>{
    expect(WALK_PRESETS.map(p=>p.height)).toEqual([0,360,256]);expect(DEFAULT_WALK_GRAPHICS.preset).toBe('crisp');
    expect(normalizeWalkGraphics({preset:'ps1',air:false,contactAO:false,scale:.5})).toEqual({preset:'ps1',air:false,contactAO:false,scale:.5});
  });
  it('rejects unknown settings rather than arbitrary resolutions or non-finite scales',()=>{
    expect(normalizeWalkGraphics({preset:'unknown',scale:NaN,air:1,contactAO:'yes'})).toEqual(DEFAULT_WALK_GRAPHICS);
  });
});
