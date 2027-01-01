import {describe,expect,it} from "vitest";
import {normalizePreferences} from "./preferences";
const defaults={quality:"high",cardSpeed:1,reducedMotion:false};
describe("material/animation preferences, without a room filter",()=>{
  it("uses safe defaults for missing and corrupt settings",()=>{
    for(const value of[null,undefined,"broken",42,[],{grain:NaN},{grain:Infinity}])expect(normalizePreferences(value)).toEqual(defaults);
  });
  it("discards every legacy filter/grain value while preserving unrelated saved choices",()=>{
    for(const roomGrade of[0,1,2,-1,NaN])expect(normalizePreferences({roomGrade,grain:.8,quality:"balanced",cardSpeed:1.6,reducedMotion:true})).toEqual({quality:"balanced",cardSpeed:1.6,reducedMotion:true});
    expect(normalizePreferences({quality:"ultra"})).toEqual(defaults);
    expect(normalizePreferences({roomGrade:1,grain:1})).not.toHaveProperty("roomGrade");
    expect(normalizePreferences({roomGrade:1,grain:1})).not.toHaveProperty("grain");
  });
  it("bounds card-only speed without invalid animation values",()=>{
    expect(normalizePreferences({cardSpeed:.1}).cardSpeed).toBe(.5);expect(normalizePreferences({cardSpeed:9}).cardSpeed).toBe(2);
    expect(normalizePreferences({cardSpeed:1.6}).cardSpeed).toBe(1.6);
    for(const cardSpeed of[NaN,Infinity,"fast",null])expect(normalizePreferences({cardSpeed}).cardSpeed).toBe(1);
  });
  it("respects the OS motion preference unless explicitly overridden",()=>{
    expect(normalizePreferences({},true).reducedMotion).toBe(true);expect(normalizePreferences({reducedMotion:false},true).reducedMotion).toBe(false);
  });
});
