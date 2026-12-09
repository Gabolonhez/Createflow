const BASE_URL = 'https://graph.instagram.com/v25.0';

export interface InstagramProfile {
  user_id: string;
  username: string;
  name?: string;
  profile_picture_url?: string;
}

export const INSTAGRAM_OAUTH_SCOPES = [
  'instagram_business_basic',
  'instagram_business_manage_messages',
  'instagram_business_manage_comments',
  'instagram_business_manage_insights',
  'instagram_business_content_publish',
] as const;

export function getOAuthUrl(redirectUri: string): string {
  const clientId = process.env.INSTAGRAM_APP_ID || process.env.INSTAGRAM_CLIENT_ID || '1679209616511892';

  const scope = INSTAGRAM_OAUTH_SCOPES.join(',');

  return `https://api.instagram.com/oauth/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(
    redirectUri
  )}&scope=${scope}&response_type=code`;
}

export async function exchangeCodeForShortToken(
  code: string,
  redirectUri: string
): Promise<{ access_token: string; user_id: string }> {
  const clientId = process.env.INSTAGRAM_APP_ID || process.env.INSTAGRAM_CLIENT_ID;
  const clientSecret = process.env.INSTAGRAM_APP_SECRET || process.env.INSTAGRAM_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('INSTAGRAM_CLIENT_ID (ou INSTAGRAM_APP_ID) e INSTAGRAM_CLIENT_SECRET devem estar definidos');
  }

  const formData = new URLSearchParams();
  formData.append('client_id', clientId);
  formData.append('client_secret', clientSecret);
  formData.append('grant_type', 'authorization_code');
  formData.append('redirect_uri', redirectUri);
  formData.append('code', code);

  const res = await fetch('https://api.instagram.com/oauth/access_token', {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    const err = await res.json();
    throw new Error(`Failed to exchange short-lived token: ${JSON.stringify(err)}`);
  }

  return res.json();
}

export async function exchangeShortTokenForLongToken(
  shortToken: string
): Promise<{ access_token: string; expires_in: number }> {
  const clientSecret = process.env.INSTAGRAM_APP_SECRET || process.env.INSTAGRAM_CLIENT_SECRET;
  if (!clientSecret) throw new Error('INSTAGRAM_APP_SECRET ou INSTAGRAM_CLIENT_SECRET deve estar definido');

  const url = `https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=${clientSecret}&access_token=${shortToken}`;

  const res = await fetch(url);
  if (!res.ok) {
    const err = await res.json();
    throw new Error(`Failed to exchange long-lived token: ${JSON.stringify(err)}`);
  }

  return res.json();
}

export async function refreshLongToken(
  longToken: string
): Promise<{ access_token: string; expires_in: number }> {
  const url = `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${longToken}`;

  const res = await fetch(url);
  if (!res.ok) {
    const err = await res.json();
    throw new Error(`Failed to refresh long-lived token: ${JSON.stringify(err)}`);
  }

  return res.json();
}

export async function getProfile(accessToken: string): Promise<InstagramProfile> {
  const url = `${BASE_URL}/me?fields=user_id,username,name,profile_picture_url&access_token=${accessToken}`;

  const res = await fetch(url);
  if (!res.ok) {
    const err = await res.json();
    throw new Error(`Failed to get Instagram profile: ${JSON.stringify(err)}`);
  }

  return res.json();
}

export async function subscribeApp(instagramUserId: string, accessToken: string): Promise<boolean> {
  const url = `${BASE_URL}/${instagramUserId}/subscribed_apps?subscribed_fields=comments,messages&access_token=${accessToken}`;

  const res = await fetch(url, {
    method: 'POST',
  });

  if (!res.ok) {
    const err = await res.json();
    throw new Error(`Failed to subscribe app to webhooks: ${JSON.stringify(err)}`);
  }

  const data = await res.json();
  return data.success === true;
}

export async function sendMetaMessage(
  instagramUserId: string,
  payload: any,
  accessToken: string
): Promise<any> {
  const url = `${BASE_URL}/${instagramUserId}/messages?access_token=${accessToken}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await res.json();
    throw new Error(`Failed to send message: ${JSON.stringify(err)}`);
  }

  return res.json();
}

// Resposta pública em comentário
export async function sendCommentReply(
  commentId: string,
  text: string,
  accessToken: string
): Promise<any> {
  const url = `${BASE_URL}/${commentId}/replies?access_token=${accessToken}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ message: text }),
  });

  if (!res.ok) {
    const err = await res.json();
    throw new Error(`Failed to send comment reply: ${JSON.stringify(err)}`);
  }

  return res.json();
}

export async function getMediaList(instagramUserId: string, accessToken: string): Promise<any[]> {
  const url = `${BASE_URL}/${instagramUserId}/media?fields=id,media_type,media_url,thumbnail_url,caption,permalink&access_token=${accessToken}`;

  const res = await fetch(url);
  if (!res.ok) {
    const err = await res.json();
    throw new Error(`Failed to get media list: ${JSON.stringify(err)}`);
  }

  const data = await res.json();
  return data.data || [];
}

export async function waitForInstagramMediaContainer(
  creationId: string,
  accessToken: string,
  options?: { maxAttempts?: number; intervalMs?: number; fetchFn?: typeof fetch }
): Promise<void> {
  const maxAttempts = options?.maxAttempts ?? 20;
  const intervalMs = options?.intervalMs ?? 3000;
  const fetchFn = options?.fetchFn ?? fetch;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const statusUrl = `${BASE_URL}/${creationId}?fields=status_code,status&access_token=${accessToken}`;
    const res = await fetchFn(statusUrl);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(`Erro ao verificar status do container no Instagram: ${JSON.stringify(err)}`);
    }

    const data = await res.json();
    const statusCode = data?.status_code;

    if (statusCode === 'FINISHED' || statusCode === 'PUBLISHED') {
      return;
    }

    if (statusCode === 'ERROR' || statusCode === 'EXPIRED') {
      throw new Error(
        `Container do Instagram falhou (${statusCode}): ${data?.status || JSON.stringify(data)}`
      );
    }

    if (attempt < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
  }

  throw new Error(
    'Tempo limite excedido aguardando o Instagram processar o vídeo do Reels. Verifique o formato (MP4 H.264/AAC) e tente novamente.'
  );
}

export async function publishInstagramMedia(
  instagramUserId: string,
  accessToken: string,
  mediaUrl: string,
  caption: string,
  mediaType: 'IMAGE' | 'REELS' = 'IMAGE'
): Promise<string> {
  let url = `${BASE_URL}/${instagramUserId}/media?image_url=${encodeURIComponent(mediaUrl)}&caption=${encodeURIComponent(caption)}&access_token=${accessToken}`;
  if (mediaType === 'REELS') {
    url = `${BASE_URL}/${instagramUserId}/media?media_type=REELS&video_url=${encodeURIComponent(mediaUrl)}&caption=${encodeURIComponent(caption)}&access_token=${accessToken}`;
  }

  const resContainer = await fetch(url, { method: 'POST' });
  if (!resContainer.ok) {
    const err = await resContainer.json();
    throw new Error(`Erro ao criar container de mídia no Instagram: ${JSON.stringify(err)}`);
  }
  const containerData = await resContainer.json();
  const creationId = containerData.id;

  // Vídeos e Reels exigem processamento assíncrono pelos servidores do Instagram
  if (mediaType === 'REELS') {
    await waitForInstagramMediaContainer(creationId, accessToken);
  }

  const publishUrl = `${BASE_URL}/${instagramUserId}/media_publish?creation_id=${creationId}&access_token=${accessToken}`;
  const resPublish = await fetch(publishUrl, { method: 'POST' });
  if (!resPublish.ok) {
    const err = await resPublish.json();
    throw new Error(`Erro ao publicar mídia no Instagram: ${JSON.stringify(err)}`);
  }
  const publishData = await resPublish.json();
  return publishData.id;
}

/**
 * Verifica se um usuário (IGSID) segue a conta profissional no Instagram.
 * Consulta o campo oficial `is_user_follow_business` da Meta Graph API.
 */
export async function checkUserFollowsBusiness(
  igScopedUserId: string,
  accessToken: string
): Promise<{ follows: boolean; username?: string; name?: string }> {
  try {
    const url = `${BASE_URL}/${igScopedUserId}?fields=name,username,is_user_follow_business&access_token=${accessToken}`;
    const res = await fetch(url);
    if (!res.ok) {
      // Fallback para endpoint v21.0 se necessário
      const fbUrl = `https://graph.facebook.com/v21.0/${igScopedUserId}?fields=name,username,is_user_follow_business&access_token=${accessToken}`;
      const fbRes = await fetch(fbUrl);
      if (fbRes.ok) {
        const fbData = await fbRes.json();
        return {
          follows: Boolean(fbData.is_user_follow_business),
          username: fbData.username,
          name: fbData.name,
        };
      }
      const err = await res.json().catch(() => ({}));
      console.warn('[Instagram Follow Check] Resposta da API:', err);
      return { follows: false };
    }
    const data = await res.json();
    return {
      follows: Boolean(data.is_user_follow_business),
      username: data.username,
      name: data.name,
    };
  } catch (err) {
    console.error('[Instagram Follow Check] Falha ao verificar seguidor:', err);
    return { follows: false };
  }
}


