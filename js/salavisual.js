/* Painel SGQ · CRCO — js/salavisual.js (2.0.0: Sala Visual — Dashboard Executivo + Modo Apresentação) */
(window.PAINEL_ARQ=window.PAINEL_ARQ||{})['js/salavisual.js']='2.3.2';
  var _svId=0;
  function svClamp(v, lo, hi){ return v<lo?lo:v>hi?hi:v; }
  // Catmull-Rom para Bézier cúbica suave sem ultrapassar teto/piso do gráfico
  function svSmoothPath(pts, yMin, yMax){
    if (!pts||!pts.length) return '';
    if (pts.length===1) return 'M'+pts[0].x.toFixed(1)+','+pts[0].y.toFixed(1);
    var d='M'+pts[0].x.toFixed(1)+','+pts[0].y.toFixed(1), i, p0, p1, p2, p3, c1x, c1y, c2x, c2y;
    for (i=0;i<pts.length-1;i++){
      p0=pts[Math.max(0,i-1)]; p1=pts[i]; p2=pts[i+1]; p3=pts[Math.min(pts.length-1,i+2)];
      c1x=p1.x+(p2.x-p0.x)/6; c1y=p1.y+(p2.y-p0.y)/6;
      c2x=p2.x-(p3.x-p1.x)/6; c2y=p2.y-(p3.y-p1.y)/6;
      if (yMin!=null&&yMax!=null){ c1y=svClamp(c1y,yMin,yMax); c2y=svClamp(c2y,yMin,yMax); }
      d+=' C'+c1x.toFixed(1)+','+c1y.toFixed(1)+' '+c2x.toFixed(1)+','+c2y.toFixed(1)+' '+p2.x.toFixed(1)+','+p2.y.toFixed(1);
    }
    return d;
  }

  function svApresentacao(on){
    state.svPresent=!!on;
    if (document&&document.body) document.body.classList.toggle('sv-present',!!on);
    try{
      if (on){
        var el=document.documentElement;
        if (el&&el.requestFullscreen&&!document.fullscreenElement) Promise.resolve(el.requestFullscreen()).catch(function(){});
      } else {
        if (document.exitFullscreen&&document.fullscreenElement) Promise.resolve(document.exitFullscreen()).catch(function(){});
      }
    }catch(e){}
  }

  function svDeltaTxt(v, prev, un, menor){
    if (v==null||prev==null||isNaN(v)||isNaN(prev)) return null;
    var d=v-prev, abs=Math.abs(d);
    if (abs<0.005) return {txt:'estável vs anterior', cls:'mute'};
    var bom=menor==null?null:(menor?d<0:d>0);
    var suf=un==='%'?' p.p.':un==='min'?' min':un==='d.u.'?' d.u.':'';
    var dec=un==='min'?2:un===''?0:1;
    return {txt:(d>0?'▲ +':'▼ −')+numBR(abs,dec)+suf, cls:bom===true?'good':bom===false?'crit':'mute'};
  }

  function svUltIdx(vals){
    var idx=-1, i;
    for (i=0;i<vals.length;i++) if (vals[i]!=null&&!isNaN(vals[i])) idx=i;
    return idx;
  }

  function svSerieHero(met, modo){
    var atr=typeof atrAtual==='function'?atrAtual():'RI';
    var svM=typeof svModo==='function'?svModo():'ri';
    var mSel=state.periodo&&state.periodo!=='todos'?state.periodo:null;
    var meta1=typeof metaDe==='function'?metaDe('KPI-01',16.5):16.5;
    var meta13=typeof metaDe==='function'?metaDe('KPI-13',15):15;

    // Modo dia a dia dentro de um mês específico no RI
    if (mSel && modo==='dia' && atr==='RI'){
      var fer=Motor.feriadoSet(state.extras||[]);
      var atos=atosDoMes(mSel), Rall=atos.filter(function(a){ return a.cat==='R'; }), Rlim=resumo(atos).R.filter(function(a){ return a.bruto!=null; });
      var nc={}; (typeof incTodos==='function'?incTodos():[]).forEach(function(r){ if (r.t==='RI') nc[r.c]=1; });
      var S=state.senhas&&state.senhas[mSel]?state.senhas[mSel].L.filter(function(x){ return x.c!=null&&x.e!=null; }):[];
      var dset={}, p=mSel.split('-').map(Number), nd=new Date(Date.UTC(p[0],p[1],0)).getUTCDate(), d;
      for (d=1;d<=nd;d++){ var iso=mSel+'-'+(d<10?'0':'')+d; if (typeof trDiaUtil==='function'&&trDiaUtil(iso,fer)) dset[iso]=1; }
      var G={}, addIt=function(arr, fnDia){ arr.forEach(function(x){ var k=fnDia(x); if (k&&k.slice(0,7)===mSel){ (G[k]=G[k]||[]).push(x); dset[k]=1; } }); };
      var fnAt=function(a){ return String(a.fin||'').slice(0,10); };
      var fnSn=function(x){ return String(x.dia||'').slice(0,10); };
      if (met==='k2') addIt(Rall,fnAt);
      else if (met==='k1') addIt(Rall,fnAt);
      else if (met==='med') addIt(Rlim,fnAt);
      else if (met==='vol') addIt(atos,fnAt);
      else if (met==='esp') addIt(S,fnSn);
      var dias=Object.keys(dset).sort();
      var vals=[], extras=[], labs=[], tits=[], parc=[];
      dias.forEach(function(dia){
        var L=G[dia]||[], v=null, ex='sem registros';
        labs.push(String(+dia.slice(8)));
        tits.push(fmtData(dia));
        if (met==='k1'){ if (L.length){ var q1=L.filter(function(a){ return nc[a.c]; }).length; v=q1/L.length*100; ex=q1+' de '+L.length+' registrados com inconformidade'; } }
        else if (met==='k2'){ if (L.length){ var q2=L.filter(ok).length; v=q2/L.length*100; ex=q2+' de '+L.length+' no prazo'; } }
        else if (met==='med'){ if (L.length){ v=mediana(L.map(function(a){ return a.bruto; })); ex=L.length+' atos registrados'; } }
        else if (met==='vol'){ v=L.length; ex=L.length+' atos finalizados'; }
        else if (met==='esp'){ if (L.length){ v=L.reduce(function(s,x){ return s+x.e; },0)/L.length/60; ex=L.length+' senhas chamadas'; } }
        vals.push(v); extras.push(ex); parc.push(met!=='vol'&&L.length>0&&L.length<(typeof GM_MIN_DIA!=='undefined'?GM_MIN_DIA:5));
      });
      var cfgs={
        k1:{titulo:'KPI-01 · Inconformidades por dia', un:'%', meta:meta1, menor:true, tipo:'spline', cor:'var(--brand-fill)'},
        k2:{titulo:'KPI-02 · No prazo por dia', un:'%', meta:100, menor:false, tipo:'spline', cor:'var(--good)'},
        med:{titulo:'Mediana até o registro por dia', un:'d.u.', meta:20, menor:true, tipo:'spline', cor:'var(--serie)', zero:true},
        vol:{titulo:'Volume RI por dia', un:'', meta:null, menor:null, tipo:'bar', cor:'var(--s-liq)', zero:true},
        esp:{titulo:'KPI-13 · Espera média por dia', un:'min', meta:meta13, menor:true, tipo:'spline', cor:'var(--c2)', zero:true}
      }[met];
      return Object.assign({labs:labs, tits:tits, vals:vals, extras:extras, parc:parc, keys:dias}, cfgs);
    }

    // Outras serventias isoladas (RC, RTD/PJ, Apoio, Intimações)
    if (atr!=='RI' && svM!=='todas' && typeof servPorMesSel==='function'){
      var PM=servPorMesSel(), ks=Object.keys(PM).sort().slice(-12);
      var incM={}; (typeof incTodos==='function'?incTodos():[]).filter(incOk).forEach(function(r){ var mm=String(r.d||'').slice(0,7); incM[mm]=(incM[mm]||0)+1; });
      var labsS=ks.map(function(m){ return MES_AB[+m.slice(5)-1]; }), titsS=ks.map(compLabel), parcS=ks.map(mesParcial);
      var valsS=[], exS=[], titS='', unS='', metaS=null, menorS=null, tipoS='spline', corS='var(--serie)', zeroS=false;
      if (met==='k2'){ titS='Documentos no prazo'; unS='%'; metaS=100; menorS=false; corS='var(--good)';
        ks.forEach(function(m){ var c=PM[m].filter(function(d){ return servPrazo(d)!=null; }), nOk=c.filter(servOk).length; valsS.push(c.length?nOk/c.length*100:null); exS.push(c.length?nOk+' de '+c.length+' com prazo cadastrado':'sem prazo cadastrado'); }); }
      else if (met==='k1'){ titS='Inconformidades registradas'; unS=''; menorS=true; corS='var(--brand-fill)'; zeroS=true;
        ks.forEach(function(m){ var v=incM[m]||0; valsS.push(v); exS.push(v+' ocorrência(s)'); }); }
      else if (met==='med'){ titS='Mediana até finalizar'; unS='d.u.'; menorS=true; corS='var(--serie)'; zeroS=true;
        ks.forEach(function(m){ var e=est(PM[m].map(servDu)); valsS.push(e.n?e.mediana:null); exS.push(e.n?e.n+' documentos · P90 '+f1(e.p90)+' d.u.':''); }); }
      else if (met==='esp'){ titS='Espera média no atendimento'; unS='min'; metaS=meta13; menorS=true; corS='var(--c2)'; zeroS=true;
        ks.forEach(function(m){ var S=state.senhas&&state.senhas[m]?state.senhas[m].L.filter(senhaOk):[]; var r=S.length?senhasResumo(S):null; valsS.push(r&&r.med!=null?r.med/60:null); exS.push(r?r.na+' senhas na fila':''); }); }
      else { titS='Volume finalizado ('+selNome()+')'; unS=''; tipoS='bar'; corS='var(--s-liq)'; zeroS=true;
        ks.forEach(function(m){ valsS.push(PM[m].length); exS.push(PM[m].length+' documentos'); }); }
      return {titulo:titS, un:unS, meta:metaS, menor:menorS, tipo:tipoS, cor:corS, zero:zeroS, labs:labsS, tits:titsS, vals:valsS, extras:exS, parc:parcS, keys:ks};
    }

    // Padrão RI / Todas as serventias: últimos 12 meses
    var ms=typeof mesesGraficos==='function'?mesesGraficos():Object.keys(state.docs||{}).sort().slice(-12);
    var todosInc=typeof incTodos==='function'?incTodos():[];
    var labsM=ms.map(function(m){ return MES_AB[+m.slice(5)-1]; }), titsM=ms.map(compLabel), parcM=ms.map(mesParcial);
    var valsM=[], exM=[];
    if (met==='k1'){
      ms.forEach(function(m){
        var o=typeof kpiValor==='function'?kpiValor('KPI-01',m):null;
        var q=state.docs[m]&&typeof kpi1Mes==='function'?kpi1Mes(state.docs[m].atos,todosInc):null;
        var v=o?(o.r!=null?o.r:o.n):(q?q.k:null);
        valsM.push(v); exM.push(q?q.c+' de '+q.n+' atos registrados':'');
      });
      return {titulo:'KPI-01 · Taxa de não conformidade interna (RI)', un:'%', meta:meta1, menor:true, tipo:'spline', cor:'var(--brand-fill)', labs:labsM, tits:titsM, vals:valsM, extras:exM, parc:parcM, keys:ms};
    }
    if (met==='k2'){
      ms.forEach(function(m){
        var o=typeof kpiValor==='function'?kpiValor('KPI-02',m):null;
        var r=state.docs[m]?resumo(atosDoMes(m)):null;
        var v=r&&r.n?r.kpi:(o?(o.r!=null?o.r:o.n):null);
        valsM.push(v); exM.push(r?r.dentro+' de '+r.n+' registrados':'');
      });
      return {titulo:'KPI-02 · Finalizados na vigência da prenotação', un:'%', meta:100, menor:false, tipo:'spline', cor:'var(--good)', labs:labsM, tits:titsM, vals:valsM, extras:exM, parc:parcM, keys:ms};
    }
    if (met==='med'){
      ms.forEach(function(m){
        var r=state.docs[m]?resumo(atosDoMes(m)):null;
        valsM.push(r?r.medB:null); exM.push(r&&r.n?r.n+' registrados · líq. '+f1(r.medL)+' d.u.':'');
      });
      return {titulo:'Mediana bruta até o registro (RI)', un:'d.u.', meta:20, menor:true, tipo:'spline', cor:'var(--serie)', zero:true, labs:labsM, tits:titsM, vals:valsM, extras:exM, parc:parcM, keys:ms};
    }
    if (met==='esp'){
      ms.forEach(function(m){
        var s=state.senhas&&state.senhas[m]?senhasResumo(state.senhas[m].L):null;
        var o=typeof kpiValor==='function'?kpiValor('KPI-13',m):null;
        var v=s&&s.med!=null?s.med/60:(o?o.n:null);
        valsM.push(v); exM.push(s?s.na+' senhas · P90 '+fmtMS(s.p90):'');
      });
      return {titulo:'KPI-13 · Espera média para atendimento', un:'min', meta:meta13, menor:true, tipo:'spline', cor:'var(--c2)', zero:true, labs:labsM, tits:titsM, vals:valsM, extras:exM, parc:parcM, keys:ms};
    }
    ms.forEach(function(m){
      var d=state.docs[m]; var r=d?resumo(atosDoMes(m)):null;
      valsM.push(r?r.total:null); exM.push(r?r.n+' registrados · '+r.N+' cancelados':'');
    });
    return {titulo:'Volume RI (atos finalizados por mês)', un:'', meta:null, menor:null, tipo:'bar', cor:'var(--s-liq)', zero:true, labs:labsM, tits:titsM, vals:valsM, extras:exM, parc:parcM, keys:ms};
  }

  function svHeroHTML(serie){
    var mSel=state.periodo&&state.periodo!=='todos'?state.periodo:null;
    var podeDia=mSel&&(typeof atrAtual==='function'&&atrAtual()==='RI');
    var modo=podeDia&&state.svModo==='dia'?'dia':'meses';
    var met=state.svMet||'k1';
    var S=serie||svSerieHero(met,modo);
    var vals=S.vals||[], valid=vals.filter(function(v){ return v!=null&&!isNaN(v); });
    var ult=svUltIdx(vals), ant=-1, i;
    for (i=ult-1;i>=0;i--) if (vals[i]!=null&&!isNaN(vals[i])){ ant=i; break; }
    var dlt=(ult>=0&&ant>=0&&!(S.parc&&S.parc[ult]))?svDeltaTxt(vals[ult],vals[ant],S.un,S.menor):null;
    var curTxt=ult>=0?fmtG(vals[ult],S.un):'—';

    var pills=[
      ['k1','KPI-01 Inconformidades'],
      ['k2','KPI-02 No prazo'],
      ['med','Mediana RI'],
      ['vol','Volume RI'],
      ['esp','Espera média']
    ].map(function(x){
      return '<button type="button" class="sv-pill" data-sv-met="'+x[0]+'" aria-pressed="'+(met===x[0])+'">'+x[1]+'</button>';
    }).join('');

    var modoHtml=podeDia?'<div class="seg" role="group" aria-label="Janela do gráfico"><button type="button" class="segb" data-sv-modo="meses" aria-pressed="'+(modo==='meses')+'">12 meses</button><button type="button" class="segb" data-sv-modo="dia" aria-pressed="'+(modo==='dia')+'">Dia a dia</button></div>':'';

    if (!valid.length){
      state._svHeroPts=[];
      return '<section class="sv-hero"><div class="sv-hero-top"><div><div class="sv-k-lbl">'+esc(S.titulo)+'</div><div class="sv-hero-v">—</div></div><div class="sv-hero-ctl"><div class="sv-pills">'+pills+'</div>'+modoHtml+'</div></div><div class="empty">Sem dados suficientes para desenhar esta série.</div></section>';
    }

    var W=960, H=300, pl=52, pr=24, pt=34, pb=34, n=vals.length;
    var lo=Math.min.apply(null,valid), hi=Math.max.apply(null,valid);
    var metaNoEixo=S.meta!=null && !(S.un==='min' && hi<S.meta*0.45);
    if (metaNoEixo){ lo=Math.min(lo,S.meta); hi=Math.max(hi,S.meta); }
    if (S.zero||S.tipo==='bar') lo=Math.min(0,lo);
    var span=(hi-lo)||Math.max(1,Math.abs(hi)*0.2)||1;
    lo=(S.zero||S.tipo==='bar')?lo:lo-span*0.16;
    hi=hi+span*0.2;
    if (S.un==='%'){ lo=Math.max(0,lo); hi=Math.min(100,hi); if (hi<=lo) hi=Math.min(100,lo+5); }
    var xFn=function(k){ return n<2?(pl+W-pr)/2:pl+(W-pl-pr)*k/(n-1); };
    var yFn=function(v){ return pt+(H-pt-pb)*(1-(v-lo)/(hi-lo||1)); };
    var gid=++_svId;
    var svg='<svg id="svHeroSvg" class="sv-hero-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(S.titulo)+'">'+
      '<defs>'+
      '<linearGradient id="svAg-'+gid+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="'+S.cor+'" stop-opacity="0.34"/><stop offset="75%" stop-color="'+S.cor+'" stop-opacity="0.06"/><stop offset="100%" stop-color="'+S.cor+'" stop-opacity="0"/></linearGradient>'+
      '<linearGradient id="svBg-'+gid+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="'+S.cor+'" stop-opacity="0.96"/><stop offset="100%" stop-color="'+S.cor+'" stop-opacity="0.45"/></linearGradient>'+
      '</defs>';

    // Grade horizontal limpa (4 níveis)
    [0,0.33,0.66,1].forEach(function(f){
      var tv=lo+(hi-lo)*f, yy=yFn(tv);
      var tLbl=S.un==='%'?numBR(tv,0)+'%':numBR(tv,(hi-lo)<6?1:0);
      svg+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+yy.toFixed(1)+'" y2="'+yy.toFixed(1)+'" stroke="var(--line)" stroke-width="1"/>'+
        '<text x="'+(pl-8)+'" y="'+(yy+3.5).toFixed(1)+'" text-anchor="end" font-size="11" style="fill:var(--ink-3)">'+tLbl+'</text>';
    });

    // Linha de meta à esquerda (nunca colide com o último ponto)
    if (metaNoEixo){
      var ym=yFn(S.meta);
      svg+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+ym.toFixed(1)+'" y2="'+ym.toFixed(1)+'" stroke="var(--ink-3)" stroke-width="1.2" stroke-dasharray="5 4"/>'+
        '<text x="'+(pl+6)+'" y="'+(ym-6).toFixed(1)+'" font-size="11" font-weight="600" style="fill:var(--ink-2)">meta '+fmtG(S.meta,S.un)+'</text>';
    }

    var pts=[], ptsAll=[];
    for (i=0;i<n;i++){
      var vx=vals[i], xx=xFn(i);
      if (vx!=null&&!isNaN(vx)){
        var yy=yFn(vx), fora=S.meta!=null&&(S.menor?vx>S.meta:vx<S.meta);
        var prevV=null; for (var j=i-1;j>=0;j--) if (vals[j]!=null&&!isNaN(vals[j])){ prevV=vals[j]; break; }
        var dl=prevV!=null&&!(S.parc&&S.parc[i])?svDeltaTxt(vx,prevV,S.un,S.menor):null;
        var ptObj={i:i, x:xx, y:yy, v:vx, lab:S.labs[i], tit:S.tits[i], valTxt:fmtG(vx,S.un), deltaTxt:dl?dl.txt:'', extra:(S.extras&&S.extras[i])||'', fora:fora, parc:!!(S.parc&&S.parc[i]), metaTxt:S.meta!=null?(fora?'fora da meta':'dentro da meta'):''};
        pts.push(ptObj); ptsAll.push(ptObj);
      }
    }

    if (S.tipo==='bar'){
      var cw=(W-pl-pr)/Math.max(1,n), bw=Math.min(44,Math.max(10,cw*0.58)), y0=yFn(lo);
      pts.forEach(function(p){
        var hh=Math.max(2,y0-p.y), bx=p.x-bw/2, rad=Math.min(7,bw/2,hh/2);
        svg+='<path d="M'+bx.toFixed(1)+','+y0.toFixed(1)+' V'+(p.y+rad).toFixed(1)+' q0,-'+rad+' '+rad+',-'+rad+' h'+(bw-2*rad).toFixed(1)+' q'+rad+',0 '+rad+','+rad+' V'+y0.toFixed(1)+' Z" fill="url(#svBg-'+gid+')"/>';
      });
    } else if (pts.length){
      var pathLine=svSmoothPath(pts,pt,H-pb);
      if (pts.length>1){
        var areaD=pathLine+' L'+pts[pts.length-1].x.toFixed(1)+','+yFn(lo).toFixed(1)+' L'+pts[0].x.toFixed(1)+','+yFn(lo).toFixed(1)+' Z';
        svg+='<path d="'+areaD+'" fill="url(#svAg-'+gid+')" stroke="none"/>';
      }
      svg+='<path d="'+pathLine+'" fill="none" stroke="'+S.cor+'" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';
      pts.forEach(function(p){
        var fillC=p.parc?'var(--surface)':(p.fora?'var(--crit)':S.cor);
        var stkC=p.parc?(p.fora?'var(--crit)':S.cor):'var(--surface)';
        svg+='<circle cx="'+p.x.toFixed(1)+'" cy="'+p.y.toFixed(1)+'" r="'+(p.i===ult?5.5:3.8)+'" fill="'+fillC+'" stroke="'+stkC+'" stroke-width="2"/>';
      });
    }

    // Callout automático de pico/alerta sem colisão com as bordas
    if (pts.length>=2){
      var pk=pts[0];
      pts.forEach(function(p){ if (S.menor===false?(p.v<pk.v):(p.v>pk.v)) pk=p; });
      var cTxt=(S.menor===false&&pk.fora?'menor: ':S.tipo==='bar'?'pico: ':'pico: ')+pk.tit.replace(/^\d+\.\s*/,'')+' · '+pk.valTxt;
      var cwTxt=Math.max(88,cTxt.length*6.3+18);
      var cxP=svClamp(pk.x,pl+cwTxt/2+4,W-pr-cwTxt/2-4);
      var abaixo=pk.y<pt+32, cyP=abaixo?pk.y+22:pk.y-22;
      svg+='<g pointer-events="none" class="sv-callout">'+
        '<line x1="'+pk.x.toFixed(1)+'" y1="'+pk.y.toFixed(1)+'" x2="'+cxP.toFixed(1)+'" y2="'+(abaixo?cyP-9:cyP+9).toFixed(1)+'" stroke="'+(pk.fora?'var(--crit)':'var(--ink-3)')+'" stroke-width="1" stroke-dasharray="2 2"/>'+
        '<rect x="'+(cxP-cwTxt/2).toFixed(1)+'" y="'+(cyP-11).toFixed(1)+'" width="'+cwTxt.toFixed(1)+'" height="22" rx="11" fill="var(--surface)" stroke="'+(pk.fora?'var(--crit)':'var(--line-2)')+'" stroke-width="1"/>'+
        '<text x="'+cxP.toFixed(1)+'" y="'+(cyP+3.5).toFixed(1)+'" text-anchor="middle" font-size="11" font-weight="700" style="fill:'+(pk.fora?'var(--crit)':'var(--ink)')+'">'+esc(cTxt)+'</text></g>';
    }

    // Rótulos do eixo X
    var passo=n>14?Math.ceil(n/10):n>9?2:1;
    for (i=0;i<n;i++){
      if ((n-1-i)%passo===0 || i===ult){
        svg+='<text x="'+xFn(i).toFixed(1)+'" y="'+(H-10)+'" text-anchor="middle" font-size="11" style="fill:'+(i===ult?'var(--ink);font-weight:700':'var(--ink-3)')+'">'+esc(S.labs[i])+'</text>';
      }
    }

    // Grupo crosshair (movido via mousemove/touchmove)
    svg+='<g id="svXhair" class="sv-xhair" hidden pointer-events="none">'+
      '<line id="svXline" x1="0" x2="0" y1="'+pt+'" y2="'+(H-pb)+'" stroke="var(--ink-3)" stroke-width="1.2" stroke-dasharray="4 3"/>'+
      '<circle id="svXhalo" cx="0" cy="0" r="10" fill="'+S.cor+'" fill-opacity="0.22"/>'+
      '<circle id="svXdot" cx="0" cy="0" r="5" fill="'+S.cor+'" stroke="var(--surface)" stroke-width="2.5"/>'+
      '</g></svg>';

    state._svHeroPts=ptsAll;
    state._svHeroCor=S.cor;

    var metaPill=(!metaNoEixo&&S.meta!=null)?'<span class="pill mute">meta ≤ '+fmtG(S.meta,S.un)+'</span>':'';
    var dltPill=dlt?'<span class="pill '+dlt.cls+'">'+esc(dlt.txt)+'</span>':'';
    var extraTop=(ult>=0&&S.extras&&S.extras[ult])?'<span class="sv-hero-sub">'+esc(S.extras[ult])+'</span>':'';

    return '<section class="sv-hero">'+
      '<div class="sv-hero-top">'+
        '<div class="sv-hero-id">'+
          '<div class="sv-k-lbl">'+esc(S.titulo)+'</div>'+
          '<div class="sv-hero-num-row"><span class="sv-hero-v num">'+esc(curTxt)+'</span>'+dltPill+metaPill+'</div>'+
          extraTop+
        '</div>'+
        '<div class="sv-hero-ctl"><div class="sv-pills">'+pills+'</div>'+modoHtml+'</div>'+
      '</div>'+
      '<div class="sv-hero-stage" id="svHeroStage">'+svg+'<div id="svHeroTip" class="sv-tip" hidden></div></div>'+
    '</section>';
  }

  function svStripHTML(){
    var atr=typeof atrAtual==='function'?atrAtual():'RI';
    var mSel=state.periodo&&state.periodo!=='todos'?state.periodo:null;
    var todosInc=typeof incTodos==='function'?incTodos():[];
    var meta1=typeof metaDe==='function'?metaDe('KPI-01',16.5):16.5;
    var meta13=typeof metaDe==='function'?metaDe('KPI-13',15):15;

    if (atr!=='RI' && typeof selDocs==='function'){
      var D=selDocs(), eD=est(D.map(servDu)), comP=D.filter(function(d){ return servPrazo(d)!=null; }), okD=comP.filter(servOk).length;
      var nInc=todosInc.filter(function(r){ return incOk(r)&&(state.periodo==='todos'||String(r.d||'').slice(0,7)===state.periodo); }).length;
      var LS=typeof senhasLista==='function'?senhasLista(state.periodo).filter(senhaOk):[];
      var S13=LS.length?senhasResumo(LS):null, v13=S13&&S13.med!=null?S13.med/60:null;
      return '<div class="sv-strip">'+
        '<div class="sv-kpi"><div class="sv-kpi-h"><span>No prazo</span><span class="pill '+(comP.length?(okD/comP.length>=0.9?'good':'crit'):'mute')+'">'+(comP.length?pct(okD/comP.length*100):'—')+'</span></div><div class="sv-kpi-v num">'+(comP.length?pct(okD/comP.length*100):'—')+'</div><div class="sv-kpi-s">'+okD+' de '+comP.length+' com prazo</div></div>'+
        '<div class="sv-kpi"><div class="sv-kpi-h"><span>Volume</span></div><div class="sv-kpi-v num">'+D.length.toLocaleString('pt-BR')+'</div><div class="sv-kpi-s">documentos finalizados</div></div>'+
        '<div class="sv-kpi"><div class="sv-kpi-h"><span>Mediana</span></div><div class="sv-kpi-v num">'+(eD.n?f1(eD.mediana)+' <small>d.u.</small>':'—')+'</div><div class="sv-kpi-s">'+(eD.n?'P90 '+f1(eD.p90)+' d.u.':'sem dados')+'</div></div>'+
        '<div class="sv-kpi"><div class="sv-kpi-h"><span>Inconformidades</span></div><div class="sv-kpi-v num">'+nInc+'</div><div class="sv-kpi-s">'+(v13!=null?'espera '+numBR(v13,2)+' min':'ocorrências no período')+'</div></div>'+
      '</div>';
    }

    var atos=todosAtos(), r=resumo(atos), k1=todosInc.length&&typeof kpi1Mes==='function'?kpi1Mes(atos,todosInc):null;
    var S13R=mSel&&state.senhas&&state.senhas[mSel]?senhasResumo(state.senhas[mSel].L):(senhasLista(state.periodo).length?senhasResumo(senhasLista(state.periodo)):null);
    var v13R=S13R&&S13R.med!=null?Math.round(S13R.med/60*100)/100:null;
    var folga=r.medB!=null?Math.max(0,20-r.medB):null;

    return '<div class="sv-strip">'+
      '<div class="sv-kpi '+(r.n?'is-good':'')+'"><div class="sv-kpi-h"><span>KPI-02 · No prazo</span><span class="pill mute">Baseline</span></div><div class="sv-kpi-v num">'+(r.n?pctK(r.kpi):'—')+'</div><div class="sv-kpi-s">'+r.dentro+' de '+r.n+' registrados</div></div>'+
      '<div class="sv-kpi '+(k1&&k1.k!=null?(k1.k<=meta1?'is-good':'is-crit'):'')+'"><div class="sv-kpi-h"><span>KPI-01 · Inconformidades</span>'+(k1&&k1.k!=null?'<span class="pill '+(k1.k<=meta1?'good':'crit')+'">'+(k1.k<=meta1?'Atende':'Fora')+'</span>':'')+'</div><div class="sv-kpi-v num '+(k1&&k1.k>meta1?'crit':'')+'">'+(k1&&k1.k!=null?pct(k1.k):'—')+'</div><div class="sv-kpi-s">'+(k1?k1.c+' de '+k1.n+' atos · meta ≤ '+numBR(meta1,1)+'%':'sem base no período')+'</div></div>'+
      '<div class="sv-kpi"><div class="sv-kpi-h"><span>Mediana RI</span>'+(folga!=null?'<span class="pill good">folga '+f1(folga)+' d.u.</span>':'')+'</div><div class="sv-kpi-v num">'+(r.medB!=null?f1(r.medB)+' <small>d.u.</small>':'—')+'</div><div class="sv-kpi-s">líquida '+f1(r.medL)+' d.u. · limite 20 d.u.</div></div>'+
      '<div class="sv-kpi '+(v13R!=null?(v13R<=meta13?'is-good':'is-crit'):'')+'"><div class="sv-kpi-h"><span>KPI-13 · Espera média</span>'+(v13R!=null?'<span class="pill '+(v13R<=meta13?'good':'crit')+'">'+(v13R<=meta13?'Atende':'Fora')+'</span>':'')+'</div><div class="sv-kpi-v num">'+(v13R!=null?numBR(v13R,2)+' <small>min</small>':'—')+'</div><div class="sv-kpi-s">'+(S13R?S13R.na.toLocaleString('pt-BR')+' senhas · meta ≤ '+numBR(meta13,0)+' min':'sem senhas no período')+'</div></div>'+
    '</div>';
  }

  function svFunilHTML(atos){
    var atr=typeof atrAtual==='function'?atrAtual():'RI';
    var etapas, rodape='';
    if (atr!=='RI' && typeof selDocs==='function'){
      var D=selDocs(), totD=D.length, comP=D.filter(function(d){ return servPrazo(d)!=null; }), okD=comP.filter(servOk).length;
      if (!totD) return '<div class="sv-card"><div class="sv-card-h"><h3>Funil do fluxo</h3></div><div class="empty">Sem documentos no período.</div></div>';
      etapas=[
        {nome:'Documentos finalizados', n:totD, cor:'var(--serie)'},
        {nome:'Com prazo cadastrado', n:comP.length, cor:'var(--c1)'},
        {nome:'Finalizados no prazo', n:okD, cor:'var(--good)'}
      ];
    } else {
      var r=resumo(atos), X=typeof cancSoTri7Periodo==='function'?cancSoTri7Periodo():[];
      var tot=atos.length+X.length, canc=r.N+X.length;
      if (!tot) return '<div class="sv-card"><div class="sv-card-h"><h3>Funil do RI</h3></div><div class="empty">Sem protocolos no período.</div></div>';
      etapas=[
        {nome:'Protocolos finalizados', n:tot, cor:'var(--serie)'},
        {nome:'Atos registrados', n:r.n, cor:'var(--c1)'},
        {nome:'1ª qualificação sem exigência', n:r.prim, cor:'var(--c2)'},
        {nome:'Registrados no prazo (KPI-02)', n:r.dentro, cor:'var(--good)'}
      ];
      if (canc) rodape='<div class="sv-funil-foot"><span class="pill crit">Cancelados / devolvidos: '+canc.toLocaleString('pt-BR')+' ('+pct(canc/tot*100)+')</span></div>';
    }
    var base=etapas[0].n||1;
    var rows=etapas.map(function(e){
      var pc=e.n/base*100, w=e.n?Math.max(8,pc):0;
      return '<div class="sv-fn-row" data-tip="'+esc('<b>'+e.nome+'</b><br>'+e.n.toLocaleString('pt-BR')+' ('+pct(pc)+')')+'">'+
        '<div class="sv-fn-top"><span>'+esc(e.nome)+'</span><b class="num">'+e.n.toLocaleString('pt-BR')+' <small class="mut">('+pct(pc)+')</small></b></div>'+
        '<div class="sv-fn-trk"><i style="width:'+w.toFixed(1)+'%;background:'+e.cor+'"></i></div>'+
      '</div>';
    }).join('');
    return '<div class="sv-card"><div class="sv-card-h"><h3>Funil do fluxo RI</h3><span class="sv-card-tag">conversão até o registro</span></div><div class="sv-funil">'+rows+'</div>'+rodape+'</div>';
  }

  function svEtapasHTML(atos){
    var atr=typeof atrAtual==='function'?atrAtual():'RI', lista=[];
    if (atr!=='RI' && typeof selDocs==='function'){
      var g={}; selDocs().forEach(function(d){ d.ets.forEach(function(x){ var a=g[x.et]=g[x.et]||{s:0,n:0}; a.s+=x.pz; a.n++; }); });
      lista=Object.keys(g).map(function(k){ return {et:k, media:g[k].s/g[k].n, n:g[k].n, tot:g[k].s, meta:typeof etapaMeta==='function'?etapaMeta(k):null}; }).sort(function(a,b){ return b.tot-a.tot; });
    } else {
      var R=atos.filter(function(a){ return a.cat==='R'; });
      lista=typeof etapasAgg==='function'?etapasAgg(R):[];
    }
    var top=lista.slice(0,6);
    if (!top.length) return '<div class="sv-card"><div class="sv-card-h"><h3>Gargalo por etapa</h3></div><div class="empty">Sem histórico de etapas.</div></div>';
    var mx=Math.max(1.5,Math.max.apply(null,top.map(function(e){ return Math.max(e.media,e.meta||0); })));
    var W=460, lh=38, pt=10, pb=10, pl=156, pr=66, H=pt+pb+top.length*lh;
    var xF=function(v){ return pl+(W-pl-pr)*(v/mx); };
    var svg='<svg class="vz-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Tempo médio por etapa">';
    top.forEach(function(e,i){
      var cy=pt+i*lh+lh/2, xm=xF(e.media), over=e.meta!=null&&e.media>e.meta;
      var cor=over?'var(--crit)':(i===0?'var(--brand-fill)':'var(--serie)');
      var nm=String(e.et).length>22?String(e.et).slice(0,21)+'…':String(e.et);
      var tip='<b>'+esc(e.et)+'</b><br>Média: '+f1(e.media)+' d.u.<br>Passagens: '+e.n.toLocaleString('pt-BR')+(e.meta!=null?'<br>Meta: '+f1(e.meta)+' d.u.':'');
      svg+='<g data-tip="'+esc(tip)+'">'+
        '<rect x="0" y="'+(cy-lh/2).toFixed(1)+'" width="'+W+'" height="'+lh+'" fill="transparent"/>'+
        '<text x="'+(pl-10)+'" y="'+(cy+4).toFixed(1)+'" text-anchor="end" font-size="11.5" style="fill:var(--ink-2)">'+esc(nm)+'</text>'+
        '<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+cy.toFixed(1)+'" y2="'+cy.toFixed(1)+'" stroke="var(--surface-2)" stroke-width="6" stroke-linecap="round"/>'+
        '<line x1="'+pl+'" x2="'+xm.toFixed(1)+'" y1="'+cy.toFixed(1)+'" y2="'+cy.toFixed(1)+'" stroke="'+cor+'" stroke-width="4" stroke-linecap="round"/>'+
        (e.meta!=null?'<line x1="'+xF(e.meta).toFixed(1)+'" x2="'+xF(e.meta).toFixed(1)+'" y1="'+(cy-10).toFixed(1)+'" y2="'+(cy+10).toFixed(1)+'" stroke="var(--ink-3)" stroke-width="1.5" stroke-dasharray="3 2"/>':'')+
        '<circle cx="'+xm.toFixed(1)+'" cy="'+cy.toFixed(1)+'" r="8" fill="'+cor+'" fill-opacity="0.22"/>'+
        '<circle cx="'+xm.toFixed(1)+'" cy="'+cy.toFixed(1)+'" r="5" fill="'+cor+'" stroke="var(--surface)" stroke-width="1.5"/>'+
        '<text x="'+(W-6)+'" y="'+(cy+4).toFixed(1)+'" text-anchor="end" font-size="12" font-weight="700" style="fill:'+(over?'var(--crit)':'var(--ink)')+'">'+f1(e.media)+' d.u.</text>'+
      '</g>';
    });
    svg+='</svg>';
    return '<div class="sv-card"><div class="sv-card-h"><h3>Gargalo por etapa</h3><span class="sv-card-tag">média em dias úteis</span></div>'+svg+'</div>';
  }

  function svInconfHTML(){
    var atr=typeof atrAtual==='function'?atrAtual():'RI';
    var recs=(typeof incRecs==='function'?incRecs():[]).filter(function(r){ return atr==='RI'?r.t==='RI':(typeof incOk==='function'?incOk(r):true); });
    if (!recs.length) return '<div class="sv-card"><div class="sv-card-h"><h3>Causas de inconformidade</h3></div><div class="empty">Sem inconformidades no período.</div></div>';
    var por={}; recs.forEach(function(r){ var c=catDe(r); por[c]=(por[c]||0)+1; });
    var ks=Object.keys(por).sort(function(a,b){ return por[b]-por[a]; });
    var top=ks.slice(0,5).map(function(k){ return {nome:k, v:por[k]}; });
    if (ks.length>5){
      var resto=ks.slice(5).reduce(function(s,k){ return s+por[k]; },0);
      top.push({nome:'Outras causas', v:resto});
    }
    var cores=['var(--brand-fill)','var(--c1)','var(--c2)','var(--c3)','var(--c4)','var(--c5)'];
    var tot=recs.length, R=76, r=50, cx=100, cy=100, ang=-Math.PI/2;
    var svg='<svg class="sv-donut-svg" viewBox="0 0 200 200" width="200" height="200" role="img" aria-label="Causas de inconformidade">';
    var P=function(rr,a){ return (cx+rr*Math.cos(a)).toFixed(2)+','+(cy+rr*Math.sin(a)).toFixed(2); };
    top.forEach(function(it,i){
      var f=it.v/tot, a2=ang+f*Math.PI*2-(top.length>1?0.03:0), lg=f>0.5?1:0, cor=cores[i%cores.length];
      var lblCurto=it.nome.length>18?it.nome.slice(0,17)+'…':it.nome;
      var attr=' data-sv-slice="'+i+'" data-sv-val="'+pct(f*100)+'" data-sv-lbl="'+esc(lblCurto)+'" data-tip="'+esc('<b>'+esc(it.nome)+'</b><br>'+it.v+' ocorrências ('+pct(f*100)+')')+'"';
      if (top.length===1) svg+='<circle class="sv-slice" cx="'+cx+'" cy="'+cy+'" r="'+((R+r)/2)+'" fill="none" stroke="'+cor+'" stroke-width="'+(R-r)+'"'+attr+'/>';
      else svg+='<path class="sv-slice" d="M'+P(R,ang)+' A'+R+','+R+' 0 '+lg+' 1 '+P(R,a2)+' L'+P(r,a2)+' A'+r+','+r+' 0 '+lg+' 0 '+P(r,ang)+' Z" fill="'+cor+'"'+attr+'/>';
      ang+=f*Math.PI*2;
    });
    svg+='<text id="svDonutVal" x="'+cx+'" y="'+(cy-2)+'" text-anchor="middle" font-size="24" font-weight="700" style="fill:var(--ink);font-family:var(--font-num)" data-def="'+tot.toLocaleString('pt-BR')+'" pointer-events="none">'+tot.toLocaleString('pt-BR')+'</text>'+
      '<text id="svDonutLbl" x="'+cx+'" y="'+(cy+16)+'" text-anchor="middle" font-size="11" style="fill:var(--ink-3)" data-def="ocorrências" pointer-events="none">ocorrências</text></svg>';

    var mx=top[0].v||1;
    var lista=top.map(function(it,i){
      var cor=cores[i%cores.length], lblCurto=it.nome.length>18?it.nome.slice(0,17)+'…':it.nome;
      return '<div class="sv-pareto-row" data-sv-slice="'+i+'" data-sv-val="'+pct(it.v/tot*100)+'" data-sv-lbl="'+esc(lblCurto)+'">'+
        '<div class="sv-pareto-top"><span><i class="dot" style="background:'+cor+'"></i>'+esc(it.nome)+'</span><b class="num">'+it.v+' <small class="mut">'+pct(it.v/tot*100)+'</small></b></div>'+
        '<div class="hb-t"><i style="width:'+(it.v/mx*100).toFixed(1)+'%;background:'+cor+'"></i></div>'+
      '</div>';
    }).join('');

    return '<div class="sv-card"><div class="sv-card-h"><h3>Pareto de inconformidades</h3><span class="sv-card-tag">passe o mouse para focar</span></div><div class="sv-donut-wrap">'+svg+'<div class="sv-pareto-list">'+lista+'</div></div></div>';
  }

  function svHeatmapHTML(atos){
    var LS=typeof senhasLista==='function'?senhasLista(state.periodo).filter(function(s){ return senhaOk(s)&&s.g!=null; }):[];
    var DIAS=['Seg','Ter','Qua','Qui','Sex'];
    if (LS.length){
      var hrs=[8,9,10,11,12,13,14,15,16,17], M={}, mx=1;
      LS.forEach(function(s){
        var d=s.dw, h=Math.floor(s.g/3600);
        if (d<1||d>5||h<8||h>17) return;
        var k=d+'|'+h, x=M[k]=M[k]||{n:0,esp:0,ne:0};
        x.n++; if (s.e!=null){ x.esp+=s.e; x.ne++; }
        if (x.n>mx) mx=x.n;
      });
      var tb='<thead><tr><th></th>'+hrs.map(function(h){ return '<th>'+h+'h</th>'; }).join('')+'</tr></thead><tbody>';
      for (var dw=1;dw<=5;dw++){
        tb+='<tr><th>'+DIAS[dw-1]+'</th>';
        hrs.forEach(function(h){
          var x=M[dw+'|'+h];
          var lv=!x?0:x.n/mx>=0.75?4:x.n/mx>=0.5?3:x.n/mx>=0.25?2:1;
          var espM=x&&x.ne?fmtMS(x.esp/x.ne):'—';
          var tip=x?'<b>'+DIAS[dw-1]+' · '+h+'h–'+(h+1)+'h</b><br>'+x.n+' senhas<br>Espera média: '+espM:'<b>'+DIAS[dw-1]+' · '+h+'h</b><br>Sem movimento';
          tb+='<td class="sv-hm-c sv-hm-'+lv+'" data-tip="'+esc(tip)+'">'+(x?x.n:'')+'</td>';
        });
        tb+='</tr>';
      }
      tb+='</tbody>';
      return '<div class="sv-card"><div class="sv-card-h"><h3>Ritmo do atendimento</h3><span class="sv-card-tag">senhas por dia e hora</span></div><div class="sv-hm-wrap"><table class="sv-hm">'+tb+'</table></div></div>';
    }

    // Fallback: ritmo de finalizações RI por semana do mês × dia da semana
    var semM={}, mxA=1;
    (atos||[]).forEach(function(a){
      var f=String(a.fin||'').slice(0,10); if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return;
      var dt=new Date(f+'T12:00:00Z'), dw=dt.getUTCDay(), sem=Math.min(5,Math.ceil(+f.slice(8)/7));
      if (dw<1||dw>5) return;
      var k=sem+'|'+dw; semM[k]=(semM[k]||0)+1; if (semM[k]>mxA) mxA=semM[k];
    });
    if (!Object.keys(semM).length) return '<div class="sv-card"><div class="sv-card-h"><h3>Ritmo de entrega</h3></div><div class="empty">Sem registros para mapear o ritmo.</div></div>';
    var tb2='<thead><tr><th></th>'+DIAS.map(function(d){ return '<th>'+d+'</th>'; }).join('')+'</tr></thead><tbody>';
    for (var s=1;s<=5;s++){
      tb2+='<tr><th>Sem '+s+'</th>';
      for (var d2=1;d2<=5;d2++){
        var q=semM[s+'|'+d2]||0, lv2=!q?0:q/mxA>=0.75?4:q/mxA>=0.5?3:q/mxA>=0.25?2:1;
        tb2+='<td class="sv-hm-c sv-hm-'+lv2+'" data-tip="'+esc('<b>Semana '+s+' · '+DIAS[d2-1]+'</b><br>'+q+' atos finalizados')+'">'+(q||'')+'</td>';
      }
      tb2+='</tr>';
    }
    tb2+='</tbody>';
    return '<div class="sv-card"><div class="sv-card-h"><h3>Ritmo de entrega (RI)</h3><span class="sv-card-tag">atos finalizados por semana</span></div><div class="sv-hm-wrap"><table class="sv-hm">'+tb2+'</table></div></div>';
  }

  function renderSalaVisual(){
    var el=$('tabSala'); if (!el) return;
    var mSel=state.periodo&&state.periodo!=='todos'?state.periodo:null;
    var sub=mSel?(typeof mesExtenso==='function'?mesExtenso(mSel):nomeMes(mSel)):'Últimos 12 meses';
    var svSub=(typeof atrAtual==='function'&&atrAtual()==='RI'&&(state.riOrig||'todas')==='todas')?'Registro de Imóveis':(typeof selNome==='function'?selNome():'CRCO');
    var atos=typeof todosAtos==='function'?todosAtos():[];
    var temaTxt=(typeof TEMAS!=='undefined'&&typeof temaAtual!=='undefined'&&TEMAS[temaAtual])?TEMAS[temaAtual][0]:'◐ Tema';

    el.innerHTML='<div class="sv-wrap">'+
      '<div class="sv-head">'+
        '<div><h2>Sala Visual</h2><div class="sv-sub">'+esc(sub)+' · '+esc(svSub)+'</div></div>'+
        '<div class="sv-acts">'+
          '<button type="button" class="btn sm" data-sv-tema="1">'+esc(temaTxt)+'</button>'+
          '<button type="button" class="btn primary sm" data-sv-present="1">'+(state.svPresent?'✕ Sair da apresentação':'⛶ Modo Apresentação')+'</button>'+
        '</div>'+
      '</div>'+
      (typeof pergBarraHTML==='function'?pergBarraHTML():'')+
      svStripHTML()+
      svHeroHTML()+
      '<div class="sv-bento">'+
        svFunilHTML(atos)+
        svEtapasHTML(atos)+
        svInconfHTML()+
        svHeatmapHTML(atos)+
      '</div>'+
      '<button type="button" class="btn primary sv-exit" data-sv-sair="1">✕ Sair da apresentação</button>'+
    '</div>';
  }

  // ——— interações da Sala Visual (pílulas, modo apresentação, crosshair e donut)
  document.addEventListener('click',function(e){
    var t=e.target&&e.target.closest?e.target:null; if (!t) return;
    var bm=t.closest('[data-sv-met]'); if (bm){ state.svMet=bm.dataset.svMet; renderSalaVisual(); return; }
    var bmd=t.closest('[data-sv-modo]'); if (bmd){ state.svModo=bmd.dataset.svModo; renderSalaVisual(); return; }
    if (t.closest('[data-sv-present]')){ svApresentacao(!state.svPresent); renderSalaVisual(); return; }
    if (t.closest('[data-sv-sair]')){ svApresentacao(false); renderSalaVisual(); return; }
    if (t.closest('[data-sv-tema]')){ if (typeof temaTrocar==='function') temaTrocar(); renderSalaVisual(); return; }
  });

  document.addEventListener('keydown',function(e){
    if (e.key==='Escape'&&state.svPresent){ svApresentacao(false); renderSalaVisual(); }
  });

  document.addEventListener('fullscreenchange',function(){
    if (!document.fullscreenElement&&state.svPresent){ svApresentacao(false); if (state.aba==='sala') renderSalaVisual(); }
  });

  function svMoverCrosshair(clientX){
    var st=$('svHeroStage'), svg=$('svHeroSvg'), xh=$('svXhair'), tip=$('svHeroTip');
    var pts=state._svHeroPts||[];
    if (!st||!svg||!xh||!tip||!pts.length) return;
    var rect=svg.getBoundingClientRect(); if (!rect.width) return;
    var sx=(clientX-rect.left)/rect.width*960;
    var best=pts[0], bd=Math.abs(pts[0].x-sx), i;
    for (i=1;i<pts.length;i++){ var d=Math.abs(pts[i].x-sx); if (d<bd){ bd=d; best=pts[i]; } }
    var ln=$('svXline'), hl=$('svXhalo'), dt=$('svXdot');
    if (ln){ ln.setAttribute('x1',best.x.toFixed(1)); ln.setAttribute('x2',best.x.toFixed(1)); }
    if (hl){ hl.setAttribute('cx',best.x.toFixed(1)); hl.setAttribute('cy',best.y.toFixed(1)); }
    if (dt){ dt.setAttribute('cx',best.x.toFixed(1)); dt.setAttribute('cy',best.y.toFixed(1)); dt.setAttribute('fill',best.fora?'var(--crit)':(state._svHeroCor||'var(--serie)')); }
    xh.hidden=false;

    tip.innerHTML='<div class="sv-tip-t">'+esc(best.tit)+'</div>'+
      '<div class="sv-tip-v num">'+esc(best.valTxt)+'</div>'+
      (best.deltaTxt?'<div class="sv-tip-m">'+esc(best.deltaTxt)+'</div>':'')+
      (best.metaTxt?'<div class="sv-tip-m'+(best.fora?' crit':' good')+'">'+esc(best.metaTxt)+'</div>':'')+
      (best.extra?'<div class="sv-tip-s">'+esc(best.extra)+'</div>':'')+
      (best.parc?'<div class="sv-tip-s">mês parcial / poucos casos</div>':'');
    tip.hidden=false;
    var stRect=st.getBoundingClientRect(), px=best.x/960*rect.width+(rect.left-stRect.left), py=best.y/300*rect.height+(rect.top-stRect.top);
    var tw=tip.offsetWidth||160, th=tip.offsetHeight||70;
    var lx=px+16; if (lx+tw>stRect.width-8) lx=px-tw-16; if (lx<8) lx=8;
    var ly=svClamp(py-th/2,8,Math.max(8,stRect.height-th-8));
    tip.style.left=lx.toFixed(0)+'px'; tip.style.top=ly.toFixed(0)+'px';
  }

  document.addEventListener('mousemove',function(e){
    var st=e.target&&e.target.closest?e.target.closest('#svHeroStage'):null;
    if (st) return svMoverCrosshair(e.clientX);
    var xh=$('svXhair'), tip=$('svHeroTip'); if (xh) xh.hidden=true; if (tip) tip.hidden=true;
  });

  document.addEventListener('touchmove',function(e){
    var st=e.target&&e.target.closest?e.target.closest('#svHeroStage'):null;
    if (st&&e.touches&&e.touches[0]) svMoverCrosshair(e.touches[0].clientX);
  },{passive:true});

  document.addEventListener('mouseover',function(e){
    var sl=e.target&&e.target.closest?e.target.closest('[data-sv-slice]'):null;
    if (!sl||!sl.closest('#tabSala')) return;
    var idx=sl.dataset.svSlice, dv=$('svDonutVal'), dl=$('svDonutLbl');
    if (dv) dv.textContent=sl.dataset.svVal||dv.dataset.def;
    if (dl) dl.textContent=sl.dataset.svLbl||dl.dataset.def;
    document.querySelectorAll('#tabSala [data-sv-slice]').forEach(function(n){ n.classList.toggle('is-on',n.dataset.svSlice===idx); });
  });

  document.addEventListener('mouseout',function(e){
    var sl=e.target&&e.target.closest?e.target.closest('[data-sv-slice]'):null;
    if (!sl||!sl.closest('#tabSala')) return;
    var to=e.relatedTarget&&e.relatedTarget.closest?e.relatedTarget.closest('[data-sv-slice]'):null;
    if (to&&to.dataset.svSlice===sl.dataset.svSlice) return;
    var dv=$('svDonutVal'), dl=$('svDonutLbl');
    if (dv&&dv.dataset.def) dv.textContent=dv.dataset.def;
    if (dl&&dl.dataset.def) dl.textContent=dl.dataset.def;
    document.querySelectorAll('#tabSala [data-sv-slice].is-on').forEach(function(n){ n.classList.remove('is-on'); });
  });
