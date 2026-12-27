'use strict'

// The draft, its one-step recovery point and private words live only in this view's process.
// Only the ordered list of source IDs is part of preferences.
const relayState={goal:'',draft:null,origin:'',undo:null,preview:false,protect:true,words:''}
function clearRelay(){
 Object.assign(relayState,{goal:'',draft:null,origin:'',undo:null,preview:false,protect:true,words:''})
}
function relayRows(){
 return prefs.bag.map(id=>db.map.get(id)).filter(Boolean)
}
function relayContent(){
 const generated=makeBrief(relayRows(),relayState.goal)
 return {generated,body:relayState.draft??generated,changed:relayState.draft!==null&&relayState.origin!==generated}
}
const privateRules=[
 ['密钥',/-----BEGIN [^\n]*PRIVATE KEY-----[\s\S]*?(?:-----END [^\n]*PRIVATE KEY-----|$)/gi],
 ['密钥',/\b(?:github_pat_[\w-]{15,}|gh[pousr]_[\w-]{16,}|sk-[\w-]{16,}|AKIA[A-Z0-9]{16}|xox[baprs]-[\w-]{10,}|eyJ[\w-]{8,}\.[\w-]{6,}\.[\w-]{6,})\b/gi],
 ['凭据',/(?:bearer\s+|(?:password|passwd|passphrase|secret|auth[_-]?token|access[_-]?token|api[_-]?key|cookie|token|密码|密钥|口令)["']?\s*[:=：]\s*)(?!["']?〔)(?:"[^"\n]+"|'[^'\n]+'|["']?[^\s"',;，。&]{3,})/gi],
 ['凭据',/(?<=:\/\/)[^/\s@]+:[^/\s@]+@/gi],
 ['对话链接',/codex:\/\/threads\/[^\s)\]}>，。；、）]+/gi],
 ['本机路径',/^本机路径：[^\n]+/gm],
 ['本机路径',/(?:file:\/\/(?:localhost)?\/|(?:~|\/(?:Users|Volumes|private|home|tmp|var|opt|Applications))[\/]|[A-Za-z]:\\)[^\n<>\x60"）)\]，。；、]+/gi],
 ['邮箱',/(?<![a-z0-9.!#$%&'*+/=?^_\x60{|}~-])[a-z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}/gi]
]
function inspectShare(source,extra=''){
 const words=[...new Set(extra.split(/[,，、\n]/).map(s=>s.trim()).filter(Boolean))]
 const rules=privateRules.slice()
 if(words.length)rules.push(['自定义',new RegExp(words.sort((a,b)=>b.length-a.length).map(literalPattern).join('|'),'giu')])
 // Find ranges in the original once. Merge overlaps so masking a name inside
 // an address cannot leave the rest of that address visible.
 const ranges=[]
 for(const [type,expr] of rules){
   for(const m of source.matchAll(expr))ranges.push({type,start:m.index,end:m.index+m[0].length})
 }
 ranges.sort((a,b)=>a.start-b.start||b.end-a.end)
 const merged=[]
 for(const r of ranges){
   const prev=merged.at(-1)
   if(prev&&prev.end>r.start)prev.end=Math.max(prev.end,r.end)
   else merged.push(r)
 }
 let plain='',html='',end=0
 for(const r of merged){
   const gap=source.slice(end,r.start),label='〔已隐藏'+r.type+'〕'
   plain+=gap+label
   html+=esc(gap)+'<mark>'+label+'</mark>'
   end=r.end
 }
 return {plain:plain+source.slice(end),html:html+esc(source.slice(end)),count:merged.length}
}
function relayList(){
 return prefs.bag.map((id,i)=>{
    const r=db.map.get(id),isFile=r?.type==='f'
    const subtitle=!r?'已移走或被筛选':isFile?(r.kind==='文件夹'?'文件夹':r.file.ext.toUpperCase()+' · '+bytes(r.file.size)):'第 '+(r.pos+1)+' 轮 · '+dateLong(r.time)
    const move=(delta,name,label)=>`<button class="ib" data-a="moveSource" data-id="${esc(id)}" data-delta="${delta}" title="${label}" aria-label="${label}第 ${i+1} 项" ${!prefs.bag[i+delta]?'disabled':''}>${icon(name,15)}</button>`
    return `<div class="basket-item ${r?'':'unavailable'}">
      <span class="source-icon ${isFile?'paper-icon':''}">${icon(isFile?'doc':'chats',17)}</span>
      <div class="source-label"><b class="cut" title="${esc(r?.title)}">${esc(r?.title||'来源不可用')}</b>
      <small>${esc(subtitle)}</small></div>
      <div class="order">${move(-1,'up','上移')}${move(1,'down','下移')}</div>
      ${ib('add',id,'x','移除第 '+(i+1)+' 项','remove-source',14)}
    </div>`
 }).join('')
}
function relayPanel(){
 const rows=relayRows()
 if(!prefs.bag.length&&relayState.draft===null){
    return `<div class="blank"><div class="illustration">${icon('pack',48)}</div><h3>给下一段对话带上上下文</h3><p>在回答或文件旁点「加入接力单」。<br>在这里调整顺序、编辑内容，分享前可以预览隐藏了哪些信息。</p>${btn('seeChats','挑选问答','chats','primary')+btn('seeFiles','挑选文件','files')}</div>`
 }
 const missing=prefs.bag.length-rows.length
 return `<div class="relay-grid">
  <section class="sources">
   <div class="source-head"><h3>资料 <span>${rows.length}</span></h3>${btn('emptyBag',confirmClear?'确认清空':'清空',confirmClear?'':'trash','ghost')}</div>
   <div class="basket">${relayList()||'<p>你可以继续添加资料，已编辑的正文仍在。</p>'}</div>
   ${missing?`<p class="missing">${missing} 项暂不可用，生成时会跳过。</p>`:''}
   ${btn('dismiss','继续添加','add','more-sources')}
  </section>
  <section class="editor">
   <label for="goal">下一步想做什么？</label>
   <input id="goal" autocomplete="off" spellcheck="false" maxlength="500" placeholder="例如，合并两次讨论的结论，列出待办" value="${esc(relayState.goal)}">
   <div class="editor-head">
    <div class="segmented" role="group" aria-label="查看交接内容">
     <button data-a="editDraft">${icon('edit',14)}编辑正文</button>
     <button data-a="previewDraft">${icon('doc',14)}预览</button>
    </div>
    <span id="draft-state"></span><span id="length"></span>
   </div>
   <div id="draft-notice" role="status"></div>
   <textarea id="brief" aria-label="交接正文" spellcheck="false" autocorrect="off" autocomplete="off"></textarea>
   <pre id="share-preview" tabindex="0" aria-label="即将复制或导出的内容"></pre>
   <div class="privacy">
    <div class="privacy-line">${icon('shield',17)}
     <button class="protect" data-a="protect" role="switch" aria-checked="true"><span>分享时隐藏敏感信息</span><i></i></button>
     <span id="mask-status" aria-live="polite"></span>
    </div>
    <input id="private-words" aria-label="额外隐藏的词语，用逗号分开" autocomplete="off" autocorrect="off" type="text" spellcheck="false" maxlength="250" placeholder="额外隐藏姓名、项目名等，用逗号分隔">
    <p id="privacy-tip"></p>
   </div>
  </section>
 </div>
 <div class="bottom">
  <small>${icon('lock',13)} 手写内容只保留到退出应用</small>
  <div class="spacer"></div>${btn('export','导出 .md','export')}${btn('copyBrief','复制接力单','copy','primary')}
 </div>`
}
function redrawRelay(){
 if(!$('#brief'))return
 $('#brief').value=relayContent().body
 $('#private-words').value=relayState.words
 updateRelay()
}
function updateRelay(){
 const s=relayState, {body,changed}=relayContent()
 const out=inspectShare(body.trim(),s.words)
 const mode=s.protect?'分享版':'原文'
 const preview=$('#share-preview')
 const label=s.preview?(s.protect?out.plain:body.trim()):body
 $('#brief').hidden=s.preview
 preview.hidden=!s.preview
 if(s.preview)preview.innerHTML=s.protect?out.html:esc(label)
 $('#length').textContent=label.length+' 字'
 $('#draft-state').textContent=s.draft!==null?'已编辑':''
 $('[data-a="previewDraft"]').setAttribute('aria-pressed',String(s.preview))
 $('[data-a="editDraft"]').setAttribute('aria-pressed',String(!s.preview))
 const notice=$('#draft-notice')
 if(changed){
    notice.innerHTML=`<span>资料或目标已变，手写正文已保留。</span>${btn('keepDraft','沿用正文','','ghost')}${btn('regenerate','重新生成','','soft')}`
 }else if(s.undo){
    notice.innerHTML=`<span>已重新生成正文。</span>${btn('undoDraft','撤销','undo','ghost')}`
 }else notice.replaceChildren()
 const privacy=$('.privacy')
 privacy.classList.toggle('exposed',!s.protect)
 $('.protect').setAttribute('aria-checked',String(s.protect))
 $('#private-words').disabled=!s.protect
 $('#mask-status').textContent=s.protect?out.count?(s.preview?'已隐藏 ':'将隐藏 ')+out.count+' 处':'未匹配已知格式':'将输出原文'
 $('#privacy-tip').textContent=s.protect?'识别常见邮箱、本机路径、对话链接与部分密钥。请在分享前核对预览。':'已关闭隐藏，复制和导出将包含正文中的原始信息。'
 for(const op of ['copyBrief','export']){
    const button=$('[data-a="'+op+'"]')
    button.disabled=changed||!body.trim()||(!relayRows().length&&s.draft===null)
    button.lastChild.textContent=op==='copyBrief'?'复制'+mode:'导出 .md'
    button.title=(op==='copyBrief'?'复制':'导出')+mode
 }
}
function relayInput(key,value){
 const s=relayState
 confirmClear=false
 const clear=$('[data-a="emptyBag"]')
 if(clear?.textContent==='确认清空')clear.outerHTML=btn('emptyBag','清空','trash','ghost')
 if(key==='goal'){
    s.goal=value
    if(s.draft===null)$('#brief').value=relayContent().body
 }else if(key==='brief'){
    if(s.draft===null)s.origin=relayContent().generated
    s.draft=value===relayContent().generated?null:value
    s.undo=null
 }else if(key==='private-words')s.words=value
 updateRelay()
}
function relayAction(a,id,el){
 const s=relayState
 if(a!=='emptyBag'&&confirmClear){
    confirmClear=false
    $('[data-a="emptyBag"]').outerHTML=btn('emptyBag','清空','trash','ghost')
 }
 switch(a){
  case 'previewDraft':case 'editDraft':
    s.preview=a==='previewDraft';updateRelay()
    if(s.preview)$('#share-preview').scrollTop=0
    else $('#brief').focus()
    return
  case 'protect':
    s.protect=!s.protect
    s.preview=true
    updateRelay()
    return
  case 'keepDraft':
    s.origin=relayContent().generated;updateRelay();return
  case 'regenerate':
    s.undo={draft:s.draft,origin:s.origin};s.draft=null;redrawRelay();return
  case 'undoDraft':
    if(s.undo){Object.assign(s,s.undo);s.undo=null;redrawRelay()}
    return
  case 'moveSource':{
    const i=prefs.bag.indexOf(id),delta=Number(el.dataset.delta),j=i+delta
    if(i<0||!prefs.bag[j])return
    const y=$('.basket').scrollTop
    prefs.bag.splice(i,1);prefs.bag.splice(j,0,id);persist()
    $('.basket').innerHTML=relayList()
    $('.basket').scrollTop=y
    const item=$$('.basket-item')[j]
    const control=item.querySelector('[data-delta="'+delta+'"]:not(:disabled)')||item.querySelector('[data-delta]:not(:disabled)')
    control?.focus({preventScroll:true});item.scrollIntoView({block:'nearest'})
    redrawRelay();return
  }
  case 'emptyBag':
    if(!confirmClear){confirmClear=true;el.textContent='确认清空';return}
    prefs.bag=[];clearRelay();persist();render();confirmClear=false;openSheet('relay');return
  case 'copyBrief':case 'export':{
    const {body,changed}=relayContent()
    if(changed||!body.trim())return
    const value=s.protect?inspectShare(body.trim(),s.words).plain:body.trim()
    send(a==='export'?'export':'copy',value)
    return
  }
 }
}
