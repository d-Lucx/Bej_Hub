'use client';
import { useEffect, useRef, useState } from 'react';
export type Character='dumbledore'|'mcgonagall'|'hermione';

// Hotspots follow the existing illustration's 1536×1024 composition.
const portraits:{id:Character;x:number;y:number;width:number;height:number}[]=[
 {id:'dumbledore',x:230,y:263,width:105,height:145},
 {id:'mcgonagall',x:720,y:315,width:110,height:130},
 {id:'hermione',x:263,y:439,width:110,height:145},
];
export default function Room({selected,onSelect,motion}:{selected:Character;onSelect:(id:Character)=>void;motion:boolean}){
 const host=useRef<HTMLDivElement>(null);const callback=useRef(onSelect);const selection=useRef(selected);const [failed,setFailed]=useState(false);
 callback.current=onSelect;selection.current=selected;
 useEffect(()=>{
  let alive=true;let visible=true;let observer:IntersectionObserver|undefined;let game:import('phaser').Game|undefined;
  const current=host.current;if(!current)return;setFailed(false);
  const updateVisibility=()=>{if(!game?.isRunning)return;if(visible&&!document.hidden)game.loop.wake();else game.loop.sleep();};
  void import('phaser').then(({default:P})=>{
   if(!alive)return;
   class Hall extends P.Scene{
    private marker?:import('phaser').GameObjects.Graphics;
    private marked?:Character;
    preload(){
     this.load.once('loaderror',()=>{if(alive)setFailed(true);});
     this.load.image('great-hall','/hogwarts/art/great-hall-concept-v1.png');
    }
    create(){
     if(!this.textures.exists('great-hall'))return;
     this.add.image(480,320,'great-hall').setDisplaySize(960,640);
     this.marker=this.add.graphics().setDepth(3);
     for(const p of portraits){
      const zone=this.add.zone(p.x,p.y,p.width,p.height).setInteractive({useHandCursor:true});
      zone.on('pointerdown',()=>callback.current(p.id));
      const hover=this.add.ellipse(p.x,p.y+p.height/2-5,75,14,0xf6d58c,.16).setStrokeStyle(1,0xe2bb6f,.7).setVisible(false).setDepth(2);
      zone.on('pointerover',()=>hover.setVisible(true));zone.on('pointerout',()=>hover.setVisible(false));
     }
     updateVisibility();
     if(motion&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      // Light overlays only: the concept is a flat illustration, not a sprite sheet.
      const hearth=this.add.ellipse(480,260,42,35,0xffbe54,.09).setBlendMode(P.BlendModes.ADD);
      this.tweens.add({targets:hearth,alpha:.2,duration:1700,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
      for(const [x,y] of [[303,97],[667,93],[173,275],[662,322]]){
       const candle=this.add.circle(x,y,5,0xffcf72,.07).setBlendMode(P.BlendModes.ADD);
       this.tweens.add({targets:candle,alpha:.24,duration:1800+x,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
      }
     }
    }
    update(){
     if(!this.marker||this.marked===selection.current)return;this.marked=selection.current;
     const p=portraits.find(p=>p.id===selection.current)!;
     this.marker.clear().lineStyle(2,0xe3c080,.85).strokeEllipse(p.x,p.y+p.height/2-5,79,16);
    }
   }
   game=new P.Game({type:P.CANVAS,parent:current,width:960,height:640,pixelArt:true,transparent:false,backgroundColor:'#171a23',antialias:false,scene:Hall,scale:{mode:P.Scale.FIT,autoCenter:P.Scale.CENTER_BOTH},fps:{target:30},audio:{noAudio:true},banner:false});
   observer=new IntersectionObserver(entries=>{visible=!!entries[0]?.isIntersecting;updateVisibility();});observer.observe(current);
  }).catch(()=>{if(alive)setFailed(true);});
  document.addEventListener('visibilitychange',updateVisibility);
  return()=>{
   alive=false;observer?.disconnect();document.removeEventListener('visibilitychange',updateVisibility);
   if(game){game.destroy(true);if(game.isRunning)game.loop.wake();}
  };
 },[motion]);
 return <div className="hw-room-frame"><div className="hw-room-canvas" ref={host} aria-hidden="true"/>{failed&&<div className="hw-room-fallback">The room artwork could not load. Use the character buttons below.</div>}<div className="hw-room-note">{motion?'Great Hall · select a character':'Ambient motion paused'}<span>{selected==='dumbledore'?'Headmaster':selected==='mcgonagall'?'Planning':'Research'}</span></div></div>;
}
