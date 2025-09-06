// ballTracker.js — heuristic + optional CNN verification with Kalman smoothing
import { clamp } from './utils.js';
import { BallCNN } from './ballCNN.js';

class Kalman1D {
  constructor(q=1e-2,r=2,p=1,x=0){ this.q=q; this.r=r; this.p=p; this.x=x; this.k=0; }
  update(m){ this.p+=this.q; this.k=this.p/(this.p+this.r); this.x=this.x+this.k*(m-this.x); this.p=(1-this.k)*this.p; return this.x; }
}

export class BallTracker {
  constructor(){
    this.prevFrame=null; this.trail=[]; this.maxTrail=24;
    this.kx=new Kalman1D(); this.ky=new Kalman1D();
    this.lastPos=null; this.sampleEvery=3; this.frameCount=0;
    this.lastVelocity={vx:0,vy:0,speed:0,angle:0};
    this.cnn = new BallCNN();
    this.enabledCNN = true;
    this.tmpCanvas = document.createElement('canvas'); this.tmpCtx=this.tmpCanvas.getContext('2d');
  }
  async loadModel(urlPrefix='./models/ball-cnn'){ try{ await this.cnn.load(urlPrefix); }catch{} }

  detect(ctx){
    this.frameCount++; const {width:w,height:h}=ctx.canvas;
    const frame=ctx.getImageData(0,0,w,h); const data=frame.data;
    if(this.frameCount % this.sampleEvery !== 0){
      return this.lastPos;
    }
    let best={score:0,x:0,y:0,r:7};
    if(this.prevFrame){
      let scoreSum=0,cnt=0;
      for(let y=0;y<h;y+=4){
        for(let x=0;x<w;x+=4){
          const i=(y*w+x)*4;
          const dr=Math.abs(data[i]-this.prevFrame[i]);
          const dg=Math.abs(data[i+1]-this.prevFrame[i+1]);
          const db=Math.abs(data[i+2]-this.prevFrame[i+2]);
          const diff=dr+dg+db;
          const bright=(data[i]+data[i+1]+data[i+2])/3;
          const s=diff*(0.5+bright/510);
          if(s>best.score){ best={score:s,x,y,r:7}; }
          scoreSum+=s; cnt++;
        }
      }
      let pos={x:this.kx.update(best.x), y:this.ky.update(best.y)};
      pos={x:clamp(pos.x,0,w), y:clamp(pos.y,0,h), conf: cnt? best.score/(scoreSum+1e-3):0.0};

      // Optional CNN verification: crop 32x32 around pos and classify
      if(this.enabledCNN && this.cnn.ready){
        const sz=16;
        this.tmpCanvas.width=32; this.tmpCanvas.height=32;
        this.tmpCtx.drawImage(ctx.canvas, Math.max(0,pos.x-sz), Math.max(0,pos.y-sz), sz*2, sz*2, 0,0,32,32);
        const isBall = this.cnn.predict(this.tmpCtx);
        if(!isBall){ this.prevFrame=data.slice(0); return this.lastPos; }
      }

      if(this.lastPos){
        const vx=pos.x-this.lastPos.x, vy=pos.y-this.lastPos.y;
        const speed=Math.hypot(vx,vy), angle=Math.atan2(vy,vx);
        this.lastVelocity={vx,vy,speed,angle};
      }
      this.lastPos=pos; this.trail.push({x:pos.x,y:pos.y}); if(this.trail.length>this.maxTrail) this.trail.shift();
      this.prevFrame=data.slice(0);
      return pos;
    } else {
      this.prevFrame=data.slice(0);
      return null;
    }
  }
  getTrail(){ return this.trail; }
  getVelocity(){ return this.lastVelocity; }
}
