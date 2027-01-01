import type {AsideRect} from "./auntAsideLayout";
import type {TextStyle} from "./textStyle";

/** Narrative borrows the table foreground while facing Morana. Card/board
 * attention hides it, rather than squeezing it into an unimportant corner.
 * This is a fitting budget, never a clipped or scrolling text container. */
export function storyConversationLayout(width:number,height:number,style:Pick<TextStyle,"width">,labOpen=false):AsideRect {
  const margin=width<=380?10:width<760?16:Math.max(30,Math.min(96,width*.06));
  const left=labOpen && width>=900?338:margin,right=width-margin;
  const available=Math.max(180,right-left);
  const w=Math.min(1080,available,width<600?available:width*style.width);
  const top=height<470?82:height<650?(width<=380?98:108):Math.min(176,height*.19);
  const bottom=height<650?(width<=380?14:20):Math.min(126,height*.12);
  return{x:left+(available-w)/2,y:top,width:w,height:Math.max(100,height-top-bottom)};
}

export function conversationTop(region:AsideRect,height:number,contentHeight:number):number {
  // Short lines settle into the centre of the wooden foreground. A long
  // exchange expands upwards (below her eyes), not down into the held cards.
  return Math.max(region.y,Math.min(height*.43,region.y+region.height-contentHeight));
}
