/* BPHL XI Map Layout Studio — integrated Leaflet editor */
(function(){
'use strict';
const $=id=>document.getElementById(id), root=$('mapLayoutStudio'), page=$('mlsPage'), frame=$('mlsMapFrame'), objects=$('mlsObjects');
if(!root||!page||!frame||!objects||typeof map==='undefined'||!map||!window.L)return;
const KEY='bphl11.map-layout-studio.v1', paper={A3:[420,297],A4:[297,210]};
let model=null,selected=null,history=[],future=[],opened=false,placeholder=null,oldParent=null,oldNext=null,oldStyle='',oldClass='',drag=null,gridSvg=null;
const uid=()=> 'obj-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6);
const copy=x=>JSON.parse(JSON.stringify(x));
const esc=x=>String(x??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const escA=x=>esc(x).replace(/'/g,'&#39;');
const size=()=>{let a=paper[model.paper]||paper.A3;return model.orientation==='portrait'?[a[1],a[0]]:a};
const defaults=()=>({paper:'A3',orientation:'landscape',frame:{x:4,y:16,w:92,h:75},items:[
{id:uid(),type:'title',name:'Judul peta',text:'PETA INFORMASI SPASIAL',x:20,y:3,w:60,h:6,fontSize:18,bold:true,align:'center'},
{id:uid(),type:'subtitle',name:'Instansi',text:'BALAI PENGELOLAAN HUTAN LESTARI WILAYAH XI BANJARBARU',x:18,y:10,w:64,h:4,fontSize:9,align:'center'},
{id:uid(),type:'north',name:'Arah utara',text:'N',x:5,y:18,w:7,h:13,fontSize:28,align:'center'},
{id:uid(),type:'scale',name:'Skala grafis',text:'',x:79,y:18,w:16,h:10,fontSize:9,align:'center'},
{id:uid(),type:'legend',name:'Legenda',text:'HL|#58a832\nHPT|#a4dc42\nHP|#f3e94e\nHPK|#d66bdd\nHK|#9250d3',x:79,y:72,w:16,h:18,fontSize:9,align:'left'},
{id:uid(),type:'metadata',name:'Metadata',text:'Sumber: Informasi Spasial BPHL Wilayah XI Banjarbaru\nGrid: WGS 84 (EPSG:4326)\nBasemap: Web Mercator (EPSG:3857)',x:3,y:92,w:94,h:5,fontSize:7,align:'left'},
{id:uid(),type:'inset',name:'Peta indeks',text:'INDONESIA · KALIMANTAN SELATAN',x:4,y:72,w:18,h:16,fontSize:8,align:'center'}
]});
function say(t){$('mlsStatus').textContent=t}
function niceStep(span,kind){const raw=span/(kind==='utm'?7:6),p=10**Math.floor(Math.log10(raw)),n=raw/p;return (n>=5?5:n>=2?2:1)*p}
function drawGrid(){
 if(!gridSvg)return;gridSvg.replaceChildren();const mode=$('mlsGridMode').value,zone=Number($('mlsGridZone').value)||50;if(mode==='none')return;
 const w=frame.clientWidth,h=frame.clientHeight;if(!w||!h)return;
 gridSvg.setAttribute('viewBox','0 0 '+w+' '+h);const b=map.getBounds(),lon0=b.getWest(),lon1=b.getEast(),lat0=b.getSouth(),lat1=b.getNorth();
 const x=lon=>((lon-lon0)/(lon1-lon0))*w,y=lat=>((lat1-lat)/(lat1-lat0))*h;
 const path=d=>{let p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',d);gridSvg.appendChild(p)};
 const label=(txt,xx,yy,anchor)=>{let t=document.createElementNS('http://www.w3.org/2000/svg','text');t.textContent=txt;t.setAttribute('x',xx);t.setAttribute('y',yy);t.setAttribute('text-anchor',anchor||'middle');gridSvg.appendChild(t)};
 if(mode==='geo'||mode==='both'){
  const sx=niceStep(lon1-lon0,'geo'),sy=niceStep(lat1-lat0,'geo');
  for(let lon=Math.ceil(lon0/sx)*sx;lon<=lon1;lon+=sx){path('M '+x(lon)+' 0 L '+x(lon)+' '+h);label(Math.abs(lon).toFixed(2)+'° '+(lon<0?'BB':'BT'),x(lon),12)}
  for(let lat=Math.ceil(lat0/sy)*sy;lat<=lat1;lat+=sy){path('M 0 '+y(lat)+' L '+w+' '+y(lat));label(Math.abs(lat).toFixed(2)+'° '+(lat<0?'LS':'LU'),w-4,y(lat)-3,'end')}
 }
 if((mode==='utm'||mode==='both')&&typeof window.proj4==='function'){
  const crs='+proj=utm +zone='+zone+' +south +datum=WGS84 +units=m +no_defs';
  const pts=[[lon0,lat0],[lon0,lat1],[lon1,lat0],[lon1,lat1]].map(ll=>proj4('EPSG:4326',crs,ll));
  const minE=Math.min(...pts.map(p=>p[0])),maxE=Math.max(...pts.map(p=>p[0])),minN=Math.min(...pts.map(p=>p[1])),maxN=Math.max(...pts.map(p=>p[1]));
  const step=niceStep(Math.max(maxE-minE,maxN-minN),'utm');
  for(let e=Math.ceil(minE/step)*step;e<=maxE;e+=step){let d='';for(let i=0;i<=40;i++){let n=minN+(maxN-minN)*i/40,ll=proj4(crs,'EPSG:4326',[e,n]),xx=x(ll[0]),yy=y(ll[1]);d+=(i?' L ':'M ')+xx+' '+yy}path(d);let ll=proj4(crs,'EPSG:4326',[e,(minN+maxN)/2]);label('E '+Math.round(e).toLocaleString('id-ID'),x(ll[0]),h-4)}
  for(let n=Math.ceil(minN/step)*step;n<=maxN;n+=step){let d='';for(let i=0;i<=40;i++){let e=minE+(maxE-minE)*i/40,ll=proj4(crs,'EPSG:4326',[e,n]),xx=x(ll[0]),yy=y(ll[1]);d+=(i?' L ':'M ')+xx+' '+yy}path(d);let ll=proj4(crs,'EPSG:4326',[(minE+maxE)/2,n]);label('N '+Math.round(n).toLocaleString('id-ID'),5,y(ll[1])-3,'start')}
 }else if((mode==='utm'||mode==='both')&&typeof window.proj4!=='function'){say('Library proj4 tidak tersedia; grid UTM tidak dapat digambar')}
}
let mapResizeRaf=0,mapRefreshRaf=0;
function queueMapResize(){
 if(mapResizeRaf)cancelAnimationFrame(mapResizeRaf);
 mapResizeRaf=requestAnimationFrame(()=>{mapResizeRaf=0;map.invalidateSize({pan:false,debounceMoveend:true})});
}
function refreshMapDependent(){
 if(!opened||!model)return;
 model.items.forEach(o=>{
  if(o.type!=='scale')return;
  const target=objects.querySelector('[data-id="'+o.id+'"] .mls-object-scale');
  if(target)target.innerHTML=scaleMarkup();
 });
 drawGrid();
}
function scheduleMapRefresh(){
 if(!opened||mapRefreshRaf)return;
 mapRefreshRaf=requestAnimationFrame(()=>{mapRefreshRaf=0;refreshMapDependent()});
}
function snap(){history.push(copy(model));if(history.length>40)history.shift();future=[];buttons()}
function buttons(){$('mlsUndo').disabled=!history.length;$('mlsRedo').disabled=!future.length}
function dims(){const [w,h]=size();return [w,h]}
function pct(el,o){el.style.left=o.x+'%';el.style.top=o.y+'%';el.style.width=o.w+'%';el.style.height=o.h+'%'}
function niceDistance(m){const p=10**Math.floor(Math.log10(Math.max(1,m))),n=m/p;return (n>=5?5:n>=2?2:1)*p}
function fmt(m){return m>=1000?(m/1000).toLocaleString('id-ID',{maximumFractionDigits:1})+' km':m.toLocaleString('id-ID')+' m'}
function scaleMarkup(){
 let distance=50000,barMm=34,denom=0;
 try{const b=map.getBounds(),lat=b.getCenter().lat;let total=0,prev=L.latLng(lat,b.getWest());for(let i=1;i<=64;i++){let p=L.latLng(lat,b.getWest()+(b.getEast()-b.getWest())*i/64);total+=prev.distanceTo(p);prev=p}const mapWidthMm=dims()[0]*model.frame.w/100;distance=niceDistance(total*34/mapWidthMm);barMm=distance/total*mapWidthMm;denom=Math.round(total/(mapWidthMm/1000))}
 catch(e){}
 return '<b>SKALA</b><div style="font-weight:700;margin:2px 0">1 : '+(denom?denom.toLocaleString('id-ID'):'—')+'</div><div class="mls-scale-line" style="width:'+barMm+'mm;margin-left:auto;margin-right:auto"></div><div>0 — '+fmt(distance/2)+' — '+fmt(distance)+'</div><small>Cetak 100% / ukuran aktual</small>';
}
function legendMarkup(o){return '<div class="mls-legend-title">LEGENDA</div>'+String(o.text||'').split('\n').filter(Boolean).map(s=>{let p=s.split('|');return '<div class="mls-legend-item"><i class="mls-swatch" style="background:'+escA(p[1]||'#aaa')+'"></i>'+esc(p[0])+'</div>'}).join('')}
function insetMarkup(o){return '<b>PETA INDEKS</b><svg viewBox="0 0 220 100"><rect width="220" height="100" fill="#f4f8f4"/><g fill="#b9cfb5" stroke="#60785e" stroke-width="1"><path d="M8 24l18-9 12 9-6 24-15 12-10-15z"/><path d="M49 62l40-4 34 8-25 9-39-4z"/><path d="M79 22l30-12 24 12-8 29-28 4-19-18z"/><path d="M137 49l20-11 15 12-12 17-19-6z"/><path d="M175 37l30-8 10 20-24 16-18-12z"/></g><circle cx="115" cy="48" r="4" fill="#c22"/><text x="120" y="45" font-size="8" fill="#922">Kalsel</text></svg><small>'+esc(o.text)+'</small>'}
function markup(o){
 if(o.type==='title')return '<div class="mls-object-title">'+esc(o.text)+'</div>';
 if(o.type==='subtitle')return '<div class="mls-object-subtitle">'+esc(o.text)+'</div>';
 if(o.type==='legend')return '<div class="mls-object-legend">'+legendMarkup(o)+'</div>';
 if(o.type==='scale')return '<div class="mls-object-scale">'+scaleMarkup()+'</div>';
 if(o.type==='north')return '<div class="mls-object-north">▲<small>'+esc(o.text||'N')+'</small></div>';
 if(o.type==='inset')return '<div class="mls-object-inset">'+insetMarkup(o)+'</div>';
 if(o.type==='image')return '<img alt="Gambar layout" src="'+escA(o.src||'')+'" style="width:100%;height:100%;object-fit:contain">';
 return '<div class="mls-object-text">'+esc(o.text).replace(/\n/g,'<br>')+'</div>';
}
function render(){
 const [pw,ph]=dims();page.style.aspectRatio=pw+'/'+ph;page.classList.toggle('a4',model.paper==='A4');page.classList.toggle('portrait',model.orientation==='portrait');
 $('mlsPageInfo').textContent=model.paper+' '+model.orientation+' · '+pw+' × '+ph+' mm';
 pct(frame,model.frame);objects.innerHTML='';
 model.items.forEach((o,i)=>{const el=document.createElement('div');el.className='mls-object'+(selected===o.id?' selected':'');el.dataset.id=o.id;el.hidden=o.visible===false;pct(el,o);el.style.zIndex=String(10+i);el.style.fontSize=(o.fontSize||10)+'px';el.style.fontWeight=o.bold?'800':'400';el.style.textAlign=o.align||'left';el.style.color=o.color||'#17231a';el.style.background=o.background||'transparent';el.style.border=o.border?'1px solid '+(o.borderColor||'#647568'):'none';el.innerHTML='<span class="mls-object-header">'+esc(o.name||o.type)+'</span>'+markup(o)+'<span class="mls-resize"></span>';el.addEventListener('pointerdown',beginDrag);el.addEventListener('click',e=>{e.stopPropagation();select(o.id)});objects.appendChild(el)});
 renderLayers();renderInspector();buttons();drawGrid();
}
function renderLayers(){
 const ul=$('mlsLayers');ul.innerHTML='';const mapli=document.createElement('li');mapli.className=selected==='__map__'?'active':'';mapli.textContent='▦ Peta utama';mapli.onclick=()=>select('__map__');ul.appendChild(mapli);
 model.items.slice().reverse().forEach(o=>{const li=document.createElement('li');li.className=selected===o.id?'active':'';li.innerHTML='<span>'+(o.visible===false?'◌':'◉')+'</span><span>'+esc(o.name||o.type)+'</span><button type="button" title="Tampilkan/sembunyikan">'+(o.visible===false?'Tampilkan':'Sembunyikan')+'</button>';li.onclick=()=>select(o.id);li.querySelector('button').onclick=e=>{e.stopPropagation();snap();o.visible=o.visible===false?true:false;render()};ul.appendChild(li)});
}
function obj(){return selected==='__map__'?model.frame:model.items.find(x=>x.id===selected)}
function select(id){selected=id;render()}
function field(label,key,val,type='number'){return '<label class="mls-field">'+label+'<input data-prop="'+key+'" type="'+type+'" value="'+esc(val??'')+'"></label>'}
function renderInspector(){
 const o=obj(),box=$('mlsInspector');if(!o){box.innerHTML='<p class="mls-muted">Pilih objek pada kanvas.</p>';return}
 const [w,h]=dims();let s='<div class="mls-field-row">'+field('X (mm)','x',(o.x*w/100).toFixed(1))+field('Y (mm)','y',(o.y*h/100).toFixed(1))+'</div><div class="mls-field-row">'+field('Lebar (mm)','w',(o.w*w/100).toFixed(1))+field('Tinggi (mm)','h',(o.h*h/100).toFixed(1))+'</div>';
 if(selected!=='__map__'){
 s+=field('Nama objek','name',o.name,'text');
 if(o.type!=='image')s+='<label class="mls-field">Isi / teks<textarea data-prop="text">'+esc(o.text||'')+'</textarea></label>';
 s+='<div class="mls-field-row">'+field('Ukuran font (px)','fontSize',o.fontSize||10)+'<label class="mls-field">Perataan<select data-prop="align"><option value="left" '+(o.align==='left'?'selected':'')+'>Kiri</option><option value="center" '+(o.align==='center'?'selected':'')+'>Tengah</option><option value="right" '+(o.align==='right'?'selected':'')+'>Kanan</option></select></label></div><div class="mls-field-row"><label class="mls-field">Warna teks<input data-prop="color" type="color" value="'+escA(o.color||'#17231a')+'"></label><label class="mls-field">Warna latar<input data-prop="background" type="color" value="'+escA(o.background&&o.background!=='transparent'?o.background:'#ffffff')+'"></label></div><label class="mls-field"><span><input type="checkbox" data-prop="border" '+(o.border?'checked':'')+'> Garis tepi</span></label><label class="mls-field"><span><input type="checkbox" data-prop="bold" '+(o.bold?'checked':'')+'> Tebal</span></label><button class="mls-btn" id="mlsDelete">Hapus objek</button>';
 }else s+='<p class="mls-muted">Extent peta mengikuti peta aktif. Gunakan zoom/pan peta sebelum menata elemen.</p>';
 box.innerHTML=s;
 box.querySelectorAll('[data-prop]').forEach(inp=>inp.addEventListener('change',()=>{snap();let k=inp.dataset.prop,v=inp.type==='checkbox'?inp.checked:inp.value;if(['x','y','w','h'].includes(k)){v=parseFloat(v)||0;v=v/(k==='x'||k==='w'?w:h)*100}if(k==='fontSize')v=parseFloat(v)||10;o[k]=v;render()}));
 const del=$('mlsDelete');if(del)del.onclick=()=>{snap();model.items=model.items.filter(x=>x.id!==selected);selected=null;render()};
}
function beginDrag(e){
 if(e.button!==0)return;const el=e.currentTarget,id=el.dataset.id,resize=e.target.classList.contains('mls-resize');selected=id;renderLayers();renderInspector();snap();const target=model.items.find(x=>x.id===id),r=page.getBoundingClientRect();drag={id,resize,x:e.clientX,y:e.clientY,rect:{...target},pw:r.width,ph:r.height};el.setPointerCapture(e.pointerId);el.addEventListener('pointermove',moveDrag);el.addEventListener('pointerup',endDrag,{once:true});
}
function moveDrag(e){if(!drag)return;const el=objects.querySelector('[data-id="'+drag.id+'"]');if(!el)return;let dx=(e.clientX-drag.x)/drag.pw*100,dy=(e.clientY-drag.y)/drag.ph*100,o=model.items.find(x=>x.id===drag.id),r=drag.rect;if(drag.resize){o.w=Math.max(2,r.w+dx);o.h=Math.max(1,r.h+dy)}else{o.x=Math.max(0,Math.min(100-r.w,r.x+dx));o.y=Math.max(0,Math.min(100-r.h,r.y+dy))}pct(el,o)}
function endDrag(e){if(!drag)return;const el=e.currentTarget;el.removeEventListener('pointermove',moveDrag);drag=null;render()}
function add(type,extra={}){
 const presets={title:['Judul baru','Teks judul'],subtitle:['Subjudul','Keterangan instansi'],text:['Teks','Tulis keterangan'],note:['Keterangan','Catatan peta'],legend:['Legenda','HL|#58a832\nHPT|#a4dc42\nHP|#f3e94e'],scale:['Skala',''],north:['Arah utara','N'],inset:['Peta indeks','INDONESIA · KALIMANTAN SELATAN'],metadata:['Metadata','Sumber data: ...\nTahun data: ...\nSistem koordinat: ...']};
 const p=presets[type]||['Objek',''];snap();const o={id:uid(),type,name:p[0],text:p[1],x:30,y:35,w:type==='title'?40:20,h:type==='title'?7:12,fontSize:10,align:'left',visible:true,...extra};model.items.push(o);selected=o.id;render();say('Elemen ditambahkan');
}
function setPaper(p,o){model.paper=p;model.orientation=o;render()}
function template(name){snap();let base=defaults();if(name==='thematic'){base.items.find(x=>x.type==='title').text='PETA TEMATIK KEHUTANAN';base.items.find(x=>x.type==='subtitle').text='BALAI PENGELOLAAN HUTAN LESTARI WILAYAH XI BANJARBARU'}if(name==='minimal')base.items=base.items.filter(x=>['title','subtitle','north','scale','metadata'].includes(x.type));model.items=base.items;model.frame=base.frame;selected=null;render()}
function open(){
 if(opened)return;
 opened=true;
 root.hidden=false;
 document.body.classList.add('mls-open');
 oldParent=$('map').parentNode;oldNext=$('map').nextSibling;
 oldStyle=$('map').getAttribute('style')||'';oldClass=$('map').className;
 placeholder=document.createComment('Map_Interaktif map return point');
 oldParent.insertBefore(placeholder,$('map'));
 frame.appendChild($('map'));
 gridSvg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 gridSvg.setAttribute('class','mls-grid-overlay');
 gridSvg.setAttribute('aria-label','Grid koordinat peta');
 frame.appendChild(gridSvg);
 $('map').classList.add('mls-live-map');
 $('map').style.cssText='position:absolute!important;inset:0!important;width:100%!important;height:100%!important;z-index:1';
 if(!model)model=load();
 render();
 queueMapResize();
 say('Peta aktif terhubung · layout dapat diedit');
}
function close(){
 if(!opened)return;
 opened=false;
 root.hidden=true;
 document.body.classList.remove('mls-open');
 if(mapRefreshRaf){cancelAnimationFrame(mapRefreshRaf);mapRefreshRaf=0}
 $('map').className=oldClass;
 if(oldStyle)$('map').setAttribute('style',oldStyle);else $('map').removeAttribute('style');
 if(placeholder&&placeholder.parentNode){placeholder.parentNode.insertBefore($('map'),placeholder);placeholder.remove()}
 else if(oldParent)oldParent.insertBefore($('map'),oldNext);
 if(gridSvg){gridSvg.remove();gridSvg=null}
 queueMapResize();
}
function save(){try{localStorage.setItem(KEY,JSON.stringify(model));say('Layout tersimpan di browser ini')}catch(e){say('Gagal menyimpan: '+e.message)}}
function load(){try{let s=JSON.parse(localStorage.getItem(KEY)||'null');return s&&Array.isArray(s.items)?s:defaults()}catch(e){return defaults()}}
function download(name,data,type){let a=document.createElement('a'),u=URL.createObjectURL(new Blob([data],{type}));a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function exportJSON(){download('layout-bphl-xi.json',JSON.stringify(model,null,2),'application/json')}
function doPrint(){map.invalidateSize({pan:false});const [pw,ph]=dims();document.documentElement.style.setProperty('--mls-print-size',model.paper);document.documentElement.style.setProperty('--mls-print-orientation',model.orientation);document.documentElement.style.setProperty('--mls-print-width',pw+'mm');document.documentElement.style.setProperty('--mls-print-height',ph+'mm');document.body.classList.add('mls-printing');setTimeout(()=>{window.print();setTimeout(()=>document.body.classList.remove('mls-printing'),800)},250)}
function imageFile(file){if(!file)return;const rd=new FileReader();rd.onload=()=>add('image',{name:file.name,text:'',src:rd.result,w:20,h:15});rd.readAsDataURL(file)}
function bind(){
 $('btnOpenLayoutStudio')?.addEventListener('click',open);$('mlsClose').onclick=close;
 document.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>add(b.dataset.add));
 $('mlsAddImage').onclick=()=>$('mlsImageFile').click();$('mlsImageFile').onchange=e=>imageFile(e.target.files[0]);
 $('mlsPaper').onchange=e=>setPaper(e.target.value,model.orientation);$('mlsOrientation').onchange=e=>setPaper(model.paper,e.target.value);
 $('mlsPaperSide').onchange=e=>setPaper(e.target.value,model.orientation);$('mlsOrientationSide').onchange=e=>setPaper(model.paper,e.target.value);
 $('mlsApplyTemplate').onclick=()=>template($('mlsTemplate').value);$('mlsSave').onclick=save;$('mlsLoad').onclick=()=>{model=load();selected=null;render();say('Layout dimuat')};$('mlsExportJson').onclick=exportJSON;$('mlsExportPdf').onclick=doPrint;
 $('mlsGridMode').onchange=drawGrid;$('mlsGridZone').onchange=drawGrid;$('mlsImportJson').onclick=()=>$('mlsJsonFile').click();$('mlsJsonFile').onchange=e=>{const f=e.target.files[0];if(!f)return;const rd=new FileReader();rd.onload=()=>{try{const v=JSON.parse(rd.result);if(!Array.isArray(v.items)||!v.frame||!paper[v.paper])throw new Error('Struktur layout tidak valid');snap();model=v;selected=null;render();say('Layout JSON berhasil diimpor')}catch(err){say('JSON tidak valid: '+err.message)}};rd.readAsText(f);e.target.value=''};$('mlsUndo').onclick=()=>{if(!history.length)return;future.push(copy(model));model=history.pop();render()};$('mlsRedo').onclick=()=>{if(!future.length)return;history.push(copy(model));model=future.pop();render()};
 page.addEventListener('click',e=>{if(e.target===page||e.target===objects)select(null)});
 document.addEventListener('keydown',e=>{if(!opened)return;if(e.key==='Escape')close();if((e.key==='Delete'||e.key==='Backspace')&&selected&&selected!=='__map__'&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName)){$('mlsDelete')?.click()}});
 window.addEventListener('afterprint',()=>document.body.classList.remove('mls-printing'));map.on('moveend zoomend resize',scheduleMapRefresh);
}
window.openMapLayoutStudio=open;
bind();
})();