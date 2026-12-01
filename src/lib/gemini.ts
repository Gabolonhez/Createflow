import type { AiProviderId, AiProviderUpdateInput } from '@/types';

export interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

interface RuntimeAiConfig {
  provider: AiProviderId;
  apiKey: string;
  model?: string;
  baseUrl?: string;
  geminiFallbackKey?: string;
}

const DEFAULT_MODELS: Record<AiProviderId, string> = {
  gemini: 'gemini-2.5-flash',
  anthropic: 'claude-sonnet-4-5',
  openai: 'gpt-4o-mini',
  deepseek: 'deepseek-chat',
  opencode: 'claude-sonnet-4-5',
  openrouter: 'google/gemini-2.5-flash',
  custom: 'gpt-4o-mini',
};

const GEMINI_FALLBACK_MODELS = [
  'gemini-2.5-flash',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemini-3-flash-preview',
];

const PROVIDER_LABELS: Record<AiProviderId, string> = {
  gemini: 'Google Gemini',
  anthropic: 'Anthropic Claude',
  openai: 'OpenAI',
  deepseek: 'DeepSeek',
  opencode: 'OpenCode',
  openrouter: 'OpenRouter',
  custom: 'Custom API',
};

function missingKeyError(provider: AiProviderId): Error {
  return new Error(
    `Chave de API (${PROVIDER_LABELS[provider]}) não configurada. Acesse Conexões & Integrações → Provedor de IA para conectar e salvar sua chave.`
  );
}

/**
 * Parses model text output into JSON, stripping markdown fences or surrounding chatter.
 */
export function parseModelJson<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const candidates: string[] = [trimmed];

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    candidates.push(fenceMatch[1].trim());
  }

  const firstObj = trimmed.indexOf('{');
  const lastObj = trimmed.lastIndexOf('}');
  const firstArr = trimmed.indexOf('[');
  const lastArr = trimmed.lastIndexOf(']');

  const objSlice = firstObj !== -1 && lastObj > firstObj ? trimmed.slice(firstObj, lastObj + 1) : null;
  const arrSlice = firstArr !== -1 && lastArr > firstArr ? trimmed.slice(firstArr, lastArr + 1) : null;

  if (arrSlice && (firstObj === -1 || firstArr < firstObj)) {
    candidates.push(arrSlice);
    if (objSlice) candidates.push(objSlice);
  } else {
    if (objSlice) candidates.push(objSlice);
    if (arrSlice) candidates.push(arrSlice);
  }

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate) as T;
    } catch {
      // Try next extracted candidate
    }
  }

  throw new Error('A resposta do modelo não pôde ser analisada como JSON válido.');
}

/**
 * Resolves the normalized chat completions endpoint URL for OpenAI-compatible providers.
 */
export function resolveOpenAiCompatibleEndpoint(provider: AiProviderId, customBaseUrl?: string): string {
  const cleanCustom = (customBaseUrl || '').trim().replace(/\/+$/, '');

  const normalizeChatUrl = (base: string): string =>
    base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;

  switch (provider) {
    case 'openai':
      return cleanCustom ? normalizeChatUrl(cleanCustom) : 'https://api.openai.com/v1/chat/completions';
    case 'deepseek':
      return cleanCustom ? normalizeChatUrl(cleanCustom) : 'https://api.deepseek.com/chat/completions';
    case 'opencode':
      return cleanCustom ? normalizeChatUrl(cleanCustom) : 'https://opencode.ai/zen/v1/chat/completions';
    case 'openrouter':
      return cleanCustom ? normalizeChatUrl(cleanCustom) : 'https://openrouter.ai/api/v1/chat/completions';
    case 'custom':
      if (!cleanCustom) {
        throw new Error('Informe a Base URL para o provedor Custom em Conexões & Integrações → Provedor de IA.');
      }
      return normalizeChatUrl(cleanCustom);
    default:
      throw new Error(`Provedor ${provider} não usa endpoint OpenAI-compatible.`);
  }
}

async function resolveRuntimeConfig(override?: AiProviderUpdateInput): Promise<RuntimeAiConfig> {
  const { getActiveAiRuntimeConfig, resolveAiRuntimeConfigForProvider } = await import('./db');
  if (!override) {
    return getActiveAiRuntimeConfig();
  }

  const baseForProvider = await resolveAiRuntimeConfigForProvider(override.provider);
  return {
    provider: override.provider,
    apiKey: override.apiKey?.trim() || (override.clearKey ? '' : baseForProvider.apiKey),
    model: override.model !== undefined ? override.model.trim() || undefined : baseForProvider.model,
    baseUrl: override.baseUrl !== undefined ? override.baseUrl.trim() || undefined : baseForProvider.baseUrl,
    geminiFallbackKey: baseForProvider.geminiFallbackKey,
  };
}

interface GeminiPayload {
  contents: { parts: (Record<string, unknown>)[] }[];
  systemInstruction?: { parts: { text: string }[] };
  generationConfig?: { responseMimeType: string };
}

interface GeminiResponseJson {
  error?: { message?: string };
  candidates?: { content?: { parts?: { text?: string }[] } }[];
}

async function callGemini(
  apiKey: string,
  parts: GeminiPart[],
  systemInstruction?: string,
  jsonMode = false,
  preferredModel?: string
): Promise<string> {
  if (!apiKey) {
    throw missingKeyError('gemini');
  }

  const models = preferredModel
    ? [preferredModel]
    : GEMINI_FALLBACK_MODELS;

  const formattedParts = parts.map((p): Record<string, unknown> => {
    if (p.inlineData) {
      return {
        inline_data: {
          mime_type: p.inlineData.mimeType,
          data: p.inlineData.data,
        },
      };
    }
    return { text: p.text || '' };
  });

  let lastErrorMessage = '';

  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
      const body: GeminiPayload = {
        contents: [{ parts: formattedParts }],
      };

      if (jsonMode) {
        body.generationConfig = { responseMimeType: 'application/json' };
      }
      if (systemInstruction) {
        body.systemInstruction = { parts: [{ text: systemInstruction }] };
      }

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = (await response.json().catch(() => ({}))) as GeminiResponseJson;

      if (!response.ok) {
        const msg = data.error?.message || `Status HTTP ${response.status}`;
        if (response.status === 429 || msg.includes('Quota exceeded') || msg.includes('limit: 0')) {
          lastErrorMessage = 'Cota do modelo Gemini excedida.';
          continue;
        }
        if (response.status === 404 || response.status === 503 || response.status === 500) {
          lastErrorMessage = `Modelo ${model} temporariamente indisponível (${response.status}).`;
          continue;
        }
        throw new Error(`Erro no Gemini (${model}): ${msg}`);
      }

      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        throw new Error('A API do Gemini retornou uma resposta vazia.');
      }

      return text;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro inesperado no Gemini.';
      if (message.includes('não configurada')) {
        throw err;
      }
      lastErrorMessage = message;
    }
  }

  throw new Error(
    lastErrorMessage || 'Não foi possível se comunicar com o Gemini. Verifique sua chave em Conexões & Integrações.'
  );
}

interface AnthropicResponseJson {
  error?: { message?: string };
  content?: { type?: string; text?: string }[];
}

async function callAnthropic(
  apiKey: string,
  parts: GeminiPart[],
  systemInstruction?: string,
  jsonMode = false,
  preferredModel?: string
): Promise<string> {
  if (!apiKey) {
    throw missingKeyError('anthropic');
  }

  const model = preferredModel || DEFAULT_MODELS.anthropic;
  const contentBlocks: Record<string, unknown>[] = [];

  for (const p of parts) {
    if (p.inlineData) {
      if (!p.inlineData.mimeType.startsWith('image/')) {
        throw new Error('O provedor Anthropic aceita apenas imagens; vídeos e áudios requerem uma chave Gemini.');
      }
      contentBlocks.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: p.inlineData.mimeType,
          data: p.inlineData.data,
        },
      });
    } else if (p.text) {
      contentBlocks.push({ type: 'text', text: p.text });
    }
  }

  const finalSystem = jsonMode
    ? `${systemInstruction ? `${systemInstruction}\n\n` : ''}Responda EXCLUSIVAMENTE com JSON válido, sem markdown nem texto adicional.`
    : systemInstruction;

  const payload: Record<string, unknown> = {
    model,
    max_tokens: 4096,
    messages: [{ role: 'user', content: contentBlocks }],
  };

  if (finalSystem) {
    payload.system = finalSystem;
  }

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey.trim(),
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as AnthropicResponseJson;
  if (!response.ok) {
    const msg = data.error?.message || `Status HTTP ${response.status}`;
    throw new Error(`Erro na Anthropic (${model}): ${msg}`);
  }

  const text = (data.content || [])
    .filter((b) => b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text as string)
    .join('\n')
    .trim();

  if (!text) {
    throw new Error('A API da Anthropic retornou uma resposta vazia.');
  }

  return text;
}

interface OpenAiChatResponseJson {
  error?: { message?: string };
  choices?: { message?: { content?: string | null } }[];
}

async function callOpenAiCompatible(
  cfg: RuntimeAiConfig,
  parts: GeminiPart[],
  systemInstruction?: string,
  jsonMode = false
): Promise<string> {
  if (!cfg.apiKey && cfg.provider !== 'custom') {
    throw missingKeyError(cfg.provider);
  }

  const endpoint = resolveOpenAiCompatibleEndpoint(cfg.provider, cfg.baseUrl);
  const model = cfg.model || DEFAULT_MODELS[cfg.provider];

  const userContent: Record<string, unknown>[] = [];
  let hasImage = false;
  for (const p of parts) {
    if (p.inlineData) {
      if (!p.inlineData.mimeType.startsWith('image/')) {
        throw new Error(
          `O provedor ${PROVIDER_LABELS[cfg.provider]} aceita apenas texto/imagem; vídeos e áudios requerem uma chave Gemini.`
        );
      }
      hasImage = true;
      userContent.push({
        type: 'image_url',
        image_url: {
          url: `data:${p.inlineData.mimeType};base64,${p.inlineData.data}`,
        },
      });
    } else if (p.text) {
      userContent.push({ type: 'text', text: p.text });
    }
  }

  const messages: { role: string; content: string | Record<string, unknown>[] }[] = [];
  const finalSystem = jsonMode
    ? `${systemInstruction ? `${systemInstruction}\n\n` : ''}Responda EXCLUSIVAMENTE com um JSON válido, sem blocos markdown.`
    : systemInstruction;

  if (finalSystem) {
    messages.push({ role: 'system', content: finalSystem });
  }

  if (hasImage) {
    messages.push({ role: 'user', content: userContent });
  } else {
    const joinedText = parts.map((p) => p.text || '').join('\n').trim();
    messages.push({ role: 'user', content: joinedText });
  }

  const payload: Record<string, unknown> = {
    model,
    messages,
  };

  if (
    jsonMode &&
    (cfg.provider === 'openai' || (cfg.provider === 'deepseek' && !model.includes('reasoner')))
  ) {
    payload.response_format = { type: 'json_object' };
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (cfg.apiKey) {
    headers.Authorization = `Bearer ${cfg.apiKey.trim()}`;
  }
  if (cfg.provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://createflow.gabrielbolonhez.com';
    headers['X-Title'] = 'CreateFlow';
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as OpenAiChatResponseJson;
  if (!response.ok) {
    const msg = data.error?.message || `Status HTTP ${response.status}`;
    throw new Error(`Erro em ${PROVIDER_LABELS[cfg.provider]} (${model}): ${msg}`);
  }

  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) {
    throw new Error(`A API de ${PROVIDER_LABELS[cfg.provider]} retornou uma resposta vazia.`);
  }

  return text;
}

async function runConfiguredAi(
  parts: GeminiPart[],
  systemInstruction?: string,
  jsonMode = false,
  override?: AiProviderUpdateInput
): Promise<string> {
  const cfg = await resolveRuntimeConfig(override);
  const hasNonImageBinary = parts.some(
    (p) => p.inlineData && !p.inlineData.mimeType.startsWith('image/')
  );

  if (hasNonImageBinary && cfg.provider !== 'gemini') {
    if (!cfg.geminiFallbackKey) {
      throw new Error(
        `Análise de vídeo/áudio requer uma chave do Gemini configurada como fallback em Conexões & Integrações → Provedor de IA.`
      );
    }
    return callGemini(cfg.geminiFallbackKey, parts, systemInstruction, jsonMode);
  }

  switch (cfg.provider) {
    case 'gemini':
      return callGemini(cfg.apiKey, parts, systemInstruction, jsonMode, cfg.model);
    case 'anthropic':
      return callAnthropic(cfg.apiKey, parts, systemInstruction, jsonMode, cfg.model);
    default:
      return callOpenAiCompatible(cfg, parts, systemInstruction, jsonMode);
  }
}

export async function generateText(prompt: string, systemInstruction?: string): Promise<string> {
  return runConfiguredAi([{ text: prompt }], systemInstruction, false);
}

export async function generateJson<T>(prompt: string, systemInstruction?: string): Promise<T> {
  const text = await runConfiguredAi([{ text: prompt }], systemInstruction, true);
  return parseModelJson<T>(text);
}

export async function generateMultimodalJson<T>(
  parts: GeminiPart[],
  systemInstruction?: string
): Promise<T> {
  const text = await runConfiguredAi(parts, systemInstruction, true);
  return parseModelJson<T>(text);
}

export async function testAiProviderConnection(override?: AiProviderUpdateInput): Promise<{
  ok: boolean;
  provider: AiProviderId;
  model: string;
  latencyMs?: number;
  error?: string;
}> {
  const startedAt = Date.now();
  const cfg = await resolveRuntimeConfig(override);
  const resolvedModel = cfg.model || DEFAULT_MODELS[cfg.provider];

  try {
    await runConfiguredAi([{ text: 'Responda apenas: OK' }], undefined, false, override);

    return {
      ok: true,
      provider: cfg.provider,
      model: resolvedModel,
      latencyMs: Date.now() - startedAt,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      provider: cfg.provider,
      model: resolvedModel,
      latencyMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : 'Falha ao testar conexão com o provedor de IA.',
    };
  }
}
