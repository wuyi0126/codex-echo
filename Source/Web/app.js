'use strict'
const $=(s,root=document)=>root.querySelector(s)
const $$=(s,root=document)=>Array.from(root.querySelectorAll(s))
const send=(op,value='')=>window.webkit?.messageHandlers?.echo?.postMessage({op,value:String(value)})
const defaultPrefs=()=>({stars:[],bag:[],topics:[],due:{},pins:[],theme:'system',large:0,batch:false,seenDay:'',today:''})
let data=null,db=null,prefs=defaultPrefs(),sampleSession=null
const freshView=()=>({scope:'home',query:'',tab:0,days:0,kind:'',field:'',fresh:false,id:'',reading:false,outline:false})
let v=freshView(),stack=[],result=null,limit=60,reviewId='',sheet='',hotkey=false,loading=true,lastScan=0
let toastTimer,typing,editTopic='',confirmClear=false,returnFocus=null,composing=false,pendingCatalog=null
const darkSystem=matchMedia('(prefers-color-scheme: dark)')
const themes=[['system','跟随系统','auto'],['light','浅色','day'],['dark','深色','moon']]
function theme(){
 const dark=prefs.theme==='dark'||(prefs.theme==='system'&&darkSystem.matches)
 document.documentElement.dataset.theme=dark?'dark':'light'
}
darkSystem.addEventListener('change',theme)
function persist(){if(!sampleSession)send('prefs',JSON.stringify(prefs))}
function switchSample(){
 closeSheet()
 clearTimeout(typing);clearTimeout(toastTimer);$('#toast').classList.remove('show')
 composing=false
 if(!sampleSession){
   const sample=bookClubSample()
   sampleSession={data,db,prefs,reviewId,v,stack,position:rememberPosition(),relay:{...relayState}}
   clearRelay()
   prefs={...defaultPrefs(),...sample.preferences,theme:prefs.theme,large:prefs.large}
   data=sample.catalog;db=new Notebook(data,false)
   reviewId='';v=freshView();stack=[]
   chooseQuestion()
   render()
 }else{
   const restored=sampleSession
   sampleSession=null
   ;({data,db,prefs,reviewId,v,stack}=restored)
   Object.assign(relayState,restored.relay)
   theme();font();render();restorePosition(restored.position)
   applyPending()
 }
}
function toast(s){$('#toast').textContent=s;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),2200)}
function ib(action,id,name,tip,cls='',size=17){
 return `<button class="ib ${cls}" data-a="${action}" data-id="${esc(id)}" title="${esc(tip)}" aria-label="${esc(tip)}">${icon(name,size)}</button>`
}
function btn(action,label,name='',cls='',id=''){
 return `<button class="btn ${cls}" data-a="${action}" data-id="${esc(id)}">${name?icon(name,15):''}${esc(label)}</button>`
}
function selected(r){return prefs.stars.includes(r.id)}
function star(r){return ib('star',r.id,'stars',selected(r)?'取消星标':'添加星标',selected(r)?'lit':'')}
function add(r,mini=false){
 const inBag=prefs.bag.includes(r.id)
 return mini?ib('add',r.id,inBag?'check':'plusbox',inBag?'从接力单移除':'加入接力单',inBag?'ok':'',18):btn('add',inBag?'已加入':'加入接力单',inBag?'check':'pack',inBag?'added':'',r.id)
}
function startup(){
 window.receive=(event,value)=>{
    if(event==='preferences'){
      if(sampleSession){
        try{sampleSession.prefs={...sampleSession.prefs,...JSON.parse(value)}}catch{}
        return
      }
      try{prefs={...prefs,...JSON.parse(value)}}catch{}
      theme();font();render()
    }
    if(event==='shortcut'){hotkey=value;side();if(sheet==='settings')openSheet(sheet)}
    if(event==='data'){
      if(composing||sampleSession||sheet==='relay'){pendingCatalog=value;return}
      if($('#q')&&$('#q').value!==v.query)runSearch($('#q').value)
      data=JSON.parse(value)
      refreshDB()
    }
    if(event==='scanning'){loading=true;side()}
    if(event==='refreshed'){
      loading=false;lastScan=Date.now()
      if(sampleSession)return
      side()
      if(db&&v.scope==='home'&&$('#q')&&!$('#q').value){
        if(prefs.seenDay!==stamp(Date.now()))chooseQuestion()
        if(document.activeElement?.id!=='q'&&!sheet){let y=$('.home').scrollTop;home();$('.home').scrollTop=y}
      }
      if(sheet==='settings')openSheet(sheet);if(value)toast('已刷新本机索引')}
    if(event==='toast')toast(value)
    if(event==='settings'||event==='relay'){if(sheet===event)closeSheet();else openSheet(event)}
    if(event==='home'){closeSheet();go('home')}
    if(event==='search'){closeSheet();globalSearch()}
    if(event==='font'){prefs.large=value===0?0:Math.max(-2,Math.min(5,prefs.large+value));font();persist()}
 }
 theme();render();send('ready')
}
function refreshDB(){
 const focus=document.activeElement?.id==='q',sel=$('#q')?.selectionStart
 const position=rememberPosition()
 db=new Notebook(data,prefs.batch)
 if(!db.map.has(reviewId)||prefs.seenDay!==stamp(Date.now()))chooseQuestion()
 render()
 restorePosition(position)
 if(focus&&$('#q')){$('#q').focus();if(sel!=null)$('#q').setSelectionRange(sel,sel)}
}
function font(){document.body.style.setProperty('--fs',(15+prefs.large)+'px')}
const primary=[['home','工作台'],['chats','对话库'],['files','文件架'],['stars','星标收藏'],['pack','接力单']]
function side(){
 const count={chats:db?.threads.length,files:db?.files.length,stars:prefs.stars.filter(i=>db?.map.has(i)).length,pack:prefs.bag.filter(i=>db?.map.has(i)).length}
 $('#sidebar').innerHTML=`<button class="brand" data-a="nav" data-id="home" title="工作台  ⌘1">${logo}<b>回声</b><small>${sampleSession?'示例':'ECHO'}</small></button>
 <div class="side-scroll"><nav>${primary.map(([id,label])=>`<button data-a="nav" data-id="${id}" class="nav ${v.scope===id?'active':''}" ${id==='pack'?'title="将多段问答和文件整理成一份交接材料  ⌘J"':''}>${icon(id,18)}${label}${count[id]?`<small class="${id==='pack'?'counter':''}">${count[id]}</small>`:''}</button>`).join('')}</nav>
 <div class="side-label">我的专题 ${ib('newTopic','','add','新建专题','',15)}</div>
 <nav>${[...builtIn,...prefs.topics].map(t=>`<div class="topic"><button data-a="nav" data-id="${t.id}" class="nav ${v.scope===t.id?'active':''}"><i style="background:${t.color}"></i><span class="cut">${esc(t.name)}</span></button>${t.query?ib('editTopic',t.id,'tune','编辑专题','',14):''}</div>`).join('')}</nav></div>
 <footer><div class="sidebar-tools">${sampleSession?`<button class="sync leave-sample" data-a="sample">${icon('undo',15)}退出示例</button>`:`<button class="sync" data-a="settings"><i class="led ${loading?'loading':data?.errors||data?.limited?'warn':''}"></i>${loading?'整理中…':'本机索引'}${icon('tune',16)}</button>`}
 ${ib('cycleTheme','',themes.find(([id])=>id===prefs.theme)?.[2]||'auto','外观 · '+(themes.find(([id])=>id===prefs.theme)?.[1]||'跟随系统')+'，点按切换','theme-button',16)}</div>
 <button data-a="search" class="quick">${icon('find',14)} 快速搜索 <kbd>${hotkey?'⌥ ⌘ J':'⌘ K'}</kbd></button></footer>`
}
function searchbox(){
 const options=[['','全部内容'],['title',v.scope==='files'?'仅文件名':'标题与文件名']]
 if(v.scope!=='files')options.push(['question','仅提问'],['answer','仅回答'])
 const field=v.scope==='home'?'':`<select id="field" aria-label="搜索范围" class="${v.field?'limited':''}">${options.map(([id,label])=>`<option value="${id}" ${v.field===id?'selected':''}>${label}</option>`).join('')}</select>`
 return `<div class="search">${icon('find',21)}<input id="q" type="text" spellcheck="false" autocomplete="off" aria-label="搜索对话、回答和文件" maxlength="150" placeholder="搜索对话、回答和文件…" value="${esc(v.query)}">${v.query?ib('clear','','x','清空搜索','',16):'<kbd>⌘ K</kbd>'}${field}</div>`
}
function render(){
 clearTimeout(typing)
 side()
 if(v.scope==='home'){home();result=null}
 else {
   $('#main').innerHTML=`<div class="browse"><div class="top">${ib('back','','undo','返回  Esc','',19)}${searchbox()}${btn('relay','接力单'+(prefs.bag.length?' · '+prefs.bag.length:''),'pack','soft')}</div><div id="filters"></div><div class="split"><div id="results"></div><article id="detail"></article></div></div>`
   found()
 }
}
function label(title,more,id){
 return `<div class="section-label"><h2>${esc(title)}</h2>${more?`<button data-a="nav" data-id="${id}">${esc(more)} ${icon('right',13)}</button>`:''}</div>`
}
function pinButton(t){
 const pinned=prefs.pins.includes(t.id)
 return ib('pin',t.id,'pin',pinned?'取消置顶':'置顶到工作台',pinned?'pin pinned':'pin',15)
}
function sessionCard(t){
 const r=t.last,[ico,c]=glyph(t.title),n=db.assets(t).length
 return `<div class="session" tabindex="0" role="button" data-a="view" data-id="${r.id}" title="${esc(t.title)}"><div class="card-top"><i class="chip ${c}">${icon(ico,20)}</i><time>${date(r.time)}</time>${pinButton(t)}</div>
 <h3 class="cut">${esc(t.title)}</h3><div class="meta">${icon('chat',14)}${t.rows.length} 轮问答 ${n?`<span></span>${icon('files',14)}${n} 项文件`:''}${icon('next',16,'arr')}</div></div>`
}
function recentFiles(){
 if(!db)return []
 const recent=db.files.filter(r=>r.file.depth===1&&!['数据','媒体','文件夹'].includes(r.kind)&&!/config|validation|^readme/i.test(r.title))
 let list=[],used=new Set()
 for(let r of recent){if(used.has(r.file.root))continue;used.add(r.file.root);list.push(r)}
 const distinct=new Set(list)
 return [...list,...recent.filter(r=>!distinct.has(r))].slice(0,5)
}
function fileLine(r){
 return `<div role="button" tabindex="0" class="fileline" data-a="view" data-id="${r.id}" title="${esc(r.file.path)}">${badge(r.file.ext)}<div class="filelabel"><b class="cut">${esc(r.title)}</b><small class="cut">${esc(r.folder||r.parents[0]?.title||r.file.root.split('/').at(-1))}</small></div><time>${date(r.time)}</time><div class="file-tools">${ib('reveal',r.id,'files','在访达中显示')}${add(r,true)}</div></div>`
}
function chooseQuestion(next=false){
 if(!db)return
 const now=Date.now(),day=stamp(now),available=db.questions.filter(r=>!prefs.due[r.id]||prefs.due[r.id]<=now)
 const due=available.filter(r=>prefs.due[r.id]).sort((a,b)=>prefs.due[a.id]-prefs.due[b.id])
 let pos=available.findIndex(r=>r.id===reviewId)
 let choice=next?available[(pos+1)%available.length]:available.find(r=>prefs.seenDay===day&&prefs.today===r.id)||due[0]
 if(!choice&&available.length){
    let slot=prefs.seenDay&&prefs.seenDay!==day?Math.floor(now/dayMs)%available.length:0
    choice=available[slot]
 }
 reviewId=choice?.id||''
 if(reviewId){prefs.seenDay=day;prefs.today=reviewId;persist()}
}
function recall(){
 const r=db?.map.get(reviewId)
 return `<div class="recall"><div class="rec-top">${icon('review',18)}温故一问 ${r?ib('shuffle','','refresh','换一题','',16):''}</div>
 ${r?`<p class="question" role="button" tabindex="0" data-a="review">${esc(clean(r.turn.q))}</p>
 <div class="review-date">你在 ${dateLong(r.time)} 问过</div>
 <button class="reveal" data-a="review">揭晓回答 ${icon('next',16)}</button>`:`<p class="question">${!db?'正在找回你问过的好问题…':db.questions.length?'今天已经复习完了。':'有适合复习的提问时，会出现在这里。'}</p><button data-a="nav" data-id="chats" class="reveal">浏览对话 ${icon('next',16)}</button>`}
 <div class="orbits"></div></div>`
}
function dateLong(time){let d=new Date(time);return (d.getMonth()+1)+' 月 '+d.getDate()+' 日'}
function home(){
 const d=new Date(),h=d.getHours()
 const greeting=h<5?'夜深了':h<11?'早上好':h<14?'中午好':h<18?'下午好':'晚上好'
 const pinned=prefs.pins.map(id=>db?.byThread.get(id)).filter(Boolean)
 const recents=pinned.concat(db?.threads.filter(t=>!t.batch&&!pinned.includes(t))||[]).slice(0,3)
 const latest=recentFiles()
 $('#main').innerHTML=`<div class="home"><header class="hero">
 <div class="hero-inner">
 <div class="date">${d.getFullYear()} 年 ${d.getMonth()+1} 月 ${d.getDate()} 日 <i></i> 星期${'日一二三四五六'[d.getDay()]}</div>
 <h1>${greeting}，欢迎回来</h1>
 ${searchbox()}
 <div class="hints"><span>试试</span>${['设计','笔记',sampleSession?'书单':'Git','Markdown'].map(s=>`<button data-a="hint" data-id="${s}">${s}</button>`).join('')}</div>
 </div></header>
 <div class="pad">
 ${label('接着上次','全部对话','chats')}
 <div class="cards">${recents.length?recents.map(sessionCard).join(''):!db?'<div class="skeleton"></div>'.repeat(3):`<div class="first-use"><div>${icon('book',24)}<div><h3>还没有已完成的对话</h3><p>试试读书会示例，或到本机索引查看读取范围。</p></div></div>${btn('sample','体验示例','spark','primary')}${btn('settings','本机索引','tune')}</div>`}</div>
 <div class="lower"><section class="latest">${label('最近文件','全部文件','files')}${latest.length?latest.map(fileLine).join(''):!db?'<div class="skeleton"></div>':'<p class="empty-note">工作目录下的 outputs 文件会出现在这里。</p>'}</section>
 <section id="daily">${recall()}</section></div>
 </div></div>`
}
function scopeLabel(){
 return primary.find(a=>a[0]===v.scope)?.[1]||[...builtIn,...prefs.topics].find(t=>t.id===v.scope)?.name||'搜索'
}
function filters(){
 const tabs=['全部','对话','文件'],single=['files','chats'].includes(v.scope)||['question','answer'].includes(v.field)
 const choices=(items,selected)=>items.map(([key,label])=>`<option value="${key}" ${key===selected?'selected':''}>${label}</option>`).join('')
 $('#filters').innerHTML=`<h2 class="cut">${esc(scopeLabel())}</h2>${single?`<span class="count">${result.items.length}</span>`:`<div class="tabs">${tabs.map((s,i)=>`<button data-a="tab" data-id="${i}" class="${v.tab===i?'chosen':''}">${s} ${result.counts[i]}</button>`).join('')}</div>`}
 <div class="spacer"></div>
 ${v.scope==='files'||v.tab===2?`<select id="kind" aria-label="按类型筛选">${choices([['','全部类型'],...['文档','数据','压缩包','媒体','文件夹'].map(x=>[x,x])],v.kind)}</select>`:''}
 <select id="days" aria-label="按时间筛选">${choices([[0,'全部时间'],[1,'今天'],[7,'近 7 天'],[30,'近 30 天']],v.days)}</select>
 ${v.query?`<select id="sort" aria-label="排序">${choices([[0,'相关度'],[1,'最新优先']],Number(v.fresh))}</select>${ib('saveTopic','','save','把搜索词保存为专题')}`:''}`
}
function groupFor(id){return result?.items.find(o=>o.row.id===id||(v.scope!=='stars'&&o.row.type==='t'&&o.row.thread===db.map.get(id)?.thread))}
function found(){
 if(!db){$('#detail').innerHTML='<div class="blank">正在整理本机索引…</div>';return}
 result=db.results(v,prefs)
 const chosen=groupFor(v.id)
 if(!chosen)v.id=result.items[0]?.row.id||''
 limit=Math.max(60,result.items.indexOf(chosen)+5)
 filters(); listResults();detail();intoView()
}
function intoView(){ $('#results .current')?.scrollIntoView({block:'nearest'}) }
function titleHighlights(title,words){
 return highlight(title,v.field==='question'||v.field==='answer'?[]:words)
}
function listResults(){
 const selectedGroup=groupFor(v.id)
 $('#results').innerHTML=result.items.slice(0,limit).map(item=>{
   const r=item.row,isFile=r.type==='f',words=result.words
   let s=''
   if(isFile)s=(r.folder?r.folder+' · ':'')+(r.kind==='文件夹'?'文件夹':bytes(r.file.size))+' · '+(r.parents[0]?.title||r.file.root.split('/').at(-1))
   else s=snippet(v.field==='answer'||(v.field!=='question'&&words.some(w=>r.second.includes(w)&&!r.first.includes(w)))?r.turn.a:r.turn.q||r.turn.a,words,88)
   const suffix=isFile?r.file.ext.toUpperCase():words.length?(item.hits.length?item.hits.length+' 轮命中':'标题匹配'):r.thread.rows.length+' 轮问答'
   return `<button class="hit ${item===selectedGroup?'current':''}" data-a="select" data-id="${r.id}"><div class="hit-top">${isFile?icon('doc',15):icon('chat',15)}<time>${date(r.time)}</time>${selected(r)?icon('stars',13,'lit'):''}<small>${esc(suffix)}</small></div><h3>${titleHighlights(r.title,words)}</h3><div class="summary">${highlight(s,v.field==='title'?[]:words)}</div></button>`
 }).join('')+(result.items.length>limit?btn('more','再显示 60 项','','more'):'')
}
function noHits(){
 let stars=v.scope==='stars'&&!prefs.stars.length
 return `<div class="blank">${icon(stars?'stars':'find',36)}<h3>${stars?'把常用的答案留在这里':'没有找到匹配的内容'}</h3>
 <p>${stars?'在问答或文件旁点击星标，即可快速回看。':'试试缩短关键词，或放宽时间和类型筛选。'}</p>
 ${btn(stars?'seeChats':'resetScope',stars?'浏览对话':v.query?'保留关键词，搜索全部':'查看全部内容','','primary')}</div>`
}
function detail(reset=true){
 const r=db?.map.get(v.id)
 $('.split')?.classList.toggle('reading',v.reading&&!!r)
 let el=$('#detail')
 if(!el)return
 let scroll=reset?0:$('.reader')?.scrollTop||0
 el.innerHTML=!r?noHits():r.type==='f'?fileDetail(r):answerDetail(r)
 if($('.reader'))$('.reader').scrollTop=scroll
 const marks=$$(markSelector)
 if(marks.length){
    const bar=document.createElement('div')
    bar.className='occurrences'
    bar.innerHTML='<span class="mark-number">共 '+marks.length+' 处</span>'+ib('beforeMark','','left','上一处匹配　⇧⌘G','',14)+ib('afterMark','','right','下一处匹配　⌘G','',14)
    $('.detail-head .spacer').after(bar)
 }
}
function seekMark(delta){
 let marks=$$(markSelector)
 const old=$('.reader mark.focussed')
 let next=old?marks.indexOf(old)+delta:delta>0?0:marks.length-1
 const ids=groupFor(v.id)?.hits||[]
 if((next<0||next>=marks.length)&&ids.length>1){
   const start=ids.indexOf(v.id)
   const saved=v.id
   for(let step=1;step<=ids.length;step++){
     const id=ids[((start<0&&delta<0?0:start)+step*delta+ids.length)%ids.length]
     if(id===saved)break
     v.id=id;v.outline=false;detail()
     marks=$$(markSelector)
     if(marks.length)break
   }
   if(!marks.length){v.id=saved;detail();marks=$$(markSelector)}
   next=delta>0?0:marks.length-1
 }
 if(!marks.length)return
 next=(next+marks.length)%marks.length
 old?.classList.remove('focussed')
 marks[next].classList.add('focussed')
 marks[next].scrollIntoView({block:'center',inline:'nearest'})
 $('.mark-number').textContent=(next+1)+' / '+marks.length
}
function detailHeader(r,action){
 return `<div class="detail-head">${ib('expand','',v.reading?'fold':'expand',v.reading?'返回列表':'专注阅读')}<div class="spacer"></div>${r.type==='t'?pinButton(r.thread):''}${star(r)}${add(r)}${action}</div>`
}
function fileDetail(r){
 const f=r.file,folder=f.ext==='folder'
 const canOpen='pdf html htm md txt docx xlsx pptx csv tsv json png jpg jpeg webp mp4 mov mp3 m4a wav folder key numbers pages epub'.split(' ').includes(f.ext)
 const path=f.path.split('/').slice(0,-1).join('/')
 const siblings=(db.byFolder.get(f.root)||[]).filter(x=>x!==r&&x.file.path.startsWith((folder?f.path:path)+'/')).slice(0,10)
 return `${detailHeader(r,btn('reveal','访达中显示','files','primary',r.id))}<div class="reader">
 <div class="file-hero">${badge(f.ext)}<h2>${titleHighlights(r.title,result.words)}</h2><p>${esc(folder?'文件夹':f.ext.toUpperCase()+'  ·  '+bytes(f.size))}　修改于 ${stamp(r.time)}</p></div>
 <div class="path">${esc(f.path)}</div>
 <div class="rowbtns">${canOpen?btn('open',folder?'打开文件夹':'打开文件','out','primary',r.id):''}${btn('copyPath','复制路径','copy','',r.id)}</div>
 ${r.parents.length?`<h4>同一工作目录的对话</h4>${r.parents.map(t=>`<button class="linked" data-a="view" data-id="${t.last.id}">${icon('chats',17)}<span class="cut">${esc(t.title)}</span>${icon('right',14)}</button>`).join('')}`:''}
 ${siblings.length?`<h4>同目录文件</h4>${siblings.map(fileLine).join('')}`:''}</div>`
}
function roundList(item,current){
 return `<div class="round-list" role="group" aria-label="命中的问答轮次">${item.hits.map(id=>{
    const r=db.map.get(id),matchQ=v.field!=='answer'&&result.words.some(w=>r.first.includes(w))
    return `<button data-a="jumpRound" data-id="${id}" aria-current="${r===current}">
     <small>第 ${r.pos+1} 轮</small><span class="cut">${highlight(snippet(matchQ?r.turn.q:r.turn.a,result.words,62),result.words)}</span>
     ${r===current?icon('check',14):''}</button>`
 }).join('')}</div>`
}
function answerDetail(r){
 const t=r.thread,item=groupFor(r.id),words=result.words
 const matched=new Set(item?.hits||[])
 const options=t.rows.map((x,i)=>`<option value="${x.id}" ${x===r?'selected':''}>${words.length&&matched.has(x.id)?'● ':''}第 ${i+1} 轮 · ${esc(shortened(clean(x.turn.q||x.turn.a),58))}</option>`).reverse().join('')
 const linked=db.linked(r)
 return `${detailHeader(r,btn('resume','回原对话','out','primary',t.id))}
 <div class="reader">
 <div class="overline">${stamp(r.time)} · ${new Date(r.time).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})}　 / 　${t.rows.length} 轮问答</div>
 <h2>${titleHighlights(r.title,words)}</h2>
 ${t.rows.length>1?`<div class="switcher">
 <button class="ib" data-a="prevTurn" ${r.pos?'':'disabled'} title="上一轮">${icon('left',15)}</button>
 <select aria-label="切换问答轮次" id="turn">${options}</select>
 <button class="ib" data-a="nextTurn" ${r.pos===t.rows.length-1?'disabled':''} title="下一轮">${icon('right',15)}</button>
 ${matched.size>1?`<button class="btn mini" data-a="outline" aria-expanded="${v.outline}">${icon('list',14)} ${matched.size} 轮命中</button>`:''}</div>
 ${matched.size>1&&v.outline?roundList(item,r):''}`:''}
 ${r.turn.q?`<div class="ask">${highlight(r.turn.q,['title','answer'].includes(v.field)?[]:words)}</div>`:''}
 ${linked.length?`<div class="inline-files">${linked.slice(0,8).map(f=>`<button data-a="view" data-id="${f.id}" class="cut">${icon('link',14)} ${esc(f.title)}</button>`).join('')}</div>`:''}
 <div class="answer-line"><b>原回答</b>${btn('copyAnswer','复制回答','copy','ghost',r.id)}</div>
 <div class="prose">${markdown(r.turn.a,['title','question'].includes(v.field)?[]:words)}</div>
 ${db.assets(t).length?`<h4>工作目录产出 · ${db.assets(t).length}</h4>${db.assets(t).slice(0,6).map(fileLine).join('')}`:''}
 </div>`
}

// Render a small, closed set of Markdown tokens. No imported HTML, image URLs,
// navigation, embedded frames or arbitrary protocol handlers enter the WebView.
function markdown(raw,words=[]){
 try {
 const maths=[]
 const source=raw.replace(/(\x60{3}[\s\S]*?\x60{3}|\x60[^\x60\n]*\x60)|\\\[([\s\S]*?)\\\]|\\\(([\s\S]*?)\\\)|\$\$([\s\S]*?)\$\$|\$([^\s$][^$\n]{0,280}?)\$/g,
   (all,code,block,inline,dbl,one)=>{
      if(code)return all
      const tex=block??inline??dbl??one
      if(!tex||tex.length>1600)return all
      try {
        let html=katex.renderToString(tex,{displayMode:block!==undefined||dbl!==undefined,throwOnError:true,strict:'ignore',trust:false,maxExpand:250,maxSize:15,output:'html'})
        return '⌜M'+(maths.push(html)-1)+'⌟'
      }catch{return all}
   })
 const text=s=>highlight(s,words).replace(/⌜M(\d+)⌟/g,(m,n)=>maths[n]??m)
 const render=arr=>(arr||[]).map(tok=>{
    const child=()=>tok.tokens?render(tok.tokens):text(tok.text||'')
    switch(tok.type){
      case 'space': return ''
      case 'heading': return '<h3>'+child()+'</h3>'
      case 'paragraph':return '<p>'+child()+'</p>'
      case 'strong':return '<strong>'+child()+'</strong>'
      case 'em':return '<em>'+child()+'</em>'
      case 'del':return '<del>'+child()+'</del>'
      case 'br':return '<br>'
      case 'hr':return '<hr>'
      case 'code':return `<div class="codeblock">${ib('copyCode','','copy','复制代码','',14)}<pre><code>${highlight(tok.text,words)}</code></pre></div>`
      case 'codespan':return '<code>'+highlight(tok.text,words)+'</code>'
      case 'link':case 'image':{
         let url=tok.href||''
         try{url=decodeURIComponent(url)}catch{}
         const f=db.paths.get(url.replace(/^file:\/\//,'').split('#')[0])
         if(f)return `<button class="text-link" data-a="view" data-id="${f.id}">${text(tok.text||f.title)}</button>`
         if(/^https?:\/\//i.test(url))return `<button class="text-link" data-a="copyLink" data-id="${esc(url)}" title="复制链接 · ${esc(url)}">${text(tok.text||url)} ${icon('link',13)}</button>`
         return text(tok.text||url)
      }
      case 'list':{
        let tag=tok.ordered?'ol':'ul'
        return '<'+tag+'>'+tok.items.map(i=>'<li>'+(i.task?(i.checked?'☑ ':'☐ '):'')+render(i.tokens)+'</li>').join('')+'</'+tag+'>'
      }
      case 'blockquote':return '<blockquote>'+child()+'</blockquote>'
      case 'table':{
        const row=(a,tag)=>'<tr>'+a.map(c=>'<'+tag+'>'+render(c.tokens)+'</'+tag+'>').join('')+'</tr>'
        return '<div class="tbl"><table><thead>'+row(tok.header,'th')+'</thead><tbody>'+tok.rows.map(r=>row(r,'td')).join('')+'</tbody></table></div>'
      }
      case 'text':return child()
      default:return text(tok.text||tok.raw||'')
    }
 }).join('')
 return render(marked.lexer(source,{gfm:true}))
 }catch{return '<p style="white-space:pre-wrap">'+highlight(raw,words)+'</p>'}
}
const markSelector='.reader .ask mark,.reader .prose mark'
function rememberPosition(){
 return {home:$('.home')?.scrollTop,list:$('#results')?.scrollTop,reader:$('.reader')?.scrollTop,
   question:$('.ask')?.scrollTop,mark:$$(markSelector).indexOf($('.reader mark.focussed')),limit}
}
function restorePosition(p){
 if(!p)return
 if(result&&limit<p.limit){limit=p.limit;listResults()}
 for(const [selector,offset] of [['.home',p.home],['#results',p.list],['.reader',p.reader],['.ask',p.question]]){
   if(offset!=null&&$(selector))$(selector).scrollTop=offset
 }
 const marks=$$(markSelector)
 if(p.mark>=0&&marks[p.mark]){
   marks[p.mark].classList.add('focussed')
   $('.mark-number').textContent=(p.mark+1)+' / '+marks.length
 }
}
function go(scope,query='',id='',push=true){
 if(scope==='pack'){openSheet('relay');return}
 if(push&&(v.scope!=='home'||scope!=='search'))stack.push({view:{...v},position:rememberPosition()})
 if(scope==='home')stack=[]
 else if(stack.length>40)stack.shift()
 const field=prefs.topics.find(t=>t.id===scope)?.field||''
 v={...freshView(),scope,query,id,field}
 render()
}
function back(){
 if(sheet){closeSheet();return}
 if(v.reading){v.reading=false;detail(false);intoView();return}
 if(stack.length){const entry=stack.pop();v=entry.view;render();restorePosition(entry.position)}
 else go('home')
}
function globalSearch(){
 if(v.scope!=='home'&&(v.scope!=='search'||v.tab||v.days||v.field||v.reading))go('search')
 focusSearch()
}
function focusSearch(){let q=$('#q');if(q){q.focus();q.select();q.scrollIntoView({block:'nearest'})}}
function viewRow(id){
 let r=db?.map.get(id)
 if(!r)return
 go(r.type==='t'?'chats':'files','',id)
}
function pickRow(id){
 if(!db.map.has(id))return
 v.id=id;v.outline=false
 listResults();detail();intoView()
}
function runSearch(term){
 if(v.scope==='home'&&term.trim()){
    go('search',term)
    const box=$('#q');box.focus();box.setSelectionRange(term.length,term.length)
 }else if(v.scope!=='home'){
    v.query=term;v.id='';v.reading=false;v.outline=false
    const q=$('#q')
    if(q.value!==term)q.value=term
    const prev=q.nextElementSibling
    if(term&&!prev.matches('.ib'))prev.outerHTML=ib('clear','','x','清空搜索','',16)
    if(!term&&prev.matches('.ib'))prev.outerHTML='<kbd>⌘ K</kbd>'
    found()
    $('#results').scrollTop=0
 }
}
function applyPending(){
 if(!pendingCatalog||composing||sampleSession||sheet==='relay')return
 const value=pendingCatalog;pendingCatalog=null;window.receive('data',value)
}
function closeSheet(){
 if(!sheet)return
 sheet='';confirmClear=false;$('#overlays').innerHTML=''
 $('#main').inert=$('#sidebar').inert=false
 returnFocus?.focus({preventScroll:true});returnFocus=null
 applyPending()
}
function openSheet(name,id=''){
 if(!db&&name!=='settings'){toast('还在整理，稍等一下');return}
 clearTimeout(toastTimer);$('#toast').classList.remove('show')
 if(!sheet)returnFocus=document.activeElement
 if(name==='relay'&&sheet!=='relay'){
   relayState.protect=true
   relayState.preview=false
 }
 if(name!=='relay')confirmClear=false
 sheet=name
 applyPending()
 $('#main').inert=$('#sidebar').inert=true
 let title='',inner='',symbol=''
 if(sheet==='review'){
    let r=db.map.get(reviewId)
    if(!r){closeSheet();return}
    title='温故一问';symbol='review'
    inner=`<div class="panel-body"><div class="overline">${stamp(r.time)}　/　${esc(r.title)}</div><h2>${esc(clean(r.turn.q))}</h2>
    <div class="prose">${markdown(r.turn.a)}</div></div>
    <div class="bottom">${star(r)}${add(r,true)}${btn('view','看上下文','out','ghost',r.id)}<div class="spacer"></div>${btn('again','明天再看')}${btn('learned','7 天后再看','check','primary')}</div>`
 }else if(sheet==='relay'){
    title='接力单';symbol='pack'
    inner=relayPanel()
 }else if(sheet==='topic'){
    symbol='hash';editTopic=id
    const t=prefs.topics.find(t=>t.id===id)
    title=t?'编辑专题':'新建专题'
    inner=`<form class="panel-body form" id="topic-form"><label for="topic-name">专题名称</label><input id="topic-name" maxlength="26" required placeholder="例如：文档写作" value="${esc(t?.name||v.query.trim().slice(0,26))}">
    <label for="topic-q">关键词</label><input id="topic-q" maxlength="80" required placeholder="例如：Markdown 排版" value="${esc(t?.query||v.query.trim().slice(0,80))}"><p>自动收集符合全部关键词的问答和文件。用空格分隔多个关键词。</p></form>
    <div class="bottom">${t?btn('deleteTopic','删除专题','trash','ghost'):''}<div class="spacer"></div>${btn('dismiss','取消')}${btn('submitTopic','保存专题','check','primary')}</div>`
 }else if(sheet==='settings'){
    title='本机索引与设置';symbol='tune'
    let n=data?.threads.filter(t=>t.batch).length||0
    const note=data?.errors||data?.limited?'部分来源无法读取或超过扫描上限，请检查文件权限。':''
    inner=`<div class="panel-body settings">
    <div class="facts">${[[db?.threads.length,'对话'],[db?.turns.length,'问答'],[db?.files.length,'文件与目录']].map(([n,k])=>`<div><b>${n??'…'}</b>${k}</div>`).join('')}</div>
    <div class="setting"><div><b>示例工作台</b><p>${sampleSession?'示例的调整不会写入本机偏好。':'用虚构的读书会资料体验功能，暂时隐藏本机内容。'}</p></div>${btn('sample',sampleSession?'退出示例':'体验示例',sampleSession?'undo':'spark')}</div>
    ${sampleSession?'':`<div class="setting"><div><b>刷新索引</b><p>${loading?'正在整理…':('最近刷新 '+new Date(lastScan||Date.now()).toLocaleTimeString('zh-CN'))} · 窗口显示时每分钟检查一次</p></div>${btn('refresh','刷新','refresh')}</div>
    <div class="setting"><div><b>全局快速搜索　⌥ ⌘ J</b><p>再次按下可隐藏窗口。关闭窗口后仍可从菜单栏唤起。</p></div>${btn('shortcut',hotkey?'已开启':'开启',hotkey?'check':'',hotkey?'added':'')}</div>`}
    <div class="setting"><div><b>包含批量任务</b><p>识别到 ${n} 个自动创建的短任务或分支。</p></div>${btn('batch',prefs.batch?'已显示':'已隐藏',prefs.batch?'check':'',prefs.batch?'added':'')}</div>
    <div class="setting"><div><b>外观</b><p>可随 macOS 自动切换深浅色。</p></div><div class="segmented" role="group" aria-label="外观">${themes.map(([id,label,glyph])=>`<button data-a="theme" data-id="${id}" aria-pressed="${prefs.theme===id}">${icon(glyph,14)}${label}</button>`).join('')}</div></div>
    <div class="setting"><div><b>阅读字号</b><p>⌘ ＋ ／ ⌘ −　调整原回答的字号</p></div><div class="size">${btn('smaller','−')}${15+prefs.large}${btn('bigger','+')}</div></div>
    <h4>索引范围</h4><p>读取 ~/.codex/sessions 中已完成的本机会话及 session_index.jsonl 中的标题，跳过工具日志和子代理。单条提问与回答最多分别取 20 KB、60 KB。文件架收录 ~/Documents/Codex/日期/任务/outputs 下最多三层的常用文件名和路径，不读取文件正文。</p>
    <p>索引只在内存中保存。置顶、星标、接力条目编号、复习进度、专题和设置保存在本机。应用不会上传内容。部分常见密钥已遮盖，复制或导出前仍请核对。</p>
    <p class="warntext">${note}</p>
    <h4>键盘</h4><p>⌘ K　搜索　　⌘ J　接力单　　⌘ R　刷新　　⌘ 1　工作台<br>⌘ G　下一处匹配　　⇧ ⌘ G　上一处匹配<br>↑ ↓　切换结果　　Return　专注阅读　　Esc　返回</p>
    <div class="signature">${logo}回声 1.1　·　Echo for Mac</div>
    </div>`
 }
 $('#overlays').innerHTML=`<div class="shade"><section class="panel ${sheet}" role="dialog" aria-modal="true" aria-label="${title}"><div class="panel-head">${icon(symbol,20)}<h2>${title}</h2><div class="spacer"></div>${ib('dismiss','','x','关闭')}</div>${inner}</section></div>`
 if(sheet==='relay')redrawRelay()
 if(sheet==='topic')$('#topic-name').focus()
 else $('.panel-head .ib')?.focus({preventScroll:true})
}
function saveTopic(){
 const name=$('#topic-name').value.trim(),query=$('#topic-q').value.trim()
 if(!name||!parts(query).length){toast('请填写专题名称和关键词');return}
 let id=editTopic||'topic'+Date.now()
 const field=editTopic?prefs.topics.find(t=>t.id===id)?.field||'':v.field
 let t={id,name,query,field,color:'#8695aa'}
 if(editTopic)prefs.topics=prefs.topics.map(i=>i.id===id?t:i)
 else prefs.topics.push(t)
 persist();closeSheet();go(id)
}
function flip(key,id){
 if(!db?.map.has(id)&&!prefs[key].includes(id))return
 let arr=prefs[key]
 prefs[key]=arr.includes(id)?arr.filter(t=>t!==id):arr.concat(id)
 if(key==='bag'){
   confirmClear=false
   if(sheet!=='relay')toast(prefs[key].includes(id)?'已加入接力单 · ⌘ J 查看':'已从接力单移除')
 }
 persist();side()
 if(sheet==='relay'||sheet==='review'){
    const scroller=sheet==='relay'?'.basket':'.panel-body'
    const scroll=$(scroller)?.scrollTop||0
    openSheet(sheet)
    if($(scroller))$(scroller).scrollTop=scroll
 }
 if(v.scope==='stars'&&key==='stars')found()
 else if(v.scope!=='home'){
   let s=$('#results').scrollTop
   listResults();$('#results').scrollTop=s;detail(false)
   const b=$('.top [data-a="relay"]');if(b)b.outerHTML=btn('relay','接力单'+(prefs.bag.length?' · '+prefs.bag.length:''),'pack','soft')
 }else if(key==='bag'){
    $$('.file-tools [data-a="add"]').forEach(b=>{if(b.dataset.id===id)b.outerHTML=add(db.map.get(id),true)})
 }
}
function action(el){
 const {a,id}=el.dataset,cur=db?.map.get(v.id)
 switch(a){
  case 'sample':switchSample();break
  case 'nav':closeSheet();go(id);break
  case 'hint':go('search',id);break
  case 'back':back();break
  case 'view':closeSheet();viewRow(id);break
  case 'select':pickRow(id);break
  case 'search':globalSearch();break
  case 'clear':runSearch('');focusSearch();break
  case 'seeChats':closeSheet();go('chats');break
  case 'seeFiles':closeSheet();go('files');break
  case 'resetScope':go('search',v.query);break
  case 'more':limit+=60;listResults();break
  case 'tab':v.tab=+id;v.kind='';v.id='';v.reading=false;v.outline=false;found();break
  case 'expand':v.reading=!v.reading;detail(false);intoView();break
  case 'beforeMark':case 'afterMark':seekMark(a==='beforeMark'?-1:1);break
  case 'prevTurn':case 'nextTurn':{
    const row=cur?.thread?.rows[cur.pos+(a==='prevTurn'?-1:1)]
    if(row){
      if(v.scope==='stars')viewRow(row.id)
      else {v.id=row.id;detail()}
    }
    break
  }
  case 'outline':{
    v.outline=!v.outline
    detail(false)
    const active=$('.round-list [aria-current=true]')
    if(active)active.parentElement.scrollTop=active.offsetTop-active.parentElement.offsetTop-20
    return
  }
  case 'jumpRound':v.id=id;v.outline=false;detail();break
  case 'pin':{
    if(!db?.byThread.has(id))return
    const active=prefs.pins.includes(id)
    prefs.pins=prefs.pins.filter(pid=>pid!==id&&data.threads.some(t=>t.id===pid))
    if(!active&&prefs.pins.length>=3){toast('工作台最多置顶 3 个对话，请先取消一个');return}
    if(!active)prefs.pins.unshift(id)
    persist()
    if(v.scope==='home'){const pos=rememberPosition();home();restorePosition(pos)}
    else el.outerHTML=pinButton(db.byThread.get(id))
    toast(active?'已取消置顶':'已置顶到工作台')
    break
  }
  case 'star':flip('stars',id);break
  case 'add':flip('bag',id);break
  case 'open':case 'reveal':case 'resume':
    if(sampleSession)toast('这是虚构示例，无法打开原始资料')
    else send(a,id)
    break
  case 'copyCode':send('copy',el.parentElement.querySelector('code').textContent);break
  case 'copyPath':send('copy',db.map.get(id).file.path);break
  case 'copyLink':send('copy',id);break
  case 'copyAnswer':send('copy',db.map.get(id).turn.a);break
  case 'previewDraft':case 'editDraft':case 'regenerate':case 'undoDraft':
  case 'protect':case 'moveSource':case 'keepDraft':case 'copyBrief':case 'export':case 'emptyBag':
    relayAction(a,id,el);break
  case 'relay':case 'settings':case 'review':openSheet(a);break
  case 'shuffle':{
    const old=reviewId;chooseQuestion(true);$('#daily').innerHTML=recall()
    if(old===reviewId)toast('今天还有这一题')
    break
  }
  case 'again':case 'learned':
    prefs.due[reviewId]=dayStart(Date.now())+dayMs*(a==='again'?1:7);persist()
    closeSheet();chooseQuestion(true);$('#daily').innerHTML=recall();toast(a==='again'?'明天再看这题':'已安排 7 天后复习');break
  case 'newTopic':case 'saveTopic':openSheet('topic');break
  case 'editTopic':openSheet('topic',id);break
  case 'submitTopic':saveTopic();break
  case 'deleteTopic':
    prefs.topics=prefs.topics.filter(t=>t.id!==editTopic);persist();closeSheet();if(v.scope===editTopic)go('home');else side();break
  case 'dismiss':closeSheet();break
  case 'cycleTheme':{
    const current=document.documentElement.dataset.theme
    prefs.theme=current==='light'?'dark':'light'
    theme();persist();side()
    toast(prefs.theme==='dark'?'已切换为深色外观':'已切换为浅色外观')
    break
  }
  case 'theme':
    prefs.theme=id;theme();persist();side()
    $$('[data-a="theme"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===id)))
    break
  case 'shortcut':send('shortcut',hotkey?'off':'on');break
  case 'refresh':send('refresh');break
  case 'batch':prefs.batch=!prefs.batch;persist();refreshDB();openSheet('settings');break
  case 'bigger':case 'smaller':window.receive('font',a==='bigger'?1:-1);openSheet('settings');break
 }
}
document.addEventListener('click',e=>{
 if(e.target.classList.contains('shade')){closeSheet();return}
 if(e.target.matches('.search,.search>kbd,.search>svg')||e.target.closest('.search>svg')){$('#q').focus();return}
 let el=e.target.closest('[data-a]')
 if(el&&!el.disabled)action(el)
})
document.addEventListener('change',e=>{
 const key=e.target.id,val=e.target.value
 if(key==='field'){
    v.field=val;v.reading=false;v.id='';v.outline=false
    if(val==='question'||val==='answer'){v.tab=0;v.kind=''}
    e.target.classList.toggle('limited',!!val)
    found();$('#results').scrollTop=0;$('#q').focus()
 }else if(['kind','days','sort'].includes(key)){
    if(key==='sort')v.fresh=!!Number(val);else v[key]=key==='days'?+val:val
    v.reading=false;v.id='';found()
 }else if(key==='turn'){if(v.scope==='stars')viewRow(val);else {v.id=val;detail()}}
})
document.addEventListener('input',e=>{
 const key=e.target.id,value=e.target.value
 if(key==='q'&&!e.isComposing){
    clearTimeout(typing)
    typing=setTimeout(()=>{if(e.target.isConnected)runSearch(value);applyPending()},75)
 }
 if(['goal','brief','private-words'].includes(key))relayInput(key,value)
})
document.addEventListener('compositionstart',e=>{
 if(e.target.id==='q'){composing=true;clearTimeout(typing)}
})
document.addEventListener('compositionend',e=>{
 if(e.target.id!=='q')return
 composing=false;clearTimeout(typing)
 typing=setTimeout(()=>{if(e.target.isConnected)runSearch(e.target.value);applyPending()},85)
})
document.addEventListener('submit',e=>{e.preventDefault();if(e.target.id==='topic-form')saveTopic()})
document.addEventListener('keydown',e=>{
 if(e.isComposing||e.keyCode===229)return
 const key=e.key,el=e.target
 if(key==='Escape'){e.preventDefault();if(!sheet&&v.scope==='home'){clearTimeout(typing);$('#q').value='';$('#q').blur();return}back();return}
 if(e.metaKey&&!e.altKey){
    if(!sheet&&key.toLowerCase()==='g'){e.preventDefault();seekMark(e.shiftKey?-1:1);return}
    const op={'k':'search','j':'relay','1':'home',',':'settings'}[key.toLowerCase()]
    if(op){e.preventDefault();window.receive(op);return}
    if(key.toLowerCase()==='r'){e.preventDefault();send('refresh');return}
 }
 if(sheet){
   if(key==='Tab'){
     const list=$$('.panel button,.panel input,.panel textarea,.panel select,.panel [tabindex="0"]').filter(b=>!b.disabled&&b.getClientRects().length)
     if((el===list.at(-1)&&!e.shiftKey)||(el===list[0]&&e.shiftKey)){e.preventDefault();list[e.shiftKey?list.length-1:0].focus()}
   }
   if(sheet==='topic'&&key==='Enter'&&el.tagName==='INPUT'){e.preventDefault();saveTopic()}
   return
 }
 if((key==='Enter'||key===' ')&&el.matches('[role=button]')){e.preventDefault();action(el);return}
 if(el.tagName==='SELECT'||(el.tagName==='BUTTON'&&!el.matches('.hit')))return
 if(el.id==='q'&&['Enter','ArrowDown','ArrowUp'].includes(key)&&el.value!==v.query){clearTimeout(typing);runSearch(el.value)}
 if(!result?.items.length)return
 if(key==='ArrowUp'||key==='ArrowDown'){
    e.preventDefault()
    let idx=result.items.indexOf(groupFor(v.id))
    let i=Math.max(0,Math.min(result.items.length-1,idx+(key==='ArrowUp'?-1:1)))
    if(i>=limit)limit+=60
    pickRow(result.items[i].row.id)
 }else if(key==='Enter'){
    e.preventDefault();v.reading=!v.reading;detail(false);intoView();$('#q')?.blur()
 }
})
startup()
