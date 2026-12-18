import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGINS = new Set([
  'https://israelricardomoreira.github.io',
  'http://localhost',
  'http://127.0.0.1',
]);

function corsHeaders(origin: string | null) {
  const allowOrigin =
    origin && (ALLOWED_ORIGINS.has(origin) || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:'))
      ? origin
      : 'https://israelricardomoreira.github.io';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json; charset=utf-8',
  };
}

Deno.serve(async (req: Request) => {
  const headers = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Metodo nao permitido' }), { status: 405, headers });
  }

  try {
    const authHeader = req.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Nao autenticado' }), { status: 401, headers });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const supabaseAnon = Deno.env.get('SUPABASE_ANON_KEY') || '';
    const geminiKey = Deno.env.get('GEMINI_API_KEY') || '';

    const sb = createClient(supabaseUrl, supabaseAnon, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await sb.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: 'Sessao invalida' }), { status: 401, headers });
    }

    const { data: perfil, error: perfilErr } = await sb
      .from('perfis')
      .select('papel')
      .eq('user_id', userData.user.id)
      .maybeSingle();

    if (perfilErr || !perfil) {
      return new Response(JSON.stringify({ error: 'Sem permissao no painel' }), { status: 403, headers });
    }

    if (!geminiKey) {
      return new Response(JSON.stringify({ error: 'GEMINI_API_KEY nao configurada' }), { status: 503, headers });
    }

    const body = await req.json();
    const modo = body?.modo === 'feedback' ? 'feedback' : body?.modo === 'analise' ? 'analise' : 'consulta';

    let systemPrompt = '';
    let userContent = '';

    if (modo === 'analise') {
      systemPrompt = [
        'Voce eh um especialista em Gestao da Qualidade e Estatistica Aplicada a Cartorios de Registro de Imoveis (SGQ CRCO).',
        'Recebera um JSON estritamente numerico e anonimizado (nomes mascarados como PESSOA_1, PESSOA_2, etc. — mantenha esses codigos exatamente assim na resposta!).',
        'Faca a analise MAIS JUSTA POSSIVEL em portugues do Brasil, direto e objetivo, citando APENAS os numeros recebidos:',
        '- Se for "comparar_pessoas": PONDERE volume x dificuldade usando "taxa_esperada_pelo_mix_pct", "desvio_ajustado_pp", "pct_atos_complexos" e "mediana_etapa_du". NUNCA puna quem pegou documentos mais dificeis se a taxa bruta parecer maior mas o "desvio_ajustado_pp" for proximo de 0 ou negativo! Respeite "amostra_pequena: true" (<30 atos) avisando para nao tirar conclusao definitiva.',
        '- Leia SEMPRE "ocorrencias_reais" (especialmente o campo "observacao" em texto livre) de cada pessoa, pois a "categoria_marcada" as vezes esta errada: baseie o diagnostico de causas de erro no que esta escrito nas observacoes reais.',
        '- Se for grafico dinamico ou evolucao: destaque lider, dispersao/tendencia, alertas de amostra pequena (<10 casos) e evite conclusoes precipitadas.',
        'Retorne EXCLUSIVAMENTE um JSON valido com exatamente estas 3 chaves:',
        '{',
        '  "leitura_justa": "2 a 4 linhas ponderando volume, complexidade/mix e tendencia de forma equilibrada",',
        '  "pontos_atencao": "2 a 3 linhas apontando desvios reais (ou dizendo que nao ha desvios relevantes) e avisos de amostra pequena",',
        '  "proximo_passo": "1 ou 2 acoes praticas e objetivas de gestao"',
        '}',
      ].join('\n');
      userContent = JSON.stringify(body?.contexto || {});
    } else if (modo === 'feedback') {
      systemPrompt = [
        'Voce eh um especialista em Gestao da Qualidade de Cartorio de Registro de Imoveis (SGQ CRCO, POP-SGQ-FDB-001).',
        'Recebera um resumo estritamente numerico e anonimizado de COLABORADOR.',
        'Redija em portugues do Brasil, tom humano, construtivo, direto e objetivo, citando APENAS os numeros recebidos sem inventar dados nem nomes.',
        'ATENCAO CRITICA SOBRE INCONFORMIDADES: A "categoria_marcada" / "justificativa" no sistema as vezes esta errada; leia SEMPRE o campo "observacao" (texto livre) dentro de "ocorrencias_reais" para identificar o MOTIVO REAL dos erros. Agrupe os padroes reais encontrados nas observacoes e avise se a categoria marcada nao bater com o texto real.',
        'Retorne EXCLUSIVAMENTE um JSON valido com as chaves:',
        '{',
        '  "resumo_executivo": "frase curta com a fotografia geral",',
        '  "pontos_fortes": "2 a 4 linhas diretas sobre o que entregou bem",',
        '  "pontos_atencao": "2 a 4 linhas objetivas sobre desvios, taxa de erro ou ritmo (sem culpar a pessoa; se tudo estiver bom, diga que nao ha desvios relevantes)",',
        '  "acoes_combinadas": "2 ou 3 passos praticos e mensuraveis para o proximo bimestre"',
        '}',
      ].join('\n');
      userContent = JSON.stringify(body?.resumo || {});
    } else {
      systemPrompt = [
        'Voce eh o interpretador analitico do Painel SGQ CRCO.',
        'Os nomes das pessoas ja foram mascarados como PESSOA_1, PESSOA_2, etc. Mantenha exatamente esses codigos na resposta.',
        'Meses disponiveis: ' + JSON.stringify(body?.meses || []),
        'Funcoes disponiveis: ' + JSON.stringify(body?.funcoes || []),
        'Periodo ativo no topo: ' + String(body?.periodoAtual || 'todos'),
        '',
        'BASES DISPONIVEIS PARA CONSULTAS DINAMICAS ("tipo": "dinamico"):',
        '- atos (RI): campos cat [mes, natureza, origem("Balcao"|"Central (ONR)"), situacao, cancelado("Sim"|"Nao"), motivo, noPrazo("Sim"|"Nao"), comExig("Sim"|"Nao"), reing("Sim"|"Nao"), dow("Segunda".."Domingo")], num [bruto, liq, espera, nex]',
        '- cert (Certidoes Tri7): campos cat [mes, pessoa, tipoCert, origem("Balcao"|"Central"), noPrazo("Sim"|"Nao"), intim("Sim"|"Nao"), dow, hora("08h"..)], num [hu]',
        '- inc (Inconformidades): campos cat [mes, pessoa, tipoErro, grupoErro("Interno"|"Externo"), serventia, natureza, dow]',
        '- senhas (Atendimento): campos cat [mes, fila, pessoa, dow, hora("08h"..), atendida("Sim"|"Nao"), passou15("Sim"|"Nao")], num [espera, atend]',
        '- execs (Execucoes VHL/Tri7): campos cat [mes, pessoa, funcao, setor, natureza, sistema, etapa, dow], num [pz]',
        '- docs (RC, RTD/PJ, Intimacoes): campos cat [mes, serventia, tipo, natureza, noPrazo("Sim"|"Nao")], num [dias, trab]',
        '- trab (Cronometro VHL): campos cat [mes, pessoa, funcao, etapa, natureza, setor], num [atos, horas, minAto]',
        '- andam (Andamentos Tri7): campos cat [mes, status, pessoa, dow, hora]',
        '',
        'Quando a pergunta cruzar filtros, pedir dia da semana, hora, natureza especifica (ex: contratos), certidoes ou agrupamento personalizado, USE "tipo": "dinamico"!',
        'REGRA OBRIGATORIA DE COMPARACAO: Se a pergunta citar PESSOA_1, PESSOA_2... comparando producao, qualidade, erros ou desempenho (com ou sem funcao), USE SEMPRE "tipo": "comparar_pessoas" com "pessoas": ["PESSOA_1", ...].',
        'Retorne EXCLUSIVAMENTE um JSON valido:',
        '{',
        '  "tipo": "dinamico" | "comparar_pessoas" | "feedback" | "volume_mes" | "ranking_erros" | "ranking_naturezas" | "evolucao_kpi" | "balcao_central" | "senhas_ritmo" | "generico",',
        '  "fonte": "atos"|"cert"|"inc"|"senhas"|"execs"|"docs"|"trab"|"andam"|null,',
        '  "mes": "AAAA-MM"|"todos"|null,',
        '  "meses": ["AAAA-MM", ...] | null,',
        '  "filtros": [{"campo": string, "op": "contem"|"igual"|"diferente"|"maior"|"menor", "val": string|number}],',
        '  "agrupar": string|null,',
        '  "medida": "qtd"|"pct"|"mediana"|"media"|"p90"|"soma"|null,',
        '  "campoMed": string|null,',
        '  "valPct": "Sim"|"Nao"|null,',
        '  "grafico": "barras"|"linha"|"rosca"|null,',
        '  "kpi": "k1"|"k2"|"med"|"vol"|"esp"|"canc"|null,',
        '  "pessoas": ["PESSOA_1",...],',
        '  "funcao": string|null,',
        '  "titulo": "titulo curto em portugues",',
        '  "explicacao": "frase curta explicando a leitura"',
        '}',
        '',
        'Exemplos:',
        '- "Compara PESSOA_1, PESSOA_2 e PESSOA_3 referente a qualidade do trabalho nos ultimos 3 meses" -> {"tipo":"comparar_pessoas","pessoas":["PESSOA_1","PESSOA_2","PESSOA_3"],"meses":["2026-09","2026-10","2026-11"],"titulo":"Comparativo de qualidade","explicacao":"Comparando producao, taxa de erro e complexidade do mix."}',
        '- "Qual dia da semana entram mais protocolos no RI?" -> {"tipo":"dinamico","fonte":"atos","agrupar":"dow","medida":"qtd","grafico":"barras","titulo":"Protocolos por dia da semana"}',
        '- "Compara o tempo dos contratos no balcao com o ONR em nov/26" -> {"tipo":"dinamico","fonte":"atos","mes":"2026-11","filtros":[{"campo":"natureza","op":"contem","val":"contrato"}],"agrupar":"origem","medida":"mediana","campoMed":"bruto","grafico":"barras","titulo":"Contratos: Balcao x ONR (nov/26)"}',
        '- "Quantas certidoes no prazo no balcao vs central?" -> {"tipo":"dinamico","fonte":"cert","filtros":[],"agrupar":"origem","medida":"pct","campoMed":"noPrazo","valPct":"Sim","grafico":"barras","titulo":"Certidoes no prazo: Balcao x Central"}',
      ].join('\n');
      userContent = String(body?.pergunta || '');
    }

    const gemRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userContent }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: modo === 'consulta' ? 0.1 : 0.3,
          },
        }),
      }
    );

    if (!gemRes.ok) {
      const errTxt = await gemRes.text();
      return new Response(
        JSON.stringify({ error: 'Erro ao chamar Gemini', detail: errTxt.slice(0, 300) }),
        { status: 502, headers }
      );
    }

    const gemJson = await gemRes.json();
    const rawText = gemJson?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawText);

    return new Response(JSON.stringify({ ok: true, modo, data: parsed }), { status: 200, headers });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e?.message || e) }), { status: 500, headers });
  }
});
