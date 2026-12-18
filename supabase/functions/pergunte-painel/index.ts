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
    const modo = body?.modo === 'feedback' ? 'feedback' : 'consulta';

    let systemPrompt = '';
    let userContent = '';

    if (modo === 'feedback') {
      systemPrompt = [
        'Voce eh um especialista em Gestao da Qualidade de Cartorio de Registro de Imoveis (SGQ CRCO, POP-SGQ-FDB-001).',
        'Recebera um resumo estritamente numerico e anonimizado de COLABORADOR.',
        'Redija em portugues do Brasil, tom humano, construtivo, direto e objetivo, citando APENAS os numeros recebidos sem inventar dados nem nomes.',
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
        'Voce eh o interpretador de perguntas do Painel SGQ CRCO.',
        'Os nomes das pessoas ja foram mascarados como PESSOA_1, PESSOA_2, etc. Mantenha exatamente esses codigos na resposta.',
        'Meses disponiveis: ' + JSON.stringify(body?.meses || []),
        'Funcoes disponiveis: ' + JSON.stringify(body?.funcoes || []),
        'Periodo ativo no topo: ' + String(body?.periodoAtual || 'todos'),
        'Converta a pergunta do usuario em UM JSON valido com exatamente estas chaves:',
        '{',
        '  "tipo": "volume_mes" | "comparar_pessoas" | "ranking_erros" | "ranking_naturezas" | "evolucao_kpi" | "balcao_central" | "senhas_ritmo" | "feedback" | "generico",',
        '  "mes": "AAAA-MM" ou null,',
        '  "kpi": "k1" | "k2" | "med" | "vol" | "esp" | "canc" | null,',
        '  "pessoas": ["PESSOA_1", ...] (vazio se nao citar pessoas),',
        '  "funcao": string da lista de funcoes ou null,',
        '  "fonte": "atos" | "inc" | "senhas" | "cert" | "execs" | null,',
        '  "agrupar": string ou null,',
        '  "titulo": "titulo curto em portugues",',
        '  "explicacao": "frase de 1 linha explicando o que sera analisado"',
        '}',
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
            temperature: modo === 'feedback' ? 0.35 : 0.1,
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
