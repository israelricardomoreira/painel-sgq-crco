/* Painel SGQ · CRCO — js/filaviva.js (0.40.1: Processo › Fila viva — 100% automática, Ordem de Ataque visual e PDF A4 editorial)
 * Analisa pacotes exportados de "Documentos Vigentes" do VHL sem gravar nada no Supabase (zero persistência, zero solicitante/LGPD).
 * Regras automáticas: (1) zero incentivo perverso (não redistribui 4+d); (2) só remaneja Análise para quem tem experiência comprovada na etapa Análise;
 * (3) Coringa da Minuta (Alton) absorve minutas recentes de analistas híbridos para liberar Análise; (4) Ordem de Ataque individual e PDF A4 pronto. */
(function(global){
  var FV_VER = '2.3.2';
  if (typeof window !== 'undefined') (window.PAINEL_ARQ=window.PAINEL_ARQ||{})['js/filaviva.js']='2.3.2';

  var M = (typeof Motor !== 'undefined') ? Motor : (typeof require === 'function' ? require('../motor.js') : null);
  var SIMPLE_RX = /contrato - pmcmv|onr - contrato|requerimento averbacao|leilao negativo|baixa alienacao|estado civil/i;

  var FV_PRAZO_LEGAL_DU = 20;
  var FV_CFG = { tetoWip: 35, tetoPar: 5, minExpAnalise: 5, soMinutaTxt: 'Alton' };

  function semAcentoSafe(s){ return M ? M.semAcento(s) : String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
  function escSafe(s){ if (typeof esc === 'function') return esc(s); return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function medianaSafe(arr){ var a = (arr || []).filter(function(x){ return x != null && !isNaN(x); }).sort(function(x, y){ return x - y; }); if (!a.length) return null; var m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }
  function f1Str(x){ return x == null || isNaN(x) ? '—' : (Math.round(x * 10) / 10).toFixed(1).replace('.', ','); }
  function pctStr(x){ return x == null || isNaN(x) ? '—' : f1Str(x) + '%'; }
  function hojeIsoPadrao(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function toNum(v){ if (v == null || v === '') return 0; var n = +String(v).replace(',', '.'); return isNaN(n) ? 0 : n; }
  function plural(n, um, varios){ return n + ' ' + (n === 1 ? um : varios); }
  function fmtDtBr(iso){ if (!iso) return '—'; var p = String(iso).split('-'); return p.length === 3 ? (p[2] + '/' + p[1] + '/' + p[0].slice(2)) : iso; }
  function fmtDiaCurto(iso){ if (!iso) return '—'; var p = String(iso).split('-'); return p.length === 3 ? (p[2] + '/' + p[1]) : iso; }

  var fvState = {
    arqs: [],
    bruto: 0,
    dup: 0,
    ignorados: 0,
    unicos: [],
    hojeIso: null,
    em: null,
    subAba: 'ataque',
    eventsBound: false
  };

  function ehPlanilhaVigente(cab){
    var h = (cab || []).map(semAcentoSafe);
    return h.indexOf('codigo') >= 0 && (h.indexOf('etapa') >= 0 || h.indexOf('dias na etapa') >= 0 || h.indexOf('dias vigente') >= 0);
  }

  function fvParseSoMinuta(txt){
    return String(txt || '').split(/[,;\n]+/).map(semAcentoSafe).filter(Boolean);
  }

  function fvEhSoMinuta(nome, listaNorm){
    var n = semAcentoSafe(nome);
    if (!n) return false;
    return (listaNorm || []).some(function(t){ return t && n.indexOf(t) >= 0; });
  }

  // 1) Processa 1 ou N arquivos de "Documentos Vigentes", deduplica por Código e descarta Solicitante/Título (LGPD)
  // 0.40.1: a coluna Vencimento do VHL usa metas internas (5/9/10 d.u.); aqui vale o prazo legal de FV_PRAZO_LEGAL_DU dias úteis a partir do Ingresso.
  function fvProcessarLinhas(listas, hojeIso, ssf, extras){
    var refIso = hojeIso || hojeIsoPadrao();
    var refDia = M.diaDeIso(refIso);
    var du = M.criarCalendario(extras || []);
    var feriados = M.feriadoSet(extras || []);
    function diaUtilNum(d){ var w = ((d % 7) + 7 + 4) % 7; return w !== 0 && w !== 6 && !feriados[d]; }
    // vencimento legal = 1º dia útil d com du(ing, d) = 20 (du conta [ing, d), igual ao VHL): "vence hoje" quando restam 0 d.u.
    function vencLegal(dvIng){ var d = dvIng; while (du(dvIng, d) < FV_PRAZO_LEGAL_DU || !diaUtilNum(d)) d++; return d; }
    var porCod = {};
    var bruto = 0, dup = 0, ignorados = 0, porArq = [];

    (listas || []).forEach(function(item){
      var nome = Array.isArray(item) ? '' : (item && item.nome ? String(item.nome) : '');
      var rows = Array.isArray(item) ? item : (item && item.rows ? item.rows : []);
      var L = M.linhas(rows);
      var cnt = 0, unqArq = 0;

      L.forEach(function(r){
        var codRaw = r['codigo'];
        var cod = codRaw == null ? '' : String(codRaw).replace(/\.0+$/, '').trim();
        if (!cod) return;
        if (/teste/i.test(cod) || /desabilitada|nao usar/.test(semAcentoSafe(r['natureza']))) { ignorados++; return; }
        bruto++; cnt++;
        if (porCod[cod]) { dup++; return; }

        var dvIng = M.paraDia(r['ingresso'], ssf);
        var dvUlt = M.paraDia(r['ultima interacao'], ssf);
        var duCorridos = dvIng != null ? du(dvIng, refDia) : null;
        var diffVenc = duCorridos != null ? (FV_PRAZO_LEGAL_DU - duCorridos) : null; // d.u. restantes (negativo = vencido)
        var vencIso = dvIng != null ? M.isoDeDia(vencLegal(dvIng)) : '';
        var bucket = 'sem';
        if (diffVenc != null) {
          if (diffVenc < 0) bucket = 'vencido';
          else if (diffVenc === 0) bucket = 'hoje';
          else if (diffVenc <= 3) bucket = '1_3d';
          else if (diffVenc <= 7) bucket = '4_7d';
          else bucket = '8d+';
        }

        // LGPD: "solicitante" e "titulo" nunca são armazenados
        porCod[cod] = {
          c: cod,
          tipo: String(r['tipo de documento'] || 'RI').trim(),
          nat: String(r['natureza'] || '(sem natureza)').trim(),
          ing: dvIng != null ? M.isoDeDia(dvIng) : '',
          venc: vencIso,
          duCorridos: duCorridos,
          diffVenc: diffVenc,
          bucket: bucket,
          itens: Math.max(1, Math.round(toNum(r['qnt. de itens']) || 1)),
          usr: String(r['usuario'] || '(sem usuário)').trim(),
          etapa: String(r['etapa'] || '(sem etapa)').trim(),
          ult: dvUlt != null ? M.isoDeDia(dvUlt) : '',
          de: toNum(r['dias na etapa']),
          dv: toNum(r['dias vigente']),
          arq: nome
        };
        unqArq++;
      });

      if (nome || cnt) porArq.push({ nome: nome || 'Planilha', linhas: cnt, novos: unqArq });
    });

    var unicos = Object.keys(porCod).map(function(k){ return porCod[k]; });
    return { bruto: bruto, dup: dup, ignorados: ignorados, unicos: unicos, porArq: porArq, hojeIso: refIso };
  }

  // 2) Analisa histórico do Painel SGQ: últimos 6m (erro/lote/horário) + todos os meses carregados (experiência por etapa)
  function fvAnalisarHistorico(stateObj, opts){
    opts = opts || {};
    var st = stateObj || (typeof state !== 'undefined' ? state : {});
    var docsMap = st.docs || {};
    var logsMap = st.logs || {};
    var inconfMap = st.inconf || {};
    var andamMap = st.andam || {};
    var incCat = st.incCat || {};
    var usrMap = st.usr || {};
    var usrAuto = st.usrAuto || {};

    var todosMeses = Object.keys(docsMap).filter(function(m){ return /^\d{4}-\d{2}$/.test(m); }).sort();
    var lim = opts.mesesLim || 6;
    var meses = opts.meses || todosMeses.slice(-lim);

    var uByNorm = {};
    function resolverNome(raw){
      if (!raw) return null;
      var s = String(raw).trim();
      if (!s || /^tri7$/i.test(s)) return null;
      var mapped = usrMap[s] || usrMap[s.toUpperCase()] || usrAuto[s] || usrAuto[s.toUpperCase()] || s;
      var k = semAcentoSafe(mapped);
      if (!uByNorm[k]) uByNorm[k] = mapped;
      return uByNorm[k];
    }

    var atoByCodAll = {};
    todosMeses.forEach(function(m){
      var dm = docsMap[m];
      if (!dm) return;
      var atos = dm.atos || (dm.raw && dm.raw.atos ? M.decodificar(dm.raw) : []);
      atos.forEach(function(a){ atoByCodAll[a.c] = a; });
    });

    var inconfByCodUser = {};
    var errCatsByUser = {};
    meses.forEach(function(m){
      var recs = inconfMap[m] || [];
      if (recs.recs) recs = recs.recs;
      recs.forEach(function(r){
        if (String(r.t || '').toUpperCase() !== 'RI') return;
        var ov = incCat[r.id];
        var ovObj = typeof ov === 'string' ? { cat: ov } : (ov || {});
        var grp = ovObj.g || r.g;
        if (grp === 'E') return;
        var u = resolverNome(r.r);
        if (!u) return;
        var cat = ovObj.cat || M.nomearErro(r.o, r.j);
        var key = r.c + '|' + semAcentoSafe(u);
        if (!inconfByCodUser[key]) inconfByCodUser[key] = [];
        inconfByCodUser[key].push(cat);
        if (!errCatsByUser[u]) errCatsByUser[u] = {};
        errCatsByUser[u][cat] = (errCatsByUser[u][cat] || 0) + 1;
      });
    });

    var analiseNatSets = {};
    var minutaNatSets = {};
    var stagesByUserAll = {};
    todosMeses.forEach(function(m){
      var lg = logsMap[m];
      if (!lg) return;
      var dec = lg.rows != null ? M.decodificarLog(lg) : lg;
      Object.keys(dec).forEach(function(c){
        var nat = atoByCodAll[c] ? atoByCodAll[c].nat : null;
        if (!nat) return;
        (dec[c].ev || []).forEach(function(ev){
          var u = resolverNome(ev.rp);
          if (!u) return;
          var etN = semAcentoSafe(ev.et);
          if (!stagesByUserAll[u]) stagesByUserAll[u] = { analise: 0, minuta: 0, revisao: 0, outro: 0 };
          if (/analise|re-analise/.test(etN)) {
            stagesByUserAll[u].analise++;
            if (!analiseNatSets[u]) analiseNatSets[u] = {};
            if (!analiseNatSets[u][nat]) analiseNatSets[u][nat] = new Set();
            analiseNatSets[u][nat].add(c);
          } else if (/minuta/.test(etN)) {
            stagesByUserAll[u].minuta++;
            if (!minutaNatSets[u]) minutaNatSets[u] = {};
            if (!minutaNatSets[u][nat]) minutaNatSets[u][nat] = new Set();
            minutaNatSets[u][nat].add(c);
          } else if (/revisao/.test(etN)) {
            stagesByUserAll[u].revisao++;
          } else {
            stagesByUserAll[u].outro++;
          }
        });
      });
    });

    var docsByUserNat = {};
    meses.forEach(function(m){
      var lg = logsMap[m];
      if (!lg) return;
      var dec = lg.rows != null ? M.decodificarLog(lg) : lg;
      Object.keys(dec).forEach(function(c){
        var nat = atoByCodAll[c] ? atoByCodAll[c].nat : null;
        if (!nat) return;
        (dec[c].ev || []).forEach(function(ev){
          var u = resolverNome(ev.rp);
          if (!u) return;
          if (!docsByUserNat[u]) docsByUserNat[u] = {};
          if (!docsByUserNat[u][nat]) docsByUserNat[u][nat] = { cods: new Set(), errCods: new Set(), pzs: [] };
          var cell = docsByUserNat[u][nat];
          cell.cods.add(c);
          if (inconfByCodUser[c + '|' + semAcentoSafe(u)]) cell.errCods.add(c);
          if (ev.pz != null) cell.pzs.push(+ev.pz);
        });
      });
    });

    var andamByUser = {};
    meses.forEach(function(m){
      var rawA = andamMap[m];
      if (!rawA) return;
      var evs = Array.isArray(rawA) ? rawA : (rawA.rows ? M.decodificarAndam(rawA) : []);
      evs.forEach(function(e){
        if (e.t !== 'P') return;
        var u = resolverNome(e.u);
        if (!u) return;
        var day = Math.floor(e.m / 1440);
        var hour = Math.floor((e.m - day * 1440) / 60);
        var nat = atoByCodAll[e.n] ? atoByCodAll[e.n].nat : null;
        if (!andamByUser[u]) andamByUser[u] = [];
        andamByUser[u].push({ n: e.n, s: e.s, m: e.m, day: day, hour: hour, nat: nat });
      });
    });

    function ehComplexa(nat){ return nat ? !SIMPLE_RX.test(semAcentoSafe(nat)) : null; }

    var natGaps = {}, todosGaps = [];
    var perfis = {};
    var resumoLote = { lote: { n: 0, err: 0, gaps: [] }, alt: { n: 0, err: 0, gaps: [] } };
    var resumoHora = { manha: { n: 0, err: 0, cN: 0, cErr: 0, gaps: [] }, tarde: { n: 0, err: 0, cN: 0, cErr: 0, gaps: [] } };

    var todosUsuarios = new Set([].concat(
      Object.keys(docsByUserNat),
      Object.keys(andamByUser),
      Object.keys(analiseNatSets),
      Object.keys(minutaNatSets)
    ));

    todosUsuarios.forEach(function(u){
      var uNorm = semAcentoSafe(u);
      var nats = docsByUserNat[u] || {};
      var totDocs = 0, totErr = 0, natList = [], natMap = {};

      Object.keys(nats).forEach(function(nat){
        var stN = nats[nat];
        var n = stN.cods.size, e = stN.errCods.size;
        totDocs += n; totErr += e;
        var item = { nat: nat, n: n, err: e, taxa: n ? e * 100 / n : 0, medPz: medianaSafe(stN.pzs) || 0 };
        natMap[nat] = item;
        natList.push(item);
      });
      natList.sort(function(a, b){ return b.n - a.n; });

      var analiseNat = {};
      Object.keys(analiseNatSets[u] || {}).forEach(function(nat){ analiseNat[nat] = analiseNatSets[u][nat].size; });
      var minutaNat = {};
      Object.keys(minutaNatSets[u] || {}).forEach(function(nat){ minutaNat[nat] = minutaNatSets[u][nat].size; });

      var topErros = Object.keys(errCatsByUser[u] || {}).map(function(c){ return { cat: c, q: errCatsByUser[u][c] }; }).sort(function(a, b){ return b.q - a.q; }).slice(0, 3);

      var evs = (andamByUser[u] || []).slice().sort(function(a, b){ return a.m - b.m; });
      var seenDay = new Set();
      var manha = { n: 0, err: 0, cN: 0, cErr: 0, gaps: [] };
      var tarde = { n: 0, err: 0, cN: 0, cErr: 0, gaps: [] };
      var lote = { n: 0, err: 0, gaps: [] };
      var alt = { n: 0, err: 0, gaps: [] };
      var prev = null;

      evs.forEach(function(e){
        var gap = (prev && prev.day === e.day && prev.n !== e.n) ? (e.m - prev.m) : null;
        var validGap = (gap != null && gap >= 2 && gap <= 90) ? gap : null;
        var hasErr = !!inconfByCodUser[e.n + '|' + uNorm];

        if (validGap != null && prev && prev.nat && e.nat) {
          if (prev.nat === e.nat) {
            lote.n++; if (hasErr) lote.err++; lote.gaps.push(validGap);
            resumoLote.lote.n++; if (hasErr) resumoLote.lote.err++; resumoLote.lote.gaps.push(validGap);
          } else {
            alt.n++; if (hasErr) alt.err++; alt.gaps.push(validGap);
            resumoLote.alt.n++; if (hasErr) resumoLote.alt.err++; resumoLote.alt.gaps.push(validGap);
          }
        }
        if (validGap != null && e.nat) { (natGaps[e.nat] = natGaps[e.nat] || []).push(validGap); todosGaps.push(validGap); }
        prev = e;

        var kd = e.n + '|' + e.day;
        if (seenDay.has(kd)) return;
        seenDay.add(kd);

        var b = e.hour < 12 ? manha : tarde;
        var br = e.hour < 12 ? resumoHora.manha : resumoHora.tarde;
        b.n++; if (hasErr) b.err++;
        br.n++; if (hasErr) br.err++;
        if (validGap != null) { b.gaps.push(validGap); br.gaps.push(validGap); }
        var comp = ehComplexa(e.nat);
        if (comp === true) { b.cN++; if (hasErr) b.cErr++; br.cN++; if (hasErr) br.cErr++; }
      });

      var stg = stagesByUserAll[u] || { analise: 0, minuta: 0, revisao: 0, outro: 0 };
      var papel = 'outro';
      if (stg.revisao > (stg.analise + stg.minuta) * 2 && stg.revisao >= 30) papel = 'revisao';
      else if (stg.analise >= 20 || stg.minuta >= 20) papel = stg.analise >= stg.minuta ? 'analise' : 'minuta';

      perfis[u] = {
        nome: u,
        norm: uNorm,
        papel: papel,
        stages: stg,
        docs6m: totDocs,
        err6m: totErr,
        taxa6m: totDocs ? (totErr * 100 / totDocs) : null,
        natMap: natMap,
        natList: natList,
        analiseNat: analiseNat,
        minutaNat: minutaNat,
        topErros: topErros,
        lote: { n: lote.n, err: lote.err, taxa: lote.n ? lote.err * 100 / lote.n : null, medMin: medianaSafe(lote.gaps) },
        alt: { n: alt.n, err: alt.err, taxa: alt.n ? alt.err * 100 / alt.n : null, medMin: medianaSafe(alt.gaps) },
        manha: { n: manha.n, err: manha.err, taxa: manha.n ? manha.err * 100 / manha.n : null, cN: manha.cN, cTaxa: manha.cN ? manha.cErr * 100 / manha.cN : null, medMin: medianaSafe(manha.gaps) },
        tarde: { n: tarde.n, err: tarde.err, taxa: tarde.n ? tarde.err * 100 / tarde.n : null, cN: tarde.cN, cTaxa: tarde.cN ? tarde.cErr * 100 / tarde.cN : null, medMin: medianaSafe(tarde.gaps) }
      };
    });

    // 0.40.1: peso de tempo (minutos estimados por protocolo) = mediana da EQUIPE por natureza; natureza com pouco dado usa a mediana geral
    var minGeral = medianaSafe(todosGaps) || 18;
    var minNat = {}, minNatN = {};
    Object.keys(natGaps).forEach(function(n){ minNatN[n] = natGaps[n].length; if (natGaps[n].length >= 10) minNat[n] = medianaSafe(natGaps[n]); });

    return {
      minGeral: minGeral,
      minNat: minNat,
      minNatN: minNatN,
      meses: meses,
      todosMeses: todosMeses,
      perfis: perfis,
      loteGeral: { n: resumoLote.lote.n, taxa: resumoLote.lote.n ? resumoLote.lote.err * 100 / resumoLote.lote.n : null, medMin: medianaSafe(resumoLote.lote.gaps) },
      altGeral: { n: resumoLote.alt.n, taxa: resumoLote.alt.n ? resumoLote.alt.err * 100 / resumoLote.alt.n : null, medMin: medianaSafe(resumoLote.alt.gaps) },
      manhaGeral: { n: resumoHora.manha.n, taxa: resumoHora.manha.n ? resumoHora.manha.err * 100 / resumoHora.manha.n : null, cTaxa: resumoHora.manha.cN ? resumoHora.manha.cErr * 100 / resumoHora.manha.cN : null, medMin: medianaSafe(resumoHora.manha.gaps) },
      tardeGeral: { n: resumoHora.tarde.n, taxa: resumoHora.tarde.n ? resumoHora.tarde.err * 100 / resumoHora.tarde.n : null, cTaxa: resumoHora.tarde.cN ? resumoHora.tarde.cErr * 100 / resumoHora.tarde.cN : null, medMin: medianaSafe(resumoHora.tarde.gaps) }
    };
  }

  // 3) Ordem de Ataque individual (mutuamente exclusiva: Passo1 + Passo2 + Passo3 === docsPessoa.length)
  function fvOrdemAtaque(docsPessoa, perfil){
    var list = (docsPessoa || []).slice();
    var usados = {};
    function ordVenc(a, b){
      var va = a.diffVenc == null ? 999 : a.diffVenc;
      var vb = b.diffVenc == null ? 999 : b.diffVenc;
      return (va - vb) || (b.de - a.de) || a.c.localeCompare(b.c);
    }

    // Passo 1: Urgentes (vencidos, hoje ou <= 3 dias)
    var passo1 = list.filter(function(d){
      return d.bucket === 'vencido' || d.bucket === 'hoje' || d.bucket === '1_3d';
    }).sort(ordVenc);
    passo1.forEach(function(d){ usados[d.c] = 1; });

    // Passo 2: Destravar parados (5+d na etapa que ainda não entraram no Passo 1)
    var passo2 = list.filter(function(d){
      return !usados[d.c] && d.de >= 5;
    }).sort(function(a, b){ return (b.de - a.de) || ordVenc(a, b); });
    passo2.forEach(function(d){ usados[d.c] = 1; });

    // Passo 3: Lotes homogêneos (blocos de 3 a 5 iguais por natureza)
    var porNat = {};
    list.forEach(function(d){
      if (usados[d.c]) return;
      usados[d.c] = 1;
      (porNat[d.nat] = porNat[d.nat] || []).push(d);
    });

    var lotes = [];
    Object.keys(porNat).sort(function(a, b){
      return porNat[b].length - porNat[a].length || a.localeCompare(b);
    }).forEach(function(nat){
      var arr = porNat[nat].slice().sort(ordVenc);
      if (arr.length <= 5) {
        lotes.push({ nat: nat, sub: null, itens: arr });
      } else {
        var idx = 1;
        for (var i = 0; i < arr.length; i += 5) {
          lotes.push({ nat: nat, sub: idx++, itens: arr.slice(i, i + 5) });
        }
      }
    });

    var n3 = 0;
    lotes.forEach(function(l){ n3 += l.itens.length; });

    var dicaRitmo = '';
    if (perfil && perfil.lote && perfil.lote.n >= 10 && perfil.alt && perfil.alt.n >= 10 && perfil.lote.medMin != null && perfil.alt.medMin != null) {
      dicaRitmo = 'Um tipo por vez: ' + f1Str(perfil.lote.medMin) + ' min por ato. Alternando tipos: ' + f1Str(perfil.alt.medMin) + ' min.';
    }
    var dicaHora = '';
    if (perfil && perfil.tarde && perfil.tarde.n >= 15 && perfil.manha && perfil.manha.n >= 15 && perfil.tarde.taxa != null && perfil.manha.taxa != null) {
      dicaHora = perfil.tarde.taxa < perfil.manha.taxa ? 'Para você, a tarde costuma render melhor.' : 'Para você, a manhã costuma render melhor.';
    }

    return {
      total: list.length,
      passo1: passo1,
      passo2: passo2,
      lotes: lotes,
      n1: passo1.length,
      n2: passo2.length,
      n3: n3,
      dicaRitmo: dicaRitmo,
      dicaHora: dicaHora
    };
  }

  // 4) Cruza Fila Viva + Experiência Comprovada + Coringa da Minuta + Ordem de Ataque
  function fvCalcularPainel(unicos, hist, opts){
    opts = opts || {};
    var tetoWip = Math.max(5, +(opts.tetoWip || FV_CFG.tetoWip));
    var tetoPar = Math.max(1, +(opts.tetoPar || FV_CFG.tetoPar));
    var minExpAnalise = Math.max(1, +(opts.minExpAnalise || FV_CFG.minExpAnalise));
    var soMinutaList = fvParseSoMinuta(opts.soMinutaTxt != null ? opts.soMinutaTxt : FV_CFG.soMinutaTxt);

    var res = {
      total: unicos.length,
      vencidos: 0, hoje: 0, em3d: 0, em7d: 0, em8p: 0,
      parados5d: 0,
      idadeAbertoMed: medianaSafe(unicos.map(function(d){ return d.de; })),
      idadeAbertoP90: (function(){ var s = unicos.map(function(d){ return d.de; }).filter(function(v){ return v != null && !isNaN(v); }).sort(function(a, b){ return a - b; }); if (!s.length) return null; var idx = (s.length - 1) * 0.9, lo = Math.floor(idx), hi = Math.ceil(idx); return s[lo] + (s[hi] - s[lo]) * (idx - lo); })(),
      filaAnalise: 0, filaReanalise: 0, filaMinuta: 0, filaRevisao: 0,
      etapas: [],
      colaboradores: [],
      naturezas: [],
      travados: [],
      matriz: [],
      trocaCoringa: [],
      remanejamentoAnalise: [],
      remanejamentoSemDestino: [],
      remanejamentoExcesso: [],
      paresMinuta: [],
      paresAnalise: []
    };

    var byEt = {}, byUsr = {}, byNat = {};
    unicos.forEach(function(d){
      if (d.bucket === 'vencido') res.vencidos++;
      else if (d.bucket === 'hoje') res.hoje++;
      else if (d.bucket === '1_3d') res.em3d++;
      else if (d.bucket === '4_7d') res.em7d++;
      else if (d.bucket === '8d+') res.em8p++;

      if (d.de >= 5) { res.parados5d++; res.travados.push(d); }

      var etN = semAcentoSafe(d.etapa);
      if (etN.indexOf('re-analise') >= 0) res.filaReanalise++;
      else if (etN.indexOf('analise') >= 0) res.filaAnalise++;
      else if (etN.indexOf('minuta') >= 0) res.filaMinuta++;
      else if (etN.indexOf('revisao') >= 0) res.filaRevisao++;

      (byEt[d.etapa] = byEt[d.etapa] || []).push(d);
      (byUsr[d.usr] = byUsr[d.usr] || []).push(d);
      (byNat[d.nat] = byNat[d.nat] || []).push(d);
    });

    res.travados.sort(function(a, b){ return (b.de - a.de) || ((a.diffVenc == null ? 999 : a.diffVenc) - (b.diffVenc == null ? 999 : b.diffVenc)); });

    res.etapas = Object.keys(byEt).map(function(et){
      var L = byEt[et];
      var des = L.map(function(x){ return x.de; });
      var dvs = L.map(function(x){ return x.dv; });
      return {
        etapa: et,
        docs: L.length,
        pct: res.total ? L.length * 100 / res.total : 0,
        venc: L.filter(function(x){ return x.bucket === 'vencido'; }).length,
        prox: L.filter(function(x){ return x.bucket === 'hoje' || x.bucket === '1_3d'; }).length,
        medDe: medianaSafe(des),
        maxDe: Math.max.apply(null, des),
        medDv: medianaSafe(dvs)
      };
    }).sort(function(a, b){ return b.docs - a.docs; });

    var perfis = (hist && hist.perfis) ? hist.perfis : {};
    function acharPerfil(nomeUsr){
      if (perfis[nomeUsr]) return perfis[nomeUsr];
      var kn = semAcentoSafe(nomeUsr);
      var keys = Object.keys(perfis);
      for (var i = 0; i < keys.length; i++) {
        if (perfis[keys[i]].norm === kn) return perfis[keys[i]];
      }
      return null;
    }

    var mesaPorNorm = {};
    res.colaboradores = Object.keys(byUsr).map(function(u){
      var L = byUsr[u];
      var des = L.map(function(x){ return x.de; });
      var venc = L.filter(function(x){ return x.bucket === 'vencido'; }).length;
      var p3 = L.filter(function(x){ return x.bucket === 'hoje' || x.bucket === '1_3d'; }).length;
      var p4d = L.filter(function(x){ var e = semAcentoSafe(x.etapa); return (e.indexOf('analise') >= 0 && x.de >= 4) || x.de >= 5; }).length;
      var p5d = L.filter(function(x){ return x.de >= 5; }).length;
      var cntAn = L.filter(function(x){ return semAcentoSafe(x.etapa).indexOf('analise') >= 0; }).length;
      var cntMin = L.filter(function(x){ return semAcentoSafe(x.etapa).indexOf('minuta') >= 0; }).length;
      var cntRev = L.filter(function(x){ return semAcentoSafe(x.etapa).indexOf('revisao') >= 0; }).length;

      var ets = {};
      L.forEach(function(x){ ets[x.etapa] = (ets[x.etapa] || 0) + 1; });
      var etTxt = Object.keys(ets).sort(function(a, b){ return ets[b] - ets[a]; }).slice(0, 3).map(function(k){ return k.replace(' - 1 D', '') + ': ' + ets[k]; }).join(', ');

      var soMinuta = fvEhSoMinuta(u, soMinutaList);
      var ehRevisor = !soMinuta && cntRev > (cntAn + cntMin) && cntRev >= 5;
      var bateuTeto = !soMinuta && !ehRevisor && (L.length >= tetoWip || p4d >= tetoPar);
      var status = 'Tem espaço';
      var cls = 'good';
      if (soMinuta) { status = 'Só faz minuta'; cls = 'warn'; }
      else if (ehRevisor) { status = 'Só revisão'; cls = 'mute'; }
      else if (bateuTeto) { status = 'Mesa cheia'; cls = 'crit'; }
      else if (p4d > 0) { status = 'Atenção (' + p4d + ' parado' + (p4d > 1 ? 's' : '') + ')'; cls = 'warn'; }

      var pf = acharPerfil(u);
      var ataque = fvOrdemAtaque(L, pf);
      var row = {
        nome: u,
        curto: u.split(' ')[0],
        norm: semAcentoSafe(u),
        docs: L.length,
        venc: venc,
        prox: p3,
        p4d: p4d,
        p5d: p5d,
        medDe: medianaSafe(des),
        maxDe: Math.max.apply(null, des),
        etapasTxt: etTxt,
        cntAn: cntAn,
        cntMin: cntMin,
        cntRev: cntRev,
        soMinuta: soMinuta,
        ehRevisor: ehRevisor,
        bateuTeto: bateuTeto,
        status: status,
        cls: cls,
        perfil: pf,
        ataque: ataque
      };
      mesaPorNorm[row.norm] = row;
      return row;
    }).sort(function(a, b){
      // Analistas/Minuta primeiro, depois Revisão, depois pontuais
      var oa = a.ehRevisor ? 1 : (a.docs < 3 ? 2 : 0);
      var ob = b.ehRevisor ? 1 : (b.docs < 3 ? 2 : 0);
      return (oa - ob) || (b.docs - a.docs);
    });

    var elegiveisAnalise = [];
    Object.keys(perfis).forEach(function(k){
      var pf = perfis[k];
      if (fvEhSoMinuta(pf.nome, soMinutaList)) return;
      if (pf.papel === 'revisao') return;
      var m = mesaPorNorm[pf.norm];
      if (!m || m.ehRevisor) return;
      if ((m.cntAn + m.cntMin) < 5) return;
      elegiveisAnalise.push(pf);
    });

    res.naturezas = Object.keys(byNat).map(function(nat){
      var L = byNat[nat];
      var reAn = L.filter(function(x){ return semAcentoSafe(x.etapa).indexOf('re-analise') >= 0; }).length;
      return {
        nat: nat,
        docs: L.length,
        venc: L.filter(function(x){ return x.bucket === 'vencido'; }).length,
        hoje: L.filter(function(x){ return x.bucket === 'hoje'; }).length,
        reAn: reAn,
        an: L.filter(function(x){ var e = semAcentoSafe(x.etapa); return e.indexOf('analise') >= 0 && e.indexOf('re-analise') < 0; }).length,
        min: L.filter(function(x){ return semAcentoSafe(x.etapa).indexOf('minuta') >= 0; }).length,
        rev: L.filter(function(x){ return semAcentoSafe(x.etapa).indexOf('revisao') >= 0; }).length
      };
    }).sort(function(a, b){ return b.docs - a.docs; });

    res.matriz = res.naturezas.filter(function(n){ return n.docs >= 3; }).slice(0, 12).map(function(n){
      var cands = elegiveisAnalise.map(function(pf){
        var expAn = (pf.analiseNat && pf.analiseNat[n.nat]) || 0;
        if (expAn < minExpAnalise) return null;
        var nm = pf.natMap[n.nat];
        var taxaRef = fvTaxaSuavizada(nm, pf.taxa6m, 10);
        var m = mesaPorNorm[pf.norm];
        return {
          nome: pf.nome,
          curto: pf.nome.split(' ')[0],
          expAn: expAn,
          n6m: nm ? nm.n : 0,
          taxa: taxaRef,
          wip: m ? m.docs : 0,
          teto: m ? m.bateuTeto : false
        };
      }).filter(Boolean).sort(function(a, b){
        if (Math.abs(a.taxa - b.taxa) > 0.6) return a.taxa - b.taxa;
        if (a.teto !== b.teto) return a.teto ? 1 : -1;
        return a.wip - b.wip || b.expAn - a.expAn;
      });

      var livres = cands.filter(function(c){ return !c.teto; });
      var baseTit = livres.length ? livres : cands;
      var titulares = baseTit.slice(0, 2);
      var reserva = cands.filter(function(c){ return titulares.indexOf(c) < 0 && !c.teto; }).slice(0, 1);
      if (!reserva.length) reserva = cands.filter(function(c){ return titulares.indexOf(c) < 0; }).slice(0, 1);
      var melhorTaxa = cands.length ? cands[0].taxa : 0;
      var evitar = cands.filter(function(c){ return c.n6m >= 15 && (c.taxa >= 7 || (melhorTaxa <= 3 && c.taxa >= melhorTaxa * 2.5 && c.taxa >= 5)); });

      var alerta = '';
      if (!cands.length) alerta = 'Sem titular com ' + minExpAnalise + '+ análises no histórico — encaminhar à gestão';
      else if (n.venc > 0) alerta = plural(n.venc, 'vencido', 'vencidos') + ' · prioridade imediata';
      else if (n.reAn >= 4 && n.reAn >= n.docs * 0.4) alerta = Math.round(n.reAn * 100 / n.docs) + '% em Re-Análise · padronizar check';
      else if (n.hoje > 0) alerta = (n.hoje === 1 ? '1 vence hoje' : n.hoje + ' vencem hoje');
      else alerta = 'Enviar em lotes de 3–5 iguais';

      var motivoNeutro = titulares.length
        ? 'Já analisaram bastante desse tipo (' + titulares.map(function(x){ return x.curto + ': ' + x.expAn; }).join(', ') + ')' +
          (titulares.some(function(x){ return !x.teto; }) ? ' e estão com a mesa mais leve' : ', mas a mesa já está cheia') +
          '. Mande em grupos de 3 a 5 do mesmo tipo.'
        : 'Ninguém tem ' + minExpAnalise + ' ou mais análises desse tipo no histórico; decisão sua.';

      return {
        nat: n.nat,
        docs: n.docs,
        venc: n.venc,
        titulares: titulares,
        reserva: reserva,
        evitar: evitar,
        alerta: alerta,
        motivoNeutro: motivoNeutro
      };
    });

    // Bloco Coringa da Minuta (Alton)
    var coringas = res.colaboradores.filter(function(c){ return c.soMinuta; });
    if (!coringas.length && soMinutaList.length) {
      Object.keys(perfis).forEach(function(k){
        if (fvEhSoMinuta(perfis[k].nome, soMinutaList)) {
          coringas.push({ nome: perfis[k].nome, curto: perfis[k].nome.split(' ')[0], docs: 0, perfil: perfis[k] });
        }
      });
    }
    var coringa = coringas.length ? coringas[0] : null;
    if (coringa) {
      var corPf = coringa.perfil || acharPerfil(coringa.nome);
      var gruposCor = {};
      unicos.forEach(function(d){
        if (semAcentoSafe(d.etapa).indexOf('minuta') < 0) return;
        if (d.de > 3) return;
        var origMesa = mesaPorNorm[semAcentoSafe(d.usr)];
        if (!origMesa || origMesa.soMinuta || origMesa.ehRevisor) return;
        var origPf = origMesa.perfil;
        var fazAnalise = origMesa.cntAn > 0 || (origPf && origPf.stages && origPf.stages.analise >= 20);
        if (!fazAnalise) return;
        var corExpMin = (corPf && corPf.minutaNat) ? (corPf.minutaNat[d.nat] || 0) : null;
        if (corPf && corPf.minutaNat && Object.keys(corPf.minutaNat).length && corExpMin < minExpAnalise) return;

        var gk = origMesa.nome + '|' + d.nat;
        if (!gruposCor[gk]) {
          gruposCor[gk] = {
            origem: origMesa.nome,
            origemCurto: origMesa.curto,
            destino: coringa.nome,
            destinoCurto: coringa.curto,
            nat: d.nat,
            itens: [],
            vencidos: 0,
            corExpMin: corExpMin
          };
        }
        gruposCor[gk].itens.push(d);
        if (d.bucket === 'vencido' || d.bucket === 'hoje') gruposCor[gk].vencidos++;
      });

      res.trocaCoringa = Object.keys(gruposCor).map(function(k){
        var g = gruposCor[k];
        g.itens.sort(function(a, b){ return ((a.diffVenc == null ? 999 : a.diffVenc) - (b.diffVenc == null ? 999 : b.diffVenc)) || a.c.localeCompare(b.c); });
        g.docs = g.itens.length;
        g.codigos = g.itens.map(function(x){ return x.c; });
        var expTxt = g.corExpMin != null ? (' (' + g.corExpMin + ' minutas dessa natureza no histórico)') : '';
        g.motivoNeutro = g.destinoCurto + ' hoje só faz minuta' + (g.corExpMin != null ? ' e já fez ' + g.corExpMin + ' desse tipo' : '') + '. Ficando com ' + (g.docs === 1 ? 'esta (recente, até 3 dias na etapa)' : 'estas ' + g.docs + ' (recentes, até 3 dias na etapa)') + ', ' + g.origemCurto + ' ganha tempo para analisar.';
        return g;
      }).sort(function(a, b){ return b.docs - a.docs || b.vencidos - a.vencidos; });
    }

    // 0.40.1 — Remanejamento concreto de Análises recentes (<= 2d na etapa) de mesas acima do teto WIP para mesas com folga e experiência comprovada
    var jaTrocados = {};
    res.trocaCoringa.forEach(function(g){ g.codigos.forEach(function(c){ jaTrocados[c] = 1; }); });
    var minGeralH = (hist && hist.minGeral) || 18, minNatH = (hist && hist.minNat) || {};
    function pesoMin(d){ return minNatH[d.nat] || minGeralH; }
    var pesosTodos = unicos.map(pesoMin);
    var pesoTipico = medianaSafe(pesosTodos) || minGeralH;
    var capacidadeMin = tetoWip * pesoTipico; // mesma ideia do teto de docs, mas em minutos
    res.capacidadeMin = capacidadeMin;
    var saidasCoringa = {};
    res.trocaCoringa.forEach(function(g){ var k = semAcentoSafe(g.origem); saidasCoringa[k] = (saidasCoringa[k] || 0) + g.docs; });
    res.colaboradores.forEach(function(c){
      c.docsPos = c.docs - (saidasCoringa[c.norm] || 0);
      var mesa = unicos.filter(function(d){ return semAcentoSafe(d.usr) === c.norm; });
      c.minTotal = mesa.reduce(function(a, d){ return a + pesoMin(d); }, 0);
      c.cargaMin = mesa.filter(function(d){ return !jaTrocados[d.c] && semAcentoSafe(d.etapa).indexOf('revisao') < 0; }).reduce(function(a, d){ return a + pesoMin(d); }, 0);
      c.folga = (c.soMinuta || c.ehRevisor) ? 0 : (capacidadeMin - c.cargaMin); // minutos livres (negativo = mesa cheia)
      var ratio = capacidadeMin ? c.cargaMin / capacidadeMin : 0;
      c.cargaNivel = ratio < 0.7 ? 'leve' : (ratio <= 1 ? 'normal' : (ratio <= 1.5 ? 'acima do normal' : 'bem acima do normal'));
      c.recebe = 0; c.cede = 0;
    });

    function etapaAnalise(d){ var e = semAcentoSafe(d.etapa); return e.indexOf('analise') >= 0; }
    function receptoresDe(nat, origNorm){
      return elegiveisAnalise.map(function(pf){
        var m = mesaPorNorm[pf.norm];
        var expAn = (pf.analiseNat && pf.analiseNat[nat]) || 0;
        if (!m || m.norm === origNorm || expAn < minExpAnalise) return null;
        var nm = pf.natMap[nat];
        return { m: m, pf: pf, expAn: expAn, taxa: fvTaxaSuavizada(nm, pf.taxa6m, 10) };
      }).filter(Boolean);
    }

    var pool = {};
    res.colaboradores.forEach(function(c){
      if (c.soMinuta || c.ehRevisor) return;
      var excesso = c.cargaMin - capacidadeMin; // minutos acima do que cabe na mesa
      if (excesso <= 0) return;
      var cands = unicos.filter(function(d){
        return semAcentoSafe(d.usr) === c.norm && etapaAnalise(d) && d.de <= 2 && !jaTrocados[d.c];
      });
      cands.forEach(function(d){ d._temRec = receptoresDe(d.nat, c.norm).some(function(r){ return r.m.folga > 0 && !r.m.bateuTeto; }); });
      cands.sort(function(a, b){
        if (a._temRec !== b._temRec) return a._temRec ? -1 : 1;
        return a.de - b.de || ((a.diffVenc == null ? 999 : a.diffVenc) - (b.diffVenc == null ? 999 : b.diffVenc)) || a.c.localeCompare(b.c);
      });
      var sel = [], somaSel = 0;
      for (var q = 0; q < cands.length && somaSel < excesso; q++) { sel.push(cands[q]); somaSel += pesoMin(cands[q]); }
      res.remanejamentoExcesso.push({ nome: c.nome, curto: c.curto, docsPos: c.docsPos, excessoMin: Math.round(excesso), cedidosMin: Math.round(somaSel), cedidos: sel.length, recentes: cands.length });
      sel.forEach(function(d){
        (pool[d.nat] = pool[d.nat] || []).push({ d: d, origem: c });
      });
    });

    var gruposRem = {};
    Object.keys(pool).forEach(function(nat){
      var fila = pool[nat];
      fila.sort(function(a, b){ return ((a.d.diffVenc == null ? 999 : a.d.diffVenc) - (b.d.diffVenc == null ? 999 : b.d.diffVenc)) || a.d.c.localeCompare(b.d.c); });
      while (fila.length) {
        var origemNorm = fila[0].origem.norm;
        var recs = receptoresDe(nat, origemNorm).filter(function(r){ return r.m.folga > 0 && !r.m.bateuTeto; });
        if (!recs.length) { fila.forEach(function(x){ res.remanejamentoSemDestino.push(x.d); }); break; }
        recs.sort(function(a, b){
          if (Math.abs(a.taxa - b.taxa) > 0.6) return a.taxa - b.taxa;
          return (b.m.folga - a.m.folga) || (b.expAn - a.expAn);
        });
        var r = recs[0];
        var take = [];
        var somaTake = 0;
        for (var i = 0; i < fila.length && take.length < 5; i++) {
          if (fila[i].origem.norm === r.m.norm) continue;
          var wi = pesoMin(fila[i].d);
          if (somaTake + wi > r.m.folga) break;
          take.push(i); somaTake += wi;
        }
        if (!take.length) { fila.forEach(function(x){ res.remanejamentoSemDestino.push(x.d); }); break; }
        var itens = [];
        for (var t = take.length - 1; t >= 0; t--) itens.unshift(fila.splice(take[t], 1)[0]);
        itens.forEach(function(x){
          var gk = x.origem.nome + '|' + r.m.nome + '|' + nat;
          if (!gruposRem[gk]) gruposRem[gk] = { origem: x.origem.nome, origemCurto: x.origem.curto, destino: r.m.nome, destinoCurto: r.m.curto, nat: nat, itens: [], vencidos: 0, destExp: r.expAn, destDocs: r.m.docsPos, destNivel: r.m.cargaNivel, origemNivel: x.origem.cargaNivel };
          gruposRem[gk].itens.push(x.d);
          if (x.d.bucket === 'vencido' || x.d.bucket === 'hoje') gruposRem[gk].vencidos++;
          x.origem.cede++;
        });
        r.m.folga -= itens.reduce(function(a, x){ return a + pesoMin(x.d); }, 0); r.m.recebe += itens.length;
      }
    });

    res.remanejamentoAnalise = Object.keys(gruposRem).map(function(k){
      var g = gruposRem[k];
      g.itens.sort(function(a, b){ return ((a.diffVenc == null ? 999 : a.diffVenc) - (b.diffVenc == null ? 999 : b.diffVenc)) || a.c.localeCompare(b.c); });
      g.docs = g.itens.length;
      g.codigos = g.itens.map(function(x){ return x.c; });
      g.minutos = Math.round(g.itens.reduce(function(a, x){ return a + pesoMin(x); }, 0));
      return g;
    }).sort(function(a, b){ return b.docs - a.docs || b.vencidos - a.vencidos; });
    res.remanejamentoSemDestino.sort(function(a, b){ return a.c.localeCompare(b.c); });

    // 0.40.1 — uma linha por par "de quem para quem" (lista do TI)
    function juntarPares(grupos, tipo){
      var m = {}, ordem = [];
      grupos.forEach(function(g){
        var k = g.origem + '|' + g.destino;
        if (!m[k]) { m[k] = { origem: g.origem, origemCurto: g.origemCurto, destino: g.destino, destinoCurto: g.destinoCurto, itens: [], porNat: [], exp: {}, destNivel: g.destNivel, origemNivel: g.origemNivel, vencidos: 0, tipo: tipo }; ordem.push(k); }
        var q = m[k];
        g.itens.forEach(function(d){ q.itens.push(d); });
        q.porNat.push({ nat: g.nat, n: g.docs });
        q.exp[g.nat] = g.destExp != null ? g.destExp : g.corExpMin;
        q.vencidos += g.vencidos;
      });
      return ordem.map(function(k){
        var q = m[k];
        q.itens.sort(function(a, b){ return ((a.diffVenc == null ? 999 : a.diffVenc) - (b.diffVenc == null ? 999 : b.diffVenc)) || a.c.localeCompare(b.c); });
        q.docs = q.itens.length;
        q.codigos = q.itens.map(function(x){ return x.c; });
        q.natTxt = q.porNat.map(function(n){ return n.n + ' de ' + n.nat; }).join(' · ');
        if (tipo === 'minuta') {
          q.motivoNeutro = q.destinoCurto + ' hoje só faz minuta e já fez bastante desses tipos. Ficando com ' + (q.docs === 1 ? 'esta (recente, até 3 dias na etapa)' : 'estas ' + q.docs + ' (recentes, até 3 dias na etapa)') + ', ' + q.origemCurto + ' ganha tempo para analisar.';
        } else {
          q.motivoNeutro = q.destinoCurto + ' já analisou ' + q.porNat.map(function(n){ return q.exp[n.nat] + ' de ' + n.nat; }).join('; ') + ' e está com a mesa ' + (q.destNivel || 'mais leve') + '. ' + q.origemCurto + ' está com a mesa ' + (q.origemNivel || 'cheia') + '. ' + (q.docs === 1 ? 'Este é recente' : 'Estes ' + q.docs + ' são recentes') + ' (até 2 dias na etapa).';
        }
        return q;
      }).sort(function(a, b){ return b.docs - a.docs; });
    }
    res.paresMinuta = juntarPares(res.trocaCoringa, 'minuta');
    res.paresAnalise = juntarPares(res.remanejamentoAnalise, 'analise');

    return res;
  }

  // 5) Texto copiável com motivos neutros
  function fvTextoRemanejamento(res, meta){
    meta = meta || {};
    var dtBr = fmtDtBr(meta.hojeIso || hojeIsoPadrao());
    var L = [];
    L.push('LISTA DE REMANEJAMENTO (RI) — ' + dtBr + ' — para o TI mover entre mesas');
    L.push('Base: ' + res.total + ' protocolos vigentes. Prazo conferido pelos 20 dias úteis a partir do Ingresso.');
    L.push('Critério: só mudam de mesa protocolos recentes (até 2 dias na etapa; minutas até 3). Os parados há mais tempo ficam com quem está com eles. Quem recebe já fez aquele tipo antes e está com a mesa mais leve. As horas são estimativa pelo histórico da equipe.');
    L.push('');

    L.push('PARTE 1 — MINUTAS QUE PASSAM PARA QUEM SÓ FAZ MINUTA');
    if (res.paresMinuta && res.paresMinuta.length) {
      res.paresMinuta.forEach(function(g, i){
        L.push((i + 1) + '. De ' + g.origemCurto + ' para ' + g.destinoCurto + ' — ' + plural(g.docs, 'minuta', 'minutas') + ' (' + g.natTxt + ')');
        L.push('   Protocolos: ' + g.codigos.join(', '));
        L.push('   Por quê: ' + g.motivoNeutro);
      });
    } else {
      L.push('• Nenhuma minuta recente para passar.');
    }
    L.push('');

    L.push('PARTE 2 — ANÁLISES RECENTES QUE SAEM DE MESA CHEIA PARA MESA COM ESPAÇO');
    if (res.paresAnalise && res.paresAnalise.length) {
      res.paresAnalise.forEach(function(g, i){
        L.push((i + 1) + '. De ' + g.origemCurto + ' para ' + g.destinoCurto + ' — ' + plural(g.docs, 'análise', 'análises') + ' (' + g.natTxt + ')');
        L.push('   Protocolos: ' + g.codigos.join(', '));
        L.push('   Por quê: ' + g.motivoNeutro);
      });
      if (res.remanejamentoSemDestino && res.remanejamentoSemDestino.length) L.push('• Sem ninguém com espaço e experiência (decisão sua): ' + res.remanejamentoSemDestino.map(function(x){ return x.c; }).join(', '));
    } else {
      L.push('• Nenhuma mesa cheia com análise recente para passar.');
    }
    L.push('');

    L.push('PARTE 3 — PROCESSO NOVO QUE CHEGAR: PARA QUEM MANDAR, POR TIPO');
    if (res.matriz && res.matriz.length) {
      res.matriz.forEach(function(m, i){
        var dest = m.titulares.length ? m.titulares.map(function(x){ return x.curto; }).join(' ou ') : 'decisão sua';
        var rsv = m.reserva.length ? (' (se não puder: ' + m.reserva.map(function(x){ return x.curto; }).join(', ') + ')') : '';
        L.push((i + 1) + '. ' + m.nat + ' (hoje ' + m.docs + ' na fila' + (m.venc ? ', ' + plural(m.venc, 'vencido', 'vencidos') : '') + '): ' + dest + rsv);
        L.push('   Por quê: ' + m.motivoNeutro);
      });
    }
    return L.join('\n');
  }

  // 6) PDF Editorial A4 (Completo ou Individual por colaborador)
  function fvRenderCodPillsPrint(itens){
    return itens.map(function(d){
      var u = d.bucket === 'vencido' || d.bucket === 'hoje';
      var tag = d.bucket === 'vencido' ? 'venc.' : d.bucket === 'hoje' ? 'hoje' : (d.venc ? fmtDiaCurto(d.venc) : (Math.round(d.de) + 'd'));
      return '<span class="pill-c' + (u ? ' u' : '') + '"><b>' + escSafe(d.c) + '</b> <small>' + escSafe(tag) + '</small></span>';
    }).join('');
  }

  function fvHtmlImpressao(res, hist, meta, filtroPessoaNorm){
    meta = meta || {};
    var dtBr = fmtDtBr(meta.hojeIso || hojeIsoPadrao());
    var ms = (hist && hist.meses && hist.meses.length) ? (hist.meses[0] + ' a ' + hist.meses[hist.meses.length - 1]) : 'sem histórico';

    var css = '@page{size:A4 portrait;margin:9mm 10mm}*{box-sizing:border-box;margin:0;padding:0}' +
      'body{font-family:"Segoe UI",Tahoma,Arial,sans-serif;color:#1E293B;background:#E2E8F0;font-size:8.8pt;line-height:1.32;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      '.bar{background:#1B365D;color:#fff;padding:9px 16px;display:flex;justify-content:space-between;align-items:center;font-size:9.5pt;position:sticky;top:0;z-index:10}' +
      '.bar button{background:#FC6506;color:#fff;border:0;border-radius:5px;padding:6px 14px;font-weight:700;cursor:pointer}' +
      '.page{width:210mm;min-height:297mm;margin:10px auto;background:#fff;padding:10mm 11mm;box-shadow:0 2px 10px rgba(15,23,42,.15);display:flex;flex-direction:column;justify-content:space-between;page-break-after:always;break-after:page}' +
      '.page:last-child{page-break-after:auto;break-after:auto}' +
      '@media print{body{background:#fff}.bar{display:none}.page{width:auto;min-height:277mm;margin:0;padding:0;box-shadow:none}}' +
      '.hdr{border-bottom:3px solid #FC6506;padding-bottom:6px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:flex-end;gap:12px}' +
      '.tag{display:inline-block;background:#1B365D;color:#fff;font-size:7.2pt;font-weight:700;letter-spacing:.5px;padding:2px 7px;border-radius:3px;text-transform:uppercase;margin-bottom:3px}.tag.or{background:#FC6506}' +
      '.hdr h1{font-size:14.5pt;color:#1B365D;line-height:1.15}.sub{font-size:8.2pt;color:#475569;margin-top:2px}.hdr-r{text-align:right;font-size:7.8pt;color:#475569;white-space:nowrap}' +
      '.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin-bottom:8px}' +
      '.kpi{border:1px solid #CBD5E1;border-top:3px solid #1B365D;border-radius:5px;padding:6px 8px;background:#F8FAFC}.kpi.ok{border-top-color:#15803D;background:#F0FDF4}.kpi.warn{border-top-color:#B45309;background:#FFFBEB}.kpi.alert{border-top-color:#B91C1C;background:#FEF2F2}' +
      '.kpi .l{font-size:7pt;text-transform:uppercase;color:#475569;font-weight:700}.kpi .v{font-size:13pt;font-weight:800;color:#0F172A;margin:1px 0}.kpi .s{font-size:7.2pt;color:#475569}' +
      'h2{font-size:9.3pt;color:#1B365D;border-left:3.5px solid #FC6506;padding-left:6px;margin:7px 0 5px;text-transform:uppercase;letter-spacing:.3px}' +
      '.banner{background:#1B365D;color:#fff;padding:6px 10px;border-radius:5px;border-left:5px solid #FC6506;font-size:8.2pt;margin-bottom:7px}.banner strong{color:#FDE68A}' +
      '.step{border:1px solid #CBD5E1;border-radius:6px;padding:7px 9px;margin-bottom:7px;background:#F8FAFC;break-inside:avoid}' +
      '.step.u{border-color:#FECACA;background:#FEF2F2}.step.p{border-color:#FDE68A;background:#FFFBEB}' +
      '.step-h{display:flex;align-items:center;gap:7px;margin-bottom:5px;font-size:9pt;font-weight:700;color:#1B365D}' +
      '.num{width:19px;height:19px;border-radius:50%;display:inline-grid;place-items:center;background:#1B365D;color:#fff;font-size:8pt;font-weight:800;flex:none}' +
      '.step.u .num{background:#B91C1C}.step.p .num{background:#B45309}' +
      '.step-h .cnt{margin-left:auto;font-size:7.6pt;color:#475569;font-weight:600}' +
      '.lot{margin-top:5px;padding-top:5px;border-top:1px dashed #CBD5E1}.lot:first-of-type{margin-top:0;padding-top:0;border-top:0}' +
      '.lot-t{font-size:8.1pt;font-weight:700;color:#0F172A;margin-bottom:3px;display:flex;justify-content:space-between}' +
      '.pills{display:flex;flex-wrap:wrap;gap:4px}.pill-c{display:inline-block;border:1px solid #CBD5E1;background:#fff;border-radius:4px;padding:1.5px 5px;font-size:7.6pt;font-variant-numeric:tabular-nums}.pill-c small{color:#64748B;font-size:6.8pt}.pill-c.u{border-color:#FCA5A5;background:#FFF5F5;color:#991B1B}' +
      '.g2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.box{border:1px solid #CBD5E1;border-radius:5px;padding:7px 9px;background:#fff}.box h3{font-size:8.2pt;color:#1B365D;margin-bottom:4px;text-transform:uppercase}' +
      'table{width:100%;border-collapse:collapse;font-size:7.6pt;margin-bottom:5px}th,td{border:1px solid #CBD5E1;padding:3px 5px;text-align:left;vertical-align:top}th{background:#1B365D;color:#fff;font-size:7.2pt}tr:nth-child(even) td{background:#F8FAFC}.numc{text-align:right}' +
      '.chk{list-style:none;padding-left:0}.chk li{padding-left:14px;position:relative;margin-bottom:3px;font-size:8pt}.chk li::before{content:"☐";position:absolute;left:0;top:-1px;font-weight:700;color:#1B365D}' +
      '.ftr{border-top:1px solid #CBD5E1;padding-top:4px;margin-top:6px;display:flex;justify-content:space-between;font-size:7pt;color:#64748B}';

    var pages = [];
    var lG = hist && hist.loteGeral, aG = hist && hist.altGeral;

    if (!filtroPessoaNorm) {
      pages.push(
        '<section class="page"><div>' +
        '<div class="hdr"><div><span class="tag">Gestão · Fila Viva</span><h1>Plano do dia: quem passa o quê</h1><div class="sub">Foto de ' + escSafe(dtBr) + ' · ' + res.total + ' protocolos únicos · base histórica ' + escSafe(ms) + '</div></div><div class="hdr-r"><strong>CRCO · RI</strong><br>Painel SGQ v' + FV_VER + '</div></div>' +
        '<div class="kpis">' +
          '<div class="kpi"><div class="l">Fila Única (RI)</div><div class="v">' + res.total + '</div><div class="s">' + res.filaAnalise + ' Anál. · ' + res.filaReanalise + ' Re-An. · ' + res.filaMinuta + ' Min.</div></div>' +
          '<div class="kpi alert"><div class="l">Vencidos ou até 3 d.u.</div><div class="v">' + (res.vencidos + res.hoje + res.em3d) + '</div><div class="s">' + res.vencidos + ' venc. · ' + res.hoje + ' hoje · ' + res.em3d + ' em 1–3d</div></div>' +
          '<div class="kpi warn"><div class="l">Em revisão</div><div class="v">' + res.filaRevisao + '</div><div class="s">Parados há 5+ dias: ' + res.parados5d + '</div></div>' +
          '<div class="kpi ok"><div class="l">Um tipo por vez (6m)</div><div class="v">' + (lG && lG.medMin != null ? f1Str(lG.medMin) + ' min' : '—') + '</div><div class="s">vs ' + (aG && aG.medMin != null ? f1Str(aG.medMin) + ' min' : '—') + ' alternado</div></div>' +
        '</div>' +
        '<div class="banner"><strong>Como ler:</strong> só mudam de mesa os protocolos recentes; os parados há mais tempo ficam com quem está. Quem recebe já fez aquele tipo antes. Prazo conferido em 20 dias úteis desde o Ingresso. Horas são estimativa pelo histórico da equipe.</div>' +
        '<h2>1. Minutas que passam para quem só faz minuta</h2>' +
        (res.paresMinuta.length ?
          '<table><thead><tr><th>De &rarr; Para</th><th>Tipos</th><th class="numc">Qtd</th><th>Protocolos</th><th>Motivo</th></tr></thead><tbody>' +
          res.paresMinuta.map(function(g){
            return '<tr><td><b>' + escSafe(g.origemCurto) + ' &rarr; ' + escSafe(g.destinoCurto) + '</b></td><td>' + escSafe(g.natTxt) + '</td><td class="numc">' + g.docs + '</td><td>' + escSafe(g.codigos.join(', ')) + '</td><td>' + escSafe(g.motivoNeutro) + '</td></tr>';
          }).join('') + '</tbody></table>' :
          '<p style="font-size:8pt;margin-bottom:6px">Nenhuma minuta recente para passar.</p>') +
        '<h2>2. Análises recentes: de mesa cheia para mesa com espaço</h2>' +
        (res.paresAnalise.length ?
          '<table><thead><tr><th>De &rarr; Para</th><th>Tipos</th><th class="numc">Qtd</th><th>Protocolos</th><th>Motivo</th></tr></thead><tbody>' +
          res.paresAnalise.map(function(g){
            return '<tr><td><b>' + escSafe(g.origemCurto) + ' &rarr; ' + escSafe(g.destinoCurto) + '</b></td><td>' + escSafe(g.natTxt) + '</td><td class="numc">' + g.docs + '</td><td>' + escSafe(g.codigos.join(', ')) + '</td><td>' + escSafe(g.motivoNeutro) + '</td></tr>';
          }).join('') + '</tbody></table>' + (res.remanejamentoSemDestino.length ? '<p style="font-size:7.6pt;margin-bottom:6px">Sem ninguém com espaço e experiência (você decide): ' + escSafe(res.remanejamentoSemDestino.map(function(x){ return x.c; }).join(', ')) + '</p>' : '') :
          '<p style="font-size:8pt;margin-bottom:6px">Nenhuma mesa cheia com análise recente para passar.</p>') +
        '<h2>3. Processo novo que chegar: para quem mandar</h2>' +
        '<table><thead><tr><th>Natureza</th><th class="numc">Fila</th><th class="numc">Venc.</th><th>Direcionar para</th><th>Reserva</th><th>Motivo operacional</th></tr></thead><tbody>' +
        res.matriz.slice(0, 9).map(function(m){
          var tit = m.titulares.length ? m.titulares.map(function(x){ return '<b>' + escSafe(x.curto) + '</b> (' + x.expAn + ' an.)'; }).join(', ') : 'Gestão';
          var rsv = m.reserva.length ? m.reserva.map(function(x){ return escSafe(x.curto); }).join(', ') : '—';
          return '<tr><td><b>' + escSafe(m.nat) + '</b></td><td class="numc">' + m.docs + '</td><td class="numc">' + m.venc + '</td><td>' + tit + '</td><td>' + rsv + '</td><td>' + escSafe(m.alerta) + '</td></tr>';
        }).join('') +
        '</tbody></table>' +
        '</div><div class="ftr"><span>CRCO · SGQ · Gerado em memória (sem gravação)</span><span>Página 1</span></div></section>'
      );
    }

    var alvos = res.colaboradores.filter(function(c){
      if (filtroPessoaNorm) return c.norm === filtroPessoaNorm;
      return c.docs >= 3 || c.soMinuta;
    });

    alvos.forEach(function(c, idx){
      var pf = c.perfil;
      var at = c.ataque;
      var errs = pf ? pf.topErros : [];
      var pagNum = filtroPessoaNorm ? 1 : (2 + idx);
      var LIMP = 10, vis2 = at.n2 ? Math.max(0, LIMP - at.n1) : 0, p2 = at.passo2.slice(0, vis2), mostr = at.n1 + p2.length, lotesP = [], qP = 0;
      at.lotes.forEach(function(l){ if (mostr + qP < LIMP) { lotesP.push(l); qP += l.itens.length; } });
      var foraP = at.n2 + at.n3 - p2.length - qP;
      var tagTxt = c.soMinuta ? 'Lista do dia · só faz minuta' : (c.ehRevisor ? 'Lista do dia · revisão' : 'Lista do dia');

      pages.push(
        '<section class="page"><div>' +
        '<div class="hdr"><div><span class="tag or">' + tagTxt + '</span><h1>' + escSafe(c.nome) + '</h1><div class="sub">Mesa de ' + escSafe(dtBr) + ': <b>' + c.docs + ' protocolos</b> (' + escSafe(c.etapasTxt) + ')</div></div><div class="hdr-r"><strong>' + escSafe(c.status) + '</strong><br>' + (pf && pf.lote && pf.lote.n >= 10 ? 'Tempo médio entre atos: ' + f1Str(pf.lote.medMin) + ' min' : '') + '</div></div>' +
        '<div class="kpis">' +
          '<div class="kpi ' + (at.n1 ? 'alert' : 'ok') + '"><div class="l">Faça primeiro</div><div class="v">' + at.n1 + '</div><div class="s">Vencido ou até 3 d.u.</div></div>' +
          '<div class="kpi ' + (at.n2 ? 'warn' : 'ok') + '"><div class="l">Depois</div><div class="v">' + at.n2 + '</div><div class="s">Parados há 5+ dias</div></div>' +
          '<div class="kpi ok"><div class="l">Por último</div><div class="v">' + at.n3 + '</div><div class="s">Um tipo por vez</div></div>' +
          '<div class="kpi"><div class="l">Tempo entre atos</div><div class="v">' + (pf && pf.lote && pf.lote.medMin != null ? f1Str(pf.lote.medMin) + ' min' : '—') + '</div><div class="s">Média dos últimos 6 meses</div></div>' +
        '</div>' +

        '<div class="step u"><div class="step-h"><span class="num">1</span><span>Faça primeiro — vencidos ou vencendo em até 3 dias úteis</span><span class="cnt">' + plural(at.n1, 'protocolo', 'protocolos') + '</span></div>' +
          (at.n1 ? '<div class="pills">' + fvRenderCodPillsPrint(at.passo1) + '</div>' : '<div style="font-size:7.8pt;color:#475569">Nada vencido ou vencendo na sua mesa.</div>') +
        '</div>' +

        (p2.length ? '<div class="step p"><div class="step-h"><span class="num">2</span><span>Depois — parados há 5 dias ou mais</span><span class="cnt">' + plural(p2.length, 'protocolo', 'protocolos') + '</span></div><div class="pills">' + fvRenderCodPillsPrint(p2) + '</div></div>' : '') +

        '<div class="step"><div class="step-h"><span class="num">' + (p2.length ? '3' : '2') + '</span><span>Por último — faça em sequência, um tipo de cada vez</span><span class="cnt">' + plural(qP, 'protocolo', 'protocolos') + '</span></div>' +
          (lotesP.length ? lotesP.map(function(l){
            return '<div class="lot"><div class="lot-t"><span>' + escSafe(l.nat) + (l.sub ? ' · Bloco ' + l.sub : '') + '</span><span>' + plural(l.itens.length, 'protocolo', 'protocolos') + '</span></div><div class="pills">' + fvRenderCodPillsPrint(l.itens) + '</div></div>';
          }).join('') + (foraP > 0 ? '<div class="lot"><div class="lot-t"><span>+ ' + plural(foraP, 'protocolo', 'protocolos') + ' desta mesa no painel, em "Ver o resto da mesa"</span></div></div>' : '') : '<div style="font-size:7.8pt;color:#475569">Todos os protocolos já estão nos passos acima.</div>') +
        '</div>' +

        '<div class="g2">' +
          '<div class="box"><h3>Confira antes de avançar</h3><ul class="chk">' +
            (errs.length ? errs.map(function(e){ return '<li><b>' + escSafe(e.cat) + '</b> (' + e.q + ' no último semestre)</li>'; }).join('') : '<li>Conferir partes, valores, anexos GED e atos da OS antes de avançar etapa.</li>') +
          '</ul></div>' +
          '<div class="box"><h3>Dica de ritmo</h3><p style="font-size:7.9pt;color:#334155">' +
            (at.dicaRitmo ? escSafe(at.dicaRitmo) + '<br>' : 'Agrupar 3 a 5 iguais evita troca de contexto e reduz erro.<br>') +
            (at.dicaHora ? escSafe(at.dicaHora) : 'Sempre que possível, concentrar atos complexos no bloco da tarde (14h–16h).') +
          '</p></div>' +
        '</div>' +
        '</div><div class="ftr"><span>CRCO · SGQ · Lista do dia gerada em ' + escSafe(dtBr) + '</span><span>Página ' + pagNum + '</span></div></section>'
      );
    });

    return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Lista do dia · Fila viva CRCO</title><style>' + css + '</style></head><body>' +
      '<div class="bar"><span><strong>CRCO · SGQ</strong> — Lista do dia A4 (' + pages.length + ' página' + (pages.length > 1 ? 's' : '') + ')</span><button onclick="window.print()">Salvar PDF / Imprimir (A4)</button></div>' +
      pages.join('') + '</body></html>';
  }

  function fvAbrirPdf(filtroPessoaNorm){
    if (!fvState.unicos.length) { toast('Suba primeiro as planilhas de Documentos Vigentes'); return; }
    var dAtual = fvMontarAtual();
    var html = fvHtmlImpressao(dAtual.res, dAtual.hist, { hojeIso: fvState.hojeIso }, filtroPessoaNorm || null);
    var w = window.open('', '_blank');
    if (!w) { toast('O navegador bloqueou a janela do PDF. Libere pop-ups deste site e tente de novo.'); return; }
    w.document.open(); w.document.write(html); w.document.close(); w.focus();
    setTimeout(function(){ try{ w.print(); }catch(e){} }, 400);
  }

  // 7) Leitura de arquivos no navegador (sem gravar no banco)
  function fvLerPacote(files){
    var lista = Array.prototype.slice.call(files || []).filter(function(f){ return /\.(xlsx|xls)$/i.test(f.name || ''); });
    if (!lista.length){ if (typeof toast === 'function') toast('Selecione uma ou mais planilhas .xlsx/.xls de Documentos Vigentes'); return; }
    if (typeof precisaXLSX !== 'function') return;
    precisaXLSX().then(function(){
      return Promise.all(lista.map(function(f){
        return f.arrayBuffer().then(function(buf){
          var wb = XLSX.read(buf, { type: 'array' }), ws = wb.Sheets[wb.SheetNames[0]];
          var rows = XLSX.utils.sheet_to_json(ws, { raw: true, defval: null });
          var cab = rows.length ? Object.keys(rows[0]) : (XLSX.utils.sheet_to_json(ws, { header: 1 })[0] || []);
          return { nome: f.name, rows: rows, ok: ehPlanilhaVigente(cab) };
        });
      }));
    }).then(function(lidos){
      var validos = lidos.filter(function(x){ return x.ok; });
      var ign = lidos.filter(function(x){ return !x.ok; }).map(function(x){ return x.nome; });
      if (!validos.length){ if (typeof toast === 'function') toast('Nenhuma planilha reconhecida como Documentos Vigentes (precisa das colunas Código e Etapa/Dias).'); return; }
      var hoje = hojeIsoPadrao();
      var proc = fvProcessarLinhas(validos, hoje, XLSX.SSF, (typeof state !== 'undefined' && state.extras) ? state.extras : []);
      fvState.arqs = proc.porArq;
      fvState.bruto = proc.bruto;
      fvState.dup = proc.dup;
      fvState.ignorados = proc.ignorados;
      fvState.unicos = proc.unicos;
      fvState.hojeIso = proc.hojeIso;
      fvState.em = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      renderFilaViva();
      if (typeof toast === 'function') toast('Fila viva atualizada: ' + proc.unicos.length + ' protocolos únicos' + (proc.dup ? ' (' + proc.dup + ' duplicados removidos)' : '') + (ign.length ? ' · ignorados: ' + ign.join(', ') : ''));
    }).catch(function(e){
      if (typeof toast === 'function') toast('Não consegui ler as planilhas: ' + (e && e.message ? e.message : 'erro'));
    });
  }

  function fvMontarAtual(){
    var hist = fvAnalisarHistorico(state, { mesesLim: 6 });
    var res = fvCalcularPainel(fvState.unicos, hist, FV_CFG);
    return { hist: hist, res: res };
  }

  function fvBindEvents(){
    if (fvState.eventsBound || typeof document === 'undefined') return;
    fvState.eventsBound = true;
    document.addEventListener('click', function(e){
      var t = e.target;
      if (!t || !t.closest || !t.closest('#tabFv')) return;
      if (t.closest('#fvDrop')) { var inp = $('fvFileIn'); if (inp) inp.click(); return; }
      var sb = t.closest('[data-fvsub]');
      if (sb) { fvState.subAba = sb.dataset.fvsub; renderFilaViva(); return; }
      var pb = t.closest('[data-fvpdf]');
      if (pb) { fvAbrirPdf(pb.dataset.fvpdf); return; }
      if (t.id === 'fvLimpar') {
        fvState.arqs = []; fvState.bruto = 0; fvState.dup = 0; fvState.unicos = []; fvState.em = null;
        renderFilaViva(); return;
      }
      if (t.id === 'fvCopiarRem') {
        if (!fvState.unicos.length) { toast('Suba primeiro as planilhas de Documentos Vigentes'); return; }
        var dados = fvMontarAtual();
        var txt = fvTextoRemanejamento(dados.res, { hojeIso: fvState.hojeIso });
        if (typeof copiarTexto === 'function') copiarTexto(txt, t);
        return;
      }
      if (t.id === 'fvImprimir') { fvAbrirPdf(null); return; }
    });
    document.addEventListener('change', function(e){
      var t = e.target;
      if (!t || !t.closest || !t.closest('#tabFv')) return;
      if (t.id === 'fvFileIn') { if (t.files && t.files.length) fvLerPacote(t.files); t.value = ''; }
    });
    document.addEventListener('dragover', function(e){ var d = e.target && e.target.closest && e.target.closest('#fvDrop'); if (d){ e.preventDefault(); d.classList.add('over'); } });
    document.addEventListener('dragleave', function(e){ var d = e.target && e.target.closest && e.target.closest('#fvDrop'); if (d) d.classList.remove('over'); });
    document.addEventListener('drop', function(e){
      var d = e.target && e.target.closest && e.target.closest('#fvDrop');
      if (!d) return;
      e.preventDefault(); d.classList.remove('over');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) fvLerPacote(e.dataTransfer.files);
    });
  }

  function fvChipsCodigos(itens){
    return '<div class="fv-cods">' + itens.map(function(d){
      var u = d.bucket === 'vencido' || d.bucket === 'hoje';
      var tag = d.bucket === 'vencido' ? 'venc.' : d.bucket === 'hoje' ? 'hoje' : (d.venc ? fmtDiaCurto(d.venc) : (Math.round(d.de) + 'd'));
      return '<button type="button" class="fv-cod' + (u ? ' v' : '') + '" data-prot="' + escSafe(d.c) + '" title="Ver ficha do protocolo">' + escSafe(d.c) + '<small>' + escSafe(tag) + '</small></button>';
    }).join('') + '</div>';
  }

  // 0.40.1: mostra só os 10 primeiros da mesa (urgentes sempre aparecem); o resto fica recolhido
  function fvHtmlPassos(at){
    var LIM = 10, mostrados = at.n1, restoN = 0;
    function passo(cls, num, titulo, cnt, corpo){ return '<div class="fv-step ' + cls + '"><div class="fv-step-h"><span class="fv-num">' + num + '</span><span>' + titulo + '</span><span class="fv-cnt">' + cnt + '</span></div>' + corpo + '</div>'; }
    function lotesHtml(ls){ return ls.map(function(l){ return '<div class="fv-lot"><div class="fv-lot-h"><span>' + escSafe(l.nat) + (l.sub ? ' · Bloco ' + l.sub : '') + '</span><span>' + l.itens.length + '</span></div>' + fvChipsCodigos(l.itens) + '</div>'; }).join(''); }
    var topo = [], resto = [];
    topo.push(passo('urg', 1, 'Faça primeiro (vencido ou vence em até 3 dias úteis)', at.n1, at.n1 ? fvChipsCodigos(at.passo1) : '<span class="hint" style="margin:0">Nada vencido ou vencendo.</span>'));
    var n2num = 2;
    if (at.n2) {
      var vis2 = Math.max(0, LIM - mostrados), a2 = at.passo2.slice(0, vis2), b2 = at.passo2.slice(vis2);
      if (a2.length) topo.push(passo('par', n2num, 'Depois (parados há 5 dias ou mais)', at.n2, fvChipsCodigos(a2)));
      if (b2.length) { resto.push(passo('par', n2num, 'Depois (continuação)', b2.length, fvChipsCodigos(b2))); restoN += b2.length; }
      mostrados += a2.length;
    }
    var n3num = at.n2 ? 3 : 2, topoL = [], restoL = [], qT = 0, qR = 0;
    at.lotes.forEach(function(l){ if (mostrados + qT < LIM) { topoL.push(l); qT += l.itens.length; } else { restoL.push(l); qR += l.itens.length; } });
    if (topoL.length) topo.push(passo('', n3num, 'Por último (faça em sequência, um tipo de cada vez)', qT, lotesHtml(topoL)));
    else if (!at.n1 && !at.n2) topo.push('<span class="hint" style="margin:0">Mesa vazia.</span>');
    if (restoL.length) { resto.push(passo('', n3num, 'Por último (continuação)', qR, lotesHtml(restoL))); restoN += qR; }
    return topo.join('') + (restoN ? '<details class="fv-resto"><summary>Ver o resto da mesa (' + restoN + ' protocolos)</summary>' + resto.join('') + '</details>' : '');
  }

  function renderFilaViva(){
    var el = $('tabFv'); if (!el) return;
    fvBindEvents();

    var h = [];
    if (!fvState.unicos.length) {
      h.push('<div class="drop fv-drop" id="fvDrop" tabindex="0" role="button" aria-label="Selecionar planilhas de Documentos Vigentes"><b>Solte aqui as planilhas de Documentos Vigentes (.xlsx)</b> ou clique para escolher<div class="hint" style="margin-top:6px">Leitura 100% em memória (nada vai para o banco, sem solicitante). O painel junta tudo, remove duplicados e gera a Ordem de Ataque em PDF.</div></div>');
      h.push('<input type="file" id="fvFileIn" accept=".xlsx,.xls" multiple hidden>');
      el.innerHTML = h.join('');
      return;
    }

    var dAtual = fvMontarAtual();
    var hist = dAtual.hist, res = dAtual.res;
    var textoRem = fvTextoRemanejamento(res, { hojeIso: fvState.hojeIso });

    h.push('<div class="fv-top">' +
      '<div class="fv-meta">' +
        '<span class="chip ok">✓ ' + res.total + ' protocolos únicos (' + escSafe(fvState.em || 'agora') + ')</span>' +
        '<span class="chip">' + res.vencidos + ' vencidos · ' + res.hoje + ' hoje · ' + res.parados5d + ' parados 5+d' + (res.idadeAbertoMed != null ? ' · idade na etapa: med ' + f1Str(res.idadeAbertoMed) + 'd / P90 ' + f1Str(res.idadeAbertoP90) + 'd' : '') + '</span>' +
      '</div>' +
      '<div class="fv-acts">' +
        '<button type="button" class="btn primary" id="fvImprimir">Gerar PDF Completo (A4)</button>' +
        '<button type="button" class="btn" id="fvCopiarRem">Copiar lista de remanejamento</button>' +
        '<button type="button" class="btn" id="fvLimpar">Trocar pacote</button>' +
      '</div></div>');
    h.push('<input type="file" id="fvFileIn" accept=".xlsx,.xls" multiple hidden>');

    h.push('<div class="seg" role="group" aria-label="Visão da fila viva" style="margin-bottom:14px">' +
      [['ataque','Lista do dia (' + res.colaboradores.length + ')'],['remanejamento','Para o TI (' + (res.paresMinuta.length + res.paresAnalise.length) + ' troca' + ((res.paresMinuta.length + res.paresAnalise.length) === 1 ? '' : 's') + ')'],['raiox','Resumo da fila']].map(function(a){
        return '<button type="button" class="segb" data-fvsub="' + a[0] + '" aria-pressed="' + (fvState.subAba === a[0]) + '">' + a[1] + '</button>';
      }).join('') +
      '</div>');

    if (fvState.subAba === 'ataque') {
      h.push('<div class="fv-grid">');
      res.colaboradores.forEach(function(c){
        var at = c.ataque, pf = c.perfil, errs = pf ? pf.topErros : [];
        h.push('<article class="fv-card">');
        h.push('<div class="fv-card-h"><div><h3>' + escSafe(c.nome) + '</h3><div class="fv-sub"><span class="pill ' + c.cls + '">' + escSafe(c.status) + '</span><span>' + c.docs + ' protocolos · mesa ' + escSafe(c.cargaNivel || '') + (c.venc ? ' · ' + plural(c.venc, 'vencido', 'vencidos') : '') + '</span></div></div>' +
          '<button type="button" class="btn sm" data-fvpdf="' + escSafe(c.norm) + '" title="Gerar PDF A4 só desta pessoa">PDF</button></div>');

        h.push(fvHtmlPassos(at));

        h.push('<div class="fv-chk">' +
          (at.dicaRitmo ? '<div><b>Ritmo:</b> ' + escSafe(at.dicaRitmo) + (at.dicaHora ? ' ' + escSafe(at.dicaHora) : '') + '</div>' : '') +
          '<div><b>Confira antes de avançar:</b> ' + (errs.length ? errs.map(function(e){ return escSafe(e.cat) + ' (' + e.q + ')'; }).join(' · ') : 'Partes, valores, anexos GED e atos da OS.') + '</div>' +
        '</div>');
        h.push('</article>');
      });
      h.push('</div>');
    } else if (fvState.subAba === 'remanejamento') {
      h.push('<div class="sub-h">1. Minutas que passam para quem só faz minuta</div>');
      if (res.paresMinuta.length) {
        h.push('<div style="display:grid;gap:10px;margin-bottom:14px">' + res.paresMinuta.map(function(g){
          return '<div class="fv-rem-card"><div class="fv-rem-h"><b>' + escSafe(g.origemCurto) + ' &rarr; ' + escSafe(g.destinoCurto) + '</b><span class="pill warn">' + plural(g.docs, 'minuta', 'minutas') + '</span></div>' +
            '<div class="hint" style="margin:0">' + escSafe(g.natTxt) + '</div>' + fvChipsCodigos(g.itens) +
            '<div class="hint" style="margin:0">' + escSafe(g.motivoNeutro) + '</div></div>';
        }).join('') + '</div>');
      } else {
        h.push('<p class="hint" style="margin-bottom:14px">Nenhuma minuta recente para passar.</p>');
      }

      h.push('<div class="sub-h">2. Análises recentes que saem de mesa cheia para mesa com espaço</div>');
      if (res.paresAnalise.length) {
        h.push('<div style="display:grid;gap:10px;margin-bottom:14px">' + res.paresAnalise.map(function(g){
          return '<div class="fv-rem-card"><div class="fv-rem-h"><b>' + escSafe(g.origemCurto) + ' &rarr; ' + escSafe(g.destinoCurto) + '</b><span class="pill warn">' + plural(g.docs, 'análise', 'análises') + '</span></div>' +
            '<div class="hint" style="margin:0">' + escSafe(g.natTxt) + '</div>' + fvChipsCodigos(g.itens) +
            '<div class="hint" style="margin:0">' + escSafe(g.motivoNeutro) + '</div></div>';
        }).join('') + '</div>');
        if (res.remanejamentoSemDestino.length) h.push('<p class="hint" style="margin-bottom:14px">Sem ninguém com espaço e experiência (decisão sua): ' + res.remanejamentoSemDestino.map(function(x){ return escSafe(x.c); }).join(', ') + '</p>');
      } else {
        h.push('<p class="hint" style="margin-bottom:14px">Nenhuma mesa cheia com análise recente para passar.</p>');
      }

      h.push('<div class="sub-h">3. Processo novo que chegar: para quem mandar, por tipo</div><div class="tbl-wrap" style="margin-bottom:14px"><table><thead><tr><th>Tipo</th><th>Fila</th><th>Venc.</th><th style="text-align:left">Mandar para (já analisou)</th><th style="text-align:left">Se não puder</th><th style="text-align:left">Por quê</th></tr></thead><tbody>' +
        res.matriz.map(function(m){
          var tit = m.titulares.length ? m.titulares.map(function(x){ return '<b>' + escSafe(x.curto) + '</b> (' + x.expAn + ' an.)'; }).join(' · ') : '<span class="mut">Decisão sua</span>';
          var rsv = m.reserva.length ? m.reserva.map(function(x){ return escSafe(x.curto) + ' (' + x.expAn + ' an.)'; }).join(', ') : '—';
          return '<tr><td><b>' + escSafe(m.nat) + '</b></td><td class="num">' + m.docs + '</td><td class="num">' + m.venc + '</td><td class="tl">' + tit + '</td><td class="tl">' + rsv + '</td><td class="tl">' + escSafe(m.motivoNeutro) + '</td></tr>';
        }).join('') + '</tbody></table></div>');

      h.push('<details><summary style="cursor:pointer;font-weight:600;font-size:13px">Texto pronto para mandar ao TI (copiar e colar)</summary><pre style="white-space:pre-wrap;background:var(--surface-2);border:1px solid var(--line);border-radius:8px;padding:10px;margin-top:6px;font-size:12.5px">' + escSafe(textoRem) + '</pre></details>');
    } else {
      h.push('<div class="kpis" style="margin-bottom:16px">' +
        kpi('Fila única (RI)', String(res.total), res.filaAnalise + ' Análise · ' + res.filaReanalise + ' Re-Análise · ' + res.filaMinuta + ' Minuta', 'hero') +
        kpi('Vencidos + hoje', String(res.vencidos + res.hoje), res.vencidos + ' vencidos · ' + res.hoje + ' hoje · ' + res.em3d + ' em 1–3d', '') +
        kpi('Em revisão', String(res.filaRevisao), 'Fica com quem revisa', '') +
        kpi('Parados há 5+ dias', String(res.parados5d), 'Ficam com quem está', '') +
        '</div>');

      h.push('<div class="sub-h">Quantos em cada etapa</div><div class="tbl-wrap" style="margin-bottom:16px"><table><thead><tr><th>Etapa</th><th>Docs</th><th>%</th><th>Vencidos</th><th>&le; 3d</th><th>Med. etapa</th><th>Máx. etapa</th><th>Med. vigente</th></tr></thead><tbody>' +
        res.etapas.map(function(e){
          return '<tr><td><b>' + escSafe(e.etapa) + '</b></td><td class="num">' + e.docs + '</td><td class="num">' + pct(e.pct) + '</td><td class="num">' + e.venc + '</td><td class="num">' + e.prox + '</td><td class="num">' + f1(e.medDe) + ' d</td><td class="num">' + Math.round(e.maxDe) + ' d</td><td class="num">' + f1(e.medDv) + ' d</td></tr>';
        }).join('') + '</tbody></table></div>');

      h.push('<div class="sub-h">Parados há 5 dias ou mais na etapa (' + res.travados.length + ')</div>');
      if (res.travados.length) {
        h.push('<div class="tbl-wrap"><table><thead><tr><th>Código</th><th>Dias etapa</th><th>Dias vig.</th><th>Vencimento</th><th style="text-align:left">Etapa</th><th style="text-align:left">Responsável</th><th style="text-align:left">Natureza</th></tr></thead><tbody>' +
          res.travados.map(function(t){
            var codHtml = typeof protLink === 'function' ? protLink(t.c) : escSafe(t.c);
            return '<tr><td>' + codHtml + '</td><td class="num"><b>' + Math.round(t.de) + ' d</b></td><td class="num">' + Math.round(t.dv) + ' d</td><td class="num">' + (t.venc ? fmtData(t.venc) : '—') + '</td><td class="tl">' + escSafe(t.etapa) + '</td><td class="tl">' + escSafe(t.usr) + '</td><td class="tl">' + escSafe(t.nat) + '</td></tr>';
          }).join('') + '</tbody></table></div>');
      } else {
        h.push('<p class="hint">Nenhum protocolo parado há 5 ou mais dias na etapa.</p>');
      }
    }

    el.innerHTML = h.join('');
  }

  function fvTaxaSuavizada(nm, priorTaxa, kPeso){
    var k = kPeso != null ? kPeso : 10;
    var p0 = (priorTaxa != null && !isNaN(priorTaxa) ? priorTaxa : 5) / 100;
    if (!nm || !nm.n) return p0 * 100;
    var err = nm.err != null ? nm.err : (nm.taxa != null ? nm.taxa / 100 * nm.n : 0);
    return ((err + k * p0) / (nm.n + k)) * 100;
  }

  global.renderFilaViva = renderFilaViva;
  global.FilaViva = {
    fvProcessarLinhas: fvProcessarLinhas,
    fvAnalisarHistorico: fvAnalisarHistorico,
    fvOrdemAtaque: fvOrdemAtaque,
    fvCalcularPainel: fvCalcularPainel,
    fvTaxaSuavizada: fvTaxaSuavizada,
    fvTextoRemanejamento: fvTextoRemanejamento,
    fvHtmlImpressao: fvHtmlImpressao
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.FilaViva;
})(typeof window !== 'undefined' ? window : globalThis);
