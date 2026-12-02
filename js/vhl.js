/* Painel SGQ · CRCO — js/vhl.js (0.37.0: Meus painéis importa o JSON de um dashboard do VHL; 0.37.1: nome do painel = nome da aba, sem nome de pessoa)
 * Cada aba do JSON vira um painel; cada widget vira um cartão montado com os dados que o painel já importa.
 * O JSON não traz dados nem nomes: os filtros vêm com códigos numéricos do VHL, que ganham nome na tabela
 * "Códigos do VHL" (config/vhlcodigos). Cada cartão leva um selo: igual ao VHL, aproximado ou não reproduzível. */
(window.PAINEL_ARQ=window.PAINEL_ARQ||{})['js/vhl.js']='0.37.4';
  /* 0.37.2: tela mais simples — cartão sem nomes fica cinza e sem gráfico; detalhes atrás do "i"; período do topo por padrão;
   * assistente que pede um código por vez (os mais usados primeiro), com palpite tirado do título do gráfico. */
  // tipos de código do VHL → nome na tela e campo do painel (por fonte)
  var VHL_TIPOS={usuario:'Usuários', tipoDocumento:'Tipos de documento', natureza:'Naturezas', etapa:'Etapas', fila:'Filas de atendimento', erro:'Justificativas (erros)', grupoErro:'Grupos de inconformidade'};
  var VHL_ORDEM=['usuario','tipoDocumento','natureza','etapa','fila','erro','grupoErro'];
  function vhlCampoDe(k, f){ if (k==='tipoDocumento') return f==='inc'?'serventia':f==='docs'?'tipo':null;
    return {usuario:'pessoa', natureza:'natureza', etapa:'etapa', fila:'fila', erro:'justificativa', grupoErro:'grupoErro'}[k]||null; }
  // fontes onde procurar os nomes sugeridos para cada tipo de código
  var VHL_SUGESTAO={usuario:[['inc','pessoa'],['execs','pessoa'],['senhas','pessoa']], tipoDocumento:[['inc','serventia'],['docs','tipo']], natureza:[['inc','natureza'],['atos','natureza'],['docs','natureza']],
    etapa:[['execs','etapa']], fila:[['senhas','fila']], erro:[['inc','justificativa']], grupoErro:[['inc','grupoErro']]};
  var VHL_PADRAO={tipoDocumento:{'1':'RI'}};
  var VHL_SELO={igual:['good','igual ao VHL'], aprox:['warn','aproximado'], nao:['crit','não reproduzível']};

  // ——— tabela de códigos
  function vhlCod(){ if (!state.vhlCod){ state.vhlCod={map:{}, carregado:false};
      if (typeof db!=='undefined'&&db&&dbPronto) db.doc('config/vhlcodigos').get().then(function(s){ state.vhlCod={map:s.exists?((s.data()||{}).map||{}):{}, carregado:true}; if (state.aba==='pn') renderPn(); }).catch(function(){ state.vhlCod.carregado=true; }); }
    return state.vhlCod; }
  function vhlNome(k, id){ var M=vhlCod().map||{}; var n=(M[k]||{})[String(id)]; if (n==null||n==='') n=(VHL_PADRAO[k]||{})[String(id)]; return n||null; }
  // filtros que de fato valem no cálculo: os do editor + os códigos do VHL que já têm nome
  function pnFiltrosEf(c){ var L=(c.filtros||[]).slice(); if (!c.vhl) return L;
    (c.vhl.cod||[]).forEach(function(x){ var vs=[], col=vhlColados(c,x.k); if (col){ if (x.campo) L.push({campo:x.campo, vals:col.slice()}); return; } x.ids.forEach(function(id){ var n=vhlNome(x.k,id); if (n&&vs.indexOf(n)<0) vs.push(n); }); if (vs.length&&x.campo) L.push({campo:x.campo, vals:vs}); });
    return L; }
  // 0.37.4: nomes colados do print do VHL valem para o filtro inteiro daquele cartão (a ordem não importa)
  function vhlColados(c, k){ var L=c&&c.vhl&&c.vhl.nomes&&c.vhl.nomes[k]; return L&&L.length?L:null; }
  function vhlFaltam(c){ var o=[]; if (!c||!c.vhl) return o; (c.vhl.cod||[]).forEach(function(x){ if (vhlColados(c,x.k)) return; x.ids.forEach(function(id){ if (!vhlNome(x.k,id)) o.push({k:x.k, id:String(id)}); }); }); return o; }
  function vhlUsados(){ var o={}; Object.keys(state.pn||{}).forEach(function(pid){ var P=state.pn[pid]; if (!P||P.arquivado) return; (P.cards||[]).forEach(function(c){ if (!c.vhl) return; (c.vhl.cod||[]).forEach(function(x){ var K=o[x.k]=o[x.k]||{}; x.ids.forEach(function(id){ K[String(id)]=(K[String(id)]||0)+1; }); }); }); }); return o; }
  function vhlNFaltam(){ var U=vhlUsados(), n=0; Object.keys(U).forEach(function(k){ Object.keys(U[k]).forEach(function(id){ if (!vhlNome(k,id)) n++; }); }); return n; }

  // ——— período do VHL (por mês: o painel não corta no meio do mês)
  function vhlMesesFaixa(c){ var p=(c.vhl||{}).per||{}, h=mesHoje();
    if (p.t==='anoAtual') return [h.slice(0,4)+'-01', h.slice(0,4)+'-12'];
    if (p.t==='mesPassado'){ var a=mesAnt(h); return [a,a]; }
    if (p.t==='mesAtual'||p.t==='hoje') return [h,h];
    if (p.ini&&p.fim) return [String(p.ini).slice(0,7), String(p.fim).slice(0,7)];
    return null; }
  function vhlPerFiltrar(c, f, rows){ if (!c.vhl||c.periodo!=='vhl') return rows; var fx=vhlMesesFaixa(c), fm=pnCampo(f,'mes'); if (!fx||!fm) return rows;
    return rows.filter(function(r){ var m=fm.get(r); return m&&m>=fx[0]&&m<=fx[1]; }); }
  function vhlPerTxt(c){ var p=(c.vhl||{}).per||{}, fx=vhlMesesFaixa(c), nm={anoAtual:'ano atual', mesPassado:'mês passado', mesAtual:'mês atual', hoje:'hoje (o painel mostra o mês)', personalizado:'personalizado'}[p.t]||'personalizado';
    return 'período do VHL: '+nm+(fx?' ('+nomeMes(fx[0])+(fx[1]!==fx[0]?' a '+nomeMes(fx[1]):'')+')':''); }

  // ——— base (sistema de origem) de cada cartão
  var VHL_BASE={atos:'VHL · exigências conferidas no Tri7', docs:'VHL', execs:'VHL + Tri7', inc:'VHL', cert:'Tri7', senhas:'VHL', trab:'VHL', andam:'Tri7'};
  function pnBaseDe(f, filtros){ if (f==='execs'){ var s=(filtros||[]).filter(function(x){ return x.campo==='sistema'&&(x.vals||[]).length===1; })[0]; if (s) return s.vals[0]; } return VHL_BASE[f]||'?'; }
  function pnBaseTxt(c){ var a=pnBaseDe(c.f, pnFiltrosEf(c)), b=c.b?pnBaseDe(c.b.f, c.b.filtros):null; return b&&b!==a?a+' ÷ '+b:a; }
  function vhlBloqueado(c){ return !!(c.vhl&&(c.vhl.selo==='nao'||vhlFaltam(c).length)); }
  function vhlBloqueio(c){ if (c.vhl.selo==='nao') return '<div class="pn-falta"><b>O painel não tem esse dado.</b><span>'+esc((c.vhl.mot||[])[0]||'')+'</span></div>';
    var fl=vhlFaltam(c); if (!fl.length) return '';
    var ks=[]; fl.forEach(function(x){ if (ks.indexOf(x.k)<0) ks.push(x.k); });
    return '<div class="pn-falta"><b>Falta dizer quais '+esc(ks.map(function(k){ return VHL_PLURAL[k]||k; }).join(' e '))+' este gráfico usa</b><span>Sem isso o número não fica igual ao do VHL, então o gráfico não aparece.</span>'+
      (podeEscrever?'<span class="pn-falta-bt"><button type="button" class="btn sm primary" data-vhlcolar="'+esc(c.id)+'">Colar os nomes do VHL</button><button type="button" class="btn sm" data-vhlassist="'+esc(c.id)+'">Um por um</button></span>':'')+'</div>'; }
  var VHL_PLURAL={usuario:'pessoas', tipoDocumento:'tipos de serviço', natureza:'naturezas', etapa:'etapas', fila:'filas', erro:'justificativas', grupoErro:'grupos de inconformidade'};
  var VHL_ROTULO={usuario:'Usuários', tipoDocumento:'Tipos de serviço', natureza:'Naturezas', etapa:'Etapas', fila:'Filas', erro:'Justificativas', grupoErro:'Grupos de inconformidade'};
  function vhlLerNomes(t){ var o=[]; String(t||'').split(/\r?\n|\t|\s*[×✖✕✗]\s*/).forEach(function(n){ n=n.replace(/^[\s•\-–*]+/,'').trim(); if (n&&o.indexOf(n)<0) o.push(n); }); return o; }
  function vhlCardAchar(id){ var r=null; pnLista0().forEach(function(P){ (P.cards||[]).forEach(function(c,i){ if (c.id===id) r={P:P, i:i, c:c}; }); }); return r; }
  // pergunta, um tipo de filtro por vez, os nomes que aparecem na configuração do gráfico no VHL
  function vhlColar(cardId){ var A=vhlCardAchar(cardId); if (!A) return; var ks=[]; vhlFaltam(A.c).forEach(function(x){ if (ks.indexOf(x.k)<0) ks.push(x.k); }); var ORD=['tipoDocumento','natureza','etapa','fila','erro','grupoErro','usuario']; ks.sort(function(a,b){ return ORD.indexOf(a)-ORD.indexOf(b); }); var novos={}, avisos=[];
    function prox(i){ if (i>=ks.length){ if (!Object.keys(novos).length) return; var at=vhlCardAchar(cardId); if (!at) return; var P=pnClone(at.P), c=P.cards[at.i]; c.vhl.nomes=Object.assign({},c.vhl.nomes||{},novos); pnSalvar(P); renderPn();
        toast('Nomes guardados no cartão "'+c.titulo+'"'+(avisos.length?'. '+avisos.join(' '):'')); return; }
      var k=ks[i], x=(A.c.vhl.cod||[]).filter(function(z){ return z.k===k; })[0], n=x?x.ids.length:0, sug=vhlSugestoes(k);
      dlgPedir('No VHL, abra a configuração do gráfico "'+A.c.titulo+'" e copie os nomes que aparecem em "'+VHL_ROTULO[k]+'". Cole aqui, um por linha (a ordem não importa).\n\nO VHL usa '+n+' '+(VHL_PLURAL[k]||k)+' neste gráfico.','',{titulo:VHL_ROTULO[k]+' do gráfico', ok:i<ks.length-1?'Próximo':'Guardar', campo:{rotulo:VHL_ROTULO[k], tipo:'textarea', obrig:true, obrigMsg:'Cole ao menos um nome'}}).then(function(t){ if (t==null) return;
        var L=vhlLerNomes(t); novos[k]=L; var fora=sug.length?L.filter(function(v){ return sug.indexOf(v)<0; }):[];
        if (L.length<n) avisos.push(L.length+' de '+n+' '+(VHL_PLURAL[k]||k)+' (o print pode ter cortado algum).');
        if (fora.length) avisos.push(fora.length+' nome(s) não aparecem nos dados do painel: '+fora.slice(0,3).join(', ')+(fora.length>3?'…':'')+'.');
        prox(i+1); }); }
    prox(0); }
  function pnCabecalho(c){
    if (!c.vhl) return '<span class="pn-base"><span class="pill mut" title="De qual sistema vem o dado deste cartão">base: '+esc(pnBaseTxt(c))+'</span></span>';
    if (vhlBloqueado(c)) return '<span class="pn-base"><span class="pill mut">'+(c.vhl.selo==='nao'?'sem dado':'faltam nomes')+'</span></span>';
    var S=VHL_SELO[c.vhl.selo]||VHL_SELO.aprox; return '<span class="pn-base"><span class="pill '+S[0]+'">'+S[1]+'</span></span>'; }
  // rodapé: nos cartões do VHL, tudo o que é técnico fica atrás do "i"
  function pnRodapeCard(c){ var nota=c.nota?'<p class="pn-nota">'+esc(c.nota)+'</p>':'';
    if (!c.vhl) return '<p class="pn-desc">'+pnDescr(c)+'</p>'+nota;
    var mot=(c.vhl.mot||[]).filter(function(x){ return c.vhl.selo!=='nao'||x!==(c.vhl.mot||[])[0]; });
    return nota+'<details class="pn-info"><summary aria-label="Detalhes do cartão">i</summary><p class="pn-desc">Base: '+esc(pnBaseTxt(c))+'. '+pnDescr(c)+'</p>'+(mot.length?'<p class="pn-desc">'+esc(mot.join(' '))+'</p>':'')+(c.vhl.nomes?Object.keys(c.vhl.nomes).map(function(k){ return '<p class="pn-desc">'+esc(VHL_ROTULO[k]||k)+' (colados do VHL): '+esc(c.vhl.nomes[k].join('; '))+' <button type="button" class="lnk" data-vhldescolar="'+esc(c.id)+'|'+k+'">apagar</button></p>'; }).join(''):'')+'<p class="pn-desc">Importado do VHL'+(c.vhl.aba?' (aba '+esc(c.vhl.aba)+')':'')+'.</p></details>'; }
  function pnVhlDescr(c){ if (!c.vhl) return ''; var cod=(c.vhl.cod||[]).map(function(x){ var n=x.ids.filter(function(id){ return !vhlNome(x.k,id); }).length; return (VHL_TIPOS[x.k]||x.k)+' ('+x.ids.length+' código'+(x.ids.length>1?'s':'')+(n?', '+n+' sem nome':'')+')'; });
    return cod.length?' · filtros do VHL: '+esc(cod.join('; ')):''; }

  // ——— conversão de um widget do VHL em cartão
  function vhlArr(v){ return v==null||v===''?[]:Array.isArray(v)?v:[v]; }
  function vhlCartao(w, arq, aba){
    var F=w.filters||{}, I=F.individual||{}, M=F.multiple||{}, mod=w.module, mot=[], selo='aprox', cod=[], filtros=[], f='inc', m={t:'qtd'}, g1='', g2='';
    var uniq=function(L){ return L.filter(function(x,i){ return L.indexOf(x)===i; }); }, exibir=uniq(vhlArr(M.exibir).concat(vhlArr(I.exibir))), buscar=uniq(vhlArr(M.buscar).concat(vhlArr(I.buscar))), tipos=vhlArr(M.tipoDocumento), usu=vhlArr(M.usuario), dep=vhlArr(M.departamento), ag=I.agrupamento||'';
    function addCod(k, ids){ ids=vhlArr(ids); if (!ids.length) return; var campo=vhlCampoDe(k,f); if (!campo){ mot.push('O filtro de '+(VHL_TIPOS[k]||k).toLowerCase()+' do VHL não existe nesta fonte e foi ignorado.'); if (selo==='igual') selo='aprox'; return; } cod.push({k:k, campo:campo, ids:ids.map(String)}); }
    function depto(){ if (!dep.length||usu.length||dep.length>=8) return; mot.push('O VHL filtra por departamento, que o painel não tem: o cartão mostra todos.'); if (selo==='igual') selo='aprox'; }
    var nao=null;
    if (mod==='ERRO_EQUIPE'){ f='inc';
      if (exibir.indexOf('moderados')<0) nao='O painel só importa as inconformidades moderadas (PAINEL-04).';
      else { selo='igual'; if (exibir.indexOf('pendentes')>=0) mot.push('O VHL soma as pendentes (ainda não moderadas): o mês em curso sai menor no painel; os meses fechados batem.'); }
      addCod('tipoDocumento',tipos); addCod('usuario',usu); addCod('natureza',M.natureza); addCod('erro',M.erro); if (vhlArr(M.grupoErro).length===1) addCod('grupoErro',M.grupoErro); depto();
      g1={month:'mes', usuario:'pessoa', natureza:'natureza', erro:'justificativa', tipoDocumento:'serventia'}[ag]||''; }
    else if (mod==='SENHAS_ATENDIMENTO'||mod==='TEMPOS_ATENDIMENTO'){ f='senhas';
      mot.push('Mesma fonte do PAINEL-05; ainda não conferido número a número com o VHL.');
      if (mod==='SENHAS_ATENDIMENTO'){ var at=exibir.indexOf('atendidas')>=0, ge=exibir.indexOf('geradas')>=0, ca=exibir.indexOf('canceladas')>=0;
        if (at&&!ge&&!ca) filtros.push({campo:'atendida', vals:['Sim']});
        else if (ca&&!at&&!ge) nao='O painel não separa as senhas canceladas.';
        else if (exibir.length>1){ g2='atendida'; mot.push('O painel não separa as canceladas: mostra atendidas (Sim) e não atendidas (Não); geradas é a soma das duas.'); } }
      else { var bq=I.buscar||'espera'; m={t:({media:'media', maximo:'max', minimo:'min'})[I.exibir]||'media', campo:bq==='atendimento'?'atend':'espera'}; }
      addCod('fila',M.fila); addCod('usuario',usu); depto();
      g1={month:'mes', fila:'fila', usuario:'pessoa'}[ag]||''; }
    else if (mod==='PRAZO_DOCUMENTO'||mod==='TEMPO_DOCUMENTO'){
      var soOutros=tipos.length&&tipos.indexOf(1)<0;
      if (soOutros){ f='docs'; m={t:'media', campo:'dias'}; addCod('tipoDocumento',tipos); }
      else { f='atos'; m={t:'media', campo:mod==='TEMPO_DOCUMENTO'?'liq':'bruto'}; if (tipos.length>1) mot.push('O VHL junta outras serventias; este cartão mostra só o RI.'); }
      mot.push(mod==='TEMPO_DOCUMENTO'?'Tempo médio do VHL comparado com o tempo líquido (com o cartório) do painel, em dias úteis.':'O painel conta o prazo em dias úteis; o VHL pode contar de outro jeito.');
      addCod('natureza',M.natureza);
      g1={month:'mes', natureza:'natureza'}[ag]||''; }
    else if (mod==='PRODUCAO_ETAPA'){ f='execs';
      if (buscar.indexOf('avancou')<0) nao='O painel só importa as etapas que avançaram (PAINEL-02); as que voltaram não vêm.';
      else { if (buscar.indexOf('voltou')>=0) mot.push('O VHL soma também as etapas que voltaram; o painel não tem esse dado.'); mot.push('Só entram etapas de documentos já finalizados: o mês em curso sai menor.'); }
      filtros.push({campo:'sistema', vals:['VHL']});
      addCod('etapa',M.etapa); addCod('usuario',usu); addCod('natureza',M.natureza); depto();
      g1={month:'mes', usuario:'pessoa', natureza:'natureza'}[ag]||''; }
    else if (mod==='DEMANDA_PRODUCAO'){ f='atos';
      if (exibir.length===1&&exibir[0]==='finalizado'&&(!tipos.length||(tipos.length===1&&tipos[0]===1))){ mot.push('Conta os protocolos do RI finalizados no mês (todas as situações); o VHL pode contar de outro jeito.'); addCod('natureza',M.natureza); g1={month:'mes', natureza:'natureza'}[ag]||''; }
      else nao='O painel não importa ingressos nem suspensões para os cartões (só os protocolos finalizados do RI).'; }
    else nao=({INDICES_EQUIPE:'O painel só lê a coluna IA (KPI-09) dos Índices da Equipe.', PERMANENCIA_ETAPA:'Permanência por etapa: veja a página Prazos por etapa (só RI).', DISTRIBUICAO_TEMPO:'O cronômetro do VHL entra pela fonte Tempo de trabalho, mas sem separar documento × atividade.', TAREFAS_ATRIBUIDAS:'Tarefas atribuídas são uma foto do momento no VHL, sem export.'})[mod]||('O módulo '+mod+' do VHL não tem equivalente no painel.');
    if (nao){ selo='nao'; mot=[nao]; cod=[]; filtros=[]; }
    var per={t:F.tipoPeriodo||'personalizado', ini:F.inicio||null, fim:F.fim||null};
    if (per.t==='hoje') mot.push('O VHL mostra só o dia de hoje; o painel mostra o mês.');
    if (per.t==='personalizado'&&per.ini&&per.fim&&(String(per.ini).slice(8,10)!=='01'||!vhlFimDeMes(per.fim))) mot.push('O VHL corta o período no dia; o painel conta os meses inteiros.');
    if (selo==='igual'&&(per.t==='hoje'||mot.some(function(x){ return /corta o período/.test(x); }))) selo='aprox';
    var ct=(w.options||{}).chartType, fmt=w.view==='table'||ct==='table'?'tabela':!g1?'numero':g1==='mes'?'linha':'barras';
    return {id:'c'+Date.now().toString(36)+Math.random().toString(36).slice(2,6), titulo:String(w.title||mod||'Cartão').slice(0,120), f:f, m:m, filtros:filtros, g1:g1, g2:g1?g2:'', periodo:'auto', fmt:fmt, fmtAuto:false, largo:+w.width>=8,
      vhl:{mod:mod, selo:selo, mot:mot, cod:cod, per:per, aba:aba}}; }
  // 0.37.1: gráfico de uma pessoa só cujo título é um nome próprio (ex.: Home Office) → "Colaborador N" (LGPD)
  function vhlTituloPessoa(w){ var M=(w.filters||{}).multiple||{}, t=String(w.title||'').trim();
    return vhlArr(M.usuario).length===1 && /^[A-ZÀ-Ý][a-zà-ÿ]+( [A-ZÀ-Ý][a-zà-ÿ]+){0,2}$/.test(t); }
  function vhlFimDeMes(iso){ var p=String(iso).slice(0,10).split('-').map(Number); if (p.length<3) return false; return new Date(Date.UTC(p[0],p[1],0)).getUTCDate()===p[2]; }
  // 0.37.1: o nome do painel é o da aba do VHL (o nome do arquivo costuma ter nome de pessoa e fica de fora)
  function vhlConverter(json, arq){ if (!json||!Array.isArray(json.paineis)) throw new Error('"'+arq+'" não parece um dashboard exportado do VHL (falta a lista "paineis").');
    return json.paineis.filter(function(p){ return p&&(p.widgets||[]).length; }).map(function(p){ var aba=String(p.nome||'Aba do VHL').trim().slice(0,70), n=0;
      return {nome:aba, cards:p.widgets.map(function(w){ var c=vhlCartao(w, arq, aba); if (vhlTituloPessoa(w)){ c.vhl.dica=String(w.title).trim(); c.titulo='Colaborador '+(++n); } return c; })}; }); }
  // abas de mesmo nome (em arquivos diferentes ou já existentes) ganham "(2)", "(3)"…
  // 0.37.3: "(2)" só quando o nome já existe e a pessoa escolheu manter os dois (ou num painel feito à mão, que nunca é substituído)
  function vhlNomesUnicos(Ps, ignorar){ var usados={}; pnLista0().forEach(function(p){ if (!(ignorar&&ignorar[p.id])) usados[String(p.nome).toLowerCase()]=1; });
    Ps.forEach(function(p){ var b=p.nome, nm=b, i=1; while (usados[nm.toLowerCase()]) nm=b+' ('+(++i)+')'; usados[nm.toLowerCase()]=1; p.nome=nm; }); return Ps; }
  function vhlImportados(){ return pnLista0().filter(function(p){ return p.origem==='vhl'; }); }
  function vhlBase(n){ return String(n||'').replace(/ \(\d+\)$/,'').toLowerCase(); }
  function vhlApagar(L){ var c0=Object.assign({},state.pn); L.forEach(function(p){ if (p.origem!=='vhl') return; if (dbPronto&&podeEscrever) db.doc('paineis/'+p.id).delete(); delete c0[p.id]; }); state.pn=c0; if (state.pnSel&&!c0[state.pnSel]){ state.pnSel=null; state.pnEd=null; } }
  function vhlExcluirTodos(){ var L=vhlImportados(), mao=pnLista0().filter(function(p){ return p.origem!=='vhl'; }), nc=L.reduce(function(s,p){ return s+(p.cards||[]).length; },0); if (!L.length) return;
    dlgConfirmar('Excluir os '+L.length+' painéis importados do VHL ('+nc+' cartões)?\n\n'+(mao.length?'Ficam os '+mao.length+' painéis feitos à mão: '+mao.slice(0,6).map(function(p){ return p.nome; }).join(', ')+(mao.length>6?'…':'')+'.':'Nenhum painel feito à mão é afetado.')+'\n\nOs nomes dados aos códigos do VHL continuam guardados. Os painéis ficam arquivados no banco (o backup e o histórico de gravações trazem de volta).',{titulo:'Excluir painéis do VHL', ok:'Excluir '+L.length+' painéis', perigo:true}).then(function(ok){ if (!ok) return;
      vhlApagar(L); state.vhlAssist=null; renderPn(); toast(L.length+' painéis do VHL excluídos'); }); }
  window.vhlConverter=vhlConverter; // usado no teste automático

  function vhlImportar(files){
    var L=[].slice.call(files||[]); if (!L.length) return;
    Promise.all(L.map(function(fl){ return fl.text().then(function(t){ var arq=fl.name.replace(/\.json$/i,''); return vhlConverter(JSON.parse(t), arq); }); })).then(function(R){
      var Ps=[].concat.apply([],R), cs=[].concat.apply([],Ps.map(function(p){ return p.cards; })), n={igual:0, aprox:0, nao:0}; cs.forEach(function(c){ n[c.vhl.selo]++; });
      if (!Ps.length){ toast('Nenhuma aba com gráficos nesse arquivo'); return; }
      // abas que já existem como painel importado do VHL (mesmo nome, com ou sem "(2)")
      var novos={}; Ps.forEach(function(p){ novos[vhlBase(p.nome)]=1; }); var velhos=vhlImportados().filter(function(p){ return novos[vhlBase(p.nome)]; });
      var resumo=Ps.length+' painel(is) com '+cs.length+' cartões: '+n.igual+' igual(is) ao VHL · '+n.aprox+' aproximado(s) · '+n.nao+' sem dado.\nCada painel leva o nome da aba do VHL ('+Ps.slice(0,4).map(function(p){ return p.nome; }).join(', ')+(Ps.length>4?'…':'')+').';
      var pergunta=velhos.length?dlgEscolher(resumo+'\n\nJá existem '+velhos.length+' painel(is) importado(s) com esses nomes ('+velhos.slice(0,5).map(function(p){ return p.nome; }).join(', ')+(velhos.length>5?'…':'')+'). Painéis feitos à mão nunca são substituídos.',
          [['substituir','Substituir os antigos ('+velhos.length+')'],['manter','Manter os dois (os novos ganham "(2)")']],{titulo:'Importar dashboard do VHL', ok:'Importar'})
        :dlgConfirmar(resumo+'\n\nOs painéis atuais não mudam.',{titulo:'Importar dashboard do VHL', ok:'Criar painéis'}).then(function(ok){ return ok?'novo':null; });
      return pergunta.then(function(modo){ if (!modo) return; var fora={};
        if (modo==='substituir'){ velhos.forEach(function(p){ fora[p.id]=1; }); vhlApagar(velhos); }
        vhlNomesUnicos(Ps, fora); var base=pnLista0().length, pr=null;
        Ps.forEach(function(p,i){ var id='p'+Date.now().toString(36)+i; pnSalvar({id:id, nome:p.nome, ordem:base+i, cards:p.cards, origem:'vhl', v2:1}); if (!pr) pr=id; });
        state.pnSel=pr; state.pnEd=null; renderPn(); toast(Ps.length+' painel(is) do VHL '+(modo==='substituir'?'importado(s); '+velhos.length+' antigo(s) substituído(s)':'criado(s)')); });
    }).catch(function(e){ toast('Não consegui ler o JSON: '+(e.message||e),'erro'); });
  }

  // ——— tela "Códigos do VHL"
  function vhlBotoes(){ if (!podeEscrever) return ''; var n=vhlNFaltam(), tem=Object.keys(vhlUsados()).length;
    return '<button type="button" class="btn sm" data-vhlimp="1" id="pnBtnVhl" title="Cada aba do dashboard vira um painel">Importar do VHL (.json)</button>'+
      (vhlImportados().length?'<button type="button" class="btn sm" data-vhlexcluir="1" id="pnBtnVhlExc">Excluir importados do VHL ('+vhlImportados().length+')</button>':'')+(tem?'<button type="button" class="btn sm" data-vhlassist="1" id="pnBtnCod">'+(n?'Dar nome aos códigos ('+n+')':'Códigos do VHL')+'</button>':''); }
  // 0.37.1: painéis importados na 0.37.0 levavam o nome do arquivo (com nome de pessoa): ficam só com o nome da aba
  function vhlCorrigirAntigos(){ if (!podeEscrever||state._vhlCorr) return; var L=pnLista0().filter(function(p){ return p.origem==='vhl'&&(!p.v2||(p.cards||[]).some(function(c){ return c.vhl&&c.vhl.arq!=null; })); }); if (!L.length) return; state._vhlCorr=true;
    var novos=L.map(function(p){ var Q=pnClone(p), velho=(Q.cards||[]).some(function(c){ return c.vhl&&c.vhl.arq!=null; }), i=Q.nome.indexOf(' · '); if (velho&&i>0) Q.nome=Q.nome.slice(i+3); var n=0;
      if (!Q.v2){ Q.v2=1; (Q.cards||[]).forEach(function(c){ if (c.vhl&&c.periodo==='vhl') c.periodo='auto'; }); } // 0.37.2: período do topo por padrão
      Q.cards.forEach(function(c){ if (!c.vhl) return; delete c.vhl.arq; var u=(c.vhl.cod||[]).filter(function(x){ return x.k==='usuario'; })[0];
        if (u&&u.ids.length===1&&/^[A-ZÀ-Ý][a-zà-ÿ]+( [A-ZÀ-Ý][a-zà-ÿ]+){0,2}$/.test(String(c.titulo||'').trim())) c.titulo='Colaborador '+(++n); }); return Q; });
    var fora={}; L.forEach(function(p){ fora[p.id]=1; }); var usados={}; pnLista0().forEach(function(p){ if (!fora[p.id]) usados[String(p.nome).toLowerCase()]=1; });
    novos.forEach(function(Q){ var b=Q.nome, nm=b, i=1; while (usados[nm.toLowerCase()]) nm=b+' ('+(++i)+')'; usados[nm.toLowerCase()]=1; Q.nome=nm; pnSalvar(Q); });
  }
  function vhlAjuda(P){ if (!P||!(P.cards||[]).some(function(c){ return c.vhl; })) return '';
    var n=(P.cards||[]).filter(function(c){ return c.vhl&&c.vhl.selo!=='nao'&&vhlFaltam(c).length; }).length;
    return '<p class="hint pn-vhlajuda" data-enc="1"><b>Copiado do VHL.</b> <span class="pill good">igual ao VHL</span> número igual · <span class="pill warn">aproximado</span> parecido (o "i" do cartão diz por quê) · cartão cinza: ainda não dá para mostrar.'+(n&&podeEscrever?' <button type="button" class="lnk" data-vhlassist="1">Dar nome aos códigos</button> para liberar '+n+' cartão(ões) deste painel (opcional).':'')+'</p>'; }
  function vhlSugestoes(k){ var o={}; (VHL_SUGESTAO[k]||[]).forEach(function(z){ pnValores(z[0],z[1]).forEach(function(v){ if (v[0]!=='(vazio)') o[v[0]]=1; }); }); return Object.keys(o).sort(function(a,b){ return a.localeCompare(b,'pt-BR'); }); }
  // ——— assistente: um código por vez, os mais usados primeiro, com palpite
  function vhlCartoesDe(k, id){ var o=[]; pnLista0().forEach(function(P){ (P.cards||[]).forEach(function(c){ if (!c.vhl) return; (c.vhl.cod||[]).forEach(function(x){ if (x.k===k&&x.ids.indexOf(String(id))>=0) o.push({c:c, unico:x.ids.length===1}); }); }); }); return o; }
  function vhlPalavras(t){ return semAc(t).replace(/[^a-z0-9]+/g,' ').split(' ').filter(function(w){ return w.length>2; }); }
  function vhlPalpite(k, id){ var cands=vhlSugestoes(k), C=vhlCartoesDe(k,id).filter(function(x){ return x.unico; }); if (!cands.length||!C.length) return null;
    var M=vhlCod().map[k]||{}, ja={}; Object.keys(M).forEach(function(z){ if (z!==String(id)) ja[M[z]]=1; });
    if (k==='usuario'){ var d=C.map(function(x){ return x.c.vhl.dica; }).filter(Boolean)[0]; if (!d) return null; var dd=semAc(d);
      var hit=cands.filter(function(v){ var sv=semAc(v); return !ja[v]&&(sv===dd||sv.indexOf(dd+' ')===0); }); return hit.length===1?hit[0]:null; }
    var tit={}; C.forEach(function(x){ vhlPalavras(x.c.titulo).forEach(function(w){ tit[w]=1; }); }); var melhor=null, mp=0, mn=0;
    cands.forEach(function(v){ if (ja[v]) return; var ws=vhlPalavras(v); if (!ws.length) return; var ok=ws.filter(function(w){ return tit[w]; }).length, sc=ok/ws.length;
      if (sc>=0.75&&(sc>mp||(sc===mp&&ok>mn))){ melhor=v; mp=sc; mn=ok; } });
    return melhor; }
  function vhlAssistAbrir(cardId){ var U=vhlUsados(), L=[]; Object.keys(U).forEach(function(k){ Object.keys(U[k]).forEach(function(id){ if (!vhlNome(k,id)) L.push({k:k, id:id, n:U[k][id]}); }); });
    var foco={}; if (cardId&&cardId!=='1') pnLista0().forEach(function(P){ (P.cards||[]).forEach(function(c){ if (c.id===cardId) vhlFaltam(c).forEach(function(x){ foco[x.k+'|'+x.id]=1; }); }); });
    L.sort(function(a,b){ return (foco[b.k+'|'+b.id]||0)-(foco[a.k+'|'+a.id]||0) || b.n-a.n || VHL_ORDEM.indexOf(a.k)-VHL_ORDEM.indexOf(b.k) || +a.id-+b.id; });
    state.vhlAssist={fila:L, i:0, feitos:0}; state.pnEd=null; renderPn(); var el=$('pnVhlAssist'); if (el&&el.scrollIntoView) el.scrollIntoView({block:'nearest'}); var inp=$('pnVhlNome'); if (inp) try{ inp.focus({preventScroll:true}); }catch(e){} }
  function vhlAssistAtual(){ var A=state.vhlAssist; if (!A) return null; while (A.i<A.fila.length&&vhlNome(A.fila[A.i].k,A.fila[A.i].id)) A.i++; return A.i<A.fila.length?A.fila[A.i]:null; }
  function vhlAssistHTML(){ var A=state.vhlAssist; if (!A) return ''; var x=vhlAssistAtual(), h='<div class="panel pn-assist" id="pnVhlAssist">';
    if (!x) return h+'<p><b>Pronto.</b> '+(A.feitos?A.feitos+' código(s) com nome nesta rodada. ':'')+'Não falta nenhum código nesta lista.</p><div class="search"><button type="button" class="btn sm" data-vhlfechar="1">Fechar</button></div></div>';
    var C=vhlCartoesDe(x.k,x.id).sort(function(a,b){ return b.unico-a.unico; }), tits=C.map(function(z){ return z.c.titulo; }).filter(function(t,i,L){ return L.indexOf(t)===i; }), pal=vhlPalpite(x.k,x.id), sug=vhlSugestoes(x.k);
    var nome={usuario:'Usuário', tipoDocumento:'Tipo de documento', natureza:'Natureza', etapa:'Etapa', fila:'Fila', erro:'Justificativa', grupoErro:'Grupo de inconformidade'}[x.k]||x.k;
    return h+'<div class="pn-assist-h"><b>'+esc(nome)+' nº '+esc(x.id)+' do VHL: qual é o nome?</b><span class="mut">'+(A.i+1)+' de '+A.fila.length+'</span></div>'+
      '<p class="pn-desc">Aparece em '+C.length+' cartão(ões): '+esc(tits.slice(0,3).join(' · '))+(tits.length>3?'…':'')+'</p>'+
      '<datalist id="pnVhlDl">'+sug.map(function(v){ return '<option value="'+esc(v)+'">'; }).join('')+'</datalist>'+
      '<div class="search"><input type="text" id="pnVhlNome" class="mini" list="pnVhlDl" value="'+esc(pal||'')+'" placeholder="escolha ou escreva o nome" aria-label="Nome no painel">'+
      '<button type="button" class="btn sm primary" data-vhlok="1">Confirmar</button><button type="button" class="btn sm" data-vhlpular="1">Pular</button><button type="button" class="btn sm" data-vhlfechar="1">Fechar</button></div>'+
      '<p class="hint" data-enc="1">'+(pal?'Palpite tirado do título do gráfico: confira antes de confirmar. ':'Sem palpite: veja o filtro desse gráfico no VHL. ')+'Não sabe? Clique em Pular. <button type="button" class="lnk" data-vhlcod="1">ver todos os códigos</button></p></div>'; }
  function vhlAssistOk(){ var x=vhlAssistAtual(), inp=$('pnVhlNome'); if (!x||!inp) return; var v=String(inp.value||'').trim(); if (!v){ toast('Escolha um nome ou clique em Pular'); return; }
    var M=JSON.parse(JSON.stringify(vhlCod().map||{})); (M[x.k]=M[x.k]||{})[x.id]=v; vhlCodGravar(M); state.vhlAssist.feitos++; state.vhlAssist.i++; renderPn(); var i2=$('pnVhlNome'); if (i2) try{ i2.focus({preventScroll:true}); }catch(e){} }
  function vhlCodGravar(M){ state.vhlCod={map:M, carregado:true}; if (typeof db!=='undefined'&&db&&dbPronto&&podeEscrever) db.doc('config/vhlcodigos').set({map:M, em:new Date().toISOString(), por:nomeUsuario()}).catch(function(){ toast('Não consegui salvar os códigos','erro'); }); }
  function vhlCodigosHTML(){ return vhlAssistHTML()+vhlTabelaHTML(); }
  function vhlTabelaHTML(){ if (!state.vhlCodAberto) return ''; var U=vhlUsados(), ks=VHL_ORDEM.filter(function(k){ return U[k]; });
    var h='<div class="panel pn-vhlcod" id="pnVhlCod"><div class="sub-h">Códigos do VHL</div><p class="hint">O JSON do VHL traz só números. Escreva o nome de cada um <b>exatamente como aparece no painel</b> (a lista sugere os nomes que já existem nos dados). Para descobrir o nome, abra o gráfico no VHL e veja o filtro. Código sem nome não filtra, e o cartão avisa. Vale para todos os painéis importados.</p>';
    if (!ks.length) return h+'<p class="hint">Nenhum painel importado usa códigos.</p></div>';
    ks.forEach(function(k){ var ids=Object.keys(U[k]).sort(function(a,b){ return +a-+b; }), sug=vhlSugestoes(k), dl='vhlDl_'+k;
      h+='<details'+(ids.some(function(id){ return !vhlNome(k,id); })?' open':'')+'><summary><b>'+esc(VHL_TIPOS[k])+'</b> <span class="mut">'+ids.length+' código(s) · '+ids.filter(function(id){ return !vhlNome(k,id); }).length+' sem nome</span></summary><datalist id="'+dl+'">'+sug.map(function(s){ return '<option value="'+esc(s)+'">'; }).join('')+'</datalist>'+
        '<div class="tbl-wrap"><table class="tleft"><thead><tr><th>Código</th><th>Nome no painel</th><th>Usado em</th></tr></thead><tbody>'+
        ids.map(function(id){ var v=vhlNome(k,id)||''; return '<tr><td>'+esc(id)+'</td><td><input type="text" class="mini" list="'+dl+'" data-vhlk="'+k+'" data-vhlid="'+esc(id)+'" value="'+esc(v)+'" aria-label="Nome do código '+esc(id)+' ('+esc(VHL_TIPOS[k])+')"'+(v&&sug.indexOf(v)<0?' title="Esse nome não aparece nos dados carregados"':'')+'>'+(v&&sug.length&&sug.indexOf(v)<0?' <span class="pill warn">não está nos dados</span>':'')+'</td><td class="n mut">'+U[k][id]+' cartão(ões)</td></tr>'; }).join('')+'</tbody></table></div></details>'; });
    return h+'<div class="search"><button type="button" class="btn primary sm" data-vhlcodsalvar="1" id="pnVhlCodSalvar">Salvar nomes</button><button type="button" class="btn sm" data-vhlcod="1">Fechar</button></div></div>'; }
  function vhlCodSalvar(){ var M=JSON.parse(JSON.stringify(vhlCod().map||{}));
    [].forEach.call(document.querySelectorAll('#pnVhlCod input[data-vhlk]'),function(i){ var k=i.dataset.vhlk, id=i.dataset.vhlid, v=String(i.value||'').trim(); M[k]=M[k]||{}; if (v) M[k][id]=v; else delete M[k][id]; });
    vhlCodGravar(M); renderPn(); toast('Códigos do VHL salvos'); }

  document.addEventListener('click',function(e){ var t=e.target&&e.target.closest&&e.target.closest('#tabPn [data-vhlimp],#tabPn [data-vhlcod],#tabPn [data-vhlcodsalvar],#tabPn [data-vhlassist],#tabPn [data-vhlok],#tabPn [data-vhlpular],#tabPn [data-vhlfechar],#tabPn [data-vhlexcluir],#tabPn [data-vhlcolar],#tabPn [data-vhldescolar]'); if (!t) return;
    if (t.dataset.vhlcolar){ vhlColar(t.dataset.vhlcolar); e.stopPropagation(); return; }
    if (t.dataset.vhldescolar){ var z=t.dataset.vhldescolar.split('|'), A=vhlCardAchar(z[0]); if (A){ var P=pnClone(A.P), c=P.cards[A.i]; if (c.vhl.nomes){ delete c.vhl.nomes[z[1]]; if (!Object.keys(c.vhl.nomes).length) delete c.vhl.nomes; } pnSalvar(P); renderPn(); } e.stopPropagation(); return; }
    if (t.dataset.vhlexcluir){ vhlExcluirTodos(); e.stopPropagation(); return; }
    if (t.dataset.vhlassist){ vhlAssistAbrir(t.dataset.vhlassist); e.stopPropagation(); return; }
    if (t.dataset.vhlok){ vhlAssistOk(); e.stopPropagation(); return; }
    if (t.dataset.vhlpular){ if (state.vhlAssist){ vhlAssistAtual(); state.vhlAssist.i++; } renderPn(); e.stopPropagation(); return; }
    if (t.dataset.vhlfechar){ state.vhlAssist=null; renderPn(); e.stopPropagation(); return; }
    if (t.dataset.vhlimp){ var i=$('pnVhlArq'); if (!i){ i=document.createElement('input'); i.type='file'; i.id='pnVhlArq'; i.accept='.json,application/json'; i.multiple=true; i.hidden=true; document.body.appendChild(i); } i.value=''; i.click(); }
    else if (t.dataset.vhlcodsalvar) vhlCodSalvar();
    else if (t.dataset.vhlcod){ state.vhlCodAberto=!state.vhlCodAberto; renderPn(); var p=$('pnVhlCod'); if (p&&p.scrollIntoView) p.scrollIntoView({block:'nearest'}); }
    e.stopPropagation(); }, true);
  document.addEventListener('change',function(e){ var t=e.target; if (t&&t.id==='pnVhlArq') vhlImportar(t.files); });
  document.addEventListener('keydown',function(e){ if (e.key==='Enter'&&e.target&&e.target.id==='pnVhlNome'){ e.preventDefault(); vhlAssistOk(); } });
