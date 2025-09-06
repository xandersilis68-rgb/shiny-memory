// clipManager.js — MediaRecorder capture from composited overlay stream
import { showError, showStatus } from './utils.js';
export class ClipManager {
  constructor(canvas, db){ this.canvas=canvas; this.db=db; this.mediaRecorder=null; this.enabled=false; this.buffers=[]; this.bufferMs=3000; this.postMs=3000; this.maxBufferBytes=25*1024*1024; this.bytes=0; this.currentEvent=null; }
  enable(){
    if(!('MediaRecorder' in window)){ showError('MediaRecorder not supported in this browser. Auto-clips disabled.'); return false; }
    const stream=this.canvas.captureStream(30);
    try{ this.mediaRecorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9'}); }catch(e){ try{ this.mediaRecorder=new MediaRecorder(stream,{mimeType:'video/webm'});}catch(err){ showError('Failed to create MediaRecorder.'); return false; } }
    this.mediaRecorder.ondataavailable=(e)=>{
      if(e.data && e.data.size){ this.buffers.push({t:performance.now(),blob:e.data}); this.bytes+=e.data.size;
        const cutoff=performance.now()-this.bufferMs;
        while(this.buffers.length && this.buffers[0].t<cutoff){ this.bytes-=this.buffers[0].blob.size; this.buffers.shift(); }
        if(this.bytes>this.maxBufferBytes) this.buffers.shift();
      }
    };
    this.mediaRecorder.start(250); this.enabled=true; return true;
  }
  disable(){ if(this.mediaRecorder && this.mediaRecorder.state!=='inactive') this.mediaRecorder.stop(); this.enabled=false; }
  async captureEvent(meta){
    if(!this.enabled||!this.mediaRecorder||this.currentEvent) return;
    this.currentEvent=meta;
    await new Promise(res=>setTimeout(res,this.postMs));
    const cutoff=performance.now()-(this.bufferMs+200);
    const chunks=this.buffers.filter(b=>b.t>=cutoff).map(b=>b.blob);
    if(!chunks.length){ this.currentEvent=null; return; }
    const blob=new Blob(chunks,{type:chunks[0].type||'video/webm'});
    const clip={ id:`clip_${Date.now()}`, blob, meta, createdAt:Date.now() };
    try{ await this.db.saveClip(clip); showStatus('✅ Clip saved'); }catch(e){ showError('Failed to persist clip: '+e.message); }
    this.currentEvent=null; return clip;
  }
}
