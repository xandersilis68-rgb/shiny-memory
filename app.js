// app.js — orchestration (advanced)
import { $, $$, showStatus, showError, FPSMeter, ensureRVFC, resizeOverlayToVideo, drawLabel } from './utils.js';
import { PoseTracker } from './poseTracker.js';
import { BallTracker } from './ballTracker.js';
import { MultiTracker } from './tracker.js';
import { TeamAssigner } from './teamAssigner.js';
import { ActionClassifier } from './actionClassifier.js';
import { ClipManager } from './clipManager.js';
import { AssistantUI } from './assistant.js';
import { DB } from './db.js';
import { CourtWarp } from './court.js';

const state={ running:false, stride:2, frameIndex:0, show:{skeleton:true,ballTrail:true,labels:true}, events:[], tracks:[], teams:{A:'#1e90ff',B:'#ef4444'}, courtWarp:false };
const video=$('#video'); const overlay=$('#overlay'); const octx=overlay.getContext('2d');
const hidden=document.createElement('canvas'); const hctx=hidden.getContext('2d');
const fps=new FPSMeter(); ensureRVFC(video);
const db=new DB();
const pose=new PoseTracker();
const ball=new BallTracker();
const mt=new MultiTracker();
const teams=new TeamAssigner();
const actions=new ActionClassifier();
const court=new CourtWarp();
let clipper=null;

function uiBind(){
  $('#btnStartWebcam').onclick=startWebcam;
  $('#btnStopWebcam').onclick=stopWebcam;
  $('#fileInput').onchange=onFileUpload;
  $('#selResolution').onchange=()=>{ if(state.running) restartMedia(); };
  $('#inpStride').onchange=(e)=> state.stride=Math.max(1,parseInt(e.target.value)||2);
  $('#selBackend').onchange=async(e)=>{ await pose.setBackend(e.target.value); showStatus('Backend switched.'); };
  $('#chkSkeleton').onchange=e=>state.show.skeleton=e.target.checked;
  $('#chkBallTrail').onchange=e=>state.show.ballTrail=e.target.checked;
  $('#chkLabels').onchange=e=>state.show.labels=e.target.checked;
  $('#chkCourt').onchange=async(e)=>{ state.courtWarp=e.target.checked; if(state.courtWarp){ await court.init(); } };

  $('#btnExport').onclick=exportJSON;
  $('#importJson').onchange=importJSON;

  $('#btnEnableRecord').onclick=()=>{ if(!clipper) clipper=new ClipManager(overlay,db); if(clipper.enable()){ $('#btnEnableRecord').disabled=true; $('#btnDisableRecord').disabled=false; $('#recStatus').textContent='Recorder: on'; showStatus('Auto-clips enabled'); } };
  $('#btnDisableRecord').onclick=()=>{ clipper?.disable(); $('#btnEnableRecord').disabled=false; $('#btnDisableRecord').disabled=true; $('#recStatus').textContent='Recorder: off'; };
  new AssistantUI(document.getElementById('assistantRoot'), ()=>({events:state.events,tracks:state.tracks,teams:state.teams}));
}
async function startWebcam(){
  try{
    const res=parseInt($('#selResolution').value);
    const stream=await navigator.mediaDevices.getUserMedia({ video:{ width:{ideal:res*16/9}, height:{ideal:res}, facingMode:'environment' }, audio:false });
    video.srcObject=stream; await video.play(); await startProcessing(); $('#btnStartWebcam').disabled=true; $('#btnStopWebcam').disabled=false;
  }catch(e){ showError('Failed to start webcam: '+e.message); }
}
async function stopWebcam(){ try{ video.srcObject?.getTracks()?.forEach(t=>t.stop()); }catch{} state.running=false; $('#btnStartWebcam').disabled=false; $('#btnStopWebcam').disabled=true; }
async function onFileUpload(e){ const file=e.target.files[0]; if(!file) return; const url=URL.createObjectURL(file); video.srcObject=null; video.src=url; await video.play(); await startProcessing(); }
async function restartMedia(){ if(video.srcObject){ await stopWebcam(); await startWebcam(); } }
async function sanityCheck(){
  if(!(window.tf && window.poseDetection)){ showError('TensorFlow.js or pose-detection not loaded.'); return false; }
  await pose.setBackend($('#selBackend').value||'webgl');
  try{ await pose.initDetector(); }catch(e){ return false; }
  if(!('requestVideoFrameCallback' in HTMLVideoElement.prototype)){ showError('rVFC polyfill missing.'); return false; }
  if(!('MediaRecorder' in window)){ showError('MediaRecorder not supported. Recording disabled.'); }
  showStatus('✅ Sanity check passed'); return true;
}
async function startProcessing(){
  const ok=await sanityCheck(); if(!ok) return;
  await new Promise(res=>video.onloadedmetadata=res);
  resizeOverlayToVideo(video,overlay); hidden.width=overlay.width; hidden.height=overlay.height;
  await mt.init();
  await ball.loadModel('./models/ball-cnn');
  state.running=true; state.frameIndex=0; loop();
}
function draw(tracks, ballPos){
  octx.clearRect(0,0,overlay.width,overlay.height);
  octx.globalAlpha=1.0; octx.drawImage(video,0,0,overlay.width,overlay.height);

  if(state.courtWarp && court.ready){ court.estimate(overlay); }

  if(state.show.ballTrail && ball.getTrail().length){
    octx.beginPath(); const tr=ball.getTrail(); octx.lineWidth=2; octx.strokeStyle='yellow';
    for(let i=1;i<tr.length;i++){ octx.moveTo(tr[i-1].x,tr[i-1].y); octx.lineTo(tr[i].x,tr[i].y); } octx.stroke();
    const vel=ball.getVelocity(); drawLabel(octx, (ballPos?.x||10)+8, (ballPos?.y||10)-8, `v=${vel.speed.toFixed(1)}`);
  }
  for(const t of tracks){
    const p=t.pos;
    if(state.show.skeleton && t.lastKeypoints){ octx.strokeStyle=t.color; octx.lineWidth=2; for(const k of t.lastKeypoints){ if((k.score||0)<0.3) continue; octx.beginPath(); octx.arc(k.x,k.y,3,0,Math.PI*2); octx.stroke(); } }
    if(state.show.labels){ drawLabel(octx, p.x+8, p.y-8, `${t.label}`); }
  }
  if(ballPos){ octx.beginPath(); octx.fillStyle='gold'; octx.arc(ballPos.x,ballPos.y,6,0,Math.PI*2); octx.fill(); }
}
async function loop(){
  if(!state.running) return;
  video.requestVideoFrameCallback(async ()=>{
    try{
      state.frameIndex++;
      hctx.drawImage(video,0,0,hidden.width,hidden.height);
      let poses=[];
      if(state.frameIndex % state.stride === 0){
        poses=await pose.estimate(video);
        state.tracks = mt.update(poses, hctx);
        teams.autoAssign(hctx, state.tracks);
      }
      const ballPos=ball.detect(hctx);
      draw(state.tracks, ballPos);
      const evs = (ballPos ? actions.infer(state.tracks, ballPos, ball.getVelocity()) : []);
      for(const ev of evs){
        const event={ id:`ev_${Date.now()}_${Math.random().toString(36).slice(2,6)}`, ts:Date.now(), playerId:ev.playerId, team:ev.team, type:ev.type, confidence:ev.confidence, ballPath:ball.getTrail().slice(-12) };
        state.events.push(event); db.saveEvent(event).catch(()=>{});
        if(clipper && ev.confidence >= actions.threshold){ clipper.captureEvent({...event}).then(clip=>{ if(clip) addClipToUI(clip);} ); }
        addEventToUI(event);
      }
      fps.tick();
    }catch(e){ console.error(e); showError('Processing error: '+e.message); }
    finally{ loop(); }
  });
}
function addEventToUI(ev){ const li=document.createElement('li'); li.textContent=`t=${new Date(ev.ts).toLocaleTimeString()} — Player #${ev.playerId} ${ev.team||''} — ${ev.type} (${ev.confidence.toFixed(2)})`; $('#eventsList').prepend(li); }
function addClipToUI(clip){ const grid=$('#clipsGrid'); const card=document.createElement('div'); card.className='clipCard'; const url=URL.createObjectURL(clip.blob); const v=document.createElement('video'); v.src=url; v.controls=true; const meta=document.createElement('div'); meta.className='clipMeta'; const span=document.createElement('span'); span.className='badge'; span.textContent=`${clip.meta.type} • P#${clip.meta.playerId}`; const dl=document.createElement('a'); dl.textContent='Download'; dl.href=url; dl.download=`${clip.id}.webm`; const del=document.createElement('button'); del.textContent='Delete'; del.onclick=async()=>{ await db.deleteClip(clip.id); card.remove(); }; meta.append(span,dl,del); card.append(v,meta); grid.prepend(card); }
async function exportJSON(){ const payload={ createdAt:new Date().toISOString(), schema:'volley.analysis.events.v1', events:state.events, teams:state.teams }; const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download='volleyball-events.json'; a.click(); }
async function importJSON(e){ const file=e.target.files[0]; if(!file) return; try{ const text=await file.text(); const data=JSON.parse(text); if(!Array.isArray(data.events)) throw new Error('Invalid JSON: missing events[]'); for(const ev of data.events) addEventToUI(ev); showStatus('Imported events'); }catch(err){ showError('Import failed: '+err.message); } }
async function loadSavedClips(){ try{ const clips=await db.listClips(); for(const c of clips){ const url=URL.createObjectURL(c.blob); addClipToUI({...c,url}); } }catch(e){} }

uiBind(); loadSavedClips();
