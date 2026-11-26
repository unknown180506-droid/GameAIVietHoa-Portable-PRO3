'use strict';
const fs = require('fs');
const vm = require('vm');
const { webcrypto } = require('crypto');
const nodeAssert = require('assert');
let assertionCount = 0;
function assert(...args) { assertionCount++; return nodeAssert(...args); }
for (const name of ['equal','notEqual','deepEqual','rejects']) {
  assert[name] = (...args) => { assertionCount++; return nodeAssert[name](...args); };
}
const app = fs.readFileSync(require('path').join(__dirname, '..', 'www', 'app.js'), 'utf8');
const html = fs.readFileSync(require('path').join(__dirname, '..', 'www', 'index.html'), 'utf8');
const server = fs.readFileSync(require('path').join(__dirname, '..', 'server.ps1'), 'utf8');
function element(id='') {
  return { id, value: ({provider:'gemini',model:'gemini-3.5-flash-lite','reviewer-provider':'ollama','reviewer-model':'qwen2.5:7b','source-language':'auto','batch-size':'8','temperature':'0.2','translation-mode':'faithful'}[id] || ''),
    hidden:false,disabled:false,checked:false,textContent:'',innerHTML:'',style:{},dataset:{},scrollTop:0,scrollHeight:0,
    className:'',classList:{toggle(){},add(){},remove(){}},addEventListener(){},appendChild(){},after(){},setAttribute(){},querySelectorAll(){return [];} };
}
const els = new Map();
const document = {
  getElementById(id){ if(!els.has(id)) els.set(id,element(id)); return els.get(id); },
  querySelectorAll(){ return []; },
  createElement(tag){ return element(tag); }
};
const context = {
  document, window:{confirm(){return true;}}, localStorage:{_data:new Map(),getItem(k){return this._data.has(k)?this._data.get(k):null;},setItem(k,v){this._data.set(k,String(v));}},
  console, Date, Math, Set, Map, Object, Array, String, Number, RegExp, JSON, Promise,
  TextEncoder, TextDecoder, Blob, URL, crypto:webcrypto, fetch:async()=>{throw new Error('fetch should not be called in smoke tests');},
  Node:{TEXT_NODE:3}, DOMParser:class{}, XMLSerializer:class{},
  setTimeout, clearTimeout
};
vm.createContext(context);
vm.runInContext(app + `\n globalThis.__gavh = {isTranslatable,sameTokens,detectEngine,getProjectFingerprint,readPoField,processPo,processJson,processCsv,getFileSignature,makeTranslationCacheKey,makeTranslationMemoryKey,getTranslationConfigSignature,translateItems,parseCsv,validateProcessedFile,state,parseGlossary,parseProtectedTerms,containsTerm,getProjectKnowledge,buildKnowledgeText,classifyContentKind,numericTokens,hasNegation,inspectTranslationQuality,systemPrompt,userPrompt,loadProjectKnowledge,saveProjectKnowledge,projectKnowledgePrefix,loadProjectTranslationMemory,persistTranslationMemoryRecord,saveReviewRow,renderReviewTable,restoreReviewOccurrence,hasUnappliedApprovedEdits,reconcileTranslationMemoryRecord,reviewerSystemPrompt,reviewerUserPrompt,reviewTranslationBatch,getReviewerConfig};`, context);
const api = context.__gavh;
const htmlIds=[...html.matchAll(/\bid=\"([^\"]+)\"/g)].map(m=>m[1]);
const idSet=new Set(htmlIds);
assert.equal(idSet.size,htmlIds.length,'HTML must not contain duplicate IDs');
assert(html.includes('data-view=\"review\"')&&html.includes('id=\"review-table-body\"'),'1.3.4 bilingual editor view must be present');
assert(html.includes('id=\"review-import-memory-input\"')&&html.includes('id=\"review-apply-approved\"'),'1.3.4 Translation Memory backup and apply controls must exist');
assert(app.includes('approvedTarget')&&app.includes('translationMemory'),'persistent approved-only Translation Memory must be implemented');
assert(html.includes('id="reviewer-enabled"')&&html.includes('id="reviewer-review-visible"'),'1.3.8 independent reviewer controls must be present');
assert(app.includes('reviewerSystemPrompt')&&app.includes('reviewTranslationBatch')&&app.includes('reviewerUnavailable'),'independent reviewer must have a separate prompt, validator and explicit failure state');
assert(app.includes('database')===false || app.includes('translationMemory'),'sanity check for memory store');
const referencedIds=[...app.matchAll(/\$\('([^']+)'\)/g)].map(m=>m[1]);
const missingIds=[...new Set(referencedIds.filter(id=>!idSet.has(id)))];
assert.deepEqual(missingIds,[],'all static app.js element references must exist in index.html');
assert(server.includes('gemini-3.8-flash') && server.includes('gemini-3.1-flash-lite') && server.includes('gemini-3.5-flash-lite'),'Gemini free whitelist should contain verified current text models');
assert(!server.includes("'gemini-3.5-flash',"),'Do not whitelist a model absent from the current published text model catalog');
assert(server.includes("$Model -ne 'openrouter/free'") && server.includes("EndsWith(':free'"),'OpenRouter paid model IDs must be blocked from free provider');
assert(server.includes("https://api.x.ai/v1/responses"),'Grok must use the current Responses API endpoint');
assert(server.includes("https://api.openai.com/v1/responses"),'OpenAI GPT-6.2 must use Responses API');
assert(server.includes('store = $false') && server.includes("$Payload.reasoning = @{ effort = 'high' }"),'OpenAI requests should disable storage and set high reasoning for GPT-6');
assert(server.includes("'openai' {") && server.includes("$Data.output | ForEach-Object"),'OpenAI Responses output must be parsed from output_text blocks');
assert(server.includes('store = $false') && server.includes("reasoning = @{ effort = 'high' }"),'Grok requests should disable storage and use high reasoning');
assert(server.includes('max_output_tokens = 8192') && server.includes('900000'),'Grok needs an output cap and long-request timeout');
assert(server.includes('Claude Sonnet 5.5 API no longer accepts sampling parameters') && !server.includes('max_tokens = 8192; temperature = $Temperature; system = $SystemPrompt'),'Anthropic request must omit temperature');
assert(app.includes("model:'claude-sonnet-5-5'") && html.includes('claude-sonnet-5-5'),'Claude default should use the active Sonnet 5.5 model ID');
assert.equal(api.isTranslatable('A mysterious door opens.'), true);
assert.equal(api.isTranslatable('https://example.com'), false);
assert.equal(api.isTranslatable('12345'), false);
// 1.3.3 structured project knowledge and heuristic semantic QA.
els.get('glossary').value='Potion = Bình thuốc\nPOTION = Dược phẩm';
const glossaryCheck=api.parseGlossary();
assert.equal(glossaryCheck.duplicates.length,1,'glossary duplicates should be detected case-insensitively');
els.get('glossary').value='Potion = Bình thuốc';
els.get('story-context').value='Thế giới giả tưởng, hội pháp sư và vương quốc phía Bắc.';
els.get('scene-context').value='Olivia vừa phát hiện cánh cửa bị khóa.';
api.state.characters=[{name:'Olivia',aliases:'Công chúa Olivia',selfPronoun:'ta',speechStyle:'điềm tĩnh',notes:'Dì của nhân vật chính.'},{name:'Luca',aliases:'',selfPronoun:'tôi',speechStyle:'thân mật',notes:'Người đồng hành.'}];
api.state.relations=[{speaker:'Olivia',listener:'Luca',speakerAddress:'ta',listenerAddress:'cậu',note:'nói riêng'}];
const knowledge=api.buildKnowledgeText();
assert(knowledge.includes('Olivia')&&knowledge.includes('ta')&&knowledge.includes('cánh cửa bị khóa'),'project knowledge should include context, characters and relations');
els.get('protected-terms').value='Aetherium Core\nNorthreach';
const protectedTerms=api.parseProtectedTerms();
assert(protectedTerms.includes('Aetherium Core')&&protectedTerms.includes('Olivia')&&protectedTerms.includes('Luca'),'explicit protected terms and character names should be gathered');
// A deliberate Termbase mapping overrides automatic exact-form protection for that source name.
els.get('glossary').value='Potion = Bình thuốc\nOlivia = Ô-li-vi-a';
assert.equal(api.parseProtectedTerms().includes('Olivia'),false,'an explicit approved termbase mapping should override automatic name preservation');
assert.equal(api.parseProtectedTerms().includes('Ô-li-vi-a'),false,'a termbase target should not be treated as an unauthorized inserted protected token');
els.get('glossary').value='Potion = Bình thuốc';
assert(api.buildKnowledgeText().includes('Aetherium Core'),'project knowledge should include the protected-name list');
assert(api.buildKnowledgeText()===api.buildKnowledgeText(),'knowledge builder should remain deterministic for unchanged project facts');
assert(api.containsTerm('Use Potion now.','Potion'),'termbase should match a complete Latin token');
assert.equal(api.containsTerm('Use Potioning now.','Potion'),false,'termbase should not match partial Latin words');
const protectedFinding=api.inspectTranslationQuality('Olivia activated Aetherium Core.','Công chúa đã kích hoạt lõi Aetherium.');
assert(protectedFinding.some(f=>f.code==='PROTECTED_TERM_MISSING'&&f.message.includes('Olivia')),'a source character name must remain exactly as configured');
assert(protectedFinding.some(f=>f.code==='PROTECTED_TERM_MISSING'&&f.message.includes('Aetherium Core')),'a protected technical name must remain exactly as configured');
const protectedPass=api.inspectTranslationQuality('Olivia activated Aetherium Core.','Olivia đã kích hoạt Aetherium Core.');
assert(!protectedPass.some(f=>f.code==='PROTECTED_TERM_MISSING'),'unchanged protected names and terms should pass that specific guard');
const inventedNameFinding=api.inspectTranslationQuality('I found the key.','Tôi tìm thấy Olivia và chiếc chìa khóa.');
assert(inventedNameFinding.some(f=>f.code==='PROTECTED_TERM_ADDED'&&f.message.includes('Olivia')),'protected names absent from source should be flagged when inserted into the target');
const policyPrompt=api.systemPrompt();
assert(policyPrompt.includes('CHUẨN XÁC NGUYÊN TÁC')&&policyPrompt.includes('không dịch máy móc từng từ')&&policyPrompt.includes('không bỏ bất kỳ ID nào'),'system prompt must encode all mandatory fidelity and naturalness requirements');
assert(policyPrompt.includes('Protected Terms')&&policyPrompt.includes('Termbase'),'system prompt must explicitly distinguish preserved names from translated terminology');
const itemPrompt=api.userPrompt([{id:'n1',text:'Olivia entered Aetherium Core.'}],'Dialogue.json');
assert(itemPrompt.includes('Olivia')&&itemPrompt.includes('Aetherium Core'),'per-item payload must identify protected names and terms present in the source');
const sigBeforeProtected=api.getTranslationConfigSignature();
els.get('protected-terms').value+='\nChronicle Engine';
assert.notEqual(sigBeforeProtected,api.getTranslationConfigSignature(),'protected term changes must invalidate existing translation checkpoints');
els.get('protected-terms').value='Aetherium Core\nNorthreach';
assert.equal(api.classifyContentKind('Map001.json','events.0.pages.0.list.1','Hello'), 'lời thoại / hội thoại');
assert.deepEqual(JSON.stringify(api.numericTokens('Deal 1,000 damage and 2.5% chance')), JSON.stringify(['1000','2.5%']));
const numericFinding=api.inspectTranslationQuality('Deal 100 damage.','Gây 120 sát thương.');
assert(numericFinding.some(f=>f.code==='NUMERIC_MISMATCH'&&f.severity==='major'));
const negFinding=api.inspectTranslationQuality('Do not open the gate.','Hãy mở cánh cổng.');
assert(negFinding.some(f=>f.code==='NEGATION_MISMATCH'));
const termFinding=api.inspectTranslationQuality('Use a Potion.','Dùng một lọ thuốc.');
assert(termFinding.some(f=>f.code==='TERM_INCONSISTENCY'));
const prompt=api.userPrompt([{id:'1',text:'Good morning.',kind:'lời thoại / hội thoại',speaker:'Olivia',recipient:'Luca',context:'Hai người đang nói riêng.'}],'Map001.csv');
assert(prompt.includes('speaker')&&prompt.includes('Olivia')&&prompt.includes('local_context'),'CSV speaker and scene metadata should be sent to the translator');
const sigWithKnowledge=api.getTranslationConfigSignature();
api.state.characters.push({name:'New NPC'});
assert.notEqual(sigWithKnowledge,api.getTranslationConfigSignature(),'character profile changes must invalidate translation checkpoints');
api.state.characters.pop();
// Knowledge is stored per project, and a new project falls back to global defaults.
api.state.projectId='RPGDemo|RPG Maker MV/MZ';
api.saveProjectKnowledge();
const projectPrefix=api.projectKnowledgePrefix(api.state.projectId);
assert(context.localStorage._data.has(projectPrefix+'characters'),'project-specific character profiles should be persisted');
assert.equal(context.localStorage.getItem(projectPrefix+'protected_terms'),'Aetherium Core\nNorthreach','protected terms should persist with project knowledge');
api.state.projectId='';
els.get('glossary').value='DefaultTerm = Mặc định';
api.saveProjectKnowledge();
api.loadProjectKnowledge('UnityDemo|Unity');
assert.equal(els.get('glossary').value,'DefaultTerm = Mặc định','new project should load defaults when it has no project record');
api.loadProjectKnowledge('RPGDemo|RPG Maker MV/MZ');
assert(els.get('glossary').value.includes('Potion'),'existing project should restore its own termbase');
assert.equal(api.sameTokens('Hello \\N[1] %s {player}', 'Xin chào \\N[1] %s {player}'), true);
assert.equal(api.sameTokens('Hello \\N[1]', 'Xin chào'), false);
assert.equal(api.sameTokens('\\N[1] then \\N[2]', '\\N[2] rồi \\N[1]'), false);
assert.equal(api.detectEngine(['www/data/System.json','www/data/Map001.json']), 'RPG Maker MV/MZ');
assert.equal(api.detectEngine(['Game_Data/globalgamemanagers','UnityPlayer.dll']), 'Unity');
assert.equal(api.detectEngine(['Content/Paks/game.utoc','Content/Paks/game.ucas']), 'Unreal Engine');
assert.equal(api.detectEngine(['Game.rgssad','Data/Map001.rxdata']), 'RPG Maker XP/VX/Ace');
assert.equal(api.detectEngine(['game.rpyc','renpy/common/']), "Ren'Py");
assert.notEqual(api.getProjectFingerprint([{name:'Map001.json',size:10}],''),api.getProjectFingerprint([{name:'Map002.json',size:10}],''),'project fingerprint should distinguish same-named roots with different file layouts');
const poLines=['msgid "Hello "','"world"','msgstr ""','""'];
const field=api.readPoField(poLines,0,'msgid');
assert.equal(field.value,'Hello world');
assert.equal(field.end,1);
// Replace the translation function with a deterministic test double; no API is contacted.
vm.runInContext(`translateItems = async (refs) => ({translated:Object.fromEntries(refs.map(r=>[r.id,'Xin chào thế giới'])),warnings:[],failedIds:[]});`, context);
(async()=>{
  const po='msgid "Hello "\n"world"\nmsgstr ""\n""\n';
  const poResult=await api.processPo(po,{rel:'locale.po'});
  assert(poResult.text.includes('msgstr "Xin ch\u00e0o th\u1ebf gi\u1edbi"'));
  const pluralPo='msgid \"apple\"\nmsgid_plural \"apples\"\nmsgstr[0] \"\"\nmsgstr[1] \"\"';
  const pluralResult=await api.processPo(pluralPo,{rel:'plural.po'});
  assert.equal(pluralResult.unprocessed,1,'plural PO entries must be counted as unprocessed instead of silently disappearing');
  assert(pluralResult.warnings.some(w=>w.includes('mục PO số nhiều')),'plural PO limitation must appear as an explicit warning');
  const json='\uFEFF{"name":"Old Name","id":1}';
  const jsonResult=await api.processJson(json,{rel:'sample.json'},'Generic');
  assert.equal(JSON.parse(jsonResult.text.replace(/^\uFEFF/, '')).name,'Xin chào thế giới');
  assert(jsonResult.text.startsWith('\uFEFF'));
  const csv='\uFEFFid,en\r\n1,"Hello, world"\r\n';
  const csvResult=await api.processCsv(csv,{rel:'locale.csv',ext:'.csv'});
  assert(csvResult.text.startsWith('\uFEFF'),'CSV UTF-8 BOM should be preserved');
  assert(csvResult.text.includes('Xin chào thế giới'));
  const cache1 = api.makeTranslationCacheKey({text:'Same line'});
  els.get('model').value='different-model';
  const cache2 = api.makeTranslationCacheKey({text:'Same line'});
  assert.notEqual(cache1,cache2,'cache key must include model ID');
  els.get('model').value='gemini-3.8-flash';
  assert.notEqual(api.makeTranslationCacheKey({text:'Same line'},'Actors.json'),api.makeTranslationCacheKey({text:'Same line'},'Items.json'),'translation cache must include source filename context');
  const configBefore=api.getTranslationConfigSignature();
  els.get('translation-mode').value='literary';
  assert.notEqual(configBefore,api.getTranslationConfigSignature(),'checkpoint signature must include translation mode');
  els.get('translation-mode').value='faithful';
  assert.equal(JSON.stringify(api.parseCsv('id,en\r\n1,"Hello, world"\r\n', ',')), JSON.stringify([['id','en'],['1','Hello, world']]));
  await assert.rejects(Promise.resolve().then(()=>api.parseCsv('id,en\n1,"unterminated\n', ',')), /chưa được đóng/);
  await assert.rejects(api.validateProcessedFile({ext:'.json'},{text:'{bad json',failed:0,warnings:[]}), /QA JSON thất bại/);
  const qaCsv=await api.validateProcessedFile({ext:'.csv'},{text:'id,en\r\n1,"Hello, world"\r\n',failed:0,warnings:[]});
  assert.equal(qaCsv.failed,0);
  const qaFailed=await api.validateProcessedFile({ext:'.txt'},{text:'Original text',failed:1,warnings:[]});
  assert(qaFailed.warnings.some(w=>w.includes('1 chuỗi chưa dịch được')));
  assert.equal(api.detectEngine(['Game_Data/globalgamemanagers','Game_Data/StreamingAssets/Localization/en.csv']), 'Unity');
  const sigA=await api.getFileSignature(new Blob(['alpha']), 'Data/Map001.json');
  const sigB=await api.getFileSignature(new Blob(['beta']), 'Data/Map001.json');
  assert.notEqual(sigA,sigB,'full-file SHA-256 must detect a change in file content');
  // The cache test uses a deterministic local mock; no provider API is called.
  vm.runInContext(`let __mockCalls=0; callModel=async()=>{__mockCalls++;return {content:JSON.stringify([{id:'x',translation:'Bản dịch kiểm thử'}])};}; globalThis.__mockCallCount=()=>__mockCalls; state.memory.clear();`, context);
  // CSV metadata must reach the translation payload rather than being translated as content.
  vm.runInContext(`let __capturedCsvRefs=[]; translateItems=async(refs)=>{__capturedCsvRefs=refs;return {translated:Object.fromEntries(refs.map(r=>[r.id,'Chào buổi sáng.'])),warnings:[],failedIds:[]};}; globalThis.__capturedCsvRefs=()=>__capturedCsvRefs;`, context);
  await api.processCsv('id,English,speaker,recipient,context,content_kind\r\n1,"Good morning.",Olivia,Luca,"Hai người nói riêng",dialogue\r\n',{rel:'Dialogue.csv',ext:'.csv'});
  const csvMeta=context.__capturedCsvRefs()[0];
  assert.equal(csvMeta.speaker,'Olivia');
  assert.equal(csvMeta.recipient,'Luca');
  assert.equal(csvMeta.context,'Hai người nói riêng');
  assert.equal(csvMeta.kind,'dialogue');
  vm.runInContext(`translateItems = async (refs) => ({translated:Object.fromEntries(refs.map(r=>[r.id,'Bản dịch kiểm thử'])),warnings:[],failedIds:[]});`, context);
  // A model response that omits any source ID must not silently drop that dialogue.
  vm.runInContext(`let __incompleteCalls=0; callModel=async()=>{__incompleteCalls++;return {content:JSON.stringify([{id:'missing-1',translation:'Đoạn A'}])};}; globalThis.__incompleteCallCount=()=>__incompleteCalls; state.memory.clear(); state.translationMemory.clear();`,context);
  const incomplete=await api.translateItems([{id:'missing-1',text:'Dialog A'},{id:'missing-2',text:'Dialog B'}],'NoOmission.csv');
  assert.equal(incomplete.translated['missing-1'],'Dialog A','invalid incomplete batch should preserve original source for the affected unit');
  assert.equal(incomplete.translated['missing-2'],'Dialog B','missing dialogue ID should be retained in source form, never dropped');
  assert.equal(incomplete.failedIds.length,2,'every item in an invalid batch should be explicitly marked failed');
  assert.equal(context.__incompleteCallCount(),3,'batch with missing IDs should be retried before source fallback');
  vm.runInContext(`callModel=async()=>{__mockCalls++;return {content:JSON.stringify([{id:'x',translation:'Bản dịch kiểm thử'}])};}; state.memory.clear();`,context);
  const first=await api.translateItems([{id:'x',text:'Cache this sentence'}],'Actors.json');
  const second=await api.translateItems([{id:'x',text:'Cache this sentence'}],'Actors.json');
  assert.equal(first.translated.x,'Bản dịch kiểm thử');
  assert.equal(second.translated.x,'Bản dịch kiểm thử');
  assert.equal(context.__mockCallCount(),1,'same file/settings/string must hit in-memory translation cache');
  await api.translateItems([{id:'x',text:'Cache this sentence'}],'Items.json');
  assert.equal(context.__mockCallCount(),2,'different file context must not reuse cached translation');

  // 1.3.4: project-scoped, model-independent Translation Memory and editorial approval.
  api.state.projectId='TMProject|RPG Maker MV/MZ|layout-a';
  api.state.translationMemory.clear();api.state.reviewItems.clear();api.state.reviewDirtyFiles.clear();api.state.memory.clear();api.state.activeReviewItems=[];
  const tmItem={id:'z',text:'Welcome {player}',kind:'dialogue',speaker:'Olivia',recipient:'Luca',context:'Hai người vừa đoàn tụ.'};
  const tmKey=await api.makeTranslationMemoryKey(tmItem);
  const tmKeyDifferentContext=await api.makeTranslationMemoryKey({...tmItem,context:'Hai người đang tranh cãi.'});
  assert.notEqual(tmKey,tmKeyDifferentContext,'Translation Memory key must distinguish local scene context');
  api.state.translationMemory.set(tmKey,{key:tmKey,projectId:api.state.projectId,source:tmItem.text,target:'Chào mừng {player}',approvedTarget:'Chào mừng {player}',status:'approved'});
  const callsBeforeApproved=context.__mockCallCount();
  const approvedResult=await api.translateItems([tmItem],'Dialogue.csv');
  assert.equal(approvedResult.translated.z,'Chào mừng {player}','approved TM entry should be reused');
  assert.equal(context.__mockCallCount(),callsBeforeApproved,'approved TM must bypass external model calls');
  assert.equal(api.state.activeReviewItems.at(-1).status,'approved','reused approved TM entry should be labeled approved in editor');

  const editRow={occurrenceId:'Input.csv::1::'+tmKey,key:tmKey,projectId:api.state.projectId,fileName:'Input.csv',itemId:'1',source:'Welcome {player}',target:'Chào mừng {player}',cacheKey:'cache-review-1',kind:'dialogue',speaker:'Olivia',recipient:'Luca',context:'Hai người vừa đoàn tụ.',findings:[]};
  api.state.reviewItems.set(editRow.occurrenceId,editRow);
  const savedDraft=await api.saveReviewRow(editRow,'Rất vui được gặp lại, {player}','draft');
  assert.equal(savedDraft.status,'draft','edited translation should be saved as draft first');
  assert.equal(savedDraft.approvedTarget,'Chào mừng {player}','saving a draft must retain the previous approved translation');
  const approvedEdit=await api.saveReviewRow(editRow,'Chào mừng trở lại, {player}','approved');
  assert.equal(approvedEdit.approvedTarget,'Chào mừng trở lại, {player}','explicit approval should promote the edited target');
  assert(api.state.reviewDirtyFiles.has('Input.csv'),'approved edits should mark the source file for applying');
  api.state.translationMemory.clear();
  await api.loadProjectTranslationMemory(api.state.projectId);
  assert.equal(api.state.translationMemory.get(tmKey).approvedTarget,'Chào mừng trở lại, {player}','Translation Memory records should persist and reload from local storage fallback');
  const restoreRow={occurrenceId:'Input.csv::1::'+tmKey,key:tmKey,fileName:'Input.csv',target:'Bản cũ',outputTarget:'Bản cũ',cacheKey:'restore-cache'};
  api.state.reviewDirtyFiles.clear();api.restoreReviewOccurrence(restoreRow);
  assert.equal(restoreRow.target,'Chào mừng trở lại, {player}','restored review row should show the latest approved Translation Memory target');
  assert(api.state.reviewDirtyFiles.has('Input.csv')&&api.hasUnappliedApprovedEdits(),'restoring a newer approved target should mark stale output as awaiting apply');
  api.state.reviewDirtyFiles.clear();
  const importedRecord={key:tmKey,status:'approved',approvedTarget:'Bản TM nhập mới',target:'Bản TM nhập mới'};
  assert.equal(api.reconcileTranslationMemoryRecord(importedRecord),2,'imported Translation Memory should reconcile matching editor occurrences');
  assert.equal(restoreRow.target,'Bản TM nhập mới','imported approved target should update the current editor row');
  assert(api.state.reviewDirtyFiles.has('Input.csv'),'imported approved text that differs from output should require apply before export');
  const originalSetItem=context.localStorage.setItem.bind(context.localStorage);
  context.localStorage.setItem=()=>{throw new Error('simulated storage quota error');};
  const oldRecord=api.state.translationMemory.get(tmKey);
  const failedSave=await api.persistTranslationMemoryRecord({...oldRecord,target:'Không được lưu',approvedTarget:'Không được lưu'});
  assert.equal(failedSave,false,'failed persistent write should be reported');
  assert.equal(api.state.translationMemory.get(tmKey).approvedTarget,oldRecord.approvedTarget,'failed persistent write must roll back in-memory state');
  context.localStorage.setItem=originalSetItem;

  // Reprocessing a CSV with a non-empty Vietnamese target should replace it only when a matching approved TM entry exists.
  vm.runInContext('translateItems = globalThis.__gavh.translateItems;',context);
  els.get('preserve-source').checked=true;
  const csvMetaReapply={id:'0',text:'Good morning.',kind:'dialogue',speaker:'Olivia',recipient:'Luca',context:'Hai người nói riêng.'};
  const csvKey=await api.makeTranslationMemoryKey(csvMetaReapply);
  api.state.translationMemory.set(csvKey,{key:csvKey,projectId:api.state.projectId,source:csvMetaReapply.text,target:'Chào buổi sáng.',approvedTarget:'Chào buổi sáng.',status:'approved'});
  const reapplyCsv=await api.processCsv('id,English,Vietnamese,speaker,recipient,context,content_kind\r\n1,"Good morning.","Buổi sáng tốt.",Olivia,Luca,"Hai người nói riêng.",dialogue\r\n',{rel:'Dialogue.csv',ext:'.csv'});
  assert(reapplyCsv.text.includes('Chào buổi sáng.'),'approved Translation Memory entry should update an already populated CSV target column');
  assert(!reapplyCsv.text.includes('Buổi sáng tốt.'),'old CSV target should be replaced by approved Translation Memory value');

  // 1.3.8: an alternate reviewer configuration must remain separate from the translator.
  assert(api.reviewerSystemPrompt().includes('BIÊN TẬP VIÊN KIỂM ĐỊNH ĐỘC LẬP')&&api.reviewerSystemPrompt().toLowerCase().includes('không tự ghi đè'),'reviewer prompt must define an independent non-editing role');
  const reviewerPrompt=api.reviewerUserPrompt([{id:'rv1',text:'You are my brother.',kind:'dialogue',speaker:'A',recipient:'B',context:'Hai người thân thiết.'}],{rv1:'Anh là em trai của tôi.'},'Actors.json');
  assert(reviewerPrompt.includes('SOURCE')&&reviewerPrompt.includes('DRAFT')&&reviewerPrompt.includes('brother'),'reviewer payload must contain source and draft separately');
  els.get('provider').value='gemini';els.get('model').value='gemini-3.8-flash';els.get('api-key').value='test-primary-key';
  els.get('reviewer-provider').value='ollama';els.get('reviewer-model').value='qwen2.5:7b';
  assert.equal(api.getReviewerConfig().provider,'ollama','reviewer should use its own provider configuration');
  els.get('api-key').value='';
  assert.equal(api.getReviewerConfig().provider,'ollama','manual reviewer should not require the translation provider API key');
  els.get('api-key').value='test-primary-key';
  els.get('reviewer-provider').value='gemini';els.get('reviewer-model').value='gemini-3.8-flash';els.get('reviewer-api-key').value='test-reviewer-key';
  await assert.rejects(Promise.resolve().then(()=>api.getReviewerConfig()),/Reviewer phải dùng provider\/model khác/);
  els.get('reviewer-provider').value='ollama';els.get('reviewer-model').value='qwen2.5:7b';

  vm.runInContext(`callModel=async()=>({content:JSON.stringify([{id:'rv1',verdict:'NEEDS_REVISION',issues:[{code:'OMISSION',severity:'major',explanation:'Bản dịch làm mất quan hệ anh/em.',source_evidence:'my brother',translation_evidence:'Anh là'}],suggested_translation:'Anh là anh/em trai của tôi.'}])});`,context);
  const reviewerIssue=await api.reviewTranslationBatch([{id:'rv1',text:'You are my brother.'}],{rv1:'Anh là.'},'Actors.json',{provider:'ollama',model:'qwen2.5:7b'});
  assert.equal(reviewerIssue.results.get('rv1').status,'needs_review','reviewer should flag a specific semantic issue');
  assert.equal(reviewerIssue.results.get('rv1').issues[0].evidenceVerified,true,'review evidence snippets must match source and draft exactly');
  assert(reviewerIssue.results.get('rv1').suggestedTranslation.includes('anh/em'),'reviewer suggestion should be stored separately for human review');

  // Reviewer evidence must quote the actual source/draft; unverifiable findings are retried and never shown as valid review.
  let evidenceRetryCalls=0;
  vm.runInContext(`callModel=async()=>{globalThis.__evidenceRetryCalls=(globalThis.__evidenceRetryCalls||0)+1;return {content:JSON.stringify([{id:'rv-evidence',verdict:'NEEDS_REVISION',issues:[{code:'OMISSION',severity:'major',explanation:'Unverifiable.',source_evidence:'not in source',translation_evidence:'not in draft'}],suggested_translation:''}])};};`,context);
  const invalidEvidence=await api.reviewTranslationBatch([{id:'rv-evidence',text:'Good morning.'}],{'rv-evidence':'Chào buổi sáng.'},'Dialogue.json',{provider:'ollama',model:'qwen2.5:7b'});
  assert.equal(invalidEvidence.results.get('rv-evidence').status,'unavailable','review finding without verifiable evidence must not be accepted');
  assert.equal(context.__evidenceRetryCalls,3,'invalid evidence must trigger bounded retries');
  vm.runInContext(`callModel=async()=>({content:JSON.stringify([{id:'rv-no-issues',verdict:'NEEDS_REVISION',suggested_translation:''}])});`,context);
  const missingIssueList=await api.reviewTranslationBatch([{id:'rv-no-issues',text:'A'}],{'rv-no-issues':'A'},'Review.json',{provider:'ollama',model:'qwen2.5:7b'});
  assert.equal(missingIssueList.results.get('rv-no-issues').status,'unavailable','NEEDS_REVISION without an issues array must never be accepted');
  vm.runInContext(`callModel=async()=>({content:JSON.stringify([{id:'rv-pass-issue',verdict:'PASS',issues:[{code:'GRAMMAR',severity:'minor',explanation:'A concrete issue.',source_evidence:'Hello',translation_evidence:'Xin chào'}],suggested_translation:''}])});`,context);
  const passWithIssue=await api.reviewTranslationBatch([{id:'rv-pass-issue',text:'Hello'}],{'rv-pass-issue':'Xin chào'},'Review.json',{provider:'ollama',model:'qwen2.5:7b'});
  assert.equal(passWithIssue.results.get('rv-pass-issue').status,'unavailable','PASS contradicting a non-empty issue list must be rejected');
  vm.runInContext(`callModel=async()=>({content:JSON.stringify([{id:'rv-pass-suggestion',verdict:'PASS',issues:[],suggested_translation:'Một bản viết lại không cần thiết.'}])});`,context);
  const passWithSuggestion=await api.reviewTranslationBatch([{id:'rv-pass-suggestion',text:'Hello'}],{'rv-pass-suggestion':'Xin chào'},'Review.json',{provider:'ollama',model:'qwen2.5:7b'});
  assert.equal(passWithSuggestion.results.get('rv-pass-suggestion').status,'unavailable','PASS must not include a rewrite suggestion');

  // Reviewer proposals must preserve configured proper names and approved termbase mappings.
  els.get('protected-terms').value='Olivia';
  vm.runInContext(`callModel=async()=>({content:JSON.stringify([{id:'rv-name',verdict:'NEEDS_REVISION',issues:[{code:'NAME_PRESERVATION',severity:'major',explanation:'Đề xuất bỏ tên riêng.',source_evidence:'Olivia',translation_evidence:'Olivia'}],suggested_translation:'Cô ấy đã trở về.'}])});`,context);
  const nameSuggestion=await api.reviewTranslationBatch([{id:'rv-name',text:'Olivia has returned.'}],{'rv-name':'Olivia đã trở về.'},'Actors.json',{provider:'ollama',model:'qwen2.5:7b'});
  assert.equal(nameSuggestion.results.get('rv-name').suggestedTranslation,'','reviewer suggestion must not silently replace a protected proper name');
  assert(nameSuggestion.results.get('rv-name').issues.some(issue=>issue.code==='SUGGESTION_PROTECTED_TERM_MISMATCH'),'protected-name suggestion rejection must be reported');
  vm.runInContext(`callModel=async()=>({content:JSON.stringify([{id:'rv-name-case',verdict:'NEEDS_REVISION',issues:[{code:'NAME_PRESERVATION',severity:'major',explanation:'Đề xuất đổi cách viết tên riêng.',source_evidence:'Olivia',translation_evidence:'Olivia'}],suggested_translation:'olivia đã trở về.'}])});`,context);
  const nameCaseSuggestion=await api.reviewTranslationBatch([{id:'rv-name-case',text:'Olivia has returned.'}],{'rv-name-case':'Olivia đã trở về.'},'Actors.json',{provider:'ollama',model:'qwen2.5:7b'});
  assert.equal(nameCaseSuggestion.results.get('rv-name-case').suggestedTranslation,'','protected proper-name spelling and capitalization must remain exact');
  els.get('protected-terms').value='';
  els.get('glossary').value='Mana = Năng lượng';
  vm.runInContext(`callModel=async()=>({content:JSON.stringify([{id:'rv-term',verdict:'NEEDS_REVISION',issues:[{code:'TERMINOLOGY',severity:'major',explanation:'Đề xuất không dùng Termbase.',source_evidence:'Mana',translation_evidence:'Năng lượng'}],suggested_translation:'Ma lực đang cạn.'}])});`,context);
  const termSuggestion=await api.reviewTranslationBatch([{id:'rv-term',text:'Mana is running low.'}],{'rv-term':'Năng lượng đang thấp.'},'Items.csv',{provider:'ollama',model:'qwen2.5:7b'});
  assert.equal(termSuggestion.results.get('rv-term').suggestedTranslation,'','reviewer suggestion must respect the user-approved termbase');
  assert(termSuggestion.results.get('rv-term').issues.some(issue=>issue.code==='SUGGESTION_TERMBASE_MISMATCH'),'termbase suggestion rejection must be reported');
  els.get('glossary').value='';

  els.get('protect-tokens').checked=true;
  vm.runInContext(`callModel=async()=>({content:JSON.stringify([{id:'rv2',verdict:'NEEDS_REVISION',issues:[{code:'OTHER',severity:'major',explanation:'Đề xuất không bảo toàn placeholder.',source_evidence:'{player}',translation_evidence:'{player}'}],suggested_translation:'Xin chào'}])});`,context);
  const badSuggestion=await api.reviewTranslationBatch([{id:'rv2',text:'Hello {player}'}],{rv2:'Xin chào {player}'},'Dialogue.json',{provider:'ollama',model:'qwen2.5:7b'});
  assert.equal(badSuggestion.results.get('rv2').suggestedTranslation,'','reviewer suggestion that drops a protected placeholder must be discarded');
  assert(badSuggestion.results.get('rv2').issues.some(issue=>issue.code==='SUGGESTION_PLACEHOLDER_MISMATCH'),'discarded placeholder-breaking suggestions must create an explicit issue');

  let reviewerRetryCalls=0;
  vm.runInContext(`callModel=async()=>{globalThis.__reviewerRetryCalls=(globalThis.__reviewerRetryCalls||0)+1;return {content:JSON.stringify([{id:'rv3',verdict:'PASS',issues:[],suggested_translation:''}])};};`,context);
  const incompleteReview=await api.reviewTranslationBatch([{id:'rv3',text:'A'},{id:'rv4',text:'B'}],{rv3:'A',rv4:'B'},'Review.json',{provider:'ollama',model:'qwen2.5:7b'});
  assert.equal(incompleteReview.results.get('rv3').status,'unavailable','incomplete reviewer output must not create a false PASS');
  assert.equal(incompleteReview.results.get('rv4').status,'unavailable','missing reviewer IDs must be explicitly unreviewed');
  assert.equal(context.__reviewerRetryCalls,3,'reviewer must retry incomplete ID coverage before marking unavailable');

  // Reviewer metadata is persisted but editing the reviewed target invalidates its reviewer status.
  const reviewerRow={occurrenceId:'Reviewer.json::1::'+tmKey,key:tmKey,projectId:api.state.projectId,fileName:'Reviewer.json',itemId:'1',source:'Hello {player}',target:'Xin chào {player}',cacheKey:'reviewer-cache',kind:'dialogue',findings:[],reviewer:{status:'pass',verdict:'PASS',issues:[],suggestedTranslation:'',reviewedTarget:'Xin chào {player}',provider:'ollama',model:'qwen2.5:7b'}};
  api.state.reviewItems.set(reviewerRow.occurrenceId,reviewerRow);
  const editedAfterReview=await api.saveReviewRow(reviewerRow,'Chào mừng {player}','draft');
  assert.equal(editedAfterReview.reviewer.status,'stale','editing a reviewed translation must invalidate its previous reviewer result');
  assert.equal(api.state.translationMemory.get(tmKey).reviewer.status,'stale','stale reviewer state must persist with project Translation Memory');

  console.log(`PASS: ${assertionCount} smoke assertions; no network calls made.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
