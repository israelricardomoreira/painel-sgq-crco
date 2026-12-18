/* Painel SGQ · CRCO — js/navegacao.js (0.12.0: o app.js foi dividido por página; tudo continua no mesmo escopo global, na ordem do index.html) */
(window.PAINEL_ARQ=window.PAINEL_ARQ||{})['js/navegacao.js']='2.3.1';
  function pgVisLer(){ try{ return JSON.parse(localStorage.getItem('crco-pgvis')||'{}')||{}; }catch(e){ return {}; } }
  function pgVisDef(aba,on){ state.pgVis[aba]=on; try{ localStorage.setItem('crco-pgvis',JSON.stringify(state.pgVis)); }catch(e){} pgVisSw(); render(); }
  // 0.25.0: o botão Gráficos do topo saiu; nas páginas com visual próprio, o alternador fica no cabeçalho da página
  function pgVisSw(){ var el=$('pgVisSw'), k=state.aba; if (!el) return; if (!PG_VIS[k]){ el.innerHTML=''; return; } var on=!!state.pgVis[k];
    el.innerHTML='<div class="seg" role="group" aria-label="Como ver esta página"><button type="button" class="segb" data-pgvis="1" aria-pressed="'+on+'">Gráficos</button><button type="button" class="segb" data-pgvis="0" aria-pressed="'+(!on)+'">Tabela</button></div>'; segPillAtualizar(el); }
  function segPillAtualizar(root){
    var escopo=(root&&root.querySelectorAll)?root:document; if (!escopo||!escopo.querySelectorAll) return;
    escopo.querySelectorAll('.seg').forEach(function(seg){
      var atv=seg.querySelector('.segb[aria-pressed="true"]');
      if (!atv||!atv.offsetWidth){ seg.classList.add('sem-pill'); var p0=seg.querySelector(':scope > .seg-pill'); if (p0) p0.style.width='0'; return; }
      seg.classList.remove('sem-pill');
      var pill=seg.querySelector(':scope > .seg-pill');
      if (!pill){ pill=document.createElement('div'); pill.className='seg-pill'; pill.setAttribute('aria-hidden','true'); seg.insertBefore(pill,seg.firstChild); }
      pill.style.width=atv.offsetWidth+'px';
      pill.style.height=atv.offsetHeight+'px';
      pill.style.transform='translate3d('+atv.offsetLeft+'px,'+atv.offsetTop+'px,0)';
    });
  }
  var MENU_ICONS={
    sala:'<rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/><path d="M6 12l4-4 3 3 5-5"/>',
    geral:'<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    lanc:'<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    nat:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    eta:'<line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>',
    gar:'<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>',
    fv:'<path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>',
    ex:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M12 18v-6"/><path d="M9 15h6"/>',
    nao:'<circle cx="12" cy="12" r="9"/><path d="M4.93 4.93l14.14 14.14"/>',
    k1:'<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    cer:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 15l2 2 4-4"/>',
    at:'<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    des:'<path d="M3 3v18h18"/><path d="M18 9l-5 5-4-4-3 3"/>',
    pfi:'<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    pcm:'<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
    pmt:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/>',
    pcs:'<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    apr:'<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    pend:'<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    fp:'<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    sau:'<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
    pcf:'<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 14l2 2 4-4"/>',
    met:'<circle cx="12" cy="12" r="9"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    pn:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
    fot:'<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    pes:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/>',
    cfg:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    imp:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>'
  };
  function menuIconesInit(){
    var m=document.getElementById('menu'); if (!m||!m.querySelectorAll) return;
    m.querySelectorAll('.tab').forEach(function(b){
      if (b.querySelector('.m-ico')) return;
      var body=MENU_ICONS[b.dataset.tab]||'<circle cx="12" cy="12" r="4"/>';
      var svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('fill','none'); svg.setAttribute('stroke','currentColor');
      svg.setAttribute('stroke-width','1.75'); svg.setAttribute('stroke-linecap','round'); svg.setAttribute('stroke-linejoin','round');
      svg.setAttribute('class','m-ico'); svg.setAttribute('aria-hidden','true');
      svg.innerHTML=body;
      b.insertBefore(svg,b.firstChild);
    });
  }
  function menuPillAtualizar(){
    var m=document.getElementById('menu'); if (!m||!m.querySelector) return;
    var atv=m.querySelector('.tab[aria-current="page"]');
    if (!atv||!atv.offsetHeight){ m.classList.add('sem-mpill'); var p0=m.querySelector(':scope > .menu-pill'); if (p0) p0.style.opacity='0'; return; }
    m.classList.remove('sem-mpill');
    var pill=m.querySelector(':scope > .menu-pill');
    if (!pill){ pill=document.createElement('div'); pill.className='menu-pill'; pill.setAttribute('aria-hidden','true'); m.insertBefore(pill,m.firstChild); }
    pill.style.opacity='1';
    pill.style.height=atv.offsetHeight+'px';
    pill.style.transform='translate3d(0,'+atv.offsetTop+'px,0)';
  }
  function animarGraficosSvg(root){
    if (!root||!root.querySelectorAll) return;
    root.querySelectorAll('svg.gm-svg path[fill="none"]:not([data-draw])').forEach(function(p){
      p.setAttribute('data-draw','1');
      if (p.getAttribute('stroke-dasharray')) return;
      try{
        var len=Math.ceil(p.getTotalLength());
        if (len>0&&len<4000){ p.style.setProperty('--svg-len',String(len)); p.classList.add('svg-draw'); }
      }catch(e){}
    });
  }
  function animarPagina(el){ if (!el) return; el.classList.remove('pg-anim'); void el.offsetWidth; el.classList.add('pg-anim'); }
  function menuAbrir(sim){ document.body.classList.toggle('menu-aberto',!!sim); $('menuFundo').hidden=!sim; }
  function irAba(k){ var irVis=k==='vis'; if (irVis) k='geral'; // 0.25.0: a página Gráficos virou a seção Mais gráficos do Painel geral
    if ((k==='imp'||k==='eqp'||k==='apr'||k==='pes'||k==='pend'||PA_ABAS[k]) && !podeEscrever) k='geral'; if (typeof svModo==='function' && svModo()==='cert' && (k==='geral'||SO_SERV.indexOf(k)>=0)) k='cer'; if (k!=='sala' && state.svPresent && typeof svApresentacao==='function') svApresentacao(false); state.aba=k; document.body.setAttribute('data-aba',k); $('pgGeral').hidden=k!=='geral'; $('pgConteudo').hidden=k==='geral'||k==='imp'; $('importar').hidden=k!=='imp'; animarPagina(k==='geral'?$('pgGeral'):k==='imp'?$('importar'):$('pgConteudo')); $('pgTitulo').textContent=TITULOS[k]||''; pgVisSw(); menuAbrir(false); window.scrollTo(0,0); if (k==='geral'){ if (state.sujo&&state.sujo.geral) pagPendente('geral'); else renderGraficos(); } var kMenu=DES_GRUPO.indexOf(k)>=0?'des':k; menuIconesInit(); document.querySelectorAll('.tab').forEach(function(b){ if (b.dataset.tab===kMenu) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); /* 0.25.0: menu de navegação, não é tablist */ }); menuPillAtualizar(); desAbasRender();
    var MAP={sala:'tabSala',nat:'tabNat',k1:'tabK1',cer:'tabCer',eta:'tabEta',fp:'tabFp',ex:'tabEx',nao:'tabNao',at:'tabAt',tri:'tabTri',lanc:'tabLanc',rel:'tabRel',met:'tabMet',des:'tabDes',pend:'tabPend',gar:'tabGar',fv:'tabFv',pfi:'tabPfi',pcm:'tabPcm',pmt:'tabPmt',pcs:'tabPcs',pcf:'tabPcf',fot:'tabFot',cfg:'tabCfg',sau:'tabSau',eqp:'tabEqp',pes:'tabPes',apr:'tabApr',pn:'tabPn'}; Object.keys(MAP).forEach(function(x){ $(MAP[x]).hidden=state.aba!==x; });
    if (state.sujo && ['rel','tri','lanc','at'].indexOf(k)>=0) delete state.sujo[k]; else if (k!=='geral') pagPendente(k);
    if (k==='sala'&&typeof renderSalaVisual==='function') renderSalaVisual(); if (k==='rel') renderRel(); if (k==='cfg') renderCfg(); if (k==='sau') renderSau(); if (k==='eqp') renderEqp(); if (k==='apr') renderApr(); if (k==='pn'){ state._pnC=null; renderPn(); } if (k==='tri') renderTri(); if (k==='imp') renderExcluir();  if (k==='lanc') renderLanc(); if (k==='at') renderAtend(); if (k==='des') renderDes(); if (k==='geral') renderVis(); if (k==='pend') renderPendencias(); if (k==='gar') renderGargalo(); if (k==='fv') renderFilaViva(); if (irVis) setTimeout(function(){ var sv=$('secVis'); if (sv&&sv.scrollIntoView) sv.scrollIntoView({block:'start'}); },60); if (k==='pes') renderPes(); if (PA_ABAS[k]) paRender(k); segPillAtualizar(document); menuPillAtualizar(); var bv=$('btnVis'); if (bv) bv.setAttribute('aria-pressed',(k==='vis'||(PG_VIS[k]&&state.pgVis[k]))?'true':'false'); }
  // 0.24.0: a seção Equipe ficou com Desempenho e Aprendizagem; Relatórios por pessoa, Equipe e funções e Quem fez · Tri7 viraram abas do Desempenho
  var DES_GRUPO=['des','rel','eqp','tri'];
  function desAbaAtual(){ if (state.aba==='des') return state.desVis||(podeEscrever&&Object.keys(state.trab||{}).length?'vg':Object.keys(state.trab||{}).length?'trab':'dias'); return state.aba; }
  function desAbasRender(){ var el=$('desAbas'); if (!el) return; var em=DES_GRUPO.indexOf(state.aba)>=0; el.hidden=!em; if (!em){ el.innerHTML=''; return; }
    var cur=desAbaAtual(), A=[['vg','Visão geral',podeEscrever],['rel','Por pessoa',true],['eqp','Funções',podeEscrever],['tri','Quem fez · Tri7',true],['trab','Tempo de trabalho',true],['dias','Dias na etapa',true]];
    el.innerHTML='<div class="seg" role="group" aria-label="Abas do Desempenho">'+A.filter(function(a){ return a[2]; }).map(function(a){ return '<button type="button" class="segb" data-desaba="'+a[0]+'" aria-pressed="'+(cur===a[0])+'">'+a[1]+'</button>'; }).join('')+'</div>'; segPillAtualizar(el); }
  function desAbaIr(a){ if (a==='rel'||a==='eqp'||a==='tri') return irAba(a); state.desVis=a; if (state.aba==='des'){ renderDes(); desAbasRender(); } else irAba('des'); }
  function avRascunho(t){ var row=t.closest&&t.closest('#tabEx tr[data-cod]'); if (!row||!t.matches('select.mini,input.mini')) return false;
    var cod=row.dataset.cod, a=atoPorCod(cod); if (!a) return true; var res=row.querySelector('select').value, ob=row.querySelector('input').value.trim(), sv=state.aval[idDoc(cod)]||{};
    if ((sv.resultado||'')===res && (sv.obs||'')===ob) delete state.avDraft[cod]; else state.avDraft[cod]={res:res,obs:ob};
    row.classList.toggle('rasc',!!state.avDraft[cod]); var n=Object.keys(state.avDraft).length, b=$('avTudo'); if (b){ b.disabled=!n; b.textContent=n?'Salvar tudo ('+n+' alterada'+(n>1?'s':'')+')':'Salvar tudo'; }
    if (t.tagName==='SELECT'){ var bf=row.querySelector('[data-av-fb]'); if (res==='nc' && !bf){ var sb=row.querySelector('[data-av-salvar]'); sb.insertAdjacentHTML('afterend',' <button class="btn sm" type="button" data-av-fb="1" title="Abrir o feedback da pessoa que redigiu a exigência">→ Feedback</button>'); } else if (res!=='nc' && bf) bf.remove(); }
    return true; }
  function dicaGo(el,toq){ var g=el.dataset.goh?el:(el.closest&&el.closest('[data-go]')); return g&&g.dataset.goh?'<div class="tip-go">▸ '+(toq?'Toque de novo para ':'Clique para ')+esc(g.dataset.goh)+'</div>':''; }
  // no celular o 1º toque mostra a dica; o 2º toque no mesmo elemento abre
  function toqueSoDica(el){ if (Date.now()-toque.t>900 || toque.el!==el || !toque.novo || !el.hasAttribute('data-tip')) return false; toque.novo=false; return true; }
  function avisar(t){ var a=$('avisoDb'); a.textContent=t; a.hidden=false; }
  // 0.25.0: explicação longa vai para o "?" (gráfico e número na frente; o texto aparece quando a pessoa pede)
  var TXT_MAX_NOTA=110, TXT_MAX_HINT=170;
  function rolavelFoco(root){ root.querySelectorAll('.tbl-wrap:not([tabindex]), .scroll:not([tabindex]), #chartMeses:not([tabindex])').forEach(function(el){ el.setAttribute('tabindex','0'); if (!el.getAttribute('role')) el.setAttribute('role','region'); if (!el.getAttribute('aria-label')) el.setAttribute('aria-label','Tabela ou gráfico (role para ver tudo)'); }); }
  function txtEncolher(root){ if (!root||!root.querySelectorAll) return; rolavelFoco(root);
    root.querySelectorAll('.sec-h .note:not([data-enc]), p.hint:not([data-enc])').forEach(function(el){ el.setAttribute('data-enc','1');
      var lim=el.classList.contains('note')?TXT_MAX_NOTA:TXT_MAX_HINT; if ((el.textContent||'').trim().length<=lim) return;
      if (el.querySelector('button,input,select,textarea,label') || el.closest('.kpi-f,.go-lista,#protBox,.banner')) return;
      var b=document.createElement('button'); b.type='button'; b.className='txt-q'; b.setAttribute('aria-expanded','false'); b.innerHTML='<span aria-hidden="true">?</span> Como ler';
      b.addEventListener('click',function(e){ e.stopPropagation(); el.hidden=!el.hidden; b.setAttribute('aria-expanded',String(!el.hidden)); b.classList.toggle('on',!el.hidden); });
      el.hidden=true; el.classList.add('txt-enc'); el.parentNode.insertBefore(b,el); }); }
  (function(){ var fila=false; function rodar(){ fila=false; ['pgGeral','pgConteudo','importar'].forEach(function(id){ var r=document.getElementById(id); txtEncolher(r); animarGraficosSvg(r); }); menuIconesInit(); segPillAtualizar(document); menuPillAtualizar(); }
    function agenda(){ if (fila) return; fila=true; (window.requestAnimationFrame||setTimeout)(rodar); }
    if (typeof MutationObserver==='function') document.addEventListener('DOMContentLoaded',function(){ ['pgGeral','pgConteudo'].forEach(function(id){ var r=document.getElementById(id); if (r) new MutationObserver(agenda).observe(r,{childList:true,subtree:true}); }); menuIconesInit(); agenda(); });
    document.addEventListener('click',function(e){ var b=e.target&&e.target.closest&&e.target.closest('.segb'); if (b) (window.requestAnimationFrame||setTimeout)(function(){ segPillAtualizar(document); }); });
    if (typeof window!=='undefined'&&window.addEventListener) window.addEventListener('resize',function(){ segPillAtualizar(document); menuPillAtualizar(); });
  })();
