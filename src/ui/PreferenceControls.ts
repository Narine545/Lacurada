import {walkGraphicsControls,bindWalkGraphics} from "../arrival/walkGraphics";
import {readPreferences,savePreferences,type Preferences} from "../preferences";
import {readSoundMix,saveSoundMix,type SoundMix} from "../audio/soundMix";
import {fontControls,bindFontControls} from "./FontControls";
import {readTextStyle} from "./textStyle";

export const cardSpeedLabel=(speed:number):string=>`${speed.toLocaleString("ru",{minimumFractionDigits:1,maximumFractionDigits:2})}×`;
/** Shared by the front door and the in-game book: one stored setting, one
 * meaning. Card speed never changes rules, camera pans, dialogue or the bell. */
export function preferenceControls(prefs:Preferences,mix:SoundMix):string {
  return `<div class="setting-row"><label for="settingCardSpeed"><strong>Скорость карт</strong><span>Раздача, выбор, выкладывание и атаки. Правила не меняются.</span></label><output id="cardSpeedValue" for="settingCardSpeed">${cardSpeedLabel(prefs.cardSpeed)}</output><input id="settingCardSpeed" type="range" min="0.5" max="2" step="0.1" value="${prefs.cardSpeed}"/></div>
  <div class="setting-row"><label for="settingQuality"><strong>Детализация камеры</strong><span>Разрешение рендера и мягкость теней</span></label><select id="settingQuality"><option value="high" ${prefs.quality==="high"?"selected":""}>Высокая</option><option value="balanced" ${prefs.quality==="balanced"?"selected":""}>Сбалансированная</option></select></div>
  <div class="setting-row"><div><strong>Лес и лавка</strong><span>Оптические пресеты прогулки, отдельно от стола</span>${walkGraphicsControls()}</div></div>
  <div class="setting-row font-settings-row"><div><strong>Шрифты разговора</strong><span>Реплики и ответы настраиваются отдельно. Все образцы поддерживают кириллицу.</span>${fontControls(readTextStyle())}</div></div>
  <div class="setting-row"><label for="settingMotion"><strong>Меньше движения</strong><span>Без покачивания, тряски и появления отдельных букв</span></label><input id="settingMotion" type="checkbox" ${prefs.reducedMotion?"checked":""}/></div>
  <div class="setting-row"><label for="settingMusicLevel"><strong>Музыка</strong><span>Тёплый фон, отдельно от звуков карт</span></label><output id="musicLevelValue">${Math.round(mix.music*100)}%</output><input id="settingMusicLevel" type="range" min="0" max="100" value="${Math.round(mix.music*100)}"/></div>
  <div class="setting-row"><label for="settingEffectsLevel"><strong>Шелест и прикосновения</strong><span>Карты, дерево, приглушённые удары</span></label><output id="effectsLevelValue">${Math.round(mix.effects*100)}%</output><input id="settingEffectsLevel" type="range" min="0" max="100" value="${Math.round(mix.effects*100)}"/></div>`;
}
export function bindPreferenceControls(root:HTMLElement,onMix?:(mix:SoundMix)=>void):void {
  const input=(id:string)=>root.querySelector<HTMLInputElement>(`#${id}`)!;
  const text=(id:string,value:string)=>{root.querySelector(`#${id}`)!.textContent=value;};
  const update=(patch:Partial<Preferences>)=>savePreferences({...readPreferences(),...patch});
  input("settingCardSpeed").addEventListener("input",()=>{const cardSpeed=Number(input("settingCardSpeed").value);update({cardSpeed});text("cardSpeedValue",cardSpeedLabel(cardSpeed));});
  bindFontControls(root);bindWalkGraphics(root);
  input("settingQuality").addEventListener("change",()=>update({quality:input("settingQuality").value==="balanced"?"balanced":"high"}));
  input("settingMotion").addEventListener("change",()=>update({reducedMotion:input("settingMotion").checked}));
  for(const[id,key,out]of[["settingMusicLevel","music","musicLevelValue"],["settingEffectsLevel","effects","effectsLevelValue"]] as const){
    input(id).addEventListener("input",()=>{const mix={...readSoundMix(),[key]:Number(input(id).value)/100};saveSoundMix(mix);text(out,`${Math.round(mix[key]*100)}%`);onMix?.(mix);});
  }
}
