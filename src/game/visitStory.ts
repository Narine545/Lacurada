import type { AuntExpression } from "../scene/AuntPortraitComposition";

export const MATCHES_PER_DAY=3;
export interface StoryReply {id:string;text:string;next:string|null}
export interface StoryBeat {
  id:string;part:0|1|2;text:string;expression:AuntExpression;
  next?:string;replies?:readonly StoryReply[];
}
export interface StoryStep {at:string;reply:string}
/** A replayable path, not a turn counter. Reading/answering never draws RNG.
 * The current sentence is derived from this prefix, so reload cannot skip an
 * unanswered question or silently select the first branch. */
export interface VisitStoryProgress {version:1;firstRound:number;trail:StoryStep[]}
const line=(id:string,part:0|1|2,text:string,next:string,expression:AuntExpression="crossedTalk"):StoryBeat=>({id,part,text,next,expression});
const reply=(id:string,text:string,next:string|null):StoryReply=>({id,text,next});
const question=(id:string,part:0|1|2,text:string,replies:StoryReply[],expression:AuntExpression="crossedTalk"):StoryBeat=>({id,part,text,replies,expression});
const ageReplies=()=>[
  reply("minutes","Тётя, маме всего сорок. Не думаю, что ты намного старше. Разве что на пять минут?","twins.minutes"),
  reply("twins","Вы с мамой разве не в один день родились? Очевидно, что ты не старше неё. Вам обеим по сорок лет. А это не возраст, в котором можно всех вокруг называть мелочью. Вы ещё сами молодые.","twins.flattery"),
];
const guessingReplies=()=>[
  reply("keep-guessing","Мне продолжать гадать?","years.play"),
  reply("thousand","Тысяча?","years.fast"),
];

/** Day one, from the user's Сюжет1.txt. Only spelling/punctuation and line
 * breaks are edited. Both answers at every fork are kept; the two trailing
 * questions in the draft belong to the preceding player's multi-line reply.
 * Nothing after this authored day invents a new plot or a potion mechanic. */
export const VISIT_STORY:readonly StoryBeat[]=[
  line("potion.question",0,"Ну, может, расскажешь, зачем тебе было нужно моё особое зелье?","potion.rhetorical","crossedReply"),
  line("potion.rhetorical",0,"Это риторический вопрос. Очевидно, что ты хотел или попасть туда, куда тебе нельзя, или увидеть то, чего тебе нельзя видеть.","potion.choice","amused"),
  question("potion.choice",0,"Так что из этого?",[
    reply("invisible","Я просто хотел попробовать, как это — быть невидимым.","potion.liar"),
    reply("joke","Ничего такого, просто для прикола.","potion.liar"),
  ],"leaning"),
  line("potion.liar",0,"Какой же ты врунишка. Увиливание от темы тебе не поможет.","persistence","amused"),

  line("persistence",1,"Ты знаешь, я упорная и не отстану от тебя, пока ты не расскажешь о своих маленьких грязных планах.","cards-on-table","leaning"),
  question("cards-on-table",1,"Давай выкладывай все карты на стол. Он как раз для этого и создан.",[
    reply("punishment","Разве моё наказание — это не игра в карты? Этого недостаточно?","punishment"),
    reply("necessary","А это обязательно?","house-rules"),
  ]),
  line("punishment",1,"Так ты считаешь это наказанием? Я думала, такие игры популярны у молодёжи. Неужели я ошиблась?","secrets","amused"),
  line("house-rules",1,"О, это всенепременно обязательно, сладенький. За этим столом действуют не только правила карточной игры, но и мои особые.","secrets","relaxed"),
  question("secrets",1,"Так что? Какие грязные секреты ты скрываешь? Давай, отвечай, мальчишка.",[
    reply("eighteen","Мне уже давно восемнадцать. Никакой я не мальчишка.","age.eighteen"),
    reply("not-child","Я не ребёнок вообще-то.","age.child"),
  ],"crossedReply"),
  question("age.eighteen",1,"Поживёшь с моё, и для тебя все, кто моложе, будут мелочью.",ageReplies(),"relaxed"),
  question("age.child",1,"Для моих лет ты ещё молокосос.",ageReplies(),"crossedTalk"),
  line("twins.minutes",1,"О-о-о… милый, ты и понятия не имеешь…","family.deflection","dreamy"),
  line("twins.flattery",1,"Ути-пути, какие мы льстецы. Но ты заблуждаешься.","family.deflection","amused"),

  line("family.deflection",2,"Всё-таки увёл разговор в другое русло… Раз уж на то пошло, ты должен кое-что знать о нашей семье.","family.move","leaning"),
  line("family.move",2,"Помнишь, когда тебе было десять, мы переехали в этот город. Так далеко от нашего прошлого места жительства, насколько это было возможно.","family.journey","dreamy"),
  line("family.journey",2,"Хотя весь путь ты в основном проспал. Но суть не в этом. Возможно, через десять или двадцать лет мы сделаем то же самое снова.","family.reasons","dreamy"),
  line("family.reasons",2,"И на это есть определённые причины, не относящиеся к поиску лучшего места для жизни или финансовым проблемам, заставляющим тебя бежать от кредиторов.","family.age","explain"),
  question("family.age",2,"Видишь ли, сладенький, ни мне, ни твоей маме уже давно не сорок лет.",[
    reply("fifty","А сколько? Пятьдесят, шестьдесят, семьдесят?","years.measurements"),
    reply("hundred","Сейчас ты скажешь, что вам по сто лет?","years.cold"),
  ],"crossedReply"),
  question("years.measurements",2,"Правильно будет девяносто — шестьдесят — девяносто, балбесина. Но мы с твоей мамой переросли и эти стандарты.",guessingReplies(),"amused"),
  question("years.cold",2,"Холодно, голубчик. Попробуй ещё раз.",guessingReplies(),"amused"),
  line("years.play",2,"Ты же не хочешь отвечать на мои вопросы прямо. Я тоже хочу поиграть.","years.reveal","crossedTalk"),
  line("years.fast",2,"Ого! Полегче, жеребец, ты слишком разогнался.","years.reveal","amused"),
  line("years.reveal",2,"Ладно-ладно, не буду тебя мучить. В конце концов, эта дура должна была тебе сама всё рассказать, но, видимо, забыла. Память у неё ни к чёрту.","years.three-hundred","facepalm"),
  question("years.three-hundred",2,"Нам по триста лет. Такие дела.",[
    reply("my-age","Стоп! А мне тогда сколько?","years.arithmetic"),
    reply("well-preserved","Ахаха… а вы хорошо сохранились. Да ни за что не поверю.","mages.lifespan"),
  ],"relaxed"),
  line("years.arithmetic",2,"Э? Восемнадцать, дубина. Что за странная арифметика только что произошла у тебя в голове?","mages.lifespan","facepalm"),
  question("mages.lifespan",2,"Ты наверняка знаешь, что маги живут дольше обычных людей.",[
    reply("ordinary-mages","Да, мама мне все уши прожужжала про то, как важно быть магом, чтобы жить долгой и счастливой жизнью. Но я знаю, что, даже если ты маг, то максимум можешь прожить сто двадцать, может, сто тридцать лет, но уж точно не триста. Это же нелепо много. Так просто не бывает.","mages.family"),
  ],"explain"),
  question("mages.family",2,"Это нелепо много для обычных магов. Но наша семья особенная.",[
    reply("chosen-one","В какой момент ты скажешь, что я избранный и что я должен победить короля демонов? Всё же к этому ведёт?","mages.not-chosen"),
  ],"dreamy"),
  line("mages.not-chosen",2,"Ты такой милый дурашка. Но нет, ты не избранный.","mages.just-live","amused"),
  question("mages.just-live",2,"Мы просто живём дольше, чем остальные. Вот и всё.",[
    reply("thinking","Ну… ладно… наверное. Если это правда, то я не уверен, что конкретно должен об этом думать.",null),
  ],"calm"),
];
const beats=new Map(VISIT_STORY.map(beat=>[beat.id,beat]));
export const newVisitStory=(firstRound=1):VisitStoryProgress=>({version:1,firstRound,trail:[]});
const stepNext=(beat:StoryBeat,key:string):string|null|undefined=>beat.replies?beat.replies.find(r=>r.id===key)?.next:key==="next"?beat.next:undefined;
/** Return undefined for an invalid path, null for the deliberately read ending. */
export function storyBeat(progress:VisitStoryProgress):StoryBeat|null|undefined {
  let beat:StoryBeat|null|undefined=VISIT_STORY[0];
  for(const step of progress.trail){
    if(!beat || step.at!==beat.id)return undefined;
    const next=stepNext(beat,step.reply);if(next===undefined)return undefined;
    beat=next===null?null:beats.get(next);
  }
  return beat;
}
export function storyCue(progress:VisitStoryProgress,round:number):StoryBeat|null {
  const beat=storyBeat(progress);return beat && round>=progress.firstRound+beat.part?beat:null;
}
export function advanceVisitStory(progress:VisitStoryProgress,round:number,at:string,key:string):VisitStoryProgress|null {
  const beat=storyCue(progress,round);if(!beat || beat.id!==at || stepNext(beat,key)===undefined)return null;
  return {...progress,trail:[...progress.trail,{at,reply:key}]};
}
/** Missing pre-story saves adopt day one at the current live match, or the
 * next match after an already-earned result. No old album, gift or RNG changes.
 * A damaged story path restarts only the narrative, never the collection. */
export function parseVisitStory(value:unknown,round:number,ended:boolean):VisitStoryProgress {
  const fallback=()=>newVisitStory(round+(ended?1:0));
  if(!value || typeof value!=="object" || Array.isArray(value))return fallback();
  const v=value as Partial<VisitStoryProgress>;
  if(v.version!==1 || typeof v.firstRound!=="number" || !Number.isSafeInteger(v.firstRound) || v.firstRound<1 || v.firstRound>round+1 || !Array.isArray(v.trail) || v.trail.length>VISIT_STORY.length)return fallback();
  let result=newVisitStory(v.firstRound);
  for(const step of v.trail){
    if(!step || typeof step!=="object" || typeof step.at!=="string" || typeof step.reply!=="string")return fallback();
    const next=advanceVisitStory(result,round,step.at,step.reply);if(!next)return fallback();result=next;
  }
  return result;
}
export function visitCalendar(round:number,firstRound=1):{day:number;match:number;lastMatch:boolean} {
  const index=Math.max(0,round-firstRound);
  return {day:Math.floor(index/MATCHES_PER_DAY)+1,match:index%MATCHES_PER_DAY+1,lastMatch:round>=firstRound && index%MATCHES_PER_DAY===MATCHES_PER_DAY-1};
}
