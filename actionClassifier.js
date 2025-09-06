// actionClassifier.js — heuristic action recognition
export class ActionClassifier {
  constructor(){ this.cooldowns=new Map(); this.cooldownMs=2500; this.threshold=0.7; }
  reset(){ this.cooldowns.clear(); }
  infer(tracks, ball, ballVel){
    const events=[]; const now=performance.now();
    for(const t of tracks){
      const kp=t.lastKeypoints||[];
      const wrists=kp.filter(k=>(k.name||'').includes('wrist'));
      const ankles=kp.filter(k=>(k.name||'').includes('ankle'));
      const nose=kp.find(k=>(k.name||'').includes('nose'));
      const torso={x:t.kf.x,y:t.kf.y};
      const nearBall=ball && (Math.hypot(ball.x-torso.x, ball.y-torso.y)<80);
      const handsUp=wrists.some(w=>w.y < (nose?.y || torso.y-40));
      const handsHigh=wrists.some(w=>w.y < torso.y-60);
      const lowStance=ankles.some(a=>a.y - torso.y < 40);
      let type=null, conf=0.0;
      if(nearBall && handsUp && ballVel?.speed>3){ type='block'; conf=0.72; }
      else if(nearBall && handsHigh && ballVel?.angle<0 && ballVel?.speed>4){ type='spike'; conf=0.75; }
      else if(nearBall && handsHigh && ballVel?.speed<=4){ type='set'; conf=0.7; }
      else if(nearBall && lowStance){ type='dig'; conf=0.7; }
      else if(ball && ball.y < torso.y-80 && ballVel?.vy>0 && Math.abs(ballVel?.vx)<3){ type='serve'; conf=0.72; }
      if(type && conf>=this.threshold){
        const key=`${t.id}_${type}`; const last=this.cooldowns.get(key)||0;
        if(now-last>this.cooldownMs){ this.cooldowns.set(key,now); events.push({playerId:t.id, team:t.team, type, confidence:conf, ts:now}); }
      }
    }
    return events;
  }
}
