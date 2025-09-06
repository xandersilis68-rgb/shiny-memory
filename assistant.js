// assistant.js — on-device rule-based coach; optional adapters (cloud/local LLM disabled by default)
import { $, showStatus } from './utils.js';

export class AssistantUI {
  constructor(root, eventSource){
    this.root=root; this.eventSource=eventSource;
    this.messages=[{role:'assistant', text:'Hi! I\'m your on-device volleyball assistant. I\'ll post insights as the game unfolds.'}];
    this.localLLMEnabled=false; // requires a loader not bundled here
    this.initUI(); this.autoInsights();
  }
  initUI(){
    this.root.innerHTML=`
      <div class="assistant">
        <header><strong>Assistant</strong>
          <div>
            <label style="font-size:.85em"><input type="checkbox" id="toggleLocalLLM"> Local LLM</label>
            <button id="btnSummarize">Summarize</button>
          </div>
        </header>
        <div class="chat" id="chatBox"></div>
        <div class="inputRow">
          <input id="chatInput" placeholder="Ask for tips… (runs 100% on-device by default)" />
          <button id="chatSend">Send</button>
        </div>
        <div style="margin-top:.4rem"><small>Optional adapters available in code; defaults stay local & rule-based.</small></div>
      </div>`;
    this.chatBox = $('#chatBox', this.root);
    this.inp = $('#chatInput', this.root);
    $('#chatSend', this.root).onclick = () => this.onSend();
    $('#btnSummarize', this.root).onclick = () => this.postSummary();
    $('#toggleLocalLLM', this.root).onchange = (e)=> this.localLLMEnabled = e.target.checked;
    this.render();
  }
  render(){ const html=this.messages.map(m=>`<div class="msg ${m.role==='user'?'you':''}"><div class="bubble">${m.text}</div></div>`).join(''); this.chatBox.innerHTML=html; this.chatBox.scrollTop=this.chatBox.scrollHeight; }
  onSend(){
    const text=this.inp.value.trim(); if(!text) return;
    this.messages.push({role:'user', text});
    if(this.localLLMEnabled){ this.localLLM(text); }
    else { const reply=this.generateReply(text); this.messages.push({role:'assistant', text: reply}); this.inp.value=''; this.render(); }
  }
  generateReply(text){
    const ctx=this.eventSource?.()||{events:[],tracks:[],teams:{}};
    const last=ctx.events.slice(-5);
    let answer='';
    if(/serve/i.test(text)){ const serves=last.filter(e=>e.type==='serve'); answer += serves.length? `I saw ${serves.length} recent serve(s). Target seams, reduce float for drift.` : 'No recent serves detected.'; }
    else if(/block/i.test(text)){ const blk=last.find(e=>e.type==='block'); answer += blk? `Player #${blk.playerId} pressed at the net—seal the line earlier.` : 'No clear block attempts lately.'; }
    else { answer='Tip: accelerate on steps 3–4 of your approach; keep platform quiet on receive.'; }
    return answer;
  }
  postSummary(){
    const ctx=this.eventSource?.()||{events:[],tracks:[],teams:{}};
    const teamA=ctx.tracks.filter(t=>t.team==='A').length, teamB=ctx.tracks.filter(t=>t.team==='B').length;
    const digs=ctx.events.filter(e=>e.type==='dig').length, spikes=ctx.events.filter(e=>e.type==='spike').length;
    const txt=`Live summary: Team A ${teamA}, Team B ${teamB}. Spikes: ${spikes}, Digs: ${digs}. Keep deep-middle covered.`;
    this.messages.push({role:'assistant', text: txt}); this.render(); showStatus('Insights updated');
  }
  async localLLM(prompt){
    // Placeholder: requires a web LLM runtime (e.g., WebLLM or llama.cpp WebAssembly).
    // If such runtime is loaded globally (window.webllm), we can call it; otherwise fallback.
    if (window.webllm && window.webllm.generate) {
      const ctx=this.eventSource?.()||{events:[],tracks:[],teams:{}};
      const summary=`Tracks:${ctx.tracks.length} Events(last5): ${ctx.events.slice(-5).map(e=>e.type).join(',')}`;
      const out=await window.webllm.generate(`Context: ${summary}\nUser: ${prompt}\nCoach:`);
      this.messages.push({role:'assistant', text: out||'(local LLM returned empty)'});
    } else {
      this.messages.push({role:'assistant', text: '(Local LLM runtime not loaded; using rule-based tips instead.) ' + this.generateReply(prompt)});
    }
    this.inp.value=''; this.render();
  }
}
