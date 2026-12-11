/* Painel SGQ · CRCO — js/filaviva.js (0.38.1: Processo › Fila viva — leitura instantânea em memória + Remanejamento com Coringa e Experiência por Etapa)
 * Analisa pacotes exportados de "Documentos Vigentes" do VHL sem gravar nada no Supabase (zero persistência, zero solicitante/LGPD).
 * Regras: (1) zero incentivo perverso (não redistribui 4+d); (2) só remaneja Análise para quem tem experiência comprovada na etapa Análise;
 * (3) Coringa da Minuta (ex.: Alton) absorve minutas recentes de analistas híbridos para liberar Análise; (4) motivos 100% neutros na lista copiável. */
(function(global){
  var FV_VER = '0.38.1';
  if (typeof window !== 'undefined') (window.PAINEL_ARQ=window.PAINEL_ARQ||{})['js/filaviva.js']='0.38.1';

  var M = (typeof Motor !== 'undefined') ? Motor : (typeof require === 'function' ? require('../motor.js') : null);
  var SIMPLE_RX = /contrato - pmcmv|onr - contrato|requerimento averbacao|leilao negativo|baixa alienacao|estado civil/i;

  function semAcentoSafe(s){ return M ? M.semAcento(s) : String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
  function escSafe(s){ if (typeof esc === 'function') return esc(s); return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function medianaSafe(arr){ var a = (arr || []).filter(function(x){ return x != null && !isNaN(x); }).sort(function(x, y){ return x - y; }); if (!a.length) return null; var m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }
  function f1Str(x){ return x == null || isNaN(x) ? '—' : (Math.round(x * 10) / 10).toFixed(1).replace('.', ','); }
  function pctStr(x){ return x == null || isNaN(x) ? '—' : f1Str(x) + '%'; }
  function hojeIsoPadrao(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function toNum(v){ if (v == null || v === '') return 0; var n = +String(v).replace(',', '.'); return isNaN(n) ? 0 : n; }
  function fmtDtBr(iso){ if (!iso) return '—'; var p = String(iso).split('-'); return p.length === 3 ? (p[2] + '/' + p[1] + '/' + p[0].slice(2)) : iso; }

  var fvState = {
    arqs: [],
    bruto: 0,
    dup: 0,
    ignorados: 0,
    unicos: [],
    hojeIso: null,
    em: null,
    tetoWip: 35,
    tetoPar: 5,
    minExpAnalise: 5,
    soMinutaTxt: 'Alton',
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
  function fvProcessarLinhas(listas, hojeIso, ssf){
    var refIso = hojeIso || hojeIsoPadrao();
    var refDia = M.diaDeIso(refIso);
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

        var dvEnc = M.paraDia(r['vencimento'], ssf);
        var dvIng = M.paraDia(r['ingresso'], ssf);
        var dvUlt = M.paraDia(r['ultima interacao'], ssf);
        var vencIso = dvEnc != null ? M.isoDeDia(dvEnc) : '';
        var diffVenc = dvEnc != null ? (dvEnc - refDia) : null;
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

  // 2) Analisa histórico do Painel SGQ: últimos 6m (erro/lote/horário) + todos os meses carregados (experiência por etapa!)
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

    // Atos de todos os meses carregados (necessário para cruzar logs antigos de experiência por etapa)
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

    // Experiência comprovada por etapa em TODOS os meses carregados (Análise/Re-Análise vs Minuta vs Revisão)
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

    // Qualidade recente (6 meses) por usuário × natureza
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

    return {
      meses: meses,
      todosMeses: todosMeses,
      perfis: perfis,
      loteGeral: { n: resumoLote.lote.n, taxa: resumoLote.lote.n ? resumoLote.lote.err * 100 / resumoLote.lote.n : null, medMin: medianaSafe(resumoLote.lote.gaps) },
      altGeral: { n: resumoLote.alt.n, taxa: resumoLote.alt.n ? resumoLote.alt.err * 100 / resumoLote.alt.n : null, medMin: medianaSafe(resumoLote.alt.gaps) },
      manhaGeral: { n: resumoHora.manha.n, taxa: resumoHora.manha.n ? resumoHora.manha.err * 100 / resumoHora.manha.n : null, cTaxa: resumoHora.manha.cN ? resumoHora.manha.cErr * 100 / resumoHora.manha.cN : null, medMin: medianaSafe(resumoHora.manha.gaps) },
      tardeGeral: { n: resumoHora.tarde.n, taxa: resumoHora.tarde.n ? resumoHora.tarde.err * 100 / resumoHora.tarde.n : null, cTaxa: resumoHora.tarde.cN ? resumoHora.tarde.cErr * 100 / resumoHora.tarde.cN : null, medMin: medianaSafe(resumoHora.tarde.gaps) }
    };
  }

  // 3) Cruza Fila Viva + Experiência Comprovada por Etapa + Coringa da Minuta + Motivos Neutros
  function fvCalcularPainel(unicos, hist, opts){
    opts = opts || {};
    var tetoWip = Math.max(5, +(opts.tetoWip || 35));
    var tetoPar = Math.max(1, +(opts.tetoPar || 5));
    var minExpAnalise = Math.max(1, +(opts.minExpAnalise || 5));
    var soMinutaList = fvParseSoMinuta(opts.soMinutaTxt != null ? opts.soMinutaTxt : 'Alton');

    var res = {
      total: unicos.length,
      vencidos: 0, hoje: 0, em3d: 0, em7d: 0, em8p: 0,
      parados5d: 0,
      filaAnalise: 0, filaReanalise: 0, filaMinuta: 0, filaRevisao: 0,
      etapas: [],
      colaboradores: [],
      naturezas: [],
      travados: [],
      matriz: [],
      trocaCoringa: []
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
      var status = 'Livre p/ entrada nova';
      var cls = 'good';
      if (soMinuta) { status = 'Coringa Minuta (não analisa)'; cls = 'warn'; }
      else if (ehRevisor) { status = 'Revisão Oficial (restrição fixa)'; cls = 'mute'; }
      else if (bateuTeto) { status = 'Acima do teto (segura entrada)'; cls = 'crit'; }
      else if (p4d > 0) { status = 'Atenção (' + p4d + ' com 4+d)'; cls = 'warn'; }

      var pf = acharPerfil(u);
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
        perfil: pf
      };
      mesaPorNorm[row.norm] = row;
      return row;
    }).sort(function(a, b){ return b.docs - a.docs; });

    // Elegíveis para Análise: ativos hoje na mesa de Análise/Minuta (>= 5 docs na mesa, excluindo Coringa e Revisoras)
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

    // Matriz de Entrada Nova: exige experiência comprovada na etapa ANÁLISE/RE-ANÁLISE (>= minExpAnalise)!
    res.matriz = res.naturezas.filter(function(n){ return n.docs >= 3; }).slice(0, 12).map(function(n){
      var cands = elegiveisAnalise.map(function(pf){
        var expAn = (pf.analiseNat && pf.analiseNat[n.nat]) || 0;
        if (expAn < minExpAnalise) return null; // regra de ouro: nunca mandar Análise para quem nunca analisou essa natureza
        var nm = pf.natMap[n.nat];
        var taxaRef = (nm && nm.n >= 5) ? nm.taxa : (pf.taxa6m != null ? pf.taxa6m : 5);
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
      else if (n.venc > 0) alerta = n.venc + ' vencido(s) · prioridade imediata';
      else if (n.reAn >= 4 && n.reAn >= n.docs * 0.4) alerta = Math.round(n.reAn * 100 / n.docs) + '% em Re-Análise · padronizar check';
      else if (n.hoje > 0) alerta = n.hoje + ' vence(m) hoje';
      else alerta = 'Enviar em lotes de 3–5 iguais';

      var motivoNeutro = titulares.length
        ? 'Experiência comprovada na etapa Análise (' + titulares.map(function(x){ return x.curto + ': ' + x.expAn + ' atos'; }).join(', ') + ')' +
          (titulares.some(function(x){ return !x.teto; }) ? ', fila com folga abaixo do teto (' + tetoWip + ' docs)' : ', com ajuste de carga') +
          ' e envio em lote homogêneo (3–5).'
        : 'Nenhum colaborador elegível atingiu o mínimo de ' + minExpAnalise + ' análises registradas nesta natureza; decisão manual da gestão.';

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

    // Bloco Coringa da Minuta: mover minutas recentes (de <= 3d) de analistas híbridos para o Coringa (ex.: Alton) para liberar Análise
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
        if (d.de > 3) return; // anti-incentivo perverso: nunca tirar doc parado (4+d)
        var origMesa = mesaPorNorm[semAcentoSafe(d.usr)];
        if (!origMesa || origMesa.soMinuta || origMesa.ehRevisor) return;
        // Só sugerir para quem realmente é analista/híbrido (faz Análise ou tem histórico de Análise)
        var origPf = origMesa.perfil;
        var fazAnalise = origMesa.cntAn > 0 || (origPf && origPf.stages && origPf.stages.analise >= 20);
        if (!fazAnalise) return;
        // Também respeitar "só o que a pessoa já fez" na Minuta do Coringa, se houver histórico de logs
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
        g.motivoNeutro = g.destinoCurto + ' atua como coringa exclusivo de Minuta' + expTxt + '; assumir este bloco de ' + g.docs + ' minuta(s) recente(s) libera ' + g.origemCurto + ' para absorver novas análises da fila.';
        return g;
      }).sort(function(a, b){ return b.docs - a.docs || b.vencidos - a.vencidos; });
    }

    return res;
  }

  // 4) Lista pronta para copiar (Teams/WhatsApp) com motivo operacional neutro (zero taxa de erro individual, zero LGPD)
  function fvTextoRemanejamento(res, meta){
    meta = meta || {};
    var dtBr = fmtDtBr(meta.hojeIso || hojeIsoPadrao());
    var L = [];
    L.push('LISTA DE REMANEJAMENTO E DIRECIONAMENTO (RI) — ' + dtBr);
    L.push('Base: ' + res.total + ' protocolos únicos vigentes | Regra fixa: docs com 4+ dias na etapa permanecem na mesa atual.');
    L.push('');

    L.push('1) TROCA CORINGA (Minutas recentes -> Coringa para liberar Análise)');
    if (res.trocaCoringa && res.trocaCoringa.length) {
      res.trocaCoringa.forEach(function(g, i){
        L.push((i + 1) + '. Passar ' + g.docs + ' minuta(s) de ' + g.nat + ' | De: ' + g.origemCurto + ' -> Para: ' + g.destinoCurto);
        L.push('   Protocolos: ' + g.codigos.join(', '));
        L.push('   Motivo: ' + g.motivoNeutro);
      });
    } else {
      L.push('• Nenhuma minuta elegível (<= 3 dias na etapa) em mesa híbrida neste pacote.');
    }
    L.push('');

    L.push('2) ENTRADA NOVA NA ANÁLISE (em blocos de 3 a 5 iguais, respeitando experiência na etapa)');
    if (res.matriz && res.matriz.length) {
      res.matriz.forEach(function(m, i){
        var dest = m.titulares.length ? m.titulares.map(function(x){ return x.curto; }).join(' / ') : 'Avaliação da gestão';
        var rsv = m.reserva.length ? (' (Reserva: ' + m.reserva.map(function(x){ return x.curto; }).join(', ') + ')') : '';
        L.push((i + 1) + '. ' + m.nat + ' (fila atual: ' + m.docs + (m.venc ? ', ' + m.venc + ' venc.' : '') + ') -> Direcionar para: ' + dest + rsv);
        L.push('   Motivo: ' + m.motivoNeutro);
      });
    }
    return L.join('\n');
  }

  // 5) Gera HTML A4 autocontido para impressão
  function fvHtmlImpressao(res, hist, meta){
    meta = meta || {};
    var dtBr = fmtDtBr(meta.hojeIso || hojeIsoPadrao());
    var ms = (hist && hist.meses && hist.meses.length) ? (hist.meses[0] + ' a ' + hist.meses[hist.meses.length - 1]) : 'sem histórico';

    var css = '@page{size:A4 portrait;margin:9mm 10mm}*{box-sizing:border-box;margin:0;padding:0}' +
      'body{font-family:"Segoe UI",Tahoma,Arial,sans-serif;color:#1E293B;background:#F1F5F9;font-size:9pt;line-height:1.3;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      '.page{width:210mm;min-height:297mm;max-height:297mm;margin:10px auto;background:#fff;padding:9mm 10mm;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;page-break-after:always;break-after:page}' +
      '.page:last-child{page-break-after:auto;break-after:auto}' +
      '@media print{body{background:#fff}.page{width:auto;min-height:277mm;max-height:277mm;margin:0;padding:0}}' +
      '.hdr{border-bottom:2.5px solid #1B365D;padding-bottom:6px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:flex-end}' +
      '.tag{display:inline-block;background:#1B365D;color:#fff;font-size:7.4pt;font-weight:700;padding:2px 7px;border-radius:3px;text-transform:uppercase;margin-bottom:3px}.tag.gold{background:#B08D57}' +
      '.hdr h1{font-size:14pt;color:#1B365D}.sub{font-size:8.3pt;color:#475569;margin-top:2px}.hdr-r{text-align:right;font-size:8pt;color:#475569}' +
      '.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin-bottom:8px}' +
      '.kpi{border:1px solid #CBD5E1;border-top:3px solid #1B365D;border-radius:4px;padding:6px 8px;background:#F8FAFC}.kpi.ok{border-top-color:#15803D;background:#F0FDF4}.kpi.warn{border-top-color:#B45309;background:#FFFBEB}.kpi.alert{border-top-color:#B91C1C;background:#FEF2F2}' +
      '.kpi .l{font-size:7.2pt;text-transform:uppercase;color:#475569;font-weight:700}.kpi .v{font-size:13pt;font-weight:800;color:#0F172A;margin:1px 0}.kpi .s{font-size:7.3pt;color:#475569}' +
      'h2{font-size:9.6pt;color:#1B365D;border-left:3.5px solid #B08D57;padding-left:6px;margin:7px 0 5px;text-transform:uppercase}' +
      '.banner{background:#1B365D;color:#fff;padding:6px 10px;border-radius:4px;border-left:5px solid #B08D57;font-size:8.4pt;margin-bottom:7px}.banner strong{color:#FDE68A}' +
      '.g2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.box{border:1px solid #CBD5E1;border-radius:5px;padding:7px 9px}.box.tint{background:#F8FAFC}.box.ok{background:#F0FDF4;border-color:#BBF7D0}.box.warn{background:#FFFBEB;border-color:#FDE68A}' +
      '.box h3{font-size:8.5pt;color:#1B365D;margin-bottom:4px;text-transform:uppercase}' +
      'table{width:100%;border-collapse:collapse;font-size:7.8pt;margin-bottom:5px}th,td{border:1px solid #CBD5E1;padding:3px 5px;text-align:left;vertical-align:top}th{background:#1B365D;color:#fff;font-size:7.4pt}tr:nth-child(even) td{background:#F8FAFC}.num{text-align:right}' +
      'ul,ol{padding-left:15px}li{margin-bottom:3px}.ftr{border-top:1px solid #CBD5E1;padding-top:4px;margin-top:6px;display:flex;justify-content:space-between;font-size:7.2pt;color:#64748B}';

    var pages = [];
    var lG = hist && hist.loteGeral, aG = hist && hist.altGeral;
    var mG = hist && hist.manhaGeral, tG = hist && hist.tardeGeral;

    pages.push(
      '<section class="page"><div>' +
      '<div class="hdr"><div><span class="tag">Gestão · Fila Viva</span><h1>Retrato da Fila &amp; Protocolo de Remanejamento</h1><div class="sub">Foto instantânea de ' + escSafe(dtBr) + ' · qualidade 6m (' + escSafe(ms) + ') · experiência total no painel</div></div><div class="hdr-r"><strong>CRCO · RI</strong><br>Painel SGQ v' + FV_VER + '</div></div>' +
      '<div class="kpis">' +
        '<div class="kpi"><div class="l">Fila Única (RI)</div><div class="v">' + res.total + ' docs</div><div class="s">' + res.filaAnalise + ' Anál. · ' + res.filaReanalise + ' Re-An. · ' + res.filaMinuta + ' Min.</div></div>' +
        '<div class="kpi alert"><div class="l">Vencidos / Limite</div><div class="v">' + (res.vencidos + res.hoje + res.em3d) + '</div><div class="s">' + res.vencidos + ' venc. · ' + res.hoje + ' hoje · ' + res.em3d + ' em 1–3d</div></div>' +
        '<div class="kpi warn"><div class="l">Revisão (Fixa)</div><div class="v">' + res.filaRevisao + ' docs</div><div class="s">Travados 5+d na fila: ' + res.parados5d + '</div></div>' +
        '<div class="kpi ok"><div class="l">Modo Lote (6m)</div><div class="v">' + (lG && lG.medMin != null ? f1Str(lG.medMin) + ' min' : '—') + '</div><div class="s">vs ' + (aG && aG.medMin != null ? f1Str(aG.medMin) + ' min' : '—') + ' alternado</div></div>' +
      '</div>' +
      '<div class="banner"><strong>Regras ativas:</strong> (1) estoque parado (4+d) não muda de mesa; (2) Análise só vai para quem já analisou a natureza; (3) <strong>' + escSafe(meta.soMinutaTxt || 'Alton') + '</strong> atua como coringa exclusivo de Minuta (nunca analisa) para liberar capacidade de Análise.</div>' +
      '<h2>Carga Atual por Pessoa</h2>' +
      '<table><thead><tr><th>Colaborador</th><th class="num">Docs</th><th class="num">Venc.</th><th class="num">&le;3d</th><th class="num">4+d</th><th class="num">Med. etapa</th><th>Situação p/ entrada nova</th></tr></thead><tbody>' +
      res.colaboradores.map(function(c){
        return '<tr><td><b>' + escSafe(c.nome) + '</b></td><td class="num">' + c.docs + '</td><td class="num">' + c.venc + '</td><td class="num">' + c.prox + '</td><td class="num">' + c.p4d + '</td><td class="num">' + f1Str(c.medDe) + 'd</td><td>' + escSafe(c.status) + '</td></tr>';
      }).join('') +
      '</tbody></table>' +
      '<div class="g2">' +
        '<div class="box tint"><h3>Lote vs. Alternado (Painel SGQ)</h3><p style="font-size:8pt">Em lote (mesma natureza): <b>' + (lG ? f1Str(lG.medMin) + ' min · ' + pctStr(lG.taxa) + ' erro' : '—') + '</b>.<br>Alternado: <b>' + (aG ? f1Str(aG.medMin) + ' min · ' + pctStr(aG.taxa) + ' erro' : '—') + '</b>.<br>Manhã: ' + (mG ? pctStr(mG.taxa) : '—') + ' · Tarde: <b>' + (tG ? pctStr(tG.taxa) : '—') + '</b>.</p></div>' +
        '<div class="box warn"><h3>Cobrança Cirúrgica (5+d na etapa: ' + res.travados.length + ')</h3><p style="font-size:7.8pt">' +
          (res.travados.length ? res.travados.slice(0, 6).map(function(t){ return '<b>' + escSafe(t.c) + '</b> (' + Math.round(t.de) + 'd · ' + escSafe(t.usr.split(' ')[0]) + ' · ' + escSafe(t.nat.slice(0, 26)) + ')'; }).join('<br>') + (res.travados.length > 6 ? '<br>+ ' + (res.travados.length - 6) + ' protocolo(s) na tela do painel' : '') : 'Nenhum protocolo parado há 5+ dias.') +
        '</p></div>' +
      '</div></div><div class="ftr"><span>CRCO · SGQ · Gerado em memória (sem gravação)</span><span>Página 1</span></div></section>'
    );

    pages.push(
      '<section class="page"><div>' +
      '<div class="hdr"><div><span class="tag">Gestão · Remanejamento</span><h1>Troca Coringa &amp; Entrada Nova por Experiência</h1><div class="sub">Só remaneja Análise para quem tem experiência comprovada na etapa · motivos neutros</div></div><div class="hdr-r"><strong>' + escSafe(dtBr) + '</strong></div></div>' +
      '<h2>1. Troca Coringa (Minutas recentes &rarr; Coringa p/ liberar Análise)</h2>' +
      (res.trocaCoringa.length ?
        '<table><thead><tr><th>De &rarr; Para</th><th>Natureza</th><th class="num">Qtd</th><th>Protocolos</th><th>Motivo operacional</th></tr></thead><tbody>' +
        res.trocaCoringa.map(function(g){
          return '<tr><td><b>' + escSafe(g.origemCurto) + ' &rarr; ' + escSafe(g.destinoCurto) + '</b></td><td>' + escSafe(g.nat) + '</td><td class="num">' + g.docs + '</td><td>' + escSafe(g.codigos.join(', ')) + '</td><td>' + escSafe(g.motivoNeutro) + '</td></tr>';
        }).join('') + '</tbody></table>' :
        '<p style="font-size:8pt;margin-bottom:6px">Nenhuma minuta recente (&le;3d) em mesa híbrida elegível neste pacote.</p>') +
      '<h2>2. Entrada Nova na Análise (Lotes 3–5 · Experiência comprovada na etapa)</h2>' +
      '<table><thead><tr><th>Natureza (Fila hoje)</th><th class="num">Fila</th><th class="num">Venc.</th><th>Titulares (exp. Análise)</th><th>Reserva</th><th>Evitar / Check</th><th>Ação</th></tr></thead><tbody>' +
      res.matriz.map(function(m){
        var tit = m.titulares.length ? m.titulares.map(function(x){ return '<b>' + escSafe(x.curto) + '</b> (' + x.expAn + ' an. · ' + f1Str(x.taxa) + '%)'; }).join('<br>') : '—';
        var rsv = m.reserva.length ? m.reserva.map(function(x){ return escSafe(x.curto) + ' (' + x.expAn + ' an.)'; }).join(', ') : '—';
        var ev = m.evitar.length ? m.evitar.map(function(x){ return escSafe(x.curto) + ' (' + f1Str(x.taxa) + '%)'; }).join(', ') : '—';
        return '<tr><td><b>' + escSafe(m.nat) + '</b></td><td class="num">' + m.docs + '</td><td class="num">' + m.venc + '</td><td>' + tit + '</td><td>' + rsv + '</td><td>' + ev + '</td><td>' + escSafe(m.alerta) + '</td></tr>';
      }).join('') +
      '</tbody></table>' +
      '</div><div class="ftr"><span>CRCO · SGQ · Base: ' + escSafe(ms) + '</span><span>Página 2</span></div></section>'
    );

    res.colaboradores.filter(function(c){ return !c.ehRevisor && (c.cntAn + c.cntMin > 0 || c.soMinuta); }).forEach(function(c, idx){
      var pf = c.perfil;
      var boas = pf ? pf.natList.filter(function(x){ return x.n >= 10; }).sort(function(a, b){ return a.taxa - b.taxa || b.n - a.n; }).slice(0, 5) : [];
      var ruins = pf ? pf.natList.filter(function(x){ return x.n >= 10 && x.taxa >= 5; }).sort(function(a, b){ return b.taxa - a.taxa; }).slice(0, 4) : [];
      var errs = pf ? pf.topErros : [];
      pages.push(
        '<section class="page"><div>' +
        '<div class="hdr"><div><span class="tag gold">' + (c.soMinuta ? 'Coringa Minuta · Não analisa' : 'Cartão Individual · Braquistócrona') + '</span><h1>' + escSafe(c.nome) + '</h1><div class="sub">Mesa em ' + escSafe(dtBr) + ': ' + c.docs + ' docs (' + escSafe(c.etapasTxt) + ')</div></div><div class="hdr-r"><strong>Erro 6m: ' + (pf && pf.taxa6m != null ? f1Str(pf.taxa6m) + '%' : '—') + '</strong><br>' + (pf ? pf.docs6m + ' prot-nat' : 'sem histórico') + '</div></div>' +
        '<div class="kpis">' +
          '<div class="kpi ok"><div class="l">Em Lote (6m)</div><div class="v">' + (pf && pf.lote.medMin != null ? f1Str(pf.lote.medMin) + ' min' : '—') + '</div><div class="s">Erro: ' + (pf && pf.lote.taxa != null ? f1Str(pf.lote.taxa) + '%' : '—') + '</div></div>' +
          '<div class="kpi"><div class="l">Alternado (6m)</div><div class="v">' + (pf && pf.alt.medMin != null ? f1Str(pf.alt.medMin) + ' min' : '—') + '</div><div class="s">Erro: ' + (pf && pf.alt.taxa != null ? f1Str(pf.alt.taxa) + '%' : '—') + '</div></div>' +
          '<div class="kpi"><div class="l">Tarde &ge;12h</div><div class="v">' + (pf && pf.tarde.taxa != null ? f1Str(pf.tarde.taxa) + '%' : '—') + '</div><div class="s">vs Manhã ' + (pf && pf.manha.taxa != null ? f1Str(pf.manha.taxa) + '%' : '—') + '</div></div>' +
          '<div class="kpi ' + (c.venc > 0 ? 'alert' : 'ok') + '"><div class="l">Mesa Hoje</div><div class="v">' + c.docs + ' docs</div><div class="s">' + c.venc + ' venc. · ' + c.p5d + ' com 5+d</div></div>' +
        '</div>' +
        '<div class="g2">' +
          '<div class="box ok"><h3>Onde você VOA (pedir em lotes 3–5)</h3>' + (boas.length ? '<table><thead><tr><th>Natureza</th><th class="num">Vol</th><th class="num">Erro</th></tr></thead><tbody>' + boas.map(function(x){ return '<tr><td>' + escSafe(x.nat) + '</td><td class="num">' + x.n + '</td><td class="num"><b>' + f1Str(x.taxa) + '%</b></td></tr>'; }).join('') + '</tbody></table>' : '<p style="font-size:8pt">Sem amostra suficiente (N&ge;10).</p>') + '</div>' +
          '<div class="box warn"><h3>Onde exige mais atenção</h3>' + (ruins.length ? '<table><thead><tr><th>Natureza</th><th class="num">Vol</th><th class="num">Erro</th></tr></thead><tbody>' + ruins.map(function(x){ return '<tr><td>' + escSafe(x.nat) + '</td><td class="num">' + x.n + '</td><td class="num"><b>' + f1Str(x.taxa) + '%</b></td></tr>'; }).join('') + '</tbody></table>' : '<p style="font-size:8pt">Nenhuma natureza &ge; 5% nos últimos 6 meses.</p>') + '</div>' +
        '</div>' +
        '<h2>Checklist de 30s antes de avançar etapa (Top erros 6m)</h2>' +
        '<div class="box"><ul>' + (errs.length ? errs.map(function(e){ return '<li><b>' + escSafe(e.cat) + '</b> (' + e.q + ' ocorrências nos últimos 6 meses)</li>'; }).join('') : '<li>Sem inconformidades registradas nos últimos 6 meses.</li>') + '</ul></div>' +
        '</div><div class="ftr"><span>CRCO · SGQ · Cartão atualizado em ' + escSafe(dtBr) + '</span><span>Página ' + (3 + idx) + '</span></div></section>'
      );
    });

    return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Fila Viva · Braquistócrona CRCO</title><style>' + css + '</style></head><body>' + pages.join('') + '</body></html>';
  }

  // 6) Leitura de arquivos no navegador (sem gravar no banco)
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
      var proc = fvProcessarLinhas(validos, hoje, XLSX.SSF);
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
    var res = fvCalcularPainel(fvState.unicos, hist, {
      tetoWip: fvState.tetoWip,
      tetoPar: fvState.tetoPar,
      minExpAnalise: fvState.minExpAnalise,
      soMinutaTxt: fvState.soMinutaTxt
    });
    return { hist: hist, res: res };
  }

  function fvBindEvents(){
    if (fvState.eventsBound || typeof document === 'undefined') return;
    fvState.eventsBound = true;
    document.addEventListener('click', function(e){
      var t = e.target;
      if (!t || !t.closest || !t.closest('#tabFv')) return;
      if (t.closest('#fvDrop')) { var inp = $('fvFileIn'); if (inp) inp.click(); return; }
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
      if (t.id === 'fvImprimir') {
        if (!fvState.unicos.length) { toast('Suba primeiro as planilhas de Documentos Vigentes'); return; }
        var d2 = fvMontarAtual();
        var html = fvHtmlImpressao(d2.res, d2.hist, { hojeIso: fvState.hojeIso, tetoWip: fvState.tetoWip, soMinutaTxt: fvState.soMinutaTxt });
        var w = window.open('', '_blank');
        if (!w) { toast('O navegador bloqueou a janela. Libere pop-ups deste site para imprimir.'); return; }
        w.document.open(); w.document.write(html); w.document.close(); w.focus();
      }
    });
    document.addEventListener('change', function(e){
      var t = e.target;
      if (!t || !t.closest || !t.closest('#tabFv')) return;
      if (t.id === 'fvFileIn') { if (t.files && t.files.length) fvLerPacote(t.files); t.value = ''; return; }
      if (t.id === 'fvTetoWip') { fvState.tetoWip = Math.max(5, +t.value || 35); renderFilaViva(); return; }
      if (t.id === 'fvTetoPar') { fvState.tetoPar = Math.max(1, +t.value || 5); renderFilaViva(); return; }
      if (t.id === 'fvMinExp') { fvState.minExpAnalise = Math.max(1, +t.value || 5); renderFilaViva(); return; }
      if (t.id === 'fvSoMinuta') { fvState.soMinutaTxt = t.value; renderFilaViva(); return; }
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

  function renderFilaViva(){
    var el = $('tabFv'); if (!el) return;
    fvBindEvents();

    var h = [];
    h.push('<div class="banner"><b>Análise instantânea em memória (zero gravação no banco):</b> solte o pacote de planilhas <i>Documentos Vigentes</i> do VHL para ver o retrato deste minuto e cruzar com o histórico do Painel SGQ. Só remaneja Análise para quem já analisou a natureza; <b>Coringa da Minuta</b> absorve minutas recentes para liberar Análise.</div>');
    h.push('<div class="drop" id="fvDrop" tabindex="0" role="button" aria-label="Selecionar planilhas de Documentos Vigentes"><b>Arraste aqui as planilhas de Documentos Vigentes (.xlsx)</b> ou clique para escolher<div class="hint" style="margin-top:4px">Pode soltar 1 ou várias juntas (ex.: as 9 exportações de etapas) — o painel remove duplicados por Código e descarta o Solicitante.</div></div>');
    h.push('<input type="file" id="fvFileIn" accept=".xlsx,.xls" multiple hidden>');

    h.push('<div class="ctl" style="margin:12px 0;gap:12px;flex-wrap:wrap">' +
      '<label class="hint" style="margin:0">Teto WIP Análise <input type="number" id="fvTetoWip" min="5" max="200" value="' + escSafe(fvState.tetoWip) + '" style="width:64px;margin-left:4px"></label>' +
      '<label class="hint" style="margin:0">Limite 4+d <input type="number" id="fvTetoPar" min="1" max="50" value="' + escSafe(fvState.tetoPar) + '" style="width:56px;margin-left:4px"></label>' +
      '<label class="hint" style="margin:0">Mín. análises (exp.) <input type="number" id="fvMinExp" min="1" max="100" value="' + escSafe(fvState.minExpAnalise) + '" style="width:56px;margin-left:4px" title="Mínimo de análises/re-análises comprovadas na natureza"></label>' +
      '<label class="hint" style="margin:0">Coringa Minuta <input type="text" id="fvSoMinuta" value="' + escSafe(fvState.soMinutaTxt) + '" style="width:120px;margin-left:4px" title="Nomes separados por vírgula que atuam só na Minuta"></label>' +
      '<span class="spacer"></span>' +
      (fvState.unicos.length ? '<button type="button" class="btn primary" id="fvCopiarRem">Copiar lista de remanejamento</button><button type="button" class="btn" id="fvImprimir">Imprimir Cartões A4</button><button type="button" class="btn" id="fvLimpar">Limpar pacote</button>' : '') +
      '</div>');

    if (!fvState.unicos.length) {
      h.push('<div class="empty"><b>Nenhum pacote carregado nesta sessão</b>Exporte as filas vigentes no VHL e solte os arquivos acima.</div>');
      el.innerHTML = h.join('');
      return;
    }

    var dAtual = fvMontarAtual();
    var hist = dAtual.hist, res = dAtual.res;
    var msTxt = hist.meses.length ? (nomeMes(hist.meses[0]) + ' a ' + nomeMes(hist.meses[hist.meses.length - 1])) : 'sem meses fechados';
    var textoRem = fvTextoRemanejamento(res, { hojeIso: fvState.hojeIso });

    h.push('<div class="chips" style="margin-bottom:12px">' +
      '<span class="chip ok">✓ Atualizado às ' + escSafe(fvState.em || 'agora') + '</span>' +
      '<span class="chip ok">' + res.total + ' protocolos únicos (' + fvState.bruto + ' linhas · ' + fvState.dup + ' duplicadas removidas)</span>' +
      '<span class="chip">Qualidade: ' + escSafe(msTxt) + ' · Experiência: ' + (hist.todosMeses ? hist.todosMeses.length : 0) + ' mês(es)</span>' +
      '</div>');

    h.push('<div class="kpis" style="margin-bottom:16px">' +
      kpi('Fila única (RI)', String(res.total), res.filaAnalise + ' Análise · ' + res.filaReanalise + ' Re-Análise · ' + res.filaMinuta + ' Minuta', 'hero') +
      kpi('Vencidos + hoje', String(res.vencidos + res.hoje), res.vencidos + ' vencidos · ' + res.hoje + ' hoje · ' + res.em3d + ' em 1–3d', '') +
      kpi('Revisão (restrição)', String(res.filaRevisao), 'Oficial + Prévia ONR', '') +
      kpi('Travados (5+d)', String(res.parados5d), 'Cobrar sem redistribuir', '') +
      '</div>');

    if (hist.loteGeral && hist.loteGeral.n) {
      h.push('<div class="banner warn"><b>Braquistócrona nos últimos 6 meses:</b> em <b>Lote (mesma natureza)</b> = <b>' + f1Str(hist.loteGeral.medMin) + ' min</b> (' + f1Str(hist.loteGeral.taxa) + '% erro) vs <b>Alternado</b> = <b>' + f1Str(hist.altGeral.medMin) + ' min</b> (' + f1Str(hist.altGeral.taxa) + '% erro). Manhã: ' + f1Str(hist.manhaGeral.taxa) + '% · Tarde: <b>' + f1Str(hist.tardeGeral.taxa) + '%</b>.</div>');
    }

    // 1. Troca Coringa (Minuta -> Coringa) + Lista copiável pronta
    h.push('<div class="sub-h">Lista de remanejamento — Bloco 1: Troca Coringa (Minutas &le;3d &rarr; Coringa p/ liberar Análise)</div>');
    if (res.trocaCoringa.length) {
      h.push('<div class="tbl-wrap" style="margin-bottom:10px"><table><thead><tr><th>De &rarr; Para</th><th style="text-align:left">Natureza</th><th>Qtd</th><th style="text-align:left">Protocolos</th><th style="text-align:left">Motivo operacional (neutro)</th></tr></thead><tbody>' +
        res.trocaCoringa.map(function(g){
          var codLinks = g.codigos.map(function(c){ return typeof protLink === 'function' ? protLink(c) : escSafe(c); }).join(', ');
          return '<tr><td><b>' + escSafe(g.origemCurto) + ' &rarr; ' + escSafe(g.destinoCurto) + '</b></td><td class="tl">' + escSafe(g.nat) + '</td><td class="num">' + g.docs + '</td><td class="tl">' + codLinks + '</td><td class="tl">' + escSafe(g.motivoNeutro) + '</td></tr>';
        }).join('') + '</tbody></table></div>');
    } else {
      h.push('<p class="hint" style="margin-bottom:10px">Nenhuma minuta recente (&le;3 dias) em mesa híbrida elegível para o Coringa neste pacote.</p>');
    }
    h.push('<details style="margin-bottom:16px"><summary style="cursor:pointer;font-weight:600;font-size:13px">Ver texto pronto da lista de remanejamento com motivos (para copiar e colar)</summary><pre style="white-space:pre-wrap;background:var(--surface-2);border:1px solid var(--line);border-radius:8px;padding:10px;margin-top:6px;font-size:12.5px">' + escSafe(textoRem) + '</pre></details>');

    // 2. Matriz de entrada nova (só quem já analisou a natureza!)
    if (res.matriz.length) {
      h.push('<div class="sub-h">Bloco 2: Direcionamento de entrada nova na Análise (só quem já analisou a natureza &ge; ' + fvState.minExpAnalise + '×)</div><div class="tbl-wrap" style="margin-bottom:16px"><table><thead><tr><th>Natureza</th><th>Fila</th><th>Venc.</th><th style="text-align:left">Titulares (exp. Análise)</th><th style="text-align:left">Reserva</th><th style="text-align:left">Atenção</th><th style="text-align:left">Motivo neutro / Ação</th></tr></thead><tbody>' +
        res.matriz.map(function(m){
          var tit = m.titulares.length ? m.titulares.map(function(x){ return '<b>' + escSafe(x.curto) + '</b> (' + x.expAn + ' an. · ' + f1(x.taxa) + '%)'; }).join(' · ') : '<span class="mut">Sem titular c/ ' + fvState.minExpAnalise + '+ análises</span>';
          var rsv = m.reserva.length ? m.reserva.map(function(x){ return escSafe(x.curto) + ' (' + x.expAn + ' an.)'; }).join(', ') : '—';
          var ev = m.evitar.length ? m.evitar.map(function(x){ return '<span class="pill crit">' + escSafe(x.curto) + ' ' + f1(x.taxa) + '%</span>'; }).join(' ') : '—';
          return '<tr><td><b>' + escSafe(m.nat) + '</b></td><td class="num">' + m.docs + '</td><td class="num">' + m.venc + '</td><td class="tl">' + tit + '</td><td class="tl">' + rsv + '</td><td class="tl">' + ev + '</td><td class="tl">' + escSafe(m.motivoNeutro) + '</td></tr>';
        }).join('') + '</tbody></table></div>');
    }

    // 3. Funil por etapa
    h.push('<div class="sub-h">Funil por etapa (base única)</div><div class="tbl-wrap" style="margin-bottom:16px"><table><thead><tr><th>Etapa</th><th>Docs</th><th>%</th><th>Vencidos</th><th>&le; 3d</th><th>Med. etapa</th><th>Máx. etapa</th><th>Med. vigente</th></tr></thead><tbody>' +
      res.etapas.map(function(e){
        return '<tr><td><b>' + escSafe(e.etapa) + '</b></td><td class="num">' + e.docs + '</td><td class="num">' + pct(e.pct) + '</td><td class="num">' + e.venc + '</td><td class="num">' + e.prox + '</td><td class="num">' + f1(e.medDe) + ' d</td><td class="num">' + Math.round(e.maxDe) + ' d</td><td class="num">' + f1(e.medDv) + ' d</td></tr>';
      }).join('') + '</tbody></table></div>');

    // 4. Mesa por colaborador
    h.push('<div class="sub-h">Mesa por colaborador × Histórico 6m (Regra anti-incentivo perverso)</div><div class="tbl-wrap" style="margin-bottom:16px"><table><thead><tr><th>Colaborador</th><th>Docs</th><th>Venc.</th><th>4+d</th><th>Med.</th><th>Erro 6m</th><th>Lote 6m</th><th style="text-align:left">Situação</th><th style="text-align:left">Etapas hoje</th></tr></thead><tbody>' +
      res.colaboradores.map(function(c){
        var pf = c.perfil;
        var err6 = pf && pf.taxa6m != null ? f1(pf.taxa6m) + '%' : '—';
        var lot6 = pf && pf.lote && pf.lote.n >= 10 ? (f1(pf.lote.medMin) + 'm · ' + f1(pf.lote.taxa) + '%') : '—';
        return '<tr><td><b>' + escSafe(c.nome) + '</b></td><td class="num">' + c.docs + '</td><td class="num">' + c.venc + '</td><td class="num">' + c.p4d + '</td><td class="num">' + f1(c.medDe) + 'd</td><td class="num">' + err6 + '</td><td class="num">' + lot6 + '</td><td class="tl"><span class="pill ' + c.cls + '">' + escSafe(c.status) + '</span></td><td class="tl">' + escSafe(c.etapasTxt) + '</td></tr>';
      }).join('') + '</tbody></table></div>');

    // 5. Cobrança cirúrgica (5+d)
    h.push('<div class="sub-h">Cobrança cirúrgica — protocolos com 5+ dias na etapa (' + res.travados.length + ')</div>');
    if (res.travados.length) {
      h.push('<div class="tbl-wrap"><table><thead><tr><th>Código</th><th>Dias etapa</th><th>Dias vig.</th><th>Vencimento</th><th style="text-align:left">Etapa</th><th style="text-align:left">Responsável</th><th style="text-align:left">Natureza</th></tr></thead><tbody>' +
        res.travados.map(function(t){
          var codHtml = typeof protLink === 'function' ? protLink(t.c) : escSafe(t.c);
          return '<tr><td>' + codHtml + '</td><td class="num"><b>' + Math.round(t.de) + ' d</b></td><td class="num">' + Math.round(t.dv) + ' d</td><td class="num">' + (t.venc ? fmtData(t.venc) : '—') + '</td><td class="tl">' + escSafe(t.etapa) + '</td><td class="tl">' + escSafe(t.usr) + '</td><td class="tl">' + escSafe(t.nat) + '</td></tr>';
        }).join('') + '</tbody></table></div>');
    } else {
      h.push('<p class="hint">Nenhum protocolo parado há 5 ou mais dias na etapa.</p>');
    }

    el.innerHTML = h.join('');
  }

  global.renderFilaViva = renderFilaViva;
  global.FilaViva = {
    fvProcessarLinhas: fvProcessarLinhas,
    fvAnalisarHistorico: fvAnalisarHistorico,
    fvCalcularPainel: fvCalcularPainel,
    fvTextoRemanejamento: fvTextoRemanejamento,
    fvHtmlImpressao: fvHtmlImpressao
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.FilaViva;
})(typeof window !== 'undefined' ? window : globalThis);
