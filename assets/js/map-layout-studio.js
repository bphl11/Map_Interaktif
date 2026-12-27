/* BPHL XI Map Layout Studio — integrated Leaflet editor */
(function(){
'use strict';
const $=id=>document.getElementById(id), root=$('mapLayoutStudio'), page=$('mlsPage'), frame=$('mlsMapFrame'), objects=$('mlsObjects');
if(!root||!page||!frame||!objects||typeof map==='undefined'||!map||!window.L)return;
const KEY='bphl11.map-layout-studio.v1', paper={A3:[420,297],A4:[297,210]};
let model=null,selected=null,history=[],future=[],opened=false,placeholder=null,oldParent=null,oldNext=null,oldStyle='',oldClass='',drag=null,gridSvg=null,insetMaps={},oldZoomSnap=null;
const uid=()=> 'obj-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6);
const copy=x=>JSON.parse(JSON.stringify(x));
const esc=x=>String(x??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const escA=x=>esc(x).replace(/'/g,'&#39;');
const size=()=>{let a=paper[model.paper]||paper.A3;return model.orientation==='portrait'?[a[1],a[0]]:a};
const defaults=()=>({paper:'A3',orientation:'landscape',template:'bphl-cartographic',frame:{x:2.5,y:5,w:67.5,h:90},items:[
{id:uid(),type:'title',name:'Judul peta',text:'PETA WILAYAH PENELITIAN',x:72,y:3,w:26,h:4,fontSize:12,bold:true,align:'left'},
{id:uid(),type:'subtitle',name:'Nomor lembar',text:'LEMBAR: ........................',x:72,y:7,w:26,h:2.5,fontSize:7,align:'left'},
{id:uid(),type:'text',name:'Wilayah',text:'INDONESIA',x:72,y:10,w:26,h:4,fontSize:14,bold:true,align:'left'},
{id:uid(),type:'north',name:'Arah utara',text:'N',x:72,y:15,w:5,h:8,fontSize:22,align:'center'},
{id:uid(),type:'scale',name:'Skala grafis',text:'',x:78,y:15,w:20,h:8,fontSize:8,align:'left'},
{id:uid(),type:'inset',name:'Diagram lokasi Indonesia',text:'DIAGRAM LOKASI\nINDONESIA',x:72,y:25,w:27,h:37,fontSize:8,align:'left',insetBasemap:'esri-gray',insetContent:'indonesia',insetArea:4,insetSize:27},
{id:uid(),type:'metadata',name:'Informasi peta',text:'INFORMASI PETA\nEdisi                 : Edisi I - 2026\nProyeksi             : Transverse Mercator (UTM)\nSistem grid         : Geografis (DMS) dan UTM Zona 50S\nDatum horizontal: WGS 1984',x:72,y:64,w:27,h:10,fontSize:7,align:'left'},
{id:uid(),type:'note',name:'Hak cipta',text:'Hak Cipta: Hak cipta dilindungi undang-undang. Dilarang memperbanyak, mengubah, atau menyebarluaskan peta ini tanpa izin tertulis dari penerbit.',x:72,y:75,w:27,h:5,fontSize:7,align:'left'},
{id:uid(),type:'legend',name:'Keterangan',text:'',legendSources:[],legendEntries:[],x:72,y:81,w:27,h:10,fontSize:7,align:'left'},
{id:uid(),type:'metadata',name:'Sumber data dan riwayat',text:'SUMBER DATA DAN RIWAYAT PETA\nPeta dasar: Esri, HERE, Garmin\nBatas Administrasi BIG, 2022\nDibuat: 27 Desember 2026',x:72,y:93,w:27,h:6,fontSize:7,align:'left'}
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
 const scaleItem=model.items.find(o=>o.type==='scale');
 if(scaleItem){
  const mode=scaleItem.scaleMode||'auto',current=currentScaleDenominator();
  const targetDenom=mode==='manual'?Number(scaleItem.scaleDenominator):mode==='rounded'?roundScaleDenominator(current):0;
  if(targetDenom>0&&Math.abs(current-targetDenom)/targetDenom>0.005)applyScaleDenominator(targetDenom);
  const target=objects.querySelector('[data-id="'+scaleItem.id+'"] .mls-object-scale');
  if(target)target.innerHTML=scaleMarkup(scaleItem);
 }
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
function currentScaleDenominator(){
 const b=map.getBounds(),lat=b.getCenter().lat;let total=0,prev=L.latLng(lat,b.getWest());
 for(let i=1;i<=64;i++){const p=L.latLng(lat,b.getWest()+(b.getEast()-b.getWest())*i/64);total+=prev.distanceTo(p);prev=p}
 const mapWidthMm=dims()[0]*model.frame.w/100;
 return total/(mapWidthMm/1000);
}
function roundScaleDenominator(value){
 if(!Number.isFinite(value)||value<=0)return 0;
 const p=10**Math.floor(Math.log10(value)),n=value/p;
 const choices=[1,1.25,1.5,2,2.5,3,4,5,7.5,10];
 return choices.reduce((best,v)=>Math.abs(v-n)<Math.abs(best-n)?v:best,choices[0])*p;
}
function applyScaleDenominator(target){
 target=Math.round(Number(target));
 if(!Number.isFinite(target)||target<1000||target>100000000){say('Penyebut skala harus antara 1.000 dan 100.000.000');return false}
 try{
  const current=currentScaleDenominator();
  if(!Number.isFinite(current)||current<=0)throw new Error('Skala peta belum dapat dihitung');
  const nextZoom=map.getZoom()+Math.log2(current/target);
  if(nextZoom<map.getMinZoom()||nextZoom>map.getMaxZoom()){say('Skala di luar rentang zoom peta. Ubah penyebut atau cakupan peta.');return false}
  if(oldZoomSnap===null)oldZoomSnap=map.options.zoomSnap;
  map.options.zoomSnap=0.01;
  map.setZoom(nextZoom,{animate:false});
  say('Skala diterapkan: 1 : '+target.toLocaleString('id-ID'));
  return true;
 }catch(e){say('Gagal menerapkan skala: '+e.message);return false}
}
function scaleMarkup(o){
 let distance=50000,barMm=34,denom=0;
 try{
  const total=currentScaleDenominator()*(dims()[0]*model.frame.w/100)/1000;
  const mapWidthMm=dims()[0]*model.frame.w/100;
  denom=Math.round(currentScaleDenominator());
  distance=niceDistance(total*34/mapWidthMm);
  barMm=distance/total*mapWidthMm;
 }catch(e){}
 const mode=o&&o.scaleMode||'auto';
 if(mode==='manual'&&o.scaleDenominator)denom=Number(o.scaleDenominator);
 else if(mode==='rounded'&&denom)denom=Math.round(roundScaleDenominator(denom));
 return '<b>SKALA</b><div style="font-weight:700;margin:2px 0">1 : '+(denom?denom.toLocaleString('id-ID'):'—')+'</div><div class="mls-scale-line" style="width:'+barMm+'mm;margin-left:auto;margin-right:auto"></div><div>0 — '+fmt(distance/2)+' — '+fmt(distance)+'</div><small>Cetak 100% / ukuran aktual</small>';
}
const legendSources=[
 {id:'kabupatenLayer',label:'Batas Kabupaten',kind:'line'},
 {id:'kawasanLayer',label:'Kawasan Hutan (HL/HPT/HP/HPK/HK)',kind:'polygon'},
 {id:'pbphLayer',label:'PBPH',kind:'line'},
 {id:'industriLayer',label:'Industri 6000 UP',kind:'point'},
 {id:'uploadLayer',label:'SHP yang diunggah',kind:'polygon'},
 {id:'hotspotSipongiLayer',label:'Hotspot SiPongi',kind:'point'}
];
function getLegendLayer(id){try{return window[id]||null}catch(e){return null}}
function collectLegendFeatures(layer,out=[]){
 if(!layer||typeof layer.eachLayer!=='function')return out;
 layer.eachLayer(child=>{
  if(child&&child.feature)out.push(child);
  else if(child&&typeof child.eachLayer==='function')collectLegendFeatures(child,out);
 });
 return out;
}
function layerStyleForLegend(source,feature,child){
 try{
  if(source.id==='kawasanLayer'&&typeof window.styleKawasan==='function')return window.styleKawasan(feature)||{};
  if(source.id==='pbphLayer'&&typeof window.stylePBPH==='function')return window.stylePBPH(feature)||{};
  const parent=getLegendLayer(source.id),fn=parent&&parent.options&&parent.options.style;
  if(typeof fn==='function')return fn(feature)||{};
  return (child&&child.options)|| (parent&&parent.options)||{};
 }catch(e){return (child&&child.options)||{}}
}
function legendEntriesForSource(id){
 const source=legendSources.find(x=>x.id===id),layer=getLegendLayer(id);if(!source||!layer)return [];
 const children=collectLegendFeatures(layer),entries=[];
 if(id==='kawasanLayer'){
  const seen=new Set();
  children.forEach(child=>{const f=child.feature||{},p=f.properties||{},name=String(p.F2025||'').trim();if(!name||seen.has(name))return;seen.add(name);const st=layerStyleForLegend(source,f,child);entries.push({label:name,color:st.fillColor||st.color||'#aaa',kind:'polygon'})});
  return entries;
 }
 if(id==='kabupatenLayer')return [{label:'Batas Kabupaten',color:(layer.options&&layer.options.style&&layer.options.style.color)||'#005eff',kind:'line'}];
 if(id==='pbphLayer')return [{label:'Batas PBPH',color:'#ff6600',kind:'line'}];
 if(id==='industriLayer')return [{label:'Industri 6000 UP',color:'#cc0000',kind:'point'}];
 if(id==='hotspotSipongiLayer')return [{label:'Hotspot SiPongi',color:'#d93636',kind:'point'}];
 if(id==='uploadLayer'){
  if(!children.length)return [{label:'SHP yang diunggah',color:'#00bfa5',kind:'polygon'}];
  const seen=new Set();
  children.forEach(child=>{const f=child.feature||{},p=f.properties||{},name=String(p.F2025||p.KATEGORI||p.JENIS||p.STATUS||'Data SHP').trim();if(seen.has(name))return;seen.add(name);const st=layerStyleForLegend(source,f,child);entries.push({label:name,color:st.fillColor||st.color||'#00bfa5',kind:source.kind})});
  return entries;
 }
 return [{label:source.label,color:'#777',kind:source.kind}];
}
function legendEntriesFromSources(ids){const seen=new Set(),out=[];(ids||[]).forEach(id=>legendEntriesForSource(id).forEach(e=>{const key=e.label+'|'+e.color+'|'+e.kind;if(!seen.has(key)){seen.add(key);out.push(e)}}));return out}
function legendMarkup(o){
 const entries=Array.isArray(o.legendEntries)&&o.legendEntries.length?o.legendEntries:String(o.text||'').split('\n').filter(Boolean).map(line=>{const p=line.split('|');return {label:p[0],color:p[1]||'#aaa',kind:'polygon'}});
 return '<div class="mls-legend-title">LEGENDA</div>'+entries.map(e=>'<div class="mls-legend-item"><i class="mls-swatch mls-swatch--'+escA(e.kind||'polygon')+'" style="--mls-swatch-color:'+escA(e.color||'#aaa')+'"></i><span>'+esc(e.label)+'</span></div>').join('')+(entries.length?'':'<div class="mls-legend-empty">Pilih layer sumber untuk membuat legenda.</div>');
}
function insetMarkup(o){return '<div class="mls-inset-heading">'+esc(String(o.text||'DIAGRAM LOKASI').replace(/\n/g,' '))+'</div><div class="mls-inset-map" id="mlsInset_'+escA(o.id)+'"></div><small class="mls-inset-caption">'+(o.insetContent==='main'?'Cakupan peta utama':o.insetContent==='kalsel'?'Kalimantan Selatan':'Indonesia')+'</small>'}
function initInsetMap(o){
 const id='mlsInset_'+o.id,el=$(id);if(!el||!window.L)return;
 try{
  const mini=L.map(el,{zoomControl:false,attributionControl:false,scrollWheelZoom:false,dragging:false,doubleClickZoom:false,boxZoom:false,keyboard:false,tap:false});
  const providers={
   'esri-gray':'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
   'esri-street':'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
   'esri-imagery':'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
   'osm':'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
  };
  L.tileLayer(providers[o.insetBasemap||'esri-gray'],{maxZoom:18,subdomains:'abc'}).addTo(mini);
  const views={indonesia:{center:[-2.5,118],zoom:4},kalsel:{center:[-3.2,115.3],zoom:7},main:{center:map.getCenter(),zoom:Math.max(3,map.getZoom()-2)}};
  const v=views[o.insetContent||'indonesia'],zoom=Math.max(2,v.zoom-((Number(o.insetArea)||4)-4)*0.35);
  mini.setView(v.center,zoom,{animate:false});
  if(o.insetContent==='kalsel')L.circleMarker([-3.2,115.3],{radius:5,color:'#b43d2d',weight:2,fillColor:'#e15b45',fillOpacity:.9}).addTo(mini);
  else if(o.insetContent==='indonesia')L.circleMarker([-3.2,115.3],{radius:4,color:'#315fae',weight:2,fillColor:'#4d80d8',fillOpacity:1}).addTo(mini);
  insetMaps[o.id]=mini;
 }catch(err){console.warn('Inset map gagal dibuat:',err)}
}
function markup(o){
 if(o.type==='title')return '<div class="mls-object-title">'+esc(o.text)+'</div>';
 if(o.type==='subtitle')return '<div class="mls-object-subtitle">'+esc(o.text)+'</div>';
 if(o.type==='legend')return '<div class="mls-object-legend">'+legendMarkup(o)+'</div>';
 if(o.type==='scale')return '<div class="mls-object-scale">'+scaleMarkup(o)+'</div>';
 if(o.type==='north')return '<div class="mls-object-north"><svg viewBox="0 0 100 120" role="img" aria-label="Kompas arah utara"><text x="50" y="13" text-anchor="middle" class="mls-compass-label">'+esc(o.text||'U')+'</text><circle cx="50" cy="67" r="38" class="mls-compass-ring"/><path d="M50 25 L62 66 L50 58 L38 66 Z" class="mls-compass-north"/><path d="M50 109 L62 68 L50 76 L38 68 Z" class="mls-compass-south"/><path d="M50 29 L50 105 M12 67 L88 67" class="mls-compass-cross"/></svg></div> ';
 if(o.type==='inset')return '<div class="mls-object-inset">'+insetMarkup(o)+'</div>';
 if(o.type==='metadata')return '<div class="mls-object-metadata">'+esc(o.text).replace(/\n/g,'<br>')+'</div>';
 if(o.type==='note')return '<div class="mls-object-note">'+esc(o.text).replace(/\n/g,'<br>')+'</div>';
 if(o.type==='image')return '<img alt="Gambar layout" src="'+escA(o.src||'')+'" style="width:100%;height:100%;object-fit:contain">';
 return '<div class="mls-object-text">'+esc(o.text).replace(/\n/g,'<br>')+'</div>';
}
function render(){
 const [pw,ph]=dims();page.style.aspectRatio=pw+'/'+ph;page.classList.toggle('a4',model.paper==='A4');page.classList.toggle('portrait',model.orientation==='portrait');page.classList.toggle('mls-cartographic',model.template==='bphl-cartographic'||model.template==='thematic');
 $('mlsPageInfo').textContent=model.paper+' '+model.orientation+' · '+pw+' × '+ph+' mm';
 Object.values(insetMaps).forEach(m=>{try{m.remove()}catch(e){}});insetMaps={};
 pct(frame,model.frame);objects.innerHTML='';
 model.items.forEach((o,i)=>{const el=document.createElement('div');el.className='mls-object'+(selected===o.id?' selected':'');el.dataset.id=o.id;el.hidden=o.visible===false;pct(el,o);el.style.zIndex=String(10+i);el.style.fontSize=(o.fontSize||10)+'px';el.style.fontWeight=o.bold?'800':'400';el.style.textAlign=o.align||'left';el.style.color=o.color||'#17231a';el.style.background=o.background||'transparent';el.style.border=o.border?'1px solid '+(o.borderColor||'#647568'):'none';el.innerHTML='<span class="mls-object-header">'+esc(o.name||o.type)+'</span>'+markup(o)+'<span class="mls-resize"></span>';el.addEventListener('pointerdown',beginDrag);el.addEventListener('click',e=>{e.stopPropagation();select(o.id)});objects.appendChild(el);if(o.type==='inset'&&o.visible!==false)initInsetMap(o)});
 renderLayers();renderInspector();buttons();drawGrid();
 const inset=model.items.find(x=>x.type==='inset');
 if($('mlsInsetVisible'))$('mlsInsetVisible').checked=!!inset&&inset.visible!==false;
 if(inset){
  if($('mlsInsetBasemap'))$('mlsInsetBasemap').value=inset.insetBasemap||'esri-gray';
  if($('mlsInsetContent'))$('mlsInsetContent').value=inset.insetContent||'indonesia';
  if($('mlsInsetArea'))$('mlsInsetArea').value=inset.insetArea||4;
  if($('mlsInsetAreaValue'))$('mlsInsetAreaValue').textContent=inset.insetArea||4;
  if($('mlsInsetSize'))$('mlsInsetSize').value=inset.w||27;
  if($('mlsInsetSizeValue'))$('mlsInsetSizeValue').textContent=inset.w||27;
 }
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
 if(o.type==='scale'){
  const mode=o.scaleMode||'auto',denom=o.scaleDenominator||1500000;
  s+='<div class="mls-scale-editor"><strong>Pengaturan skala peta</strong><label class="mls-field">Mode skala<select id="mlsScaleMode"><option value="auto" '+(mode==='auto'?'selected':'')+'>Otomatis mengikuti peta</option><option value="rounded" '+(mode==='rounded'?'selected':'')+'>Otomatis dibulatkan</option><option value="manual" '+(mode==='manual'?'selected':'')+'>Manual (1 : n)</option></select></label><label class="mls-field">Penyebut skala<input id="mlsScaleDenominator" type="number" min="1000" max="100000000" step="1000" value="'+esc(denom)+'" '+(mode==='manual'?'':'disabled')+'></label><label class="mls-field">Pilihan skala<select id="mlsScalePreset"><option value="">Pilih skala standar…</option>'+[250000,500000,750000,1000000,1250000,1500000,2000000,2500000,5000000,10000000].map(v=>'<option value="'+v+'">1 : '+v.toLocaleString('id-ID')+'</option>').join('')+'</select></label><p class="mls-muted">Skala manual mengubah zoom peta utama agar skala numerik dan skala grafis tetap sesuai saat dicetak 100%.</p><button type="button" class="mls-btn" id="mlsApplyScale">Terapkan skala</button></div>';
 }
 if(o.type==='legend'){
  const selectedSources=Array.isArray(o.legendSources)?o.legendSources:[];
  s+='<div class="mls-legend-source"><strong>Sumber legenda dari aplikasi</strong><label class="mls-field">Pilih layer sumber<select id="mlsLegendSources" multiple size="6">'+legendSources.map(src=>{const available=!!getLegendLayer(src.id),selected=selectedSources.includes(src.id);return '<option value="'+src.id+'" '+(selected?'selected ':'')+(!available?'disabled':'')+'>'+esc(src.label)+(available?'':' (tidak tersedia)')+'</option>'}).join('')+'</select></label><p class="mls-muted">Legenda dibuat dari layer aplikasi yang dipilih. Warna kategori kawasan mengikuti simbologi layer Kawasan Hutan.</p><button type="button" class="mls-btn" id="mlsApplyLegendSources">Ambil legenda dari layer terpilih</button></div>';
 }
 if(o.type!=='image')s+='<label class="mls-field">Isi / teks<textarea data-prop="text">'+esc(o.text||'')+'</textarea></label>';
 s+='<div class="mls-field-row">'+field('Ukuran font (px)','fontSize',o.fontSize||10)+'<label class="mls-field">Perataan<select data-prop="align"><option value="left" '+(o.align==='left'?'selected':'')+'>Kiri</option><option value="center" '+(o.align==='center'?'selected':'')+'>Tengah</option><option value="right" '+(o.align==='right'?'selected':'')+'>Kanan</option></select></label></div><div class="mls-field-row"><label class="mls-field">Warna teks<input data-prop="color" type="color" value="'+escA(o.color||'#17231a')+'"></label><label class="mls-field">Warna latar<input data-prop="background" type="color" value="'+escA(o.background&&o.background!=='transparent'?o.background:'#ffffff')+'"></label></div><label class="mls-field"><span><input type="checkbox" data-prop="border" '+(o.border?'checked':'')+'> Garis tepi</span></label><label class="mls-field"><span><input type="checkbox" data-prop="bold" '+(o.bold?'checked':'')+'> Tebal</span></label><button class="mls-btn" id="mlsDelete">Hapus objek</button>';
 }else s+='<p class="mls-muted">Extent peta mengikuti peta aktif. Gunakan zoom/pan peta sebelum menata elemen.</p>';
 box.innerHTML=s;
 box.querySelectorAll('[data-prop]').forEach(inp=>inp.addEventListener('change',()=>{snap();let k=inp.dataset.prop,v=inp.type==='checkbox'?inp.checked:inp.value;if(['x','y','w','h'].includes(k)){v=parseFloat(v)||0;v=v/(k==='x'||k==='w'?w:h)*100}if(k==='fontSize')v=parseFloat(v)||10;o[k]=v;render()}));
 const legendSelect=$('mlsLegendSources'),legendApply=$('mlsApplyLegendSources');
 if(o.type==='legend'&&legendApply&&legendSelect)legendApply.onclick=()=>{
  const ids=Array.from(legendSelect.selectedOptions).map(x=>x.value);
  if(!ids.length){say('Pilih minimal satu layer sumber legenda.');return}
  const entries=legendEntriesFromSources(ids);
  if(!entries.length){say('Layer terpilih belum memiliki data yang dapat dijadikan legenda.');return}
  snap();o.legendSources=ids;o.legendEntries=entries;render();say('Legenda diperbarui dari '+ids.length+' layer aplikasi.');
 };
 const del=$('mlsDelete');if(del)del.onclick=()=>{snap();model.items=model.items.filter(x=>x.id!==selected);selected=null;render()};
 if(o.type==='scale'){
  const modeEl=$('mlsScaleMode'),denomEl=$('mlsScaleDenominator'),presetEl=$('mlsScalePreset'),applyBtn=$('mlsApplyScale');
  if(modeEl)modeEl.onchange=()=>{snap();o.scaleMode=modeEl.value;if(o.scaleMode==='auto'){render()}else if(o.scaleMode==='rounded'){const target=roundScaleDenominator(currentScaleDenominator());if(applyScaleDenominator(target))o.scaleDenominator=target;render()}else{render()}};
  if(applyBtn)applyBtn.onclick=()=>{const target=Number(denomEl&&denomEl.value);if(!Number.isFinite(target)||target<1000||target>100000000){say('Masukkan penyebut skala 1.000–100.000.000');return}snap();if(applyScaleDenominator(target)){o.scaleMode='manual';o.scaleDenominator=target;render()}};
  if(presetEl)presetEl.onchange=()=>{if(!presetEl.value)return;const target=Number(presetEl.value);snap();if(applyScaleDenominator(target)){o.scaleMode='manual';o.scaleDenominator=target;render()}};
 }
}
function beginDrag(e){
 if(e.button!==0)return;const el=e.currentTarget,id=el.dataset.id,resize=e.target.classList.contains('mls-resize');selected=id;renderLayers();renderInspector();snap();const target=model.items.find(x=>x.id===id),r=page.getBoundingClientRect();drag={id,resize,x:e.clientX,y:e.clientY,rect:{...target},pw:r.width,ph:r.height};el.setPointerCapture(e.pointerId);el.addEventListener('pointermove',moveDrag);el.addEventListener('pointerup',endDrag,{once:true});
}
function moveDrag(e){if(!drag)return;const el=objects.querySelector('[data-id="'+drag.id+'"]');if(!el)return;let dx=(e.clientX-drag.x)/drag.pw*100,dy=(e.clientY-drag.y)/drag.ph*100,o=model.items.find(x=>x.id===drag.id),r=drag.rect;if(drag.resize){o.w=Math.max(2,r.w+dx);o.h=Math.max(1,r.h+dy)}else{o.x=Math.max(0,Math.min(100-r.w,r.x+dx));o.y=Math.max(0,Math.min(100-r.h,r.y+dy))}pct(el,o)}
function endDrag(e){if(!drag)return;const el=e.currentTarget;el.removeEventListener('pointermove',moveDrag);drag=null;render()}
function add(type,extra={}){
 const presets={title:['Judul baru','Teks judul'],subtitle:['Subjudul','Keterangan instansi'],text:['Teks','Tulis keterangan'],note:['Keterangan','Catatan peta'],legend:['Legenda',''],scale:['Skala',''],north:['Arah utara','N'],inset:['Peta indeks','INDONESIA · KALIMANTAN SELATAN'],metadata:['Metadata','Sumber data: ...\nTahun data: ...\nSistem koordinat: ...']};
 const p=presets[type]||['Objek',''];snap();const o={id:uid(),type,name:p[0],text:p[1],x:30,y:35,w:type==='title'?40:20,h:type==='title'?7:12,fontSize:10,align:'left',visible:true,...extra};model.items.push(o);selected=o.id;render();say('Elemen ditambahkan');
}
function setPaper(p,o){model.paper=p;model.orientation=o;render()}
function template(name){snap();let base=defaults();if(name==='thematic'){base.items.find(x=>x.type==='title').text='PETA TEMATIK KEHUTANAN';base.items.find(x=>x.type==='subtitle').text='LEMBAR: PETA TEMATIK';}if(name==='minimal'){base.items=base.items.filter(x=>['title','subtitle','north','scale','metadata'].includes(x.type));base.frame={x:4,y:12,w:92,h:82};}model.items=base.items;model.frame=base.frame;model.template=name;selected=null;render();say('Template '+name+' diterapkan')}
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
 if(oldZoomSnap!==null){map.options.zoomSnap=oldZoomSnap;oldZoomSnap=null}
 queueMapResize();
}
function save(){try{localStorage.setItem(KEY,JSON.stringify(model));say('Layout tersimpan di browser ini')}catch(e){say('Gagal menyimpan: '+e.message)}}
function load(){try{let saved=JSON.parse(localStorage.getItem(KEY)||'null');if(!saved||!Array.isArray(saved.items))return defaults();if(!saved.template)return defaults();saved.items.forEach(o=>{if(o.type==='legend'&&!Array.isArray(o.legendSources)&&!Array.isArray(o.legendEntries)&&o.text==='Batas Provinsi|#5476c8\nBatas desa/kelurahan|#777777\nGrid geografis|#4b91bf')o.text=''});return saved}catch(e){return defaults()}}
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
 $('mlsGridMode').onchange=drawGrid;$('mlsGridZone').onchange=drawGrid;
 $('mlsInsetVisible').onchange=e=>{const o=model.items.find(x=>x.type==='inset');if(!o)return;snap();o.visible=e.target.checked;render()};
 $('mlsInsetBasemap').onchange=e=>{const o=model.items.find(x=>x.type==='inset');if(!o)return;snap();o.insetBasemap=e.target.value;render()};
 $('mlsInsetContent').onchange=e=>{const o=model.items.find(x=>x.type==='inset');if(!o)return;snap();o.insetContent=e.target.value;render()};
 $('mlsInsetArea').onchange=e=>{const o=model.items.find(x=>x.type==='inset');if(!o)return;snap();o.insetArea=Number(e.target.value);render()};
 $('mlsInsetSize').onchange=e=>{const o=model.items.find(x=>x.type==='inset');if(!o)return;snap();o.w=Math.min(27,Number(e.target.value));o.insetSize=o.w;render()};
$('mlsImportJson').onclick=()=>$('mlsJsonFile').click();$('mlsJsonFile').onchange=e=>{const f=e.target.files[0];if(!f)return;const rd=new FileReader();rd.onload=()=>{try{const v=JSON.parse(rd.result);if(!Array.isArray(v.items)||!v.frame||!paper[v.paper])throw new Error('Struktur layout tidak valid');snap();model=v;selected=null;render();say('Layout JSON berhasil diimpor')}catch(err){say('JSON tidak valid: '+err.message)}};rd.readAsText(f);e.target.value=''};$('mlsUndo').onclick=()=>{if(!history.length)return;future.push(copy(model));model=history.pop();render()};$('mlsRedo').onclick=()=>{if(!future.length)return;history.push(copy(model));model=future.pop();render()};
 page.addEventListener('click',e=>{if(e.target===page||e.target===objects)select(null)});
 document.addEventListener('keydown',e=>{if(!opened)return;if(e.key==='Escape')close();if((e.key==='Delete'||e.key==='Backspace')&&selected&&selected!=='__map__'&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName)){$('mlsDelete')?.click()}});
 window.addEventListener('afterprint',()=>document.body.classList.remove('mls-printing'));map.on('moveend zoomend resize',scheduleMapRefresh);
}
window.openMapLayoutStudio=open;
bind();
})();