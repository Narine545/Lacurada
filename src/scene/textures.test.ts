import {describe,it,expect} from "vitest";
import {CARDS} from "../game/cards";
import {cardArtURL,cardThumbnailURL} from "./textures";
import {cardHTML} from "../ui/CardMarkup";

describe("album-only derivatives",()=>{
  it("has a separate local thumbnail for every playable card without replacing an original",()=>{
    expect(Object.values(CARDS)).toHaveLength(201);
    for(const def of Object.values(CARDS)){
      expect(cardThumbnailURL(def)).toContain("card-thumbnails/");expect(cardArtURL(def)).toContain("/cards/");expect(cardThumbnailURL(def)).not.toBe(cardArtURL(def));
    }
  });
  it("loads lightweight grid prints eagerly while inspection still requests the full original",()=>{
    const def=Object.values(CARDS)[0];
    expect(cardHTML(def,{big:true,thumbnail:true,eager:true})).toContain(`src="${cardThumbnailURL(def)}"`);
    expect(cardHTML(def,{big:true,thumbnail:true,eager:true})).toContain('loading="eager"');
    expect(cardHTML(def,{big:true,eager:true})).toContain(`src="${cardArtURL(def)}"`);
  });
});
