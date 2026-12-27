// Exercise the same built-in example as a new user in the verification build.
const W=window,D=document,$=q=>D.querySelector(q),all=q=>Array.from(D.querySelectorAll(q))
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const style=D.createElement('style')
style.textContent='*{transition:none!important;animation:none!important}'
D.head.appendChild(style)
function check(value,name){if(!value)throw new Error(name)}
function hit(q){check($(q),q);$(q).click()}
function change(q,value){const input=$(q);input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}))}
async function shot(name){
 await D.fonts.ready
 await wait(440)
 check($('.leave-sample')&&!D.body.innerText.includes('@')&&!$('#toast.show'),'unverified scene '+name)
 W.webkit.messageHandlers.echo.postMessage({op:'shot',value:name})
 await wait(850)
}
W.receive('preferences',JSON.stringify({theme:'light'}))
W.receive('shortcut',true)
hit('[data-a="settings"]')
hit('.settings [data-a="sample"]')
check(all('.session').length===3&&$('.question').innerText.includes('表格'),'workspace')
await shot('home')
hit('[data-a="cycleTheme"]')
await wait(2350)
check(D.documentElement.dataset.theme==='dark','night')
await shot('night')
hit('[data-a="cycleTheme"]')
change('#q','Markdown 表格')
await wait(2350)
check($('.ask').innerText.includes('页码')&&$('.reader table')&&$('.inline-files button'),'answer')
await shot('answer')
hit('[data-a="outline"]')
check(all('.round-list button').length===2,'match list')
await shot('rounds')
hit('[data-a="outline"]')
hit('.detail-head [data-a="add"]')
hit('.inline-files button')
check($('.file-hero h2').innerText==='读书会手册.md'&&$('.linked'),'related files')
await wait(2350)
await shot('search')
hit('.detail-head [data-a="add"]')
hit('.linked[data-id="t-5-0"]')
hit('.detail-head [data-a="add"]')
hit('[data-a="nav"][data-id="home"]')
hit('[data-a="nav"][data-id="pack"]')
change('#goal','把书单和摘录整理成一页读书会手册，方便周末讨论。')
const draft=$('#brief').value
check(all('.basket-item').length===3&&draft.includes('读书会手册.md'),'selection')
const sources=draft.split('\n').filter(x=>x.startsWith('本机路径：')||x.startsWith('来源：'))
change('#brief','# 周末读书会手册\n\n## 排版约定\n- 书名靠左，章节居中，页码靠右。\n- 完整摘录放在表格下方，每段配一个讨论问题。\n\n## 待确认\n核对《山间来信》第三章第 42 页的摘录。\n\n'+sources.join('\n'))
hit('[data-a="previewDraft"]')
check(all('#share-preview mark').length===3&&!/codex:|\/demo/.test($('#share-preview').textContent),'private preview')
await shot('brief')
return 'sample workspace, night, search, rounds, files, handoff'
