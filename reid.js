// reid.js — lightweight appearance embedding via MobileNetV3 (from tfjs, via CDN weights)
export class ReID {
  constructor(){ this.model=null; this.ready=false; this.tmp=document.createElement('canvas'); this.ctx=this.tmp.getContext('2d'); }
  async init(){
    try{
      // Use a very small mobilenet model from tfjs (public URL). If fails, we keep ready=false and skip embeddings.
      this.model = await tf.loadGraphModel('https://storage.googleapis.com/tfjs-models/savedmodel/mobilenet_v2_1.0_224/model.json');
      this.ready=true;
    }catch(e){ this.ready=false; }
  }
  embedPerson(ctx, keypoints){
    if(!this.ready) return null;
    // compute crop bounds around torso
    const xs=keypoints.map(k=>k.x), ys=keypoints.map(k=>k.y);
    const minx=Math.max(0, Math.min(...xs)-20), maxx=Math.min(ctx.canvas.width, Math.max(...xs)+20);
    const miny=Math.max(0, Math.min(...ys)-20), maxy=Math.min(ctx.canvas.height, Math.max(...ys)+20);
    const w=maxx-minx, h=maxy-miny; if(w<10||h<10) return null;
    this.tmp.width=224; this.tmp.height=224;
    this.ctx.drawImage(ctx.canvas, minx, miny, w, h, 0,0,224,224);
    const emb = tf.tidy(()=>{
      const img=tf.browser.fromPixels(this.tmp).toFloat().div(255).expandDims(0);
      const act=this.model.execute({ 'input': img }, 'module_apply_default/MobilenetV2/Logits/GlobalPool'); // global avg pool
      const arr=Array.from(act.dataSync());
      act.dispose(); img.dispose?.();
      // reduce to 128 dims by sampling
      const step=Math.max(1, Math.floor(arr.length/128));
      const out=new Array(128).fill(0);
      for(let i=0;i<128;i++){ out[i]=arr[i*step]||0; }
      return out;
    });
    return emb;
  }
}
