/* Painel SGQ · CRCO — js/inconformidades.js (0.12.0: o app.js foi dividido por página; tudo continua no mesmo escopo global, na ordem do index.html) */
(window.PAINEL_ARQ=window.PAINEL_ARQ||{})['js/inconformidades.js']='1.1.1';
  var INC_PASSO=50;
  function incRecs(){ var out=[]; Object.keys(state.inconf).sort().forEach(function(m){ if (state.periodo==='todos'||state.periodo===m) out=out.concat(state.inconf[m]); }); return out; }
  function incTodos(){ var out=[]; Object.keys(state.inconf).forEach(function(m){ out=out.concat(state.inconf[m]); }); return out; }
  function ovDe(r){ var o=state.incCat[r.id]; return typeof o==='string'?{cat:o}:(o||{}); }
  function catDe(r){ return ovDe(r).cat || Motor.nomearErro(r.o, r.j); }
  function grupoDe(r){ return ovDe(r).g || r.g; }
  // 0.24.0: UMA definição de taxa de inconformidade da pessoa, usada em Inconformidades, Relatórios e Visão geral:
  // inconformidades INTERNAS ÷ documentos distintos que a pessoa trabalhou no VHL, só nos meses com produção carregada; mínimo MIN_PROD documentos.
  var TAXA_DEF='inconformidades internas ÷ documentos que a pessoa trabalhou no VHL (só meses com produção carregada; mínimo 30 documentos)';
  function incConta(r){ return grupoDe(r)==='I' && !!state.docs[String(r.d||'').slice(0,7)]; }
  var K1_MIN_AMOSTRA=20;
  function kpi1Mes(atos, todos){
    var nc={}, ext={}, cnt={}; todos.forEach(function(r){ if (r.t==='RI'){ nc[r.c]=1; cnt[r.c]=(cnt[r.c]||0)+1; if (grupoDe(r)==='E') ext[r.c]=1; } });
    var R=atos.filter(function(a){return a.cat==='R';});
    var c=0, e=0, reg=0;
    R.forEach(function(a){ if (nc[a.c]){ c++; reg+=cnt[a.c]||0; } if (ext[a.c]) e++; });
    return {n:R.length, c:c, e:e, reg:reg, k:R.length?c/R.length*100:null, ke:R.length?e/R.length*100:null, u:R.length?reg/R.length*100:null, S:nc, X:ext};
  }
  function kpi1BandaP(kv, meses){
    var base=[], i, q, sumC=0, sumN=0;
    for (i=0;i<kv.length;i++){ q=kv[i]; if (q&&q.n>=K1_MIN_AMOSTRA&&!(meses&&typeof mesParcial==='function'&&mesParcial(meses[i]))) base.push(q); }
    if (base.length<2){ base=[]; for (i=0;i<kv.length;i++){ q=kv[i]; if (q&&q.n>0) base.push(q); } }
    base.forEach(function(x){ sumC+=x.c; sumN+=x.n; });
    if (base.length<3||sumN<=0) return null;
    var pbar=sumC/sumN, lo=[], hi=[], z=[], sinal=[];
    for (i=0;i<kv.length;i++){
      q=kv[i];
      if (!q||!q.n){ lo.push(null); hi.push(null); z.push(null); sinal.push(null); continue; }
      var se=Math.sqrt(pbar*(1-pbar)/q.n), l=Math.max(0,(pbar-3*se)*100), h=Math.min(100,(pbar+3*se)*100);
      lo.push(l); hi.push(h);
      z.push(se>0?(q.k/100-pbar)/se:0);
      sinal.push(q.n<K1_MIN_AMOSTRA?'pequena':q.k>h?'alta':q.k<l?'baixa':'normal');
    }
    return {pbar:pbar*100, lo:lo, hi:hi, z:z, sinal:sinal};
  }
  function kpi1SinalPill(sinal){
    if (sinal==='alta') return '<span class="pill crit">mudança real ↑</span>';
    if (sinal==='baixa') return '<span class="pill good">melhora real ↓</span>';
    if (sinal==='pequena') return '<span class="pill warn">amostra pequena</span>';
    if (sinal==='normal') return '<span class="pill mute">oscilação normal</span>';
    return '—';
  }
  function kpi1SinalTxt(sinal){
    return sinal==='alta'?'mudança real ↑':sinal==='baixa'?'melhora real ↓':sinal==='pequena'?'amostra pequena':sinal==='normal'?'oscilação normal':'';
  }
  function kpi1Maturidade(m, agoraMs){
    if (!m||!/^\d{4}-\d{2}$/.test(m)) return {maduro:true, txt:''};
    if (typeof mesParcial==='function'&&mesParcial(m)) return {maduro:false, parcial:true, txt:'mês parcial'};
    var p=m.split('-').map(Number), fim=Date.UTC(p[0],p[1],0,23,59,59), ref=agoraMs!=null?agoraMs:Date.now(), dias=Math.floor((ref-fim)/864e5);
    if (dias>=0&&dias<15) return {maduro:false, parcial:false, dias:dias, txt:'em maturação'};
    return {maduro:true, txt:''};
  }
  function kpi1MixAjustado(meses, todos){
    if (!meses||meses.length<2) return null;
    var nc={}; (todos||[]).forEach(function(r){ if (r.t==='RI') nc[r.c]=1; });
    var base=meses.filter(function(m){ return state.docs[m]&&!(typeof mesParcial==='function'&&mesParcial(m)); });
    if (base.length<2) base=meses.filter(function(m){ return !!state.docs[m]; });
    if (base.length<2) return null;
    var totNat={}, errNat={}, totGeral=0;
    base.forEach(function(m){
      var R=(state.docs[m].atos||[]).filter(function(a){ return a.cat==='R'; });
      R.forEach(function(a){ var n=a.nat||'(sem natureza)'; totNat[n]=(totNat[n]||0)+1; totGeral++; if (nc[a.c]) errNat[n]=(errNat[n]||0)+1; });
    });
    if (totGeral<=0) return null;
    var nats=Object.keys(totNat), w={}, pHist={};
    nats.forEach(function(n){ w[n]=totNat[n]/totGeral; pHist[n]=totNat[n]?(errNat[n]||0)/totNat[n]:0; });
    return meses.map(function(m){
      var d=state.docs[m]; if (!d||!d.atos) return null;
      var R=d.atos.filter(function(a){ return a.cat==='R'; }); if (!R.length) return null;
      var mNat={}, mErr={}, cTot=0;
      R.forEach(function(a){ var n=a.nat||'(sem natureza)'; mNat[n]=(mNat[n]||0)+1; if (nc[a.c]){ mErr[n]=(mErr[n]||0)+1; cTot++; } });
      var pad=0; nats.forEach(function(n){ var q=mNat[n]||0, p=(q>=5)?((mErr[n]||0)/q):pHist[n]; pad+=w[n]*p; });
      pad*=100; var real=cTot/R.length*100;
      return {pad:pad, real:real, efeitoMix:real-pad};
    });
  }
  function producaoPeriodo(det){ var p={}, e={}; Object.keys(state.docs).forEach(function(m){ if (state.periodo!=='todos'&&state.periodo!==m) return; var pr=(state.docs[m].raw||{}).producao||{}; Object.keys(pr).forEach(function(k){ var v=pr[k], n=typeof v==='number'?v:v.d; p[k]=(p[k]||0)+n; if (v&&v.e){ var E=e[k]=e[k]||{}; Object.keys(v.e).forEach(function(x){ E[x]=(E[x]||0)+v.e[x]; }); } }); }); return det?{docs:p,etapas:e}:p; }
  function renderK1(atos){
    var todos=incTodos();
    if (!todos.length){ $('tabK1').innerHTML='<div class="empty"><b>Nenhuma inconformidade importada</b>Solte o PAINEL-04 Consulta de inconformidades do VHL em Importar dados.</div>'; return; }
    if (state.pgVis.k1){ $('tabK1').innerHTML=visK1(atos); return; }
    var k=kpi1Mes(atos, todos), A=atrAtual();
    var recs=incRecs().filter(function(r){ return A!=='RI'?incOk(r):(state.incSetor==='todos' || r.t==='RI'); });
    var ext=recs.filter(function(r){return grupoDe(r)==='E';}).length;
    if (A!=='RI' && svModo()==='todas'){ var porSv={}; recs.forEach(function(r){ var sv=svDe(r.t)||r.t; porSv[sv]=(porSv[sv]||0)+1; });
      var h='<div class="sec-h"><h2>Inconformidades · todas as serventias</h2><span class="note">Escolha uma serventia no topo para ver o % de documentos com inconformidade dela.</span></div><div class="kpis" style="margin-bottom:14px">'+kpi('Inconformidades registradas',String(recs.length),(recs.length-ext)+' internas · '+ext+' externas','hero',{go:goLista('Inconformidades registradas','inc',recs), f:kConta('registros de inconformidade com data no período',null,null,'PAINEL-04 Consulta de inconformidades do VHL','Cada registro conta 1 vez, mesmo que o documento tenha vários.')})+Object.keys(porSv).sort(function(a,b){ return porSv[b]-porSv[a]; }).map(function(k){ return kpi(esc(k),String(porSv[k]),pct(porSv[k]/recs.length*100)+' do total','',{go:goLista('Inconformidades · '+k,'inc',recs.filter(function(r){ return (svDe(r.t)||r.t)===k; }))}); }).join('')+'</div>'; }
    else if (A!=='RI'){ var DS=selDocs(), IC={}; todos.filter(incOk).forEach(function(r){ IC[String(r.c).toUpperCase()]=1; });
      var com=DS.filter(function(d){ return IC[String(d.c).toUpperCase()]; }).length, h='<div class="sec-h"><h2>Inconformidades · '+esc(selNome())+'</h2><span class="note">% dos documentos finalizados no período com ao menos 1 inconformidade, ligada pelo código.</span></div>'+
        '<div class="kpis" style="margin-bottom:14px">'+kpi('Documentos com inconformidade',DS.length?pct(com/DS.length*100):'—',com+' de '+DS.length+' finalizados','hero',{go:goLista('Documentos com inconformidade · '+selNome(),'docs',DS.filter(function(d){ return IC[String(d.c).toUpperCase()]; })), f:kConta('documentos finalizados no período com ao menos 1 inconformidade (ligada pelo código) ÷ documentos finalizados',com+' ÷ '+DS.length,DS.length?pct(com/DS.length*100):null,'PAINEL-04 Consulta de inconformidades do VHL'+' × relatório da serventia')})+kpi('Inconformidades registradas',String(recs.length),(recs.length-ext)+' internas · '+ext+' externas','',{go:goLista('Inconformidades registradas · '+selNome(),'inc',recs), f:kConta('registros de inconformidade com data no período',null,null,'PAINEL-04 Consulta de inconformidades do VHL')})+'</div>';
      var msA=Object.keys(state.serv).sort(); if (msA.length) h+='<div class="sub-h">Mês a mês</div><div class="tbl-wrap"><table style="max-width:620px"><thead><tr><th>Mês</th><th>Finalizados</th><th>Com inconformidade</th><th>%</th><th>Registros no mês</th></tr></thead><tbody>'+
        msA.map(function(m){ var dm=selDocsMes(m), c=dm.filter(function(d){ return IC[String(d.c).toUpperCase()]; }).length, rg=(state.inconf[m]||[]).filter(incOk).length; return '<tr><td>'+nomeMes(m)+'</td><td>'+dm.length+'</td><td>'+c+'</td><td><b>'+(dm.length?pct(c/dm.length*100):'—')+'</b></td><td class="mut">'+rg+'</td></tr>'; }).join('')+'</tbody></table></div>'; }
    else { var h='<div class="sec-h"><span class="note">KPI-01 = % dos atos RI registrados no período que tiveram ao menos 1 inconformidade, ligada ao ato pelo código (independe da data do registro da inconformidade).</span></div>';
    h+='<div class="kpis" style="margin-bottom:14px">'+
      kpi('KPI-01 · atos com inconformidade',pct(k.k),k.c+' de '+k.n+' registrados'+(k.n>0&&k.n<K1_MIN_AMOSTRA?' · amostra pequena (n < 20)':''),'hero',{go:goLista('KPI-01 · registrados com inconformidade','atos',atos.filter(function(a){ return a.cat==='R'&&k.S[a.c]; })), f:kConta('atos registrados com pelo menos 1 inconformidade (interna ou externa) ÷ atos registrados',k.c+' ÷ '+k.n,k.k!=null?pct(k.k):null,'PAINEL-04 Consulta de inconformidades do VHL'+' × Produção por Etapa do VHL','Ligada pelo código do protocolo, qualquer que seja a data do registro da inconformidade. Um ato com 3 conta 1 vez.')})+
      kpi('KPI-01 complementar · erro externo',pct(k.ke),k.e+' atos · erro que saiu do cartório','',{go:goLista('KPI-01 complementar · erro externo','atos',atos.filter(function(a){ return a.cat==='R'&&k.X[a.c]; })), f:kConta('atos registrados com inconformidade externa ÷ atos registrados',k.e+' ÷ '+k.n,k.ke!=null?pct(k.ke):null,'PAINEL-04 Consulta de inconformidades do VHL')})+
      kpi('Taxa u · erros por 100 atos',k.u!=null?numBR(k.u,1):'—',k.n?k.reg+' erros em '+k.n+' atos'+(k.c?' · '+numBR(k.reg/k.c,2)+' por ato afetado':''):'sem atos registrados','',{go:goLista('KPI-01 · registrados com inconformidade','atos',atos.filter(function(a){ return a.cat==='R'&&k.S[a.c]; })), f:kConta('total de registros de inconformidade ligados a atos RI registrados ÷ atos RI registrados × 100',k.reg+' ÷ '+k.n+' × 100',k.u!=null?numBR(k.u,1):null,'PAINEL-04 Consulta de inconformidades do VHL × Produção por Etapa do VHL','Faz a ponte entre o KPI-01 (conta atos afetados) e a visão do VHL (conta cada erro registrado).')})+
      kpi('Inconformidades registradas',String(recs.length),(recs.length-ext)+' internas · '+ext+' externas','',{go:goLista('Inconformidades registradas','inc',recs), f:kConta('registros de inconformidade com data no período',null,null,'PAINEL-04 Consulta de inconformidades do VHL','Este é o número de registros, não de atos: o KPI-01 conta atos.')})+'</div>';
    // tabela mensal (RI)
    var meses=Object.keys(state.docs).sort();
    if (meses.length){
      var kv=meses.map(function(m){ return kpi1Mes(state.docs[m].atos,todos); }), cep=kpi1BandaP(kv,meses), mix=kpi1MixAjustado(meses,todos);
      h+='<div class="sub-h">Mês a mês</div><div class="tbl-wrap"><table style="max-width:1020px"><thead><tr><th>Mês</th><th>Registrados</th><th>Com inconformidade</th><th>KPI-01</th><th>Ajustado (mix)</th><th>Erro externo</th><th>Erros / 100 atos</th><th>Sinal (p-chart)</th></tr></thead><tbody>'+
      meses.map(function(m,i){ var q=kv[i], mx=mix&&mix[i], mat=kpi1Maturidade(m);
        return '<tr><td>'+nomeMes(m)+(!mat.maduro&&!mat.parcial?' <span class="pill warn" title="Nos primeiros 15 dias após o fechamento, moderações atrasadas ainda podem elevar o KPI-01">em maturação</span>':'')+'</td><td>'+q.n+'</td><td>'+q.c+'</td><td><b>'+pct(q.k)+'</b></td><td title="'+(mx?'Efeito mix: '+(mx.efeitoMix>=0?'+':'')+numBR(mx.efeitoMix,1)+' p.p.':'')+'">'+(mx?pct(mx.pad):'—')+'</td><td>'+pct(q.ke)+'</td><td>'+(q.u!=null?numBR(q.u,1):'—')+'</td><td>'+(cep?kpi1SinalPill(cep.sinal[i]):(q.n>0&&q.n<K1_MIN_AMOSTRA?kpi1SinalPill('pequena'):'—'))+'</td></tr>'; }).join('')+'</tbody></table></div>';
      if (mix){ var uf=-1; for (var mi=meses.length-1;mi>=0;mi--){ if (mix[mi]&&!(typeof mesParcial==='function'&&mesParcial(meses[mi]))){ uf=mi; break; } }
        if (uf>=0){ var mu=mix[uf]; h+='<p class="hint"><b>Ajustado (mix)</b> estima quanto seria o KPI-01 se o mês tivesse a mesma proporção histórica de naturezas. Em '+nomeMes(meses[uf])+': real <b>'+pct(mu.real)+'</b> vs ajustado <b>'+pct(mu.pad)+'</b> (efeito mix de '+(mu.efeitoMix>=0?'+':'')+numBR(mu.efeitoMix,1)+' p.p.).</p>'; } }
    } }
    // filtros
    h+='<div class="search" style="margin-top:16px">'+''+
      '<span class="spacer"></span>'+(state.incFiltroPessoa?'<button class="btn primary sm" type="button" data-verrel="1">Ver relatório de '+esc(state.incFiltroPessoa.split(' ')[0])+'</button>':'<button class="btn sm" type="button" data-verrel="1">Relatórios</button>')+(state.incFiltroCat||state.incFiltroPessoa?'<span class="chip ok">'+esc(state.incFiltroCat||state.incFiltroPessoa)+'</span><button class="btn sm" type="button" data-inclimpar="1">Limpar filtro</button>':'')+'</div>';
    // pareto
    var pc={}; recs.forEach(function(r){ var c=catDe(r); pc[c]=(pc[c]||0)+1; });
    var cats=Object.keys(pc).sort(function(a,b){return pc[b]-pc[a];}), mx=cats.length?pc[cats[0]]:1, acum=0;
    h+='<div class="two" style="margin-top:10px"><div><div class="sub-h">Erros mais frequentes (o que deu errado)</div>'+
      cats.map(function(c){ acum+=pc[c]; return '<div class="etapa-row click" data-inccat="'+esc(c)+'" style="cursor:pointer'+(state.incFiltroCat===c?';background:var(--brand-soft)':'')+'" data-tip="'+esc('<b>'+c+'</b><br>'+pc[c]+' registros ('+pct(pc[c]/recs.length*100)+')<br>Acumulado: '+pct(acum/recs.length*100))+'"><div class="nm">'+esc(c)+'</div><div class="track"><div class="fill" style="width:'+(pc[c]/mx*100).toFixed(1)+'%"></div></div><div class="vv">'+pc[c]+' <span class="mut">'+pct(pc[c]/recs.length*100)+'</span></div></div>'; }).join('')+'</div>';
    // por pessoa
    var prod=producaoPeriodo(), pp={}, comProd=recs.filter(function(r){ return !!state.docs[r.d.slice(0,7)]; });
    comProd.forEach(function(r){ var x=pp[r.r]=pp[r.r]||{n:0,e:0,cats:{}}; if (grupoDe(r)==='E') x.e++; else x.n++; var c=catDe(r); x.cats[c]=(x.cats[c]||0)+1; });
    var pessoas=Object.keys(pp).map(function(p){ var pr=prod[p]||0, top=Object.keys(pp[p].cats).sort(function(a,b){return pp[p].cats[b]-pp[p].cats[a];})[0];
      return {p:p,n:pp[p].n,e:pp[p].e,prod:pr,taxa:pr>=MIN_PROD?pp[p].n/pr*100:null,top:top}; })
      .sort(function(a,b){ return (b.taxa==null?-1:b.taxa)-(a.taxa==null?-1:a.taxa) || b.n-a.n; });
    var tN=0, tD=0; pessoas.forEach(function(x){ if (x.taxa!=null){ tN+=x.n; tD+=x.prod; } }); var tEq=tD?tN/tD:null;
    var itensF=pessoas.filter(function(x){return x.taxa!=null;}).map(function(x){ return {k:x.n,n:x.prod,ref:x}; }); funilTaxa(itensF); itensF.forEach(function(it){ it.ref.lt=it.lt; });
    h+='<div><div class="sub-h">Por pessoa · internas ÷ documentos trabalhados no VHL</div><div class="scroll"><table class="tleft"><thead><tr><th>Pessoa</th><th>Documentos</th><th>Internas</th><th>Taxa <button type="button" class="kpi-q kpi-qi" data-kpif="1" aria-expanded="false" aria-label="Como a taxa é calculada">?</button><div class="kpi-f" hidden>'+kConta(TAXA_DEF,null,null,'PAINEL-04 × Produção por Etapa do VHL','A mesma conta vale em Relatórios e na Visão geral. Externas aparecem à parte e não entram na taxa.')+'</div></th><th title="Faixa de inconformidades que seria normal para esse volume de documentos, pela taxa da equipe (90% de probabilidade)">Esperado pelo volume</th><th>Leitura</th><th>Externas</th><th>Erro mais frequente</th></tr></thead><tbody>'+
      pessoas.map(function(x){ return '<tr class="click'+(state.incFiltroPessoa===x.p?' sel':'')+'" tabindex="0" data-incpessoa="'+esc(x.p)+'"><td class="tl">'+esc(x.p)+'</td><td>'+(x.prod||'—')+'</td><td'+(x.n?' class="click"'+goAttr(goLista('Internas · '+x.p,'inc',comProd.filter(function(r){ return r.r===x.p&&grupoDe(r)!=='E'; }))):'')+'>'+x.n+'</td><td>'+(x.taxa==null?'<span class="mut" title="Pouca produção registrada no VHL para calcular taxa">—</span>':'<b>'+pct(x.taxa)+'</b>')+'</td><td>'+(x.lt?'≈ '+Math.round(x.lt.esp)+' <span class="mut">(normal até '+x.lt.hi+')</span>':'—')+'</td><td>'+(x.lt?'<span class="pill '+(x.lt.sig==='acima'?'crit':x.lt.sig==='abaixo'?'good':'mute')+'">'+x.lt.txt+'</span>':'')+'</td><td'+(x.e?' class="click"'+goAttr(goLista('Externas · '+x.p,'inc',comProd.filter(function(r){ return r.r===x.p&&grupoDe(r)==='E'; }))):'')+'>'+(x.e||'')+'</td><td class="tl">'+esc(x.top||'')+'</td></tr>'; }).join('')+
      '</tbody></table></div><p class="hint">Considera só meses com produção carregada ('+comProd.length+' de '+recs.length+' registros). Taxa só aparece com '+MIN_PROD+'+ documentos no período; quem trabalha fora do fluxo do VHL (recepção, caixa) fica sem taxa. <b>Esperado pelo volume</b> = faixa normal de inconformidades para a quantidade de documentos da pessoa, já contando a variação natural entre funções diferentes. <b>Leitura</b> só sai de "dentro do esperado" quando a pessoa foge dessa faixa com 95% de confiança.</p></div></div>';
    // lista
    // 0.34.1: filtro por Natureza na tabela de registros (as opções vêm dos registros do período, já com os outros filtros)
    var base=recs.filter(function(r){ return (!state.incFiltroCat||catDe(r)===state.incFiltroCat) && (!state.incFiltroPessoa||r.r===state.incFiltroPessoa); });
    var natQ={}; base.forEach(function(r){ var n=incNat(r); natQ[n]=(natQ[n]||0)+1; }); if (state.incFiltroNat&&!natQ[state.incFiltroNat]) state.incFiltroNat=null;
    var lista=base.filter(function(r){ return !state.incFiltroNat||incNat(r)===state.incFiltroNat; })
      .sort(function(a,b){ return a.d<b.d?1:-1; });
    var opts=Motor.CATS_ERRO;
    // 0.14.0: a lista mostra 50 por vez; volta para 50 quando muda o mês, a serventia ou o filtro
    var sig=[state.periodo,atrAtual(),svModo(),state.incFiltroCat||'',state.incFiltroPessoa||'',state.incFiltroNat||''].join('|');
    if (state.incLimSig!==sig){ state.incLimSig=sig; state.incLim=INC_PASSO; }
    var lim=Math.min(state.incLim||INC_PASSO, lista.length);
    var maisHTML=function(ondeTopo){ if (lista.length<=lim) return ''; return '<button class="btn sm" type="button" data-incmais="1"'+(ondeTopo?'':' id="incMais"')+'>Mostrar mais '+Math.min(INC_PASSO,lista.length-lim)+'</button> <button class="btn sm" type="button" data-incmais="todos"'+(ondeTopo?' id="incTodosTopo"':' id="incTodos"')+' aria-label="Mostrar todos os '+lista.length+' registros">Mostrar todos ('+lista.length+')</button>'; };
    h+='<div class="sub-h" style="margin-top:16px" id="incRegTit">Registros ('+lista.length+')</div>'+
      '<div class="search inc-filtros"><label for="incNat">Natureza</label><select id="incNat" class="mini" aria-label="Filtrar os registros por natureza"><option value="">todas ('+base.length+')</option>'+Object.keys(natQ).sort(function(a,b){ return natQ[b]-natQ[a]||a.localeCompare(b,'pt-BR'); }).map(function(n){ return '<option value="'+esc(n)+'"'+(state.incFiltroNat===n?' selected':'')+'>'+esc(n)+' ('+natQ[n]+')</option>'; }).join('')+'</select>'+
      '<span class="inc-cont'+(lista.length>lim?' parcial':'')+'" id="incCont" role="status">'+(lista.length>lim?'Mostrando <b>'+lim+' de '+lista.length+'</b>: a lista continua':lista.length?'Mostrando todos os '+lista.length:'Nenhum registro com esse filtro')+'</span>'+maisHTML(true)+'</div>'+
      '<div class="scroll" style="max-height:480px"><table class="tleft"><thead><tr><th>Data</th><th>Documento</th><th>Natureza</th><th>Pessoa</th><th title="Quem prenotou no Tri7 — só consulta, não aponta responsável">Deu entrada (Tri7)</th><th>Tipo</th><th>Erro (nome)</th><th>Observação</th></tr></thead><tbody>'+
      lista.slice(0,lim).map(function(r){ var c=catDe(r), man=!!ovDe(r).cat;
        return '<tr data-incid="'+esc(r.id)+'"><td>'+fmtData(r.d)+'</td><td>'+protLink(r.c)+' <span class="mut">'+esc(r.t)+'</span></td><td class="tl">'+esc(incNat(r))+'</td><td class="tl">'+esc(r.r)+'</td><td class="tl mut">'+(function(){ var L=r.t==='RI'?andIndice()[String(r.c)]:null, e=L&&L.filter(function(x){return x.s==='PN'||x.s==='PA';})[0]; return e?esc(nomeLogin(e.u)):'—'; })()+'</td><td><select class="mini" data-incgsel="1" aria-label="Interno ou externo"'+(ovDe(r).g?' style="border-color:var(--brand)"':'')+'><option value="I"'+(grupoDe(r)==='I'?' selected':'')+'>Interno</option><option value="E"'+(grupoDe(r)==='E'?' selected':'')+'>Externo</option></select></td>'+
        '<td><select class="mini" data-inccatsel="1" aria-label="Erro"'+(man?' style="border-color:var(--brand)"':'')+'>'+opts.map(function(o){ return '<option'+(o===c?' selected':'')+'>'+esc(o)+'</option>'; }).join('')+'</select></td>'+
        '<td class="tl" style="min-width:280px">'+esc(r.o)+'</td></tr>'; }).join('')+'</tbody></table></div>'+(lista.length>lim?'<div class="inc-mais"><span class="inc-cont parcial">Mostrando <b>'+lim+' de '+lista.length+'</b>: faltam '+(lista.length-lim)+'.</span> '+maisHTML(false)+'</div>':(lista.length>INC_PASSO?'<p class="hint">Mostrando todos os '+lista.length+'.</p>':''));
    $('tabK1').innerHTML=h;
  }
  function incNat(r){ return String(r.n||'').trim()||'(sem natureza)'; }
  // 0.34.1: filtro por Natureza da tabela de registros; o redesenho mantém a tela no lugar
  document.addEventListener('change',function(e){ var t=e.target; if (!t||t.id!=='incNat') return; state.incFiltroNat=t.value||null; manterTela('tabK1',function(){ renderK1(todosAtos()); },function(a){ return a.id?'#'+a.id:null; }); });
