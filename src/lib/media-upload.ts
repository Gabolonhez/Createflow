import { createMediaUploadUrlAction } from '@/app/actions';

const VIDEO_URL_REGEX = /\.(mp4|mov|webm|avi|m4v)(\?|$)/i;

export function isVideoMediaUrl(url: string): boolean {
  return VIDEO_URL_REGEX.test(url);
}

/**
 * Faz upload direto do navegador para o Supabase Storage usando URL assinada,
 * evitando o limite de payload de Server Actions e Vercel/Cloudflare.
 */
export async function uploadMediaFileToStorage(
  file: File
): Promise<{ url?: string; error?: string }> {
  try {
    const signedRes = await createMediaUploadUrlAction(file.name, file.type);
    if (!signedRes.success || !signedRes.signedUrl || !signedRes.publicUrl) {
      return { error: signedRes.error || 'Falha ao preparar upload.' };
    }

    // Não enviar apikey/Authorization no PUT da URL assinada (?token=...) para evitar 400/401 no gateway.
    const uploadRes = await fetch(signedRes.signedUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
        'x-upsert': 'true',
      },
      body: file,
    });

    if (!uploadRes.ok) {
      if (uploadRes.status === 413) {
        return {
          error:
            'O arquivo excede o limite de tamanho configurado no bucket post_media do Supabase Storage.',
        };
      }

      let message = `Erro HTTP ${uploadRes.status} ao enviar arquivo para o Storage.`;
      const rawBody = await uploadRes.text().catch(() => '');
      if (rawBody) {
        try {
          const parsed = JSON.parse(rawBody);
          message = parsed.message || parsed.error || message;
        } catch {
          message = rawBody;
        }
      }
      return { error: message };
    }

    return { url: signedRes.publicUrl };
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Falha ao enviar arquivo para o Storage.',
    };
  }
}
