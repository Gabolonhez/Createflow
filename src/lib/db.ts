import crypto from 'crypto';
import { supabase } from './supabase';
import {
  computeEngagementScore,
  parseCompactMetric,
  recalculateOutlierScores,
} from './radar-engine';
import type {
  CreatorPost,
  PostIdea,
  Topic,
  Fact,
  Reference,
  VoiceProfile,
  AiLearning,
  ConnectionsConfig,
  PostStatus,
  Platform,
  DmCampaign,
  DmScope,
  DmLog,
  TrackedLinkItem,
  SocialConversation,
  SocialMessage,
  MonitoredProfile,
  CapturedPost,
  CapturedPostSource,
  CapturedMediaType,
  CapturedPostStatus,
  RadarIngestPostInput,
  AiProviderId,
  AiProviderKeyStatus,
  AiProviderUpdateInput,
  ClientAiSettings,
} from '@/types';

// ARMAZENAMENTO EM MEMÓRIA LOCAL DE FALLBACK COM SEED INICIAL RICO
const inMemoryStore: Record<string, Record<string, any>> = {
  creator_posts: {
    post_1: {
      id: 'post_1',
      text: 'O maior erro de 99% dos devs e founders ao construir com IA:\n\nTentar automatizar o produto todo antes de validar se alguém realmente precisa do clique mais simples.\n\nConstrua o esqueleto, fale com 5 usuários e só depois adicione o agente autônomo.',
      thread: [
        'A maioria dos agentes de IA falha em produção não pelo modelo, mas pelo contexto.\n\nSe você não fornecer fatos verificados e voz consistente, o resultado vai soar como um bot genérico de 2023.',
        'Regra prática que uso nos meus projetos:\n1. Fatos reais antes da geração\n2. Tom autoral sem filtros corporativos\n3. Aprovação humana em 1 clique antes do envio.',
      ],
      threadStyle: 'thread',
      platforms: ['x', 'linkedin'],
      status: 'AWAITING_APPROVAL',
      pillar: 'tech-insights',
      mediaUrls: [],
      scheduledFor: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
      created_at: new Date(Date.now() - 3600 * 1000).toISOString(),
      updated_at: new Date(Date.now() - 3600 * 1000).toISOString(),
      voiceCheck: {
        level: 'ok',
        message: 'Combina com seu jeito de escrever',
        items: [],
      },
    },
    post_2: {
      id: 'post_2',
      text: 'Hoje trocamos toda a arquitetura de posts da nossa plataforma para focar 100% em X e LinkedIn.\n\nMenos ruído, mais foco na distribuição onde os tomadores de decisão e a comunidade de tech realmente estão.',
      thread: [],
      threadStyle: 'single',
      platforms: ['x'],
      status: 'SCHEDULED',
      pillar: 'founder-journey',
      mediaUrls: [],
      scheduledFor: new Date(Date.now() + 18 * 3600 * 1000).toISOString(),
      created_at: new Date(Date.now() - 7200 * 1000).toISOString(),
      updated_at: new Date(Date.now() - 7200 * 1000).toISOString(),
      voiceCheck: {
        level: 'ok',
        message: 'Combina com seu jeito de escrever',
        items: [],
      },
    },
    post_3: {
      id: 'post_3',
      text: 'Por que decidimos abandonar dependências desnecessárias e manter um design system dark obsidian puro:\n\n1. Tempo de renderização < 16ms\n2. Zero layout shift\n3. Estética de ferramenta profissional (tipo Linear e Raycast) que não cansa a vista no dia a dia.',
      thread: [],
      threadStyle: 'single',
      platforms: ['linkedin'],
      status: 'DRAFT',
      pillar: 'lessons',
      mediaUrls: [],
      scheduledFor: null,
      created_at: new Date(Date.now() - 14400 * 1000).toISOString(),
      updated_at: new Date(Date.now() - 14400 * 1000).toISOString(),
      voiceCheck: {
        level: 'warn',
        message: 'Isso pode soar como IA',
        items: [
          { code: 'numbered_list', message: 'Evite listas numeradas previsíveis; use quebras diretas de impacto.' },
        ],
      },
    },
  },
  ideas: {
    idea_1: {
      id: 'idea_1',
      title: 'A diferença entre quem só fala de IA e quem coloca em produção',
      note: 'Falar sobre os bastidores: rate limits, fallbacks de LLM, custo por token e arquitetura resiliente.',
      platforms: ['x', 'linkedin'],
      pillar: 'tech-insights',
      status: 'NEW',
      created_at: new Date(Date.now() - 86400 * 1000).toISOString(),
    },
    idea_2: {
      id: 'idea_2',
      title: 'Por que parei de usar métricas de vaidade e foquei em retenção real',
      note: 'História do início: comemoração de cliques vs faturamento real de produto.',
      platforms: ['linkedin'],
      pillar: 'lessons',
      status: 'NEW',
      created_at: new Date(Date.now() - 48000 * 1000).toISOString(),
    },
  },
  topics: {
    topic_1: {
      id: 'topic_1',
      title: 'Stack moderna para produtos rápidos em 2026: Next.js 16, TypeScript rigoroso e Tailwind 4',
      hook_angle: 'O que mudou no frontend moderno que tornou frameworks pesados obsoletos.',
      pillar: 'tech-insights',
      platforms: ['x', 'linkedin'],
      created_at: new Date(Date.now() - 90000 * 1000).toISOString(),
    },
    topic_2: {
      id: 'topic_2',
      title: 'Como manter consistência nas redes sem gastar 4 horas por dia escrevendo',
      hook_angle: 'O fluxo de batching + Segundo Cérebro com IA para fundadores ocupados.',
      pillar: 'founder-journey',
      platforms: ['x', 'linkedin'],
      created_at: new Date(Date.now() - 75000 * 1000).toISOString(),
    },
  },
  facts: {
    fact_1: {
      id: 'fact_1',
      category: 'Métricas & Resultados',
      subject: 'Automação sem perda de autenticidade',
      detail: 'Produzimos e agendamos posts semanais em menos de 30 minutos com aprovação manual em 1 clique.',
      created_at: new Date().toISOString(),
    },
    fact_2: {
      id: 'fact_2',
      category: 'Projetos & Stack',
      subject: 'Arquitetura CreateFlow / PayPosts',
      detail: 'Construído com Next.js 16, Tailwind CSS v4, Google Gemini AI Studio e Supabase/Firebase.',
      created_at: new Date().toISOString(),
    },
    fact_3: {
      id: 'fact_3',
      category: 'Trajetória & Lições',
      subject: 'Foco exclusivo em X e LinkedIn',
      detail: 'Decisão estratégica de priorizar canais B2B e comunidade tech antes de expandir para Instagram/TikTok.',
      created_at: new Date().toISOString(),
    },
  },
  references: {
    ref_1: {
      id: 'ref_1',
      url: 'https://x.com/gabolonhez/status/1900000000000000001',
      platform: 'x',
      author: 'Gabriel Bolonhez',
      text: 'A maioria dos fundadores passa 80% do tempo construindo coisas que 0 pessoas pediram.\n\nInverta a ordem:\n1. Tweet a dor\n2. Colete quem responde\n3. Construa a solução com eles no DM.',
      hook_analysis: 'Gancho de contraste agressivo (maioria comete erro) seguido de fórmula 1-2-3 acionável.',
      structure: 'Problema comum -> Solução contraintuitiva -> 3 passos diretos.',
      reusable_template: 'A maioria de [Público] passa [Tempo] fazendo [Erro comum].\n\nInverta a ordem:\n1. [Ação 1]\n2. [Ação 2]\n3. [Ação 3].',
      created_at: new Date().toISOString(),
    },
    ref_elite_math_contradiction: {
      id: 'ref_elite_math_contradiction',
      url: 'https://x.com/gabolonhez/status/elite_math_contradiction',
      platform: 'x',
      author: 'Elite Blueprint v3.0 (Mathematical Contradiction)',
      text: 'todo mundo dizendo que construir com IA é mais barato do que contratar um dev sênior\n\nvamos fazer a conta real em produção:\n\nsolução com wrappers de IA:\n$200/mês de assinatura\n1 em 38 fluxos quebra com timeout silencioso\n= 42 horas de debug caótico por mês\n\nengenharia enxuta de verdade:\nNext.js puro + Postgres bem modelado\nzero alucinação\n= 0 horas de bombeiro apagando fogo\n\no barato sai caro quando você automatiza o que nem validou',
      hook_analysis: 'Mathematical Contradiction: Destrói a crença de custo aparente com uma conta simples de bastidores.',
      structure: 'Crença popular -> Desafio ("vamos fazer a conta real") -> Cálculo A vs Cálculo B -> Inversão contraintuitiva.',
      reusable_template: 'Todo mundo dizendo que [Opção A] é [Vantagem aparente] do que [Opção B].\n\nVamos fazer a conta real em produção:\n\n[Opção A]:\n[Métrica de custo 1]\n[Taxa de falha oculta]\n= [Custo real doloroso]\n\n[Opção B]:\n[Métrica simples]\n[Confiabilidade]\n= [Resultado limpo]\n\n[Lição contraintuitiva].',
      created_at: new Date().toISOString(),
    },
    ref_elite_transformation_arc: {
      id: 'ref_elite_transformation_arc',
      url: 'https://x.com/gabolonhez/status/elite_transformation_arc',
      platform: 'x',
      author: 'Elite Blueprint v3.0 (Transformation Arc)',
      text: 'de 420 ms para 18 ms de latência em 48 horas\n\n23x mais rápido trocando 3 chamadas síncronas de LLM por uma fila assíncrona simples com Redis\n\na maioria dos times passa 3 meses querendo mudar de framework quando o gargalo era só 1 await no lugar errado',
      hook_analysis: 'Transformation Arc: [Número ruim] → [Número excelente] em [Prazo curto] por causa de [1 ajuste ridículo].',
      structure: 'Métrica antes -> Métrica depois em X horas/dias -> Multiplicador exato (23x) -> Ação ridiculamente simples -> Ataque à complicação excessiva.',
      reusable_template: 'De [Métrica ruim] para [Métrica excelente] em [Tempo curto].\n\n[Multiplicador exato, ex: 14x] mais [Resultado] trocando [Ação complexa/errada] por [Ajuste ridiculamente simples].\n\nA maioria passa [Tempo longo] [Complicando], quando o segredo era apenas [Ação direta].',
      created_at: new Date().toISOString(),
    },
    ref_elite_speed_arbitrage: {
      id: 'ref_elite_speed_arbitrage',
      url: 'https://x.com/gabolonhez/status/elite_speed_arbitrage',
      platform: 'x',
      author: 'Elite Blueprint v3.0 (Speed Arbitrage)',
      text: 'enquanto a maioria das agências e times gasta 14 dias debatendo design system no figma\n\nmeu setup de 1 dev com Next.js e Tailwind subiu o MVP completo, com auth e stripe, em 9 horas\n\nvelocidade de iteração em produção > 40 páginas de documentação que ninguém vai ler',
      hook_analysis: 'Operator Speed Arbitrage: Contrasta a lentidão e burocracia do mercado com a velocidade brutal de um operador enxuto.',
      structure: 'Enquanto o mercado faz [Processo lento/burocrático] -> O operador faz [Resultado concreto] em [Horas] -> Lição de autoridade.',
      reusable_template: 'Enquanto [Público/Mercado] gasta [Tempo longo] fazendo [Burocracia/Reuniões],\n\nMeu setup de [Equipe pequena/Operador] colocou [Resultado em produção] em [Poucas horas/dias].\n\n[Verdade crua sobre execução vs teoria].',
      created_at: new Date().toISOString(),
    },
    ref_elite_values_warfare: {
      id: 'ref_elite_values_warfare',
      url: 'https://x.com/gabolonhez/status/elite_values_warfare',
      platform: 'x',
      author: 'Elite Blueprint v3.0 (Values Warfare)',
      text: 'a sua stack técnica não é "moderna" se o seu primeiro usuário leva 8 segundos para carregar uma página\n\nse o seu produto precisa de 12 microserviços antes de ter 10 clientes pagantes, você não tem arquitetura enterprise\n\nvocê só tem medo de vender',
      hook_analysis: 'Values Warfare: Desafia agressivamente o conceito de sucesso/qualidade do público e divide opiniões 50/50.',
      structure: 'Redefinição agressiva do termo -> Desafio de critérios 1-2 -> Conclusão visceral de choque de realidade.',
      reusable_template: 'O seu [Elemento/Projeto] não é [Elogio/Status] se [Sintoma real negativo].\n\nSe você precisa de [Complexidade desnecessária] antes de ter [Resultado básico],\n\nVocê não tem [Termo sofisticado]. Você só tem [Verdade crua que ninguém tem coragem de falar].',
      created_at: new Date().toISOString(),
    },
    ref_elite_accidental_discovery: {
      id: 'ref_elite_accidental_discovery',
      url: 'https://linkedin.com/in/gabolonhez/detail/recent-activity/elite_accidental_discovery',
      platform: 'linkedin',
      author: 'Elite Blueprint v3.0 (Accidental Discovery)',
      text: 'achamos que o motivo dos usuários abandonarem o onboarding era a falta de um tour guiado\n\nremovemos 4 campos opcionais do formulário e a conversão saltou 31% na mesma tarde\n\nlição dolorosa de quem constrói: nunca adicione mais interface para resolver um problema de atrito',
      hook_analysis: 'Accidental Discovery: Revela a suposição errada da equipe e a simplicidade extrema da solução real que funcionou.',
      structure: 'Suposição errada do time -> Ação de subtração simples -> Métrica exata de resultado (31%) -> Lição de ouro.',
      reusable_template: 'Achamos que o motivo de [Problema] era a falta de [Solução complexa].\n\nFizemos [Ação de subtração/simplificação] e [Métrica exata de melhora] em [Pouco tempo].\n\nLição de quem opera na prática: [Princípio imutável].',
      created_at: new Date().toISOString(),
    },
  },
  voice_profile: {
    voice_config: {
      id: 'voice_config',
      creator_name: 'Gabriel Bolonhez',
      handle_x: '@gabolonhez',
      linkedin_name: 'Gabriel Bolonhez',
      headline: 'Software Engineer & Tech Founder | Building CreateFlow & AI Tools',
      bio: 'Engenheiro de software e fundador. Escrevo sobre produtos reais com IA, bastidores de desenvolvimento, arquitetura de software e lições práticas de quem constrói e coloca em produção.',
      pillars: ['founder-journey', 'tech-insights', 'lessons', 'hot-takes', 'case-study'],
      tone_traits: [
        'Operador da trincheira (sem tom de professor ou cartilha)',
        'Certeza agressiva (Zero hedging: sem "talvez" ou "eu acho")',
        'Conversational command (fale como um parceiro experiente)',
        'Pattern interrupt com gancho visceral na 1ª linha',
        'Autoridade demonstrada por código, métricas e bastidores reais',
        'Anti-establishment contra fórmulas prontas e gurus',
      ],
      forbidden_words: [
        'Mergulhe',
        'Neste artigo vamos desvendar',
        'Alavanque seu potencial',
        'Revolucionário',
        'No cenário dinâmico de hoje',
        'Game changer',
        'Sem mais delongas',
        'Eu acho que',
        'Talvez seja',
        'Dica número 1',
      ],

      writing_samples: [
        'Se o seu código precisa de 5 páginas de documentação pra fazer um deploy simples, a complexidade não é feature, é dívida técnica.',
        'Ontem derrubamos a produção por causa de um timeout de 3 segundos em uma LLM externa. A lição: nunca chame modelos síncronos na requisição principal.',
      ],
      posting_slots: [
        { day: 'monday', time: '09:00', platforms: ['x', 'linkedin'] },
        { day: 'wednesday', time: '11:30', platforms: ['x', 'linkedin'] },
        { day: 'friday', time: '14:00', platforms: ['x', 'linkedin'] },
      ],
      auto_publish_x: false,
      auto_publish_linkedin: false,
    },
  },
  ai_learnings: {
    learn_1: {
      id: 'learn_1',
      lesson: 'Não comece tweets com perguntas retóricas genéricas tipo "Você já se perguntou?". Vá direto à afirmação principal.',
      category: 'tone',
      source: 'rejection',
      created_at: new Date(Date.now() - 86400 * 1000).toISOString(),
    },
    learn_2: {
      id: 'learn_2',
      lesson: 'No LinkedIn, a primeira linha deve provocar o clique em "ver mais" sem usar títulos sensacionalistas.',
      category: 'structure',
      source: 'manual_edit',
      created_at: new Date(Date.now() - 43200 * 1000).toISOString(),
    },
  },
  connections_config: {
    connections_config: {
      id: 'connections_config',
      x_connected: true,
      x_username: 'gabolonhez',
      x_publish_mode: 'manual',
      linkedin_connected: true,
      linkedin_name: 'Gabriel Bolonhez',
      linkedin_publish_mode: 'manual',
      instagram_connected: false,
      instagram_username: 'gabolonhez',
      tiktok_connected: false,
      tiktok_username: 'gabolonhez',
      dm_save_capture_enabled: true,
    },
  },
  dm_campaigns: {},
  dm_logs: {},
  tracked_links: {},
  social_conversations: {},
  monitored_profiles: {},
  captured_posts: {},
};

function getLocalStore(collectionName: string) {
  if (!inMemoryStore[collectionName]) {
    inMemoryStore[collectionName] = {};
  }
  return inMemoryStore[collectionName];
}

export async function getCollectionData<T = any>(collectionName: string, orderByField?: string): Promise<T[]> {
  try {
    let query = supabase.from(collectionName).select('*');
    if (orderByField) {
      query = query.order(orderByField, { ascending: false });
    }
    const { data, error } = await query;
    if (!error && data && data.length > 0) {
      const store = getLocalStore(collectionName);
      data.forEach((item: any) => {
        store[item.id] = item;
      });
      return data as T[];
    }
  } catch (error) {
    // Silently fallback to memory store
  }
  const store = getLocalStore(collectionName);
  const list = Object.values(store) as T[];
  if (orderByField) {
    list.sort((a: any, b: any) => String(b[orderByField] || '').localeCompare(String(a[orderByField] || '')));
  }
  return list;
}

export async function getDocById<T = any>(collectionName: string, docId: string): Promise<T | null> {
  try {
    const { data, error } = await supabase
      .from(collectionName)
      .select('*')
      .eq('id', docId)
      .maybeSingle();
    if (!error && data) {
      getLocalStore(collectionName)[docId] = data;
      return data as T;
    }
  } catch (error) {
    // Silently fallback to memory store
  }
  const store = getLocalStore(collectionName);
  return store[docId] ? (store[docId] as T) : null;
}

export async function setDocData(collectionName: string, docId: string, data: any): Promise<void> {
  const now = new Date().toISOString();
  const store = getLocalStore(collectionName);
  const existing = store[docId] || {};
  const updatedData = { ...existing, ...data, id: docId, updated_at: now };
  store[docId] = updatedData;

  try {
    const { error } = await supabase.from(collectionName).upsert(updatedData);
    if (error && error.code === 'PGRST204' && collectionName === 'connections_config') {
      // Fallback: PostgREST schema cache does not have linkedin_client_id/secret columns yet.
      // Save known core columns without crashing.
      const safeData = {
        id: 'main_config',
        x_connected: updatedData.x_connected ?? true,
        x_username: updatedData.x_username ?? 'gabolonhez',
        x_publish_mode: updatedData.x_publish_mode ?? 'manual',
        x_bearer_token: updatedData.x_bearer_token ?? null,
        linkedin_connected: updatedData.linkedin_connected ?? false,
        linkedin_name: updatedData.linkedin_name ?? 'Gabriel Bolonhez',
        linkedin_profile_id: updatedData.linkedin_profile_id ?? null,
        linkedin_access_token: updatedData.linkedin_access_token ?? null,
        linkedin_publish_mode: updatedData.linkedin_publish_mode ?? 'manual',
        updated_at: now,
      };
      await supabase.from(collectionName).upsert(safeData);
    }
  } catch (error) {
    // Local persistence works seamlessly
  }
}

export async function addDocData(collectionName: string, data: any): Promise<any> {
  const now = new Date().toISOString();
  const tempId = 'id_' + Math.random().toString(36).substring(2, 9);
  const created_at = data.created_at || now;
  const resultItem = { id: tempId, ...data, created_at, updated_at: now };

  try {
    const { data: inserted, error } = await supabase
      .from(collectionName)
      .insert(resultItem)
      .select()
      .maybeSingle();
    if (!error && inserted) {
      getLocalStore(collectionName)[inserted.id] = inserted;
      return inserted;
    }
  } catch (error) {
    // Local persistence works seamlessly
  }

  getLocalStore(collectionName)[tempId] = resultItem;
  return resultItem;
}

export async function updateDocData(collectionName: string, docId: string, data: any): Promise<void> {
  const store = getLocalStore(collectionName);
  if (store[docId]) {
    store[docId] = { ...store[docId], ...data, updated_at: new Date().toISOString() };
  }
  try {
    await supabase.from(collectionName).update({ ...data, updated_at: new Date().toISOString() }).eq('id', docId);
  } catch (error) {
    // Local persistence works seamlessly
  }
}

export async function deleteDocData(collectionName: string, docId: string): Promise<void> {
  const store = getLocalStore(collectionName);
  delete store[docId];
  try {
    await supabase.from(collectionName).delete().eq('id', docId);
  } catch (error) {
    // Local persistence works seamlessly
  }
}

// ----------------------------------------------------
// DOMAIN-SPECIFIC ACCESSORS (CREATOR POSTS & SECOND BRAIN)
// ----------------------------------------------------

function mapPostFromDb(row: any): CreatorPost {
  return {
    id: row.id,
    text: row.text || '',
    thread: row.thread || [],
    threadStyle: row.thread_style || row.threadStyle || 'single',
    platforms: row.platforms || ['x'],
    status: row.status || 'DRAFT',
    pillar: row.pillar || undefined,
    mediaUrls: row.media_urls || row.mediaUrls || [],
    scheduledFor: row.scheduled_for || row.scheduledFor || null,
    publishedAt: row.published_at || row.publishedAt || null,
    xPostId: row.tweet_id || row.xPostId || null,
    xPostUrl: row.x_post_url || row.xPostUrl || null,
    linkedinPostId: row.linkedin_post_id || row.linkedinPostId || null,
    linkedinPostUrl: row.linkedin_post_url || row.linkedinPostUrl || null,
    linkedinText: row.linkedin_text || row.linkedinText || (row.voice_check?.linkedin_text) || null,
    instagramPostId: row.instagram_post_id || row.instagramPostId || null,
    instagramPostUrl: row.instagram_post_url || row.instagramPostUrl || null,
    tiktokPostId: row.tiktok_post_id || row.tiktokPostId || null,
    tiktokPostUrl: row.tiktok_post_url || row.tiktokPostUrl || null,
    videoAnalysis: row.video_analysis || row.videoAnalysis || (row.voice_check?.video_analysis) || null,
    voiceCheck: row.voice_check || row.voiceCheck || undefined,
    factId: row.fact_id || row.factId || null,
    ideaId: row.idea_id || row.ideaId || null,
    referenceUrl: row.reference_url || row.referenceUrl || null,
    rejectReason: row.rejection_reason || row.rejectReason || null,
    created_at: row.created_at || new Date().toISOString(),
    updated_at: row.updated_at || new Date().toISOString(),
  };
}

function mapPostToDb(post: Partial<CreatorPost>): Record<string, any> {
  const payload: Record<string, any> = { ...post };
  if (post.threadStyle !== undefined) payload.thread_style = post.threadStyle;
  if (post.mediaUrls !== undefined) payload.media_urls = post.mediaUrls;
  if (post.scheduledFor !== undefined) payload.scheduled_for = post.scheduledFor;
  if (post.publishedAt !== undefined) payload.published_at = post.publishedAt;
  if (post.xPostId !== undefined) payload.tweet_id = post.xPostId;
  if (post.linkedinPostId !== undefined) payload.linkedin_post_id = post.linkedinPostId;
  if (post.rejectReason !== undefined) payload.rejection_reason = post.rejectReason;

  // Persist linkedinText and videoAnalysis safely inside voice_check to avoid crashing if columns are not yet migrated in Postgres
  if (post.linkedinText !== undefined || post.videoAnalysis !== undefined || post.voiceCheck !== undefined) {
    const vc: Record<string, any> = { ...(post.voiceCheck || {}) };
    if (post.linkedinText !== undefined) {
      vc.linkedin_text = post.linkedinText;
    }
    if (post.videoAnalysis !== undefined) {
      vc.video_analysis = post.videoAnalysis;
    }
    payload.voice_check = vc;
  }

  delete payload.threadStyle;
  delete payload.mediaUrls;
  delete payload.scheduledFor;
  delete payload.publishedAt;
  delete payload.xPostId;
  delete payload.linkedinPostId;
  delete payload.linkedinText;
  delete payload.instagramPostId;
  delete payload.instagramPostUrl;
  delete payload.tiktokPostId;
  delete payload.tiktokPostUrl;
  delete payload.videoAnalysis;
  delete payload.voiceCheck;
  delete payload.rejectReason;
  return payload;
}

export async function getCreatorPosts(filters?: { status?: PostStatus; platform?: 'x' | 'linkedin' }): Promise<CreatorPost[]> {
  const rawPosts = await getCollectionData<any>('creator_posts', 'scheduled_for');
  const all = rawPosts.map(mapPostFromDb);
  let filtered = all;
  if (filters?.status) {
    filtered = filtered.filter((p) => p.status === filters.status);
  }
  if (filters?.platform) {
    filtered = filtered.filter((p) => p.platforms.includes(filters.platform!));
  }
  return filtered;
}

export async function getCreatorPostById(id: string): Promise<CreatorPost | null> {
  const raw = await getDocById<any>('creator_posts', id);
  return raw ? mapPostFromDb(raw) : null;
}

export async function saveCreatorPost(post: Partial<CreatorPost>): Promise<CreatorPost> {
  const dbPayload = mapPostToDb(post);
  if (post.id) {
    await updateDocData('creator_posts', post.id, dbPayload);
    const updated = await getCreatorPostById(post.id);
    return updated!;
  } else {
    const raw = await addDocData('creator_posts', {
      ...dbPayload,
      thread: post.thread || [],
      thread_style: post.threadStyle || 'single',
      platforms: post.platforms || ['x'],
      status: post.status || 'DRAFT',
      media_urls: post.mediaUrls || [],
    });
    return mapPostFromDb(raw);
  }
}

export async function deleteCreatorPost(id: string): Promise<void> {
  await deleteDocData('creator_posts', id);
}

export async function getIdeas(): Promise<PostIdea[]> {
  return getCollectionData<PostIdea>('ideas', 'created_at');
}

export async function saveIdea(idea: Partial<PostIdea>): Promise<PostIdea> {
  if (idea.id) {
    await updateDocData('ideas', idea.id, idea);
    const updated = await getDocById<PostIdea>('ideas', idea.id);
    return updated!;
  } else {
    return addDocData('ideas', {
      status: 'NEW',
      platforms: ['x', 'linkedin'],
      ...idea,
    });
  }
}

export async function deleteIdea(id: string): Promise<void> {
  await deleteDocData('ideas', id);
}

export async function getTopics(): Promise<Topic[]> {
  return getCollectionData<Topic>('topics', 'created_at');
}

export async function saveTopic(topic: Partial<Topic>): Promise<Topic> {
  if (topic.id) {
    await updateDocData('topics', topic.id, topic);
    const updated = await getDocById<Topic>('topics', topic.id);
    return updated!;
  } else {
    return addDocData('topics', {
      platforms: ['x', 'linkedin'],
      ...topic,
    });
  }
}

export async function deleteTopic(id: string): Promise<void> {
  await deleteDocData('topics', id);
}

export async function getFacts(): Promise<Fact[]> {
  const facts = await getCollectionData<Fact>('facts', 'created_at');
  return facts.filter((f) => f.category !== 'system' && !f.id?.startsWith('cfg_'));
}

export async function saveFact(fact: Partial<Fact>): Promise<Fact> {
  if (fact.id) {
    await updateDocData('facts', fact.id, fact);
    const updated = await getDocById<Fact>('facts', fact.id);
    return updated!;
  } else {
    return addDocData('facts', fact);
  }
}

export async function deleteFact(id: string): Promise<void> {
  await deleteDocData('facts', id);
}

function mapReferenceFromDb(row: any): Reference {
  const metrics = row.metrics || {};
  return {
    id: row.id,
    url: row.url || metrics.url || '',
    platform: (row.platform || 'x') as Platform,
    author: row.author || 'Desconhecido',
    text: row.text || row.original_text || '',
    hook_analysis: row.hook_analysis || metrics.hook_analysis || undefined,
    structure: row.structure || metrics.structure || undefined,
    reusable_template: row.reusable_template || metrics.reusable_template || undefined,
    created_at: row.created_at || new Date().toISOString(),
  };
}

function mapReferenceToDb(ref: Partial<Reference>): Record<string, any> {
  const metrics = {
    url: ref.url || '',
    hook_analysis: ref.hook_analysis || '',
    structure: ref.structure || '',
    reusable_template: ref.reusable_template || '',
  };
  return {
    id: ref.id,
    original_text: ref.text || '',
    platform: ref.platform || 'x',
    author: ref.author || 'Desconhecido',
    takeaways: ref.structure ? [ref.structure] : [],
    metrics,
  };
}

export async function getReferences(): Promise<Reference[]> {
  const raw = await getCollectionData<any>('content_references', 'created_at');
  return raw.map(mapReferenceFromDb);
}

export async function saveReference(ref: Partial<Reference>): Promise<Reference> {
  const dbPayload = mapReferenceToDb(ref);
  if (ref.id) {
    await updateDocData('content_references', ref.id, dbPayload);
    const updated = await getDocById<any>('content_references', ref.id);
    return updated ? mapReferenceFromDb(updated) : (ref as Reference);
  } else {
    const raw = await addDocData('content_references', dbPayload);
    return mapReferenceFromDb(raw);
  }
}

export async function deleteReference(id: string): Promise<void> {
  await deleteDocData('content_references', id);
}

export async function getVoiceProfile(): Promise<VoiceProfile> {
  const profile = (await getDocById<VoiceProfile>('voice_profile', 'main_profile')) ||
                  (await getDocById<VoiceProfile>('voice_profile', 'voice_config'));
  if (profile) return profile;
  return inMemoryStore.voice_profile.voice_config as VoiceProfile;
}

export async function saveVoiceProfile(profile: Partial<VoiceProfile>): Promise<void> {
  await setDocData('voice_profile', 'main_profile', profile);
  await setDocData('voice_profile', 'voice_config', profile);
}

export async function getPostSlots(): Promise<string[]> {
  const profile = await getVoiceProfile();
  if (profile.best_time_slots && profile.best_time_slots.length > 0) {
    return profile.best_time_slots;
  }
  return ['09:00', '14:30', '18:30'];
}

export async function savePostSlots(slots: string[]): Promise<string[]> {
  const profile = await getVoiceProfile();
  await saveVoiceProfile({
    ...profile,
    best_time_slots: slots,
  });
  return slots;
}

export async function getAiLearnings(): Promise<AiLearning[]> {
  return getCollectionData<AiLearning>('ai_learnings', 'created_at');
}

export async function addAiLearning(learning: Partial<AiLearning>): Promise<AiLearning> {
  return addDocData('ai_learnings', learning);
}

export async function deleteAiLearning(id: string): Promise<void> {
  await deleteDocData('ai_learnings', id);
}

export async function getConnectionsConfig(): Promise<ConnectionsConfig> {
  const cfg = (await getDocById<ConnectionsConfig>('connections_config', 'main_config')) ||
              (await getDocById<ConnectionsConfig>('connections_config', 'connections_config'));
  const fallback = inMemoryStore.connections_config.connections_config as ConnectionsConfig;
  const merged: ConnectionsConfig = { ...fallback, ...(cfg || {}) };

  // 1. Fallback to process.env
  if (!merged.linkedin_client_id && process.env.LINKEDIN_CLIENT_ID) {
    merged.linkedin_client_id = process.env.LINKEDIN_CLIENT_ID;
  }
  if (!merged.linkedin_client_secret && process.env.LINKEDIN_CLIENT_SECRET) {
    merged.linkedin_client_secret = process.env.LINKEDIN_CLIENT_SECRET;
  }

  // 2. Fallback to system backup in facts table
  if (!merged.linkedin_client_id || !merged.linkedin_client_secret) {
    try {
      const credFact = await getDocById<{ id: string; statement: string }>('facts', 'cfg_linkedin_credentials');
      if (credFact?.statement) {
        const parsed = JSON.parse(credFact.statement);
        if (!merged.linkedin_client_id && parsed.linkedin_client_id) {
          merged.linkedin_client_id = parsed.linkedin_client_id;
        }
        if (!merged.linkedin_client_secret && parsed.linkedin_client_secret) {
          merged.linkedin_client_secret = parsed.linkedin_client_secret;
        }
      }
    } catch (ignore) {}
  }

  // 3. Fallback for Instagram credentials & real connection state
  if (!merged.instagram_client_id && process.env.INSTAGRAM_CLIENT_ID) {
    merged.instagram_client_id = process.env.INSTAGRAM_CLIENT_ID;
  }
  if (!merged.instagram_client_secret && process.env.INSTAGRAM_CLIENT_SECRET) {
    merged.instagram_client_secret = process.env.INSTAGRAM_CLIENT_SECRET;
  }

  try {
    const { data: igConfig } = await supabase
      .from('config')
      .select('instagram_user_id, instagram_username, access_token')
      .eq('id', 'instagram_config')
      .single();

    if (igConfig && igConfig.access_token) {
      merged.instagram_connected = true;
      if (igConfig.instagram_username) {
        merged.instagram_username = igConfig.instagram_username;
      }
      if (igConfig.instagram_user_id) {
        merged.instagram_user_id = igConfig.instagram_user_id;
      }
      merged.instagram_access_token = igConfig.access_token;
    } else {
      merged.instagram_connected = false;
    }
  } catch (ignore) {}

  // 4. Fallback for TikTok credentials & real connection state
  if (!merged.tiktok_client_key && process.env.TIKTOK_CLIENT_KEY) {
    merged.tiktok_client_key = process.env.TIKTOK_CLIENT_KEY;
  }
  if (!merged.tiktok_client_secret && process.env.TIKTOK_CLIENT_SECRET) {
    merged.tiktok_client_secret = process.env.TIKTOK_CLIENT_SECRET;
  }

  try {
    const { data: ttConfig } = await supabase
      .from('config')
      .select('tiktok_open_id, tiktok_username, access_token')
      .eq('id', 'tiktok_config')
      .single();

    if (ttConfig && ttConfig.access_token) {
      merged.tiktok_connected = true;
      if (ttConfig.tiktok_username) {
        merged.tiktok_username = ttConfig.tiktok_username;
      }
      if (ttConfig.tiktok_open_id) {
        merged.tiktok_user_id = ttConfig.tiktok_open_id;
      }
      merged.tiktok_access_token = ttConfig.access_token;
    } else {
      merged.tiktok_connected = false;
    }
  } catch (ignore) {}

  // 5. Fallback & persistent backup for Radar / Extension / Apify settings
  let storedRadar: {
    radar_ingest_token?: string;
    apify_api_token?: string;
    dm_save_capture_enabled?: boolean;
  } | null = null;

  try {
    const { data: radarRow } = await supabase
      .from('facts')
      .select('id, statement')
      .eq('id', 'cfg_radar_settings')
      .maybeSingle();

    const localRadar = getLocalStore('facts').cfg_radar_settings as
      | { statement?: string; detail?: string }
      | undefined;
    const rawJson = radarRow?.statement || localRadar?.statement || localRadar?.detail;
    if (rawJson) {
      storedRadar = JSON.parse(rawJson) as {
        radar_ingest_token?: string;
        apify_api_token?: string;
        dm_save_capture_enabled?: boolean;
      };
    }
  } catch (ignore) {}

  if (storedRadar?.radar_ingest_token) {
    merged.radar_ingest_token = storedRadar.radar_ingest_token;
  } else if (!merged.radar_ingest_token && process.env.RADAR_INGEST_TOKEN) {
    merged.radar_ingest_token = process.env.RADAR_INGEST_TOKEN;
  } else if (!merged.radar_ingest_token) {
    merged.radar_ingest_token = deriveDefaultRadarToken();
    try {
      await persistRadarSettings({
        radar_ingest_token: merged.radar_ingest_token,
        apify_api_token: storedRadar?.apify_api_token || process.env.APIFY_API_TOKEN || '',
        dm_save_capture_enabled:
          storedRadar?.dm_save_capture_enabled ?? merged.dm_save_capture_enabled ?? true,
      });
    } catch (ignore) {}
  }

  if (storedRadar?.apify_api_token) {
    merged.apify_api_token = storedRadar.apify_api_token;
  } else if (!merged.apify_api_token && process.env.APIFY_API_TOKEN) {
    merged.apify_api_token = process.env.APIFY_API_TOKEN;
  }

  if (storedRadar?.dm_save_capture_enabled !== undefined) {
    merged.dm_save_capture_enabled = storedRadar.dm_save_capture_enabled;
  } else if (merged.dm_save_capture_enabled === undefined) {
    merged.dm_save_capture_enabled = true;
  }

  // 6. Merge masked AI provider settings (never expose raw keys to client)
  const aiSettings = await getClientAiSettings();
  merged.ai_provider = aiSettings.ai_provider;
  merged.ai_model = aiSettings.ai_model;
  merged.ai_base_url = aiSettings.ai_base_url;
  merged.ai_models_by_provider = aiSettings.ai_models_by_provider;
  merged.ai_base_urls_by_provider = aiSettings.ai_base_urls_by_provider;
  merged.ai_keys_status = aiSettings.ai_keys_status;

  return merged;
}

const ALL_AI_PROVIDERS: AiProviderId[] = [
  'gemini',
  'anthropic',
  'openai',
  'deepseek',
  'opencode',
  'openrouter',
  'custom',
];

function isValidAiProvider(val: unknown): val is AiProviderId {
  return typeof val === 'string' && ALL_AI_PROVIDERS.includes(val as AiProviderId);
}

interface StoredAiProviderSettings {
  provider: AiProviderId;
  models: Partial<Record<AiProviderId, string>>;
  baseUrls: Partial<Record<AiProviderId, string>>;
  encryptedKeys: Partial<Record<AiProviderId, string>>;
}

function getAiEncryptionKey(): Buffer {
  // shortcut: fallback para CRON_SECRET se AI_KEY_ENCRYPTION_SECRET nao estiver definido; criar segredo dedicado em producao
  const seed =
    process.env.AI_KEY_ENCRYPTION_SECRET ||
    process.env.CRON_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'instaflow_cron_secret_729482';
  return crypto.createHash('sha256').update(`createflow-ai-key:${seed}`).digest();
}

export function encryptAiSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const key = getAiEncryptionKey();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptAiSecret(payload: string): string | null {
  if (!payload || !payload.startsWith('enc:v1:')) return null;
  const parts = payload.split(':');
  if (parts.length !== 5) return null;
  try {
    const iv = Buffer.from(parts[2], 'hex');
    const tag = Buffer.from(parts[3], 'hex');
    const ciphertext = Buffer.from(parts[4], 'hex');
    const key = getAiEncryptionKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

export function maskAiSecret(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length <= 10) return '••••••••';
  return `${trimmed.slice(0, 6)}••••${trimmed.slice(-4)}`;
}

function getEnvApiKeyForProvider(provider: AiProviderId): string | undefined {
  let raw: string | undefined;
  switch (provider) {
    case 'gemini':
      raw = process.env.GEMINI_API_KEY || process.env['GEMINI-API-KEY'];
      break;
    case 'anthropic':
      raw = process.env.ANTHROPIC_API_KEY;
      break;
    case 'openai':
      raw = process.env.OPENAI_API_KEY;
      break;
    case 'deepseek':
      raw = process.env.DEEPSEEK_API_KEY;
      break;
    case 'opencode':
      raw = process.env.OPENCODE_API_KEY || process.env.OPENCODE_ZEN_API_KEY;
      break;
    case 'openrouter':
      raw = process.env.OPENROUTER_API_KEY;
      break;
    case 'custom':
      raw = process.env.CUSTOM_AI_API_KEY;
      break;
  }
  const trimmed = raw?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

async function readStoredAiSettings(): Promise<StoredAiProviderSettings> {
  const empty: StoredAiProviderSettings = {
    provider: 'gemini',
    models: {},
    baseUrls: {},
    encryptedKeys: {},
  };

  try {
    const { data: row } = await supabase
      .from('facts')
      .select('id, statement')
      .eq('id', 'cfg_ai_provider_settings')
      .maybeSingle();

    const localRow = getLocalStore('facts').cfg_ai_provider_settings as
      | { statement?: string; detail?: string }
      | undefined;
    const rawJson = row?.statement || localRow?.statement || localRow?.detail;
    if (!rawJson) return empty;

    const parsed = JSON.parse(rawJson) as Partial<StoredAiProviderSettings>;
    return {
      provider: isValidAiProvider(parsed.provider) ? parsed.provider : 'gemini',
      models: parsed.models && typeof parsed.models === 'object' ? parsed.models : {},
      baseUrls: parsed.baseUrls && typeof parsed.baseUrls === 'object' ? parsed.baseUrls : {},
      encryptedKeys:
        parsed.encryptedKeys && typeof parsed.encryptedKeys === 'object' ? parsed.encryptedKeys : {},
    };
  } catch {
    return empty;
  }
}

async function persistStoredAiSettings(settings: StoredAiProviderSettings): Promise<void> {
  const row = {
    id: 'cfg_ai_provider_settings',
    statement: JSON.stringify(settings),
    category: 'system',
    verified: true,
  };
  getLocalStore('facts').cfg_ai_provider_settings = row;

  const { error } = await supabase.from('facts').upsert(row);
  if (error) {
    throw new Error(`Falha ao salvar configurações de IA no banco: ${error.message}`);
  }
}

export async function getClientAiSettings(): Promise<ClientAiSettings> {
  const stored = await readStoredAiSettings();
  const keysStatus: Partial<Record<AiProviderId, AiProviderKeyStatus>> = {};

  for (const p of ALL_AI_PROVIDERS) {
    const encrypted = stored.encryptedKeys[p];
    const decrypted = encrypted ? decryptAiSecret(encrypted) : null;
    if (decrypted && decrypted.trim().length > 0) {
      keysStatus[p] = {
        configured: true,
        maskedKey: maskAiSecret(decrypted),
        source: 'saved',
      };
      continue;
    }

    const envKey = getEnvApiKeyForProvider(p);
    if (envKey) {
      keysStatus[p] = {
        configured: true,
        maskedKey: maskAiSecret(envKey),
        source: 'env',
      };
      continue;
    }

    keysStatus[p] = { configured: false };
  }

  return {
    ai_provider: stored.provider,
    ai_model: stored.models[stored.provider] || '',
    ai_base_url: stored.baseUrls[stored.provider] || '',
    ai_models_by_provider: stored.models,
    ai_base_urls_by_provider: stored.baseUrls,
    ai_keys_status: keysStatus,
  };
}

export async function resolveAiRuntimeConfigForProvider(
  provider: AiProviderId
): Promise<{
  provider: AiProviderId;
  apiKey: string;
  model?: string;
  baseUrl?: string;
  geminiFallbackKey?: string;
}> {
  const stored = await readStoredAiSettings();

  const resolveKey = (target: AiProviderId): string => {
    const enc = stored.encryptedKeys[target];
    const dec = enc ? decryptAiSecret(enc) : null;
    if (dec && dec.trim().length > 0) return dec.trim();
    return getEnvApiKeyForProvider(target) || '';
  };

  const apiKey = resolveKey(provider);
  const geminiFallbackKey = provider === 'gemini' ? apiKey : resolveKey('gemini') || undefined;

  return {
    provider,
    apiKey,
    model: stored.models[provider]?.trim() || undefined,
    baseUrl: stored.baseUrls[provider]?.trim() || undefined,
    geminiFallbackKey,
  };
}

export async function getActiveAiRuntimeConfig(): Promise<{
  provider: AiProviderId;
  apiKey: string;
  model?: string;
  baseUrl?: string;
  geminiFallbackKey?: string;
}> {
  const stored = await readStoredAiSettings();
  return resolveAiRuntimeConfigForProvider(stored.provider);
}

export async function saveAiProviderConfig(input: AiProviderUpdateInput): Promise<ClientAiSettings> {
  if (!isValidAiProvider(input.provider)) {
    throw new Error('Provedor de IA inválido.');
  }

  const current = await readStoredAiSettings();
  const nextModels: Partial<Record<AiProviderId, string>> = { ...current.models };
  const nextBaseUrls: Partial<Record<AiProviderId, string>> = { ...current.baseUrls };
  const nextEncryptedKeys: Partial<Record<AiProviderId, string>> = { ...current.encryptedKeys };

  if (input.model !== undefined) {
    const cleanModel = input.model.trim();
    if (cleanModel) nextModels[input.provider] = cleanModel;
    else delete nextModels[input.provider];
  }

  if (input.baseUrl !== undefined) {
    const cleanUrl = input.baseUrl.trim().replace(/\/+$/, '');
    if (cleanUrl) nextBaseUrls[input.provider] = cleanUrl;
    else delete nextBaseUrls[input.provider];
  }

  if (input.clearKey) {
    delete nextEncryptedKeys[input.provider];
  } else if (input.apiKey !== undefined && input.apiKey.trim().length > 0) {
    nextEncryptedKeys[input.provider] = encryptAiSecret(input.apiKey.trim());
  }

  await persistStoredAiSettings({
    provider: input.provider,
    models: nextModels,
    baseUrls: nextBaseUrls,
    encryptedKeys: nextEncryptedKeys,
  });

  return getClientAiSettings();
}

function deriveDefaultRadarToken(): string {
  const seed =
    process.env.RADAR_INGEST_TOKEN ||
    process.env.CRON_SECRET ||
    process.env.WEBHOOK_VERIFY_TOKEN ||
    'instaflow_cron_secret_729482';
  const digest = crypto.createHash('sha256').update(`createflow-radar:${seed}`).digest('hex');
  return `cf_radar_${digest.slice(0, 24)}`;
}

async function persistRadarSettings(settings: {
  radar_ingest_token: string;
  apify_api_token: string;
  dm_save_capture_enabled: boolean;
}): Promise<void> {
  const row = {
    id: 'cfg_radar_settings',
    statement: JSON.stringify(settings),
    category: 'system',
    verified: true,
  };
  getLocalStore('facts').cfg_radar_settings = row;

  const { error } = await supabase.from('facts').upsert(row);
  if (error) {
    console.error('[DB] Erro ao persistir cfg_radar_settings em facts:', error.message);
  }
}

export async function saveConnectionsConfig(cfg: Partial<ConnectionsConfig>): Promise<void> {
  // 1. If LinkedIn credentials are provided, safely persist in system backup store
  if (cfg.linkedin_client_id || cfg.linkedin_client_secret) {
    try {
      const current = await getConnectionsConfig();
      const liRow = {
        id: 'cfg_linkedin_credentials',
        statement: JSON.stringify({
          linkedin_client_id: cfg.linkedin_client_id || current.linkedin_client_id || '',
          linkedin_client_secret: cfg.linkedin_client_secret || current.linkedin_client_secret || '',
        }),
        category: 'system',
        verified: true,
      };
      getLocalStore('facts').cfg_linkedin_credentials = liRow;
      await supabase.from('facts').upsert(liRow);
    } catch (ignore) {}
  }

  // 2. Persist Radar / Extension / Apify settings safely in cfg_radar_settings (real facts columns)
  if (
    cfg.radar_ingest_token !== undefined ||
    cfg.apify_api_token !== undefined ||
    cfg.dm_save_capture_enabled !== undefined
  ) {
    try {
      const current = await getConnectionsConfig();
      await persistRadarSettings({
        radar_ingest_token:
          cfg.radar_ingest_token ?? current.radar_ingest_token ?? deriveDefaultRadarToken(),
        apify_api_token: cfg.apify_api_token ?? current.apify_api_token ?? '',
        dm_save_capture_enabled:
          cfg.dm_save_capture_enabled ?? current.dm_save_capture_enabled ?? true,
      });
    } catch (ignore) {}
  }

  // 3. Update memory store
  const store = inMemoryStore.connections_config;
  if (store.connections_config) {
    store.connections_config = { ...store.connections_config, ...cfg };
  }
  if (store.main_config) {
    store.main_config = { ...store.main_config, ...cfg };
  }

  // 4. Persist core fields to Postgres connections_config table (omitting custom backup-only fields)
  const dbCfg: Partial<ConnectionsConfig> = { ...cfg };
  delete dbCfg.radar_ingest_token;
  delete dbCfg.apify_api_token;
  delete dbCfg.dm_save_capture_enabled;
  delete dbCfg.ai_provider;
  delete dbCfg.ai_model;
  delete dbCfg.ai_base_url;
  delete dbCfg.ai_models_by_provider;
  delete dbCfg.ai_base_urls_by_provider;
  delete dbCfg.ai_keys_status;
  if (Object.keys(dbCfg).length > 0) {
    await setDocData('connections_config', 'main_config', dbCfg);
  }
}

// ==========================================
// AUTO-DM & GROWTH FUNNEL DB ACCESSORS
// ==========================================

function normalizeScopeToDb(scope?: string | null): string {
  if (scope === 'specific' || scope === 'specific_post') return 'specific_post';
  if (scope === 'next' || scope === 'next_post') return 'next_post';
  return 'any';
}

function normalizeScopeFromDb(scope?: string | null): DmScope {
  if (scope === 'specific_post' || scope === 'specific') return 'specific';
  if (scope === 'next_post' || scope === 'next') return 'next';
  return 'any';
}

function toDbCampaign(c: Partial<DmCampaign>): any {
  return {
    id: c.id,
    name: c.name || 'Nova Campanha',
    platform: c.platform || 'instagram',
    account_id: c.accountId || '17841406769803181',
    account_username: c.accountUsername || 'gabolonhez',
    post_id: c.postId ?? null,
    post_url: c.postUrl ?? null,
    post_thumbnail: c.postThumbnail ?? null,
    scope: normalizeScopeToDb(c.scope),
    keywords: c.keywords || [],
    match_type: c.matchType || 'exact',
    dm_trigger_enabled: c.dmTriggerEnabled ?? true,
    dm_message: c.dmMessage || 'Olá {username}! Aqui está o seu acesso exclusivo.',
    dm_messages: c.dmMessages || (c.dmMessage ? [c.dmMessage] : []),
    opening_dm_enabled: c.openingDmEnabled ?? false,
    opening_dm_message: c.openingDmMessage ?? null,
    opening_dm_button_label: c.openingDmButtonLabel ?? null,
    card_image_url: c.cardImageUrl ?? null,
    card_title: c.cardTitle ?? null,
    card_subtitle: c.cardSubtitle ?? null,
    link_button_label: c.linkButtonLabel || 'Acessar Link',
    target_url: c.targetUrl ?? null,
    secondary_button_label: c.secondaryButtonLabel ?? null,
    secondary_target_url: c.secondaryTargetUrl ?? null,
    require_follow: c.requireFollow ?? false,
    follow_prompt_message: c.followPromptMessage ?? null,
    follow_prompt_button_label: c.followPromptButtonLabel ?? null,
    follow_up_enabled: c.followUpEnabled ?? false,
    follow_up_message: c.followUpMessage ?? null,
    follow_up_delay_minutes: c.followUpDelayMinutes ?? 15,
    public_reply_enabled: c.publicReplyEnabled ?? true,
    public_reply_messages: c.publicReplyMessages || ['Enviado no direct! 🚀'],
    is_active: c.isActive ?? true,
    dms_sent_count: c.dmsSentCount || 0,
    clicks_count: c.clicksCount || 0,
    ctr: c.ctr || 0,
    created_at: c.createdAt || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

function fromDbCampaign(row: any): DmCampaign {
  return {
    id: row.id,
    name: row.name,
    platform: row.platform || 'instagram',
    accountId: row.account_id || row.accountId || '17841406769803181',
    accountUsername: row.account_username || row.accountUsername || 'gabolonhez',
    postId: row.post_id ?? row.postId ?? null,
    postUrl: row.post_url ?? row.postUrl ?? null,
    postThumbnail: row.post_thumbnail ?? row.postThumbnail ?? null,
    scope: normalizeScopeFromDb(row.scope),
    keywords: row.keywords || [],
    matchType: row.match_type || row.matchType || 'exact',
    dmTriggerEnabled: row.dm_trigger_enabled ?? row.dmTriggerEnabled ?? true,
    dmMessage: row.dm_message || row.dmMessage || '',
    dmMessages: row.dm_messages || row.dmMessages || [],
    openingDmEnabled: row.opening_dm_enabled ?? row.openingDmEnabled ?? false,
    openingDmMessage: row.opening_dm_message ?? row.openingDmMessage ?? null,
    openingDmButtonLabel: row.opening_dm_button_label ?? row.openingDmButtonLabel ?? null,
    cardImageUrl: row.card_image_url ?? row.cardImageUrl ?? null,
    cardTitle: row.card_title ?? row.cardTitle ?? null,
    cardSubtitle: row.card_subtitle ?? row.cardSubtitle ?? null,
    linkButtonLabel: row.link_button_label || row.linkButtonLabel || 'Acessar Link',
    targetUrl: row.target_url ?? row.targetUrl ?? null,
    secondaryButtonLabel: row.secondary_button_label ?? row.secondaryButtonLabel ?? null,
    secondaryTargetUrl: row.secondary_target_url ?? row.secondaryTargetUrl ?? null,
    requireFollow: row.require_follow ?? row.requireFollow ?? false,
    followPromptMessage: row.follow_prompt_message ?? row.followPromptMessage ?? null,
    followPromptButtonLabel: row.follow_prompt_button_label ?? row.followPromptButtonLabel ?? null,
    followUpEnabled: row.follow_up_enabled ?? row.followUpEnabled ?? false,
    followUpMessage: row.follow_up_message ?? row.followUpMessage ?? null,
    followUpDelayMinutes: row.follow_up_delay_minutes ?? row.followUpDelayMinutes ?? 15,
    publicReplyEnabled: row.public_reply_enabled ?? row.publicReplyEnabled ?? true,
    publicReplyMessages: row.public_reply_messages || row.publicReplyMessages || [],
    isActive: row.is_active ?? row.isActive ?? true,
    dmsSentCount: row.dms_sent_count || row.dmsSentCount || 0,
    clicksCount: row.clicks_count || row.clicksCount || 0,
    ctr: Number(row.ctr) || row.ctr || 0,
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
    updatedAt: row.updated_at || row.updatedAt || new Date().toISOString(),
  };
}

function toDbLog(l: Partial<DmLog>): any {
  return {
    id: l.id,
    campaign_id: l.campaignId || null,
    campaign_name: l.campaignName || 'Campanha',
    platform: l.platform || 'instagram',
    commenter_id: l.commenterId || '',
    commenter_username: l.commenterUsername || 'usuario',
    comment_text: l.commentText || '',
    status: l.status || 'SENT',
    error_message: l.errorMessage || null,
    public_reply_sent: l.publicReplySent ?? true,
    created_at: l.createdAt || new Date().toISOString(),
  };
}

function fromDbLog(row: any): DmLog {
  return {
    id: row.id,
    campaignId: row.campaign_id || row.campaignId || '',
    campaignName: row.campaign_name || row.campaignName || '',
    platform: row.platform || 'instagram',
    commenterId: row.commenter_id || row.commenterId || '',
    commenterUsername: row.commenter_username || row.commenterUsername || '',
    commentText: row.comment_text ?? row.commentText ?? '',
    status: row.status || 'SENT',
    errorMessage: row.error_message ?? row.errorMessage ?? null,
    publicReplySent: row.public_reply_sent ?? row.publicReplySent ?? true,
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
  };
}

export async function getDmCampaigns(): Promise<DmCampaign[]> {
  try {
    const { data, error } = await supabase
      .from('dm_campaigns')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && data) {
      const mapped = data.map(fromDbCampaign);
      const store = getLocalStore('dm_campaigns');
      mapped.forEach((item) => {
        store[item.id] = item;
      });
      return mapped;
    }
  } catch (e) {
    // Fallback silencioso para memória
  }
  const store = getLocalStore('dm_campaigns');
  return Object.values(store) as DmCampaign[];
}

export async function saveDmCampaign(campaign: Partial<DmCampaign>): Promise<DmCampaign> {
  const candidateId = campaign.id && campaign.id.trim() !== '' ? campaign.id.trim() : null;
  const id = candidateId || `camp_${Date.now()}`;
  const now = new Date().toISOString();
  const existing = candidateId ? await getDocById<DmCampaign>('dm_campaigns', candidateId) : null;

  const fullCampaign: DmCampaign = {
    ...campaign,
    id,
    name: campaign.name || 'Nova Campanha',
    platform: campaign.platform || 'instagram',
    accountId: campaign.accountId || '17841406769803181',
    accountUsername: campaign.accountUsername || 'gabolonhez',
    postId: campaign.postId || null,
    postUrl: campaign.postUrl || null,
    postThumbnail: campaign.postThumbnail || null,
    scope: campaign.scope || 'any',
    keywords: campaign.keywords || [],
    matchType: campaign.matchType || 'exact',
    dmTriggerEnabled: campaign.dmTriggerEnabled ?? true,
    dmMessage: campaign.dmMessage || 'Olá {username}! Aqui está o seu acesso exclusivo.',
    dmMessages: campaign.dmMessages || [campaign.dmMessage || 'Olá {username}! Aqui está o seu acesso exclusivo.'],
    openingDmEnabled: campaign.openingDmEnabled ?? false,
    openingDmMessage: campaign.openingDmMessage || null,
    openingDmButtonLabel: campaign.openingDmButtonLabel || null,
    cardImageUrl: campaign.cardImageUrl || null,
    cardTitle: campaign.cardTitle || null,
    cardSubtitle: campaign.cardSubtitle || null,
    linkButtonLabel: campaign.linkButtonLabel || 'Acessar Link',
    targetUrl: campaign.targetUrl || null,
    secondaryButtonLabel: campaign.secondaryButtonLabel || null,
    secondaryTargetUrl: campaign.secondaryTargetUrl || null,
    requireFollow: campaign.requireFollow ?? false,
    followPromptMessage: campaign.followPromptMessage || null,
    followPromptButtonLabel: campaign.followPromptButtonLabel || null,
    followUpEnabled: campaign.followUpEnabled ?? false,
    followUpMessage: campaign.followUpMessage || null,
    followUpDelayMinutes: campaign.followUpDelayMinutes ?? 15,
    publicReplyEnabled: campaign.publicReplyEnabled ?? true,
    publicReplyMessages: campaign.publicReplyMessages || ['Enviado no direct! 🚀'],
    isActive: campaign.isActive ?? true,
    dmsSentCount: existing ? existing.dmsSentCount : 0,
    clicksCount: existing ? existing.clicksCount : 0,
    ctr: existing ? existing.ctr : 0,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  // Guardar em memória
  const store = getLocalStore('dm_campaigns');
  store[id] = fullCampaign;

  // Persistir no Supabase com mapeamento snake_case correto
  const dbRow = toDbCampaign(fullCampaign);
  const { error } = await supabase.from('dm_campaigns').upsert(dbRow);
  if (error) {
    console.error('[DB] Erro ao persistir dm_campaigns no Supabase:', error);
    throw new Error(`Falha ao persistir no Supabase: ${error.message}`);
  }

  return fullCampaign;
}

export async function deleteDmCampaign(id: string): Promise<void> {
  const store = getLocalStore('dm_campaigns');
  delete store[id];
  const { error } = await supabase.from('dm_campaigns').delete().eq('id', id);
  if (error) {
    console.error('[DB] Erro ao excluir dm_campaigns:', error);
    throw new Error(`Falha ao excluir no banco: ${error.message}`);
  }
}

export async function toggleDmCampaign(id: string, isActive: boolean): Promise<DmCampaign> {
  const campaigns = await getDmCampaigns();
  const existing = campaigns.find((c) => c.id === id);
  if (!existing) {
    throw new Error(`Campanha ${id} não encontrada`);
  }
  return saveDmCampaign({ ...existing, isActive });
}

export async function getDmLogs(): Promise<DmLog[]> {
  try {
    const { data, error } = await supabase
      .from('dm_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (!error && data) {
      return data.map(fromDbLog);
    }
  } catch (e) {}
  const store = getLocalStore('dm_logs');
  return Object.values(store) as DmLog[];
}

export async function addDmLog(log: Partial<DmLog>): Promise<DmLog> {
  const id = log.id || `log_${Date.now()}`;
  const fullLog: DmLog = {
    id,
    campaignId: log.campaignId || '',
    campaignName: log.campaignName || 'Campanha',
    platform: log.platform || 'instagram',
    commenterId: log.commenterId || '',
    commenterUsername: log.commenterUsername || 'usuario',
    commentText: log.commentText || '',
    status: log.status || 'SENT',
    errorMessage: log.errorMessage || null,
    publicReplySent: log.publicReplySent ?? true,
    createdAt: new Date().toISOString(),
    ...log,
  };

  const store = getLocalStore('dm_logs');
  store[id] = fullLog;

  try {
    const dbRow = toDbLog(fullLog);
    await supabase.from('dm_logs').upsert(dbRow);
  } catch (err) {
    console.error('[DB] Erro ao persistir dm_log:', err);
  }

  return fullLog;
}

export async function getTrackedLinks(): Promise<TrackedLinkItem[]> {
  return getCollectionData<TrackedLinkItem>('tracked_links', 'created_at');
}

export async function saveTrackedLink(link: Partial<TrackedLinkItem>): Promise<TrackedLinkItem> {
  const id = link.id || `trk_${Date.now()}`;
  const fullLink: TrackedLinkItem = {
    id,
    campaignId: link.campaignId || '',
    campaignName: link.campaignName || 'Campanha',
    platform: link.platform || 'instagram',
    label: link.label || 'Link',
    destinationUrl: link.destinationUrl || 'https://createflow.ai',
    shortSlug: link.shortSlug || `cf-${Date.now().toString(36)}`,
    shortUrl: link.shortUrl || `https://createflow.io/r/${link.shortSlug || Date.now().toString(36)}`,
    clicks: link.clicks || 0,
    uniqueClicks: link.uniqueClicks || 0,
    ctr: link.ctr || 0,
    createdAt: new Date().toISOString(),
    ...link,
  };
  await setDocData('tracked_links', id, fullLink);
  return fullLink;
}

export async function getSocialConversations(): Promise<SocialConversation[]> {
  return getCollectionData<SocialConversation>('social_conversations', 'last_message_timestamp');
}

export async function sendSocialMessage(conversationId: string, text: string): Promise<SocialMessage> {
  const conv = await getDocById<SocialConversation>('social_conversations', conversationId);
  const newMsg: SocialMessage = {
    id: `msg_${Date.now()}`,
    sender: 'me',
    text,
    timestamp: new Date().toISOString(),
  };

  if (conv) {
    const updatedConv: SocialConversation = {
      ...conv,
      lastMessageText: text,
      lastMessageTimestamp: newMsg.timestamp,
      messages: [...conv.messages, newMsg],
    };
    await setDocData('social_conversations', conversationId, updatedConv);
  }

  return newMsg;
}

export async function getTrackedLinkBySlug(slug: string): Promise<TrackedLinkItem | null> {
  const links = await getTrackedLinks();
  return links.find((l) => l.shortSlug === slug) || null;
}

export async function recordLinkClick(slug: string): Promise<string | null> {
  const link = await getTrackedLinkBySlug(slug);
  if (!link) return null;

  const clicks = (link.clicks || 0) + 1;
  const uniqueClicks = (link.uniqueClicks || 0) + 1;
  const ctr = Number(((uniqueClicks / Math.max(clicks, 1)) * 100).toFixed(1));

  const updated: TrackedLinkItem = {
    ...link,
    clicks,
    uniqueClicks,
    ctr,
  };
  await setDocData('tracked_links', link.id, updated);
  return link.destinationUrl;
}

// ==========================================
// RADAR VIRAL DE PERFIS & POSTS SALVOS ACCESSORS
// ==========================================

function toDbMonitoredProfile(p: Partial<MonitoredProfile>): Record<string, unknown> {
  return {
    id: p.id,
    platform: p.platform || 'instagram',
    handle: (p.handle || '').replace(/^@/, '').trim(),
    display_name: p.displayName ?? null,
    profile_url: p.profileUrl ?? null,
    avatar_url: p.avatarUrl ?? null,
    niche_tag: p.nicheTag ?? null,
    followers_count: p.followersCount ?? 0,
    avg_engagement: p.avgEngagement ?? 0,
    posts_captured_count: p.postsCapturedCount ?? 0,
    last_synced_at: p.lastSyncedAt ?? null,
    created_at: p.createdAt || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

function fromDbMonitoredProfile(row: Record<string, unknown>): MonitoredProfile {
  return {
    id: String(row.id || ''),
    platform: (row.platform as Platform) || 'instagram',
    handle: String(row.handle || '').replace(/^@/, ''),
    displayName: (row.display_name ?? row.displayName ?? null) as string | null,
    profileUrl: (row.profile_url ?? row.profileUrl ?? null) as string | null,
    avatarUrl: (row.avatar_url ?? row.avatarUrl ?? null) as string | null,
    nicheTag: (row.niche_tag ?? row.nicheTag ?? null) as string | null,
    followersCount: Number(row.followers_count ?? row.followersCount ?? 0),
    avgEngagement: Number(row.avg_engagement ?? row.avgEngagement ?? 0),
    postsCapturedCount: Number(row.posts_captured_count ?? row.postsCapturedCount ?? 0),
    lastSyncedAt: (row.last_synced_at ?? row.lastSyncedAt ?? null) as string | null,
    createdAt: String(row.created_at ?? row.createdAt ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.updatedAt ?? new Date().toISOString()),
  };
}

function toDbCapturedPost(p: Partial<CapturedPost>): Record<string, unknown> {
  return {
    id: p.id,
    source: p.source || 'saved',
    profile_id: p.profileId ?? null,
    platform: p.platform || 'instagram',
    post_url: p.postUrl ?? null,
    external_id: p.externalId ?? null,
    author_name: p.authorName ?? null,
    author_handle: p.authorHandle ?? null,
    caption_text: p.captionText || '',
    media_type: p.mediaType || 'text',
    media_url: p.mediaUrl ?? null,
    likes_count: p.likesCount ?? 0,
    comments_count: p.commentsCount ?? 0,
    views_count: p.viewsCount ?? 0,
    shares_count: p.sharesCount ?? 0,
    engagement_score: p.engagementScore ?? 0,
    outlier_score: p.outlierScore ?? 1.0,
    ai_hook_summary: p.aiHookSummary ?? null,
    status: p.status || 'new',
    published_at: p.publishedAt ?? null,
    captured_at: p.capturedAt || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

function fromDbCapturedPost(row: Record<string, unknown>): CapturedPost {
  return {
    id: String(row.id || ''),
    source: (row.source as CapturedPostSource) || 'saved',
    profileId: (row.profile_id ?? row.profileId ?? null) as string | null,
    platform: (row.platform as Platform) || 'instagram',
    postUrl: (row.post_url ?? row.postUrl ?? null) as string | null,
    externalId: (row.external_id ?? row.externalId ?? null) as string | null,
    authorName: (row.author_name ?? row.authorName ?? null) as string | null,
    authorHandle: (row.author_handle ?? row.authorHandle ?? null) as string | null,
    captionText: String(row.caption_text ?? row.captionText ?? ''),
    mediaType: (row.media_type ?? row.mediaType ?? 'text') as CapturedMediaType,
    mediaUrl: (row.media_url ?? row.mediaUrl ?? null) as string | null,
    likesCount: Number(row.likes_count ?? row.likesCount ?? 0),
    commentsCount: Number(row.comments_count ?? row.commentsCount ?? 0),
    viewsCount: Number(row.views_count ?? row.viewsCount ?? 0),
    sharesCount: Number(row.shares_count ?? row.sharesCount ?? 0),
    engagementScore: Number(row.engagement_score ?? row.engagementScore ?? 0),
    outlierScore: Number(row.outlier_score ?? row.outlierScore ?? 1.0),
    aiHookSummary: (row.ai_hook_summary ?? row.aiHookSummary ?? null) as string | null,
    status: (row.status as CapturedPostStatus) || 'new',
    publishedAt: (row.published_at ?? row.publishedAt ?? null) as string | null,
    capturedAt: String(row.captured_at ?? row.capturedAt ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.updatedAt ?? new Date().toISOString()),
  };
}

function buildDefaultProfileUrl(platform: Platform, handle: string): string {
  const clean = handle.replace(/^@/, '').trim();
  switch (platform) {
    case 'instagram':
      return `https://www.instagram.com/${clean}/`;
    case 'linkedin':
      return `https://www.linkedin.com/in/${clean}/`;
    case 'x':
      return `https://x.com/${clean}`;
    case 'tiktok':
      return `https://www.tiktok.com/@${clean}`;
  }
}

export function normalizePostUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.origin}${cleanPath}`.toLowerCase();
  } catch {
    return trimmed.split('?')[0].replace(/\/+$/, '').toLowerCase();
  }
}

export async function getMonitoredProfiles(): Promise<MonitoredProfile[]> {
  const raw = await getCollectionData<Record<string, unknown>>('monitored_profiles', 'created_at');
  return raw.map(fromDbMonitoredProfile);
}

export async function saveMonitoredProfile(
  profile: Partial<MonitoredProfile> & { platform: Platform; handle: string }
): Promise<MonitoredProfile> {
  const cleanHandle = profile.handle.replace(/^@/, '').trim();
  const existing = await getMonitoredProfiles();
  const matched =
    existing.find((p) => p.id === profile.id) ||
    existing.find(
      (p) =>
        p.platform === profile.platform &&
        p.handle.toLowerCase() === cleanHandle.toLowerCase()
    );

  const now = new Date().toISOString();
  const id = matched?.id || profile.id || `prof_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const fullProfile: MonitoredProfile = {
    id,
    platform: profile.platform,
    handle: cleanHandle,
    displayName: profile.displayName ?? matched?.displayName ?? cleanHandle,
    profileUrl:
      profile.profileUrl ||
      matched?.profileUrl ||
      buildDefaultProfileUrl(profile.platform, cleanHandle),
    avatarUrl: profile.avatarUrl ?? matched?.avatarUrl ?? null,
    nicheTag: profile.nicheTag ?? matched?.nicheTag ?? null,
    followersCount: profile.followersCount ?? matched?.followersCount ?? 0,
    avgEngagement: profile.avgEngagement ?? matched?.avgEngagement ?? 0,
    postsCapturedCount: profile.postsCapturedCount ?? matched?.postsCapturedCount ?? 0,
    lastSyncedAt: profile.lastSyncedAt ?? matched?.lastSyncedAt ?? null,
    createdAt: matched?.createdAt || profile.createdAt || now,
    updatedAt: now,
  };

  const store = getLocalStore('monitored_profiles');
  store[id] = fullProfile;

  try {
    await supabase.from('monitored_profiles').upsert(toDbMonitoredProfile(fullProfile));
  } catch (err) {
    console.error('[DB] Erro ao persistir monitored_profile:', err);
  }

  return fullProfile;
}

export async function deleteMonitoredProfile(id: string): Promise<void> {
  await deleteDocData('monitored_profiles', id);
}

export async function getCapturedPosts(): Promise<CapturedPost[]> {
  const raw = await getCollectionData<Record<string, unknown>>('captured_posts', 'captured_at');
  return raw.map(fromDbCapturedPost);
}

export async function upsertCapturedPosts(
  items: RadarIngestPostInput[],
  options?: {
    source?: CapturedPostSource;
    platform?: Platform;
    profileId?: string | null;
    defaultAuthorHandle?: string | null;
  }
): Promise<{
  posts: CapturedPost[];
  importedCount: number;
  updatedCount: number;
}> {
  const existingPosts = await getCapturedPosts();
  const byNormalizedUrl = new Map<string, CapturedPost>();
  const byExternalKey = new Map<string, CapturedPost>();

  for (const post of existingPosts) {
    const normUrl = normalizePostUrl(post.postUrl);
    if (normUrl) byNormalizedUrl.set(normUrl, post);
    if (post.externalId) byExternalKey.set(`${post.platform}:${post.externalId}`, post);
  }

  const now = new Date().toISOString();
  let importedCount = 0;
  let updatedCount = 0;

  const workingMap = new Map<string, CapturedPost>(existingPosts.map((p) => [p.id, p]));

  for (const rawItem of items) {
    const captionText = (rawItem.captionText || '').trim();
    const normUrl = normalizePostUrl(rawItem.postUrl);
    if (!captionText && !normUrl) continue;

    const platform: Platform = rawItem.platform || options?.platform || 'instagram';
    const existing =
      (normUrl ? byNormalizedUrl.get(normUrl) : undefined) ||
      (rawItem.externalId ? byExternalKey.get(`${platform}:${rawItem.externalId}`) : undefined);

    const likesCount = parseCompactMetric(rawItem.likesCount);
    const commentsCount = parseCompactMetric(rawItem.commentsCount);
    const viewsCount = parseCompactMetric(rawItem.viewsCount);
    const sharesCount = parseCompactMetric(rawItem.sharesCount);
    const engagementScore = computeEngagementScore({
      likesCount,
      commentsCount,
      viewsCount,
      sharesCount,
    });

    const cleanHandle = (
      rawItem.authorHandle ||
      options?.defaultAuthorHandle ||
      existing?.authorHandle ||
      ''
    )
      .replace(/^@/, '')
      .trim();

    const id =
      existing?.id || `cap_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const nextPost: CapturedPost = {
      id,
      source: existing?.source || options?.source || 'saved',
      profileId: options?.profileId ?? existing?.profileId ?? null,
      platform,
      postUrl: rawItem.postUrl?.trim() || existing?.postUrl || null,
      externalId: rawItem.externalId || existing?.externalId || null,
      authorName: rawItem.authorName || existing?.authorName || cleanHandle || null,
      authorHandle: cleanHandle || null,
      captionText: captionText || existing?.captionText || '',
      mediaType: rawItem.mediaType || existing?.mediaType || 'text',
      mediaUrl: rawItem.mediaUrl || existing?.mediaUrl || null,
      likesCount: Math.max(likesCount, existing?.likesCount || 0),
      commentsCount: Math.max(commentsCount, existing?.commentsCount || 0),
      viewsCount: Math.max(viewsCount, existing?.viewsCount || 0),
      sharesCount: Math.max(sharesCount, existing?.sharesCount || 0),
      engagementScore: Math.max(engagementScore, existing?.engagementScore || 0),
      outlierScore: existing?.outlierScore || 1.0,
      aiHookSummary: rawItem.aiHookSummary || existing?.aiHookSummary || null,
      status: existing?.status || 'new',
      publishedAt: rawItem.publishedAt || existing?.publishedAt || null,
      capturedAt: existing?.capturedAt || now,
      updatedAt: now,
    };

    workingMap.set(id, nextPost);
    if (normUrl) byNormalizedUrl.set(normUrl, nextPost);
    if (nextPost.externalId) byExternalKey.set(`${platform}:${nextPost.externalId}`, nextPost);

    if (existing) updatedCount += 1;
    else importedCount += 1;
  }

  const allPosts = Array.from(workingMap.values());
  const { posts: scoredPosts, profileBaselines } = recalculateOutlierScores(allPosts);

  const store = getLocalStore('captured_posts');
  const touchedIds = new Set<string>();

  for (const post of scoredPosts) {
    const prev = workingMap.get(post.id);
    if (!prev || prev.outlierScore !== post.outlierScore || post.updatedAt === now) {
      store[post.id] = post;
      touchedIds.add(post.id);
    }
  }

  try {
    const rowsToPersist = scoredPosts.filter((p) => touchedIds.has(p.id)).map(toDbCapturedPost);
    if (rowsToPersist.length > 0) {
      await supabase.from('captured_posts').upsert(rowsToPersist);
    }
  } catch (err) {
    console.error('[DB] Erro ao persistir captured_posts:', err);
  }

  // Atualizar estatísticas nos perfis monitorados relacionados
  if (options?.profileId || Object.keys(profileBaselines).length > 0) {
    const profiles = await getMonitoredProfiles();
    for (const profile of profiles) {
      const profilePosts = scoredPosts.filter(
        (p) =>
          p.profileId === profile.id ||
          (p.platform === profile.platform &&
            p.authorHandle?.toLowerCase() === profile.handle.toLowerCase())
      );
      if (profilePosts.length > 0 && (options?.profileId === profile.id || profilePosts.some((p) => touchedIds.has(p.id)))) {
        const baseline = profileBaselines[profile.id] ?? profile.avgEngagement;
        await saveMonitoredProfile({
          ...profile,
          avgEngagement: baseline,
          postsCapturedCount: profilePosts.length,
          lastSyncedAt: now,
        });
      }
    }
  }

  const sorted = scoredPosts.sort((a, b) =>
    String(b.capturedAt).localeCompare(String(a.capturedAt))
  );

  return {
    posts: sorted,
    importedCount,
    updatedCount,
  };
}

export async function updateCapturedPostStatus(
  id: string,
  status: CapturedPostStatus
): Promise<void> {
  await updateDocData('captured_posts', id, { status });
}

export async function deleteCapturedPost(id: string): Promise<void> {
  await deleteDocData('captured_posts', id);
}



