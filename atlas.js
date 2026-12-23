'use strict';
(()=>{
const $=id=>document.getElementById(id);
const {zones,world,cards,signals,charted,heat,totals}=window.SEAFLOOR;
const mobile=()=>innerWidth<=860;
const landscape=()=>mobile()&&innerHeight<=490&&innerWidth>innerHeight;
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const fmt=n=>n.toLocaleString('en-US');
const code=(n,len=2)=>String(n).padStart(len,'0');
const glyph=name=>'<svg class="arrow" aria-hidden="true"><use href="#i-'+name+'"/></svg>';
const captions=['Site report','Open lead','Known wreck or object','Natural relief','Survey artefact','Ruled out'];
const reasons=[
 'This return was investigated in a separate site report. A report alone does not confirm a wreck.',
 'The shape could belong to a vessel. The available evidence is too limited to classify it as a possible wreck.',
 'The investigation found an existing record that could explain the shape.',
 'The reviewer judged this feature more likely to be rock or natural relief than a ship.',
 'A pattern in the survey grid or the way it was processed can look like a straight edge.',
 'The reviewers found too little evidence to pursue this return as a wreck.'
];
const colors=['#fff','#7cdafa','#bbbff7','#90b1e4','#91d8cf','#ddc397'];
const short=signals.map(([z,c,l,w,p,why],i)=>({n:i+1,key:'echo-'+code(i+1,3),zone:z,kind:'scan',cat:c,length:l,width:w,pic:p,title:captions[c],body:reasons[c],status:why||captions[c]}));
cards.forEach(c=>c.key=c.kind==='lead'?'lead-'+code(c.n-17):'site-'+code(c.n));
const choices=[...cards,...short], reports=cards.slice(0,17),openLeads=cards.slice(17);
const layers=[
 ['sites','Site reports',17,'#fff'],['leads','Open leads',38,'#8fd3ff'],['scan','AI detections',800,'#97afff'],['known','Charted wrecks',325,'#ffd597'],['heat','Scan density',totals.objects,'#85dbd6']
];
let visible={sites:true,leads:!mobile(),scan:true,known:false,heat:true};
let tab='sites',selected=null,category=-1,area=-1,view=[],previous=null,zoomTimer,showTimer,scrollTimer;
const map=L.map('map',{minZoom:1.25,maxZoom:8.25,zoomSnap:.25,zoomControl:false,attributionControl:false,worldCopyJump:false,keyboard:true,zoomAnimation:true,maxBounds:[[-33,-245],[82,61]],inertia:true});
const bathy=L.imageOverlay('a/overview.webp',world,{zIndex:1,className:'bathy',interactive:false,alt:''}).addTo(map);
let fullMapRequested=false;
function upgradeRelief(){
 if(fullMapRequested)return;
 const projectedWidth=map.latLngToLayerPoint(world[1]).x-map.latLngToLayerPoint(world[0]).x;
 if(projectedWidth*Math.min(devicePixelRatio||1,2)<1680)return;
 fullMapRequested=true;
 const source=new Image();
 source.onload=()=>bathy.setUrl(source.src);
 source.onerror=()=>{fullMapRequested=false};
 source.src='a/relief.jpg';
}
const detailTiles=new Map();
const bounds=L.latLngBounds(zones.slice(0,29).map(z=>z.p));
function spacing(){
 const style=document.documentElement.style;
 if(!selected){
   style.setProperty('--introHeight',$('intro').offsetHeight+'px');
   style.setProperty('--listHeight',$('catalog').offsetHeight+'px');
 }
}
function home(animate=true){
 spacing();
 const top=mobile()&&!landscape()?[$('intro').offsetLeft+17,$('intro').getBoundingClientRect().bottom+24]:[$('side').offsetWidth+56,105];
 const end=mobile()&&!landscape()?[28,innerHeight-$('catalog').getBoundingClientRect().top+77]:[innerWidth>1090?94:51,63];
 if(landscape()){top[0]=289;top[1]=65;end[0]=46;end[1]=47}
 const cfg={paddingTopLeft:top,paddingBottomRight:end,duration:1.14,animate:animate&&!reduce.matches};
 map.stop();
 if(cfg.animate)map.flyToBounds(bounds,cfg);else map.fitBounds(bounds,cfg);
}
function locate(o,animate=true){
 const p=zones[o.zone].p;
 if(!p){
   home(false);
   return
 }
 const phone=mobile()&&!landscape(),width=innerWidth,height=innerHeight;
 const cx=phone?width*.5:((width-$('detail').offsetWidth)+(width>1180?$('side').offsetWidth:0))*.5;
 const cy=phone?Math.max(76,$('detail').getBoundingClientRect().top*.5+22):height*.506;
 const level=o.kind==='scan'?5.4:zones[o.zone].bounds?(phone?6.86:7.3):(phone?5.85:6.14);
 const pt=map.project(p,level).subtract([cx-width*.5,cy-height*.5]);
 const center=map.unproject(pt,level);
 map.stop();
 if(animate&&!reduce.matches)map.flyTo(center,level,{duration:1.29,easeLinearity:.2});else map.setView(center,level,{animate:false});
}
const field=document.createElement('canvas');
const pane=map.createPane('survey');pane.style.zIndex='415';pane.style.pointerEvents='none';
field.id='field';field.setAttribute('aria-hidden','true');pane.appendChild(field);
const ctx=field.getContext('2d');
const project=p=>map.latLngToContainerPoint(p);
let paintId;
function paint(){
 paintId=0;
 L.DomUtil.setPosition(field,map.containerPointToLayerPoint([0,0]));
 const {x:w,y:h}=map.getSize();
 const scale=Math.min(devicePixelRatio||1,2);
 if(field.width!==Math.round(w*scale)||field.height!==Math.round(h*scale)){
 field.width=Math.round(w*scale);field.height=Math.round(h*scale);field.style.width=w+'px';field.style.height=h+'px'}
 ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,w,h);
 const z=map.getZoom(),fade=selected ? (selected.kind==='scan' ? .22 : .1) : 1;
 if(visible.heat){
  ctx.save();
  for(const [i,j,q] of heat){
   const a=project([13+2*j,-171+2*i]),r=(6.6+q*1.64)*Math.pow(2,Math.min(3.35,z-3.1)*.68);
   if(a.x<-r||a.x>w+r||a.y<-r||a.y>h+r)continue;
   const g=ctx.createRadialGradient(a.x,a.y,0,a.x,a.y,r);
   g.addColorStop(0,'rgba(91,207,255,'+(.082*q*fade)+')');g.addColorStop(1,'rgba(55,136,250,0)');
   ctx.fillStyle=g;ctx.fillRect(a.x-r,a.y-r,r*2,r*2);
  }
  ctx.restore()
 }
 if(visible.scan){
   let counts={};
   for(const o of short){
    let zc=zones[o.zone].p;if(area===-2||!zc||category>=0&&o.cat!==category||area>=0&&o.zone!==area)continue;
    const c=project(zc),i=counts[o.zone]||0;counts[o.zone]=i+1;
    const spread=Math.max(.7,Math.min(3.6,Math.pow(2,.55*(z-3))));
    const r=3.08*spread*Math.sqrt(i+.65),alpha=2.399963*i+o.zone;
    const x=c.x+Math.cos(alpha)*r,y=c.y+Math.sin(alpha)*r;
    if(x<-10||y<-10||x>w+10||y>h+10)continue;
    ctx.beginPath();ctx.arc(x,y,(tab==='scan'?1.67:1.14)*Math.min(1.46,spread),0,Math.PI*2);
    ctx.globalAlpha=fade*(tab==='scan'?.96:.74);
    ctx.fillStyle=tab==='scan'?colors[o.cat]:'#e3efff';ctx.fill();
    ctx.strokeStyle='#162d78';ctx.lineWidth=.63;ctx.stroke()
   }
 }
 if(visible.known){
  for(const [zone,n] of charted){
   if(!zones[zone].p)continue;
   const p=project(zones[zone].p);ctx.globalAlpha=fade;
   for(let j=0;j<n;j++){
    const r=4*Math.sqrt(j+.15)*Math.min(3,Math.max(.7,z*.31)),a=j*2.399963;
    const x=p.x+Math.cos(a)*r,y=p.y+Math.sin(a)*r;
    ctx.beginPath();ctx.arc(x,y,2.4,0,Math.PI*2);ctx.fillStyle='#ffdc99';ctx.fill();ctx.strokeStyle='#5e441a';ctx.lineWidth=1;ctx.stroke()
   }
  }
 }
 ctx.globalAlpha=1;
}
function drawSoon(){if(!paintId)paintId=requestAnimationFrame(paint)}
let marks=[],focusArea;
function refreshMap(){
 upgradeRelief();
 const viewport=map.getBounds().pad(.1),zoom=map.getZoom();
 zones.forEach((v,i)=>{
   if(!v.bounds)return;
   const want=zoom>=5.45&&viewport.intersects(L.latLngBounds(v.bounds));
   if(want&&!detailTiles.has(i))detailTiles.set(i,L.imageOverlay('a/region'+i+'.jpg',v.bounds,{className:'patch',zIndex:selected?.zone===i?6:3,interactive:false,alt:''}).addTo(map));
   if(!want&&detailTiles.has(i)){detailTiles.get(i).remove();detailTiles.delete(i)}
   if(detailTiles.has(i))detailTiles.get(i).setZIndex(selected?.zone===i?6:3)
 });
 const occupied=[],m=mobile();
 for(const a of marks){
  const base=map.latLngToLayerPoint(zones[a.zone].p);
  let p=base;const gap=a.type==='signals'?(m?24:29):(m?22:25);
  for(let n=0;n<115&&occupied.some(o=>o.distanceTo(p)<gap);n++){
   const r=(1+Math.floor(n/9))*gap,ang=(n*2/9-.5)*Math.PI;
   p=base.add([Math.cos(ang)*r,Math.sin(ang)*r])
  }
  occupied.push(p);
  const target=map.layerPointToLatLng(p);
  a.pin.setLatLng(target);
  a.line.setLatLngs([zones[a.zone].p,target]).setStyle({opacity:p.distanceTo(base)>1?.59:0});
 }
 drawSoon()
}
function marksForMap(){
 for(const m of marks){m.pin.remove();m.line.remove()}marks=[];
 focusArea?.remove();focusArea=null;
 let batches=[];
 const group=(list,type)=>{
   const sets=new Map();
   for(const o of list){if(zones[o.zone].p){if(!sets.has(o.zone))sets.set(o.zone,[]);sets.get(o.zone).push(o)}}
   for(const [zone,items] of sets)batches.push({zone,items,type:type||items[0].kind})
 };
 if(selected)group([selected],selected.kind==='scan'?'signals':selected.kind);
 if(tab==='scan'&&visible.scan&&!selected){
    group(view,'signals');
    // Keep a single interactive marker for each nearby group at low zoom.
    // Zooming separates its member regions without inventing precise positions.
    if(map.getZoom()<6.25&&area<0){
      const large=[];
      for(const b of batches.sort((a,b)=>b.items.length-a.items.length)){
        const pos=project(zones[b.zone].p);
        const hit=large.find(a=>a.pt.distanceTo(pos)<(mobile()?44:43));
        if(hit){
          hit.items=hit.items.concat(b.items);hit.parts.push(b.zone)
        }else large.push({...b,pt:pos,parts:[b.zone]})
      }
      batches=large;
    }
 }
 if(!selected){
  if(visible.sites)group(reports);
  if(visible.leads)group(openLeads,'lead')
 }
 if(selected&&zones[selected.zone].p)focusArea=L.circle(zones[selected.zone].p,{radius:selected.kind==='scan'?162000:zones[selected.zone].bounds?85000:135000,color:'#fff',weight:1.65,dashArray:'5 8',opacity:.93,fillColor:'#fff',fillOpacity:.08,interactive:false}).addTo(map);
 for(const {zone,items,type,parts=[]} of batches){
  const z=zones[zone],n=items.length;
  const label=(parts.length>1?'Zoom in':z.name)+' · '+n+' '+(type==='signals'?'detection':type==='lead'?'lead':'site')+(n===1?'':'s');
  const html='<div class="pin '+type+(n>1?' many':'')+(selected?' focus':'')+(n>=100?' large':'')+'">'+(n>1||type==='signals'&&!selected?n:'')+'</div>';
  const main=type==='signals'||type==='site';
  const pin=L.marker(z.p,{icon:L.divIcon({className:'mark',html,iconSize:main?[26,26]:[20,20]}),keyboard:true,riseOnHover:true,zIndexOffset:main?500:100}).addTo(map);
  pin.getElement().setAttribute('aria-label',label);
  pin.bindTooltip(label,{className:'tag',direction:'auto',offset:[11,0]});
  pin.on('click',e=>{
   if(selected){locate(selected);return}
   if(type==='signals'&&parts.length>1){
     const x=mobile()&&!landscape()?innerWidth*.5:(innerWidth+(landscape()?260:$('side').offsetWidth))*.5;
     const y=mobile()&&!landscape()?($('intro').getBoundingClientRect().bottom+$('catalog').getBoundingClientRect().top)*.5:innerHeight*.50;
     const next=Math.min(6.5,map.getZoom()+1.5);
     const target=map.project(z.p,next).subtract([x-innerWidth*.5,y-innerHeight*.5]);
     map.setView(map.unproject(target,next),next,{animate:!reduce.matches});
     return
   }
   if(type==='signals'){area=zone;listing()}
   previous=$('home');openRecord(items[0],{keyboard:e.originalEvent?.detail===0})
  });
  const line=L.polyline([],{color:'#213470',weight:1.25,interactive:false,opacity:0}).addTo(map);
  marks.push({pin,line,zone,type})
 }
 refreshMap()
}
function photo(o,large=false){
 const medium=large?'fetchpriority="high"':'loading="lazy" decoding="async"';
 if(o.kind!=='scan')return '<img '+medium+' alt="'+(large?'Sonar view of '+o.title.toLowerCase():'')+'" width="720" height="720" src="a/echo'+o.n+'.jpg">';
 if(o.pic<0)return large?'No image available':'—';
 const x=o.pic%8,y=Math.floor(o.pic/8)%5;
 const style='background-position:'+x*100/7+'% '+y*25+'%;';
 const img='a/strip'+Math.floor(o.pic/40)+'.webp';
 return '<span class="strip" role="img" aria-label="Sonar return" '+(large?'':'data-file="'+img+'"')+' style="'+style+(large?'background-image:url('+img+')':'')+'"></span>'
}
const observer=new IntersectionObserver(entries=>{
 for(const en of entries)if(en.isIntersecting){
  en.target.style.backgroundImage='url('+en.target.dataset.file+')';
  observer.unobserve(en.target)
 }
},{root:$('list'),rootMargin:'190px'});
function row(o){
 return '<button class="item" type="button" data-key="'+o.key+'"><span class="photo">'+photo(o)+'</span><span class="row"><b>'+o.title+'</b><small>'+zones[o.zone].name+(o.kind==='scan'?' · '+code(o.n,3):'')+'</small></span>'+glyph('right')+'</button>'
}
function listing(){
 $('filters').hidden=tab!=='scan';$('clear').hidden=area===-1;
 $('islands').hidden=tab!=='scan'||area!==-1||category>=0;
 document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===tab)));
 if(tab==='scan'){
   const at=area===-2?short.filter(o=>!zones[o.zone].p):area<0?short:short.filter(o=>o.zone===area);
   if(category>=0&&!at.some(o=>o.cat===category))category=-1;
   $('filter').innerHTML=['All verdicts',...captions].map((k,i)=>{
     const n=i?at.filter(o=>o.cat===i-1).length:at.length;
     return '<option value="'+(i-1)+'" '+(n?'':'disabled')+'>'+k+' ('+n+')</option>'
   }).join('');
   $('filter').value=String(category);$('islands').hidden=area!==-1||category>=0;
   view=at.filter(o=>category<0||o.cat===category)
 }else view=tab==='sites'?reports:openLeads;
 let s='';
 for(const o of view){
   if(o===reports[0])s+='<h2 class="eyebrow">No public match · 12</h2>';
   if(o===reports[12])s+='<h2 class="eyebrow">Charted or known · 5</h2>';
   if(o===openLeads[0])s+='<h2 class="eyebrow">Unresolved · 38</h2>';
   if(tab==='scan'&&o===view[0])s+='<h2 class="eyebrow">'+(area===-2?'Pacific islands · '+view.length:area>=0?zones[area].name+' · '+view.length:'One scan · '+view.length+' sites')+'</h2>';
   s+=row(o)
 }
 observer.disconnect();$('list').innerHTML=s;$('list').scrollTo(0,0);
 $('list').querySelectorAll('[data-file]').forEach(o=>observer.observe(o));
 spacing()
}

function announce(s){
 $('message').textContent=s;$('message').hidden=false;
 clearTimeout(showTimer);showTimer=setTimeout(()=>$('message').hidden=true,2200)
}
function updateHash(key){
 if(location.protocol==='file:')return;
 history.replaceState(null,'',location.pathname+(key?'#'+key:''))
}
function controls(){
 $('layer-list').innerHTML=layers.map(([k,t,n,c])=>'<label style="--color:'+c+'"><input type="checkbox" data-layer="'+k+'" '+(visible[k]?'checked':'')+'><span class="check"></span>'+t+'<b>'+fmt(n)+'</b></label>').join('')
}
function expand(state){
 $('toggle').setAttribute('aria-expanded',String(state));
 $('layer-list').hidden=!state
}
function changeTab(next,reset=true){
 if(selected)hide(false,false);
 tab=next;area=category=-1;
 visible.sites=tab==='sites';visible.leads=tab==='leads'||(tab==='sites'&&!mobile());visible[tab]=true;
 controls();listing();marksForMap();
 if(reset)home(false);
 if(mobile())expand(false)
}
function openRecord(o,{animate=true,keyboard=false,focus=null,hash=true}={}){
 const was=selected;
 const next=o.kind==='scan'?'scan':o.kind==='lead'?'leads':'sites';
 if(next!==tab||!view.includes(o))changeTab(next,false);
 visible[tab]=true;
 selected=o;document.body.classList.add('detail');$('detail').hidden=false;
 const isScan=o.kind==='scan',isLead=o.kind==='lead',n=isLead?o.n-17:o.n;
 $('idx').textContent=(isScan?'Detection ':isLead?'Lead ':'Site ')+code(n,isScan?3:2)+' / '+(isScan?800:isLead?38:17);
 let group=view.filter(r=>r.zone===o.zone);
 let other=group[(group.indexOf(o)+1)%group.length];
 const fact=(label,value)=>'<div><span class="eyebrow">'+label+'</span><b>'+value+'</b></div>';
 const image='<figure><div class="scene">'+photo(o,true)+'</div><figcaption><span>NOAA sonar</span><span>'+(isScan?'Review sample':'Regional record')+'</span></figcaption></figure>';
 let info='<div class="copy"><h2>'+o.title+'</h2><small>'+zones[o.zone].name+(zones[o.zone].p?'':' · Beyond map extent')+'</small>';
 const badge=o.status+(isScan?'':' · '+o.confidence+' confidence');
 if(badge!==o.title)info+='<span class="badge '+o.kind+'">'+badge+'</span>';
 info+='<div class="stats">'+fact('Length','≈ '+o.length+' m')+fact('Width','≈ '+o.width+' m')+(isScan?'':fact('Depth',o.depth))+'</div>';
 info+='<p>'+o.body+'</p>';
 if(group.length>1)info+='<button type="button" class="sideButton" id="related">Next in this region · '+(group.indexOf(o)+1)+' / '+group.length+' →</button>';
 info+='<p class="note">'+(isLead?'This lead is separate from the 12 possible wrecks. ':isScan?'The scan flags shapes, not confirmed wrecks. ':'')+'Only broad regions are shown to protect the sites. Measurements are approximate.</p></div>';
 $('sheet').innerHTML=image+info;$('sheet').scrollTop=0;
 if($('related'))$('related').onclick=()=>openRecord(other,{focus:'related'});
 $('prev').disabled=$('next').disabled=view.length<2;
 const list=$('list'),btn=list.querySelector('[data-key="'+o.key+'"]');
 list.querySelector('[aria-current=true]')?.removeAttribute('aria-current');
 if(btn){btn.setAttribute('aria-current','true');if(btn.offsetParent)btn.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})}
 if(hash)updateHash(o.key);
 if(mobile())expand(false);
 marksForMap();
 if(was?.zone!==o.zone||!animate||map.getZoom()<4)locate(o,animate);
 if(keyboard||focus)$(focus||'close')?.focus({preventScroll:true})
}
function move(delta,focus){
 if(!selected||!view.length)return;
 const i=view.indexOf(selected);
 openRecord(view[(i+view.length+delta)%view.length],{focus})
}
function hide(refocus=false,reset=true){
 const o=selected;selected=null;$('detail').hidden=true;
 document.body.classList.remove('detail');
 const btn=$('list').querySelector('[aria-current=true]');btn?.removeAttribute('aria-current');
 if(!o)return;
 controls();spacing();marksForMap();
 if(reset){updateHash('');home()}
 if(refocus){(previous?.isConnected?previous:btn||$('home')).focus({preventScroll:true})}
 previous=null;
 if(btn&&mobile())btn.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
}
function reset(){
 if(selected)hide(false,false);
 area=-1;category=-1;tab='sites';visible={sites:true,leads:!mobile(),scan:true,known:false,heat:true};
 updateHash('');controls();listing();marksForMap();expand(innerWidth>=1130&&innerHeight>=625);home()
}
function hashOpen(){
 if(location.hash==='#film'){
   if(!$('film').open)showDialog('film',false);
   return
 }
 if($('film').open)$('film').close();
 const target=choices.find(o=>o.key===location.hash.slice(1));
 if(target)openRecord(target,{animate:false,hash:false});
 else if(selected)hide(false)
}
$('switcher').onclick=e=>{const el=e.target.closest('button[data-tab]');if(el)changeTab(el.dataset.tab)};
$('filter').onchange=()=>{category=Number($('filter').value);if(selected)hide(false);listing();marksForMap()};
$('islands').onclick=()=>{area=-2;category=-1;listing();marksForMap();openRecord(view[0])};
$('clear').onclick=()=>{area=-1;category=-1;if(selected)hide(false);listing();marksForMap();home()};
$('list').onclick=e=>{
 const b=e.target.closest('button[data-key]');if(!b)return;
 previous=b;openRecord(choices.find(o=>o.key===b.dataset.key),{keyboard:e.detail===0})
};
$('toggle').onclick=()=>expand($('layer-list').hidden);
$('layer-list').onchange=e=>{
 const key=e.target.dataset.layer;if(!key)return;
 visible[key]=e.target.checked;
 marksForMap()
};
$('close').onclick=()=>hide(true);
$('prev').onclick=()=>move(-1,'prev');$('next').onclick=()=>move(1,'next');
$('brand').onclick=reset;$('home').onclick=reset;
$('plus').onclick=()=>map.zoomIn(1);$('minus').onclick=()=>map.zoomOut(1);
$('copy').onclick=async()=>{
 if(!selected)return;
 const url=location.href.split('#')[0]+'#'+selected.key;
 try{await navigator.clipboard.writeText(url);announce('Link copied')}catch{prompt('Copy this link',url)}
};
function showDialog(id,autoplay=true){
 const dlg=$(id);dlg.showModal();dlg.scrollTop=0;dlg.querySelector('.x').focus({preventScroll:true});
 if(id==='film'){
   const movie=dlg.querySelector('video');
   if(!movie.poster)movie.poster=movie.dataset.poster;
   movie.currentTime=0;
   if(autoplay){updateHash('film');movie.play().catch(()=>{})}
 }
}
$('watch').onclick=()=>showDialog('film');
$('info').onclick=()=>showDialog('about');
for(const dlg of document.querySelectorAll('dialog')){
 dlg.querySelector('.x').onclick=()=>dlg.close();
 dlg.addEventListener('close',()=>{
  const video=dlg.querySelector('video');
  if(!video)return;
  video.pause();
  if(location.hash==='#film')updateHash(selected?.key||'')
 });
 dlg.addEventListener('click',e=>{
  if(e.target!==dlg)return;
  const r=dlg.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close()
 })
}
addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey||document.querySelector('dialog[open]')||e.target.tagName==='SELECT')return;
 if(e.key==='Escape'){if(selected){e.preventDefault();hide(true)}else expand(false);return}
 if(!selected)return;
 if(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key)){
  e.preventDefault();e.stopPropagation();move(e.key==='ArrowRight'||e.key==='ArrowDown'?1:-1)
 }
},true);
addEventListener('hashchange',hashOpen);
addEventListener('resize',()=>{clearTimeout(zoomTimer);zoomTimer=setTimeout(()=>{
 map.invalidateSize({pan:false});if(mobile())expand(false);
 if(selected)locate(selected,false);else home(false);refreshMap()
},105)});
map.on('click',event=>{
  if(mobile()||innerWidth<1130)expand(false);
  if(selected)return;
  if(visible.known){
    const hits=charted.filter(([i])=>zones[i].p).map(([i,n])=>({name:zones[i].name,n,d:project(zones[i].p).distanceTo(event.containerPoint)})).sort((a,b)=>a.d-b.d);
    if(hits[0]?.d<26){announce(hits[0].name+' · '+hits[0].n+' charted '+(hits[0].n===1?'wreck':'wrecks'));return}
  }
  if(visible.scan&&tab!=='scan'){
   const near=short.filter(o=>zones[o.zone].p).map(o=>({o,d:project(zones[o.zone].p).distanceTo(event.containerPoint)})).sort((a,b)=>a.d-b.d)[0];
   if(near?.d<27){
     changeTab('scan',false);area=near.o.zone;listing();openRecord(near.o)
   }
  }
 });
map.on('zoomend',()=>{if(tab==='scan'&&!selected)marksForMap()});map.on('moveend',refreshMap);map.on('move zoom',drawSoon);
function initialize(){
 controls();listing();expand(innerWidth>=1130&&innerHeight>=625);home(false);
 marksForMap();hashOpen();
 document.fonts.ready.then(()=>{if(!selected)home(false)})
}
initialize();
})();
