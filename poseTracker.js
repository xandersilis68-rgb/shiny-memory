// poseTracker.js — tfjs pose detectors with MoveNet->BlazePose fallback
import { showError } from './utils.js';

export class PoseTracker {
  constructor(){ this.detector=null; this.model=null; this.backend='webgl'; this.failedMoveNet=false; }
  async setBackend(name){ try{ await tf.setBackend(name); await tf.ready(); this.backend=name; }catch(e){ showError(`Failed backend ${name}: ${e.message}`);} }
  async initDetector(){
    try{
      this.model='MoveNet';
      const model=poseDetection.SupportedModels.MoveNet;
      const config={ modelType: poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING, enableSmoothing:true };
      this.detector=await poseDetection.createDetector(model, config);
      await tf.tidy(()=>tf.tensor([0]).data());
    }catch(e){ this.failedMoveNet=true; }
    if(!this.detector){
      try{
        this.model='BlazePose';
        const model=poseDetection.SupportedModels.BlazePose;
        const config={ runtime:'tfjs', modelType:'lite', enableSmoothing:true };
        this.detector=await poseDetection.createDetector(model, config);
      }catch(e){ showError('Pose detector init failed: '+e.message); throw e; }
    }
    return this.detector;
  }
  async estimate(video){ if(!this.detector) return []; try{
    const poses=await tf.tidy(()=>this.detector.estimatePoses(video,{flipHorizontal:false}));
    return poses.map(p=>({ id:null, keypoints:p.keypoints.map(k=>({x:k.x,y:k.y,score:k.score??k.confidence??0,name:k.name||k.part||''})), score:p.score??(p.keypoints?.reduce((s,k)=>s+(k.score||0),0)/(p.keypoints?.length||1)) }));
  }catch(e){ return []; } }
  dispose(){ try{ this.detector?.dispose?.(); }catch{} }
}
