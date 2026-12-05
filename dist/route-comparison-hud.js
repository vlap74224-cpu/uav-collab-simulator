(function(root,factory){
 'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.RouteComparisonHud=api;
})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 function mount(doc){
  let node=doc.getElementById('hfRouteComparison');if(node)return node;
  node=doc.createElement('section');node.id='hfRouteComparison';node.hidden=true;node.setAttribute('aria-label','航线对比示意，原航线与建议路线均从本机位置出发');
  node.innerHTML='<svg role="img" aria-label="从同一本机位置出发的航线对比"><path class="hf-plan-under hf-plan-original"></path><path class="hf-plan-line hf-plan-original"></path><path class="hf-plan-under hf-plan-candidate"></path><path class="hf-plan-line hf-plan-candidate"></path><circle class="hf-plan-origin" r="7"></circle><text class="hf-plan-own">本机</text></svg><div class="hf-plan-legend"><span class="hf-plan-label">航线对比示意</span><span><i></i>原航线</span><span><i class="hf-plan-dash"></i>建议路线</span></div>';
  doc.body.append(node);return node;
 }
 function paint(doc,ctx,overlay,geometry){
  const node=mount(doc),canvas=doc.getElementById('flightView'),state=ctx?.state||{};
  const active=overlay?.visible!==false&&overlay?.comparisonActive===true&&overlay.phase==='choice'&&['l12','l123'].includes(ctx?.mode)&&!state.freeMapWorkspace&&state.status!=='editing';
  const view=doc.defaultView,overview=view?.flightView?.isOverview?.();
  if(!active||!geometry?.build||!canvas||overview){node.hidden=true;return null;}
  const rect=canvas.getBoundingClientRect(),width=Math.min(440,rect.width*.52),height=Math.min(280,rect.height*.38);
  if(width<180||height<130){node.hidden=true;return null;}
  const p=ctx.position,position=p&&[p.x,p.y],origin=[width/2,height*.8],heading=Number.isFinite(state.displayHeading)?state.displayHeading:Number.isFinite(p?.heading)?p.heading:state.heading;
  const plan=geometry.build({original:overlay.executingRoute,candidate:overlay.candidateRoute,position,heading,width,height,origin});
  if(!plan){node.hidden=true;return null;}
  // The ownship anchor is the centre of the actual flight viewport. This is a
  // screen-space plan of the real remaining routes, never an altitude overlay.
  const left=rect.left+rect.width/2-origin[0],top=rect.top+rect.height/2-origin[1];
  node.style.left=left+'px';node.style.top=top+'px';node.style.width=width+'px';node.style.height=height+'px';
  const svg=node.querySelector('svg');svg.setAttribute('viewBox','0 0 '+width+' '+height);
  const path=points=>points.map((p,i)=>(i?'L':'M')+p[0].toFixed(2)+' '+p[1].toFixed(2)).join(' ');
  for(const kind of ['original','candidate'])for(const n of node.querySelectorAll('path.hf-plan-'+kind))n.setAttribute('d',path(plan[kind]));
  const dot=node.querySelector('circle');dot.setAttribute('cx',origin[0]);dot.setAttribute('cy',origin[1]);
  const own=node.querySelector('text');own.setAttribute('x',origin[0]);own.setAttribute('y',origin[1]+25);
  node.dataset.representation='screen-route-plan';node.dataset.originX=String(left+origin[0]);node.dataset.originY=String(top+origin[1]);node.hidden=false;return plan;
 }
 return {mount,paint};
});
