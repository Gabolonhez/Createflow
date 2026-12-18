import type {
  DmCampaign,
  PortfolioResourceCategory,
  PortfolioResourcePricing,
  PortfolioSyncOptions,
  PortfolioSyncResult,
} from '@/types';

const DEFAULT_PORTFOLIO_API_URL = 'https://gabrielbolonhez.com/api/resources';

export interface PortfolioResourcePayload {
  title: string;
  slug: string;
  description: string;
  category: PortfolioResourceCategory;
  type: 'ferramenta';
  pricing: PortfolioResourcePricing;
  price: string;
  keyword: string | null;
  url: string | null;
  video_url: string | null;
  thumbnail_url: string | null;
  is_pinned: boolean;
  is_new: boolean;
}

export function slugifyPortfolioResource(input: string): string {
  const normalized = input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
  return normalized || `recurso-${Date.now()}`;
}

export function cleanDmDescription(message?: string | null): string {
  if (!message) return '';
  return message
    .replace(/\{username\}/gi, '')
    .replace(/\{link\}/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolvePriceLabel(pricing: PortfolioResourcePricing): string {
  if (pricing === 'pago') return 'Pro';
  if (pricing === 'freemium') return 'Freemium';
  return 'Grátis';
}

export function buildPortfolioResourcePayload(
  campaign: DmCampaign,
  options: PortfolioSyncOptions
): PortfolioResourcePayload {
  const title =
    options.title?.trim() ||
    campaign.cardTitle?.trim() ||
    campaign.name.trim() ||
    'Ferramenta do Vídeo';

  const description =
    options.description?.trim() ||
    campaign.cardSubtitle?.trim() ||
    cleanDmDescription(campaign.dmMessage);

  const pricing: PortfolioResourcePricing = options.pricing || 'gratis';
  const category: PortfolioResourceCategory = options.category || 'IA';
  const primaryKeyword = campaign.keywords?.[0]?.trim().toUpperCase() || null;
  const slug = slugifyPortfolioResource(primaryKeyword || title);

  return {
    title,
    slug,
    description,
    category,
    type: 'ferramenta',
    pricing,
    price: resolvePriceLabel(pricing),
    keyword: primaryKeyword,
    url: campaign.targetUrl?.trim() || null,
    video_url: campaign.postUrl?.trim() || null,
    thumbnail_url:
      campaign.cardImageUrl?.trim() || campaign.postThumbnail?.trim() || null,
    is_pinned: Boolean(options.isPinned),
    is_new: true,
  };
}

async function sendDiscordToolNotification(
  payload: PortfolioResourcePayload,
  resourceUrl: string
): Promise<boolean> {
  const webhookUrl = process.env.DISCORD_TOOLS_WEBHOOK_URL?.trim();
  if (!webhookUrl) return false;

  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        embeds: [
          {
            title: payload.title,
            description: payload.description || 'Nova ferramenta publicada no hub de links.',
            url: resourceUrl,
            color: 0x3b82f6,
            fields: [
              { name: 'Categoria', value: payload.category, inline: true },
              ...(payload.keyword
                ? [{ name: 'Palavra-chave', value: `#${payload.keyword}`, inline: true }]
                : []),
              { name: 'Acesso', value: payload.price, inline: true },
            ],
            ...(payload.thumbnail_url ? { thumbnail: { url: payload.thumbnail_url } } : {}),
            footer: { text: 'Createflow → gabrielbolonhez.com/links' },
            timestamp: new Date().toISOString(),
          },
        ],
      }),
    });
    return res.ok;
  } catch (err) {
    console.warn('[PortfolioSync] Falha ao notificar Discord:', err);
    return false;
  }
}

export async function syncCampaignToPortfolioLinks(
  campaign: DmCampaign,
  options: PortfolioSyncOptions
): Promise<PortfolioSyncResult> {
  const apiUrl = (process.env.PORTFOLIO_API_URL || DEFAULT_PORTFOLIO_API_URL).trim();
  const adminKey = process.env.PORTFOLIO_ADMIN_KEY?.trim();

  if (!adminKey) {
    return {
      synced: false,
      error: 'PORTFOLIO_ADMIN_KEY não configurada no .env.local.',
    };
  }

  const resource = buildPortfolioResourcePayload(campaign, options);

  try {
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-key': adminKey,
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ adminKey, resource }),
    });

    if (!res.ok) {
      let errMsg = `HTTP ${res.status}`;
      try {
        const body = (await res.json()) as { error?: string };
        if (body?.error) errMsg = body.error;
      } catch {
        // Ignora parse caso resposta não seja JSON
      }
      return { synced: false, slug: resource.slug, error: errMsg };
    }

    const origin = new URL(apiUrl).origin;
    const resourceUrl = `${origin}/links?item=${encodeURIComponent(resource.slug)}`;
    const keywordUrl = resource.keyword
      ? `${origin}/links?keyword=${encodeURIComponent(resource.keyword)}`
      : null;

    let discordNotified = false;
    if (options.notifyDiscord) {
      discordNotified = await sendDiscordToolNotification(resource, resourceUrl);
    }

    return {
      synced: true,
      slug: resource.slug,
      resourceUrl,
      keywordUrl,
      discordNotified,
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Falha ao conectar na API do portfólio';
    return { synced: false, slug: resource.slug, error: message };
  }
}
