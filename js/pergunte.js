/* Painel SGQ · CRCO — js/pergunte.js (2.1.0: Pergunte ao painel — IA híbrida com anonimização LGPD + gerador de feedback) */
(window.PAINEL_ARQ=window.PAINEL_ARQ||{})['js/pergunte.js']='2.3.0';

  function pergNorm(s){
    return (typeof semAc==='function'?semAc(s):String(s||'').toLowerCase().trim());
  }

  function pergListaPessoas(){
    var map={}, out=[];
    function add(n){
      if (!n) return;
      var t=String(n).trim(); if (!t||t.length<3||/^tri7$/i.test(t)) return;
      var k=pergNorm(t); if (!k) return;
      if (!map[k]||t.length>map[k].length) map[k]=t;
    }
    if (typeof eqExecs==='function'){
      try{ eqExecs().forEach(function(x){ add(x.nome); }); }catch(e){}
    }
    if (typeof incTodos==='function'){
      try{ incTodos().forEach(function(r){ add(r.r); }); }catch(e){}
    }
    Object.keys(state.docs||{}).forEach(function(m){
      var pr=(state.docs[m]&&state.docs[m].raw&&state.docs[m].raw.producao)||{};
      Object.keys(pr).forEach(add);
    });
    Object.keys(state.senhas||{}).forEach(function(m){
      ((state.senhas[m]&&state.senhas[m].L)||[]).forEach(function(s){ add(s.at); });
    });
    Object.keys(state.trab||{}).forEach(function(m){
      var p=(state.trab[m]&&state.trab[m].p)||{};
      Object.keys(p).forEach(function(k){ add(p[k]&&p[k].nome?p[k].nome:k); });
    });
    Object.keys(map).forEach(function(k){ out.push(map[k]); });
    out.sort(function(a,b){ return b.length-a.length; });
    return out;
  }

  function pergListaFuncoes(){
    if (typeof eqExecs!=='function') return [];
    var f={};
    try{ eqExecs().forEach(function(x){ if (x.fn) f[x.fn]=(f[x.fn]||0)+1; }); }catch(e){}
    return Object.keys(f).sort(function(a,b){ return f[b]-f[a]; });
  }

  function pergListaMeses(){
    var s={};
    [state.docs,state.serv,state.inconf,state.senhas,state.cert].forEach(function(o){
      Object.keys(o||{}).forEach(function(m){ if (/^\d{4}-\d{2}$/.test(m)) s[m]=1; });
    });
    return Object.keys(s).sort();
  }

  // Anonimiza nomes reais na pergunta antes de enviar ao Gemini (PESSOA_1, PESSOA_2...)
  function pergAnonimizar(texto){
    var nomes=pergListaPessoas(), mapa={}, rev={}, encontrados=[];
    var orig=String(texto||''), normT=pergNorm(orig);
    var candidatos=[];
    var primMap={};
    nomes.forEach(function(nm){
      var nk=pergNorm(nm), p1=nk.split(/\s+/)[0];
      candidatos.push({termo:nk, nome:nm, len:nk.length});
      if (p1&&p1.length>=3) (primMap[p1]=primMap[p1]||[]).push(nm);
    });
    Object.keys(primMap).forEach(function(p1){
      if (primMap[p1].length===1) candidatos.push({termo:p1, nome:primMap[p1][0], len:p1.length});
    });
    candidatos.sort(function(a,b){ return b.len-a.len; });

    var textoOut=orig, idx=0;
    function escRx(str){ return str.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); }
    candidatos.forEach(function(c){
      var rx=new RegExp('(^|[^A-Za-zÀ-ÿ0-9_])('+escRx(c.termo)+')(?=$|[^A-Za-zÀ-ÿ0-9_])','i');
      if (!rx.test(pergNorm(textoOut))) return;
      var cod=rev[c.nome];
      if (!cod){ idx++; cod='PESSOA_'+idx; rev[c.nome]=cod; mapa[cod]=c.nome; encontrados.push(c.nome); }
      // Substitui preservando acentos aproximados via busca por tokens no texto original
      var palavras=textoOut.split(/(\s+|[,.;:!?()]+)/);
      var kC=c.termo, nTok=kC.split(/\s+/).length;
      for (var i=0;i<=palavras.length-1;i++){
        if (!palavras[i]||/^\s+|[,.;:!?()]+$/.test(palavras[i])) continue;
        // tenta casar nTok palavras nao separadoras
        var seg=[], idxs=[], j=i;
        while (j<palavras.length && seg.length<nTok){
          if (palavras[j]&&!/^\s+$/.test(palavras[j])&&!/^[,.;:!?()]+$/.test(palavras[j])){
            seg.push(palavras[j]); idxs.push(j);
          } else if (seg.length&&!/^\s+$/.test(palavras[j])) break;
          j++;
        }
        if (seg.length===nTok && pergNorm(seg.join(' '))===kC){
          palavras[idxs[0]]=cod;
          for (var z=idxs[0]+1;z<=idxs[idxs.length-1];z++) palavras[z]='';
        }
      }
      textoOut=palavras.join('');
    });
    return {textoAnon:textoOut, mapa:mapa, encontrados:encontrados};
  }

  function pergRestaurar(texto, mapa){
    var s=String(texto||'');
    Object.keys(mapa||{}).forEach(function(cod){
      s=s.replace(new RegExp('\\b'+cod+'\\b','g'), mapa[cod]);
    });
    return s;
  }

  function pergResolverPessoa(tok, mapa){
    if (!tok) return null;
    if (mapa&&mapa[tok]) return mapa[tok];
    var q=pergNorm(tok), nomes=pergListaPessoas(), i;
    for (i=0;i<nomes.length;i++) if (pergNorm(nomes[i])===q) return nomes[i];
    for (i=0;i<nomes.length;i++) if (pergNorm(nomes[i]).split(/\s+/)[0]===q) return nomes[i];
    for (i=0;i<nomes.length;i++) if (pergNorm(nomes[i]).indexOf(q)>=0) return nomes[i];
    return null;
  }

  function pergDetectarMes(texto){
    var t=pergNorm(texto), ms=pergListaMeses();
    var mIso=t.match(/\b(20\d{2})-(\d{2})\b/);
    if (mIso) return mIso[1]+'-'+mIso[2];
    var mBr=t.match(/\b(\d{1,2})\/(20\d{2})\b/);
    if (mBr) return mBr[2]+'-'+(+mBr[1]<10?'0':'')+(+mBr[1]);
    var mm={jan:'01',janeiro:'01',fev:'02',fevereiro:'02',mar:'03',marco:'03',abr:'04',abril:'04',mai:'05',maio:'05',jun:'06',junho:'06',jul:'07',julho:'07',ago:'08',agosto:'08',set:'09',setembro:'09',out:'10',outubro:'10',nov:'11',novembro:'11',dez:'12',dezembro:'12'};
    var mAbr=t.match(/\b(jan(?:eiro)?|fev(?:ereiro)?|mar(?:co)?|abr(?:il)?|mai(?:o)?|jun(?:ho)?|jul(?:ho)?|ago(?:sto)?|set(?:embro)?|out(?:ubro)?|nov(?:embro)?|dez(?:embro)?)\b(?:\s*\/\s*(\d{2,4})|\s+de\s+(\d{4}))?/);
    if (mAbr && mAbr[1]==='marco' && /\bmarco legal\b/.test(t)) mAbr=null;
    if (mAbr){
      var mn=mm[mAbr[1]];
      var ano=mAbr[2]?(mAbr[2].length===2?'20'+mAbr[2]:mAbr[2]):(mAbr[3]||'');
      if (ano) return ano+'-'+mn;
      for (var i=ms.length-1;i>=0;i--) if (ms[i].slice(5)===mn) return ms[i];
      var hj=typeof mesHoje==='function'?mesHoje().slice(0,4):'2026';
      return hj+'-'+mn;
    }
    if (/mes passado|ultimo mes/.test(t)){
      var hj2=typeof mesHoje==='function'?mesHoje():'2026-12';
      var fech=ms.filter(function(m){ return m<hj2; });
      return fech.length?fech[fech.length-1]:(ms.length?ms[ms.length-1]:null);
    }
    if (/este mes|mes atual/.test(t)) return ms.length?ms[ms.length-1]:null;
    return null;
  }

  function pergDetectarFuncao(texto){
    var t=pergNorm(texto), fns=pergListaFuncoes();
    for (var i=0;i<fns.length;i++){
      var fn=pergNorm(fns[i]);
      if (t.indexOf(fn)>=0) return fns[i];
    }
    for (var j=0;j<fns.length;j++){
      var p1=pergNorm(fns[j]).split(/[\s\/-]+/)[0];
      if (p1&&p1.length>=4&&new RegExp('\\b'+p1+'\\b').test(t)) return fns[j];
    }
    return null;
  }

  function pergInterpretarLocal(pergunta, anon){
    var t=pergNorm(pergunta), mes=pergDetectarMes(pergunta), fn=pergDetectarFuncao(pergunta);
    var pessoas=(anon&&anon.encontrados)||[];
    if (/\b(feedback|devolutiva|elogio|pontos fortes|avaliar)\b/.test(t) && pessoas.length){
      return {tipo:'feedback', pessoa:pessoas[0], mes:mes, titulo:'Feedback · '+pessoas[0], explicacao:'Consolidando entregas, qualidade e ritmo no período.'};
    }
    if (pessoas.length){
      return {tipo:'comparar_pessoas', pessoas:pessoas, funcao:fn, mes:mes, titulo:'Produção e qualidade'+(fn?' · '+fn:''), explicacao:'Comparando documentos trabalhados e inconformidades internas.'};
    }

    // Detecta base e filtros compostos para o Motor Dinâmico Universal (PN_FONTES)
    var fonte='atos';
    if (/\b(certidao|certidoes)\b/.test(t)) fonte='cert';
    else if (/\b(senha|senhas|fila|filas)\b/.test(t)) fonte='senhas';
    else if (/\b(inconform|erro|erros|falha|falhas)\b/.test(t)) fonte='inc';
    else if (/\b(rc|rtd|rpj|registro civil|malote|intimac)\b/.test(t)) fonte='docs';
    else if (/\b(andamento|andamentos)\b/.test(t)) fonte='andam';

    var filtros=[];
    var NAT_TERMOS=['contrato','escritura','hipoteca','alienacao','reurb','inventario','averbacao','usucapiao','incorporacao','desmembramento','retificacao','loteamento','casamento','nascimento','obito','penhor'];
    for (var ni=0;ni<NAT_TERMOS.length;ni++){
      if (new RegExp('\\b'+NAT_TERMOS[ni]+'s?\\b').test(t)){
        filtros.push({campo:fonte==='cert'?'tipoCert':'natureza', op:'contem', val:NAT_TERMOS[ni]});
        break;
      }
    }
    if (/\breingress/.test(t) && fonte==='atos') filtros.push({campo:'reing', op:'igual', val:'Sim'});

    var pedePrazo=/\b(no prazo|em dia|pontualidade|atingimento)\b/.test(t);
    var pedeTempo=/\b(tempo|mediana|media|demora|demorado|duracao|dias uteis)\b/.test(t);
    var campoMed=fonte==='cert'?(pedePrazo?'noPrazo':'hu'):fonte==='senhas'?'espera':fonte==='docs'?(pedePrazo?'noPrazo':'dias'):(pedePrazo?'noPrazo':'bruto');
    var medida=pedePrazo?'pct':pedeTempo?(/\bmedia\b/.test(t)?'media':/\bp90\b/.test(t)?'p90':'mediana'):'qtd';

    // 1. Dia da semana
    if (/\b(dia da semana|dias da semana|segunda|terca|quarta|quinta|sexta)\b/.test(t)){
      return {tipo:'dinamico', fonte:fonte, mes:mes, filtros:filtros, agrupar:'dow', medida:medida, campoMed:campoMed, valPct:'Sim', grafico:'barras', ordenar:'natural', titulo:'Por dia da semana', explicacao:'Distribuição real por dia da semana com os dados carregados.'};
    }
    // 2. Hora / pico horário
    if (/\b(hora|horas|horario|horarios|pico)\b/.test(t) && (fonte==='senhas'||fonte==='cert'||fonte==='andam'||/\b(atend|senha|certid)\b/.test(t))){
      var fHora=fonte==='atos'?'senhas':fonte;
      return {tipo:'dinamico', fonte:fHora, mes:mes, filtros:filtros, agrupar:'hora', medida:medida, campoMed:fHora==='senhas'?'espera':'hu', valPct:'Sim', grafico:'barras', ordenar:'natural', titulo:'Distribuição por hora do dia', explicacao:'Volume e ritmo por faixa horária.'};
    }
    // 3. Balcão vs Central (ONR) em atos ou certidões (inclusive com filtro de natureza ex.: contratos)
    if (/\b(balcao|central|onr)\b/.test(t) && (/\b(vs|contra|compar|entre|no|com)\b/.test(t) || filtros.length || fonte==='cert')){
      var fOrig=(fonte==='cert')?'cert':'atos';
      return {tipo:'dinamico', fonte:fOrig, mes:mes, filtros:filtros, agrupar:'origem', medida:medida, campoMed:fOrig==='cert'?(pedePrazo?'noPrazo':'hu'):(pedePrazo?'noPrazo':'bruto'), valPct:'Sim', grafico:'barras', titulo:(fOrig==='cert'?'Certidões · ':'Atos RI · ')+'Balcão × Central', explicacao:'Cruzamento direto por origem com os filtros solicitados.'};
    }
    // 4. Motivos de cancelamento
    if (/\b(motivo|motivos)\b/.test(t) && /\b(cancel|devoluc|devolvido)\b/.test(t)){
      filtros.push({campo:'cancelado', op:'igual', val:'Sim'});
      return {tipo:'dinamico', fonte:'atos', mes:mes, filtros:filtros, agrupar:'motivo', medida:'qtd', grafico:'barras', titulo:'Motivos de cancelamento', explicacao:'Distribuição dos protocolos não registrados por motivo.'};
    }
    // 5. Certidões por tipo, situação ou mês
    if (fonte==='cert'){
      var agCert=/\b(mes|meses|evoluc)\b/.test(t)?'mes':/\b(tipo|modalidade)\b/.test(t)?'tipoCert':(/\b(balcao|central|origem)\b/.test(t)?'origem':'tipoCert');
      return {tipo:'dinamico', fonte:'cert', mes:agCert==='mes'?'todos':mes, filtros:filtros, agrupar:agCert, medida:pedePrazo?'pct':pedeTempo?'mediana':'qtd', campoMed:pedePrazo?'noPrazo':'hu', valPct:'Sim', grafico:agCert==='mes'?'linha':'barras', titulo:'Certidões · análise dinâmica', explicacao:'Apuração sobre pedidos de certidão (fora fluxo de intimação quando prazo).'};
    }
    // 6. Filtro específico por natureza (ex.: tempo dos contratos mês a mês ou por origem)
    if (filtros.length && fonte==='atos'){
      var agNat=/\b(mes|meses|evoluc|tendencia)\b/.test(t)?'mes':'natureza';
      return {tipo:'dinamico', fonte:'atos', mes:agNat==='mes'?'todos':mes, filtros:filtros, agrupar:agNat, medida:medida==='qtd'&&pedeTempo?'mediana':medida, campoMed:campoMed, valPct:'Sim', grafico:agNat==='mes'?'linha':'barras', titulo:'Recorte por natureza', explicacao:'Filtro aplicado diretamente nas naturezas da base.'};
    }

    if (/\b(erro|erros|inconform|causa|motivo|falha)\b/.test(t) && !/\bevoluc|mes a mes|tendencia\b/.test(t)){
      return {tipo:'ranking_erros', mes:mes, titulo:'Principais causas de inconformidade', explicacao:'Pareto das inconformidades registradas no período.'};
    }
    if (/\b(natureza|naturezas|ato mais demorado|demoram mais)\b/.test(t)){
      return {tipo:'ranking_naturezas', mes:mes, titulo:'Prazos por natureza', explicacao:'Top naturezas por volume e mediana até o registro.'};
    }
    if (/\b(senha|senhas|atendimento|espera|fila)\b/.test(t) && !/\btitulo|protocolo|ato\b/.test(t)){
      return {tipo:'senhas_ritmo', mes:mes, titulo:'Atendimento e filas (senhas)', explicacao:'Volume de senhas e tempo médio de espera por fila.'};
    }
    if (/\b(cancel|devolucao|devolvido|kpi-02 comp)\b/.test(t)){
      return {tipo:'evolucao_kpi', kpi:'canc', mes:mes, titulo:'Cancelamentos mês a mês', explicacao:'Taxa de cancelamento nos últimos 12 meses.'};
    }
    if (/\b(kpi[\s-]*0?1|kpi[\s-]*0?2|kpi[\s-]*13|mediana|prazo)\b/.test(t) && /\b(evoluc|mes a mes|tendencia|historico|ao longo)\b/.test(t)){
      var k='k1';
      if (/0?2|no prazo/.test(t)) k='k2';
      else if (/13|espera/.test(t)) k='esp';
      else if (/mediana/.test(t)) k='med';
      return {tipo:'evolucao_kpi', kpi:k, mes:mes, titulo:'Evolução do indicador', explicacao:'Série histórica dos últimos 12 meses.'};
    }
    if (/\b(titulo|titulos|protocolo|protocolos|ato|atos|finalizad|registrad|volume|quantos|quantidade|producao)\b/.test(t)){
      return {tipo:'volume_mes', mes:mes, titulo:'Títulos finalizados', explicacao:'Contagem exata de protocolos finalizados no período.'};
    }
    return {tipo:'generico', mes:mes, titulo:'Não reconheci exatamente o recorte', explicacao:'Tente citar o mês (ex.: out/26), uma métrica, ou o nome de colaboradores.'};
  }

  // ——— Executores de consulta com cálculo exato do painel ———
  function pergExecVolumeMes(spec){
    var m=spec.mes||(state.periodo!=='todos'?state.periodo:null);
    var ms=pergListaMeses();
    if (!m && ms.length) m=ms[ms.length-1];
    if (!m || !state.docs[m]){
      return {titulo:spec.titulo||'Títulos finalizados', badge:'Sem dados', texto:'Não há atos do RI carregados para '+(m?nomeMes(m):'esse período')+'.', html:'<div class="empty">Importe as planilhas desse mês para visualizar os números.</div>'};
    }
    if (typeof aplicarTri7==='function') aplicarTri7();
    var atos=atosDoMes(m), r=resumo(atos), xT=(typeof cancSoTri7Mes==='function'?cancSoTri7Mes(m):[]);
    var tot=r.total+xT.length, canc=r.N+xT.length;
    var mAnt=typeof mesAnt==='function'?mesAnt(m):null;
    var diffTxt='';
    if (mAnt && state.docs[mAnt]){
      var rA=resumo(atosDoMes(mAnt)), totA=rA.total+(typeof cancSoTri7Mes==='function'?cancSoTri7Mes(mAnt).length:0);
      var dl=tot-totA;
      diffTxt=' ('+(dl===0?'igual a ':dl>0?'+'+dl+' frente a ':'−'+Math.abs(dl)+' frente a ')+nomeMes(mAnt)+')';
    }
    var ms12=ms.slice(-12), vals=ms12.map(function(mm){
      var a=state.docs[mm]?atosDoMes(mm):[];
      return a.length+(typeof cancSoTri7Mes==='function'?cancSoTri7Mes(mm).length:0);
    });
    var mx=Math.max(1,Math.max.apply(null,vals));
    var W=640, H=190, pl=38, pr=14, pt=22, pb=26, bw=(W-pl-pr)/Math.max(1,ms12.length)*0.62;
    var y=function(v){ return pt+(H-pt-pb)*(1-v/mx); };
    var svg='<svg class="vz-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Volume por mês">';
    [0,mx/2,mx].forEach(function(t){
      svg+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+y(t).toFixed(1)+'" y2="'+y(t).toFixed(1)+'" stroke="var(--line)"/><text x="'+(pl-6)+'" y="'+(y(t)+3.5).toFixed(1)+'" text-anchor="end" font-size="11" style="fill:var(--ink-3)">'+Math.round(t)+'</text>';
    });
    ms12.forEach(function(mm,i){
      var v=vals[i], cx=pl+(W-pl-pr)*(i+0.5)/ms12.length, x0=cx-bw/2, hh=Math.max(2,y(0)-y(v)), sel=mm===m;
      svg+='<rect x="'+x0.toFixed(1)+'" y="'+y(v).toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+hh.toFixed(1)+'" rx="5" style="fill:'+(sel?'var(--brand-fill)':'var(--serie)')+';opacity:'+(sel?'1':'0.5')+'" data-tip="'+esc('<b>'+compLabel(mm)+'</b><br>'+v+' finalizados')+'"/>'+
        '<text x="'+cx.toFixed(1)+'" y="'+(y(v)-5).toFixed(1)+'" text-anchor="middle" font-size="11" font-weight="'+(sel?'700':'600')+'" style="fill:'+(sel?'var(--brand-fill)':'var(--ink-2)')+'">'+v+'</text>'+
        '<text x="'+cx.toFixed(1)+'" y="'+(H-8)+'" text-anchor="middle" font-size="11" style="fill:'+(sel?'var(--ink);font-weight:700':'var(--ink-3)')+'">'+MES_AB[+mm.slice(5)-1]+'</text>';
    });
    svg+='</svg>';

    var cards='<div class="perg-kpis">'+
      '<div class="perg-k"><span>Finalizados em '+esc(nomeMes(m))+'</span><b class="num">'+tot.toLocaleString('pt-BR')+'</b></div>'+
      '<div class="perg-k"><span>Registrados (KPI-02)</span><b class="num">'+r.n.toLocaleString('pt-BR')+' <small>'+pctK(r.kpi)+'</small></b></div>'+
      '<div class="perg-k"><span>Cancelados</span><b class="num">'+canc.toLocaleString('pt-BR')+' <small>'+pct(tot?canc/tot*100:0)+'</small></b></div>'+
      '<div class="perg-k"><span>Mediana bruta</span><b class="num">'+f1(r.medB)+' d.u.</b></div>'+
    '</div>';
    return {
      titulo:'Títulos finalizados · '+nomeMes(m),
      badge:nomeMes(m),
      texto:'Em '+nomeMes(m)+' foram finalizados '+tot.toLocaleString('pt-BR')+' títulos no RI'+diffTxt+': '+r.n+' registrados ('+pctK(r.kpi)+' no prazo) e '+canc+' cancelados.',
      html:cards+'<div class="perg-chart">'+svg+'</div>',
      contextoAnalise:{tipo:'volume_mes', titulo:'Títulos finalizados', periodo:nomeMes(m), total_mes:tot, registrados:r.n, cancelados:canc, mediana_du:r.medB!=null?Math.round(r.medB*10)/10:null, itens:ms12.map(function(mm,i){ return {grupo:nomeMes(mm), valor:vals[i]}; })}
    };
  }

  function pergExecCompararPessoas(spec, mapa){
    var m=spec.mes||(state.periodo!=='todos'?state.periodo:null);
    var X=typeof eqExecs==='function'?eqExecs():[];
    if (m) X=X.filter(function(x){ return x.m===m; });
    var fn=spec.funcao||null;
    if (fn){
      var fnNorm=pergNorm(fn);
      var fnsDisp=pergListaFuncoes(), matchFn=null;
      for (var fi=0;fi<fnsDisp.length;fi++) if (pergNorm(fnsDisp[fi])===fnNorm){ matchFn=fnsDisp[fi]; break; }
      if (!matchFn) for (var fj=0;fj<fnsDisp.length;fj++) if (pergNorm(fnsDisp[fj]).indexOf(fnNorm)>=0){ matchFn=fnsDisp[fj]; break; }
      if (matchFn) fn=matchFn;
    }
    var Xf=fn?X.filter(function(x){ return x.fn===fn; }):X;

    // Index de inconformidades internas no periodo por (pessoa_semAc | codigo) e por codigo
    var incTodosArr=typeof incTodos==='function'?incTodos():[];
    var incDocP={}, incP={}, incDocTot={};
    incTodosArr.forEach(function(r){
      if (typeof grupoDe==='function'&&grupoDe(r)!=='I') return;
      var rm=String(r.d||'').slice(0,7);
      if (m && rm!==m) return;
      var pk=pergNorm(r.r), c=String(r.c);
      incDocP[pk+'|'+c]=(incDocP[pk+'|'+c]||0)+1;
      incDocTot[c]=1;
      incP[pk]=(incP[pk]||0)+1;
    });

    // Agrupa por pessoa na funcao filtrada e mapeia naturezas/tempo para ajuste justo de complexidade (mix)
    var porP={}, natDocs={}, natIncDocs={}, natPz={}, natDocSet={};
    Xf.forEach(function(x){
      var p=porP[x.k]=porP[x.k]||{k:x.k, nome:x.nome, docs:{}, docNat:{}, pz:[], execs:0};
      var nat=String(x.nat||'(sem natureza)');
      p.execs++; p.docs[x.c]=1; p.docNat[x.c]=nat;
      if (x.pz!=null&&!isNaN(x.pz)){ p.pz.push(x.pz); (natPz[nat]=natPz[nat]||[]).push(x.pz); }
      if (!natDocSet[nat+'|'+x.c]){
        natDocSet[nat+'|'+x.c]=1;
        natDocs[nat]=(natDocs[nat]||0)+1;
        if (incDocP[x.k+'|'+x.c]) natIncDocs[nat]=(natIncDocs[nat]||0)+1;
      }
    });

    // Taxa de erro e tempo mediano por natureza no recorte (define complexidade relativa)
    var natsAll=Object.keys(natDocs), natTaxa={}, natPzMed={};
    natsAll.forEach(function(nat){
      natTaxa[nat]=natDocs[nat]?(natIncDocs[nat]||0)/natDocs[nat]:0;
      natPzMed[nat]=(natPz[nat]&&natPz[nat].length)?mediana(natPz[nat]):null;
    });
    var txVals=natsAll.map(function(n){ return natTaxa[n]; }), txMin=txVals.length?Math.min.apply(null,txVals):0, txMax=txVals.length?Math.max.apply(null,txVals):0;
    var txCorte=txVals.length>=2&&txMax>txMin?mediana(txVals):null;
    var pzVals=natsAll.map(function(n){ return natPzMed[n]; }).filter(function(v){ return v!=null; });
    var pzMin=pzVals.length?Math.min.apply(null,pzVals):0, pzMax=pzVals.length?Math.max.apply(null,pzVals):0;
    var pzCorte=pzVals.length>=2&&pzMax>pzMin?mediana(pzVals):null;
    var natComplex={};
    natsAll.forEach(function(nat){
      natComplex[nat]=!!((txCorte!=null&&natTaxa[nat]>txCorte)||(pzCorte!=null&&natPzMed[nat]!=null&&natPzMed[nat]>pzCorte));
    });

    function enrichPessoa(obj, pObj){
      var docsArr=pObj?Object.keys(pObj.docs):[];
      var nd=docsArr.length;
      if (!nd){ obj.taxaEspMix=null; obj.desvioMix=null; obj.pctComplex=null; obj.pzMed=null; obj.topNats=[]; return obj; }
      var espSum=0, compCnt=0, byNat={};
      docsArr.forEach(function(c){
        var nt=pObj.docNat[c]||'(sem natureza)';
        espSum+=(natTaxa[nt]||0);
        if (natComplex[nt]) compCnt++;
        byNat[nt]=(byNat[nt]||0)+1;
      });
      obj.taxaEspMix=(espSum/nd)*100;
      obj.desvioMix=obj.taxa!=null?(obj.taxa-obj.taxaEspMix):null;
      obj.pctComplex=(txCorte!=null||pzCorte!=null)?(compCnt/nd*100):null;
      obj.pzMed=(pObj.pz&&pObj.pz.length)?mediana(pObj.pz):null;
      obj.topNats=Object.keys(byNat).sort(function(a,b){ return byNat[b]-byNat[a]; }).slice(0,2).map(function(n){ return n+' ('+byNat[n]+')'; });
      return obj;
    }

    var alvos=[], nomesResolvidos=[];
    (spec.pessoas||[]).forEach(function(tok){
      var real=pergResolverPessoa(tok, mapa);
      if (real && nomesResolvidos.indexOf(real)<0) nomesResolvidos.push(real);
    });
    if (!nomesResolvidos.length && mapa) Object.keys(mapa).forEach(function(k){ if (nomesResolvidos.indexOf(mapa[k])<0) nomesResolvidos.push(mapa[k]); });

    var linhas=[];
    nomesResolvidos.forEach(function(nm){
      var k=pergNorm(nm), p=porP[k];
      if (!p){
        // procura substring se o nome veio abreviado
        var ks=Object.keys(porP);
        for (var i=0;i<ks.length;i++) if (ks[i].indexOf(k)>=0){ p=porP[ks[i]]; break; }
      }
      var docsArr=p?Object.keys(p.docs):[];
      var nd=docsArr.length, execs=p?p.execs:0;
      var pkUse=p?p.k:k;
      var nIncDoc=docsArr.filter(function(c){ return !!incDocP[pkUse+'|'+c]; }).length;
      var taxa=nd>0?(nIncDoc/nd*100):null;
      linhas.push(enrichPessoa({nome:p?p.nome:nm, k:pkUse, docs:nd, execs:execs, inc:nIncDoc, taxa:taxa, destaque:true}, p));
      alvos.push(pkUse);
    });

    // Se citou apenas 1 pessoa, adiciona ate 4 colegas da mesma funcao para dar contexto comparativo
    var todosGrupo=Object.keys(porP).map(function(k){
      var p=porP[k], ds=Object.keys(p.docs), ni=ds.filter(function(c){ return !!incDocP[k+'|'+c]; }).length;
      return enrichPessoa({nome:p.nome, k:k, docs:ds.length, execs:p.execs, inc:ni, taxa:ds.length?ni/ds.length*100:null, destaque:alvos.indexOf(k)>=0}, p);
    }).sort(function(a,b){ return b.docs-a.docs; });

    if (linhas.length===1){
      todosGrupo.filter(function(x){ return x.k!==linhas[0].k; }).slice(0,4).forEach(function(x){ linhas.push(x); });
    } else if (!linhas.length){
      linhas=todosGrupo.slice(0,6);
    }

    if (!linhas.length){
      return {titulo:'Comparativo de produção', badge:fn||'Equipe', texto:'Não encontrei execuções registradas'+(fn?' na função '+fn:'')+(m?' em '+nomeMes(m):'')+'.', html:'<div class="empty">Verifique se a Produção por Etapa / Tri7 desse período foi importada.</div>'};
    }

    var mxDocs=Math.max(1,Math.max.apply(null,linhas.map(function(l){ return l.docs; })));
    var mxTaxa=Math.max(5,Math.max.apply(null,linhas.map(function(l){ return l.taxa||0; })));
    var medGrupoDocs=mediana(todosGrupo.map(function(x){ return x.docs; }));
    var somaGDocs=todosGrupo.reduce(function(s,x){ return s+x.docs; },0), somaGInc=todosGrupo.reduce(function(s,x){ return s+x.inc; },0);
    var taxaGrupo=somaGDocs?(somaGInc/somaGDocs*100):null;

    var rowsHTML=linhas.map(function(l){
      var wD=l.docs?Math.max(4,l.docs/mxDocs*100):0;
      var wT=l.taxa!=null?Math.max(l.taxa>0?4:0,l.taxa/mxTaxa*100):0;
      var pouco=l.docs>0&&l.docs<(typeof MIN_PROD!=='undefined'?MIN_PROD:30);
      var mixLine='';
      if (l.taxaEspMix!=null){
        var dvTxt=l.desvioMix!=null?((l.desvioMix>0?'+':'−')+numBR(Math.abs(l.desvioMix),1)+' p.p.'):'';
        mixLine='<div class="perg-mix-s">Esperado pelo mix: <b>'+numBR(l.taxaEspMix,1)+'%</b>'+(dvTxt?' (desvio '+dvTxt+')':'')+(l.pctComplex!=null?' · '+Math.round(l.pctComplex)+'% atos mais complexos':'')+(l.pzMed!=null?' · mediana etapa '+f1(l.pzMed)+' d.u.':'')+'</div>';
      }
      return '<div class="perg-cmp-row'+(l.destaque?' is-hi':'')+'">'+
        '<div class="perg-cmp-nm"><b>'+esc(l.nome)+'</b>'+(pouco?' <span class="pill warn">amostra pequena (&lt;30)</span>':'')+'</div>'+
        '<div class="perg-cmp-bars">'+
          '<div class="perg-bar-item"><span>Produção</span><div class="hb-t"><i style="width:'+wD.toFixed(1)+'%;background:var(--serie)"></i></div><b class="num">'+l.docs.toLocaleString('pt-BR')+' docs <small class="mut">('+l.execs+' exec.)</small></b></div>'+
          '<div class="perg-bar-item"><span>Taxa de erro</span><div class="hb-t"><i style="width:'+wT.toFixed(1)+'%;background:'+(l.desvioMix!=null?(l.desvioMix>2?'var(--crit)':'var(--brand-fill)'):(l.taxa!=null&&taxaGrupo!=null&&l.taxa>taxaGrupo*1.3?'var(--crit)':'var(--brand-fill)'))+'"></i></div><b class="num">'+(l.taxa!=null?pct(l.taxa):'—')+' <small class="mut">('+l.inc+' inc.)</small></b></div>'+
        '</div>'+mixLine+
      '</div>';
    }).join('');

    var zerados=linhas.filter(function(l){ return l.destaque&&l.docs===0; });
    var avisoZero=zerados.length?'<p class="hint" style="margin:4px 0 0">'+esc(zerados.map(function(z){ return z.nome; }).join(', '))+' sem execuções'+(fn?' em '+esc(fn):'')+(m?' em '+esc(nomeMes(m)):'')+'. Troque o Período do topo para "Todos os meses" para ampliar a amostra.</p>':'';

    // Gráfico SVG comparativo (produção × colegas)
    var W=640, lh=30, pl=148, pr=78, pt=10, pb=10, H=pt+pb+linhas.length*lh;
    var svgCmp='<svg class="vz-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Comparativo de produção">';
    linhas.forEach(function(l,i){
      var cy=pt+i*lh+lh/2, wBar=l.docs?Math.max(4,(W-pl-pr)*(l.docs/mxDocs)):0;
      var nm=l.nome.length>18?l.nome.slice(0,17)+'…':l.nome;
      svgCmp+='<text x="'+(pl-8)+'" y="'+(cy+4)+'" text-anchor="end" font-size="11.5" font-weight="'+(l.destaque?'700':'500')+'" style="fill:'+(l.destaque?'var(--ink)':'var(--ink-2)')+'">'+esc(nm)+'</text>'+
        '<rect x="'+pl+'" y="'+(cy-8)+'" width="'+(W-pl-pr)+'" height="16" rx="8" fill="var(--surface-2)"/>'+
        '<rect x="'+pl+'" y="'+(cy-8)+'" width="'+wBar.toFixed(1)+'" height="16" rx="8" fill="'+(l.destaque?'var(--brand-fill)':'var(--serie)')+'" opacity="'+(l.destaque?'1':'0.68')+'"/>'+
        '<text x="'+(W-4)+'" y="'+(cy+4)+'" text-anchor="end" font-size="11.5" font-weight="700" style="fill:var(--ink)">'+l.docs+' · '+(l.taxa!=null?pct(l.taxa):'—')+'</text>';
    });
    svgCmp+='</svg>';

    var resumoTxt=linhas.slice(0,3).map(function(l){
      return l.nome.split(' ')[0]+': '+l.docs+' docs ('+(l.taxa!=null?pct(l.taxa)+' erro':'sem base')+')';
    }).join(' · ');
    if (medGrupoDocs!=null && taxaGrupo!=null) resumoTxt+=' · Referência'+(fn?' em '+fn:'')+': mediana '+Math.round(medGrupoDocs)+' docs e taxa '+pct(taxaGrupo)+'.';

    var mapaAnon={}, itensAnon=linhas.map(function(l, idx){
      var cod='PESSOA_'+(idx+1);
      mapaAnon[cod]=l.nome;
      return {
        pessoa:cod,
        docs:l.docs,
        execucoes:l.execs,
        inconformidades:l.inc,
        taxa_bruta_pct:l.taxa!=null?Math.round(l.taxa*10)/10:null,
        taxa_esperada_pelo_mix_pct:l.taxaEspMix!=null?Math.round(l.taxaEspMix*10)/10:null,
        desvio_ajustado_pp:l.desvioMix!=null?Math.round(l.desvioMix*10)/10:null,
        pct_atos_complexos:l.pctComplex!=null?Math.round(l.pctComplex):null,
        mediana_etapa_du:l.pzMed!=null?Math.round(l.pzMed*10)/10:null,
        amostra_pequena:l.docs>0&&l.docs<(typeof MIN_PROD!=='undefined'?MIN_PROD:30),
        principais_naturezas:l.topNats||[]
      };
    });

    return {
      titulo:(fn?fn+' · ':'')+'Produção × taxa de erro ('+(m?nomeMes(m):'período selecionado')+')',
      badge:fn||'Equipe',
      texto:resumoTxt,
      html:'<div class="perg-chart">'+svgCmp+'</div><div class="perg-cmp">'+rowsHTML+'</div>'+avisoZero,
      contextoAnalise:{
        tipo:'comparar_pessoas',
        funcao:fn||'todas',
        periodo:m?nomeMes(m):'período selecionado',
        referencia_grupo:{mediana_docs:medGrupoDocs!=null?Math.round(medGrupoDocs):null, taxa_erro_pct:taxaGrupo!=null?Math.round(taxaGrupo*10)/10:null, total_pessoas:todosGrupo.length},
        itens:itensAnon
      },
      _mapaNomes:mapaAnon
    };
  }

  // ——— Motor Dinâmico Universal sobre PN_FONTES ———
  function pergFmtValor(v, un){
    if (v==null||isNaN(v)) return '—';
    if (un==='%') return numBR(v,1)+'%';
    if (un==='d.u.') return numBR(v,1)+' d.u.';
    if (un==='min') return numBR(v,2)+' min';
    if (un==='h') return numBR(v,1)+' h';
    return Math.round(v).toLocaleString('pt-BR');
  }

  function pergBarrasVertSVG(itens, un){
    var W=640, H=200, pl=42, pr=14, pt=24, pb=30, n=itens.length;
    var mx=Math.max(1,Math.max.apply(null,itens.map(function(x){ return x.v||0; })));
    var iPeak=0; itens.forEach(function(x,i){ if (x.v>itens[iPeak].v) iPeak=i; });
    var bw=Math.min(48,Math.max(14,(W-pl-pr)/Math.max(1,n)*0.62));
    var y=function(v){ return pt+(H-pt-pb)*(1-v/mx); };
    var svg='<svg class="vz-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Gráfico dinâmico">';
    [0,mx/2,mx].forEach(function(t){
      svg+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+y(t).toFixed(1)+'" y2="'+y(t).toFixed(1)+'" stroke="var(--line)"/>'+
        '<text x="'+(pl-6)+'" y="'+(y(t)+3.5).toFixed(1)+'" text-anchor="end" font-size="11" style="fill:var(--ink-3)">'+numBR(t,un==='%'||mx<10?1:0)+(un==='%'?'%':'')+'</text>';
    });
    itens.forEach(function(it,i){
      var cx=pl+(W-pl-pr)*(i+0.5)/n, x0=cx-bw/2, hh=Math.max(2,y(0)-y(it.v)), pk=i===iPeak;
      var lbl=it.nome.length>11?it.nome.slice(0,10)+'…':it.nome;
      svg+='<rect x="'+x0.toFixed(1)+'" y="'+y(it.v).toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+hh.toFixed(1)+'" rx="6" style="fill:'+(pk?'var(--brand-fill)':'var(--serie)')+';opacity:'+(pk?'1':'0.68')+'" data-tip="'+esc('<b>'+esc(it.nome)+'</b><br>'+pergFmtValor(it.v,un)+(it.extra?'<br>'+it.extra:''))+'"/>'+
        '<text x="'+cx.toFixed(1)+'" y="'+(y(it.v)-6).toFixed(1)+'" text-anchor="middle" font-size="11" font-weight="'+(pk?'700':'600')+'" style="fill:'+(pk?'var(--brand-fill)':'var(--ink-2)')+'">'+pergFmtValor(it.v,un)+'</text>'+
        '<text x="'+cx.toFixed(1)+'" y="'+(H-8)+'" text-anchor="middle" font-size="11" style="fill:'+(pk?'var(--ink);font-weight:700':'var(--ink-3)')+'">'+esc(lbl)+'</text>';
    });
    return svg+'</svg>';
  }

  function pergExecDinamico(spec){
    if (typeof PN_FONTES==='undefined'||typeof pnCampo!=='function'){
      return {titulo:spec.titulo||'Consulta dinâmica', badge:'Indisponível', texto:'Catálogo de fontes não carregado.', html:''};
    }
    var fid=spec.fonte||'atos', F=PN_FONTES[fid];
    if (!F) return {titulo:spec.titulo||'Consulta', badge:'Fonte inválida', texto:'Fonte desconhecida: '+fid, html:''};
    var L=F.linhas().slice();
    var m=spec.mes;
    if (!m && spec.agrupar!=='mes' && state.periodo&&state.periodo!=='todos') m=state.periodo;
    if (m && m!=='todos'){
      var cmMes=pnCampo(fid,'mes');
      if (cmMes) L=L.filter(function(r){ return cmMes.get(r)===m; });
    }
    var filtros=(spec.filtros||[]).slice();
    if (fid==='cert'&&spec.campoMed==='noPrazo'&&!filtros.some(function(f){ return f.campo==='intim'; })){
      filtros.push({campo:'intim', op:'igual', val:'Não'});
    }
    filtros.forEach(function(f){
      var cm=pnCampo(fid,f.campo); if (!cm) return;
      var qv=pergNorm(f.val), op=f.op||'contem';
      L=L.filter(function(r){
        var v=cm.get(r); if (v==null) return false;
        var nv=pergNorm(v);
        if (op==='igual') return nv===qv;
        if (op==='diferente') return nv!==qv;
        if (op==='maior') return Number(v)>Number(f.val);
        if (op==='menor') return Number(v)<Number(f.val);
        return nv.indexOf(qv)>=0;
      });
    });

    if (!L.length){
      return {titulo:spec.titulo||F.nome, badge:m&&m!=='todos'?nomeMes(m):'Sem registros', texto:'Nenhum registro encontrado para esse recorte na base '+F.nome+'.', html:'<div class="empty">Tente ampliar o Período do topo ou remover filtros.</div>'};
    }

    var agId=spec.agrupar||null, cmAg=agId?pnCampo(fid,agId):null;
    var gruposMap={};
    L.forEach(function(r){
      var k=cmAg?cmAg.get(r):'Total';
      if (k==null||k==='') return;
      k=String(k);
      (gruposMap[k]=gruposMap[k]||[]).push(r);
    });

    var med=spec.medida||'qtd', cmMed=spec.campoMed?pnCampo(fid,spec.campoMed):null;
    var un=med==='pct'?'%':(med==='qtd'?'':(cmMed?cmMed.un:''));
    var valPct=pergNorm(spec.valPct||'Sim');

    var grupos=Object.keys(gruposMap).map(function(k){
      var arr=gruposMap[k], v=null, extra=arr.length+' registros';
      if (med==='qtd'){ v=arr.length; }
      else if (med==='pct'&&cmMed){
        var valid=arr.filter(function(x){ return cmMed.get(x)!=null; });
        var hits=valid.filter(function(x){ return pergNorm(cmMed.get(x))===valPct; }).length;
        v=valid.length?hits/valid.length*100:null;
        extra=hits+' de '+valid.length+' ('+arr.length+' no recorte)';
      } else if (cmMed){
        var nums=arr.map(function(x){ return cmMed.get(x); }).filter(function(x){ return x!=null&&!isNaN(x); });
        if (nums.length){
          var st=est(nums);
          v=med==='media'?st.media:med==='p90'?st.p90:med==='soma'?nums.reduce(function(a,b){ return a+b; },0):st.mediana;
          extra=nums.length+' casos · média '+pergFmtValor(st.media,un)+' · P90 '+pergFmtValor(st.p90,un);
        }
      }
      return {nome:k, n:arr.length, v:v, extra:extra, cor:'var(--serie)'};
    }).filter(function(g){ return g.v!=null&&!isNaN(g.v); });

    if (!grupos.length){
      return {titulo:spec.titulo||F.nome, badge:'Sem medida', texto:'Os registros encontrados não possuem valores válidos para a métrica solicitada.', html:''};
    }

    var DOW_ORD=['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'];
    if (agId==='dow') grupos.sort(function(a,b){ return (DOW_ORD.indexOf(a.nome)<0?99:DOW_ORD.indexOf(a.nome))-(DOW_ORD.indexOf(b.nome)<0?99:DOW_ORD.indexOf(b.nome)); });
    else if (agId==='mes') grupos.sort(function(a,b){ return a.nome<b.nome?-1:a.nome>b.nome?1:0; });
    else if (agId==='hora') grupos.sort(function(a,b){ return parseInt(a.nome,10)-parseInt(b.nome,10); });
    else grupos.sort(function(a,b){ return b.v-a.v; });

    var vis=grupos.slice(0,spec.limite||12);
    var pk=vis.slice().sort(function(a,b){ return b.v-a.v; })[0];
    var mn=vis.slice().sort(function(a,b){ return a.v-b.v; })[0];

    var kpisHtml=vis.length<=4?'<div class="perg-kpis">'+vis.map(function(g){
      return '<div class="perg-k"><span>'+esc(g.nome)+'</span><b class="num">'+esc(pergFmtValor(g.v,un))+' <small>('+g.n+')</small></b></div>';
    }).join('')+'</div>':'';

    var chartHtml='';
    if (agId==='mes' && vis.length>=2 && typeof graficoLinha==='function'){
      chartHtml='<div class="perg-chart">'+graficoLinha(vis.map(function(g){ return g.nome; }), vis.map(function(g){ return g.v; }), {titulo:spec.titulo||F.nome, un:un, zero:med==='qtd'})+'</div>';
    } else if (spec.grafico==='rosca'&&med==='qtd'&&vis.length<=6&&typeof gRosca==='function'){
      var CORES_D=['var(--serie)','var(--brand-fill)','var(--c2)','var(--c3)','var(--c4)','var(--c5)'];
      chartHtml=gRosca(vis.map(function(g,i){ return {nome:g.nome, v:g.v, cor:CORES_D[i%CORES_D.length]}; }),{titulo:spec.titulo||F.nome});
    } else if (agId==='dow'||agId==='hora'||vis.length<=8){
      chartHtml='<div class="perg-chart">'+pergBarrasVertSVG(vis,un)+'</div>';
    } else if (typeof gBarrasH==='function'){
      vis.forEach(function(g,i){ g.cor=i===0?'var(--brand-fill)':'var(--serie)'; });
      chartHtml=gBarrasH(vis,{un:un});
    }

    var textoOut='Base: '+L.length.toLocaleString('pt-BR')+' registros ('+F.nome+'). '+(vis.length>1?'Maior valor em '+pk.nome+': '+pergFmtValor(pk.v,un)+' ('+pk.n+' casos)'+(mn&&mn!==pk?' · Menor: '+mn.nome+' ('+pergFmtValor(mn.v,un)+')':''):pk.nome+': '+pergFmtValor(pk.v,un))+'.';
    if (vis.some(function(g){ return g.n<10; })) textoOut+=' Grupos com menos de 10 casos devem ser lidos com cautela.';

    return {
      titulo:spec.titulo||F.nome,
      badge:(m&&m!=='todos'?nomeMes(m):'Período')+' · '+L.length+' reg.',
      texto:textoOut,
      html:kpisHtml+chartHtml,
      contextoAnalise:{
        tipo:'dinamico',
        titulo:spec.titulo||F.nome,
        periodo:m&&m!=='todos'?nomeMes(m):'período selecionado',
        base_total:L.length,
        unidade:un,
        itens:vis.slice(0,10).map(function(g){ return {grupo:g.nome, valor:Math.round(g.v*100)/100, n:g.n, amostra_pequena:g.n<10}; })
      }
    };
  }

  function pergExecRankingErros(spec){
    var m=spec.mes||(state.periodo!=='todos'?state.periodo:null);
    var recs=(typeof incTodos==='function'?incTodos():[]).filter(function(r){
      return (!m||String(r.d||'').slice(0,7)===m) && (typeof atrAtual==='function'&&atrAtual()==='RI'?r.t==='RI':true);
    });
    if (!recs.length) return {titulo:'Inconformidades', badge:m?nomeMes(m):'Período', texto:'Nenhuma inconformidade registrada nesse recorte.', html:'<div class="empty">Sem ocorrências.</div>'};
    var por={}; recs.forEach(function(r){ var c=catDe(r); por[c]=(por[c]||0)+1; });
    var top=Object.keys(por).sort(function(a,b){ return por[b]-por[a]; }).slice(0,8).map(function(k){ return {nome:k, v:por[k], cor:'var(--brand-fill)'}; });
    return {
      titulo:'Principais causas de inconformidade · '+(m?nomeMes(m):'período'),
      badge:recs.length+' ocorrências',
      texto:'Principal causa: '+top[0].nome+' ('+top[0].v+' de '+recs.length+', '+pct(top[0].v/recs.length*100)+').',
      html:typeof gBarrasH==='function'?gBarrasH(top,{un:''}):'',
      contextoAnalise:{tipo:'ranking_erros', titulo:'Principais causas de inconformidade', periodo:m?nomeMes(m):'período', base_total:recs.length, itens:top.map(function(x){ return {grupo:x.nome, valor:x.v, pct:Math.round(x.v/recs.length*1000)/10}; })}
    };
  }

  function pergExecRankingNaturezas(spec){
    var m=spec.mes||(state.periodo!=='todos'?state.periodo:null);
    var atos=m?(state.docs[m]?atosDoMes(m):[]):todosAtos();
    if (!atos.length) return {titulo:'Naturezas', badge:m?nomeMes(m):'Período', texto:'Sem atos do RI nesse recorte.', html:'<div class="empty">Sem dados.</div>'};
    var L=(typeof porNatureza==='function'?porNatureza(atos):[]).filter(function(x){ return x.n>=5&&x.medB!=null; }).sort(function(a,b){ return b.medB-a.medB; }).slice(0,8);
    var itens=L.map(function(x){ return {nome:x.nat, v:x.medB, cor:x.medB>20?'var(--crit)':'var(--serie)', extra:x.n+' registrados · volume total '+x.total}; });
    return {
      titulo:'Naturezas com maior mediana de prazo · '+(m?nomeMes(m):'período'),
      badge:'Top '+itens.length,
      texto:itens.length?('Maior mediana: '+itens[0].nome+' ('+f1(itens[0].v)+' d.u.).'):'Poucos atos por natureza para ranquear.',
      html:typeof gBarrasH==='function'?gBarrasH(itens,{un:'d.u.'}):'',
      contextoAnalise:{tipo:'ranking_naturezas', titulo:'Prazos por natureza', periodo:m?nomeMes(m):'período', unidade:'d.u.', itens:L.map(function(x){ return {grupo:x.nat, valor:Math.round(x.medB*10)/10, n:x.n}; })}
    };
  }

  function pergExecBalcaoCentral(spec){
    var m=spec.mes||(state.periodo!=='todos'?state.periodo:null);
    var atos=m?(state.docs[m]?atosDoMes(m):[]):todosAtos();
    if (!atos.length) return {titulo:'Balcão × Central', badge:'RI', texto:'Sem atos do RI nesse recorte.', html:'<div class="empty">Sem dados.</div>'};
    var bal=atos.filter(function(a){ return origemAto(a)==='balcao'; }), cen=atos.filter(function(a){ return origemAto(a)==='central'; });
    var rb=resumo(bal), rc=resumo(cen);
    var rosca=typeof gRosca==='function'?gRosca([
      {nome:'Balcão', v:bal.length, cor:'var(--serie)'},
      {nome:'Central (ONR)', v:cen.length, cor:'var(--brand-fill)'}
    ],{titulo:'Origem dos protocolos'}):'';
    return {
      titulo:'Balcão × Central (ONR) · '+(m?nomeMes(m):'período'),
      badge:atos.length+' atos',
      texto:'Balcão: '+bal.length+' atos ('+pct(bal.length/atos.length*100)+', mediana '+f1(rb.medB)+' d.u.). Central ONR: '+cen.length+' atos ('+pct(cen.length/atos.length*100)+', mediana '+f1(rc.medB)+' d.u.).',
      html:rosca,
      contextoAnalise:{tipo:'balcao_central', titulo:'Balcão x Central (ONR)', periodo:m?nomeMes(m):'período', itens:[{grupo:'Balcão', n:bal.length, mediana_du:rb.medB!=null?Math.round(rb.medB*10)/10:null},{grupo:'Central (ONR)', n:cen.length, mediana_du:rc.medB!=null?Math.round(rc.medB*10)/10:null}]}
    };
  }

  function pergExecSenhas(spec){
    var m=spec.mes||(state.periodo!=='todos'?state.periodo:null);
    var L=typeof senhasLista==='function'?senhasLista(m||'todos'):[];
    if (!L.length) return {titulo:'Atendimento (senhas)', badge:'Sem dados', texto:'Sem senhas importadas para esse período.', html:'<div class="empty">Importe a Consulta de senhas.</div>'};
    var R=senhasResumo(L), porF={};
    L.forEach(function(s){ if (s.c!=null&&s.e!=null){ var f=porF[s.fila]=porF[s.fila]||{n:0,s:0}; f.n++; f.s+=s.e; } });
    var itens=Object.keys(porF).map(function(f){ return {nome:f, v:porF[f].s/porF[f].n/60, cor:'var(--c2)', extra:porF[f].n+' senhas'}; }).sort(function(a,b){ return b.v-a.v; }).slice(0,8);
    return {
      titulo:'Espera média por fila · '+(m?nomeMes(m):'período'),
      badge:R.na+' senhas',
      texto:'Espera média geral: '+numBR(R.med/60,2)+' min ('+R.na+' senhas chamadas · P90 '+fmtMS(R.p90)+').',
      html:typeof gBarrasH==='function'?gBarrasH(itens,{un:'min'}):'',
      contextoAnalise:{tipo:'senhas_ritmo', titulo:'Espera média por fila', periodo:m?nomeMes(m):'período', unidade:'min', media_geral_min:Math.round(R.med/60*100)/100, itens:itens.map(function(x){ return {grupo:x.nome, valor:Math.round(x.v*100)/100}; })}
    };
  }

  function pergExecEvolucao(spec){
    var k=spec.kpi||'k1';
    if (k==='canc'){
      var ms=pergListaMeses().slice(-12);
      var vals=ms.map(function(mm){
        var r=state.docs[mm]?resumo(atosDoMes(mm)):null, x=typeof cancSoTri7Mes==='function'?cancSoTri7Mes(mm).length:0;
        return r&&(r.total+x)?(r.N+x)/(r.total+x)*100:null;
      });
      var ult=vals.filter(function(v){ return v!=null; });
      return {
        titulo:'Taxa de cancelamento mês a mês',
        badge:'KPI-02 Comp.',
        texto:ult.length?'Último mês: '+pct(ult[ult.length-1])+'.':'Sem série disponível.',
        html:typeof graficoLinha==='function'?graficoLinha(ms,vals,{titulo:'Cancelamento',un:'%',menor:true,zero:true}):'',
        contextoAnalise:{tipo:'evolucao_kpi', titulo:'Taxa de cancelamento mês a mês', unidade:'%', itens:ms.map(function(mm,i){ return vals[i]!=null?{grupo:nomeMes(mm), valor:Math.round(vals[i]*10)/10}:null; }).filter(Boolean)}
      };
    }
    if (typeof svSerieHero==='function'&&typeof svHeroHTML==='function'){
      var sr=svSerieHero(k,'meses'), u=sr.vals.filter(function(v){ return v!=null; });
      return {
        titulo:sr.titulo,
        badge:'12 meses',
        texto:u.length?'Último valor fechado/atual: '+fmtG(u[u.length-1],sr.un)+'.':'Sem dados.',
        html:typeof graficoLinha==='function'?graficoLinha(sr.keys,sr.vals,{titulo:sr.titulo,un:sr.un,meta:sr.meta,menor:sr.menor,zero:sr.zero}):'',
        contextoAnalise:{tipo:'evolucao_kpi', titulo:sr.titulo, unidade:sr.un, meta:sr.meta, itens:sr.keys.map(function(mm,i){ return sr.vals[i]!=null?{grupo:nomeMes(mm), valor:Math.round(sr.vals[i]*100)/100}:null; }).filter(Boolean)}
      };
    }
    return {titulo:'Evolução', badge:'Série', texto:'Selecione uma métrica na Sala Visual.', html:''};
  }

  // ——— Gerador de Feedback (anonimizado no Gemini ou fallback local) ———
  function pergDadosFeedback(nomePessoa, mes){
    var k=typeof chavePessoa==='function'?chavePessoa(nomePessoa):pergNorm(nomePessoa);
    var kSem=pergNorm(nomePessoa);
    var d=null;
    if (typeof paFolhaDados==='function'){
      try{ d=paFolhaDados(k); }catch(e){}
    }
    var D=typeof relDados==='function'?relDados():{pessoas:{},P:{},I:{}};
    var pKey=null;
    Object.keys(D.pessoas||{}).some(function(kk){
      if (kk===kSem||kk.indexOf(kSem)>=0){ pKey=kk; return true; }
    });
    var nomeReal=d?d.nome:(pKey?D.pessoas[pKey]:nomePessoa);
    var p=pKey?D.P[pKey]:null, incList=(pKey&&D.I[pKey]&&D.I[pKey].recs)||[];
    var incInt=incList.filter(function(r){ return typeof grupoDe!=='function'||grupoDe(r)==='I'; });
    var docsTotal=d?d.docs:(p?p.docs:0);
    var fn=d?d.fn:'(função principal)';

    // Caso não tenha Desempenho Usuário carregado, busca volume nas execuções (eqExecs)
    if (!docsTotal && typeof eqExecs==='function'){
      var X=eqExecs().filter(function(x){ return (!mes||x.m===mes)&&(x.k===kSem||x.k.indexOf(kSem)>=0); });
      if (X.length){
        var ds={}, fns={}; X.forEach(function(x){ ds[x.c]=1; fns[x.fn]=(fns[x.fn]||0)+1; });
        docsTotal=Object.keys(ds).length;
        fn=Object.keys(fns).sort(function(a,b){ return fns[b]-fns[a]; })[0]||fn;
        if (!incInt.length && typeof incTodos==='function'){
          incInt=incTodos().filter(function(r){ return (typeof grupoDe!=='function'||grupoDe(r)==='I') && pergNorm(r.r)===kSem; });
        }
      }
    }

    var porErr={};
    incInt.forEach(function(r){ var c=catDe(r); porErr[c]=(porErr[c]||0)+1; });
    var topErros=Object.keys(porErr).sort(function(a,b){ return porErr[b]-porErr[a]; }).slice(0,4).map(function(c){ return {erro:c, qtd:porErr[c]}; });

    var resumoAnon={
      colaborador:'COLABORADOR',
      periodo:d?d.periodo:(typeof nomePeriodo==='function'?nomePeriodo():'período atual'),
      funcao_principal:fn,
      documentos:docsTotal,
      dias_ativos:d?d.da:null,
      dias_uteis:d?d.du:null,
      inconformidades_internas:d?d.inc:incInt.length,
      taxa_erro_pct:(d&&d.taxa!=null)?Math.round(d.taxa*1000)/10:(docsTotal?Math.round(incInt.length/docsTotal*1000)/10:null),
      taxa_funcao_pct:(d&&d.taxaFn!=null)?Math.round(d.taxaFn*1000)/10:(D.taxaEq!=null?Math.round(D.taxaEq*1000)/10:null),
      ritmo_vs_equipe:(d&&d.ritmo!=null)?Math.round(d.ritmo*100)/100:null,
      naturezas_criticas:(d&&d.nats?d.nats.filter(function(n){ return n.acima; }).map(function(n){ return n.nat+' ('+n.inc+'/'+n.docs+')'; }):[]),
      top_erros:topErros,
      funcoes_aptas:d?d.funcoesSabe:null,
      pops_aptos:d?d.aptos:null
    };

    return {nomeReal:nomeReal, kRel:pKey||kSem, resumo:resumoAnon};
  }

  function pergFeedbackLocal(res){
    var fortes=[], atencao=[], acoes=[];
    var first='Colaborador(a)';
    if (res.documentos>0){
      fortes.push('Entregou '+res.documentos.toLocaleString('pt-BR')+' documento(s) em '+res.funcao_principal+(res.dias_ativos?' ('+res.dias_ativos+' de '+(res.dias_uteis||'—')+' dias ativos)':'')+'.');
    }
    if (res.ritmo_vs_equipe!=null && res.ritmo_vs_equipe<=1.0){
      fortes.push('Ritmo de execução ágil frente à mediana da equipe ('+numBR(res.ritmo_vs_equipe,2)+'x).');
    }
    if (res.taxa_erro_pct!=null && (res.taxa_funcao_pct==null || res.taxa_erro_pct<=res.taxa_funcao_pct)){
      fortes.push('Qualidade dentro da referência da função: taxa de '+numBR(res.taxa_erro_pct,1)+'% ('+res.inconformidades_internas+' ocorrência(s))'+(res.taxa_funcao_pct!=null?' vs '+numBR(res.taxa_funcao_pct,1)+'% da referência':'')+'.');
    }
    if (res.funcoes_aptas && res.funcoes_aptas>=3) fortes.push('Polivalência confirmada com atuação consistente em '+res.funcoes_aptas+' funções.');
    if (!fortes.length) fortes.push('Atuação regular nas demandas do período; manter consistência nos registros.');

    if (res.taxa_erro_pct!=null && res.taxa_funcao_pct!=null && res.taxa_erro_pct>res.taxa_funcao_pct && res.documentos>=30){
      atencao.push('Taxa de inconformidade interna em '+numBR(res.taxa_erro_pct,1)+'% ('+res.inconformidades_internas+' em '+res.documentos+' docs), acima da referência de '+numBR(res.taxa_funcao_pct,1)+'%.');
    } else if (res.documentos>0 && res.documentos<30 && res.inconformidades_internas>0){
      atencao.push('Amostra reduzida no período ('+res.documentos+' docs com '+res.inconformidades_internas+' ocorrência(s)) — acompanhar tendência no próximo mês.');
    }
    if (res.top_erros && res.top_erros.length){
      atencao.push('Tipos de erro mais frequentes: '+res.top_erros.map(function(e){ return e.erro+' ('+e.qtd+')'; }).join(', ')+'.');
    }
    if (res.naturezas_criticas && res.naturezas_criticas.length){
      atencao.push('Atenção especial nas naturezas: '+res.naturezas_criticas.join('; ')+'.');
    }
    if (!atencao.length) atencao.push('Sem desvios relevantes de qualidade ou ritmo identificados nos dados do período.');

    if (res.top_erros && res.top_erros.length){
      acoes.push('Revisar o checklist específico para "'+res.top_erros[0].erro+'" antes da conclusão do ato no próximo bimestre.');
    }
    acoes.push('Acompanhar quinzenalmente os indicadores individuais na Ficha e alinhar eventuais dúvidas de qualificação antes da emissão de nota.');
    if (res.taxa_erro_pct!=null && res.taxa_funcao_pct!=null && res.taxa_erro_pct>res.taxa_funcao_pct){
      acoes.push('Meta de acompanhamento: convergir a taxa de inconformidade para ≤ '+numBR(res.taxa_funcao_pct,1)+'% com conferência dupla nos casos complexos.');
    }

    return {
      resumo_executivo:first+' atuou principalmente em '+res.funcao_principal+' no período '+res.periodo+'.',
      pontos_fortes:fortes.join('\n'),
      pontos_atencao:atencao.join('\n'),
      acoes_combinadas:acoes.join('\n')
    };
  }

  function pergFeedbackHTML(info, fb, origem){
    var r=info.resumo;
    state._pergUltFb={kRel:info.kRel, nomeReal:info.nomeReal, fb:fb};
    return '<div class="perg-kpis">'+
      '<div class="perg-k"><span>Função principal</span><b>'+esc(r.funcao_principal)+'</b></div>'+
      '<div class="perg-k"><span>Documentos</span><b class="num">'+r.documentos.toLocaleString('pt-BR')+'</b></div>'+
      '<div class="perg-k"><span>Inconformidade</span><b class="num">'+(r.taxa_erro_pct!=null?numBR(r.taxa_erro_pct,1)+'%':'—')+' <small>('+r.inconformidades_internas+' int.)</small></b></div>'+
      '<div class="perg-k"><span>Origem do texto</span><b>'+esc(origem)+'</b></div>'+
    '</div>'+
    '<div class="perg-fb-grid">'+
      '<div class="perg-fb-sec"><h4>Pontos fortes</h4><p>'+esc(fb.pontos_fortes).replace(/\n/g,'<br>')+'</p></div>'+
      '<div class="perg-fb-sec"><h4>Pontos de atenção</h4><p>'+esc(fb.pontos_atencao).replace(/\n/g,'<br>')+'</p></div>'+
      '<div class="perg-fb-sec"><h4>Ações combinadas</h4><p>'+esc(fb.acoes_combinadas).replace(/\n/g,'<br>')+'</p></div>'+
    '</div>'+
    '<div class="ctl" style="margin-top:10px">'+
      '<button type="button" class="btn sm" data-perg-copiar="1">Copiar feedback completo</button>'+
      '<button type="button" class="btn primary sm" data-perg-devolutiva="1">Aplicar na devolutiva da pessoa</button>'+
    '</div>';
  }

  function pergExecutarSpec(spec, mapa, origem){
    if (!spec) spec={tipo:'generico'};
    var tipo=spec.tipo||'generico';
    if (tipo==='feedback'){
      var nm=pergResolverPessoa(spec.pessoa||(spec.pessoas&&spec.pessoas[0]), mapa);
      if (!nm) return {titulo:'Feedback do colaborador', badge:origem, texto:'Não identifiquei o nome do colaborador na pergunta. Cite o nome completo ou o primeiro nome.', html:''};
      var info=pergDadosFeedback(nm, spec.mes);
      var fb=pergFeedbackLocal(info.resumo);
      return {titulo:'Sugestão de feedback · '+info.nomeReal, badge:origem, texto:fb.resumo_executivo, html:pergFeedbackHTML(info, fb, origem), _fbInfo:info};
    }
    var out=null;
    if (tipo==='dinamico') out=pergExecDinamico(spec);
    else if (tipo==='volume_mes') out=pergExecVolumeMes(spec);
    else if (tipo==='comparar_pessoas') out=pergExecCompararPessoas(spec, mapa);
    else if (tipo==='ranking_erros') out=pergExecRankingErros(spec);
    else if (tipo==='ranking_naturezas') out=pergExecRankingNaturezas(spec);
    else if (tipo==='balcao_central') out=pergExecBalcaoCentral(spec);
    else if (tipo==='senhas_ritmo') out=pergExecSenhas(spec);
    else if (tipo==='evolucao_kpi') out=pergExecEvolucao(spec);
    else out={
      titulo:spec.titulo||'Como perguntar ao painel',
      badge:origem,
      texto:spec.explicacao||'Posso responder sobre volume de títulos no mês, comparação entre colaboradores numa função (produção + taxa de erro), principais erros, prazos por natureza, balcão × central, senhas ou montar o feedback completo de alguém.',
      html:''
    };
    out.badge=origem+(out.badge?' · '+out.badge:'');
    return out;
  }

  function pergExecutar(texto){
    var q=String(texto||'').trim(); if (!q) return;
    var anon=pergAnonimizar(q);
    state.perg={q:q, carregando:true, res:null};
    if (typeof renderSalaVisual==='function') renderSalaVisual();

    var specLocal=pergInterpretarLocal(q, anon);
    function finalizar(resObj){
      state.perg={q:q, carregando:false, res:resObj};
      if (typeof renderSalaVisual==='function') renderSalaVisual();
    }

    var temNuvem=typeof window!=='undefined'&&window.nuvem&&typeof window.nuvem.chamarFuncao==='function';
    if (!temNuvem){
      return finalizar(pergExecutarSpec(specLocal, anon.mapa, 'Motor local'));
    }

    function comDiag(resObj, motivo){
      if (motivo) resObj.diag='Fallback local: '+motivo;
      return resObj;
    }

    // Se for feedback, tenta gerar o texto final via Gemini com apenas o resumo numérico anonimizado
    if (specLocal.tipo==='feedback'){
      var info=pergDadosFeedback(specLocal.pessoa, specLocal.mes);
      window.nuvem.chamarFuncao('pergunte-painel', {modo:'feedback', resumo:info.resumo}).then(function(r){
        if (r&&r.ok&&r.data&&r.data.pontos_fortes){
          finalizar({titulo:'Sugestão de feedback · '+info.nomeReal, badge:'IA · Gemini (anonimizado)', texto:r.data.resumo_executivo||'', html:pergFeedbackHTML(info, r.data, 'Gemini 0800 (LGPD)')});
        } else {
          var fbLoc=pergFeedbackLocal(info.resumo);
          finalizar(comDiag({titulo:'Sugestão de feedback · '+info.nomeReal, badge:'Motor local', texto:fbLoc.resumo_executivo, html:pergFeedbackHTML(info, fbLoc, 'Motor local')}, r&&r.error?r.error:'resposta sem texto'));
        }
      }).catch(function(err){
        var fbLoc2=pergFeedbackLocal(info.resumo);
        finalizar(comDiag({titulo:'Sugestão de feedback · '+info.nomeReal, badge:'Motor local', texto:fbLoc2.resumo_executivo, html:pergFeedbackHTML(info, fbLoc2, 'Motor local')}, err&&err.message?err.message:'sem conexão com a função'));
      });
      return;
    }

    // Para consultas e gráficos, pede interpretação ao Gemini (somente pergunta anonimizada + esquema) com fallback local
    window.nuvem.chamarFuncao('pergunte-painel', {
      modo:'consulta',
      pergunta:anon.textoAnon,
      funcoes:pergListaFuncoes().slice(0,25),
      meses:pergListaMeses(),
      periodoAtual:state.periodo||'todos'
    }).then(function(r){
      if (r&&r.ok&&r.data){
        var sp=r.data;
        if (sp.tipo==='feedback'){
          var nmFb=pergResolverPessoa((sp.pessoas&&sp.pessoas[0])||(anon.encontrados&&anon.encontrados[0]), anon.mapa);
          if (nmFb){
            var inf=pergDadosFeedback(nmFb, sp.mes);
            return window.nuvem.chamarFuncao('pergunte-painel',{modo:'feedback',resumo:inf.resumo}).then(function(rf){
              var fbR=(rf&&rf.ok&&rf.data&&rf.data.pontos_fortes)?rf.data:pergFeedbackLocal(inf.resumo);
              finalizar({titulo:'Sugestão de feedback · '+inf.nomeReal, badge:'IA · Gemini', texto:fbR.resumo_executivo||'', html:pergFeedbackHTML(inf, fbR, 'Gemini 0800 (LGPD)')});
            });
          }
        }
        var resIA=pergExecutarSpec(sp, anon.mapa, 'IA · Gemini');
        if (sp.explicacao) resIA.texto=pergRestaurar(sp.explicacao, anon.mapa)+(resIA.texto?' — '+resIA.texto:'');
        finalizar(resIA);
      } else {
        finalizar(comDiag(pergExecutarSpec(specLocal, anon.mapa, 'Motor local'), r&&r.error?r.error:'retorno inválido'));
      }
    }).catch(function(err){
      finalizar(comDiag(pergExecutarSpec(specLocal, anon.mapa, 'Motor local'), err&&err.message?err.message:'sem conexão com a função'));
    });
  }

  function pergAnaliseLocal(ctx, mapaNomes){
    var leit='', aten='', prox='';
    if (!ctx) return {leitura_justa:'Sem dados suficientes para análise.', pontos_atencao:'', proximo_passo:''};
    if (ctx.tipo==='comparar_pessoas' && ctx.itens && ctx.itens.length){
      var val=ctx.itens.filter(function(x){ return x.docs>0; });
      var porMix=val.slice().sort(function(a,b){ return (a.desvio_ajustado_pp!=null?a.desvio_ajustado_pp:99)-(b.desvio_ajustado_pp!=null?b.desvio_ajustado_pp:99); });
      var maisComp=val.slice().sort(function(a,b){ return (b.pct_atos_complexos||0)-(a.pct_atos_complexos||0); })[0];
      if (porMix.length){
        var best=porMix[0];
        leit=best.pessoa+' apresentou o melhor equilíbrio ajustado pela complexidade'+(best.desvio_ajustado_pp!=null?' (desvio '+(best.desvio_ajustado_pp>0?'+':'−')+numBR(Math.abs(best.desvio_ajustado_pp),1)+' p.p. frente ao esperado pelo mix de naturezas)':'')+'.';
        if (maisComp && maisComp.pct_atos_complexos!=null && maisComp.pct_atos_complexos>0){
          leit+=' '+maisComp.pessoa+' concentrou a maior parcela de atos mais complexos ('+maisComp.pct_atos_complexos+'%).';
        }
      } else {
        leit='Não há volume suficiente no recorte para comparação ajustada.';
      }
      var desvios=val.filter(function(x){ return !x.amostra_pequena && x.desvio_ajustado_pp!=null && x.desvio_ajustado_pp>2; });
      var peq=val.filter(function(x){ return x.amostra_pequena; });
      var pts=[];
      if (desvios.length) pts.push('Acima do esperado mesmo após ajustar pelo mix: '+desvios.map(function(x){ return x.pessoa+' (+'+numBR(x.desvio_ajustado_pp,1)+' p.p. em '+x.docs+' docs)'; }).join('; ')+'.');
      if (peq.length) pts.push('Amostra pequena (<30 atos — não tirar conclusão definitiva): '+peq.map(function(x){ return x.pessoa+' ('+x.docs+' docs)'; }).join(', ')+'.');
      aten=pts.length?pts.join(' '):'Nenhum colaborador com desvio relevante acima do esperado pelo mix de naturezas neste recorte.';
      prox=desvios.length?'Revisar junto às pessoas com desvio positivo quais naturezas/etapas concentraram os erros antes de fechar o feedback.':'Manter o acompanhamento mensal pelo mix de naturezas e ampliar a amostra para quem está abaixo de 30 atos.';
    } else if (ctx.itens && ctx.itens.length){
      var ord=ctx.itens.slice().sort(function(a,b){ return (b.valor!=null?b.valor:b.n||0)-(a.valor!=null?a.valor:a.n||0); });
      var top=ord[0], bot=ord[ord.length-1];
      leit='Destaque no recorte "'+(ctx.titulo||'Análise')+'": '+top.grupo+' lidera com '+(top.valor!=null?top.valor+(ctx.unidade?' '+ctx.unidade:''):top.n)+' ('+(top.n!=null?top.n+' casos':'')+').';
      if (bot&&bot!==top) leit+=' Menor patamar em '+bot.grupo+'.';
      aten=ctx.itens.some(function(x){ return x.amostra_pequena; })?'Há grupos com menos de 10 casos — avalie junto com outros meses antes de mudar o fluxo.':'Compare se a variação observada se repete em pelo menos 2 meses seguidos antes de abrir ação corretiva.';
      prox='Clique nos períodos anteriores ou filtre a base específica para confirmar se o padrão é pontual ou recorrente.';
    }
    return {
      leitura_justa:pergRestaurar(leit,mapaNomes),
      pontos_atencao:pergRestaurar(aten,mapaNomes),
      proximo_passo:pergRestaurar(prox,mapaNomes)
    };
  }

  function pergAnaliseHTML(an, badge, diag){
    if (!an) return '';
    return '<div class="perg-an-box">'+
      '<div class="perg-an-h"><b>Análise Executiva Justa</b> <span class="pill mute"'+(diag?' title="'+esc(diag)+'"':'')+'>'+esc(badge||'Motor local')+'</span></div>'+
      '<div class="perg-an-grid">'+
        '<div class="perg-an-sec"><h4>Leitura justa (complexidade / mix)</h4><p>'+esc(an.leitura_justa||'')+'</p></div>'+
        '<div class="perg-an-sec"><h4>Pontos de atenção reais</h4><p>'+esc(an.pontos_atencao||'')+'</p></div>'+
        '<div class="perg-an-sec"><h4>Próximo passo sugerido</h4><p>'+esc(an.proximo_passo||'')+'</p></div>'+
      '</div>'+
    '</div>';
  }

  function pergGerarAnalise(){
    var st=state.perg; if (!st||!st.res||!st.res.contextoAnalise) return;
    var res=st.res;
    res.analisando=true;
    if (typeof renderSalaVisual==='function') renderSalaVisual();
    function concluir(an, badge, diag){
      res.analisando=false;
      res.analise=an;
      res.analiseBadge=badge;
      res.analiseDiag=diag||null;
      if (typeof renderSalaVisual==='function') renderSalaVisual();
    }
    var temNuvem=typeof window!=='undefined'&&window.nuvem&&typeof window.nuvem.chamarFuncao==='function';
    if (!temNuvem){
      return concluir(pergAnaliseLocal(res.contextoAnalise, res._mapaNomes), 'Motor local');
    }
    window.nuvem.chamarFuncao('pergunte-painel', {modo:'analise', contexto:res.contextoAnalise}).then(function(r){
      if (r&&r.ok&&r.data&&r.data.leitura_justa){
        var d=r.data, mp=res._mapaNomes;
        concluir({
          leitura_justa:pergRestaurar(d.leitura_justa, mp),
          pontos_atencao:pergRestaurar(d.pontos_atencao||'', mp),
          proximo_passo:pergRestaurar(d.proximo_passo||'', mp)
        }, 'IA · Gemini (LGPD)');
      } else {
        concluir(pergAnaliseLocal(res.contextoAnalise, res._mapaNomes), 'Motor local', r&&r.error?('Fallback: '+r.error):'Fallback: sem retorno');
      }
    }).catch(function(err){
      concluir(pergAnaliseLocal(res.contextoAnalise, res._mapaNomes), 'Motor local', 'Fallback: '+(err&&err.message?err.message:'sem conexão'));
    });
  }

  function pergBarraHTML(){
    var st=state.perg||{}, res=st.res;
    var ms=pergListaMeses(), mUlt=ms.length?nomeMes(ms[ms.length-1]):'nov/26';
    var chips=[
      'Quantos títulos finalizados em '+mUlt+'?',
      'Qual dia da semana entram mais protocolos no RI?',
      'Compara contratos no balcão com o ONR',
      'Certidões no prazo no balcão vs central'
    ].map(function(c){
      return '<button type="button" class="perg-chip" data-perg-ex="'+esc(c)+'">'+esc(c)+'</button>';
    }).join('');

    var corpo='';
    if (st.carregando){
      corpo='<div class="perg-res"><div class="perg-res-h"><b>Consultando o painel…</b><span class="pill mute">LGPD: nomes anonimizados</span></div></div>';
    } else if (res){
      var btnAn='';
      if (res.contextoAnalise && !res.analise){
        btnAn='<div class="perg-an-cta"><button type="button" class="btn primary sm" data-perg-analise="1"'+(res.analisando?' disabled':'')+'>'+(res.analisando?'Analisando complexidade e desvios…':'✨ Gerar análise justa (IA)')+'</button></div>';
      }
      var boxAn=res.analise?pergAnaliseHTML(res.analise, res.analiseBadge, res.analiseDiag):'';
      corpo='<div class="perg-res" id="pergRes">'+
        '<div class="perg-res-h"><div><b>'+esc(res.titulo)+'</b> <span class="pill mute"'+(res.diag?' title="'+esc(res.diag)+'"':'')+'>'+esc(res.badge||'')+'</span></div><button type="button" class="btn sm" data-perg-fechar="1" aria-label="Fechar resposta">✕</button></div>'+
        (res.texto?'<p class="perg-res-t">'+esc(res.texto)+'</p>':'')+
        (res.html||'')+btnAn+boxAn+
      '</div>';
    }

    return '<section class="perg-box" aria-label="Pergunte ao painel">'+
      '<form class="perg-bar" id="pergForm">'+
        '<input type="search" id="pergIn" value="'+esc(st.q||'')+'" placeholder="Pergunte algo ou peça um gráfico (ex.: títulos de nov/26, comparar pessoas na Análise, faz o feedback de…)" aria-label="Pergunte ao painel">'+
        '<button type="submit" class="btn primary sm">Perguntar</button>'+
      '</form>'+
      '<div class="perg-chips">'+chips+'</div>'+
      corpo+
    '</section>';
  }

  document.addEventListener('submit',function(e){
    if (e.target&&e.target.id==='pergForm'){
      e.preventDefault();
      var inp=$('pergIn');
      if (inp) pergExecutar(inp.value);
    }
  });

  document.addEventListener('click',function(e){
    var t=e.target&&e.target.closest?e.target:null; if (!t) return;
    var ex=t.closest('[data-perg-ex]'); if (ex){ pergExecutar(ex.dataset.pergEx); return; }
    if (t.closest('[data-perg-analise]')){ pergGerarAnalise(); return; }
    if (t.closest('[data-perg-fechar]')){ state.perg=null; if (typeof renderSalaVisual==='function') renderSalaVisual(); return; }
    if (t.closest('[data-perg-copiar]')){
      var uf=state._pergUltFb; if (!uf) return;
      var txt='FEEDBACK — '+uf.nomeReal+'\n\nPONTOS FORTES:\n'+uf.fb.pontos_fortes+'\n\nPONTOS DE ATENÇÃO:\n'+uf.fb.pontos_atencao+'\n\nAÇÕES COMBINADAS:\n'+uf.fb.acoes_combinadas;
      if (typeof copiarTexto==='function') copiarTexto(txt, t);
      return;
    }
    if (t.closest('[data-perg-devolutiva]')){
      var uf2=state._pergUltFb; if (!uf2) return;
      state.relSel=uf2.kRel;
      var kf=typeof chaveFeedback==='function'?chaveFeedback(uf2.kRel):(uf2.kRel+'_'+state.periodo);
      var ob=state.feedback[kf]=Object.assign({},state.feedback[kf]||{});
      ob.fortes=uf2.fb.pontos_fortes;
      ob.atencao=uf2.fb.pontos_atencao;
      ob.acoes=uf2.fb.acoes_combinadas;
      if (typeof irAba==='function') irAba('rel');
      if (typeof toast==='function') toast('Feedback aplicado nos campos de '+uf2.nomeReal+'. Revise e clique em Salvar devolutiva.');
    }
  });
