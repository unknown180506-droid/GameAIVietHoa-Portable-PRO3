'use strict';

const $ = (id) => document.getElementById(id);
let paidConsentKey = '';
let reviewerPaidConsentKey = '';
const state = {
  files: [], candidates: [], binary: [], selected: new Set(), engine: 'Chưa quét',
  output: new Map(), outputMeta: new Map(), memory: new Map(), signatures: new Map(), isRunning: false, paused: false, cancelRequested: false, dbPromise: null, projectId: '', translatedStrings: 0,
  failedStrings: 0, warnings: [], sourceRoot: '', provider: 'gemini', staleCheckpoints: 0,
  characters: [], relations: [], activeFindings: [], activeReviewItems: [],
  translationMemory: new Map(), reviewItems: new Map(), reviewDirtyFiles: new Set(), reviewPage: 0
};

const PROVIDERS = {
  gemini: { tier:'free', label:'Google Gemini · Free Tier', model:'gemini-3.8-flash', key:true, account:false, description:'Chỉ cho phép model văn bản đã đối chiếu Free Tier. Quota phụ thuộc dự án/khu vực; dữ liệu Free Tier có thể được Google dùng để cải thiện sản phẩm. Không bật billing nếu bạn muốn tránh phí ngoài quota miễn phí.', link:'https://aistudio.google.com/api-keys' },
  openrouter: { tier:'free', label:'OpenRouter · Free models', model:'openrouter/free', key:true, account:false, description:'Chỉ nhận openrouter/free hoặc model ID kết thúc bằng :free. Không tự chuyển sang model trả phí.', link:'https://openrouter.ai/settings/keys' },
  cloudflare: { tier:'free', label:'Cloudflare Workers AI · Free allocation', model:'@cf/google/gemma-4-26b-a4b-it', key:true, account:true, description:'Có 10.000 Neurons miễn phí mỗi ngày. Workers Paid có thể tính phí vượt quota; một số model cần phương thức thanh toán. Ứng dụng khóa model đã kiểm tra và yêu cầu bạn tự xác nhận loại tài khoản.', link:'https://developers.cloudflare.com/workers-ai/get-started/rest-api/' },
  cohere: { tier:'free', label:'Cohere · Trial', model:'command-a-plus-05-2026', key:true, account:false, description:'Trial key miễn phí cho thử nghiệm, giới hạn 1.000 API calls/tháng và Chat 20 requests/phút/model theo tài liệu hiện hành. Không dùng cho production hoặc mục đích thương mại.', link:'https://dashboard.cohere.com/api-keys' },
  ollama: { tier:'free', label:'Ollama · Local', model:'qwen2.5:7b', key:false, account:false, description:'Chạy model trên máy, không mất phí API. Cần cài Ollama và tải model; hiệu năng phụ thuộc RAM/VRAM.', link:'https://ollama.com/download' },
  gemini_paid: { tier:'paid', label:'Google Gemini · Paid API', model:'gemini-3.1-pro-preview', key:true, account:false, description:'API tính phí theo model/token và project billing. Chỉ chọn khi bạn đã kiểm tra bảng giá và bật billing có chủ đích.', link:'https://ai.google.dev/gemini-api/docs/pricing' },
  anthropic: { tier:'paid', label:'Anthropic Claude API · Paid', model:'claude-sonnet-5-5', key:true, account:false, description:'Claude API tính phí riêng theo token; Claude Sonnet 5.5 hiện niêm yết khoảng 2 USD/1M token đầu vào và 10 USD/1M token đầu ra. Gói Claude trên web không bao gồm API credit mặc định.', link:'https://console.anthropic.com/' },
  openai: { tier:'paid', label:'OpenAI API · Paid', model:'gpt-6.2-sol', key:true, account:false, description:'OpenAI API tính phí riêng; GPT-6.2 Sol hiện niêm yết khoảng 2 USD/1M token đầu vào và 10 USD/1M token đầu ra. Dùng Responses API và store=false. ChatGPT Plus không bao gồm API usage.', link:'https://platform.openai.com/api-keys' },
  xai: { tier:'paid', label:'xAI Grok API · Paid', model:'grok-4.7', key:true, account:false, description:'Grok 4.7 hiện niêm yết khoảng 2 USD/1M token đầu vào và 6 USD/1M token đầu ra. Giá, quota và khả năng truy cập có thể thay đổi theo tài khoản; kiểm tra bảng giá trước khi dịch.', link:'https://console.x.ai/' }
};

const TEXT_EXT = new Set(['.json','.txt','.md','.csv','.tsv','.xml','.resx','.po','.ini','.properties','.cfg','.strings','.asset']);
const BINARY_EXT = new Set(['.assets','.bundle','.resource','.ress','.locres','.translation','.ldb','.rxdata','.rvdata','.rvdata2','.rgssad','.rgss2a','.rgss3a','.rpa','.rpyc','.pak','.utoc','.ucas','.pck','.gdc','.dat']);
const SKIP_KEYS = new Set(['id','uuid','guid','filename','file_name','file','filepath','file_path','url','uri','src','image','picture','icon_name','charactername','character_name','facename','face_name','tilesetname','tileset_name','bgm','bgs','me','se','audio','pluginname','plugin_name','script','code','meta','note','parameters_raw','asset_path','resource_path','address','addressable_key','key','guidstring']);
const RPG_COMMANDS = {401:[0,'single'],405:[0,'single'],102:[0,'list'],402:[1,'single'],320:[1,'single'],324:[1,'single'],325:[1,'single']};
const TOKEN_RE = /\\[A-Za-z]+\[[^\]]*\]|\\[A-Za-z]+|\$\{[^}\n]+\}|\{\{[^}\n]+\}\}|\{[^{}\n]+\}|%\d*(?:\$)?[-+#0 ]*\d*(?:\.\d+)?[sdfi]|<[^>\n]+>|\[[A-Z0-9_ .:-]+\]|\$[A-Z][A-Z0-9_]*/g;

function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function log(message, kind='muted') {
  const row = document.createElement('div'); row.className = 'log-line ' + kind;
  row.textContent = `[${new Date().toLocaleTimeString('vi-VN')}] ${message}`;
  $('log-output').appendChild(row); $('log-output').scrollTop = $('log-output').scrollHeight;
}
function setProgress(value, label) {
  $('progress-fill').style.width = `${Math.max(0,Math.min(100,value))}%`;
  $('progress-percent').textContent = `${Math.round(value)}%`;
  if (label) $('progress-label').textContent = label;
}

// IndexedDB keeps completed outputs between sessions without persisting API keys.
function openCheckpointDB() {
  if (state.dbPromise) return state.dbPromise;
  state.dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('Trình duyệt không hỗ trợ IndexedDB.')); return; }
    const request = indexedDB.open('GameAIVietHoa_Portable', 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', {keyPath:'id'});
      if (!db.objectStoreNames.contains('translationMemory')) db.createObjectStore('translationMemory', {keyPath:'key'});
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Không mở được cơ sở dữ liệu checkpoint.'));
  });
  return state.dbPromise;
}
async function readProjectCheckpoints(projectId) {
  const db = await openCheckpointDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('files','readonly');
    const req = tx.objectStore('files').getAll();
    req.onsuccess = () => resolve((req.result || []).filter(x => x.projectId === projectId));
    req.onerror = () => reject(req.error || new Error('Không đọc được checkpoint.'));
  });
}
async function saveCheckpoint(record) {
  try {
    const db = await openCheckpointDB();
    await new Promise((resolve,reject) => {
      const tx = db.transaction('files','readwrite');
      tx.objectStore('files').put(record);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error('Không lưu được checkpoint.'));
      tx.onabort = () => reject(tx.error || new Error('Checkpoint bị hủy.'));
    });
    return true;
  } catch (e) { log('Không lưu được checkpoint: '+e.message,'warn'); return false; }
}
async function deleteProjectCheckpoints(projectId) {
  const db = await openCheckpointDB();
  const records = await readProjectCheckpoints(projectId);
  await new Promise((resolve,reject) => {
    const tx=db.transaction('files','readwrite'), store=tx.objectStore('files');
    records.forEach(r=>store.delete(r.id));
    tx.oncomplete=resolve; tx.onerror=()=>reject(tx.error||new Error('Không xóa được checkpoint.'));
  });
}
function fnv1a(bytes) { let h=0x811c9dc5; for(const b of bytes){h^=b;h=Math.imul(h,0x01000193)>>>0;} return h.toString(16).padStart(8,'0'); }
async function getFileSignature(file, rel) {
  // Full-file SHA-256 avoids reusing a checkpoint when only the middle of a file changed.
  const content=new Uint8Array(await file.arrayBuffer());
  const meta=new TextEncoder().encode(`${rel}|${file.size}|`);
  const all=new Uint8Array(meta.length+content.length);all.set(meta);all.set(content,meta.length);
  if(globalThis.crypto?.subtle){
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',all));
    return `${file.size}:sha256:${[...digest].map(x=>x.toString(16).padStart(2,'0')).join('')}`;
  }
  return `${file.size}:fnv1a:${fnv1a(all)}`;
}
// A checkpoint is reusable only when every setting that can alter translation is unchanged.
// API keys are intentionally excluded: they are secrets and do not define translation semantics.
function getTranslationConfigSignature() {
  return JSON.stringify([
    'prompt-v1.3.8-independent-reviewer-fidelity-guardrails', $('source-language').value, $('translation-mode').value,
    $('provider').value, $('model').value.trim(), ['anthropic','openai'].includes($('provider').value)?'provider-default':$('provider').value==='xai'?'0.7':$('temperature').value,
    $('glossary').value, $('protected-terms')?.value||'', $('context-notes').value, $('story-context').value, $('scene-context').value,
    JSON.stringify(state.characters), JSON.stringify(state.relations), $('protect-tokens').checked,
    $('preserve-source').checked, $('skip-translated').checked, $('batch-size').value
  ]);
}
function updateAggregateStats() {
  state.translatedStrings=0; state.failedStrings=0;
  for(const meta of state.outputMeta.values()){state.translatedStrings+=Math.max(0,Number(meta.count||0)-Number(meta.failed||0));state.failedStrings+=Number(meta.failed||0);}
  $('stat-strings').textContent=String(state.translatedStrings);
  const findings=[...state.outputMeta.values()].flatMap(m=>m.findings||[]);
  const reviewCount=findings.filter(f=>f.severity==='critical'||f.severity==='major').length;
  if($('stat-qa'))$('stat-qa').textContent=String(reviewCount);
  if($('qa-summary'))$('qa-summary').textContent=reviewCount?`${reviewCount} cảnh báo ngữ nghĩa cần biên tập`:'Chưa phát hiện cảnh báo ngữ nghĩa tự động';
  $('export-zip').disabled=state.output.size===0;
}
function discardIncompatibleInMemoryOutputs() {
  const signature=getTranslationConfigSignature();let removed=0;
  for(const [rel] of [...state.output.entries()]){
    const meta=state.outputMeta.get(rel);
    if(!meta||meta.configSignature!==signature){state.output.delete(rel);state.outputMeta.delete(rel);const item=state.candidates.find(x=>x.rel===rel);if(item)item.status='Cần dịch lại · cấu hình đã đổi';removed++;}
  }
  if(removed){updateAggregateStats();renderFileList();$('scan-summary').textContent=`${state.candidates.length} tệp văn bản · ${state.binary.length} tài nguyên cần extractor · ${state.output.size} checkpoint hợp lệ`;log(`${removed} kết quả cũ đã được loại khỏi gói xuất vì cấu hình dịch thay đổi.`,'warn');}
}
async function waitUntilResumed() {
  while(state.paused && !state.cancelRequested) await new Promise(resolve=>setTimeout(resolve,250));
  if(state.cancelRequested) throw new Error('GAVH_CANCELLED');
}
function updateRunControls() {
  $('pause-translation').hidden=!state.isRunning;
  $('cancel-translation').hidden=!state.isRunning;
  $('pause-translation').textContent=state.paused?'Tiếp tục':'Tạm dừng';
  $('pause-translation').disabled=state.cancelRequested;
}
function setBusyControls(busy) {
  ['reviewer-enabled','reviewer-provider','reviewer-model','reviewer-api-key','reviewer-account-id','reviewer-load-models','reviewer-test-ai','reviewer-review-visible','protected-terms','folder-input','select-all','clear-selection','clear-progress','review-save-visible','review-approve-visible','review-apply-approved','review-export-memory','review-import-memory','provider','model','load-models','api-key','account-id','source-language','batch-size','translation-mode','temperature','protect-tokens','skip-translated','skip-completed','preserve-source','glossary','context-notes','story-context','scene-context','save-glossary','load-sample-glossary','character-name','character-aliases','character-gender','character-role','character-self','character-style','character-notes','add-character','relation-speaker','relation-listener','relation-self','relation-target','relation-note','add-relation'].forEach(id=>{const el=$(id);if(el)el.disabled=busy||(id==='temperature'&&['anthropic','openai','xai'].includes($('provider').value));});
}
function showView(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === `view-${name}`));
  document.querySelectorAll('.nav-item').forEach(v => v.classList.toggle('active', v.dataset.view === name));
  const titles = {workspace:'Không gian dịch',providers:'Nhà cung cấp AI',glossary:'Tri thức dự án',review:'Biên tập song ngữ',guide:'Hướng dẫn & engine'};
  $('page-title').textContent = titles[name] || 'Game AI Việt Hóa';
}
document.querySelectorAll('.nav-item').forEach(btn => btn.addEventListener('click', () => showView(btn.dataset.view)));
$('help-top').addEventListener('click', () => showView('guide'));

function updateProvider(prefix='') {
  const field=(name)=>$(prefix+name);
  const id=field('provider').value;const p=PROVIDERS[id];
  field('model').value=p.model;
  field('provider-description').textContent=p.description;
  field('key-fields').hidden=!p.key;
  field('account-fields').hidden=!p.account;
  field('api-key').value='';
  if(prefix)reviewerPaidConsentKey='';else paidConsentKey='';
  if(!prefix){
    state.provider=id;
    const tempLabel=$('temperature-label');
    $('temperature').disabled=['anthropic','openai','xai'].includes(id);
    if(tempLabel)tempLabel.textContent=id==='anthropic'?'ĐỘ SÁNG TẠO · CLAUDE DÙNG MẶC ĐỊNH':id==='openai'?'ĐỘ SÁNG TẠO · GPT-6 DÙNG REASONING':id==='xai'?'ĐỘ SÁNG TẠO · GROK CỐ ĐỊNH 0.7':'ĐỘ SÁNG TẠO';
    $('connection-status').className='connection-status';
    $('connection-status').innerHTML='<span class="status-dot"></span> Chưa kiểm tra kết nối';
    log(`Đã chọn provider ${id} (${p.tier==='paid'?'TRẢ PHÍ':'MIỄN PHÍ / LOCAL'}). API key không được lưu vào ổ đĩa.`);
  }else{
    $('reviewer-status').textContent=`${p.label} · cấu hình reviewer riêng; API key chỉ dùng trong phiên.`;
  }
}
$('provider').addEventListener('change',()=>updateProvider());
updateProvider();
$('reviewer-provider').addEventListener('change',()=>updateProvider('reviewer-'));
updateProvider('reviewer-');
$('reviewer-enabled').addEventListener('change',()=>{
  $('reviewer-status').textContent=$('reviewer-enabled').checked?'Reviewer sẽ chạy sau khi dịch; kiểm tra provider/model riêng trước khi bắt đầu.':'Reviewer tự động đang tắt; có thể chạy thủ công trong Biên tập song ngữ.';
});

async function apiPost(route,payload){
  const response=await fetch(route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const body=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(body.error||`Local bridge trả HTTP ${response.status}`);
  return body;
}
function getProviderConfig(prefix=''){
  const field=(name)=>$(prefix+name);
  const provider=field('provider').value;
  const model=field('model').value.trim();
  const apiKey=field('api-key').value.trim();
  if(!model)throw new Error('Hãy nhập Model ID.');
  if(PROVIDERS[provider].key&&!apiKey)throw new Error(PROVIDERS[provider].tier==='paid'?'Hãy nhập API key của nhà cung cấp đã chọn.':'Hãy nhập API key của provider đã chọn.');
  if(PROVIDERS[provider].tier==='paid'){
    const consentKey=`${provider}|${model}|${apiKey.slice(-6)}`;
    const prior=prefix?reviewerPaidConsentKey:paidConsentKey;
    if(prior!==consentKey){
      const role=prefix?'AI REVIEWER':'AI DỊCH';
      if(!window.confirm(`Bạn đang chọn API TRẢ PHÍ cho ${role}: ${PROVIDERS[provider].label}\nModel: ${model}\nLượt gọi bổ sung của reviewer có thể phát sinh thêm chi phí. Hãy kiểm tra bảng giá trước khi tiếp tục.\n\nBạn xác nhận muốn sử dụng API trả phí?`))throw new Error('Đã hủy thao tác để tránh phát sinh chi phí.');
      if(prefix)reviewerPaidConsentKey=consentKey;else paidConsentKey=consentKey;
    }
  }
  const accountId=field('account-id').value.trim();
  if(provider==='cloudflare'&&!accountId)throw new Error('Hãy nhập Cloudflare Account ID.');
  if(provider==='openrouter'&&model!=='openrouter/free'&&!model.toLowerCase().endsWith(':free'))throw new Error('Model OpenRouter phải là openrouter/free hoặc kết thúc bằng :free.');
  return {provider,model,apiKey,accountId,temperature:prefix?0.1:Number($('temperature').value)};
}
function getReviewerConfig(){
  const config=getProviderConfig('reviewer-');
  const primaryProvider=$('provider').value;
  const primaryModel=$('model').value.trim();
  if(config.provider===primaryProvider&&config.model.toLowerCase()===primaryModel.toLowerCase()){
    throw new Error('Reviewer phải dùng provider/model khác với model dịch. Hãy chọn model thứ hai để kiểm định độc lập.');
  }
  return config;
}
$('test-ai').addEventListener('click', async () => {
  try {
    const config = getProviderConfig(); $('test-ai').disabled = true; $('test-ai').textContent = 'Đang kiểm tra...';
    $('connection-status').className='connection-status'; $('connection-status').innerHTML='<span class="status-dot"></span> Đang gửi yêu cầu thử nghiệm...';
    const result = await apiPost('/api/test', config);
    $('connection-status').className='connection-status ok'; $('connection-status').innerHTML='<span class="status-dot"></span> Kết nối thành công · ' + escapeHtml(result.content || 'READY');
    log(`Kết nối ${config.provider} thành công (${config.model}).`,'success');
  } catch (e) {
    $('connection-status').className='connection-status bad'; $('connection-status').innerHTML='<span class="status-dot"></span> ' + escapeHtml(e.message);
    log('Kiểm tra AI thất bại: ' + e.message,'error');
  } finally { $('test-ai').disabled=false; $('test-ai').textContent='◉ Kiểm tra kết nối AI'; }
});

$('load-models').addEventListener('click', async () => {
  try {
    const config=getProviderConfig(); $('load-models').disabled=true; $('load-models').textContent='Đang tải...';
    const data=await apiPost('/api/models',config); const models=data.models||[];
    if(!models.length) throw new Error('Không tìm thấy model khả dụng. Có thể tài khoản chưa có quyền truy cập.');
    const chosen=models.find(m=>m.id===config.model)||models[0];
    const input=$('model');
    let datalist=$('model-options');
    if(!datalist){datalist=document.createElement('datalist');datalist.id='model-options';input.after(datalist);input.setAttribute('list','model-options');}
    datalist.innerHTML='';
    models.forEach(m=>{const o=document.createElement('option');o.value=m.id;o.label=m.label||m.id;datalist.appendChild(o)});
    input.value=chosen.id;
    log(`Đã tải ${models.length} model ${PROVIDERS[config.provider].tier==='paid'?'khả dụng (nhóm trả phí)':'thuộc nhóm miễn phí'} từ ${PROVIDERS[config.provider].label}.`,'success');
  } catch(e) { log('Không tải được danh sách model: '+e.message,'error'); alert(e.message); }
  finally { $('load-models').disabled=false; $('load-models').textContent='Tải model'; }
});

function getExt(name) { const m=String(name).toLowerCase().match(/\.[^.\\/]+$/); return m?m[0]:''; }
function getProjectFingerprint(files,root=''){const parts=Array.from(files).map(file=>{const raw=file.webkitRelativePath||file.name;const rel=root&&raw.startsWith(root+'/')?raw.slice(root.length+1):raw;return rel;}).sort();return fnv1a(new TextEncoder().encode(parts.join('\n')));}
function detectEngine(paths) {
  const names=paths.map(p=>p.toLowerCase());
  if(names.some(p=>/(^|\/)www\/data\/(system|actors|map\d+)\.json$/.test(p)) || names.some(p=>/(^|\/)data\/(system|actors|map\d+)\.json$/.test(p))) return 'RPG Maker MV/MZ';
  if(names.some(p=>/\.(rgssad|rgss2a|rgss3a|rvdata2?|rxdata)$/.test(p))) return 'RPG Maker XP/VX/Ace';
  if(names.some(p=>/unityplayer\.dll$|_data\/globalgamemanagers$/.test(p)) || names.some(p=>/_data\//.test(p))) return 'Unity';
  if(names.some(p=>/game\.exe$/.test(p)) && names.some(p=>/^www\//.test(p))) return 'RPG Maker MV/MZ';
  if(names.some(p=>/\.(rpa|rpyc)$/.test(p)) || names.some(p=>/^renpy\//.test(p))) return "Ren'Py";
  if(names.some(p=>/project\.godot$/.test(p)) || names.some(p=>/\.pck$/.test(p))) return 'Godot';
  if(names.some(p=>/content\/paks\//.test(p)) || names.some(p=>/\.(pak|utoc|ucas|locres)$/.test(p))) return 'Unreal Engine';
  return 'Không xác định';
}
function scoreCandidate(path, engine, ext, head) {
  const p=path.toLowerCase(); const name=p.split('/').pop(); let score=0;
  const hints=['localization','localisation','locale','locales','language','languages','lang','i18n','l10n','translation','translations','dialogue','dialog','strings','english','japanese','vietnamese','text'];
  if(hints.some(h=>p.split('/').slice(0,-1).some(part=>part.includes(h)))) score+=8;
  if(hints.some(h=>name.includes(h))) score+=6;
  if(['.po','.strings','.resx'].includes(ext)) score+=4;
  if(['.csv','.tsv'].includes(ext)) score+=2;
  if(ext==='.json') score+=1;
  if(engine.startsWith('RPG Maker MV/MZ') && (p.includes('/data/')||/^data\//.test(p)) && (name==='system.json'||name==='actors.json'||/^map\d+\.json$/.test(name)||['.json'].includes(ext))) score+=12;
  if(engine==='Unity' && (p.includes('_data/')||p.includes('streamingassets'))) score+=3;
  if(engine==='Godot' && ['.po','.csv','.tsv','.translation'].includes(ext)) score+=5;
  if(engine==='Unreal Engine' && ext==='.po') score+=8;
  if(ext==='.txt' && !hints.some(h=>p.includes(h))) score-=1;
  if(ext==='.asset' && !head.includes('%YAML') && !head.includes('--- !u!')) return -999;
  return score;
}
async function inspectFiles(files) {
  state.files=Array.from(files); state.candidates=[]; state.binary=[]; state.selected.clear(); state.output.clear(); state.outputMeta.clear(); state.signatures.clear(); state.translatedStrings=0; state.failedStrings=0; state.warnings=[]; state.staleCheckpoints=0; state.translationMemory.clear(); state.reviewItems.clear(); state.reviewDirtyFiles.clear(); state.memory.clear();
  const paths=state.files.map(f=>f.webkitRelativePath||f.name); state.sourceRoot=(paths[0]||'').split('/')[0]||'';
  state.engine=detectEngine(paths); state.projectId=`${state.sourceRoot||'root'}|${state.engine}|${getProjectFingerprint(state.files,state.sourceRoot)}`;
  loadProjectKnowledge(state.projectId);
  await loadProjectTranslationMemory(state.projectId);
  const minScore=state.engine.startsWith('RPG Maker MV/MZ')?2:state.engine==='Unity'?4:3;
  for(const file of state.files) {
    const rawRel=file.webkitRelativePath||file.name; const rel=(state.sourceRoot && rawRel.startsWith(state.sourceRoot+'/'))?rawRel.slice(state.sourceRoot.length+1):rawRel; const ext=getExt(rel);
    if(file.size>20*1024*1024){state.binary.push({file,rel,reason:'Bỏ qua: lớn hơn 20 MB'});continue;}
    if(BINARY_EXT.has(ext)){state.binary.push({file,rel,reason:'Tài nguyên nhị phân / archive'});continue;}
    if(!TEXT_EXT.has(ext)) continue;
    let head=''; if(ext==='.asset'){head=(await file.slice(0,260).text()).slice(0,260);}
    const score=scoreCandidate(rel,state.engine,ext,head);
    if(score>=minScore) {
      const signature=await getFileSignature(file,rel);
      state.signatures.set(rel,signature);
      state.candidates.push({file,rel,ext,score,status:'Chờ xử lý',signature}); state.selected.add(rel);
    }
  }
  state.candidates.sort((a,b)=>b.score-a.score);
  try {
    const saved=await readProjectCheckpoints(state.projectId);
    const byPath=new Map(saved.map(r=>[r.rel,r]));
    const configSignature=getTranslationConfigSignature();
    for(const item of state.candidates){
      const record=byPath.get(item.rel);
      if(!record) continue;
      if(record.sourceSignature!==item.signature){ item.status='Nguồn đã thay đổi · cần dịch lại'; state.staleCheckpoints++; continue; }
      if(record.configSignature!==configSignature){ item.status='Checkpoint cũ · cấu hình dịch khác'; state.staleCheckpoints++; continue; }
      if(typeof record.output==='string'){
        state.output.set(item.rel,record.output);
        state.outputMeta.set(item.rel,{count:record.count||0,failed:record.failed||0,warnings:record.warnings||[],findings:record.findings||[],coverage:record.coverage||null,processedAt:record.processedAt,configSignature:record.configSignature});
        (record.reviewItems||[]).forEach(restoreReviewOccurrence);
        item.status=`Đã lưu · ${record.count||0} chuỗi`;
        state.warnings.push(...(record.warnings||[]).map(w=>`${item.rel}: ${w}`));
      }
    }
    if(state.output.size) log(`Khôi phục ${state.output.size} checkpoint tương thích cấu hình của dự án ${state.sourceRoot}.`,'success');
    if(state.staleCheckpoints) log(`${state.staleCheckpoints} checkpoint cũ không được tái sử dụng vì nguồn hoặc cấu hình đã thay đổi.`,'warn');
  } catch(e) { log('Checkpoint không khả dụng: '+e.message,'warn'); }
  updateAggregateStats();
  $('stat-engine').textContent=state.engine; $('stat-files').textContent=state.candidates.length; $('stat-binary').textContent=state.binary.length;
  $('scan-summary').textContent=`${state.candidates.length} tệp văn bản · ${state.binary.length} tài nguyên cần extractor · ${state.output.size} checkpoint hợp lệ${state.staleCheckpoints?` · ${state.staleCheckpoints} checkpoint cũ`:''}`;
  renderFileList();
  renderReviewTable();
  $('start-translation').disabled=!state.candidates.length;
  $('export-zip').disabled=state.output.size===0;
  log(`Quét xong thư mục ${state.sourceRoot||'(root)'} — Engine: ${state.engine}. Tệp xử lý: ${state.candidates.length}; nhị phân: ${state.binary.length}.`,'success');
  if(state.binary.length) {
    $('binary-note').hidden=false;
    $('binary-note').textContent=`Phát hiện ${state.binary.length} tài nguyên nhị phân/archive. Chúng được bỏ qua an toàn, không được gửi AI hoặc chỉnh sửa. Unity .assets/.bundle, Unreal .pak/.locres, Godot .pck, Ren'Py .rpa và RPG Maker RGSS cần extractor chuyên dụng.`;
  } else {$('binary-note').hidden=true;}
}

function renderFileList() {
  const tbody=$('file-list'); tbody.innerHTML='';
  const query=($('file-search')?.value||'').trim().toLowerCase();
  const visible=state.candidates.filter(item=>!query||item.rel.toLowerCase().includes(query));
  if(!state.candidates.length){tbody.innerHTML='<tr class="empty-row"><td colspan="5">Không tìm thấy tệp localization dạng văn bản. Game có thể đóng gói hoặc mã hóa tài nguyên.</td></tr>';return;}
  if(!visible.length){tbody.innerHTML='<tr class="empty-row"><td colspan="5">Không có tệp khớp bộ lọc.</td></tr>';return;}
  visible.slice(0,800).forEach(item=>{
    const tr=document.createElement('tr'); tr.dataset.path=item.rel;
    const checked=state.selected.has(item.rel)?'checked':''; const disabled=state.isRunning?'disabled':'';
    const status=item.status||'Chờ xử lý';
    const kind=status.startsWith('Lỗi')?'error':status.startsWith('Đã lưu')||status.startsWith('Xong')?'done':'';
    tr.innerHTML=`<td><input type="checkbox" class="file-check" data-path="${escapeHtml(item.rel)}" ${checked} ${disabled}></td><td><div class="file-name" title="${escapeHtml(item.rel)}">${escapeHtml(item.rel.split('/').pop())}</div><div class="file-path">${escapeHtml(item.rel)}</div></td><td><span class="format-pill">${escapeHtml(item.ext.toUpperCase().slice(1))}</span></td><td>${escapeHtml(item.file.name.includes('Map')&&state.engine.startsWith('RPG Maker')?'RPG Maker Data':item.score>=9?'Localization':'Text Resource')}</td><td><span class="state-pill ${kind==='error'?'state-error':kind==='done'?'':'state-wait'}" data-status="${escapeHtml(item.rel)}">${escapeHtml(status)}</span></td>`;
    tbody.appendChild(tr);
  });
  if(visible.length>800) log(`Bộ lọc khớp ${visible.length} tệp; đang hiển thị 800 tệp đầu tiên.`,'warn');
  tbody.querySelectorAll('.file-check').forEach(ch=>ch.addEventListener('change',()=>{if(ch.checked)state.selected.add(ch.dataset.path);else state.selected.delete(ch.dataset.path);$('start-translation').disabled=state.selected.size===0||state.isRunning;}));
}

function setFileStatus(path,status,kind='') { const item=state.candidates.find(x=>x.rel===path); if(item)item.status=status; const el=[...document.querySelectorAll('[data-status]')].find(e=>e.dataset.status===path); if(el){el.textContent=status;el.className='state-pill '+(kind==='error'?'state-error':kind==='done'?'':'state-wait');} }
$('folder-input').addEventListener('change',e=>{const files=Array.from(e.target.files||[]);e.target.value='';if(files.length)inspectFiles(files);});
$('file-search').addEventListener('input',renderFileList);
$('clear-progress').addEventListener('click',async()=>{if(!state.projectId){alert('Hãy quét một thư mục game trước.');return;}if(!window.confirm('Xóa toàn bộ checkpoint đã lưu của game này? Bản game gốc không bị ảnh hưởng.'))return;try{await deleteProjectCheckpoints(state.projectId);state.output.clear();state.outputMeta.clear();state.warnings=[];state.staleCheckpoints=0;state.candidates.forEach(x=>x.status='Chờ xử lý');updateAggregateStats();renderFileList();$('scan-summary').textContent=`${state.candidates.length} tệp văn bản · ${state.binary.length} tài nguyên cần extractor · 0 checkpoint`;log('Đã xóa checkpoint của dự án hiện tại.','success');}catch(e){alert(e.message);}});
$('drop-zone').addEventListener('dragover',e=>{e.preventDefault();$('drop-zone').style.borderColor='#65ddba';});
$('drop-zone').addEventListener('dragleave',()=>{$('drop-zone').style.borderColor='';});
$('drop-zone').addEventListener('drop',e=>{e.preventDefault();$('drop-zone').style.borderColor='';const f=e.dataTransfer.files;if(f.length){inspectFiles(f);log('Đã nhận file kéo-thả. Để quét đầy đủ cây thư mục, hãy dùng nút Chọn thư mục game.','warn');}});
$('select-all').addEventListener('click',()=>{state.candidates.forEach(f=>state.selected.add(f.rel));renderFileList();$('start-translation').disabled=state.selected.size===0;});
$('clear-selection').addEventListener('click',()=>{state.selected.clear();renderFileList();$('start-translation').disabled=true;});
$('pause-translation').addEventListener('click',()=>{if(!state.isRunning||state.cancelRequested)return;state.paused=!state.paused;updateRunControls();log(state.paused?'Đã tạm dừng. Nhấn Tiếp tục để chạy tiếp.':'Tiếp tục dịch.','warn');if(!state.paused)setProgress((state._currentProgress||0),'Đang tiếp tục');});
$('cancel-translation').addEventListener('click',()=>{if(!state.isRunning)return;state.cancelRequested=true;state.paused=false;updateRunControls();log('Đã yêu cầu hủy. Ứng dụng sẽ dừng sau lô AI đang chạy và giữ các checkpoint đã hoàn tất.','warn');});

function isTranslatable(value,key='') {
  if(typeof value!=='string'||!value.trim())return false;
  if(SKIP_KEYS.has(String(key).toLowerCase()))return false;
  const text=value.trim();
  if(!/[A-Za-z\u3040-\u30ff\u3400-\u9fff]/.test(text))return false;
  if(/^https?:\/\/\S+|^www\.\S+/i.test(text))return false;
  if(/^[A-Za-z0-9_./\\-]+\.(png|jpe?g|webp|ogg|mp3|wav|m4a|mkv|mp4|json|js|css|html|ttf|otf)$/i.test(text))return false;
  if(/^[A-Za-z]:[\\/].*|^(\.\.?[\\/]).*/.test(text))return false;
  if(/^[\d\s.,:+\-*\/%#=()]+$/.test(text))return false;
  if(/^[A-Fa-f0-9_-]{24,}$/.test(text))return false;
  return true;
}
function walkJson(node,path,refs,rpgMode,parentKey='') {
  if(Array.isArray(node)) {node.forEach((value,i)=>{if(typeof value==='string'){if(isTranslatable(value,parentKey))refs.push({path:path.concat(i),text:value});}else walkJson(value,path.concat(i),refs,rpgMode,parentKey);});return;}
  if(node&&typeof node==='object') {
    if(rpgMode&&Number.isInteger(node.code)&&Array.isArray(node.parameters)) {
      const spec=RPG_COMMANDS[node.code];
      if(spec){const [index,kind]=spec;const value=node.parameters[index];if(kind==='single'&&typeof value==='string'&&isTranslatable(value))refs.push({path:path.concat(['parameters',index]),text:value});if(kind==='list'&&Array.isArray(value))value.forEach((v,i)=>{if(typeof v==='string'&&isTranslatable(v))refs.push({path:path.concat(['parameters',index,i]),text:v});});}
      Object.entries(node).forEach(([k,v])=>{if(k!=='parameters'&&!SKIP_KEYS.has(k.toLowerCase())){if(typeof v==='string'){if(isTranslatable(v,k))refs.push({path:path.concat(k),text:v});}else walkJson(v,path.concat(k),refs,rpgMode,k);}});return;
    }
    Object.entries(node).forEach(([k,v])=>{if(SKIP_KEYS.has(k.toLowerCase()))return;if(typeof v==='string'){if(isTranslatable(v,k))refs.push({path:path.concat(k),text:v});}else walkJson(v,path.concat(k),refs,rpgMode,k);});
  }
}
function setByPath(root,path,value){let node=root;for(let i=0;i<path.length-1;i++)node=node[path[i]];node[path[path.length-1]]=value;}
function tokens(text){return String(text).match(TOKEN_RE)||[];}
function sameTokens(source,target){const a=tokens(source),b=tokens(target);return a.length===b.length&&a.every((v,i)=>v===b[i]);}
function parseGlossary(){
  const out={}, duplicates=[], invalid=[], seen=new Set();
  $('glossary').value.split(/\r?\n/).forEach((line,index)=>{
    const s=line.trim();if(!s||s.startsWith('#'))return;
    const i=s.indexOf('=');
    if(i<=0){invalid.push(`Dòng ${index+1}: thiếu dấu =`);return;}
    const source=s.slice(0,i).trim(),target=s.slice(i+1).trim();
    if(!source||!target){invalid.push(`Dòng ${index+1}: thuật ngữ nguồn hoặc đích bị rỗng`);return;}
    const key=source.toLocaleLowerCase();if(seen.has(key))duplicates.push(`Thuật ngữ nguồn bị khai báo trùng (không phân biệt hoa/thường): ${source}`);
    seen.add(key);out[source]=target;
  });
  return {terms:out,duplicates,invalid};
}
function parseProtectedTerms(){
  const explicit=($('protected-terms')?.value||'').split(/\r?\n/).map(x=>x.trim()).filter(x=>x&&!x.startsWith('#'));
  const fromCharacters=state.characters.flatMap(c=>[c.name,...String(c.aliases||'').split(/[;,，、]/)]).map(x=>String(x||'').trim()).filter(Boolean);
  // An explicit Termbase mapping is the sole approved exception to exact-name preservation.
  const mappedEntries=Object.entries(parseGlossary().terms);
  const mappedSources=new Set(mappedEntries.map(([source])=>source.normalize('NFC').toLocaleLowerCase()));
  const mappedTargets=new Set(mappedEntries.map(([,target])=>target.normalize('NFC').toLocaleLowerCase()));
  const unique=[];const seen=new Set();
  for(const term of [...explicit,...fromCharacters]){const key=term.normalize('NFC');if(mappedSources.has(key.toLocaleLowerCase())||mappedTargets.has(key.toLocaleLowerCase()))continue;if(!seen.has(key)){seen.add(key);unique.push(term);}}
  return unique.slice(0,300);
}
function getProjectKnowledge(){
  const glossary=parseGlossary();
  return {
    storyOverview:$('story-context')?.value.trim()||'',
    activeScene:$('scene-context')?.value.trim()||'',
    languageRules:$('context-notes')?.value.trim()||'',
    protectedTerms:parseProtectedTerms(),
    characters:state.characters.slice(0,80),
    relations:state.relations.slice(0,160),
    glossary:glossary.terms
  };
}
function buildKnowledgeText(){
  const k=getProjectKnowledge();
  const sections=[];
  if(k.storyOverview)sections.push(`TỔNG QUAN CỐT TRUYỆN / THẾ GIỚI (chỉ dùng làm ngữ cảnh, không được tự thêm sự kiện):\n${k.storyOverview}`);
  if(k.activeScene)sections.push(`BỐI CẢNH CẢNH / CHƯƠNG ĐANG DỊCH (chỉ dùng để hiểu hàm ý):\n${k.activeScene}`);
  if(k.languageRules)sections.push(`QUY TẮC NGÔN NGỮ / XƯNG HÔ:\n${k.languageRules}`);
  if(k.protectedTerms.length)sections.push(`TÊN RIÊNG / THUẬT NGỮ BẮT BUỘC GIỮ NGUYÊN CHÍNH TẢ:\n${k.protectedTerms.map(t=>`- ${t}`).join('\n')}\nChỉ bảo toàn những mục thực sự xuất hiện trong chuỗi nguồn; không tự chèn tên/thuật ngữ nếu nguồn không có.`);
  if(k.characters.length)sections.push(`HỒ SƠ NHÂN VẬT (chỉ áp dụng khi xác định được nhân vật trong dữ liệu):\n${k.characters.map(c=>`- ${c.name}${c.aliases?` (bí danh: ${c.aliases})`:''}; giới tính: ${c.gender||'chưa xác nhận'}; vai trò: ${c.role||'chưa xác định'}; tự xưng: ${c.selfPronoun||'chưa xác định'}; phong cách: ${c.speechStyle||'chưa xác định'}; dữ kiện: ${c.notes||'không có'}`).join('\n')}`);
  if(k.relations.length)sections.push(`QUY TẮC XƯNG HÔ THEO CẶP NGƯỜI NÓI → NGƯỜI NGHE:\n${k.relations.map(r=>`- ${r.speaker} → ${r.listener}: người nói tự xưng “${r.speakerAddress}”, gọi đối phương “${r.listenerAddress}”${r.note?`; ghi chú: ${r.note}`:''}`).join('\n')}`);
  const text=sections.join('\n\n');
  return text.length>12000?text.slice(0,12000)+'\n[Đã cắt phần tri thức vượt giới hạn 12.000 ký tự; hãy chia nhỏ hồ sơ nếu cần.]':text;
}
function classifyContentKind(fileName='',pathText='',text=''){
  const hay=`${fileName} ${pathText}`.toLowerCase();
  if(/dialog|message|conversation|talk|map\d*|common.?event|scenario/.test(hay))return 'lời thoại / hội thoại';
  if(/quest|mission|objective|task/.test(hay))return 'nhiệm vụ / mục tiêu';
  if(/item|weapon|armor|skill|ability|equipment/.test(hay))return 'vật phẩm / kỹ năng';
  if(/system|menu|button|ui|interface|option/.test(hay))return 'giao diện / hệ thống';
  if(/description|help|hint|tutorial|lore/.test(hay))return 'mô tả / hướng dẫn';
  if(/[\u3040-\u30ff\u3400-\u9fff]/.test(text))return 'văn bản tiếng Nhật (chưa phân loại)';
  return 'văn bản game (chưa phân loại)';
}
function systemPrompt(){
  const lang=$('source-language').value==='auto'?'English or Japanese (detect from each source string)':$('source-language').value;
  const mode=$('translation-mode')?.value||'faithful';
  const modeText=mode==='technical'?'Dịch ưu tiên độ chính xác chuyên ngành và đồng nhất khái niệm; không tự tạo thuật ngữ mới.':mode==='literary'?'Dịch tiếng Việt tự nhiên, có nhịp điệu và đúng giọng nhân vật; tuyệt đối không thay đổi sự kiện, hàm ý hoặc sắc thái nguyên tác.':'Dịch trung thành nguyên tác, bảo toàn đầy đủ nội dung, logic, hàm ý và sắc thái; không diễn giải vượt nguồn.';
  const knowledge=buildKnowledgeText()||'(Chưa có tri thức dự án được khai báo)';
  return `Bạn là biên dịch viên bản địa hóa trò chơi điện tử chuyên nghiệp, có năng lực biên tập tiếng Việt và thuật ngữ chuyên ngành. Ngôn ngữ nguồn: ${lang}. Ngôn ngữ đích: tiếng Việt.\n\nTHỨ TỰ ƯU TIÊN KHÔNG ĐƯỢC ĐẢO NGƯỢC:\n1. CHUẨN XÁC NGUYÊN TÁC: nguồn là căn cứ tối cao. Không thêm, không bớt, không tóm tắt, không thay đổi thông tin, chủ thể, đối tượng, quan hệ, hành động, thời gian, địa điểm, nguyên nhân-kết quả, phủ định, điều kiện, số lượng, đơn vị, xác suất hoặc mức độ chắc chắn.\n2. ĐẦY ĐỦ TỪNG MỤC: dịch từng ID độc lập; không bỏ câu ngắn, câu lặp, tiếng đệm có ý nghĩa, câu lựa chọn, thông báo, tên/mô tả vật phẩm hoặc dòng thoại. Không gộp/tách mục và không bỏ bất kỳ ID nào. Nếu không đủ dữ kiện để dịch chắc chắn, chọn cách diễn đạt trung tính sát nguồn, không tự suy diễn.\n3. TÊN RIÊNG / THUẬT NGỮ: giữ nguyên chính tả Protected Terms và tên nhân vật khi xuất hiện trong nguyên tác. Nếu một tên/thuật ngữ có mục nguồn tương ứng trong Termbase, áp dụng đúng ánh xạ Termbase (đây là ngoại lệ do người dùng chủ động khai báo). Nếu không có ánh xạ, không tự đổi tên, phiên âm, Việt hóa hoặc thay thuật ngữ kỹ thuật. Không tự thêm mục tên/thuật ngữ vào câu nếu nguồn không chứa.\n4. VĂN PHONG TỰ NHIÊN: không dịch máy móc từng từ. Hiểu nghĩa cả câu và quan hệ giữa các vế trước, sau đó diễn đạt bằng tiếng Việt đúng ngữ pháp, tự nhiên, mạch lạc; chỉ tái cấu trúc cú pháp, không tái cấu trúc sự kiện hoặc ý nghĩa.\n5. TÍNH NHẤT QUÁN: giữ thống nhất thuật ngữ, tên gọi, cách xưng hô, giọng nhân vật và quy ước của cùng dự án. Khi có xung đột, thứ tự ưu tiên là nguyên văn → Protected Terms/Termbase đã khai báo → dữ kiện nhân vật đã xác nhận → ghi chú bối cảnh.\n\nTRI THỨC DỰ ÁN CÓ CẤU TRÚC:\n${knowledge}\n\nCHẾ ĐỘ DỊCH: ${modeText}\n\nQUY TRÌNH TỰ KIỂM TRA TRƯỚC KHI TRẢ KẾT QUẢ (không trình bày suy luận):\n- Đối chiếu từng ý nghĩa trong câu nguồn: không mất ý, không phát sinh ý mới.\n- Đối chiếu tên riêng và thuật ngữ với danh sách bắt buộc.\n- Kiểm tra chủ thể, đối tượng, phủ định, câu hỏi, mệnh lệnh, điều kiện, số liệu và quan hệ logic.\n- Biên tập tiếng Việt lần cuối để câu tự nhiên, đúng ngữ pháp, không bám cấu trúc từ vựng một cách máy móc.\n- Kiểm tra đủ mọi ID và giữ nguyên placeholder trong đúng mục.\n\nQUY TẮC KỸ THUẬT:\n- Giữ nguyên tuyệt đối placeholder, biến, mã điều khiển và thẻ định dạng như \\N[1], \\V[2], %s, {player}, \${name}, <color>, [PLAYER]. Không xóa, đổi, dịch, nhân đôi hoặc chuyển sang mục khác.\n- Không biến câu hỏi thành câu khẳng định; không đổi mệnh lệnh thành đề nghị hoặc ngược lại nếu nguồn không thể hiện như vậy.\n- Với tiếng Nhật, không tự suy diễn chủ ngữ, giới tính, tuổi, thân phận, vai vế hoặc quan hệ. Nếu thiếu căn cứ, ưu tiên diễn đạt trung tính.\n- Dữ kiện bối cảnh chỉ giúp hiểu câu, không phải giấy phép bổ sung thông tin không có trong nguyên tác.\n- Không xuất chú giải, lời dẫn, nhận xét dịch thuật hoặc nội dung bên ngoài chuỗi nguồn.\n- Chỉ trả về JSON hợp lệ đúng cấu trúc yêu cầu; không Markdown hay lời dẫn.`;
}
function userPrompt(items,fileName,retry=''){
  const glossary=parseGlossary();
  const gl=Object.keys(glossary.terms).length?Object.entries(glossary.terms).sort((a,b)=>b[0].length-a[0].length).map(([a,b])=>`${a} => ${b}`).join('\n'):'(Chưa có)';
  const protectedTerms=parseProtectedTerms();
  const enriched=items.map(item=>({
    id:item.id,text:item.text,
    ...(item.kind?{content_kind:item.kind}:{}),
    ...(item.speaker?{speaker:item.speaker}:{}),
    ...(item.recipient?{recipient:item.recipient}:{}),
    ...(item.context?{local_context:item.context}:{}),
    protected_terms:protectedTerms.filter(term=>String(item.text).includes(term))
  }));
  const glossaryWarnings=[...glossary.duplicates,...glossary.invalid];
  return `TÊN TỆP: ${fileName}\nBẢNG THUẬT NGỮ NGUỒN → ĐÍCH (bắt buộc tuân thủ chính xác):\n${gl}\nTÊN RIÊNG / THUẬT NGỮ PHẢI GIỮ NGUYÊN:\n${protectedTerms.length?protectedTerms.join(' | '):'(Không khai báo)'}\n${glossaryWarnings.length?`CẢNH BÁO GLOSSARY CẦN NGƯỜI DÙNG SỬA:\n${glossaryWarnings.join('\n')}\n`:''}QUY TẮC DỮ LIỆU:\n- content_kind mô tả loại chuỗi; chọn văn phong phù hợp.\n- speaker/recipient là metadata do tệp nguồn cung cấp, không được tự suy đoán.\n- local_context là ghi chú gắn với dòng; dùng để hiểu hàm ý nhưng không được bổ sung dữ kiện ngoài nguyên văn.\n- protected_terms trong từng mục là danh sách tên/thuật ngữ xuất hiện trong nguồn và phải giữ nguyên cách viết.\n- Không in lại metadata vào translation.\n- Mỗi ID là một đơn vị nguồn riêng; không bỏ qua kể cả mục ngắn hoặc lặp.\n\nDịch từng mục trong mảng JSON sau sang tiếng Việt. Trả về duy nhất một mảng JSON gồm object có đúng hai trường id và translation. Giữ nguyên id; mỗi id xuất hiện đúng một lần; phải có đủ toàn bộ ID đầu vào. Dịch đầy đủ, không bỏ sót bất kỳ ý nghĩa nào. Giữ nguyên mọi placeholder và Protected Terms trong đúng mục. Tiếng Việt phải chuẩn ngữ pháp, tự nhiên, không dịch từng từ máy móc.\n\nDỮ LIỆU:\n${JSON.stringify(enriched)}\n${retry}`;
}
$('reviewer-load-models').addEventListener('click',async()=>{
  try{
    const config=getProviderConfig('reviewer-');$('reviewer-load-models').disabled=true;$('reviewer-load-models').textContent='Đang tải...';
    const data=await apiPost('/api/models',config);const models=data.models||[];
    if(!models.length)throw new Error('Không tìm thấy model reviewer khả dụng.');
    $('reviewer-model-options').innerHTML=models.map(m=>`<option value="${escapeHtml(m.id)}">${escapeHtml(m.label||m.id)}</option>`).join('');
    if(!models.some(m=>m.id===config.model))$('reviewer-model').value=models[0].id;
    $('reviewer-status').textContent=`Đã tải ${models.length} model reviewer.`;
  }catch(e){$('reviewer-status').textContent=e.message;log('Không tải được model reviewer: '+e.message,'error');}
  finally{$('reviewer-load-models').disabled=false;$('reviewer-load-models').textContent='Tải model';}
});
$('reviewer-test-ai').addEventListener('click',async()=>{
  try{
    const config=getReviewerConfig();$('reviewer-test-ai').disabled=true;$('reviewer-test-ai').textContent='Đang kiểm tra...';
    const result=await apiPost('/api/test',config);
    $('reviewer-status').textContent=`Kết nối reviewer thành công · ${config.provider} / ${config.model} · ${result.content||'READY'}`;
    log(`Kết nối reviewer thành công (${config.provider} / ${config.model}).`,'success');
  }catch(e){$('reviewer-status').textContent=e.message;log('Kiểm tra reviewer thất bại: '+e.message,'error');}
  finally{$('reviewer-test-ai').disabled=false;$('reviewer-test-ai').textContent='Kiểm tra reviewer';}
});
async function callModel(system,user,configOverride=null){const config=configOverride||getProviderConfig();return await apiPost('/api/translate',{...config,systemPrompt:system,userPrompt:user});}
function parseModelArray(content){let value=String(content).trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');const start=value.indexOf('['),end=value.lastIndexOf(']');if(start<0||end<start)throw new Error('AI không trả về mảng JSON hợp lệ.');const obj=JSON.parse(value.slice(start,end+1));if(!Array.isArray(obj))throw new Error('Đầu ra AI không phải mảng JSON.');return obj;}
function reviewerSystemPrompt(){
  return `Bạn là BIÊN TẬP VIÊN KIỂM ĐỊNH ĐỘC LẬP cho bản địa hóa game Anh/Nhật → Việt. Vai trò của bạn là kiểm tra bản dịch nháp, không phải dịch lại toàn bộ và không phải người phê duyệt cuối cùng.

CÁC TIÊU CHÍ BẮT BUỘC:
1. ĐỘ TRUNG THÀNH NGUYÊN TÁC: tìm ý bị bỏ, ý tự thêm, sai chủ thể/đối tượng, sai hành động, quan hệ, thời gian, nguyên nhân-kết quả, phủ định, điều kiện, con số, đơn vị hoặc mức độ chắc chắn.
2. TIẾNG VIỆT: phát hiện lỗi ngữ pháp, diễn đạt gượng, câu dịch máy móc, sai sắc thái hoặc không phù hợp loại nội dung.
3. THUẬT NGỮ / TÊN RIÊNG: kiểm tra Termbase và Protected Terms. Không tự đề xuất đổi tên riêng hoặc thuật ngữ đã khóa.
4. NHẤT QUÁN: kiểm tra xưng hô/giọng nhân vật dựa trên dữ kiện đã cung cấp; không suy đoán giới tính, vai vế hoặc quan hệ nếu thiếu căn cứ.
5. BẰNG CHỨNG: mọi issue phải kèm source_evidence là trích đoạn nguyên văn chính xác từ SOURCE (có thể để rỗng nếu lỗi là thông tin bị thêm không có trong nguồn) và translation_evidence là trích đoạn chính xác từ DRAFT. Không bịa trích dẫn. Nếu không đủ căn cứ, dùng UNCERTAIN thay vì kết luận sai.

QUY TẮC ĐÁNH GIÁ:
- PASS: không phát hiện lỗi cụ thể. PASS không có nghĩa là chứng minh bản dịch hoàn hảo.
- NEEDS_REVISION: có ít nhất một lỗi có thể chỉ ra bằng chứng.
- UNCERTAIN: nguyên tác mơ hồ hoặc thiếu dữ kiện để kết luận.
- Severity chỉ dùng critical, major, minor. Critical: thay đổi nghĩa nghiêm trọng/cốt truyện/biến; Major: sai nghĩa, thiếu/thêm thông tin, sai thuật ngữ/xưng hô quan trọng; Minor: lỗi ngữ pháp/văn phong nhỏ.
- suggested_translation chỉ là PHƯƠNG ÁN THAM KHẢO và chỉ được điền khi verdict là NEEDS_REVISION. Với PASS/UNCERTAIN, trường này phải để rỗng. Không tự ghi đè, không tự duyệt và không coi đề xuất là đáp án đúng tuyệt đối.
- Không tạo issue chỉ vì sở thích văn phong cá nhân khi bản dịch hiện tại đã đúng nghĩa và tự nhiên.
- Không suy diễn bối cảnh; khi nghi ngờ, đánh dấu UNCERTAIN.

TRẢ VỀ DUY NHẤT MỘT MẢNG JSON. Mỗi ID đầu vào phải xuất hiện đúng một lần, không thiếu/không thừa. Cấu trúc:
[{"id":"...","verdict":"PASS|NEEDS_REVISION|UNCERTAIN","issues":[{"code":"OMISSION|ADDITION|MISTRANSLATION|TERMINOLOGY|NAME_PRESERVATION|GRAMMAR|NATURALNESS|CONSISTENCY|OTHER","severity":"critical|major|minor","explanation":"Mô tả ngắn, cụ thể","source_evidence":"Trích chính xác từ nguồn hoặc chuỗi rỗng","translation_evidence":"Trích chính xác từ bản dịch"}],"suggested_translation":"Đề xuất đầy đủ hoặc chuỗi rỗng"}]
Không trả Markdown, lời dẫn hoặc nhận xét ngoài JSON.`;
}
function reviewerUserPrompt(items,translations,fileName,retry=''){
  const glossary=Object.entries(parseGlossary().terms).sort((a,b)=>b[0].length-a[0].length).map(([source,target])=>({source,approvedVietnamese:target}));
  const protectedTerms=parseProtectedTerms();
  const knowledge=buildKnowledgeText();
  const data=items.map(item=>({id:String(item.id),source:String(item.text||''),draft:String(translations[item.id]??''),content_kind:item.kind||'',speaker:item.speaker||'',recipient:item.recipient||'',local_context:item.context||'',protected_terms:protectedTerms.filter(term=>String(item.text||'').includes(term))}));
  return `TÊN TỆP: ${fileName}\nTERMBASE ĐÃ DUYỆT (nguồn → tiếng Việt):\n${JSON.stringify(glossary)}\nPROTECTED TERMS:\n${JSON.stringify(protectedTerms)}\nTRI THỨC DỰ ÁN (chỉ dùng để disambiguate, không cho phép thêm thông tin):\n${knowledge||'(Không có)'}\n\nHãy kiểm định từng cặp SOURCE và DRAFT. Không viết lại nếu không có lỗi cụ thể. Không bỏ bất kỳ ID nào.\nDỮ LIỆU:\n${JSON.stringify(data)}\n${retry}`;
}
function containsExactTerm(text,term){
  const source=String(text||''),needle=String(term||'');
  if(!needle)return false;
  if(!/[A-Za-z0-9]/.test(needle))return source.includes(needle);
  const escaped=needle.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  return new RegExp(`(^|[^A-Za-z0-9_])${escaped}(?=$|[^A-Za-z0-9_])`).test(source);
}
function validateReviewerSuggestion(source,suggestion){
  const failures=[];
  if($('protect-tokens')?.checked&&!sameTokens(source,suggestion))failures.push('PLACEHOLDER');
  const protectedTerms=parseProtectedTerms();
  for(const term of protectedTerms){
    const inSource=containsTerm(source,term),inSuggestion=containsExactTerm(suggestion,term);
    if(inSource&&!inSuggestion)failures.push(`PROTECTED_TERM_MISSING:${term}`);
    else if(!inSource&&inSuggestion)failures.push(`PROTECTED_TERM_ADDED:${term}`);
  }
  const glossary=parseGlossary().terms;
  for(const [from,to] of Object.entries(glossary))if(containsTerm(source,from)&&!containsExactTerm(suggestion,to))failures.push(`TERMBASE:${from}=>${to}`);
  return failures;
}
function reviewerUnavailable(items,config,error){
  const results=new Map();
  for(const item of items)results.set(String(item.id),{status:'unavailable',verdict:'UNAVAILABLE',issues:[],suggestedTranslation:'',reviewedTarget:'',provider:config?.provider||'',model:config?.model||'',error:String(error||'Reviewer không khả dụng'),reviewedAt:new Date().toISOString()});
  return results;
}
async function reviewTranslationBatch(items,translations,fileName,config){
  const results=new Map();if(!items.length)return {results,warnings:[]};
  const expected=new Set(items.map(item=>String(item.id)));let retry='',last='';
  for(let attempt=0;attempt<3;attempt++){
    await waitUntilResumed();
    try{
      const response=await callModel(reviewerSystemPrompt(),reviewerUserPrompt(items,translations,fileName,retry),config);
      const parsed=parseModelArray(response.content),output=new Map(),errors=[];
      for(const item of parsed){
        if(!item||item.id===undefined){errors.push('Reviewer trả về mục thiếu ID');continue;}
        const id=String(item.id);
        if(!expected.has(id)||output.has(id)){errors.push(`Reviewer trả ID ngoài phạm vi hoặc trùng: ${id}`);continue;}
        const verdict=String(item.verdict||'').toUpperCase();
        if(!['PASS','NEEDS_REVISION','REVISE','UNCERTAIN'].includes(verdict)){errors.push(`Reviewer có verdict không hợp lệ ở ID ${id}`);continue;}
        if(!Array.isArray(item.issues)){errors.push(`Danh sách issues bị thiếu hoặc không hợp lệ ở ID ${id}`);continue;}
        const source=String(items.find(x=>String(x.id)===id)?.text||''),target=String(translations[id]||'');
        if(item.issues.length>50)errors.push(`Reviewer trả quá nhiều issue ở ID ${id}; giới hạn 50 để tránh phản hồi bị cắt hoặc không kiểm soát.`);
        const issues=item.issues.slice(0,50).map(issue=>{
          if(!issue||typeof issue!=='object'||Array.isArray(issue)){errors.push(`Issue không phải object hợp lệ ở ID ${id}`);return {code:'OTHER',severity:'major',explanation:'Issue không hợp lệ.',sourceEvidence:'',translationEvidence:'',evidenceVerified:false};}
          const sourceEvidence=String(issue.source_evidence||''),translationEvidence=String(issue.translation_evidence||'');
          const evidenceVerified=(!sourceEvidence||source.includes(sourceEvidence))&&(!translationEvidence||target.includes(translationEvidence))&&(!!sourceEvidence||!!translationEvidence);
          if(!evidenceVerified)errors.push(`Issue ở ID ${id} không có bằng chứng trích dẫn hợp lệ từ SOURCE/DRAFT`);
          const severity=String(issue.severity||'').toLowerCase();
          if(!['critical','major','minor'].includes(severity))errors.push(`Severity không hợp lệ ở ID ${id}`);
          if(typeof issue.explanation!=='string'||!issue.explanation.trim())errors.push(`Issue thiếu giải thích ở ID ${id}`);
          const code=String(issue.code||'');
          if(!['OMISSION','ADDITION','MISTRANSLATION','TERMINOLOGY','NAME_PRESERVATION','GRAMMAR','NATURALNESS','CONSISTENCY','OTHER'].includes(code))errors.push(`Issue code không hợp lệ ở ID ${id}`);
          return {code:code||'OTHER',severity:severity||'major',explanation:String(issue.explanation||'Reviewer chưa nêu lý do cụ thể.').slice(0,1000),sourceEvidence,translationEvidence,evidenceVerified};
        });
        if((verdict==='PASS'&&issues.length)||(verdict==='NEEDS_REVISION'||verdict==='REVISE')&&!issues.length)errors.push(`Verdict và danh sách issues mâu thuẫn ở ID ${id}`);
        let suggested=typeof item.suggested_translation==='string'?item.suggested_translation.trim():'';
        if(verdict!=='NEEDS_REVISION'&&verdict!=='REVISE'&&suggested)errors.push(`Reviewer chỉ được đề xuất sửa khi verdict là NEEDS_REVISION (ID ${id})`);
        if(suggested){
          const suggestionFailures=validateReviewerSuggestion(source,suggested);
          if(suggestionFailures.length){
            suggested='';
            for(const failure of suggestionFailures){
              const code=failure==='PLACEHOLDER'?'SUGGESTION_PLACEHOLDER_MISMATCH':failure.startsWith('PROTECTED_TERM_')?'SUGGESTION_PROTECTED_TERM_MISMATCH':'SUGGESTION_TERMBASE_MISMATCH';
              issues.push({code,severity:'critical',explanation:`Đề xuất reviewer không đáp ứng quy tắc ${failure}; đề xuất đã bị loại bỏ.`,sourceEvidence:'',translationEvidence:'',evidenceVerified:false});
            }
          }
        }
        if(issues.length&&verdict==='PASS')errors.push(`Reviewer tự đánh dấu PASS nhưng lại có issue ở ID ${id}`);
        const status=verdict==='UNCERTAIN'?'uncertain':(verdict==='NEEDS_REVISION'||verdict==='REVISE'||issues.length)?'needs_review':'pass';
        output.set(id,{status,verdict:verdict==='REVISE'?'NEEDS_REVISION':verdict,issues,suggestedTranslation:suggested,reviewedTarget:target,provider:config.provider,model:config.model,error:'',reviewedAt:new Date().toISOString()});
      }
      const missing=[...expected].filter(id=>!output.has(id));if(missing.length)errors.push('Reviewer thiếu ID: '+missing.join(', '));
      if(!errors.length)return {results:output,warnings:[]};
      last=errors.join('; ');retry=`\nLỖI CẤU TRÚC LẦN ${attempt+1}: ${last}. Hãy trả lại toàn bộ mảng JSON đủ mỗi ID đúng một lần, đúng verdict và issues array.`;
    }catch(error){if(error.message==='GAVH_CANCELLED')throw error;last=error.message;retry=`\nLỖI LẦN ${attempt+1}: ${last}. Chỉ trả về mảng JSON hợp lệ, đủ toàn bộ ID.`;}
  }
  for(const [id,record] of reviewerUnavailable(items,config,last))results.set(id,record);
  return {results,warnings:[`AI Reviewer không hoàn tất kiểm định ${items.length} câu trong ${fileName}: ${last}. Bản dịch vẫn giữ nguyên và cần người biên tập kiểm tra.`]};
}
async function translateBatch(batch,fileName){const expected=new Set(batch.map(x=>x.id));const src=new Map(batch.map(x=>[x.id,x.text]));let retry='';let last='';for(let attempt=0;attempt<3;attempt++){await waitUntilResumed();try{const response=await callModel(systemPrompt(),userPrompt(batch,fileName,retry));const parsed=parseModelArray(response.content);const output={};const errors=[];for(const item of parsed){if(!item||item.id===undefined||typeof item.translation!=='string'){errors.push('Thiếu id/translation');continue;}if(!item.translation.trim()){errors.push(`Bản dịch rỗng ở mục ${item.id}`);continue;}const id=String(item.id);if(!expected.has(id)||Object.hasOwn(output,id)){errors.push(`ID ngoài dữ liệu hoặc trùng: ${id}`);continue;}if($('protect-tokens').checked&&!sameTokens(src.get(id),item.translation)){errors.push(`Placeholder thay đổi ở mục ${id}`);continue;}output[id]=item.translation;}const missing=[...expected].filter(id=>!Object.hasOwn(output,id));if(missing.length)errors.push('Thiếu ID: '+missing.join(', '));if(!errors.length)return {output,warnings:[]};last=errors.join('; ');retry=`\nLỖI CẦN SỬA Ở LẦN ${attempt+1}: ${last}. Hãy tạo lại toàn bộ mảng JSON, bảo toàn mọi ID, không để bản dịch rỗng, không bỏ mục nào và giữ nguyên placeholder. Mỗi ID đầu vào phải có đúng một object đầu ra.`;}catch(e){if(e.message==='GAVH_CANCELLED')throw e;last=e.message;retry=`\nLỖI LẦN ${attempt+1}: ${last}. Hãy trả về JSON hợp lệ duy nhất, đủ toàn bộ ID, không bỏ mục, không có translation rỗng.`;}}
  return {output:{},warnings:[`Không dịch được lô ${batch.length} mục: ${last}`]};}
function makeTranslationCacheKey(item,fileName=''){return JSON.stringify([getTranslationConfigSignature(),fileName,item.text]);}
async function makeTranslationMemoryKey(item){
  const glossary=parseGlossary().terms;
  const payload=[
    'gavh-tm-v1',state.projectId||state.sourceRoot||'default',state.engine,
    $('source-language')?.value||'auto',$('translation-mode')?.value||'faithful',
    String(item.text||'').normalize('NFC').trim(),item.kind||'',item.speaker||'',item.recipient||'',item.context||'',
    JSON.stringify(glossary),JSON.stringify(parseProtectedTerms()),$('context-notes')?.value.trim()||'', $('story-context')?.value.trim()||'', $('scene-context')?.value.trim()||'',
    JSON.stringify(state.characters),JSON.stringify(state.relations)
  ];
  const canonical=JSON.stringify(payload);
  if(globalThis.crypto?.subtle)return 'tm_'+await sha256Hex(canonical);
  // Exact canonical fallback avoids probabilistic hash collisions on insecure contexts.
  return 'tmraw_'+encodeURIComponent(canonical);
}
function makeReviewOccurrenceId(fileName,itemId,memoryKey){return `${fileName}::${itemId}::${memoryKey}`;}
function restoreReviewOccurrence(review){
  if(!review||!review.occurrenceId||!review.key)return false;
  const tm=state.translationMemory.get(review.key);
  if(tm){
    review.status=tm.status||review.status;
    if(tm.reviewer)review.reviewer=tm.reviewer;
    if(tm.status==='approved'&&tm.approvedTarget){
      review.target=tm.approvedTarget;
      if(review.outputTarget!==tm.approvedTarget)state.reviewDirtyFiles.add(review.fileName);
    }else if(tm.draftTarget)review.target=tm.draftTarget;
  }
  state.reviewItems.set(review.occurrenceId,review);
  if(review.cacheKey&&review.outputTarget)state.memory.set(review.cacheKey,review.outputTarget);
  return true;
}
function hasUnappliedApprovedEdits(){return state.reviewDirtyFiles.size>0;}
function reconcileTranslationMemoryRecord(record){
  if(!record||!record.key)return 0;
  let matched=0;
  for(const row of state.reviewItems.values()){
    if(row.key!==record.key)continue;
    matched++;
    if(record.status==='approved'&&record.approvedTarget){
      row.status='approved';row.target=record.approvedTarget;
      if(row.cacheKey)state.memory.set(row.cacheKey,record.approvedTarget);
      if(row.outputTarget!==record.approvedTarget)state.reviewDirtyFiles.add(row.fileName);
    }else if(record.status==='draft'){
      row.status='draft';row.target=record.draftTarget||record.target||'';
    }else if(record.status==='rejected'){
      row.status=record.approvedTarget?'approved':'rejected';
      row.target=record.approvedTarget||'';
    }
    if(record.reviewer)row.reviewer=record.reviewer;
    state.reviewItems.set(row.occurrenceId,row);
  }
  return matched;
}
async function loadProjectTranslationMemory(projectId){
  state.translationMemory.clear();
  try{
    if(typeof indexedDB!=='undefined'){
      const db=await openCheckpointDB();
      const records=await new Promise((resolve,reject)=>{const tx=db.transaction('translationMemory','readonly');const req=tx.objectStore('translationMemory').getAll();req.onsuccess=()=>resolve(req.result||[]);req.onerror=()=>reject(req.error||new Error('Không đọc được Translation Memory.'));});
      records.filter(r=>r&&r.projectId===projectId&&typeof r.key==='string').forEach(r=>state.translationMemory.set(r.key,r));
    }else{
      const records=JSON.parse(localStorage.getItem(`gavh_tm_${projectId}`)||'[]');
      records.filter(r=>r&&typeof r.key==='string').forEach(r=>state.translationMemory.set(r.key,r));
    }
    $('review-tm-count').textContent=String(state.translationMemory.size);
    log(`Đã nạp ${state.translationMemory.size} mục Translation Memory của dự án.`,'success');
  }catch(e){log('Không nạp được Translation Memory: '+e.message,'warn');}
}
async function persistTranslationMemoryRecord(record){
  const normalized={...record,projectId:state.projectId||record.projectId||'',updatedAt:new Date().toISOString()};
  const previous=state.translationMemory.get(normalized.key);
  state.translationMemory.set(normalized.key,normalized);
  try{
    if(typeof indexedDB!=='undefined'){
      const db=await openCheckpointDB();
      await new Promise((resolve,reject)=>{const tx=db.transaction('translationMemory','readwrite');tx.objectStore('translationMemory').put(normalized);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Không lưu được Translation Memory.'));tx.onabort=()=>reject(tx.error||new Error('Giao dịch Translation Memory bị hủy.'));});
    }else{
      const key=`gavh_tm_${normalized.projectId}`;const current=JSON.parse(localStorage.getItem(key)||'[]');const map=new Map(current.map(r=>[r.key,r]));map.set(normalized.key,normalized);localStorage.setItem(key,JSON.stringify([...map.values()]));
    }
    $('review-tm-count').textContent=String(state.translationMemory.size);
    return true;
  }catch(e){if(previous)state.translationMemory.set(normalized.key,previous);else state.translationMemory.delete(normalized.key);log('Không thể lưu Translation Memory: '+e.message,'error');return false;}
}
async function addReviewOccurrence(item,fileName,target,cacheKey,status='draft',findings=[],reviewer=null){
  const memoryKey=await makeTranslationMemoryKey(item),record=state.translationMemory.get(memoryKey);
  const occurrenceId=makeReviewOccurrenceId(fileName,item.id,memoryKey);
  const visibleTarget=(record?.draftTarget&&record.status==='draft')?record.draftTarget:target;
  const effectiveStatus=record?.draftTarget&&record.draftTarget!==record.approvedTarget?'draft':record?.approvedTarget?'approved':status;
  const reviewerRecord=reviewer||record?.reviewer||null;
  const row={occurrenceId,key:memoryKey,projectId:state.projectId||'',fileName,itemId:String(item.id),source:String(item.text||''),target:String(visibleTarget??''),outputTarget:String(target??''),cacheKey,status:effectiveStatus,kind:item.kind||'',speaker:item.speaker||'',recipient:item.recipient||'',context:item.context||'',provider:$('provider')?.value||'',model:$('model')?.value||'',findings:findings||[],reviewer:reviewerRecord,updatedAt:new Date().toISOString()};
  state.activeReviewItems.push(row);state.reviewItems.set(occurrenceId,row);
  return row;
}
async function translateItems(refs,fileName){
  const translated={},warnings=[],failedIds=[],pending=[],cacheKeys=new Map(),tmKeys=new Map(),sourceKinds=new Map();
  for(const r of refs){
    const cacheKey=makeTranslationCacheKey(r,fileName),tmKey=await makeTranslationMemoryKey(r);cacheKeys.set(r.id,cacheKey);tmKeys.set(r.id,tmKey);
    const record=state.translationMemory.get(tmKey);
    if(record?.approvedTarget&&(!$('protect-tokens').checked||sameTokens(r.text,record.approvedTarget))){translated[r.id]=record.approvedTarget;state.memory.set(cacheKey,record.approvedTarget);sourceKinds.set(r.id,'approved_tm');continue;}
    const cached=state.memory.get(cacheKey);
    if(cached!==undefined&&(!$('protect-tokens').checked||sameTokens(r.text,cached))){translated[r.id]=cached;sourceKinds.set(r.id,'session_cache');}
    else pending.push(r);
  }
  const maxItems=Number($('batch-size').value);let batches=[],current=[],chars=0;
  for(const item of pending){if(current.length&&(current.length>=maxItems||chars+item.text.length>3200)){batches.push(current);current=[];chars=0;}current.push(item);chars+=item.text.length;}if(current.length)batches.push(current);
  for(let i=0;i<batches.length;i++){
    await waitUntilResumed();const result=await translateBatch(batches[i],fileName);warnings.push(...result.warnings);
    for(const item of batches[i]){const value=result.output[item.id];if(value===undefined){translated[item.id]=item.text;failedIds.push(item.id);sourceKinds.set(item.id,'failed');}else{translated[item.id]=value;state.memory.set(cacheKeys.get(item.id),value);sourceKinds.set(item.id,'model');}}
    setProgress(state._currentProgress||0,`Đang dịch ${fileName} · lô ${i+1}/${batches.length}`);
  }
  const reviewerById=new Map();
  if($('reviewer-enabled')?.checked){
    const candidates=refs.filter(item=>translated[item.id]!==undefined&&!failedIds.includes(item.id)&&sourceKinds.get(item.id)!=='approved_tm');
    if(candidates.length){
      let reviewerConfig=null,configError='';
      try{reviewerConfig=getReviewerConfig();}catch(error){configError=error.message;}
      if(!reviewerConfig){
        for(const [id,record] of reviewerUnavailable(candidates,null,configError))reviewerById.set(id,record);
        warnings.push(`AI Reviewer chưa chạy cho ${candidates.length} câu trong ${fileName}: ${configError}. Bản dịch không bị thay đổi và cần biên tập thủ công.`);
      }else{
        const reviewerBatches=[];let group=[],groupChars=0;
        for(const item of candidates){const len=item.text.length+String(translated[item.id]||'').length;if(group.length&&(group.length>=Math.min(maxItems,8)||groupChars+len>5200)){reviewerBatches.push(group);group=[];groupChars=0;}group.push(item);groupChars+=len;}if(group.length)reviewerBatches.push(group);
        for(let i=0;i<reviewerBatches.length;i++){
          await waitUntilResumed();
          const result=await reviewTranslationBatch(reviewerBatches[i],translated,fileName,reviewerConfig);
          result.results.forEach((value,id)=>reviewerById.set(id,value));warnings.push(...result.warnings);
          setProgress(state._currentProgress||0,`AI Reviewer đang kiểm tra ${fileName} · lô ${i+1}/${reviewerBatches.length}`);
        }
      }
    }
  }
  for(const item of refs){
    const value=translated[item.id];if(value===undefined)continue;
    const findings=failedIds.includes(item.id)?[]:inspectTranslationQuality(item.text,value,item);
    for(const finding of findings){state.activeFindings.push({file:fileName,id:String(item.id),source:item.text,target:value,...finding});warnings.push(`QA ${finding.severity.toUpperCase()} · ${fileName} · ID ${item.id}: ${finding.message}`);}
    const status=failedIds.includes(item.id)?'failed':sourceKinds.get(item.id)==='approved_tm'?'approved':'draft';
    await addReviewOccurrence(item,fileName,value,cacheKeys.get(item.id),status,findings,reviewerById.get(String(item.id))||null);
  }
  return {translated,warnings,failedIds};
}
function numericTokens(text){
  return (String(text).match(/(?<![\p{L}\p{N}])[-+]?\d+(?:[.,]\d+)*(?:%|％)?/gu)||[]).map(token=>{
    const percent=/%|％$/.test(token);let value=token.replace(/[％%]$/,'').replace(/^\+/,'');
    if(value.includes('.')&&value.includes(',')){const last=Math.max(value.lastIndexOf('.'),value.lastIndexOf(','));const decimal=value[last];value=value.slice(0,last).replace(/[.,]/g,'')+'.'+value.slice(last+1);}
    else if(value.includes(',')){const parts=value.split(',');value=parts.at(-1).length===3?parts.join(''):parts.slice(0,-1).join('')+'.'+parts.at(-1);}
    else if((value.match(/\./g)||[]).length>1){const parts=value.split('.');value=parts.slice(0,-1).join('')+'.'+parts.at(-1);}
    const n=Number(value);return `${Number.isFinite(n)?n:value}${percent?'%':''}`;
  });
}
function hasNegation(text,language){
  const s=String(text);
  if(language==='Vietnamese')return /\b(?:không|chẳng|chưa|đừng|chả|không thể|chưa từng)\b/i.test(s);
  const japanese=/ではない|じゃない|ではありません|じゃありません|ませんでした|ません|なかった|ない|ぬ|ず/.test(s);
  const english=/\b(?:no|not|never|none|neither|nor|without|cannot|can't|don't|doesn't|didn't|isn't|aren't|wasn't|weren't|won't|wouldn't|shouldn't|mustn't)\b/i.test(s);
  if(language==='Japanese')return japanese;
  if(language==='English')return english;
  return japanese||english;
}
function containsTerm(text,term){
  const source=String(text||''),needle=String(term||'');
  if(!needle)return false;
  const hasLatin=/[A-Za-z0-9]/.test(needle);
  if(!hasLatin)return source.includes(needle);
  const escaped=needle.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  return new RegExp(`(^|[^A-Za-z0-9_])${escaped}(?=$|[^A-Za-z0-9_])`,'i').test(source);
}
function inspectTranslationQuality(source,target,item={}){
  const findings=[];const lang=$('source-language')?.value||'auto';
  const srcNums=numericTokens(source),dstNums=numericTokens(target);
  if(JSON.stringify(srcNums)!==JSON.stringify(dstNums))findings.push({code:'NUMERIC_MISMATCH',severity:'major',message:`Số liệu khác nguyên tác (nguồn: ${srcNums.join(', ')||'không có'}; đích: ${dstNums.join(', ')||'không có'}).`});
  const sourceNeg=hasNegation(source,lang==='auto'?'auto':lang),targetNeg=hasNegation(target,'Vietnamese');
  if(sourceNeg!==targetNeg)findings.push({code:'NEGATION_MISMATCH',severity:'major',message:'Có dấu hiệu thay đổi phủ định/khẳng định; cần đối chiếu ngữ cảnh gốc.'});
  const glossary=parseGlossary().terms;
  const termEntries=Object.entries(glossary).sort((a,b)=>b[0].length-a[0].length);
  for(const [term,preferred] of termEntries){
    if(containsTerm(source,term)&&!String(target).includes(preferred)){
      findings.push({code:'TERM_INCONSISTENCY',severity:'major',message:`Không tìm thấy thuật ngữ chuẩn “${preferred}” tương ứng với “${term}”; kiểm tra bản dịch hoặc cập nhật termbase nếu có biến thể hợp lệ.`});
    }
  }
  const protectedTerms=parseProtectedTerms();
  for(const term of protectedTerms){
    const inSource=String(source).includes(term),inTarget=String(target).includes(term);
    if(inSource&&!inTarget){
      findings.push({code:'PROTECTED_TERM_MISSING',severity:'major',message:`Tên riêng / thuật ngữ bắt buộc giữ nguyên “${term}” không còn nguyên dạng trong bản dịch.`});
    }else if(!inSource&&inTarget){
      findings.push({code:'PROTECTED_TERM_ADDED',severity:'major',message:`Bản dịch có thêm tên riêng / thuật ngữ “${term}” không xuất hiện trong câu nguồn; kiểm tra nguy cơ tự suy diễn.`});
    }
  }
  if(String(source).trim()===String(target).trim()&&/[A-Za-z\u3040-\u30ff\u3400-\u9fff]/.test(source))findings.push({code:'POSSIBLY_UNTRANSLATED',severity:'minor',message:'Bản dịch giống nguyên văn; kiểm tra xem đây có phải tên riêng/thuật ngữ được giữ nguyên hay bị bỏ dịch.'});
  if(String(source).length<=48&&String(target).length>Math.max(140,String(source).length*5))findings.push({code:'LENGTH_OUTLIER',severity:'minor',message:'Bản dịch dài bất thường so với nguồn; kiểm tra việc diễn giải hoặc thêm nội dung.'});
  if(item.kind==='lời thoại / hội thoại'&&!/[.!?。！？…]$/.test(String(target).trim())&&/[.!?。！？…]$/.test(String(source).trim()))findings.push({code:'PUNCTUATION_REVIEW',severity:'minor',message:'Dấu kết câu có thể chưa được bảo toàn; kiểm tra nhịp hội thoại.'});
  return findings;
}

function parseCsv(text,delimiter){
  const rows=[];let row=[],cell='',quoted=false,quoteClosed=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){
      if(c==='"'&&text[i+1]==='"'){cell+='"';i++;}
      else if(c==='"'){quoted=false;quoteClosed=true;}
      else cell+=c;
      continue;
    }
    if(quoteClosed){
      if(c===delimiter){row.push(cell);cell='';quoteClosed=false;continue;}
      if(c==='\n'){row.push(cell.replace(/\r$/,''));rows.push(row);row=[];cell='';quoteClosed=false;continue;}
      if(c==='\r'&&text[i+1]==='\n'){continue;}
      if(c===' '||c==='\t')continue;
      throw new Error(`CSV không hợp lệ: có ký tự nằm ngoài dấu ngoặc kép sau khi đóng trường (vị trí ${i+1}).`);
    }
    if(c==='"'){
      if(cell.length!==0)throw new Error(`CSV không hợp lệ: dấu ngoặc kép xuất hiện giữa trường không được trích dẫn (vị trí ${i+1}).`);
      quoted=true;continue;
    }
    if(c===delimiter){row.push(cell);cell='';}
    else if(c==='\n'){row.push(cell.replace(/\r$/,''));rows.push(row);row=[];cell='';}
    else cell+=c;
  }
  if(quoted)throw new Error('CSV không hợp lệ: trường có dấu ngoặc kép chưa được đóng.');
  if(cell.length||row.length||quoteClosed){row.push(cell.replace(/\r$/,''));rows.push(row);}
  return rows;
}
function encodeCsv(rows,delimiter){return rows.map(r=>r.map(v=>{const s=String(v??'');return /["\r\n]/.test(s)||s.includes(delimiter)?'"'+s.replace(/"/g,'""')+'"':s;}).join(delimiter)).join('\r\n');}
function chooseSourceColumn(headers,rows){const meta=new Set(['id','key','guid','uuid','asset','file','filename','locale','language','table','collection','comment','comments','notes','context','speaker','speaker_id','character','character_name','actor','recipient','target','target_id','scene','content_kind','type']);const choices=headers.map((h,i)=>({h:String(h).trim().toLowerCase(),i})).filter(x=>!meta.has(x.h)&&!x.h.endsWith('_id'));if(!choices.length)return Math.max(0,headers.length-1);const lang=$('source-language').value;let preferred=[];if(lang==='Japanese')preferred=choices.filter(x=>/japanese|日本語|(^|[_-])ja($|[_-])|\bjp\b/.test(x.h));else if(lang==='English')preferred=choices.filter(x=>/english|(^|[_-])en($|[_-])|en-us|en_gb/.test(x.h));if(preferred.length)return preferred[0].i;const probe=rows.slice(1,8).flat().join(' ');const jp=(probe.match(/[\u3040-\u30ff\u3400-\u9fff]/g)||[]).length;const en=(probe.match(/[A-Za-z]/g)||[]).length;return choices[jp>en?choices.length-1:0].i;}

async function processJson(text,file,engine){const clean=text.charCodeAt(0)===0xFEFF?text.slice(1):text;const data=JSON.parse(clean);const refs=[];walkJson(data,[],refs,engine.startsWith('RPG Maker MV/MZ'));const items=refs.map((r,i)=>({id:String(i),text:r.text,kind:classifyContentKind(file.rel,r.path.join('.'),r.text)}));const res=await translateItems(items,file.rel);refs.forEach((r,i)=>{const v=res.translated[String(i)];if(v!==undefined)setByPath(data,r.path,v);});const indentMatch=clean.match(/\r?\n([ \t]+)\S/);const indent=indentMatch?indentMatch[1]:2;const newline=clean.endsWith('\n')?'\n':'';return {text:(text.charCodeAt(0)===0xFEFF?'\uFEFF':'')+JSON.stringify(data,null,indent)+newline,count:refs.length,failed:(res.failedIds||[]).length,warnings:res.warnings};}
async function processText(text,file){const lines=text.split(/(?<=\n)/);const refs=[];const lineIndices=[];for(let i=0;i<lines.length;i++){const raw=lines[i];const body=raw.replace(/[\r\n]+$/,'');if(!body.trim()||/^\s*(#|;|\/\/)/.test(body))continue;if(isTranslatable(body)){refs.push({id:String(refs.length),text:body});lineIndices.push(i);}}const res=await translateItems(refs,file.rel);lineIndices.forEach((lineIndex,i)=>{const original=lines[lineIndex];const ending=original.match(/[\r\n]+$/)?.[0]||'';lines[lineIndex]=(res.translated[String(i)]??refs[i].text)+ending;});return {text:lines.join(''),count:refs.length,failed:(res.failedIds||[]).length,warnings:res.warnings};}
async function processCsv(text,file){const delimiter=file.ext==='.tsv'?'\t':',';const hasBom=text.charCodeAt(0)===0xFEFF;const rows=parseCsv(hasBom?text.slice(1):text,delimiter);if(!rows.length)return {text,count:0,failed:0,warnings:[]};const headers=rows[0].map(x=>String(x).trim().toLowerCase());const hasHeader=headers.some(h=>['text','dialogue','dialog','name','description','source','english','japanese','id','key','locale','language'].some(w=>h.includes(w)));const start=hasHeader?1:0;const sourceCol=hasHeader?chooseSourceColumn(rows[0],rows):null;let targetCol=sourceCol;let appendTarget=false;
  if(hasHeader&&$('preserve-source').checked){targetCol=rows[0].findIndex(h=>/^(vietnamese|vi|vi-vn|vietnamese \(vi\))$/i.test(h));if(targetCol<0){targetCol=rows[0].length;rows[0].push('Vietnamese');appendTarget=true;}for(let r=start;r<rows.length;r++)while(rows[r].length<=targetCol)rows[r].push('');}
  const refs=[],mapping=[];
  const findHeader=(patterns)=>hasHeader?headers.findIndex(h=>patterns.some(re=>re.test(h))):-1;
  const speakerCol=findHeader([/^speaker$/, /^character$/, /^character_name$/, /^actor$/, /^speaker_id$/]);
  const recipientCol=findHeader([/^recipient$/, /^target$/, /^target_character$/, /^listener$/]);
  const contextCol=findHeader([/^context$/, /^comment$/, /^comments$/, /^notes$/, /^scene_context$/]);
  const kindCol=findHeader([/^content_kind$/, /^type$/, /^string_type$/]);
  for(let r=start;r<rows.length;r++){
    if(hasHeader){const col=sourceCol;if(col===null||!isTranslatable(rows[r][col]??''))continue;
      const csvMeta={id:String(refs.length),text:rows[r][col],kind:(kindCol>=0&&rows[r][kindCol])||classifyContentKind(file.rel,'',rows[r][col]),speaker:speakerCol>=0?String(rows[r][speakerCol]||'').trim():'',recipient:recipientCol>=0?String(rows[r][recipientCol]||'').trim():'',context:contextCol>=0?String(rows[r][contextCol]||'').trim():''};
      const hasApproved=!!state.translationMemory.get(await makeTranslationMemoryKey(csvMeta))?.approvedTarget;
      if(targetCol!==sourceCol&&rows[r][targetCol]&&!hasApproved)continue;
      refs.push(csvMeta);mapping.push([r,targetCol]);
    }else{for(let c=0;c<rows[r].length;c++){if(isTranslatable(rows[r][c])){refs.push({id:String(refs.length),text:rows[r][c],kind:classifyContentKind(file.rel,'',rows[r][c])});mapping.push([r,c]);}}}
  }
  const res=await translateItems(refs,file.rel);mapping.forEach(([r,c],i)=>{if(res.translated[String(i)]!==undefined)rows[r][c]=res.translated[String(i)];});return {text:(hasBom?'\uFEFF':'')+encodeCsv(rows,delimiter),count:refs.length,failed:(res.failedIds||[]).length,warnings:res.warnings};}
async function processIni(text,file){const lines=text.split(/(?<=\n)/);const refs=[],maps=[];for(let i=0;i<lines.length;i++){const body=lines[i].replace(/[\r\n]+$/,'');if(!body.trim()||/^\s*[#;]/.test(body))continue;const m=body.match(/^(\s*[^=:]+\s*[=:]\s*)(.*?)(\s*)$/);if(!m)continue;let value=m[2];let quote='';if((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'"))){quote=value[0];value=value.slice(1,-1);}if(isTranslatable(value)){refs.push({id:String(refs.length),text:value});maps.push([i,m[1],m[3],quote]);}}
  const res=await translateItems(refs,file.rel);maps.forEach(([i,prefix,suffix,q],n)=>{const ending=lines[i].match(/[\r\n]+$/)?.[0]||'';lines[i]=prefix+q+(res.translated[String(n)]??refs[n].text)+q+suffix+ending;});return {text:lines.join(''),count:refs.length,failed:(res.failedIds||[]).length,warnings:res.warnings};}
async function processStrings(text,file){const lines=text.split(/(?<=\n)/),refs=[],maps=[];for(let i=0;i<lines.length;i++){const body=lines[i].replace(/[\r\n]+$/,'');const m=body.match(/^(\s*"(?:\\.|[^"\\])*"\s*=\s*)("(?:\\.|[^"\\])*")(\s*;\s*)$/);if(!m)continue;let value;try{value=JSON.parse(m[2]);}catch{continue;}if(isTranslatable(value)){refs.push({id:String(refs.length),text:value});maps.push([i,m[1],m[3]]);}}
  const res=await translateItems(refs,file.rel);maps.forEach(([i,prefix,suffix],n)=>{const end=lines[i].match(/[\r\n]+$/)?.[0]||'';lines[i]=prefix+JSON.stringify(res.translated[String(n)]??refs[n].text)+suffix+end;});return {text:lines.join(''),count:refs.length,failed:(res.failedIds||[]).length,warnings:res.warnings};}
function decodePoQuoted(value){
  const m=String(value).trim().match(/^"((?:\\.|[^"\\])*)"$/);
  if(!m)return null;
  try{return JSON.parse('"'+m[1]+'"');}catch{return null;}
}
function readPoField(lines,start,prefix){
  if(start<0)return {value:'',end:start};
  const first=lines[start].slice(prefix.length).trim();
  let value=decodePoQuoted(first);if(value===null)return {value:'',end:start};
  let end=start;
  for(let i=start+1;i<lines.length&&/^\s*"/.test(lines[i]);i++){
    const part=decodePoQuoted(lines[i].trim());if(part===null)break;value+=part;end=i;
  }
  return {value,end};
}
async function processPo(text,file){
  const blocks=text.split(/(\r?\n\s*\r?\n)/),refs=[],maps=[];let unprocessed=0;
  for(let b=0;b<blocks.length;b++){
    if(!blocks[b].trim())continue;
    const lines=blocks[b].split(/\r?\n/);
    const idIndex=lines.findIndex(l=>/^msgid\s+"/.test(l));
    if(idIndex<0)continue;
    // Plural entries stay intact until plural-form mapping is supported; count and report them explicitly.
    if(lines.some(l=>/^msgid_plural\s+"/.test(l))||lines.some(l=>/^msgstr\[/.test(l))){unprocessed++;continue;}
    const strIndex=lines.findIndex(l=>/^msgstr\s+"/.test(l));
    if(strIndex<0)continue;
    const source=readPoField(lines,idIndex,'msgid');
    const existing=readPoField(lines,strIndex,'msgstr');
    if(!$('skip-translated').checked||!existing.value){
      if(isTranslatable(source.value)){refs.push({id:String(refs.length),text:source.value});maps.push({block:b,start:strIndex,end:existing.end});}
    }
  }
  const res=await translateItems(refs,file.rel);
  maps.forEach((map,n)=>{
    const lines=blocks[map.block].split(/\r?\n/);
    const value=res.translated[String(n)]??refs[n].text;
    lines.splice(map.start,Math.max(1,map.end-map.start+1),'msgstr '+JSON.stringify(value));
    blocks[map.block]=lines.join(text.includes('\r\n')?'\r\n':'\n');
  });
  return {text:blocks.join(''),count:refs.length,failed:(res.failedIds||[]).length,unprocessed,warnings:[...res.warnings,...(unprocessed?[`Có ${unprocessed} mục PO số nhiều chưa dịch vì định dạng plural chưa được hỗ trợ; nguyên văn được giữ nguyên.`]:[])]};
}
async function processXml(text,file){const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.querySelector('parsererror'))throw new Error('XML không hợp lệ; file được giữ nguyên.');const refs=[],targets=[];const all=[...doc.getElementsByTagName('*')];all.forEach(el=>{const tag=el.tagName.split(':').pop().toLowerCase();if(SKIP_KEYS.has(tag))return;if(file.ext==='.resx'&&tag!=='value'&&tag!=='comment')return;for(const child of [...el.childNodes]){if(child.nodeType===Node.TEXT_NODE&&isTranslatable(child.nodeValue,tag)){refs.push({id:String(refs.length),text:child.nodeValue});targets.push({node:child});}}for(const attr of [...el.attributes]){if(!SKIP_KEYS.has(attr.name.toLowerCase())&&attr.name.toLowerCase()==='m_localized'&&isTranslatable(attr.value)){refs.push({id:String(refs.length),text:attr.value});targets.push({attr:el,attrName:attr.name});}}});const res=await translateItems(refs,file.rel);targets.forEach((t,i)=>{const v=res.translated[String(i)];if(v!==undefined){if(t.node)t.node.nodeValue=v;else t.attr.setAttribute(t.attrName,v);}});return {text:'<?xml version="1.0" encoding="UTF-8"?>\n'+new XMLSerializer().serializeToString(doc),count:refs.length,failed:(res.failedIds||[]).length,warnings:res.warnings};}
async function processUnityYaml(text,file){const refs=[],maps=[];const re=/^(\s*m_Localized:\s*)("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^\r\n#]+)(\s*(?:#.*)?)$/gm;let m;while((m=re.exec(text))!==null){let value=m[2].trim();if(value.startsWith('"')){try{value=JSON.parse(value);}catch{continue;}}else if(value.startsWith("'"))value=value.slice(1,-1);if(isTranslatable(value)){refs.push({id:String(refs.length),text:value});maps.push({start:m.index+ m[1].length,len:m[2].length,quoted:m[2][0]==='"',single:m[2][0]==="'"});}}
  const res=await translateItems(refs,file.rel);let output=text;for(let i=maps.length-1;i>=0;i--){const mp=maps[i],v=res.translated[String(i)]??refs[i].text;const rendered=mp.quoted?JSON.stringify(v):mp.single?`'${v.replace(/'/g,"''")}'`:v;output=output.slice(0,mp.start)+rendered+output.slice(mp.start+mp.len);}return {text:output,count:refs.length,failed:(res.failedIds||[]).length,warnings:res.warnings};}
async function validateProcessedFile(item,result){
  if(!result||typeof result.text!=='string')throw new Error('Bộ xử lý không tạo ra nội dung văn bản hợp lệ.');
  result.warnings=Array.isArray(result.warnings)?result.warnings:[];
  if(result.failed>0)result.warnings.push(`QA: ${result.failed} chuỗi chưa dịch được; nội dung nguồn của các chuỗi đó được giữ nguyên.`);
  const ext=item.ext;
  if(ext==='.json'){
    const clean=result.text.charCodeAt(0)===0xFEFF?result.text.slice(1):result.text;
    try{JSON.parse(clean);}catch(e){throw new Error(`QA JSON thất bại: ${e.message}`);}
  }else if(ext==='.xml'||ext==='.resx'){
    const doc=new DOMParser().parseFromString(result.text.replace(/^\uFEFF/,''),'application/xml');
    if(doc.querySelector('parsererror'))throw new Error('QA XML thất bại: tài liệu sau xử lý không hợp lệ.');
  }else if(ext==='.csv'||ext==='.tsv'){
    const rows=parseCsv(result.text,ext==='.tsv'?'\t':',');
    if(!rows.length)throw new Error('QA CSV thất bại: không còn dữ liệu.');
  }else if(ext==='.po'){
    const lines=result.text.split(/\r?\n/);
    for(let i=0;i<lines.length;i++)if(/^msgstr(?:\[\d+\])?\s+"/.test(lines[i])&&decodePoQuoted(lines[i].replace(/^msgstr(?:\[\d+\])?\s+/,''))===null)throw new Error(`QA PO thất bại tại dòng ${i+1}.`);
  }
  return result;
}
async function processFile(item){state.activeFindings=[];state.activeReviewItems=[];await waitUntilResumed();const text=await item.file.text();const ext=item.ext;let result;if(ext==='.json')result=await processJson(text,item,state.engine);else if(ext==='.csv'||ext==='.tsv')result=await processCsv(text,item);else if(ext==='.xml'||ext==='.resx')result=await processXml(text,item);else if(ext==='.po')result=await processPo(text,item);else if(ext==='.ini'||ext==='.cfg'||ext==='.properties')result=await processIni(text,item);else if(ext==='.strings')result=await processStrings(text,item);else if(ext==='.asset')result=await processUnityYaml(text,item);else result=await processText(text,item);result.findings=[...state.activeFindings];result.reviewItems=[...state.activeReviewItems];result.coverage={sourceSegments:Number(result.count||0),translatedSegments:Math.max(0,Number(result.count||0)-Number(result.failed||0)),retainedSourceSegments:Number(result.failed||0),unprocessedSegments:Number(result.unprocessed||0)};if(result.coverage.sourceSegments!==result.coverage.translatedSegments+result.coverage.retainedSourceSegments)throw new Error('Kiểm định độ bao phủ thất bại: số mục nguồn không khớp số mục đã dịch + mục giữ nguyên nguồn.');if(result.coverage.unprocessedSegments>0)result.warnings.push(`QA độ bao phủ: còn ${result.coverage.unprocessedSegments} mục nguồn chưa được xử lý do giới hạn định dạng; các mục này vẫn được giữ nguyên trong tệp.`);return await validateProcessedFile(item,result);}

async function runTranslation(){
  if(state.isRunning)return;
  const selected=state.candidates.filter(f=>state.selected.has(f.rel));
  if(!selected.length){alert('Chọn ít nhất một tệp để dịch.');return;}
  try{getProviderConfig();}catch(e){alert(e.message);return;}
  const activeConfigSignature=getTranslationConfigSignature();
  // Discard every incompatible output, not only selected files, so export cannot mix settings.
  for(const item of state.candidates){
    const meta=state.outputMeta.get(item.rel);
    if(state.output.has(item.rel)&&(!meta||meta.configSignature!==activeConfigSignature)){
      state.output.delete(item.rel);state.outputMeta.delete(item.rel);item.status='Cần dịch lại · cấu hình đã đổi';
    }
  }
  updateAggregateStats();
  const chosen=$('skip-completed').checked?selected.filter(f=>!state.output.has(f.rel)):selected;
  if(!chosen.length){log('Các tệp đã chọn đều có checkpoint hợp lệ với cấu hình hiện tại. Bỏ chọn “Bỏ qua tệp đã có checkpoint” nếu muốn dịch lại.','success');return;}
  state.isRunning=true;state.paused=false;state.cancelRequested=false;$('start-translation').disabled=true;$('export-zip').disabled=state.output.size===0;setBusyControls(true);updateRunControls();
  state.warnings=[...state.outputMeta.entries()].flatMap(([path,meta])=>(meta.warnings||[]).map(w=>`${path}: ${w}`));setProgress(0,'Đang chuẩn bị');log(`Bắt đầu dịch ${chosen.length} tệp bằng ${$('provider').value}. ${state.output.size} tệp đã có checkpoint sẽ được giữ nguyên.`);
  try{
    for(let i=0;i<chosen.length;i++){
      await waitUntilResumed();
      const item=chosen[i];setFileStatus(item.rel,'Đang dịch');log(`Đọc ${item.rel}`);
      try{
        state._currentProgress=(i/chosen.length)*100;
        const result=await processFile(item);
        await waitUntilResumed();
        state.output.set(item.rel,result.text);
        const meta={count:result.count,failed:result.failed,warnings:result.warnings,findings:result.findings||[],reviewItems:result.reviewItems||[],coverage:result.coverage||null,processedAt:new Date().toISOString(),configSignature:activeConfigSignature};
        state.outputMeta.set(item.rel,meta);
        await saveCheckpoint({id:`${state.projectId}|${item.rel}`,projectId:state.projectId,rel:item.rel,sourceSignature:item.signature,configSignature:activeConfigSignature,output:result.text,...meta});
        updateAggregateStats();setFileStatus(item.rel,`Đã lưu · ${result.count} chuỗi`,'done');
        state.warnings.push(...result.warnings.map(w=>`${item.rel}: ${w}`));
        log(`${item.rel}: ${result.count} chuỗi; ${result.failed} mục lỗi được giữ nguyên.`,'success');
        result.warnings.forEach(w=>log(w,'warn'));
      }catch(e){
        if(e.message==='GAVH_CANCELLED')break;
        setFileStatus(item.rel,'Lỗi · chưa xuất','error');state.warnings.push(`${item.rel}: ${e.message}`);log(`Lỗi ${item.rel}: ${e.message}`,'error');
      }
      setProgress((i+1)/chosen.length*100,`Đã xử lý ${i+1}/${chosen.length} tệp`);
    }
    if(state.cancelRequested)log('Đã dừng theo yêu cầu. Các tệp hoàn tất trước đó đã được lưu checkpoint.','warn');
    else log(`Hoàn tất: ${state.output.size} tệp sẵn sàng xuất, ${state.translatedStrings} chuỗi đã xử lý, ${state.failedStrings} mục không dịch được.`,'success');
  }catch(e){if(e.message==='GAVH_CANCELLED')log('Đã hủy. Checkpoint đã hoàn tất được giữ lại.','warn');else log('Lỗi tổng thể: '+e.message,'error');}
  finally{state.isRunning=false;state.paused=false;state.cancelRequested=false;setBusyControls(false);updateRunControls();renderFileList();renderReviewTable();$('start-translation').disabled=state.selected.size===0;updateAggregateStats();}
}
$('start-translation').addEventListener('click',runTranslation);


function crc32(bytes){let c=0xffffffff;for(let i=0;i<bytes.length;i++){c^=bytes[i];for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;}
function dosDateTime(date=new Date()){let year=Math.max(1980,date.getFullYear());return {time:(date.getHours()<<11)|(date.getMinutes()<<5)|Math.floor(date.getSeconds()/2),date:((year-1980)<<9)|((date.getMonth()+1)<<5)|date.getDate()};}
function concatBytes(parts){const total=parts.reduce((s,p)=>s+p.length,0),out=new Uint8Array(total);let offset=0;for(const p of parts){out.set(p,offset);offset+=p.length;}return out;}
function createZip(entries){const enc=new TextEncoder(),locals=[],centrals=[];let offset=0;const dt=dosDateTime();for(const entry of entries){const name=enc.encode(entry.name.replace(/\\/g,'/'));const data=typeof entry.data==='string'?enc.encode(entry.data):entry.data;const crc=crc32(data);const local=new Uint8Array(30);const lv=new DataView(local.buffer);lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,0x0800,true);lv.setUint16(8,0,true);lv.setUint16(10,dt.time,true);lv.setUint16(12,dt.date,true);lv.setUint32(14,crc,true);lv.setUint32(18,data.length,true);lv.setUint32(22,data.length,true);lv.setUint16(26,name.length,true);lv.setUint16(28,0,true);locals.push(local,name,data);
    const central=new Uint8Array(46);const cv=new DataView(central.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x0800,true);cv.setUint16(10,0,true);cv.setUint16(12,dt.time,true);cv.setUint16(14,dt.date,true);cv.setUint32(16,crc,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,name.length,true);cv.setUint16(30,0,true);cv.setUint16(32,0,true);cv.setUint16(34,0,true);cv.setUint16(36,0,true);cv.setUint32(38,0,true);cv.setUint32(42,offset,true);centrals.push(central,name);offset+=local.length+name.length+data.length;}
  const centralBytes=concatBytes(centrals);const end=new Uint8Array(22);const ev=new DataView(end.buffer);ev.setUint32(0,0x06054b50,true);ev.setUint16(4,0,true);ev.setUint16(6,0,true);ev.setUint16(8,entries.length,true);ev.setUint16(10,entries.length,true);ev.setUint32(12,centralBytes.length,true);ev.setUint32(16,offset,true);ev.setUint16(20,0,true);return new Blob([...locals,centralBytes,end],{type:'application/zip'});}
async function sha256Hex(value){
  const bytes=typeof value==='string'?new TextEncoder().encode(value):value;
  if(!globalThis.crypto?.subtle)throw new Error('Trình duyệt không hỗ trợ SHA-256; không thể tạo manifest xác thực.');
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return [...digest].map(x=>x.toString(16).padStart(2,'0')).join('');
}
$('export-zip').addEventListener('click',async()=>{
  if(!state.output.size)return;
  if(hasUnappliedApprovedEdits()){alert('Có bản dịch đã duyệt nhưng chưa áp dụng vào tệp đầu ra. Hãy vào Biên tập song ngữ và bấm “Áp dụng bản đã duyệt vào đầu ra” trước khi xuất ZIP.');return;}
  const pendingFormatSegments=[...state.outputMeta.values()].reduce((sum,meta)=>sum+Number(meta.coverage?.unprocessedSegments||0),0);
  if(pendingFormatSegments>0&&!window.confirm(`Có ${pendingFormatSegments} mục nguồn chưa được xử lý do giới hạn định dạng (ví dụ PO plural). Các mục này vẫn được giữ nguyên, không bị xóa, nhưng chưa được Việt hóa. Báo cáo sẽ ghi PARTIAL_TRANSLATION. Bạn có muốn tiếp tục xuất ZIP không?`))return;
  if(state.failedStrings>0&&!window.confirm(`Bản xuất hiện còn ${state.failedStrings} chuỗi chưa dịch được. Các chuỗi này sẽ giữ nguyên văn bản gốc và được liệt kê trong Quality Report. Tiếp tục xuất ZIP?`))return;
  const reviewFindings=[...state.outputMeta.values()].flatMap(meta=>meta.findings||[]).filter(f=>f.severity==='critical'||f.severity==='major');
  if(reviewFindings.length&&!window.confirm(`Quality Assurance phát hiện ${reviewFindings.length} cảnh báo ngữ nghĩa mức Major/Critical (ví dụ: số liệu, phủ định hoặc thuật ngữ). Đây chưa phải bản dịch được con người phê duyệt. Hãy xem _quality_report.json và biên tập trước khi dùng trong game. Bạn vẫn muốn xuất gói ở trạng thái NEEDS_EDITOR_REVIEW?`))return;
  const reviewerAttention=[...state.reviewItems.values()].filter(row=>['needs_review','uncertain','unavailable','stale'].includes(row.reviewer?.status));
  if(reviewerAttention.length&&!window.confirm(`AI Reviewer đánh dấu ${reviewerAttention.length} câu cần biên tập, chưa đủ căn cứ, chưa kiểm định được hoặc có kết quả cũ. Xem xét các nhận xét trong Biên tập song ngữ. Bạn vẫn muốn xuất ZIP ở trạng thái NEEDS_EDITOR_REVIEW?`))return;
  const btn=$('export-zip');btn.disabled=true;btn.textContent='Đang kiểm định & đóng gói...';
  try{
    const entries=[],manifest=[];
    for(const [path,text] of state.output){
      const safe=String(path).replace(/\\/g,'/').split('/').filter(part=>part&&part!=='.'&&part!=='..').join('/');
      if(!safe)continue;
      const outputHash=await sha256Hex(text);
      const meta=state.outputMeta.get(path)||{};
      entries.push({name:'GameVietHoa/'+safe,data:text});
      manifest.push({path:safe,sourceSignature:state.candidates.find(x=>x.rel===path)?.signature||null,outputSha256:outputHash,translatedStrings:Number(meta.coverage?.translatedSegments??Math.max(0,Number(meta.count||0)-Number(meta.failed||0))),failedStrings:Number(meta.failed||0),sourceSegments:Number(meta.coverage?.sourceSegments??meta.count??0),retainedSourceSegments:Number(meta.coverage?.retainedSourceSegments??meta.failed??0),unprocessedSegments:Number(meta.coverage?.unprocessedSegments??0)});
    }
    const totalUnprocessedSegments=[...state.outputMeta.values()].reduce((sum,meta)=>sum+Number(meta.coverage?.unprocessedSegments||0),0);
    const allFindings=[...state.outputMeta.entries()].flatMap(([path,meta])=>(meta.findings||[]).map(f=>({path,...f})));
    const reviewRows=[...state.reviewItems.values()],approvedReviewCount=reviewRows.filter(r=>r.status==='approved').length,pendingReviewCount=reviewRows.filter(r=>r.status==='draft').length;
    const rejectedReviewCount=reviewRows.filter(r=>r.status==='rejected').length,failedReviewCount=reviewRows.filter(r=>r.status==='failed').length;
    const allRowsApproved=reviewRows.length>0&&approvedReviewCount===reviewRows.length&&!hasUnappliedApprovedEdits();
    const reviewerRows=reviewRows.filter(row=>row.reviewer),reviewerIssues=reviewerRows.flatMap(row=>(row.reviewer.issues||[]).map(issue=>({file:row.fileName,id:row.itemId,source:row.source,draft:row.reviewer.reviewedTarget,...issue,reviewer:row.reviewer.provider+'/'+row.reviewer.model})));
    const reviewerStats={automaticEnabled:!!$('reviewer-enabled')?.checked,configuredProvider:$('reviewer-provider')?.value||null,configuredModel:$('reviewer-model')?.value||null,modelsUsed:[...new Set(reviewerRows.map(row=>`${row.reviewer.provider||'unknown'}/${row.reviewer.model||'unknown'}`))],totalRows:reviewerRows.length,passedRows:reviewerRows.filter(row=>row.reviewer.status==='pass').length,needsReviewRows:reviewerRows.filter(row=>row.reviewer.status==='needs_review').length,uncertainRows:reviewerRows.filter(row=>row.reviewer.status==='uncertain').length,unavailableRows:reviewerRows.filter(row=>row.reviewer.status==='unavailable').length,staleRows:reviewerRows.filter(row=>row.reviewer.status==='stale').length,issueCount:reviewerIssues.length,issues:reviewerIssues};
    const reviewerNeedsAttention=reviewerStats.needsReviewRows+reviewerStats.uncertainRows+reviewerStats.unavailableRows+reviewerStats.staleRows>0;
    const report={app:'Game AI Viet Hoa Portable Pro',version:'1.3.8',engine:state.engine,project:state.sourceRoot,generatedAt:new Date().toISOString(),provider:$('provider').value,model:$('model').value,sourceLanguage:$('source-language').value,translationMode:$('translation-mode').value,translatedStrings:state.translatedStrings,unchangedOrFailed:state.failedStrings,unprocessedSourceSegments:totalUnprocessedSegments,approvedTranslationRows:approvedReviewCount,pendingEditorReviewRows:pendingReviewCount,rejectedReviewRows:rejectedReviewCount,failedReviewRows:failedReviewCount,approvedEditsAwaitingApply:state.reviewDirtyFiles.size,semanticFindings:allFindings.length,majorOrCriticalFindings:allFindings.filter(f=>f.severity==='major'||f.severity==='critical').length,independentReviewer:reviewerStats,qaStatus:(state.failedStrings>0||totalUnprocessedSegments>0)?'PARTIAL_TRANSLATION':allFindings.some(f=>f.severity==='major'||f.severity==='critical')||reviewerNeedsAttention?'NEEDS_EDITOR_REVIEW':allRowsApproved?'USER_REVIEWED_BY_OPERATOR_NOT_FORMAL_CERTIFICATION':state.warnings.length?'PASS_WITH_WARNINGS':'STRUCTURE_PASS_NOT_HUMAN_APPROVED',translationPolicy:['Nguồn nguyên tác là căn cứ tối cao; không thêm/bớt/tóm tắt/suy diễn.','Mỗi ID nguồn phải có đúng một kết quả; mục lỗi giữ nguyên nguồn và được báo cáo.','Tiếng Việt phải tự nhiên, đúng ngữ pháp; không dịch máy móc từng từ.','Termbase phải thống nhất; Protected Terms và tên nhân vật giữ nguyên chính tả khi xuất hiện, không tự chèn khi nguồn không có.','AI Reviewer là lớp kiểm tra tham khảo; không tự sửa, không tự duyệt và không chứng minh bản dịch hoàn hảo.'],approvalMeaning:'User approval records an editorial decision; it is not a formal certification or proof of error-free translation.',warnings:state.warnings,findings:allFindings,files:[...state.output.keys()],fileStats:Object.fromEntries([...state.outputMeta].map(([path,meta])=>[path,{count:meta.count,failed:meta.failed,coverage:meta.coverage||null,warnings:meta.warnings,findings:meta.findings||[],reviewItems:(meta.reviewItems||[]).map(row=>({id:row.itemId,reviewer:row.reviewer||null})),processedAt:meta.processedAt}]))};
    entries.push({name:'GameVietHoa/_quality_report.json',data:JSON.stringify(report,null,2)});
    entries.push({name:'GameVietHoa/_manifest.sha256',data:manifest.map(x=>`${x.outputSha256}  ${x.path}`).join('\n')+'\n'});
    entries.push({name:'GameVietHoa/_manifest.json',data:JSON.stringify(manifest,null,2)});
    entries.push({name:'GameVietHoa/_glossary.txt',data:$('glossary').value});
    entries.push({name:'GameVietHoa/_protected_terms.txt',data:parseProtectedTerms().join('\n')+'\n'});
    entries.push({name:'GameVietHoa/_project_knowledge.json',data:JSON.stringify(getProjectKnowledge(),null,2)});
    entries.push({name:'GameVietHoa/_translation_memory.json',data:JSON.stringify({schemaVersion:1,projectId:state.projectId,exportedAt:new Date().toISOString(),records:[...state.translationMemory.values()]},null,2)});
    const blob=createZip(entries),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;
    const folder=($('output-folder').value.trim()||'GameVietHoa_Output').replace(/[^\w\-]+/g,'_');a.download=folder+'.zip';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    log(`Đã tạo ZIP ${a.download}: ${state.output.size} tệp, báo cáo QA và manifest SHA-256.`,'success');
  }catch(e){log('Không thể xuất ZIP: '+e.message,'error');alert('Xuất ZIP thất bại: '+e.message);}
  finally{btn.disabled=state.output.size===0;btn.textContent='↓ XUẤT ZIP VIỆT HÓA';}
});
$('clear-log').addEventListener('click',()=>{$('log-output').innerHTML='';});
function getVisibleReviewRows(){
  const query=$('review-search')?.value.trim().toLocaleLowerCase()||'';
  const status=$('review-status-filter')?.value||'all';
  const file=$('review-file-filter')?.value||'all';
  return [...state.reviewItems.values()].filter(row=>{
    if(status!=='all'&&row.status!==status)return false;
    if(file!=='all'&&row.fileName!==file)return false;
    if(query&&!`${row.fileName} ${row.itemId} ${row.source} ${row.target} ${row.speaker} ${row.recipient} ${row.context}`.toLocaleLowerCase().includes(query))return false;
    return true;
  }).sort((a,b)=>a.fileName.localeCompare(b.fileName)||a.itemId.localeCompare(b.itemId,undefined,{numeric:true}));
}
function renderReviewTable(){
  const body=$('review-table-body');if(!body)return;
  const all=[...state.reviewItems.values()];
  const approved=all.filter(r=>r.status==='approved').length,pending=all.filter(r=>r.status==='draft').length;
  const aiFlagged=all.filter(r=>r.reviewer&&(['needs_review','uncertain','unavailable','stale'].includes(r.reviewer.status)||((r.reviewer.issues||[]).some(issue=>issue.severity==='critical'||issue.severity==='major')))).length;
  $('review-stat-total').textContent=String(all.length);$('review-stat-approved').textContent=String(approved);$('review-stat-pending').textContent=String(pending);$('review-tm-count').textContent=String(state.translationMemory.size);if($('review-stat-ai-flagged'))$('review-stat-ai-flagged').textContent=String(aiFlagged);
  const fileSelect=$('review-file-filter');const selected=fileSelect.value;const names=[...new Set(all.map(r=>r.fileName))].sort();
  const optionHtml='<option value="all">Tất cả tệp</option>'+names.map(n=>`<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
  if(fileSelect.dataset.options!==optionHtml){fileSelect.innerHTML=optionHtml;fileSelect.dataset.options=optionHtml;fileSelect.value=names.includes(selected)?selected:'all';}
  const visible=getVisibleReviewRows();
  const pageSize=40,maxPage=Math.max(0,Math.ceil(visible.length/pageSize)-1);state.reviewPage=Math.min(state.reviewPage,maxPage);
  const start=state.reviewPage*pageSize,rows=visible.slice(start,start+pageSize);
  body.innerHTML=rows.length?rows.map(row=>{
    const index=[...state.reviewItems.keys()].indexOf(row.occurrenceId);
    const badge=row.status==='approved'?'review-approved':row.status==='failed'?'review-failed':row.status==='rejected'?'review-rejected':'review-draft';
    const findings=(row.findings||[]).map(f=>`${f.severity}: ${f.message}`).join(' | ');
    const reviewer=row.reviewer||null;
    const reviewerLabels={pass:'AI REVIEWER: PASS · không phát hiện lỗi cụ thể',needs_review:'AI REVIEWER: CẦN BIÊN TẬP',uncertain:'AI REVIEWER: CHƯA ĐỦ CĂN CỨ',unavailable:'AI REVIEWER: CHƯA KIỂM ĐỊNH / LỖI KẾT NỐI',stale:'AI REVIEWER: KẾT QUẢ CŨ · BẢN DỊCH ĐÃ SỬA'};
    const reviewerIssues=reviewer?(reviewer.issues||[]).map(issue=>[`${issue.severity} · ${issue.code}: ${issue.explanation}`,issue.sourceEvidence?`Nguồn: “${issue.sourceEvidence}”`:'',issue.translationEvidence?`Bản dịch: “${issue.translationEvidence}”`:'',issue.evidenceVerified?'Bằng chứng khớp nguyên văn':'BẰNG CHỨNG CHƯA XÁC MINH'].filter(Boolean).join(' · ')).join(' || '):'';
    const reviewerText=reviewer?`${reviewerLabels[reviewer.status]||'AI REVIEWER: '+reviewer.status}${reviewer.provider?` · ${reviewer.provider}/${reviewer.model}`:''}${reviewer.error?` · ${reviewer.error}`:''}`:'AI REVIEWER: Chưa chạy';
    const reviewerAction=reviewer?.suggestedTranslation&&reviewer.status!=='stale'?`<button class="btn btn-small btn-ghost" data-review-action="use-reviewer-suggestion" data-review-key="${escapeHtml(row.occurrenceId)}">Dùng đề xuất reviewer</button>`:'';
    return `<tr data-review-key="${escapeHtml(row.occurrenceId)}"><td><span class="review-status ${badge}">${escapeHtml(row.status==='approved'?'ĐÃ DUYỆT':row.status==='failed'?'LỖI':row.status==='rejected'?'TỪ CHỐI':'BẢN NHÁP')}</span><small class="review-meta">${escapeHtml(row.fileName)} · ID ${escapeHtml(row.itemId)}</small>${row.speaker||row.recipient?`<small class="review-meta">${escapeHtml(row.speaker||'?')} → ${escapeHtml(row.recipient||'?')}</small>`:''}</td><td><div class="review-source">${escapeHtml(row.source)}</div>${row.context?`<small class="review-context">${escapeHtml(row.context)}</small>`:''}${findings?`<small class="review-findings">QA tự động: ${escapeHtml(findings)}</small>`:''}<small class="review-findings">${escapeHtml(reviewerText)}</small>${reviewerIssues?`<small class="review-findings">Nhận xét AI: ${escapeHtml(reviewerIssues)}</small>`:''}</td><td><textarea class="review-target" data-review-target="${escapeHtml(row.occurrenceId)}" rows="3" spellcheck="true">${escapeHtml(row.target)}</textarea>${reviewerAction}</td><td><div class="review-actions"><button class="btn btn-small btn-ghost" data-review-action="save" data-review-key="${escapeHtml(row.occurrenceId)}">Lưu nháp</button><button class="btn btn-small btn-outline" data-review-action="approve" data-review-key="${escapeHtml(row.occurrenceId)}">Duyệt</button><button class="btn btn-small btn-ghost" data-review-action="reject" data-review-key="${escapeHtml(row.occurrenceId)}">Từ chối</button></div></td></tr>`;
  }).join(''):'<tr><td colspan="4" class="review-empty">Chưa có câu dịch để biên tập. Hãy quét và dịch game trước.</td></tr>';
  $('review-page-label').textContent=visible.length?`${start+1}–${Math.min(start+pageSize,visible.length)} / ${visible.length}`:'0 / 0';
  $('review-prev').disabled=state.reviewPage<=0;$('review-next').disabled=start+pageSize>=visible.length;
  $('review-approve-visible').disabled=!rows.some(r=>r.status!=='approved'&&r.status!=='failed');
  $('review-save-visible').disabled=!rows.length;
  $('review-apply-approved').disabled=state.reviewDirtyFiles.size===0;
  $('reviewer-review-visible').disabled=!rows.length;
  $('review-dirty-note').textContent=state.reviewDirtyFiles.size?`${state.reviewDirtyFiles.size} tệp có bản dịch đã duyệt cần áp dụng vào đầu ra.`:'Không có thay đổi chờ áp dụng.';
}
function getReviewTarget(row){const field=[...document.querySelectorAll('[data-review-target]')].find(el=>el.dataset.reviewTarget===row.occurrenceId);return field?field.value:row.target;}
function validateEditedTarget(row,target){
  if(!String(target).trim())throw new Error('Bản dịch không được để trống.');
  if($('protect-tokens').checked&&!sameTokens(row.source,target))throw new Error('Placeholder/biến không khớp nguyên tác. Không thể lưu bản sửa này.');
  return inspectTranslationQuality(row.source,target,{kind:row.kind,speaker:row.speaker,recipient:row.recipient,context:row.context});
}
async function saveReviewRow(row,target,status,refresh=true){
  const findings=validateEditedTarget(row,target);
  const previous=state.translationMemory.get(row.key)||{};
  const priorReviewer=previous.reviewer||row.reviewer||null;
  const nextReviewer=priorReviewer&&String(target)!==String(priorReviewer.reviewedTarget||'')?{...priorReviewer,status:'stale',error:'Bản dịch đã thay đổi sau lần reviewer kiểm tra; cần chạy reviewer lại.'}:priorReviewer;
  const record={...previous,key:row.key,projectId:state.projectId,source:row.source,target:String(target),draftTarget:status==='rejected'?'':String(target),approvedTarget:previous.approvedTarget||'',status,kind:row.kind,speaker:row.speaker,recipient:row.recipient,context:row.context,fileName:row.fileName,itemId:row.itemId,findings,reviewer:nextReviewer,updatedAt:new Date().toISOString()};
  if(status==='approved')record.approvedTarget=String(target);
  if(status==='rejected'){record.target=record.approvedTarget||'';record.draftTarget='';record.status=record.approvedTarget?'approved':'rejected';}
  const saved=await persistTranslationMemoryRecord(record);if(!saved)throw new Error('Không lưu được Translation Memory. Kiểm tra dung lượng/quyền lưu của trình duyệt.');
  for(const [occurrenceId,existing] of state.reviewItems){if(existing.key===row.key){existing.status=record.status;existing.target=record.status==='approved'?record.approvedTarget:record.draftTarget||record.target;existing.findings=findings;existing.reviewer=nextReviewer;existing.updatedAt=record.updatedAt;state.reviewItems.set(occurrenceId,existing);}}
  if(status==='approved'){
    for(const existing of state.reviewItems.values())if(existing.key===row.key){if(existing.cacheKey)state.memory.set(existing.cacheKey,record.approvedTarget);state.reviewDirtyFiles.add(existing.fileName);}
  }
  if(refresh)renderReviewTable();return record;
}
async function handleReviewAction(action,key){
  const row=state.reviewItems.get(key);if(!row)return;
  if(action==='use-reviewer-suggestion'){
    if(!row.reviewer?.suggestedTranslation)return;
    const field=[...document.querySelectorAll('[data-review-target]')].find(el=>el.dataset.reviewTarget===row.occurrenceId);
    if(field){field.value=row.reviewer.suggestedTranslation;field.focus();log('Đã chèn đề xuất AI Reviewer vào ô biên tập. Hãy đối chiếu nguyên tác rồi lưu nháp hoặc tự duyệt.','warn');}
    return;
  }
  const target=getReviewTarget(row);
  try{
    if(action==='save'){
      await saveReviewRow(row,target,'draft');log(`Đã lưu bản nháp: ${row.fileName} · ID ${row.itemId}. Bản nháp chưa tự động được tái sử dụng.`,'success');
    }else if(action==='approve'){
      const findings=validateEditedTarget(row,target),major=findings.filter(f=>f.severity==='major'||f.severity==='critical');
      const reviewerMajor=(row.reviewer?.issues||[]).filter(f=>f.severity==='major'||f.severity==='critical');
      const reviewerNeedsAttention=['needs_review','uncertain','unavailable','stale'].includes(row.reviewer?.status);
      if((major.length||reviewerMajor.length||reviewerNeedsAttention)&&!window.confirm(`Câu này còn cảnh báo QA: ${major.length} và AI Reviewer: ${reviewerMajor.length} lỗi Major/Critical; trạng thái reviewer: ${row.reviewer?.status||'chưa chạy'}. Duyệt chỉ xác nhận quyết định biên tập của bạn, không chứng minh bản dịch đúng tuyệt đối. Bạn đã đối chiếu nguyên tác và vẫn muốn duyệt?`))return;
      await saveReviewRow(row,target,'approved');log(`Đã duyệt câu và đưa vào Translation Memory: ${row.fileName} · ID ${row.itemId}.`,'success');
    }else if(action==='reject'){
      if(!window.confirm('Từ chối bản nháp này? Bản đã duyệt trước đó (nếu có) vẫn được giữ lại.'))return;
      await saveReviewRow(row,target,'rejected');log(`Đã từ chối bản nháp: ${row.fileName} · ID ${row.itemId}.`,'warn');
    }
  }catch(e){alert(e.message);log('Thao tác biên tập thất bại: '+e.message,'error');}
}
$('review-table-body')?.addEventListener('click',async event=>{const button=event.target.closest('[data-review-action]');if(!button)return;await handleReviewAction(button.dataset.reviewAction,button.dataset.reviewKey);});
['review-search','review-status-filter','review-file-filter'].forEach(id=>$(id)?.addEventListener(id==='review-search'?'input':'change',()=>{state.reviewPage=0;renderReviewTable();}));
$('review-prev')?.addEventListener('click',()=>{state.reviewPage=Math.max(0,state.reviewPage-1);renderReviewTable();});
$('review-next')?.addEventListener('click',()=>{state.reviewPage++;renderReviewTable();});
$('review-refresh')?.addEventListener('click',renderReviewTable);
$('reviewer-review-visible')?.addEventListener('click',async()=>{
  const pageRows=getVisibleReviewRows().slice(state.reviewPage*40,state.reviewPage*40+40).filter(row=>row.status!=='failed');
  if(!pageRows.length)return;
  if(state.isRunning){alert('Đang có tác vụ khác chạy.');return;}
  let config;
  try{config=getReviewerConfig();}catch(error){alert(error.message);return;}
  if(config.provider=== 'openrouter' && config.model==='openrouter/free' && pageRows.length>8 && !window.confirm(`Bạn sắp gửi ${pageRows.length} câu cho OpenRouter Free. Hệ thống chia thành nhiều lô; quota và tốc độ phụ thuộc provider. Tiếp tục?`))return;
  if(!window.confirm(`Gửi ${pageRows.length} cặp nguyên tác/bản dịch đang hiển thị tới AI Reviewer (${config.provider} / ${config.model})? Reviewer chỉ đưa nhận xét, không tự thay đổi hoặc duyệt bản dịch. Có thể phát sinh thêm quota/chi phí.`))return;
  state.isRunning=true;setBusyControls(true);$('reviewer-review-visible').disabled=true;
  try{
    const captured=[];
    for(const row of pageRows){
      const target=getReviewTarget(row);
      if(!String(target).trim())continue;
      if(String(target)!==String(row.target))await saveReviewRow(row,target,'draft',false);
      captured.push({row,source:row.source,target:String(target)});
    }
    const groups=[];let group=[],chars=0;
    for(const item of captured){const length=item.source.length+item.target.length;if(group.length&&(group.length>=8||chars+length>5200)){groups.push(group);group=[];chars=0;}group.push(item);chars+=length;}if(group.length)groups.push(group);
    let reviewed=0,flagged=0,unavailable=0;
    for(let g=0;g<groups.length;g++){
      await waitUntilResumed();const rows=groups[g];const refs=rows.map((item,index)=>({id:String(index),text:item.source,kind:item.row.kind,speaker:item.row.speaker,recipient:item.row.recipient,context:item.row.context}));
      const targets=Object.fromEntries(rows.map((item,index)=>[String(index),item.target]));
      const result=await reviewTranslationBatch(refs,targets,'Biên tập song ngữ · kiểm định thủ công',config);
      for(let i=0;i<rows.length;i++){
        const row=rows[i],reviewer=result.results.get(String(i));if(!reviewer)continue;
        const previous=state.translationMemory.get(row.key)||{key:row.key,projectId:state.projectId,source:row.source,target:row.target,draftTarget:row.status==='draft'?row.target:'',approvedTarget:row.status==='approved'?row.target:'',status:row.status,kind:row.kind,speaker:row.speaker,recipient:row.recipient,context:row.context};
        const saved=await persistTranslationMemoryRecord({...previous,reviewer});
        if(!saved)throw new Error(`Không lưu được kết quả reviewer cho ${row.fileName} · ID ${row.itemId}.`);
        row.reviewer=reviewer;state.reviewItems.set(row.occurrenceId,row);reviewed++;
        if(['needs_review','uncertain','stale'].includes(reviewer.status)||(reviewer.issues||[]).length)flagged++;
        if(reviewer.status==='unavailable')unavailable++;
      }
      setProgress((g+1)/groups.length*100,`AI Reviewer · lô ${g+1}/${groups.length}`);
    }
    renderReviewTable();log(`AI Reviewer đã xử lý ${reviewed} câu; ${flagged} câu cần xem lại; ${unavailable} câu không kiểm định được.`,'success');
  }catch(error){if(error.message==='GAVH_CANCELLED')log('Đã hủy kiểm định reviewer. Kết quả các lô trước đã lưu.','warn');else{alert(error.message);log('AI Reviewer thất bại: '+error.message,'error');}}
  finally{state.isRunning=false;state.paused=false;state.cancelRequested=false;setBusyControls(false);updateRunControls();renderReviewTable();}
});
$('review-save-visible')?.addEventListener('click',async()=>{
  const rows=getVisibleReviewRows().slice(state.reviewPage*40,state.reviewPage*40+40);
  try{const captured=rows.map(row=>({row,target:getReviewTarget(row)}));for(const item of captured)await saveReviewRow(item.row,item.target,'draft',false);renderReviewTable();log(`Đã lưu ${rows.length} bản nháp.`,'success');}catch(e){alert(e.message);}
});
$('review-approve-visible')?.addEventListener('click',async()=>{
  const rows=getVisibleReviewRows().slice(state.reviewPage*40,state.reviewPage*40+40).filter(r=>r.status!=='approved'&&r.status!=='failed');
  if(!rows.length)return;
  const captured=rows.map(row=>({row,target:getReviewTarget(row)}));
  let majorCount=0;try{for(const item of captured){majorCount+=validateEditedTarget(item.row,item.target).filter(f=>f.severity==='major'||f.severity==='critical').length;majorCount+=(item.row.reviewer?.issues||[]).filter(f=>f.severity==='major'||f.severity==='critical').length;}}catch(e){alert(e.message);return;}
  const reviewerAttention=rows.filter(r=>['needs_review','uncertain','unavailable','stale'].includes(r.reviewer?.status)).length;
  if(!window.confirm(`Duyệt ${rows.length} câu đang hiển thị? Có ${majorCount} cảnh báo Major/Critical và ${reviewerAttention} câu reviewer báo cần kiểm tra/không khả dụng. Hãy đối chiếu nguyên văn; thao tác duyệt không chứng minh bản dịch đúng tuyệt đối.`))return;
  try{for(const item of captured)await saveReviewRow(item.row,item.target,'approved',false);renderReviewTable();log(`Đã duyệt ${rows.length} câu đang hiển thị.`,'success');}catch(e){alert(e.message);}
});
async function reprocessApprovedFiles(){
  if(state.isRunning)throw new Error('Đang có tiến trình dịch khác.');
  const paths=[...state.reviewDirtyFiles];if(!paths.length)return;
  const items=paths.map(path=>state.candidates.find(c=>c.rel===path)).filter(Boolean);
  if(!items.length)throw new Error('Không tìm thấy tệp nguồn trong phiên quét hiện tại. Hãy quét lại thư mục game.');
  state.isRunning=true;setBusyControls(true);$('review-apply-approved').disabled=true;
  try{
    for(const item of items){
      state._currentProgress=0;const result=await processFile(item);const signature=getTranslationConfigSignature();
      const meta={count:result.count,failed:result.failed,warnings:result.warnings,findings:result.findings||[],reviewItems:result.reviewItems||[],coverage:result.coverage||null,processedAt:new Date().toISOString(),configSignature:signature};
      state.output.set(item.rel,result.text);state.outputMeta.set(item.rel,meta);
      await saveCheckpoint({id:`${state.projectId}|${item.rel}`,projectId:state.projectId,rel:item.rel,sourceSignature:item.signature,configSignature:signature,output:result.text,...meta});
      for(const review of result.reviewItems||[]){state.reviewItems.set(review.occurrenceId,review);if(review.cacheKey&&review.target)state.memory.set(review.cacheKey,review.target);}
      state.reviewDirtyFiles.delete(item.rel);log(`Đã áp dụng bản dịch đã duyệt vào ${item.rel}.`,'success');
    }
  }finally{state.isRunning=false;setBusyControls(false);updateAggregateStats();renderFileList();renderReviewTable();}
}
$('review-apply-approved')?.addEventListener('click',async()=>{try{await reprocessApprovedFiles();}catch(e){alert(e.message);log('Không thể áp dụng bản dịch: '+e.message,'error');}});
function downloadJsonFile(name,value){const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
$('review-export-memory')?.addEventListener('click',()=>downloadJsonFile('GameAI_TranslationMemory.json',{schemaVersion:1,projectId:state.projectId,exportedAt:new Date().toISOString(),records:[...state.translationMemory.values()]}));
$('review-import-memory')?.addEventListener('click',()=>$('review-import-memory-input').click());
$('review-import-memory-input')?.addEventListener('change',async event=>{
  const file=event.target.files?.[0];event.target.value='';if(!file)return;
  try{
    if(file.size>30*1024*1024)throw new Error('File Translation Memory vượt giới hạn 30 MB.');
    const data=JSON.parse(await file.text());if(data.schemaVersion!==1||!Array.isArray(data.records))throw new Error('Định dạng Translation Memory không hợp lệ.');
    if(data.projectId!==state.projectId)throw new Error('Translation Memory thuộc dự án khác; không nhập chéo dự án để tránh lẫn thuật ngữ/ngữ cảnh.');
    let imported=0,matchedRows=0;for(const rec of data.records){if(!rec||typeof rec.key!=='string'||typeof rec.source!=='string'||typeof rec.target!=='string')continue;if(rec.approvedTarget&&$('protect-tokens').checked&&!sameTokens(rec.source,rec.approvedTarget))continue;if(!['approved','draft','rejected'].includes(rec.status))continue;const saved=await persistTranslationMemoryRecord(rec);if(!saved)continue;imported++;matchedRows+=reconcileTranslationMemoryRecord(rec);}
    renderReviewTable();log(`Đã nhập ${imported} mục Translation Memory; đồng bộ ${matchedRows} câu đang có trong trình biên tập. Bản duyệt mới hơn cần được áp dụng trước khi xuất ZIP.`,'success');
  }catch(e){alert(e.message);log('Nhập Translation Memory thất bại: '+e.message,'error');}
});

function projectKnowledgePrefix(projectId=''){
  return projectId?`gavh_project_${encodeURIComponent(projectId)}_`:'gavh_';
}
function applyProjectKnowledge(prefix){
  $('glossary').value=localStorage.getItem(prefix+'glossary')||'';
  $('protected-terms').value=localStorage.getItem(prefix+'protected_terms')||'';
  $('context-notes').value=localStorage.getItem(prefix+'context')||'';
  $('story-context').value=localStorage.getItem(prefix+'story_context')||'';
  $('scene-context').value=localStorage.getItem(prefix+'scene_context')||'';
  const chars=JSON.parse(localStorage.getItem(prefix+'characters')||'[]');state.characters=Array.isArray(chars)?chars.filter(c=>c&&typeof c.name==='string'):[];
  const rels=JSON.parse(localStorage.getItem(prefix+'relations')||'[]');state.relations=Array.isArray(rels)?rels.filter(r=>r&&r.speaker&&r.listener&&r.speakerAddress&&r.listenerAddress):[];
}
function loadProjectKnowledge(projectId=''){
  try{
    const scoped=projectKnowledgePrefix(projectId);
    const hasScoped=!!projectId&&localStorage.getItem(scoped+'characters')!==null;
    applyProjectKnowledge(hasScoped?scoped:'gavh_');
    renderProjectKnowledge();
    if(projectId)$('glossary-status').textContent=hasScoped?'Đã nạp tri thức riêng của dự án này.':'Dự án mới: đang dùng cấu hình mặc định; lưu để tạo hồ sơ riêng.';
  }catch(e){state.characters=[];state.relations=[];log('Không thể nạp tri thức dự án: '+e.message,'warn');}
}
function saveProjectKnowledge(){
  try{
    const prefix=projectKnowledgePrefix(state.projectId);
    localStorage.setItem(prefix+'glossary',$('glossary').value);
    localStorage.setItem(prefix+'protected_terms',$('protected-terms').value);
    localStorage.setItem(prefix+'context',$('context-notes').value);
    localStorage.setItem(prefix+'story_context',$('story-context').value);
    localStorage.setItem(prefix+'scene_context',$('scene-context').value);
    localStorage.setItem(prefix+'characters',JSON.stringify(state.characters));
    localStorage.setItem(prefix+'relations',JSON.stringify(state.relations));
    $('glossary-status').textContent=state.projectId?'Đã lưu tri thức riêng cho dự án này trên máy. API key không được lưu.':'Đã lưu cấu hình tri thức mặc định trên máy. API key không được lưu.';
  }catch{$('glossary-status').textContent='Không thể lưu tri thức dự án trong trình duyệt này.';}
}
function renderProjectKnowledge(){
  const charList=$('character-list'),relList=$('relation-list');
  if(charList)charList.innerHTML=state.characters.length?state.characters.map((c,i)=>`<div class="knowledge-row"><div><b>${escapeHtml(c.name)}</b><small>${escapeHtml([c.aliases&&`Bí danh: ${c.aliases}`,c.gender&&`Giới tính: ${c.gender}`,c.role&&`Vai trò: ${c.role}`,c.selfPronoun&&`Tự xưng: ${c.selfPronoun}`,c.speechStyle&&`Giọng: ${c.speechStyle}`].filter(Boolean).join(' · '))}</small><small>${escapeHtml(c.notes||'')}</small></div><button class="btn btn-small btn-ghost remove-character" data-index="${i}" type="button">Xóa</button></div>`).join(''):'<div class="knowledge-empty">Chưa có hồ sơ nhân vật.</div>';
  if(relList)relList.innerHTML=state.relations.length?state.relations.map((r,i)=>`<div class="knowledge-row"><div><b>${escapeHtml(r.speaker)} → ${escapeHtml(r.listener)}</b><small>${escapeHtml(r.speakerAddress)} / ${escapeHtml(r.listenerAddress)}${r.note?` · ${escapeHtml(r.note)}`:''}</small></div><button class="btn btn-small btn-ghost remove-relation" data-index="${i}" type="button">Xóa</button></div>`).join(''):'<div class="knowledge-empty">Chưa có quy tắc xưng hô theo cặp.</div>';
  document.querySelectorAll('.remove-character').forEach(btn=>btn.addEventListener('click',()=>{const i=Number(btn.dataset.index);const removed=state.characters[i]?.name;state.characters.splice(i,1);state.relations=state.relations.filter(r=>r.speaker!==removed&&r.listener!==removed);renderProjectKnowledge();saveProjectKnowledge();discardIncompatibleInMemoryOutputs();}));
  document.querySelectorAll('.remove-relation').forEach(btn=>btn.addEventListener('click',()=>{state.relations.splice(Number(btn.dataset.index),1);renderProjectKnowledge();saveProjectKnowledge();discardIncompatibleInMemoryOutputs();}));
}
function addCharacter(){
  const name=$('character-name').value.trim();if(!name){alert('Hãy nhập tên nhân vật.');return;}
  if(state.characters.some(c=>c.name.toLocaleLowerCase()===name.toLocaleLowerCase())){alert('Tên nhân vật đã tồn tại.');return;}
  state.characters.push({name,aliases:$('character-aliases').value.trim(),gender:$('character-gender').value.trim(),role:$('character-role').value.trim(),selfPronoun:$('character-self').value.trim(),speechStyle:$('character-style').value.trim(),notes:$('character-notes').value.trim()});
  ['character-name','character-aliases','character-gender','character-role','character-self','character-style','character-notes'].forEach(id=>$(id).value='');renderProjectKnowledge();saveProjectKnowledge();discardIncompatibleInMemoryOutputs();
}
function addRelation(){
  const speaker=$('relation-speaker').value.trim(),listener=$('relation-listener').value.trim(),speakerAddress=$('relation-self').value.trim(),listenerAddress=$('relation-target').value.trim();
  if(!speaker||!listener||!speakerAddress||!listenerAddress){alert('Hãy nhập người nói, người nghe và cả hai cách xưng hô.');return;}
  const speakerProfile=state.characters.find(c=>c.name.toLocaleLowerCase()===speaker.toLocaleLowerCase());
  const listenerProfile=state.characters.find(c=>c.name.toLocaleLowerCase()===listener.toLocaleLowerCase());
  if(!speakerProfile||!listenerProfile){alert('Người nói và người nghe phải được tạo trong Hồ sơ nhân vật trước.');return;}
  if(speakerProfile.name===listenerProfile.name){alert('Người nói và người nghe phải là hai nhân vật khác nhau.');return;}
  if(state.relations.some(r=>r.speaker===speakerProfile.name&&r.listener===listenerProfile.name)){alert('Quy tắc cho cặp nhân vật này đã tồn tại.');return;}
  state.relations.push({speaker:speakerProfile.name,listener:listenerProfile.name,speakerAddress,listenerAddress,note:$('relation-note').value.trim()});
  ['relation-speaker','relation-listener','relation-self','relation-target','relation-note'].forEach(id=>$(id).value='');renderProjectKnowledge();saveProjectKnowledge();discardIncompatibleInMemoryOutputs();
}
$('add-character').addEventListener('click',addCharacter);
$('add-relation').addEventListener('click',addRelation);
$('load-sample-glossary').addEventListener('click',()=>{$('glossary').value='Potion = Bình thuốc\nGuild = Công hội\nQuest = Nhiệm vụ\nSkill = Kỹ năng\nDungeon = Hầm ngục\n\n# Mỗi dòng: thuật ngữ nguồn = thuật ngữ tiếng Việt';$('context-notes').value='Giữ nguyên tên riêng theo bảng thuật ngữ. Xưng hô theo quan hệ nhân vật; không tự suy diễn tuổi tác, giới tính hoặc thân phận khi thiếu dữ kiện.';$('story-context').value='Mô tả ngắn thế giới, bối cảnh lịch sử, phe phái và các sự kiện đã xác nhận của game.';$('scene-context').value='Mô tả riêng cảnh/chương hiện đang dịch. Chỉ điền dữ kiện đã biết; tránh đưa kết luận suy đoán.';saveProjectKnowledge();discardIncompatibleInMemoryOutputs();});
loadProjectKnowledge('');
renderReviewTable();
$('save-glossary').addEventListener('click',()=>{const parsed=parseGlossary();const problems=[...parsed.duplicates,...parsed.invalid];if(problems.length){$('glossary-status').textContent=`Glossary có ${problems.length} cảnh báo: ${problems.slice(0,2).join('; ')}`;return;}saveProjectKnowledge();});
['provider','model','temperature','source-language','translation-mode','protect-tokens','preserve-source','skip-translated','batch-size'].forEach(id=>$(id).addEventListener('change',discardIncompatibleInMemoryOutputs));
['glossary','protected-terms','context-notes','story-context','scene-context'].forEach(id=>$(id).addEventListener('input',discardIncompatibleInMemoryOutputs));
log('Local workspace 1.3.8 sẵn sàng · AI Reviewer độc lập khả dụng. Đã bật Context Intelligence, Bilingual Editor, Translation Memory có duyệt và chốt chặn xuất bản.');

// Test hooks are inert in production unless a developer harness reads them.
if(typeof globalThis!=='undefined')globalThis.__GAVH_TEST__={sameTokens,isTranslatable,detectEngine,getProjectFingerprint,getFileSignature,makeTranslationCacheKey,makeTranslationMemoryKey,makeReviewOccurrenceId,getTranslationConfigSignature,translateItems,parseCsv,encodeCsv,validateProcessedFile,parseGlossary,parseProtectedTerms,containsTerm,getProjectKnowledge,buildKnowledgeText,classifyContentKind,numericTokens,hasNegation,inspectTranslationQuality,systemPrompt,userPrompt,loadProjectKnowledge,saveProjectKnowledge,projectKnowledgePrefix,loadProjectTranslationMemory,persistTranslationMemoryRecord,renderReviewTable,saveReviewRow,reprocessApprovedFiles};
