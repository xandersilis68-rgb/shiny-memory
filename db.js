// db.js — IndexedDB wrapper for clips & events
const DB_NAME='vb_analysis_db_v2'; const DB_VER=1; const CLIPS='clips'; const EVENTS='events';
function openDB(){ return new Promise((resolve,reject)=>{ const req=indexedDB.open(DB_NAME,DB_VER); req.onupgradeneeded=()=>{ const db=req.result; if(!db.objectStoreNames.contains(CLIPS)) db.createObjectStore(CLIPS,{keyPath:'id'}); if(!db.objectStoreNames.contains(EVENTS)) db.createObjectStore(EVENTS,{keyPath:'id'}); }; req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error); }); }
export class DB{ constructor(){ this.ready=openDB(); }
  async saveClip(clip){ const db=await(this.ready); await new Promise((res,rej)=>{ const tx=db.transaction(CLIPS,'readwrite'); tx.objectStore(CLIPS).put({id:clip.id, meta:clip.meta, createdAt:clip.createdAt, blob:clip.blob}); tx.oncomplete=res; tx.onerror=()=>rej(tx.error); }); }
  async listClips(){ const db=await this.ready; return await new Promise((res,rej)=>{ const tx=db.transaction(CLIPS,'readonly'); const req=tx.objectStore(CLIPS).getAll(); req.onsuccess=()=>res(req.result||[]); req.onerror=()=>rej(req.error); }); }
  async deleteClip(id){ const db=await this.ready; await new Promise((res,rej)=>{ const tx=db.transaction(CLIPS,'readwrite'); tx.objectStore(CLIPS).delete(id); tx.oncomplete=res; tx.onerror=()=>rej(tx.error); }); }
  async saveEvent(ev){ const db=await this.ready; await new Promise((res,rej)=>{ const tx=db.transaction(EVENTS,'readwrite'); tx.objectStore(EVENTS).put(ev); tx.oncomplete=res; tx.onerror=()=>rej(tx.error); }); }
  async listEvents(){ const db=await this.ready; return await new Promise((res,rej)=>{ const tx=db.transaction(EVENTS,'readonly'); const req=tx.objectStore(EVENTS).getAll(); req.onsuccess=()=>res(req.result||[]); req.onerror=()=>rej(req.error); }); }
}
