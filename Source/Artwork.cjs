// Original landscape and macOS icon. Run only when editing the illustration.
const {createCanvas}=require('@napi-rs/canvas'),fs=require('fs')
let seed=1126
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
let c,g
const setup=(w,h,k)=>{c=createCanvas(w*k,h*k);g=c.getContext('2d');g.scale(k,k);g.lineJoin='round';g.lineCap='round'}
function grad(x1,y1,x2,y2,stops){const a=g.createLinearGradient(x1,y1,x2,y2);for(let i=0;i<stops.length;i++){let s=stops[i];if(Array.isArray(s))a.addColorStop(...s);else a.addColorStop(i/(stops.length-1),s)}return a}
function poly(fill,pts,stroke='',w=1){g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));if(fill){g.fillStyle=fill;g.closePath();g.fill()}if(stroke){g.lineWidth=w;g.strokeStyle=stroke;g.stroke()}}
const line=(color,pts,w=1)=>poly('',pts,color,w)
function rect(x,y,w,h,s){g.fillStyle=s;g.fillRect(x,y,w,h)}
function circ(x,y,r,s,t='',l=.5){g.beginPath();g.arc(x,y,r,0,2*Math.PI);if(s){g.fillStyle=s;g.fill()}if(t){g.strokeStyle=t;g.lineWidth=l;g.stroke()}}
function noise(a){
 const d=g.getImageData(0,0,c.width,c.height),p=d.data
 for(let i=0;i<p.length;i+=4){let n=(rand()+rand()+rand()-1.5)*a;for(let j=0;j<3;j++)p[i+j]+=n}
 g.save();g.resetTransform();g.putImageData(d,0,0);g.restore()
}
function branch(x,y,h,col){
 const lean=(rand()-.5)*.09
 rect(x-.012*h,y-h,h*.024,h,col)
 let pts=[[x,y-h*1.04]]
 for(let i=0;i<24;i++) {
  let u=(i+1)/24,w=h*(.026+.13*u)*(.55+rand()*.8)*(i%2?.7:1)
  const mid=x+h*lean*(1-u)
  pts.push([mid+w,y-h*(1-u*.9)])
  pts.unshift([mid-w*(.62+rand()*.68),y-h*(1-u*.9)])
 }
 poly(col,pts)
}
function ridge(pts,s,rough,tree=0,tint=s,bottom=275) {
 let a=[]
 function recurse(x,y,r,b,l){
  if(r-x<1){a.push([x,y]);return}
  let mid=(x+r)/2,v=(y+b)/2+(rand()-.5)*l
  recurse(x,y,mid,v,l*.64);recurse(mid,v,r,b,l*.64)
 }
 for(let i=1;i<pts.length;i++)recurse(...pts[i-1],...pts[i],rough)
 let p=[...a,pts.at(-1),[pts.at(-1)[0],bottom],[pts[0][0],bottom]]
 poly(s,p)
 if(tree){for(let [x,y] of a)if(rand()<.56)branch(x,y+1,(rand()**2+.16)*tree,tint)}
 return p
}
setup(1040,266,3)
rect(0,0,1040,266,grad(0,0,0,220,['#f5e7cf','#fae7c6','#ffe2b6','#f8bb81']))
let sky=g.createRadialGradient(745,105,28,745,105,233)
sky.addColorStop(0,'#fff4c9');sky.addColorStop(.6,'#fff4d440');sky.addColorStop(1,'rgba(255,224,184,0)')
rect(460,0,580,260,sky)
for(let j=0;j<30;j++){
 let x=435+rand()*650,y=46+rand()*81,w=4+rand()*65
 for(let i=0;i<8;i++)rect(x-rand()*25,y+rand()*4,w*rand()*1.4,rand()*.9,'#fffbec80')
}
for(let r of [57,79,108,143,184,235,293]){
 circ(745,100,r,'','#fdf6dcbe',.85)
}
circ(745,100,44,grad(0,56,0,144,['#f67842','#ff9452','#ffa562']))
for(let j=0;j<15;j++){let x=637+rand()*162,y=97+rand()*29;rect(x,y,5+rand()*65,rand()*1.2,'#fff2d4aa')}
ridge([[300,159],[482,92],[543,101],[569,88],[588,100],[611,82],[661,119],[678,113],[723,133],[744,125],[755,132],[799,107],[833,119],[878,75],[903,83],[947,66],[1039,108],[1059,130]],grad(0,85,0,170,['#eab088','#ffdca5']),11)
ridge([[358,116],[406,61],[451,90],[519,115],[535,104],[595,139],[621,120],[688,149],[729,140],[787,164],[824,138],[879,114],[903,139],[972,111],[1050,129]],grad(0,107,0,178,['#d99169','#ffcc92']),8)
ridge([[458,166],[527,134],[589,131],[637,154],[686,142],[741,164],[764,148],[794,139],[861,108],[922,131],[1010,99],[1060,100]],grad(0,113,0,188,['#bd816b','#f8bb87']),10,2)
ridge([[346,125],[432,102],[486,133],[555,142],[616,161],[654,166],[695,179],[750,184],[769,176],[828,162],[859,150],[932,132],[964,107],[990,117],[1042,113]],grad(0,122,0,188,['#8b7765','#e8a578']),6,4)
rect(0,184,1040,90,grad(0,183,0,275,['#ffe0ad','#ecad77','#8c9380']))
for(let i=0;i<440;i++){
 let y=183+rand()*85,x=480+rand()*500
 rect(x,y,rand()*35,.3+rand()*.6,rand()<.53?'#fff2ce7d':'#a563423d')
}
for(let i=0;i<165;i++){let y=184+rand()*77,x=745+((rand()+rand()+rand())-1.5)*(y-150)*.8;rect(x,y,rand()*16+.5,.2+rand()*.88,'#fff7cbd8')}
ridge([[290,93],[450,120],[475,139],[509,151],[568,162],[626,178],[649,187],[684,190],[706,194]],grad(0,149,0,203,['#717a6c','#b68567']),3,5,undefined,194)
ridge([[798,188],[850,177],[894,151],[960,134],[1022,108],[1050,114]],grad(0,155,0,198,['#526961','#78816b']),5,6,undefined,188)
ridge([[316,127],[396,142],[442,134],[489,166],[531,183],[579,190],[619,207],[667,211],[684,215]],grad(0,179,0,216,['#46675d','#75816c']),4,9,undefined,215)
ridge([[333,165],[455,171],[504,192],[569,204],[602,215],[645,224],[665,232],[717,241],[725,244]],grad(0,175,0,244,['#395e54','#526960']),3,12,undefined,244)
ridge([[759,221],[808,211],[856,180],[904,162],[962,167],[1013,150],[1050,141]],grad(0,152,0,218,['#526c60','#475f56']),4,8,undefined,221)
ridge([[680,268],[735,253],[785,229],[817,219],[855,205],[883,191],[928,185],[963,188],[1003,199],[1050,176]],'#244b46',6,5)
ridge([[318,170],[443,183],[485,204],[543,218],[596,233],[630,237],[662,248],[705,260],[754,268]],'#224840',5,16)
for(let [x,y,h] of [[541,228,36],[562,236,49],[585,244,32],[613,248,26],[624,251,38],[655,262,18],[599,246,25],[795,242,27],[805,232,39],[824,219,20],[1008,207,78],[1032,204,110],[984,210,55],[966,205,30],[848,213,26]])branch(x,y,h,'#1a423e')
const ink='#173d3a',dark='#11332f',warm='#ffca72'
function hut(x,y,w,h){
 rect(x,y-h,w,h,ink);poly('#b96038',[[x-4,y-h],[x+5,y-h-8],[x+w-6,y-h-8],[x+w+3,y-h]])
 rect(x-3,y-h,w+6,2,dark);rect(x+6,y-h+4,w-12,h*.31,warm)
 for(let i=10;i<w-5;i+=5)rect(x+i,y-h+4,1,h*.31,ink)
}
hut(931,194,30,14);hut(859,204,23,12)
function dish(x,y,scale,angle){
 g.save();g.translate(x,y);g.scale(scale,scale)
 // Lattice mount, counterweight and antenna feed
 poly(ink,[[-17,1],[-7,-30],[-4,-50],[7,-50],[9,-30],[18,1],[12,1],[1,-26],[-11,1]])
 line(ink,[[-12,0],[10,-22],[-9,-22],[11,0]],1.8);rect(-19,-2,40,4,ink)
 rect(-11,-35,24,8,ink);line('#f8a263',[[-10,-35],[-11,-29]],1)
 g.translate(0,-46);g.rotate(angle)
 circ(3,2,7,dark)
 g.beginPath();g.moveTo(-43,-22);g.bezierCurveTo(-32,13,32,13,43,-22);g.closePath();g.fillStyle=ink;g.fill()
 for(let a=-38;a<39;a+=9.5){g.beginPath();g.moveTo(a,-21);g.quadraticCurveTo(a*.78,-2,a*.26,2);g.lineWidth=.45;g.strokeStyle='#cdac77';g.stroke()}
 for(let a of [-40,-16,40])line(ink,[[a,-22],[0,-52]],1.3)
 line(dark,[[-44,-22],[44,-22]],2.7);line('#ff9c52',[[-43,-23],[43,-23]],.8)
 rect(-3,-55,6,9,dark);circ(0,-56,1.5,'#ed6833')
 g.restore()
}
dish(908,192,1,-.65)
dish(960,195,.44,-.51)
line(ink,[[849,201],[849,158]],1.3)
for(let y of [164,173,180])line(ink,[[845,y],[853,y]],1.3)
circ(849,158,1.2,'#ff7048')
for(let i=0;i<2;i++){
 g.beginPath();g.moveTo(849,170+i*5);g.quadraticCurveTo(874,190+i*5,899,167+i*4);g.strokeStyle=ink;g.lineWidth=.6;g.stroke()
}
ridge([[690,282],[765,260],[804,251],[862,214],[905,208],[932,204],[980,195],[1041,176]],'#133a37',7,8)
for(let [x,y,h] of [[998,228,67],[1017,236,98],[1038,235,77],[818,255,39],[835,253,52],[791,261,31],[858,240,21],[967,242,45],[571,275,48],[551,263,65],[612,268,35],[636,275,29]]){
 branch(x,y,h,dark)
}
ridge([[391,163],[477,192],[520,214],[591,247],[646,261],[710,277]],dark,9,11)
for(let [x,y,r] of [[636,74,5],[657,62,6],[669,78,3.5],[688,56,3.5],[805,103,4]]){
 g.beginPath();g.moveTo(x-r,y-2);g.quadraticCurveTo(x-1,y-1,x,y+1.2);g.quadraticCurveTo(x+1,y-2,x+r,y-3);g.lineWidth=1;g.strokeStyle='#47615b';g.stroke()
}
rect(0,0,1040,266,grad(10,50,645,50,[[0,'#faf7ef'],[.45,'#faf7ef'],[.6,'#faf7effb'],[.71,'#faf7efe0'],[.81,'#faf7ef94'],[.9,'#faf7ef2e'],[1,'#faf7ef00']]))
noise(9)
fs.writeFileSync('Source/Web/valley.jpg',c.toBuffer('image/jpeg',92))
const preview=createCanvas(1040,266)
preview.getContext('2d').drawImage(c,0,0,1040,266)
fs.writeFileSync('.build/valley.png',preview.toBuffer('image/png'))
// Squircle with a radiating signal shaped like three ridgelines.
setup(1024,1024,1)
g.beginPath();g.roundRect(70,70,884,884,205)
g.save();g.fillStyle='#2226';g.shadowColor='#101c2655';g.shadowBlur=26;g.shadowOffsetY=16;g.fill();g.restore()
g.clip()
rect(60,60,910,910,grad(0,60,0,954,['#ff9f60','#f46930','#de421f']))
circ(512,512,365,'','#ffb58988',5);circ(512,512,313,'','#ffdcab66',4)
circ(512,512,260,'','#fff0e155',4)
for(let i=0;i<5;i++){
 let h=[70,153,218,153,70][i],x=512+(i-2)*111
 g.beginPath();g.moveTo(x,512-h);g.lineTo(x,512+h)
 g.strokeStyle='#fff8e9';g.lineWidth=75;g.stroke()
}
fs.writeFileSync('.build/icon.png',c.toBuffer('image/png'))
