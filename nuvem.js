/* Painel SGQ · CRCO — camada de nuvem (Supabase)
 * Login com senha + código do autenticador (MFA obrigatório), leitura e gravação no banco,
 * downloads. Expõe a mesma interface que o painel já usava (claude.use('db'|'user'|'downloads')),
 * então o restante do código não precisa saber onde os dados ficam.
 * Segurança: quem decide o que cada um pode ler/gravar é o BANCO (Row Level Security em schema.sql),
 * não este arquivo. A chave usada aqui é a pública ("anon"/"publishable"), feita para ficar no site. */
(function(){
  'use strict';
  var CFG = window.CRCO_CONFIG || {};
  var MIN_INATIVO = CFG.minutosInatividade || 30;
  var sb = null, perfil = null, usuario = null;
  var cache = {}, ouvintes = {};
  // 0.14.0: coleções guardadas por mês (id AAAA-MM) que abrem só com os últimos N meses
  var COL_MES=['meses','logs','serv','andam','cert','inconf','senhas','trab'];
  var janela={corte:(function(n){ var d=new Date(), a=d.getFullYear(), m=d.getMonth()+1-(n-1); while (m<1){ m+=12; a--; } return a+'-'+(m<10?'0':'')+m; })(Math.max(1,+(CFG.mesesAbertura||12))), temAnteriores:null, completo:false};
  var resolverPronto, pronto = new Promise(function(r){ resolverPronto = r; });

  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function erroBanco(e){ var x=new Error((e&&e.message)||'erro'); x.code=(e&&(e.code==='42501'||/row-level security|permission/i.test(e.message||'')))?'invalid_argument':(e&&e.code)||'erro'; x.original=e; return x; }

  // ——— tela de login ———
  function tela(html){ var t=$('nuvemLogin'); t.innerHTML='<div class="nl-card"><div class="nl-marca"><div class="mark">RI</div><div><b>Painel SGQ · CRCO</b><small>Acesso restrito</small></div></div>'+html+'</div>'; t.hidden=false; var f=t.querySelector('input'); if (f) f.focus(); }
  function msg(t,erro){ var m=$('nlMsg'); if (m){ m.textContent=t||''; m.className='nl-msg'+(erro?' erro':''); } }
  function telaSenha(aviso){
    tela('<button type="button" class="btn nl-google" id="nlGoogle"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"/><path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.05 21.18 7.21 24 12 24Z"/><path fill="#FBBC05" d="M5.03 14.02c-.25-.73-.39-1.51-.39-2.32s.14-1.59.39-2.32V6.24H1.03C.37 7.55 0 9.03 0 11.7s.37 4.15 1.03 5.46l4-3.14Z"/><path fill="#EA4335" d="M12 4.62c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.82 1.03 6.24l4 3.14C6.01 6.44 8.76 4.62 12 4.62Z"/></svg><span>Entrar com o Google</span></button>'+
      '<div class="nl-sep"><span>ou com e-mail e senha</span></div>'+
      '<form id="nlForm" autocomplete="on"><label>E-mail<input type="email" id="nlEmail" autocomplete="username" required></label>'+
      '<label>Senha<input type="password" id="nlSenha" autocomplete="current-password" required></label>'+
      '<button class="btn primary" type="submit">Entrar</button><p id="nlMsg" class="nl-msg"></p></form>'+
      '<p class="nl-rod">Esqueceu a senha? Peça ao administrador para redefinir no Supabase.</p>');
    if (aviso) msg(aviso,true);
    $('nlGoogle').addEventListener('click',function(){
      msg('Abrindo login do Google…');
      sb.auth.signInWithOAuth({provider:'google', options:{redirectTo:window.location.origin+window.location.pathname}}).then(function(r){
        if (r.error) msg('Não consegui iniciar o login com o Google: '+r.error.message, true);
      });
    });
    $('nlForm').addEventListener('submit',function(e){ e.preventDefault(); msg('Entrando…');
      sb.auth.signInWithPassword({email:$('nlEmail').value.trim(), password:$('nlSenha').value}).then(function(r){
        if (r.error){ msg('E-mail ou senha incorretos.',true); return; } usuario=r.data.user; etapaMFA(); }); });
  }
  function telaCodigo(titulo, extra, aoEnviar){
    tela('<form id="nlForm"><p class="nl-tit">'+titulo+'</p>'+(extra||'')+'<label>Código de 6 dígitos do autenticador<input id="nlCod" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>'+
      '<button class="btn primary" type="submit">Confirmar</button><p id="nlMsg" class="nl-msg"></p></form><p class="nl-rod"><button type="button" class="lnk" id="nlSair">Entrar com outra conta</button></p>');
    $('nlForm').addEventListener('submit',function(e){ e.preventDefault(); msg('Verificando…'); aoEnviar($('nlCod').value.trim()); });
    $('nlSair').addEventListener('click',function(){ sb.auth.signOut().then(function(){ telaSenha(); }); });
  }
  function etapaMFA(){
    sb.auth.mfa.getAuthenticatorAssuranceLevel().then(function(r){
      if (r.error){ telaSenha('Não consegui verificar o login. Tente de novo.'); return; }
      var amr=(r.data&&r.data.currentAuthenticationMethods)||[], viaOAuth=amr.some(function(x){ return x&&x.method==='oauth'; });
      if (r.data.currentLevel==='aal2' || viaOAuth) return carregar();
      return sb.auth.mfa.listFactors().then(function(f){
        var todos=(f.data&&f.data.all)||[], ok=todos.filter(function(x){ return x.factor_type==='totp' && x.status==='verified'; });
        if (ok.length){
          telaCodigo('Verificação em duas etapas', '', function(code){
            sb.auth.mfa.challengeAndVerify({factorId:ok[0].id, code:code}).then(function(v){ if (v.error){ msg('Código inválido ou expirado.',true); return; } carregar(); }); });
          return;
        }
        // primeiro acesso: cadastrar o autenticador (descarta cadastros anteriores não concluídos)
        var pend=todos.filter(function(x){ return x.status!=='verified'; });
        return Promise.all(pend.map(function(x){ return sb.auth.mfa.unenroll({factorId:x.id}); })).then(function(){
          return sb.auth.mfa.enroll({factorType:'totp', friendlyName:'Painel SGQ '+new Date().toISOString().slice(0,10)});
        }).then(function(en){
          if (en.error){ telaSenha('Não consegui iniciar a verificação em duas etapas: '+en.error.message); return; }
          var t=en.data.totp;
          telaCodigo('Primeiro acesso: ative a verificação em duas etapas',
            '<p class="nl-txt">Abra o Google Authenticator (ou Microsoft Authenticator), toque em <b>+</b> e leia o QR code. Depois digite o código que aparecer.</p>'+
            '<div class="nl-qr"><img alt="QR code do autenticador" src="'+esc(t.qr_code)+'"></div><p class="nl-txt">Sem câmera? Digite a chave: <code>'+esc(t.secret)+'</code></p>',
            function(code){ sb.auth.mfa.challengeAndVerify({factorId:en.data.id, code:code}).then(function(v){ if (v.error){ msg('Código inválido. Confira a hora do celular e tente de novo.',true); return; } carregar(); }); });
        });
      });
    });
  }

  // ——— carga inicial ———
  function lerPaginado(montar){
    var tam=500, out=[];
    function pag(i){ return montar().range(i,i+tam-1).then(function(r){ if (r.error) throw erroBanco(r.error); out=out.concat(r.data||[]); return (r.data||[]).length===tam?pag(i+tam):out; }); }
    return pag(0);
  }
  function carregar(){
    tela('<p class="nl-tit">Carregando dados…</p>');
    sb.auth.getUser().then(function(u){ usuario=u.data.user;
      return sb.from('perfis').select('papel,nome').eq('user_id',usuario.id).maybeSingle(); })
    .then(function(p){
      if (p.error || !p.data){ tela('<p class="nl-tit">Acesso não liberado</p><p class="nl-txt">Seu login funcionou, mas este usuário ainda não tem permissão no painel. Peça ao administrador para incluí-lo (tabela <code>perfis</code>).</p><p class="nl-rod"><button type="button" class="lnk" id="nlSair">Sair</button></p>');
        $('nlSair').addEventListener('click',sair); return; }
      perfil=p.data;
      // 0.14.0: abre com os últimos 12 meses das coleções mensais; o resto (configuração, justificativas, KPIs…) vem inteiro
      return Promise.all([
        lerPaginado(function(){ return sb.from('docs').select('colecao,id,dados').eq('arquivado',false).not('colecao','in','('+['brutos','fotos'].concat(COL_MES).join(',')+')').order('colecao').order('id'); }),
        lerPaginado(function(){ return sb.from('docs').select('colecao,id,dados').eq('arquivado',false).in('colecao',COL_MES).gte('id',janela.corte).order('colecao').order('id'); })
      ]).then(function(rr){ rr[0].concat(rr[1]).forEach(function(r){ (cache[r.colecao]=cache[r.colecao]||{})[r.id]=r.dados; });
          $('nuvemLogin').hidden=true; barraUsuario(); vigiarInatividade(); resolverPronto();
          sb.from('docs').select('id').eq('arquivado',false).in('colecao',COL_MES).lt('id',janela.corte).limit(1).then(function(r){ janela.temAnteriores=!r.error && !!(r.data&&r.data.length); if (window.aoMudarJanela) window.aoMudarJanela(); }); });
    }).catch(function(e){ tela('<p class="nl-tit">Não consegui carregar os dados</p><p class="nl-txt">'+esc(e.message)+'</p><p class="nl-rod"><button type="button" class="lnk" id="nlTentar">Tentar de novo</button></p>'); $('nlTentar').addEventListener('click',carregar); });
  }
  function barraUsuario(){
    var ctl=document.getElementById('umenuCorpo')||document.querySelector('header.top .ctl'); if (!ctl || $('nlUser')) return; // 0.13.0: dentro do menu da conta
    var s=document.createElement('span'); s.id='nlUser'; s.className='nl-user';
    s.innerHTML='<span title="'+esc(usuario.email)+'">'+esc(perfil.nome||usuario.email)+' · '+(perfil.papel==='admin'?'administrador':'leitura')+'</span><button class="btn sm" type="button" id="nlBtnSair">Sair</button>';
    ctl.appendChild(s); $('nlBtnSair').addEventListener('click',sair);
    var av=document.getElementById('uAv'); if (av){ var nm=String(perfil.nome||usuario.email||'').trim().split(/[^A-Za-zÀ-ÿ]+/).filter(Boolean); av.textContent=((nm[0]||'?')[0]+((nm[1]||'')[0]||'')).toUpperCase(); av.parentNode.title=(perfil.nome||usuario.email)+' · '+(perfil.papel==='admin'?'administrador':'leitura'); }
  }
  function sair(){ sb.auth.signOut().then(function(){ location.reload(); }); }
  function vigiarInatividade(){
    var t=null; function zera(){ clearTimeout(t); t=setTimeout(function(){ sb.auth.signOut().then(function(){ location.reload(); }); }, MIN_INATIVO*60000); }
    ['click','keydown','mousemove','touchstart','scroll'].forEach(function(ev){ document.addEventListener(ev,zera,{passive:true}); }); zera();
  }

  // ——— interface de dados usada pelo painel ———
  function emitir(col){ var m=cache[col]||{}, snap={docs:Object.keys(m).map(function(id){ return {id:id, data:function(){ return m[id]; }}; })};
    (ouvintes[col]||[]).forEach(function(cb){ try{ cb(snap); }catch(e){ console.error(e); } }); }
  function partes(path){ var i=path.indexOf('/'); return {col:path.slice(0,i), id:path.slice(i+1)}; }
  function gravar(col,id,dados){
    return sb.from('docs').upsert({colecao:col, id:id, dados:dados, arquivado:false}, {onConflict:'colecao,id'}).then(function(r){
      if (r.error) throw erroBanco(r.error); if (col!=='brutos'){ (cache[col]=cache[col]||{})[id]=dados; emitir(col); } }); }
  var dbApi={
    collection:function(col){ return { onSnapshot:function(cb){ (ouvintes[col]=ouvintes[col]||[]).push(cb); setTimeout(function(){ emitir(col); },0); return function(){ ouvintes[col]=(ouvintes[col]||[]).filter(function(x){return x!==cb;}); }; } }; },
    doc:function(path){ var p=partes(path); return {
      get:function(){ var m=cache[p.col]||{}; return Promise.resolve({exists:p.id in m, data:function(){ return m[p.id]; }}); },
      set:function(d){ return gravar(p.col,p.id,d); },
      // "excluir" nunca apaga: arquiva (o banco não aceita DELETE vindo do site)
      delete:function(){ return sb.from('docs').update({arquivado:true}).eq('colecao',p.col).eq('id',p.id).then(function(r){ if (r.error) throw erroBanco(r.error); if (cache[p.col]) delete cache[p.col][p.id]; emitir(p.col); }); }
    }; }
  };
  var userApi={ can:function(){ return Promise.resolve(perfil && perfil.papel==='admin'); } };
  var dlApi={ save:function(o){ var tipo=/\.html?$/i.test(o.filename)?'text/html;charset=utf-8':/\.json$/i.test(o.filename)?'application/json':'application/octet-stream';
    var blob=o.data instanceof Blob?o.data:new Blob([o.data],{type:tipo}), url=URL.createObjectURL(blob), a=document.createElement('a');
    a.href=url; a.download=o.filename; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(url); a.remove(); },1000); return Promise.resolve({status:'saved'}); } };

  window.claude={ use:function(nome){ return pronto.then(function(){ return nome==='db'?dbApi:nome==='user'?userApi:nome==='downloads'?dlApi:null; }); } };
  // funções extras: backup, restauração e dados brutos
  window.NUVEM_VERSAO='2.2.0'; // 0.11.0: conferida pelo app.js para avisar arquivos de versões diferentes
  window.nuvem={
    papel:function(){ return perfil&&perfil.papel; },
    nome:function(){ return (perfil&&perfil.nome)||(usuario&&usuario.email)||''; },
    gravar:gravar,
    ler:function(col,id){ return sb.from('docs').select('dados').eq('colecao',col).eq('id',id).eq('arquivado',false).maybeSingle().then(function(r){ if (r.error) throw erroBanco(r.error); return r.data?r.data.dados:null; }); },
    lerColecao:function(col){ return lerPaginado(function(){ return sb.from('docs').select('id,dados').eq('colecao',col).eq('arquivado',false).order('id'); }); },
    // 0.14.0: versões anteriores (tabela docs_versoes, criada pelo versoes.sql; só o administrador lê)
    versoes:function(n){ return sb.from('docs_versoes').select('id,colecao,doc_id,acao,arquivado,era_de,substituida_em,email,bytes').order('id',{ascending:false}).limit(n||300).then(function(r){
      if (r.error){ var e=erroBanco(r.error); if (/docs_versoes|does not exist|schema cache|PGRST205|42P01/i.test((r.error.message||'')+' '+(r.error.code||''))) e.code='sem_tabela'; throw e; } return r.data||[]; }); },
    versaoDados:function(id){ return sb.from('docs_versoes').select('id,colecao,doc_id,acao,dados,arquivado').eq('id',id).maybeSingle().then(function(r){ if (r.error) throw erroBanco(r.error); return r.data; }); },
    // volta um registro para uma versão guardada: grava de novo o conteúdo antigo (ou arquiva, se ele não existia)
    voltarVersao:function(v){
      if (v.acao==='criou') return dbApi.doc(v.colecao+'/'+v.doc_id).delete();
      return gravar(v.colecao,v.doc_id,v.dados).then(function(){ if (v.arquivado) return dbApi.doc(v.colecao+'/'+v.doc_id).delete(); }); },
    janela:function(){ return {corte:janela.corte, temAnteriores:janela.temAnteriores, completo:janela.completo}; },
    // carrega os meses anteriores ao corte e avisa o painel (os ouvintes recebem a coleção inteira de novo)
    carregarAnteriores:function(){ if (janela.completo) return Promise.resolve(0);
      return lerPaginado(function(){ return sb.from('docs').select('colecao,id,dados').eq('arquivado',false).in('colecao',COL_MES).lt('id',janela.corte).order('colecao').order('id'); })
        .then(function(rows){ var cols={}; rows.forEach(function(r){ (cache[r.colecao]=cache[r.colecao]||{})[r.id]=r.dados; cols[r.colecao]=1; });
          janela.completo=true; janela.temAnteriores=rows.length>0; Object.keys(cols).forEach(emitir); if (window.aoMudarJanela) window.aoMudarJanela(); return rows.length; }); },
    lerTudo:function(){ return lerPaginado(function(){ return sb.from('docs').select('colecao,id,dados').eq('arquivado',false).order('colecao').order('id'); }); },
    chamarFuncao:function(nome, body){
      if (!sb||!sb.functions) return Promise.reject(new Error('nuvem indisponível'));
      return sb.functions.invoke(nome, {body:body}).then(function(r){
        if (r.error) throw new Error(r.error.message||'função indisponível');
        return r.data;
      });
    }
  };

  // ——— início ———
  document.addEventListener('DOMContentLoaded',function(){
    if (!CFG.supabaseUrl || !CFG.supabaseAnonKey || !window.supabase){ tela('<p class="nl-tit">Site ainda não configurado</p><p class="nl-txt">Preencha <code>config.js</code> com a URL e a chave pública (anon) do seu projeto Supabase. Veja o README.</p>'); return; }
    // sessão só enquanto o navegador estiver aberto (sessionStorage): fechou, pede senha e código de novo.
    // Recarregar a página na mesma aba continua logado. Remove a sessão antiga que ficava salva no localStorage.
    try{ Object.keys(localStorage).forEach(function(k){ if (k.indexOf('crco-painel-sessao')===0) localStorage.removeItem(k); }); }catch(e){}
    var guarda=null; try{ guarda=window.sessionStorage; }catch(e){}
    sb=window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {auth:{persistSession:!!guarda, storage:guarda||undefined, autoRefreshToken:true, storageKey:'crco-painel-sessao'}});
    var oauthErr='';
    try{
      var qs=(location.search?location.search.slice(1):'')+(location.hash?'&'+location.hash.slice(1):'');
      var mErr=qs.match(/(?:^|&)error_description=([^&]+)/);
      if (mErr) oauthErr=decodeURIComponent(mErr[1].replace(/\+/g,' '));
    }catch(e){}
    sb.auth.getSession().then(function(r){ if (r.data && r.data.session){ usuario=r.data.session.user; etapaMFA(); } else telaSenha(oauthErr?'Não foi possível entrar com o Google: '+oauthErr:''); });
  });
})();
