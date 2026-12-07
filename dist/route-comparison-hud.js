(function(root,factory){
 'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.RouteComparisonHud=api;
})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 const arrows={left:'M18 12V-20Q18-36 2-36H-40M-21-54L-40-36L-21-18',right:'M-18 12V-20Q-18-36-2-36H40M21-54L40-36L21-18',ahead:'M0 12V-54M-20-34L0-54L20-34',back:'M-24 12V-27Q-24-54 0-54Q24-54 24-27V-8M8-24L24-8L40-24'};
 function mount(doc){
  let node=doc.getElementById('hfRouteComparison');if(node)return node;
  node=doc.createElement('section');node.id='hfRouteComparison';node.hidden=true;node.setAttribute('aria-label','导航方向与航线预览');
  node.innerHTML='<svg role="img" aria-label="水平透视导航预览"><g class="hf-plan-original-under"></g><g class="hf-plan-original-line"></g><g class="hf-plan-candidate-under"></g><g class="hf-plan-candidate-line"></g><circle class="hf-plan-origin" r="6"></circle><g class="hf-turn-glyph"><path class="hf-turn-under"></path><path class="hf-turn-line"></path></g><text class="hf-plan-own"></text></svg><div class="hf-plan-legend"><span class="hf-plan-label">航线预览</span><span><i></i>原航线</span><span><i class="hf-plan-dash"></i>建议路线</span></div>';
  doc.body.append(node);return node;
 }
 function paintRibbon(doc,group,segments,kind,outline){
  while(group.children.length>segments.length)group.lastElementChild.remove();
  for(let i=0;i<segments.length;i++){
   let path=group.children[i];if(!path){path=doc.createElementNS('http://www.w3.org/2000/svg','path');group.append(path);}
   const s=segments[i];path.setAttribute('class','hf-plan-segment '+(outline?'hf-plan-under':'hf-plan-line')+' hf-plan-'+kind);
   path.setAttribute('d','M'+s.a[0].toFixed(2)+' '+s.a[1].toFixed(2)+'L'+s.b[0].toFixed(2)+' '+s.b[1].toFixed(2));
   path.setAttribute('stroke-width',String(s.width+(outline?3:0)));path.setAttribute('stroke-dashoffset',String(-s.arc));
  }
 }
 function paint(doc,ctx,overlay,geometry){
  const node=mount(doc),canvas=doc.getElementById('flightView'),state=ctx?.state||{},mode=ctx?.mode||'l123';
  const active=overlay?.visible!==false&&overlay?.phase==='choice'&&!state.freeMapWorkspace&&state.status!=='editing';
  const overview=doc.defaultView?.flightView?.isOverview?.(),cue=overlay?.actionCue&&arrows[overlay.actionCue.direction]?overlay.actionCue:null,compare=mode!=='l1'&&overlay?.comparisonActive===true;
  if(!active||!canvas||overview||!compare&&!cue){node.hidden=true;return null;}
  const rect=canvas.getBoundingClientRect(),width=Math.min(520,rect.width*.58),height=Math.min(180,rect.height*.23),origin=[width/2,height*.84];
  if(width<180||height<100){node.hidden=true;return null;}
  const p=ctx.position,position=p&&[p.x,p.y],heading=Number.isFinite(state.displayHeading)?state.displayHeading:Number.isFinite(p?.heading)?p.heading:state.heading;
  const plan=compare&&geometry?.buildPerspective?.({original:overlay.executingRoute,candidate:overlay.candidateRoute,position,heading,width,height,origin});
  if(compare&&(!plan||!geometry?.ribbonSegments)){node.hidden=true;return null;}
  const left=rect.left+rect.width/2-origin[0],top=rect.top+rect.height*.62-origin[1];
  node.style.left=left+'px';node.style.top=top+'px';node.style.width=width+'px';node.style.height=height+'px';
  const svg=node.querySelector('svg');svg.setAttribute('viewBox','0 0 '+width+' '+height);
  // A shared horizontal perspective and tapered near/far strokes distinguish
  // this navigation preview from an upright map or a literal flight altitude.
  for(const kind of ['original','candidate']){
   const segments=plan?geometry.ribbonSegments(plan,kind):[];
   for(const layer of ['under','line'])paintRibbon(doc,node.querySelector('g.hf-plan-'+kind+'-'+layer),segments,kind,layer==='under');
  }
  const dot=node.querySelector('circle');dot.setAttribute('cx',origin[0]);dot.setAttribute('cy',origin[1]);dot.style.display=cue?'none':'';
  const glyph=node.querySelector('g.hf-turn-glyph'),path=cue?arrows[cue.direction]:'';glyph.style.display=cue?'':'none';glyph.setAttribute('transform','translate('+origin[0]+' '+(origin[1]-8)+') scale(.9 .55)');
  for(const n of glyph.querySelectorAll('path'))n.setAttribute('d',path);
  const own=node.querySelector('text');own.setAttribute('x',origin[0]);own.setAttribute('y',origin[1]+24);own.textContent=cue?cue.label:'本机';
  node.querySelector('div').style.display=compare?'':'none';
  node.dataset.representation=compare?'perspective-route-preview':'avoidance-direction';node.dataset.direction=cue?.direction||'';node.dataset.originX=String(left+origin[0]);node.dataset.originY=String(top+origin[1]);node.hidden=false;
  node.setAttribute('aria-label',cue?cue.label+(compare?'；原航线与建议路线的水平透视预览':'，尚未执行'):'原航线与建议路线的水平透视预览');return plan||{actionCue:cue,origin};
 }
 return {mount,paint};
});
