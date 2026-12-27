const shapes = {
  home:'<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
  chats:'<path d="M19 12.2V7a3 3 0 0 0-3-3H5a3 3 0 0 0-3 3v7a3 3 0 0 0 3 3v4l5-4h6a3 3 0 0 0 3-3v-2Z"/><path d="M7 9h7M7 12.5h4"/>',
  chat:'<path d="M20.6 11.2c0 4.4-3.7 7.8-8.6 7.8a10 10 0 0 1-3.5-.6L3 20l1.6-4.8A7.3 7.3 0 0 1 3.4 11.2C3.4 6.9 7.2 3.5 12 3.5s8.6 3.4 8.6 7.7Z"/>',
  files:'<path d="M3 18V6a2 2 0 0 1 2-2h5l2.5 3H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10h18"/>',
  doc:'<path d="M5 20V4c0-1 .8-2 2-2h7l5 5v13a2 2 0 0 1-2 2H7c-1.2 0-2-1-2-2ZM13 2v6h6M9 12h6m-6 4h5"/>',
  book:'<path d="M4 18V6a3 3 0 0 1 3-3h12v14H7a2 2 0 0 0 0 4h12M8 7h7M18 17v4"/>',
  review:'<path d="M12 6C9 3.6 5 3.7 2 4.8V19a12 12 0 0 1 10 1 12 12 0 0 1 10-1V4.8c-4-1.3-7-1-10 1.2Zm0 0v14"/>',
  stars:'<path d="m12 2 3.05 6.35 6.95.96-5.07 4.9L18.17 21 12 17.75 5.83 21l1.24-6.79L2 9.31l6.95-.96Z"/>',
  pack:'<path d="m12 3 9.5 5-9.5 5-9.5-5 9.5-5Zm-9.5 9 9.5 5 9.5-5m-19 4 9.5 5 9.5-5"/>',
  find:'<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  history:'<path d="M3 10a9 9 0 1 1 1 6M3 4v6h6M12 7.5V13l3.5 2"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6.5V12l4 2"/>',
  left:'<path d="m14.5 5-7 7 7 7"/>',right:'<path d="m9.5 5 7 7-7 7"/>',down:'<path d="m6 9 6 6 6-6"/>',
  undo:'<path d="M19 12H4M11 5l-7 7 7 7"/>',next:'<path d="M4 12h15M13 5l7 7-7 7"/>',
  out:'<path d="m5 19 14-14M6 5h13v13"/>',
  add:'<path d="M12 4v16M4 12h16"/>', x:'<path d="M6 6l12 12M6 18 18 6"/>',
  check:'<path d="m4 12 5 5L20 6"/>', copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>',
  refresh:'<path d="M4 11a8 8 0 0 1 14-5l2 3M20 4v5h-5M20 13A8 8 0 0 1 6 18l-2-3m0 5v-5h5"/>',
  tune:'<path d="M3 7h4m5 0h9M3 17h9m5 0h4"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="14.5" cy="17" r="2.5"/>',
  lock:'<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M7 10V7a5 5 0 0 1 10 0v3M12 14v3"/>',
  hash:'<path d="M10 3 6 21M18 3 14 21M4 9h17M3 15h17"/>',
  lab:'<path d="M8 3h8m-6 0v7l-6 9c-.6 1 0 2 1.5 2h13c1.5 0 2-1 1.5-2l-6-9V3M7.5 14h9M11 17h.1M14.5 18h.1"/>',
  branch:'<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M6 3v12.5M8.5 17c6-1 9.5-3.5 9.5-8.5"/>',
  network:'<rect x="8.5" y="2.5" width="7" height="6" rx="1.3"/><rect x="2" y="15" width="7" height="6" rx="1.3"/><rect x="15" y="15" width="7" height="6" rx="1.3"/><path d="M12 9v3M5.5 15v-3h13v3"/>',
  terminal:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m6 9 3 3-3 3m6 0h5"/>',
  code:'<path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"/>',
  day:'<circle cx="12" cy="12" r="4.5"/><path d="M12 1v2M12 21v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4"/>',
  link:'<path d="M10 6l2-2a5.65 5.65 0 0 1 8 8l-3 3a6 6 0 0 1-8 0M14 18l-2 2a5.65 5.65 0 0 1-8-8l3-3a6 6 0 0 1 8 0"/>',
  save:'<path d="M5 4v16l7-4 7 4V4c0-1-1-2-2-2H7c-1 0-2 1-2 2Z"/>',
  expand:'<path d="M14 4h6v6M10 20H4v-6M4 20l6-6M20 4l-6 6"/>',
  fold:'<path d="M20 10h-6V4M4 14h6v6M10 14l-6 6M14 10l6-6"/>',
  export:'<path d="M12 3v12m-5-5 5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/>',
  plusbox:'<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M12 8v8m-4-4h8"/>',
  trash:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v6m4-6v6"/>',
  spark:'<path d="M10 3c0 6 3 9 8 9-6 0-8 3-8 9 0-6-3-9-8-9 5 0 8-3 8-9ZM19 2v6m-3-3h6"/>'
}
function icon(name,size=18,cls=''){return `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${shapes[name]||shapes.doc}</svg>`}
const logo=`<svg width="34" height="34" viewBox="0 0 34 34" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"><path d="M3.5 14v6M10.2 9v16M17 3.5v27M23.8 9v16M30.5 14v6"/></svg>`
function badge(ext){
 const [name,color]=ext==='pdf'?['PDF','#de5848']:ext==='html'||ext==='htm'?['</>','#dc7942']:ext==='md'?['M↓','#5086b6']:['xlsx','csv','tsv','numbers'].includes(ext)?[ext==='xlsx'?'XLS':ext.toUpperCase(),'#448f73']:['zip','gz','tar','tgz'].includes(ext)?['ZIP','#a38a59']:['docx','pages'].includes(ext)?['DOC','#4c83ce']:['png','jpg','webp','jpeg','svg'].includes(ext)?['IMG','#9473b6']:['pptx','key'].includes(ext)?['PPT','#dd703a']:[ext.slice(0,3).toUpperCase(),'#6d8693']
 return ext==='folder'?`<span class="folder">${icon('files',25)}</span>`:`<span class="fileicon" style="--file:${color}"><svg viewBox="0 0 26 32" fill="none"><path d="M3 1.5h13l8.5 8.25V28a2.5 2.5 0 0 1-2.5 2.5H4A2.5 2.5 0 0 1 1.5 28V4A2.5 2.5 0 0 1 4 1.5" stroke="currentColor" stroke-width="1.35" fill="currentColor" fill-opacity=".06"/><path d="M16 2v6a2 2 0 0 0 2 2h6" stroke="currentColor" stroke-width="1.3"/></svg><b>${esc(name)}</b></span>`
}
