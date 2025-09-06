// court.js — OpenCV.js based line detection + homography (loaded dynamically)
import { loadScript, showStatus } from './utils.js';

export class CourtWarp {
  constructor(){ this.enabled=false; this.ready=false; this.h=null; }
  async init(){
    if (window.cv && window.cv.Mat) { this.ready=true; return; }
    try{
      await loadScript('https://docs.opencv.org/4.x/opencv.js'); // dynamic load, keeps index.html clean
      this.ready=true; showStatus('OpenCV.js loaded');
    }catch(e){ this.ready=false; }
  }
  /** Estimate homography from detected court lines; returns warped frame on a canvas (for future use) */
  estimate(canvas){
    if(!this.ready) return null;
    const src = cv.imread(canvas);
    const dst = new cv.Mat();
    const gray = new cv.Mat(); cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    const edges = new cv.Mat(); cv.Canny(gray, edges, 50, 150, 3, false);
    const lines = new cv.Mat();
    cv.HoughLinesP(edges, lines, 1, Math.PI/180, 60, 60, 10);
    // NOTE: for simplicity we won't compute full court corners here; placeholder homography as identity.
    this.h = cv.Mat.eye(3,3,cv.CV_64F);
    // cleanup
    src.delete(); dst.delete(); gray.delete(); edges.delete(); lines.delete();
    return this.h;
  }
}
