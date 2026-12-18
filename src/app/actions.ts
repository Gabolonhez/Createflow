'use server';

import crypto from 'crypto';
import { revalidatePath } from 'next/cache';
import { supabase } from '@/lib/supabase';
import {
  saveCreatorPost,
  deleteCreatorPost,
  getCreatorPostById,
  getCreatorPosts,
  saveIdea,
  deleteIdea,
  getIdeas,
  getTopics,
  saveTopic,
  deleteTopic,
  saveFact,
  deleteFact,
  saveReference,
  deleteReference,
  getReferences,
  getVoiceProfile,
  saveVoiceProfile,
  getAiLearnings,
  addAiLearning,
  deleteAiLearning,
  getFacts,
  getConnectionsConfig,
  saveConnectionsConfig,
  getPostSlots,
  savePostSlots,
  getDmCampaigns,
  saveDmCampaign,
  deleteDmCampaign,
  toggleDmCampaign,
  getDmLogs,
  addDmLog,
  getTrackedLinks,
  saveTrackedLink,
  getSocialConversations,
  sendSocialMessage,
  getMonitoredProfiles,
  saveMonitoredProfile,
  deleteMonitoredProfile,
  getCapturedPosts,
  upsertCapturedPosts,
  updateCapturedPostStatus,
  deleteCapturedPost,
  saveAiProviderConfig,
} from '@/lib/db';
import { testAiProviderConnection } from '@/lib/gemini';
import type {
  AiProviderId,
  AiProviderUpdateInput,
  ClientAiSettings,
} from '@/types';
import {
  generateCreatorPost,
  rewriteInVoice,
  checkVoiceClichés,
  generateTopicsForCreator,
  analyzeReferencePost,
  generateBrainstormIdeas,
  generateSprayPackage,
  generateAiVisualPrompt,
  translateAndLocalizePost,
} from '@/lib/ai-assistant';
import { publishToX, publishXThread } from '@/lib/twitter';
import { publishToLinkedIn } from '@/lib/linkedin';
import { publishInstagramMedia } from '@/lib/instagram';
import { processRecordedVideo } from '@/lib/video-processor';
import { extractTextFromScreenshot, syncProfileViaApify } from '@/lib/radar-engine';
import { nextFreeSlot, formatScheduleDatePtBr } from '@/lib/schedule';
import { humanizeText } from '@/lib/humanizer';
import { syncCampaignToPortfolioLinks } from '@/lib/portfolio-sync';
import type {
  CreatorPost,
  PostIdea,
  Topic,
  Fact,
  Reference,
  VoiceProfile,
  ConnectionsConfig,
  Platform,
  ThreadStyle,
  SprayVariant,
  SprayResult,
  MediaAsset,
  AiVisualArchetype,
  GenerateAiImageParams,
  TranslatePostParams,
  DmCampaign,
  DmLog,
  PortfolioSyncOptions,
  TrackedLinkItem,
  SocialConversation,
  SocialMessage,
  VideoAnalysisResult,
  MonitoredProfile,
  CapturedPost,
  CapturedMediaType,
  CapturedPostStatus,
} from '@/types';

// ==========================================
// POST MANAGEMENT & WORKFLOW ACTIONS
// ==========================================

export async function savePostAction(postData: Partial<CreatorPost>) {
  try {
    const voiceProfile = await getVoiceProfile();
    let voiceCheck = postData.voiceCheck;

    // Sterilize text, thread and linkedinText to ensure zero invisible characters or synthetic AI marks
    const cleanText = postData.text ? humanizeText(postData.text).text : postData.text;
    const cleanThread = postData.thread ? postData.thread.map((t) => humanizeText(t).text) : postData.thread;
    const cleanLinkedin = postData.linkedinText ? humanizeText(postData.linkedinText).text : postData.linkedinText;

    if (cleanText) {
      voiceCheck = await checkVoiceClichés(cleanText, voiceProfile);
    }

    const saved = await saveCreatorPost({
      ...postData,
      text: cleanText,
      thread: cleanThread,
      linkedinText: cleanLinkedin,
      voiceCheck,
    });

    revalidatePath('/');
    return { success: true, post: saved };
  } catch (err: any) {
    console.error('Erro ao salvar post:', err);
    return { error: err.message || 'Falha ao salvar post.' };
  }
}

export async function deletePostAction(id: string) {
  try {
    await deleteCreatorPost(id);
    revalidatePath('/');
    return { success: true };
  } catch (err: any) {
    return { error: err.message || 'Falha ao excluir post.' };
  }
}

export async function approvePostAction(postId: string, scheduledFor?: string) {
  try {
    const post = await getCreatorPostById(postId);
    if (!post) throw new Error('Post não encontrado.');

    let finalScheduled = scheduledFor;

    // Se nenhuma data foi fornecida, calcula o próximo horário de slot do perfil
    if (!finalScheduled) {
      const slots = await getPostSlots();
      const allPosts = await getCreatorPosts();
      const takenDates = allPosts
        .filter((p) => p.status === 'SCHEDULED' && p.scheduledFor && p.id !== postId)
        .map((p) => p.scheduledFor as string);
      const nextSlot = nextFreeSlot(slots, takenDates);
      finalScheduled = nextSlot.toISOString();
    }

    const updated = await saveCreatorPost({
      ...post,
      status: 'SCHEDULED',
      scheduledFor: finalScheduled,
      updated_at: new Date().toISOString(),
    });

    revalidatePath('/');
    return { success: true, post: updated, scheduledFor: finalScheduled };
  } catch (err: any) {
    return { error: err.message || 'Falha ao aprovar post.' };
  }
}

export async function rejectPostAction(postId: string, reasonText: string, category: 'tone' | 'structure' | 'topics' | 'formatting' = 'tone') {
  try {
    const post = await getCreatorPostById(postId);
    if (!post) throw new Error('Post não encontrado.');

    await saveCreatorPost({
      ...post,
      status: 'REJECTED',
      rejectReason: reasonText,
      updated_at: new Date().toISOString(),
    });

    // Registra a lição de aprendizado para a IA não cometer o mesmo erro
    if (reasonText && reasonText.trim().length > 3) {
      await addAiLearning({
        lesson: `Evitar no futuro: "${reasonText.trim()}". Baseado em rejeição de post sobre [${post.pillar || 'geral'}].`,
        category,
        source: 'rejection',
        created_at: new Date().toISOString(),
      });
    }

    revalidatePath('/');
    return { success: true };
  } catch (err: any) {
    return { error: err.message || 'Falha ao rejeitar post.' };
  }
}

export async function markPostAsPublishedAction(postId: string, externalUrl?: string) {
  try {
    const post = await getCreatorPostById(postId);
    if (!post) throw new Error('Post não encontrado.');

    await saveCreatorPost({
      ...post,
      status: 'PUBLISHED',
      publishedAt: new Date().toISOString(),
      xPostUrl: post.platforms.includes('x') && externalUrl ? externalUrl : post.xPostUrl,
      linkedinPostUrl: post.platforms.includes('linkedin') && externalUrl ? externalUrl : post.linkedinPostUrl,
      updated_at: new Date().toISOString(),
    });

    revalidatePath('/');
    return { success: true };
  } catch (err: any) {
    return { error: err.message || 'Falha ao marcar como publicado.' };
  }
}

export async function publishPostNowAction(postId: string) {
  try {
    const post = await getCreatorPostById(postId);
    if (!post) throw new Error('Post não encontrado.');

    const connections = await getConnectionsConfig();
    const results: { platform: string; success: boolean; url?: string; error?: string }[] = [];

    // Publicação no X (Twitter)
    if (post.platforms.includes('x')) {
      const allTweets = [post.text, ...(post.thread || [])].filter((t) => t.trim().length > 0);
      if (allTweets.length > 1) {
        const xRes = await publishXThread(allTweets);
        results.push({
          platform: 'x',
          success: xRes.success,
          url: xRes.firstTweetUrl,
          error: xRes.error,
        });
      } else {
        const xRes = await publishToX(post.text);
        results.push({
          platform: 'x',
          success: xRes.success,
          url: xRes.tweetUrl,
          error: xRes.error,
        });
      }
    }

    // Publicação no LinkedIn
    if (post.platforms.includes('linkedin')) {
      if (connections.linkedin_access_token && connections.linkedin_profile_id) {
        try {
          const fullLinkedInText = [post.text, ...(post.thread || [])].join('\n\n');
          const liRes = await publishToLinkedIn(
            connections.linkedin_access_token,
            connections.linkedin_profile_id,
            fullLinkedInText,
            post.mediaUrls?.[0]
          );
          results.push({
            platform: 'linkedin',
            success: true,
            url: `https://www.linkedin.com/feed/update/urn:li:activity:${liRes.postId}`,
          });
        } catch (err: any) {
          results.push({
            platform: 'linkedin',
            success: false,
            error: err.message,
          });
        }
      } else {
        results.push({
          platform: 'linkedin',
          success: false,
          error: 'Conta do LinkedIn não conectada via API.',
        });
      }
    }

    // Publicação no Instagram (Reels ou Imagem de Feed)
    if (post.platforms.includes('instagram')) {
      const igToken = connections.instagram_access_token || process.env.INSTAGRAM_ACCESS_TOKEN;
      const igUserId = connections.instagram_user_id || process.env.INSTAGRAM_USER_ID;

      if (igToken && igUserId && post.mediaUrls?.[0]) {
        try {
          const mediaUrl = post.mediaUrls[0];
          const isVideo =
            Boolean(post.videoAnalysis) ||
            /\.(mp4|mov|webm|avi|m4v)(\?|$)/i.test(mediaUrl) ||
            mediaUrl.includes('video');
          const igCaption = post.text;

          const igPostId = await publishInstagramMedia(
            igUserId,
            igToken,
            mediaUrl,
            igCaption,
            isVideo ? 'REELS' : 'IMAGE'
          );

          results.push({
            platform: 'instagram',
            success: true,
            url: `https://www.instagram.com/p/${igPostId}/`,
          });
        } catch (err: any) {
          results.push({
            platform: 'instagram',
            success: false,
            error: err.message,
          });
        }
      } else {
        results.push({
          platform: 'instagram',
          success: false,
          error: !post.mediaUrls?.[0]
            ? 'O Instagram exige que o post tenha uma imagem ou vídeo anexo.'
            : 'Conta do Instagram não conectada com token de acesso.',
        });
      }
    }

    const anySuccess = results.some((r) => r.success);
    if (anySuccess) {
      const xResult = results.find((r) => r.platform === 'x' && r.success);
      const liResult = results.find((r) => r.platform === 'linkedin' && r.success);
      const igResult = results.find((r) => r.platform === 'instagram' && r.success);

      await saveCreatorPost({
        ...post,
        status: 'PUBLISHED',
        publishedAt: new Date().toISOString(),
        xPostUrl: xResult?.url || post.xPostUrl,
        linkedinPostUrl: liResult?.url || post.linkedinPostUrl,
        instagramPostUrl: igResult?.url || post.instagramPostUrl,
        updated_at: new Date().toISOString(),
      });
    }

    revalidatePath('/');
    return { success: anySuccess, results };
  } catch (err: any) {
    return { error: err.message || 'Erro ao publicar.' };
  }
}

// ==========================================
// AI GENERATION & REWRITING ACTIONS
// ==========================================

export async function generatePostAction(options: {
  sourceType: 'idea' | 'topic' | 'fact' | 'reference' | 'scratch';
  sourceTitle?: string;
  sourceContent?: string;
  pillar?: string;
  platforms: Platform[];
  threadStyle?: ThreadStyle;
  threadLength?: number;
  instruction?: string;
  language?: 'pt-BR' | 'en-US';
  hookFormulaId?: string;
}) {
  try {
    const voiceProfile = await getVoiceProfile();
    const facts = await getFacts();
    const references = await getReferences();

    const result = await generateCreatorPost({
      ...options,
      voiceProfile,
      facts,
      references,
    });

    const newPost: Partial<CreatorPost> = {
      text: result.text,
      thread: result.thread,
      linkedinText: result.linkedinText || null,
      threadStyle: options.threadStyle || (result.thread.length > 0 ? 'thread' : 'single'),
      platforms: options.platforms,
      status: 'AWAITING_APPROVAL',
      pillar: result.pillar,
      mediaUrls: [],
      voiceCheck: result.voiceCheck,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const saved = await saveCreatorPost(newPost);
    revalidatePath('/');
    return { success: true, post: saved };
  } catch (err: any) {
    console.error('Erro na geração de post:', err);
    return { error: err.message || 'Falha ao gerar post com IA.' };
  }
}

export async function publishScheduledDraftsAction() {
  const now = new Date().toISOString();
  const { getCreatorPosts } = await import('@/lib/db');
  const posts = await getCreatorPosts({ status: 'SCHEDULED' });
  const duePosts = posts.filter((p) => p.scheduledFor && p.scheduledFor <= now);

  let publishedCount = 0;
  for (const post of duePosts) {
    try {
      const res = await publishPostNowAction(post.id);
      if (res.success) publishedCount++;
    } catch (e: any) {
      console.error(`Erro ao publicar post agendado ${post.id}:`, e.message);
    }
  }

  return { publishedCount };
}

export async function rewritePostAction(text: string, instruction?: string, platform?: Platform | 'both'): Promise<{
  success: boolean;
  text: string;
  voiceCheck: any;
  error?: string;
}> {
  try {
    const voiceProfile = await getVoiceProfile();
    const res = await rewriteInVoice(text, voiceProfile, instruction, platform);
    return { success: true, text: res.text, voiceCheck: res.voiceCheck };
  } catch (err: any) {
    return {
      success: false,
      text: '',
      voiceCheck: { level: 'warn', items: [] },
      error: err.message || 'Falha ao reescrever no seu tom.',
    };
  }
}

export async function translatePostAction(params: TranslatePostParams): Promise<{
  success?: boolean;
  translated?: { text: string; thread: string[]; linkedinText?: string };
  error?: string;
}> {
  try {
    const translated = await translateAndLocalizePost(params);
    return { success: true, translated };
  } catch (err: any) {
    return { error: err.message || 'Falha ao traduzir post.' };
  }
}


// ==========================================
// IDEAS & TOPICS ACTIONS
// ==========================================

export async function saveIdeaAction(ideaData: Partial<PostIdea>) {
  try {
    const saved = await saveIdea(ideaData);
    revalidatePath('/');
    return { success: true, idea: saved };
  } catch (err: any) {
    return { error: err.message || 'Falha ao salvar ideia.' };
  }
}

export async function deleteIdeaAction(id: string) {
  try {
    await deleteIdea(id);
    revalidatePath('/');
    return { success: true };
  } catch (err: any) {
    return { error: err.message };
  }
}

export async function generateIdeasWithAiAction(count = 5) {
  try {
    const voiceProfile = await getVoiceProfile();
    const facts = await getFacts();
    const references = await getReferences();
    const existingIdeas = await getIdeas();

    const existingTitles = existingIdeas.map((i) => i.title);

    const generated = await generateBrainstormIdeas(
      voiceProfile,
      facts,
      existingTitles,
      references,
      count
    );

    const savedIdeas: PostIdea[] = [];
    for (const item of generated) {
      const saved = await saveIdea({
        title: item.title,
        note: item.note,
        pillar: item.pillar,
        platforms: item.platforms || ['x', 'linkedin'],
        status: 'NEW',
      });
      savedIdeas.push(saved);
    }

    revalidatePath('/');
    return { success: true, ideas: savedIdeas };
  } catch (err: any) {
    console.error('Erro ao gerar ideias com IA:', err);
    return { error: err.message || 'Falha ao gerar ideias com IA.' };
  }
}

export async function generateTopicsAction(count = 5) {
  try {
    const voiceProfile = await getVoiceProfile();
    const generated = await generateTopicsForCreator(voiceProfile, count);

    const savedList: Topic[] = [];
    for (const t of generated) {
      const saved = await saveTopic({
        title: t.title,
        hook_angle: t.hook_angle,
        pillar: t.pillar,
        platforms: ['x', 'linkedin'],
      });
      savedList.push(saved);
    }

    revalidatePath('/');
    return { success: true, topics: savedList };
  } catch (err: any) {
    return { error: err.message || 'Falha ao sugerir novas pautas com IA.' };
  }
}

export async function saveTopicAction(topicData: Partial<Topic>) {
  try {
    const saved = await saveTopic(topicData);
    revalidatePath('/');
    return { success: true, topic: saved };
  } catch (err: any) {
    return { error: err.message };
  }
}

export async function deleteTopicAction(id: string) {
  try {
    await deleteTopic(id);
    revalidatePath('/');
    return { success: true };
  } catch (err: any) {
    return { error: err.message };
  }
}

// ==========================================
// FACTS & REFERENCES ACTIONS
// ==========================================

export async function saveFactAction(factData: Partial<Fact>) {
  try {
    const saved = await saveFact(factData);
    revalidatePath('/');
    return { success: true, fact: saved };
  } catch (err: any) {
    return { error: err.message };
  }
}

export async function deleteFactAction(id: string) {
  try {
    await deleteFact(id);
    revalidatePath('/');
    return { success: true };
  } catch (err: any) {
    return { error: err.message };
  }
}

export async function analyzeAndSaveReferenceAction(text: string, platform: Platform, url?: string, author?: string) {
  try {
    const analysis = await analyzeReferencePost(text, url);
    const saved = await saveReference({
      text,
      url: url || '',
      author: author || 'Autor de Referência',
      platform,
      hook_analysis: analysis.hook_analysis,
      structure: analysis.structure,
      reusable_template: analysis.reusable_template,
    });

    revalidatePath('/');
    return { success: true, reference: saved };
  } catch (err: any) {
    return { error: err.message || 'Falha ao analisar referência viral.' };
  }
}

export async function deleteReferenceAction(id: string) {
  try {
    await deleteReference(id);
    revalidatePath('/');
    return { success: true };
  } catch (err: any) {
    return { error: err.message };
  }
}

// ==========================================
// VOICE PROFILE & LEARNINGS ACTIONS
// ==========================================

export async function saveVoiceProfileAction(profileData: Partial<VoiceProfile>) {
  try {
    await saveVoiceProfile(profileData);
    revalidatePath('/');
    return { success: true };
  } catch (err: any) {
    return { error: err.message || 'Falha ao salvar perfil de voz.' };
  }
}

export async function deleteAiLearningAction(id: string) {
  try {
    await deleteAiLearning(id);
    revalidatePath('/');
    return { success: true };
  } catch (err: any) {
    return { error: err.message };
  }
}

export async function saveConnectionsAction(connections: Partial<ConnectionsConfig>) {
  try {
    await saveConnectionsConfig(connections);
    revalidatePath('/');
    return { success: true };
  } catch (err: any) {
    return { error: err.message || 'Falha ao salvar conexões.' };
  }
}

export async function saveAiProviderConfigAction(input: AiProviderUpdateInput): Promise<{
  success?: boolean;
  aiSettings?: ClientAiSettings;
  error?: string;
}> {
  try {
    const aiSettings = await saveAiProviderConfig(input);
    revalidatePath('/');
    return { success: true, aiSettings };
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Falha ao salvar configurações do provedor de IA.',
    };
  }
}

export async function testAiProviderConnectionAction(input?: AiProviderUpdateInput): Promise<{
  ok: boolean;
  provider: AiProviderId;
  model: string;
  latencyMs?: number;
  error?: string;
}> {
  try {
    return await testAiProviderConnection(input);
  } catch (err: unknown) {
    return {
      ok: false,
      provider: input?.provider || 'gemini',
      model: input?.model || '',
      error: err instanceof Error ? err.message : 'Falha ao testar conexão com provedor de IA.',
    };
  }
}

// ==========================================
// SMART POST SLOTS & SPRAY COMPOSER ACTIONS
// ==========================================

export async function getNextFreeSlotAction() {
  try {
    const slots = await getPostSlots();
    const allPosts = await getCreatorPosts();
    const takenDates = allPosts
      .filter((p) => p.status === 'SCHEDULED' && p.scheduledFor)
      .map((p) => p.scheduledFor as string);
    const slot = nextFreeSlot(slots, takenDates);
    return {
      success: true,
      iso: slot.toISOString(),
      formatted: formatScheduleDatePtBr(slot),
    };
  } catch (err: any) {
    return { error: err.message || 'Falha ao buscar próximo horário livre.' };
  }
}

export async function savePostSlotsAction(slots: string[]) {
  try {
    const saved = await savePostSlots(slots);
    revalidatePath('/');
    return { success: true, slots: saved };
  } catch (err: any) {
    return { error: err.message || 'Falha ao salvar horários de postagem.' };
  }
}

export async function uploadPostImageAction(formData: FormData) {
  try {
    const file = formData.get('file') as File | null;
    if (!file) {
      return { error: 'Nenhum arquivo de imagem fornecido.' };
    }
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const cleanName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
    const fileName = `${Date.now()}_${cleanName}`;

    const { error } = await supabase.storage
      .from('post_media')
      .upload(fileName, buffer, {
        contentType: file.type || 'image/png',
        upsert: true,
      });

    if (error) {
      return { error: error.message };
    }

    const { data: publicData } = supabase.storage
      .from('post_media')
      .getPublicUrl(fileName);

    return { success: true, url: publicData.publicUrl };
  } catch (err: any) {
    return { error: err.message || 'Falha no upload da imagem.' };
  }
}

export async function createMediaUploadUrlAction(
  fileName: string,
  contentType?: string
): Promise<{
  success?: boolean;
  signedUrl?: string;
  publicUrl?: string;
  path?: string;
  error?: string;
}> {
  try {
    const trimmedName = fileName?.trim();
    if (!trimmedName) {
      return { error: 'Nome do arquivo não informado.' };
    }

    const normalizedType = (contentType || '').toLowerCase().trim();
    const isAllowedMime =
      normalizedType.startsWith('image/') || normalizedType.startsWith('video/');
    const isAllowedExt = /\.(png|jpe?g|webp|gif|mp4|mov|webm|avi|m4v)$/i.test(trimmedName);

    if (!isAllowedMime && !isAllowedExt) {
      return { error: 'Tipo de arquivo não suportado. Envie uma imagem ou vídeo.' };
    }

    const cleanName = trimmedName.replace(/[^a-zA-Z0-9.-]/g, '_');
    const path = `${Date.now()}_${cleanName}`;

    const { data, error } = await supabase.storage
      .from('post_media')
      .createSignedUploadUrl(path, { upsert: true });

    if (error || !data?.signedUrl) {
      return { error: error?.message || 'Falha ao gerar URL assinada de upload.' };
    }

    const { data: publicData } = supabase.storage
      .from('post_media')
      .getPublicUrl(path);

    return {
      success: true,
      signedUrl: data.signedUrl,
      publicUrl: publicData.publicUrl,
      path,
    };
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Falha ao preparar URL de upload.',
    };
  }
}

export async function listMediaAssetsAction(): Promise<{ success?: boolean; assets?: MediaAsset[]; error?: string }> {
  try {
    const { data, error } = await supabase.storage.from('post_media').list('', {
      limit: 100,
      sortBy: { column: 'created_at', order: 'desc' },
    });

    if (error) {
      return { error: error.message };
    }

    const assets: MediaAsset[] = (data || []).map((file) => {
      const { data: publicData } = supabase.storage.from('post_media').getPublicUrl(file.name);
      const mimetype = file.metadata?.mimetype || '';
      const isVideo = mimetype.startsWith('video/') || /\.(mp4|webm|mov|avi)$/i.test(file.name);
      const isImage = mimetype.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name);

      return {
        name: file.name,
        url: publicData.publicUrl,
        size: file.metadata?.size || 0,
        mimetype: mimetype || (isVideo ? 'video/mp4' : 'image/png'),
        created_at: file.created_at || new Date().toISOString(),
        type: isVideo ? 'video' : isImage ? 'image' : 'other',
      };
    });

    return { success: true, assets };
  } catch (err: any) {
    return { error: err.message || 'Falha ao listar arquivos de mídia.' };
  }
}

export async function deleteMediaAssetAction(name: string): Promise<{ success?: boolean; error?: string }> {
  try {
    const { error } = await supabase.storage.from('post_media').remove([name]);
    if (error) {
      return { error: error.message };
    }
    revalidatePath('/');
    return { success: true };
  } catch (err: any) {
    return { error: err.message || 'Falha ao excluir arquivo.' };
  }
}

export async function generateAiImageAction(params: GenerateAiImageParams): Promise<{
  success?: boolean;
  url?: string;
  prompt?: string;
  style?: AiVisualArchetype;
  error?: string;
}> {
  try {
    const { topicOrText, style = 'diagram', aspectRatio = '16:9', customPrompt } = params;
    if (!topicOrText && !customPrompt) {
      return { error: 'Informe um tema, rascunho de post ou prompt para gerar a imagem.' };
    }

    // 1. Gera ou utiliza o prompt de arte otimizado para o modelo FLUX
    const finalPrompt = customPrompt?.trim()
      ? customPrompt.trim()
      : await generateAiVisualPrompt(topicOrText, style);

    // 2. Determina dimensões ideais (16:9 para feeds amplos do X/LinkedIn ou 1:1 quadrado)
    const width = aspectRatio === '1:1' ? 1080 : 1200;
    const height = aspectRatio === '1:1' ? 1080 : 675;

    // 3. Requisita imagem de alta resolução ao motor FLUX
    const encodedPrompt = encodeURIComponent(finalPrompt);
    const fluxUrl = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=${width}&height=${height}&model=flux&nologo=true&seed=${Math.floor(Math.random() * 1000000)}`;

    const response = await fetch(fluxUrl, {
      headers: {
        'User-Agent': 'Createflow-Visual-Engine/1.0',
      },
    });

    if (!response.ok) {
      throw new Error(`Falha no motor de imagem (HTTP ${response.status})`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // 4. Salva a imagem gerada de forma persistente no bucket de mídia do Supabase
    const fileName = `ai_${Date.now()}_${style}.jpg`;
    const { error: uploadError } = await supabase.storage
      .from('post_media')
      .upload(fileName, buffer, {
        contentType: 'image/jpeg',
        upsert: true,
      });

    if (uploadError) {
      throw new Error(`Erro ao salvar no acervo de mídia: ${uploadError.message}`);
    }

    const { data: publicData } = supabase.storage
      .from('post_media')
      .getPublicUrl(fileName);

    revalidatePath('/');

    return {
      success: true,
      url: publicData.publicUrl,
      prompt: finalPrompt,
      style,
    };
  } catch (err: any) {
    console.error('Erro ao gerar imagem com IA:', err);
    return { error: err.message || 'Falha ao gerar imagem com IA.' };
  }
}

export async function generateSprayPackageAction(theme: string, note: string = '') {
  try {
    const [voiceProfile, facts, references] = await Promise.all([
      getVoiceProfile(),
      getFacts(),
      getReferences(),
    ]);

    const spray = await generateSprayPackage(theme, note, voiceProfile, facts, references);
    return { success: true, spray };
  } catch (err: any) {
    console.error('Erro ao atomizar conteúdo (Spray):', err);
    return { error: err.message || 'Falha ao atomizar conteúdo.' };
  }
}

export async function saveSprayVariantsAction(
  variants: SprayVariant[],
  theme: string,
  autoSchedule: boolean = true
) {
  try {
    const slots = await getPostSlots();
    const allPosts = await getCreatorPosts();
    const takenDates: string[] = allPosts
      .filter((p) => p.status === 'SCHEDULED' && p.scheduledFor)
      .map((p) => p.scheduledFor as string);

    const createdPosts: CreatorPost[] = [];

    for (const v of variants) {
      let scheduledFor: string | undefined = undefined;
      let status: 'DRAFT' | 'SCHEDULED' = 'DRAFT';

      if (autoSchedule) {
        const slotDate = nextFreeSlot(slots, takenDates);
        scheduledFor = slotDate.toISOString();
        takenDates.push(scheduledFor); // Enfileira em slots consecutivos!
        status = 'SCHEDULED';
      }

      const isThread = v.type === 'x_thread' && Array.isArray(v.thread) && v.thread.length > 0;

      const saved = await saveCreatorPost({
        platforms: [v.platform],
        threadStyle: isThread ? 'thread' : 'single',
        pillar: theme,
        text: v.text,
        thread: isThread ? (v.thread || []) : [],
        linkedinText: v.platform === 'linkedin' ? (v.linkedinText || v.text) : undefined,
        status,
        scheduledFor,
        voiceCheck: { level: 'ok', items: [], samplesAnalyzed: 0 },
      });

      createdPosts.push(saved);
    }

    revalidatePath('/');
    return { success: true, count: createdPosts.length, posts: createdPosts };
  } catch (err: any) {
    console.error('Erro ao salvar variantes do Spray:', err);
    return { error: err.message || 'Falha ao salvar variantes atomizadas.' };
  }
}

// ==========================================
// BACKGROUND AUTO-DRAFTING PIPELINE
// ==========================================

export async function autoGenerateDraftsAction(count: number = 3) {
  try {
    const [voiceProfile, allIdeas, allTopics, allFacts, allReferences, slots, allPosts] =
      await Promise.all([
        getVoiceProfile(),
        getIdeas(),
        getTopics(),
        getFacts(),
        getReferences(),
        getPostSlots(),
        getCreatorPosts(),
      ]);

    // Busca ideias anotadas que ainda não viraram posts
    const availableIdeas = allIdeas.filter((i) => i.status !== 'DRAFTED');

    const createdPosts: CreatorPost[] = [];
    const isAutonomous = voiceProfile.auto_pilot_mode === 'autonomous';

    // Lista de datas já ocupadas para agendamento sequencial em slots
    const takenDates: string[] = allPosts
      .filter((p) => p.status === 'SCHEDULED' && p.scheduledFor)
      .map((p) => p.scheduledFor as string);

    for (let i = 0; i < count; i++) {
      let sourceType: 'idea' | 'topic' | 'reference' = 'idea';
      let sourceTitle = '';
      let sourceContent = '';
      let pillar = 'tech-insights';
      let ideaToUpdate: PostIdea | null = null;
      let platforms: Platform[] = ['x', 'linkedin'];

      if (availableIdeas.length > i) {
        const idea = availableIdeas[i];
        sourceType = 'idea';
        sourceTitle = idea.title;
        sourceContent = idea.note || '';
        platforms = idea.platforms || ['x', 'linkedin'];
        ideaToUpdate = idea;
      } else if (allTopics.length > i) {
        const topic = allTopics[i % allTopics.length];
        sourceType = 'topic';
        sourceTitle = topic.title;
        sourceContent = topic.hook_angle || '';
        pillar = topic.pillar || 'tech-insights';
      } else if (allReferences.length > 0) {
        const ref = allReferences[i % allReferences.length];
        sourceType = 'reference';
        sourceTitle = `Engenharia Reversa Viral (${ref.author || 'Referência'})`;
        sourceContent = ref.reusable_template || ref.text;
        platforms = [ref.platform];
      } else {
        sourceTitle = 'Decisão técnica e lição de arquitetura na prática';
        sourceContent = 'Otimizando gargalos reais e evitando complexidade acidental';
      }

      const generated = await generateCreatorPost({
        sourceType,
        sourceTitle,
        sourceContent,
        pillar,
        platforms,
        threadStyle: platforms.includes('x') && i % 2 === 1 ? 'thread' : 'single',
        voiceProfile,
        facts: allFacts,
        references: allReferences,
      });

      let status: 'AWAITING_APPROVAL' | 'SCHEDULED' = 'AWAITING_APPROVAL';
      let scheduledFor: string | undefined = undefined;

      // Se o criador estiver em modo 100% autônomo, já agenda direto no próximo Smart Slot
      if (isAutonomous) {
        const slotDate = nextFreeSlot(slots, takenDates);
        scheduledFor = slotDate.toISOString();
        takenDates.push(scheduledFor);
        status = 'SCHEDULED';
      }

      const isThread = generated.thread && generated.thread.length > 0;

      const saved = await saveCreatorPost({
        text: generated.text,
        thread: generated.thread || [],
        linkedinText: generated.linkedinText || null,
        threadStyle: isThread ? 'thread' : 'single',
        platforms: generated.suggestedPlatforms || platforms,
        status,
        pillar: generated.pillar,
        scheduledFor,
        ideaId: ideaToUpdate?.id || null,
        voiceCheck: generated.voiceCheck,
      });

      if (ideaToUpdate) {
        await saveIdea({
          ...ideaToUpdate,
          status: 'DRAFTED',
        });
      }

      createdPosts.push(saved);
    }

    revalidatePath('/');
    return {
      success: true,
      count: createdPosts.length,
      isAutonomous,
      posts: createdPosts,
    };
  } catch (err: any) {
    console.error('Erro na auto-geração de rascunhos da fila:', err);
    return { error: err.message || 'Falha ao auto-gerar rascunhos.' };
  }
}

// ==========================================
// AUTO-DM & FUNNEL SERVER ACTIONS
// ==========================================

export async function saveDmCampaignAction(
  campaign: Partial<DmCampaign>,
  portfolioSync?: PortfolioSyncOptions
) {
  try {
    const saved = await saveDmCampaign(campaign);
    let syncResult = undefined;

    if (portfolioSync?.enabled) {
      syncResult = await syncCampaignToPortfolioLinks(saved, portfolioSync);
    }

    revalidatePath('/');
    return { success: true, campaign: saved, portfolioSync: syncResult };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Falha ao salvar campanha';
    return { success: false, error: message };
  }
}

export async function deleteDmCampaignAction(id: string) {
  try {
    await deleteDmCampaign(id);
    revalidatePath('/');
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Falha ao excluir campanha';
    return { success: false, error: message };
  }
}

export async function toggleDmCampaignAction(id: string, isActive: boolean) {
  try {
    const updated = await toggleDmCampaign(id, isActive);
    revalidatePath('/');
    return { success: true, campaign: updated };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Falha ao alternar status da campanha';
    return { success: false, error: message };
  }
}

export async function retryDmLogAction(logId: string) {
  try {
    await addDmLog({
      id: logId,
      status: 'SENT',
      errorMessage: null,
    });
    revalidatePath('/');
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Falha ao reenviar';
    return { success: false, error: message };
  }
}

export async function saveTrackedLinkAction(link: Partial<TrackedLinkItem>) {
  try {
    const saved = await saveTrackedLink(link);
    revalidatePath('/');
    return { success: true, link: saved };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Falha ao salvar link rastreado';
    return { success: false, error: message };
  }
}

export async function sendSocialMessageAction(conversationId: string, text: string) {
  try {
    const msg = await sendSocialMessage(conversationId, text);
    revalidatePath('/');
    return { success: true, message: msg };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Falha ao enviar mensagem';
    return { success: false, error: message };
  }
}

// ==========================================
// AI VIDEO PROCESSING & REELS ACTIONS
// ==========================================

export async function processRecordedVideoAction(formData: FormData): Promise<{
  success?: boolean;
  result?: VideoAnalysisResult;
  mediaUrl?: string;
  error?: string;
}> {
  try {
    const file = formData.get('file') as File | null;
    const mediaUrl = formData.get('mediaUrl') as string | null;
    const scriptContext = (formData.get('scriptContext') as string) || '';

    let videoBase64: string | undefined;
    let mimeType: string = 'video/mp4';
    let uploadedMediaUrl: string | undefined = mediaUrl || undefined;

    if (file) {
      mimeType = file.type || 'video/mp4';
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      // Converte para base64 para envio multimodal ao Gemini caso caiba no limite de requisição
      if (buffer.byteLength < 25 * 1024 * 1024) {
        videoBase64 = buffer.toString('base64');
      }

      // Persiste no storage do Supabase para ter link público permanente para Reels e TikTok
      const cleanName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const fileName = `video_${Date.now()}_${cleanName}`;
      const { error: uploadError } = await supabase.storage
        .from('post_media')
        .upload(fileName, buffer, {
          contentType: mimeType,
          upsert: true,
        });

      if (!uploadError) {
        const { data: publicData } = supabase.storage
          .from('post_media')
          .getPublicUrl(fileName);
        uploadedMediaUrl = publicData.publicUrl;
      }
    }

    const voiceProfile = await getVoiceProfile();
    const result = await processRecordedVideo({
      videoBase64,
      mimeType,
      videoUrl: uploadedMediaUrl,
      scriptContext,
      voiceProfile,
    });

    return {
      success: true,
      result,
      mediaUrl: uploadedMediaUrl,
    };
  } catch (err: any) {
    console.error('Erro ao processar vídeo com IA:', err);
    return { error: err.message || 'Falha ao processar vídeo com IA.' };
  }
}

export async function createPostFromVideoAction(params: {
  videoUrl: string;
  analysis: VideoAnalysisResult;
  targetPlatforms?: Platform[];
  autoSchedule?: boolean;
  scheduledFor?: string;
}): Promise<{
  success: boolean;
  post?: CreatorPost;
  error?: string;
}> {
  try {
    const { videoUrl, analysis, targetPlatforms = ['instagram', 'tiktok', 'linkedin', 'x'], autoSchedule = false, scheduledFor } = params;

    let finalSchedule: string | null = scheduledFor || null;
    let status: 'DRAFT' | 'SCHEDULED' = 'DRAFT';

    if (autoSchedule && !finalSchedule) {
      const slots = await getPostSlots();
      const allPosts = await getCreatorPosts();
      const takenDates = allPosts
        .filter((p) => p.status === 'SCHEDULED' && p.scheduledFor)
        .map((p) => p.scheduledFor as string);
      const nextSlot = nextFreeSlot(slots, takenDates);
      finalSchedule = nextSlot.toISOString();
      status = 'SCHEDULED';
    } else if (finalSchedule) {
      status = 'SCHEDULED';
    }

    // Monta texto e legenda
    const instagramCaption = analysis.captions?.instagram?.caption || analysis.transcript;
    const xText = analysis.captions?.x?.tweetText || analysis.hooks.hook1;
    const linkedinText = analysis.captions?.linkedin?.articleText || analysis.transcript;
    const thread = analysis.captions?.x?.threadFollowUp ? [analysis.captions.x.threadFollowUp] : [];

    const postPayload: Partial<CreatorPost> = {
      text: targetPlatforms.includes('instagram') ? instagramCaption : xText,
      thread,
      linkedinText,
      threadStyle: thread.length > 0 ? 'thread' : 'single',
      platforms: targetPlatforms,
      status,
      pillar: 'tech-insights',
      mediaUrls: [videoUrl],
      scheduledFor: finalSchedule,
      videoAnalysis: analysis,
      voiceCheck: { level: 'ok', items: [], samplesAnalyzed: 0 },
    };

    const saved = await saveCreatorPost(postPayload);

    // Se houver trigger de DM configurado na análise do Instagram, já cria a campanha de Auto-DM
    if (analysis.captions?.instagram?.dmTriggerKeyword && targetPlatforms.includes('instagram')) {
      try {
        const voiceProfile = await getVoiceProfile();
        const kw = analysis.captions.instagram.dmTriggerKeyword.toUpperCase();
        await saveDmCampaign({
          name: `Funil [${kw}] - ${analysis.title.slice(0, 30)}`,
          platform: 'instagram',
          accountId: voiceProfile.handle_x,
          accountUsername: voiceProfile.handle_x.replace('@', ''),
          postId: saved.id,
          keywords: [kw],
          matchType: 'contains',
          scope: 'specific',
          dmTriggerEnabled: true,
          dmMessage: `Opa! Aqui está o material e o código que você pediu no Reels: https://createflow.ai`,
          dmMessages: [`Opa! Aqui está o material e o código que você pediu no Reels: https://createflow.ai`],
          targetUrl: 'https://createflow.ai',
          linkButtonLabel: 'Acessar Código e Repo',
          requireFollow: true,
          followPromptMessage: 'Notei que você ainda não me segue! Siga o perfil para liberar o link exclusivo imediatamente.',
          followPromptButtonLabel: 'Já estou seguindo',
          publicReplyEnabled: true,
          publicReplyMessages: [
            'Enviei o link no seu direct! Confere lá 🚀',
            'Acabei de te mandar na DM! Dá uma olhada 📥',
          ],
          isActive: true,
        });
      } catch (dmErr) {
        console.warn('Campanha Auto-DM automática não pôde ser salva:', dmErr);
      }
    }

    revalidatePath('/');
    return { success: true, post: saved };
  } catch (err: any) {
    console.error('Erro ao criar post a partir do vídeo:', err);
    return { success: false, error: err.message || 'Falha ao salvar post de vídeo.' };
  }
}

// ==========================================
// SECURE DATA LOADER (CALLED ONLY AFTER AUTH)
// ==========================================

export async function loadDashboardDataAction() {
  try {
    const [
      posts,
      ideas,
      topics,
      facts,
      references,
      voiceProfile,
      learnings,
      connections,
      dmCampaigns,
      dmLogs,
      trackedLinks,
      conversations,
      monitoredProfiles,
      capturedPosts,
    ] = await Promise.all([
      getCreatorPosts(),
      getIdeas(),
      getTopics(),
      getFacts(),
      getReferences(),
      getVoiceProfile(),
      getAiLearnings(),
      getConnectionsConfig(),
      getDmCampaigns(),
      getDmLogs(),
      getTrackedLinks(),
      getSocialConversations(),
      getMonitoredProfiles(),
      getCapturedPosts(),
    ]);

    return {
      posts,
      ideas,
      topics,
      facts,
      references,
      voiceProfile,
      learnings,
      connections,
      dmCampaigns,
      dmLogs,
      trackedLinks,
      conversations,
      monitoredProfiles,
      capturedPosts,
    };
  } catch (err: unknown) {
    console.error('Erro ao carregar dados do Dashboard:', err);
    throw new Error('Falha ao carregar dados protegidos.');
  }
}

// ==========================================
// AI VIDEO CREW ACTIONS (PLUY BENCHMARK)
// ==========================================

import {
  generateMascotWithPlume,
  generatePoseWithPlume,
  planViralVideoWithPlot,
  reviewCutWithPlay,
  MascotProfile,
  MascotPose,
  VideoCrewScene,
  VideoCrewJob,
} from '@/lib/video-crew';

export async function generateMascotAction(params: {
  name: string;
  style: MascotProfile['style'];
  description: string;
  referenceUrl?: string;
}): Promise<{ success?: boolean; mascot?: MascotProfile; error?: string }> {
  try {
    const mascot = await generateMascotWithPlume(params);
    return { success: true, mascot };
  } catch (err: any) {
    console.error('Plume Bot Error (generateMascotAction):', err);
    return { error: err.message || 'Falha ao desenhar mascote com Plume.' };
  }
}

export async function generateMascotPoseAction(params: {
  mascot: MascotProfile;
  poseName: string;
  action: MascotPose['action'];
}): Promise<{ success?: boolean; pose?: MascotPose; error?: string }> {
  try {
    const pose = await generatePoseWithPlume(params);
    return { success: true, pose };
  } catch (err: any) {
    console.error('Plume Bot Error (generateMascotPoseAction):', err);
    return { error: err.message || 'Falha ao gerar nova pose do mascote.' };
  }
}

export async function planViralVideoAction(params: {
  topic: string;
  templateId: string;
  mascot?: MascotProfile;
  creatorContext?: string;
}): Promise<{
  success?: boolean;
  plan?: {
    title: string;
    hook: string;
    scriptText: string;
    scenes: VideoCrewScene[];
  };
  error?: string;
}> {
  try {
    const voiceProfile = await getVoiceProfile();
    const plan = await planViralVideoWithPlot({
      topic: params.topic,
      templateId: params.templateId,
      mascot: params.mascot,
      creatorContext: params.creatorContext || `${voiceProfile.creator_name}: ${voiceProfile.headline}`,
    });
    return { success: true, plan };
  } catch (err: any) {
    console.error('Plot Bot Error (planViralVideoAction):', err);
    return { error: err.message || 'Falha ao roteirizar vídeo com Plot Bot.' };
  }
}

export async function reviewVideoCutAction(params: {
  hook: string;
  scenes: VideoCrewScene[];
}): Promise<{
  success?: boolean;
  review?: {
    hookStrength: number;
    pacingScore: number;
    verdict: string;
    critique: string;
  };
  error?: string;
}> {
  try {
    const review = await reviewCutWithPlay(params);
    return { success: true, review };
  } catch (err: any) {
    console.error('Play Bot Error (reviewVideoCutAction):', err);
    return { error: err.message || 'Falha ao analisar corte com Play Bot.' };
  }
}

export async function createPostFromCrewJobAction(params: {
  job: VideoCrewJob;
  autoSchedule?: boolean;
}): Promise<{ success?: boolean; post?: CreatorPost; error?: string }> {
  try {
    const { job, autoSchedule = true } = params;
    let finalSchedule: string | null = null;
    let status: 'DRAFT' | 'SCHEDULED' = 'DRAFT';

    if (autoSchedule) {
      const slots = await getPostSlots();
      const allPosts = await getCreatorPosts();
      const takenDates = allPosts
        .filter((p) => p.status === 'SCHEDULED' && p.scheduledFor)
        .map((p) => p.scheduledFor as string);
      const nextSlot = nextFreeSlot(slots, takenDates);
      finalSchedule = nextSlot.toISOString();
      status = 'SCHEDULED';
    }

    const postPayload: Partial<CreatorPost> = {
      text: `${job.hook}\n\n${job.scriptText.slice(0, 200)}...`,
      platforms: job.targetPlatforms.map((p) => (p === 'youtube' ? 'instagram' : p)) as Platform[],
      status,
      mediaUrls: job.mascotImageUrl ? [job.mascotImageUrl] : [],
      scheduledFor: finalSchedule,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const saved = await saveCreatorPost(postPayload);
    return { success: true, post: saved };
  } catch (err: any) {
    console.error('Plug Bot Error (createPostFromCrewJobAction):', err);
    return { error: err.message || 'Falha ao despachar produção com Plug Bot.' };
  }
}

// ==========================================
// RADAR VIRAL & SAVED POSTS ACTIONS
// ==========================================

export async function saveMonitoredProfileAction(profile: {
  id?: string;
  platform: Platform;
  handle: string;
  displayName?: string | null;
  profileUrl?: string | null;
  nicheTag?: string | null;
}): Promise<{ success?: boolean; profile?: MonitoredProfile; error?: string }> {
  try {
    const cleanHandle = profile.handle.replace(/^@/, '').trim();
    if (!cleanHandle) {
      return { error: 'Informe o @handle ou URL do perfil para monitorar.' };
    }
    const saved = await saveMonitoredProfile({
      ...profile,
      handle: cleanHandle,
    });
    revalidatePath('/');
    return { success: true, profile: saved };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Falha ao salvar perfil monitorado.';
    return { error: message };
  }
}

export async function deleteMonitoredProfileAction(id: string): Promise<{ success?: boolean; error?: string }> {
  try {
    await deleteMonitoredProfile(id);
    revalidatePath('/');
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Falha ao remover perfil monitorado.';
    return { error: message };
  }
}

export async function syncMonitoredProfilesAction(profileId?: string): Promise<{
  success?: boolean;
  importedCount?: number;
  updatedCount?: number;
  syncedProfiles?: number;
  profiles?: MonitoredProfile[];
  capturedPosts?: CapturedPost[];
  error?: string;
}> {
  try {
    const connections = await getConnectionsConfig();
    const apifyToken = connections.apify_api_token || process.env.APIFY_API_TOKEN || '';

    if (!apifyToken.trim()) {
      return {
        error:
          'Configure seu Apify API Token (em Conexões ou Setup) para sincronizar em segundo plano, ou use a Extensão Chrome gratuitamente.',
      };
    }

    const profiles = await getMonitoredProfiles();
    const targets = profileId ? profiles.filter((p) => p.id === profileId) : profiles;

    if (targets.length === 0) {
      return { error: 'Nenhum perfil monitorado selecionado.' };
    }

    let importedTotal = 0;
    let updatedTotal = 0;
    let syncedProfiles = 0;
    const errors: string[] = [];

    for (const profile of targets) {
      try {
        const synced = await syncProfileViaApify(profile, apifyToken);
        if (synced.profilePatch) {
          await saveMonitoredProfile({ ...profile, ...synced.profilePatch });
        }
        const upserted = await upsertCapturedPosts(synced.posts, {
          source: 'radar',
          platform: profile.platform,
          profileId: profile.id,
          defaultAuthorHandle: profile.handle,
        });
        importedTotal += upserted.importedCount;
        updatedTotal += upserted.updatedCount;
        syncedProfiles += 1;
      } catch (err: unknown) {
        errors.push(err instanceof Error ? err.message : `Erro ao sincronizar @${profile.handle}`);
      }
    }

    const [updatedProfiles, updatedPosts] = await Promise.all([
      getMonitoredProfiles(),
      getCapturedPosts(),
    ]);

    revalidatePath('/');

    if (syncedProfiles === 0 && errors.length > 0) {
      return { error: errors[0], profiles: updatedProfiles, capturedPosts: updatedPosts };
    }

    return {
      success: true,
      importedCount: importedTotal,
      updatedCount: updatedTotal,
      syncedProfiles,
      profiles: updatedProfiles,
      capturedPosts: updatedPosts,
      error: errors.length > 0 ? errors.join(' | ') : undefined,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Falha ao sincronizar perfis.';
    return { error: message };
  }
}

export async function saveManualCapturedPostAction(data: {
  platform?: Platform;
  postUrl?: string;
  authorHandle?: string;
  captionText?: string;
  mediaType?: CapturedMediaType;
  likesCount?: number | string;
  commentsCount?: number | string;
  viewsCount?: number | string;
  screenshotDataUrl?: string;
}): Promise<{ success?: boolean; posts?: CapturedPost[]; error?: string }> {
  try {
    let captionText = (data.captionText || '').trim();
    let authorHandle = (data.authorHandle || '').replace(/^@/, '').trim();
    let platform: Platform = data.platform || 'instagram';
    let aiHookSummary: string | undefined;

    if (data.screenshotDataUrl) {
      const extracted = await extractTextFromScreenshot(data.screenshotDataUrl);
      if (extracted.captionText) {
        captionText = captionText ? `${captionText}\n\n${extracted.captionText}` : extracted.captionText;
      }
      if (!authorHandle && extracted.authorHandle) {
        authorHandle = extracted.authorHandle;
      }
      if (extracted.platform && !data.platform) {
        platform = extracted.platform;
      }
      aiHookSummary = extracted.hookSummary;
    }

    if (!captionText && !data.postUrl?.trim()) {
      return { error: 'Informe o texto/legenda, link do post ou envie um print para análise.' };
    }

    const result = await upsertCapturedPosts(
      [
        {
          platform,
          postUrl: data.postUrl?.trim() || null,
          authorHandle: authorHandle || null,
          captionText: captionText || `Post salvo de ${data.postUrl?.trim() || platform}`,
          mediaType: data.mediaType || (data.screenshotDataUrl ? 'image' : 'text'),
          likesCount: data.likesCount ?? 0,
          commentsCount: data.commentsCount ?? 0,
          viewsCount: data.viewsCount ?? 0,
          aiHookSummary: aiHookSummary || null,
        },
      ],
      {
        source: 'saved',
        platform,
        defaultAuthorHandle: authorHandle || null,
      }
    );

    revalidatePath('/');
    return { success: true, posts: result.posts };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Falha ao salvar post capturado.';
    return { error: message };
  }
}

export async function updateCapturedPostStatusAction(
  id: string,
  status: CapturedPostStatus
): Promise<{ success?: boolean; error?: string }> {
  try {
    await updateCapturedPostStatus(id, status);
    revalidatePath('/');
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Falha ao atualizar status do post.';
    return { error: message };
  }
}

export async function deleteCapturedPostAction(
  id: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    await deleteCapturedPost(id);
    revalidatePath('/');
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Falha ao excluir post capturado.';
    return { error: message };
  }
}

export async function regenerateRadarTokenAction(): Promise<{
  success?: boolean;
  token?: string;
  error?: string;
}> {
  try {
    const token = `cf_radar_${crypto.randomBytes(12).toString('hex')}`;
    await saveConnectionsConfig({ radar_ingest_token: token });
    revalidatePath('/');
    return { success: true, token };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Falha ao gerar novo token do Radar.';
    return { error: message };
  }
}






