// teamAssigner.js — jersey color clustering + side heuristic + manual override
import { clamp } from './utils.js';
export class TeamAssigner {
  constructor(){ this.map=new Map(); this.colors={A:'#1e90ff',B:'#ef4444'}; }
  sampleColor(ctx, track){
    const kps=track.lastKeypoints||[];
    const shoulder=kps.find(k=>k.name?.includes('left_shoulder'))||kps[0];
    if(!shoulder) return {r:128,g:128,b:128};
    const x=clamp(Math.round(shoulder.x),0,ctx.canvas.width-1);
    const y=clamp(Math.round(shoulder.y),0,ctx.canvas.height-1);
    const sz=10; const img=ctx.getImageData(Math.max(0,x-sz),Math.max(0,y-sz),sz*2,sz*2).data;
    let r=0,g=0,b=0,c=0; for(let i=0;i<img.length;i+=4){ r+=img[i]; g+=img[i+1]; b+=img[i+2]; c++; }
    return {r:(r/c)|0,g:(g/c)|0,b:(b/c)|0};
  }
  autoAssign(ctx, tracks){
    if(!tracks.length) return;
    const samples=tracks.map(t=>({id:t.id,col:this.sampleColor(ctx,t)}));
    let cA=samples.reduce((a,b)=>(a.col.r+a.col.g+a.col.b)<(b.col.r+b.col.g+b.col.b)?a:b).col;
    let cB=samples.reduce((a,b)=>(a.col.r+a.col.g+a.col.b)>(b.col.r+b.col.g+b.col.b)?a:b).col;
    for(let it=0;it<3;it++){
      const groupA=[],groupB=[];
      for(const s of samples){ const dA=Math.hypot(s.col.r-cA.r,s.col.g-cA.g,s.col.b-cA.b); const dB=Math.hypot(s.col.r-cB.r,s.col.g-cB.g,s.col.b-cB.b); (dA<dB?groupA:groupB).push(s); }
      const avg=arr=>arr.length?{r:arr.reduce((s,x)=>s+x.col.r,0)/arr.length,g:arr.reduce((s,x)=>s+x.col.g,0)/arr.length,b:arr.reduce((s,x)=>s+x.col.b,0)/arr.length}:{r:128,g:128,b:128};
      cA=avg(groupA); cB=avg(groupB);
    }
    const mid=ctx.canvas.width/2;
    for(const t of tracks){
      const side=t.kf.x<mid?'A':'B';
      const col=samples.find(s=>s.id===t.id).col;
      const dA=Math.hypot(col.r-cA.r,col.g-cA.g,col.b-cA.b), dB=Math.hypot(col.r-cB.r,col.g-cB.g,col.b-cB.b);
      const byColor=dA<=dB?'A':'B'; const team=(side===byColor)?side:byColor;
      this.map.set(t.id, team); t.team=team; t.color=team==='A'?this.colors.A:this.colors.B; t.label=`#${t.id} ${team}`;
    }
  }
  manualAssign(id,team){ this.map.set(id,team); }
  getTeam(id){ return this.map.get(id)||null; }
}
