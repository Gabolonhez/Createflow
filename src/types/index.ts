export type Platform = 'x' | 'linkedin' | 'instagram' | 'tiktok';
export type DmAutomationPlatform = 'instagram' | 'tiktok' | 'both';

export type PostStatus = 
  | 'DRAFT' 
  | 'AWAITING_APPROVAL' 
  | 'SCHEDULED' 
  | 'PUBLISHING' 
  | 'PUBLISHED' 
  | 'REJECTED' 
  | 'ERROR';

export type ThreadStyle = 'single' | 'thread' | 'continuation';

export interface VoiceCheckItem {
  code: string;
  message: string;
}

export interface VoiceCheck {
  level: 'ok' | 'warn';
  message?: string;
  items: VoiceCheckItem[];
  samplesAnalyzed?: number;
  linkedin_text?: string | null;
}

export interface CreatorPost {
  id: string;
  text: string;
  thread: string[];
  threadStyle: ThreadStyle;
  platforms: Platform[];
  status: PostStatus;
  pillar?: string;
  mediaUrls: string[];
  scheduledFor?: string | null;
  publishedAt?: string | null;
  xPostId?: string | null;
  xPostUrl?: string | null;
  linkedinPostId?: string | null;
  linkedinPostUrl?: string | null;
  linkedinText?: string | null;
  instagramPostId?: string | null;
  instagramPostUrl?: string | null;
  tiktokPostId?: string | null;
  tiktokPostUrl?: string | null;
  videoAnalysis?: VideoAnalysisResult | null;
  voiceCheck?: VoiceCheck;
  factId?: string | null;
  ideaId?: string | null;
  referenceUrl?: string | null;
  rejectReason?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PostIdea {
  id: string;
  title: string;
  note: string;
  platforms: Platform[];
  pillar?: string | null;
  status: 'NEW' | 'DRAFTED' | 'DISCARDED';
  created_at: string;
  updated_at?: string;
}

export interface Topic {
  id: string;
  title: string;
  hook_angle: string;
  pillar: string;
  platforms: Platform[];
  created_at: string;
}

export interface Fact {
  id: string;
  category: string;
  subject: string;
  detail: string;
  created_at: string;
}

export interface Reference {
  id: string;
  url: string;
  platform: Platform;
  author: string;
  text: string;
  hook_analysis?: string;
  structure?: string;
  reusable_template?: string;
  created_at: string;
}

export interface PostingSlot {
  day: 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';
  time: string; // "09:00", "15:30"
  platforms: Platform[];
}

export interface VoiceProfile {
  id: string;
  creator_name: string;
  handle_x: string;
  linkedin_name: string;
  headline: string;
  bio: string;
  pillars: string[];
  tone_traits: string[];
  forbidden_words: string[];
  writing_samples: string[];
  posting_slots: PostingSlot[];
  best_time_slots?: string[];
  auto_publish_x: boolean;
  auto_publish_linkedin: boolean;
  auto_pilot_mode?: 'review_first' | 'autonomous';
  preferred_language?: 'pt-BR' | 'en-US';
}

export interface SprayVariant {
  type: 'x_contrarian' | 'x_thread' | 'linkedin_deep_dive';
  title: string;
  badge: string;
  platform: Platform;
  text: string;
  thread?: string[];
  linkedinText?: string;
}

export interface SprayResult {
  theme: string;
  sourceNote?: string;
  variants: SprayVariant[];
}

export interface AiLearning {
  id: string;
  lesson: string;
  category: 'tone' | 'structure' | 'topics' | 'formatting';
  source: 'rejection' | 'manual_edit';
  created_at: string;
}

export type AiProviderId =
  | 'gemini'
  | 'anthropic'
  | 'openai'
  | 'deepseek'
  | 'opencode'
  | 'openrouter'
  | 'custom';

export interface AiProviderKeyStatus {
  configured: boolean;
  maskedKey?: string;
  source?: 'saved' | 'env';
}

export interface AiProviderUpdateInput {
  provider: AiProviderId;
  model?: string;
  baseUrl?: string;
  apiKey?: string;
  clearKey?: boolean;
}

export interface ClientAiSettings {
  ai_provider: AiProviderId;
  ai_model: string;
  ai_base_url: string;
  ai_models_by_provider: Partial<Record<AiProviderId, string>>;
  ai_base_urls_by_provider: Partial<Record<AiProviderId, string>>;
  ai_keys_status: Partial<Record<AiProviderId, AiProviderKeyStatus>>;
}

export interface ConnectionsConfig {
  id: string;
  x_connected: boolean;
  x_username?: string;
  x_publish_mode: 'automatic' | 'manual';
  x_api_key?: string;
  x_bearer_token?: string;
  linkedin_connected: boolean;
  linkedin_name?: string;
  linkedin_profile_id?: string;
  linkedin_access_token?: string;
  linkedin_expires_at?: string;
  linkedin_publish_mode: 'automatic' | 'manual';
  linkedin_client_id?: string;
  linkedin_client_secret?: string;
  instagram_connected?: boolean;
  instagram_username?: string;
  instagram_user_id?: string;
  instagram_access_token?: string;
  instagram_client_id?: string;
  instagram_client_secret?: string;
  tiktok_connected?: boolean;
  tiktok_username?: string;
  tiktok_user_id?: string;
  tiktok_access_token?: string;
  tiktok_client_key?: string;
  tiktok_client_secret?: string;
  radar_ingest_token?: string;
  apify_api_token?: string;
  dm_save_capture_enabled?: boolean;
  ai_provider?: AiProviderId;
  ai_model?: string;
  ai_base_url?: string;
  ai_models_by_provider?: Partial<Record<AiProviderId, string>>;
  ai_base_urls_by_provider?: Partial<Record<AiProviderId, string>>;
  ai_keys_status?: Partial<Record<AiProviderId, AiProviderKeyStatus>>;
}

export interface MediaAsset {
  name: string;
  url: string;
  size: number;
  mimetype: string;
  created_at: string;
  type: 'image' | 'video' | 'other';
}

export type AiVisualArchetype = 'diagram' | 'minimal' | 'metrics' | 'terminal' | 'concept';

export interface GenerateAiImageParams {
  topicOrText: string;
  style?: AiVisualArchetype;
  aspectRatio?: '16:9' | '1:1';
  customPrompt?: string;
}

export interface GeneratedAiImageResult {
  url: string;
  prompt: string;
  style: AiVisualArchetype;
  name: string;
}

export interface TranslatePostParams {
  text: string;
  thread?: string[];
  linkedinText?: string | null;
  targetLanguage?: 'en-US' | 'pt-BR';
}

export interface TranslatePostResult {
  text: string;
  thread: string[];
  linkedinText?: string;
}

// ==========================================
// AUTO-DM & GROWTH FUNNEL TYPES (INSTAGRAM & TIKTOK)
// ==========================================

export type DmScope = 'specific' | 'any' | 'next';
export type DmMatchMode = 'exact' | 'contains' | 'any';

export interface DmCampaign {
  id: string;
  name: string;
  platform: DmAutomationPlatform;
  accountId: string;
  accountUsername: string;
  postId?: string | null;
  postUrl?: string | null;
  postThumbnail?: string | null;
  scope: DmScope;
  keywords: string[];
  matchType: DmMatchMode;
  dmTriggerEnabled: boolean;
  dmMessage: string;
  dmMessages: string[];
  openingDmEnabled: boolean;
  openingDmMessage?: string | null;
  openingDmButtonLabel?: string | null;
  cardImageUrl?: string | null;
  cardTitle?: string | null;
  cardSubtitle?: string | null;
  linkButtonLabel?: string | null;
  targetUrl?: string | null;
  secondaryButtonLabel?: string | null;
  secondaryTargetUrl?: string | null;
  requireFollow: boolean;
  followPromptMessage?: string | null;
  followPromptButtonLabel?: string | null;
  followUpEnabled: boolean;
  followUpMessage?: string | null;
  followUpDelayMinutes: number;
  publicReplyEnabled: boolean;
  publicReplyMessages: string[];
  tiktokPublicReplyMessages?: string[];
  isActive: boolean;
  dmsSentCount: number;
  clicksCount: number;
  ctr: number;
  createdAt: string;
  updatedAt: string;
}

export type DmLogStatus = 
  | 'SENT' 
  | 'FAILED' 
  | 'PENDING' 
  | 'SKIPPED_WINDOW' 
  | 'SKIPPED_RATE_LIMIT' 
  | 'DEFERRED';

export interface DmLog {
  id: string;
  campaignId: string;
  campaignName: string;
  platform: DmAutomationPlatform;
  commenterId: string;
  commenterUsername: string;
  commenterAvatar?: string;
  commentText: string;
  status: DmLogStatus;
  errorMessage?: string | null;
  publicReplySent?: boolean;
  createdAt: string;
}

export interface TrackedLinkItem {
  id: string;
  campaignId: string;
  campaignName: string;
  platform: DmAutomationPlatform;
  label: string;
  destinationUrl: string;
  shortSlug: string;
  shortUrl: string;
  clicks: number;
  uniqueClicks: number;
  ctr: number;
  createdAt: string;
}

export interface SocialMessage {
  id: string;
  sender: 'me' | 'user';
  text: string;
  timestamp: string;
  isQuickReply?: boolean;
}

export interface SocialConversation {
  id: string;
  platform: DmAutomationPlatform;
  participantId: string;
  participantUsername: string;
  participantName: string;
  participantAvatar?: string;
  lastMessageText: string;
  lastMessageTimestamp: string;
  unreadCount: number;
  isWindowOpen: boolean;
  windowExpiresInHours: number;
  messages: SocialMessage[];
}

export type MainSection = 'plan' | 'ideas' | 'automations' | 'voice' | 'results' | 'settings';

export type PlanSubView = 'posts' | 'calendar';
export type IdeasSubView = 'my-ideas' | 'topics' | 'facts' | 'references' | 'radar' | 'media-library' | 'video-studio' | 'video-crew';
export type AutomationsSubView = 'dm-campaigns' | 'dm-inbox' | 'tracked-links' | 'dm-logs';
export type VoiceSubView = 'manual' | 'learnings';
export type ResultsSubView = 'performance' | 'instagram-analytics';
export type SettingsSubView = 'connection';

export type ActiveSubView = 
  | PlanSubView 
  | IdeasSubView 
  | AutomationsSubView
  | VoiceSubView 
  | ResultsSubView 
  | SettingsSubView;

// ==========================================
// AI VIDEO STUDIO & REPURPOSING TYPES
// ==========================================

export interface VideoSubtitleCue {
  id: number;
  start: string; // "00:00.500"
  end: string;   // "00:02.800"
  startSeconds: number;
  endSeconds: number;
  text: string;
  highlightWords?: string[];
}

export interface VideoCutSegment {
  start: string;
  end: string;
  startSeconds: number;
  endSeconds: number;
  reason: 'dead_air' | 'filler_pause' | 'retake' | 'stumble';
  recommendation: string;
}

export interface VideoAnalysisResult {
  title: string;
  transcript: string;
  cues: VideoSubtitleCue[];
  cuts: VideoCutSegment[];
  durationEstimateSeconds: number;
  srtContent: string;
  vttContent: string;
  ffmpegCutCommand?: string;
  hooks: {
    hook1: string; // Gancho contraintuitivo
    hook2: string; // Gancho de métrica/resultado
    hook3: string; // Gancho de quebra de padrão
  };
  captions: {
    instagram: {
      hookLine: string;
      caption: string;
      dmTriggerKeyword: string;
      hashtags: string[];
    };
    tiktok: {
      hookLine: string;
      caption: string;
      hashtags: string[];
    };
    linkedin: {
      headline: string;
      articleText: string;
    };
    x: {
      tweetText: string;
      threadFollowUp?: string;
    };
  };
}

// ==========================================
// INSTAGRAM ACCOUNT & CAMPAIGN ANALYTICS TYPES
// ==========================================

export interface InstagramMetricTimeSeries {
  date: string;
  value: number;
}

export interface InstagramMediaItemWithInsights {
  id: string;
  caption: string;
  mediaType: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
  permalink: string;
  timestamp: string;
  likeCount: number;
  commentsCount: number;
  views: number;
  reach: number;
  totalInteractions: number;
  shares: number;
  saved: number;
  campaignId?: string;
  campaignName?: string;
  dmsSentCount: number;
}

export interface InstagramAccountStats {
  id: string;
  username: string;
  name: string;
  accountType: string;
  profilePictureUrl?: string;
  followersCount: number;
  followsCount: number;
  mediaCount: number;
}

export interface InstagramKpis {
  reach: number;
  views: number;
  totalInteractions: number;
  accountsEngaged: number;
  profileViews: number;
  engagementRate: number;
}

export interface InstagramFunnelStats {
  commentsDetected: number;
  dmsSent: number;
  dmsDeliveredRate: number;
  followGateChecked: number;
  followGateConverted: number;
  followGateConversionRate: number;
  linkClicks: number;
  overallCtr: number;
}

export interface InstagramInsightsPayload {
  success: boolean;
  error?: string;
  account: InstagramAccountStats;
  kpis: InstagramKpis;
  funnel: InstagramFunnelStats;
  dailyReach: InstagramMetricTimeSeries[];
  media: InstagramMediaItemWithInsights[];
  lastUpdated: string;
}

// ==========================================
// RADAR VIRAL DE PERFIS & POSTS SALVOS TYPES
// ==========================================

export type CapturedPostSource = 'saved' | 'radar' | 'dm_share';
export type CapturedMediaType = 'reel' | 'carousel' | 'image' | 'text' | 'video';
export type CapturedPostStatus = 'new' | 'saved_idea' | 'used' | 'archived';

export interface MonitoredProfile {
  id: string;
  platform: Platform;
  handle: string;
  displayName?: string | null;
  profileUrl?: string | null;
  avatarUrl?: string | null;
  nicheTag?: string | null;
  followersCount: number;
  avgEngagement: number;
  postsCapturedCount: number;
  lastSyncedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CapturedPost {
  id: string;
  source: CapturedPostSource;
  profileId?: string | null;
  platform: Platform;
  postUrl?: string | null;
  externalId?: string | null;
  authorName?: string | null;
  authorHandle?: string | null;
  captionText: string;
  mediaType: CapturedMediaType;
  mediaUrl?: string | null;
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  sharesCount: number;
  engagementScore: number;
  outlierScore: number;
  aiHookSummary?: string | null;
  status: CapturedPostStatus;
  publishedAt?: string | null;
  capturedAt: string;
  updatedAt: string;
}

export interface RadarIngestProfileInput {
  platform: Platform;
  handle: string;
  displayName?: string | null;
  profileUrl?: string | null;
  avatarUrl?: string | null;
  nicheTag?: string | null;
  followersCount?: number;
}

export interface RadarIngestPostInput {
  postUrl?: string | null;
  externalId?: string | null;
  authorName?: string | null;
  authorHandle?: string | null;
  captionText: string;
  mediaType?: CapturedMediaType;
  mediaUrl?: string | null;
  likesCount?: number | string;
  commentsCount?: number | string;
  viewsCount?: number | string;
  sharesCount?: number | string;
  publishedAt?: string | null;
  aiHookSummary?: string | null;
  platform?: Platform;
}

export interface RadarIngestPayload {
  source: CapturedPostSource;
  profile?: RadarIngestProfileInput;
  posts: RadarIngestPostInput[];
}

// Re-export AI Video Crew types (Pluy benchmark)
export type {
  MascotPose,
  MascotProfile,
  ViralTemplate,
  VideoCrewScene,
  VideoCrewJob,
} from '@/lib/video-crew';

export type PortfolioResourceCategory =
  | 'Engenharia Reversa'
  | 'IA'
  | 'Dev'
  | 'Mobile'
  | 'Produtividade';

export type PortfolioResourcePricing = 'gratis' | 'freemium' | 'pago';

export interface PortfolioSyncOptions {
  enabled: boolean;
  category?: PortfolioResourceCategory;
  title?: string;
  description?: string;
  pricing?: PortfolioResourcePricing;
  isPinned?: boolean;
  notifyDiscord?: boolean;
}

export interface PortfolioSyncResult {
  synced: boolean;
  slug?: string;
  resourceUrl?: string;
  keywordUrl?: string | null;
  discordNotified?: boolean;
  error?: string;
}



