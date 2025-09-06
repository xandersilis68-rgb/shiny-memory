// ballCNN.js — tiny TF.js CNN loader and inference (32x32 RGB -> binary)
export class BallCNN {
  constructor(){ this.model=null; this.ready=false; }
  async load(prefix){
    try{
      // Load model from prefix.json / prefix.weights.bin
      this.model = await tf.loadLayersModel(prefix + '.json');
      this.ready = true;
    }catch(e){ console.warn('Ball CNN load failed', e); this.ready=false; }
  }
  predict(ctx2d){
    if(!this.ready) return true; // allow pipeline to continue if not loaded
    const {canvas}=ctx2d;
    const t = tf.tidy(()=>{
      const img = tf.browser.fromPixels(canvas).toFloat().div(255).expandDims(0);
      const y = this.model.predict(img);
      return y.dataSync()[0];
    });
    return t > 0.5;
  }
}
