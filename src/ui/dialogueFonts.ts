export const DIALOGUE_FONTS=[
  {id:"neucha",name:"Neucha",family:'"Neucha",cursive',note:"узкий рукописный"},
  {id:"pangolin",name:"Pangolin",family:'"Pangolin",cursive',note:"плотный и спокойный"},
  {id:"rubik-doodle-shadow",name:"Rubik Doodle Shadow",family:'"Rubik Doodle Shadow",sans-serif',note:"контурная печать"},
  {id:"underdog",name:"Underdog",family:'"Underdog",cursive',note:"сказочный рисунок"},
  {id:"marmelad",name:"Marmelad",family:'"Marmelad",sans-serif',note:"ясные округлые буквы"},
  {id:"marck-script",name:"Marck Script",family:'"Marck Script",cursive',note:"связная рукопись"},
  {id:"comfortaa",name:"Comfortaa",family:'"Comfortaa",sans-serif',note:"геометрический"},
  {id:"rubik-dirt",name:"Rubik Dirt",family:'"Rubik Dirt",sans-serif',note:"потёртая печать"},
  {id:"commissioner",name:"Commissioner",family:'"Commissioner Variable",sans-serif',note:"нейтральный контроль"},
] as const;
export const dialogueFont=(id:string)=>DIALOGUE_FONTS.find(f=>f.id===id)??DIALOGUE_FONTS[0];
export const fontOptions=(selected:string):string=>DIALOGUE_FONTS.map(f=>`<option value="${f.id}" ${f.id===selected?"selected":""}>${f.name} · ${f.note}</option>`).join("");

const loading=new Set<string>();
/** Font-face declarations are local. Faces download only when used; fitting
 * runs again after a newly selected face is actually ready. */
export function prepareDialogueFonts(...ids:string[]):void {
  for(const id of ids){
    if(loading.has(id))continue;loading.add(id);
    void document.fonts.load(`400 32px ${dialogueFont(id).family.split(",")[0]}`,"Сыграем ещё одну партию?").then(()=>window.dispatchEvent(new Event("lacurada:text-metrics"))).catch(()=>loading.delete(id));
  }
}
