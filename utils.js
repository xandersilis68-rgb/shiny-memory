// utils.js — banners, helpers, FPS meter, throttling, rVFC polyfill
export const $ = (sel, root=document) => root.querySelector(sel);
export const $$ = (sel, root=document) => Array.from(root.querySelectorAll(sel));

let statusTimer = null;
export function showStatus(msg) {
  const el = document.getElementById('statusBar');
  if (!el) return;
  el.textContent = msg;
  el.style.opacity = 1;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { el.style.opacity = 0; }, 3000);
}
export function showError(msg) {
  const el = document.getElementById('errorBar');
  if (!el) return;
  el.textContent = msg;
}
export function throttle(fn, wait) {
  let last = 0;
  return (...args) => {
    const now = performance.now();
    if (now - last >= wait) { last = now; fn(...args); }
  };
}
export function ensureRVFC(video) {
  if ('requestVideoFrameCallback' in HTMLVideoElement.prototype) return;
  HTMLVideoElement.prototype.requestVideoFrameCallback = function(cb) {
    let handle=null;
    const loop = () => {
      if (this.paused || this.ended) return;
      cb(performance.now(), { width: this.videoWidth, height: this.videoHeight, mediaTime: this.currentTime, presentedFrames: 0 });
      handle = requestAnimationFrame(loop);
    };
    handle = requestAnimationFrame(loop);
    return handle;
  };
}
export class FPSMeter {
  constructor(outEl = document.getElementById('fpsBox')) { this.el = outEl; this.last=performance.now(); this.frames=0; this.fps=0; }
  tick() {
    this.frames++;
    const now=performance.now(), delta=now-this.last;
    if (delta>=1000) {
      this.fps = Math.round((this.frames*1000)/delta);
      this.frames=0; this.last=now;
      if (this.el) this.el.textContent = `FPS: ${this.fps}`;
      if (this.fps<15) showStatus('⚠️ Low FPS detected. Lower resolution or increase stride.');
    }
  }
}
export const dist2 = (a,b) => { const dx=a.x-b.x, dy=a.y-b.y; return dx*dx+dy*dy; };
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export function resizeOverlayToVideo(video, canvas){ canvas.width=video.videoWidth; canvas.height=video.videoHeight; }
export function drawLabel(ctx,x,y,text,bg='rgba(0,0,0,0.6)'){ ctx.font='12px system-ui'; const pad=3; const w=ctx.measureText(text).width+pad*2; const h=16; ctx.fillStyle=bg; ctx.fillRect(x,y-h,w,h); ctx.fillStyle='#fff'; ctx.fillText(text,x+pad,y-4); }
export async function loadScript(url){
  return new Promise((res,rej)=>{ const s=document.createElement('script'); s.src=url; s.onload=res; s.onerror=()=>rej(new Error('Failed '+url)); document.head.appendChild(s); });
}
