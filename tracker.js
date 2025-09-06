// tracker.js — Kalman + greedy Hungarian; optional appearance cost via reid.js
import { dist2 } from './utils.js';
import { ReID } from './reid.js';

/** Simple const-velocity Kalman 2D */
class Kalman2D {
  constructor(x=0,y=0){ this.x=x; this.y=y; this.vx=0; this.vy=0; this.lastT=performance.now(); }
  predict(){ const now=performance.now(); const dt=Math.max(0.016,(now-this.lastT)/1000); this.lastT=now; this.x+=this.vx*dt; this.y+=this.vy*dt; }
  update(zx,zy){ const k=0.4,k2=0.2; const nx=this.x+k*(zx-this.x); const ny=this.y+k*(zy-this.y); this.vx=this.vx+k2*(zx-this.x); this.vy=this.vy+k2*(zy-this.y); this.x=nx; this.y=ny; }
}
class Track {
  constructor(id,x,y){ this.id=id; this.kf=new Kalman2D(x,y); this.missed=0; this.lastSeen=performance.now(); this.team=null; this.color='#888'; this.label=`#${id}`; this.lastKeypoints=null; this.embed=null; }
  predict(){ this.kf.predict(); }
  update(x,y,kps,embed){ this.kf.update(x,y); this.missed=0; this.lastSeen=performance.now(); this.lastKeypoints=kps; if(embed) this.embed=embed; }
  get pos(){ return {x:this.kf.x,y:this.kf.y}; }
}
function greedy(cost){ const n=cost.length, m=cost[0]?.length||0; const usedR=new Array(n).fill(false), usedC=new Array(m).fill(false); const matches=[]; while(true){ let best={r:-1,c:-1,v:Infinity}; for(let r=0;r<n;r++) if(!usedR[r]) for(let c=0;c<m;c++) if(!usedC[c]){ const v=cost[r][c]; if(v<best.v) best={r,c,v}; } if(best.r===-1) break; usedR[best.r]=true; usedC[best.c]=true; matches.push([best.r,best.c]); } return matches; }

export class MultiTracker {
  constructor(){ this.tracks=[]; this.nextId=1; this.maxMisses=20; this.reid = new ReID(); }
  async init(){ await this.reid.init(); }
  /** poses: [{keypoints[],score}] and a canvas ctx for embedding crops */
  update(poses, ctx){
    const dets = poses.map(p=>{
      const by = n=>p.keypoints.find(k=>k.name?.includes(n));
      const ls=by('left_shoulder'), rs=by('right_shoulder'), lh=by('left_hip'), rh=by('right_hip');
      const pts=[ls,rs,lh,rh].filter(Boolean);
      const x = pts.length? pts.reduce((s,k)=>s+k.x,0)/pts.length : (p.keypoints[0]?.x||0);
      const y = pts.length? pts.reduce((s,k)=>s+k.y,0)/pts.length : (p.keypoints[0]?.y||0);
      return { x,y, raw:p };
    });

    for(const t of this.tracks) t.predict();

    // Build cost combining position and embedding distance (if available)
    const cost = this.tracks.map(t=>dets.map(d=>{
      const c_pos = dist2(t.pos,d);
      // appearance embedding
      let c_app = 0;
      if (ctx && this.reid.ready) {
        const e = this.reid.embedPerson(ctx, d.raw.keypoints);
        d.embed = e;
        if (t.embed && e) {
          // cosine distance ~ (1 - cosine sim) scaled
          const dot = t.embed.reduce((s,v,i)=>s+v*e[i],0);
          const na = Math.hypot(...t.embed), nb=Math.hypot(...e);
          const cos = na>0 && nb>0 ? dot/(na*nb) : 0;
          c_app = (1 - cos) * 8000; // scale to match pixel costs
        }
      }
      return c_pos + c_app;
    }));

    const matches = (this.tracks.length && dets.length) ? greedy(cost) : [];
    const assignedT=new Set(), assignedD=new Set();
    for(const [ti,di] of matches){
      if(cost[ti][di] < 300*300){ const t=this.tracks[ti], d=dets[di]; t.update(d.x,d.y,d.raw.keypoints, d.embed); assignedT.add(ti); assignedD.add(di); }
    }
    for(let i=0;i<this.tracks.length;i++) if(!assignedT.has(i)) this.tracks[i].missed++;
    this.tracks = this.tracks.filter(t=>t.missed<=this.maxMisses);
    for(let i=0;i<dets.length;i++) if(!assignedD.has(i)){ const d=dets[i]; const tr=new Track(this.nextId++, d.x,d.y); tr.update(d.x,d.y,d.raw.keypoints, d.embed); this.tracks.push(tr); }
    return this.tracks;
  }
}
