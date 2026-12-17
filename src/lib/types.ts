export type EventStatus = "draft" | "active" | "expired" | "archived";
export type MediaSourceType = "photographer" | "guest";
export type MediaStatus = "pending" | "uploaded" | "processing" | "ready" | "failed";
export type AccountType = "photographer" | "couple";
export type PhotographerPlanTier = "solo" | "pro";

/** Persisted subscription status from the payment provider. Null/undefined = no paid subscription (trial or expired). */
export type SubscriptionStatus = "active" | "trialing" | "past_due" | "canceled" | null;
export type BillingCycle = "monthly" | "yearly";

export type UserRecord = {
  id: string;
  email: string;
  full_name: string | null;
  role: "photographer" | "admin";
  account_type: AccountType;
  plan_tier: PhotographerPlanTier;
  city: string | null;
  phone: string | null;
  avatar_url: string | null;
  website_url: string | null;
  instagram_url: string | null;
  facebook_url: string | null;
  bio: string | null;
  show_on_homepage: boolean;
  public_profile_consent: boolean;
  public_email_on_homepage: boolean;
  created_at: string;
  // ── Billing (added via migration; optional so code works before it runs) ──
  subscription_status?: SubscriptionStatus;
  subscription_provider?: string | null;
  subscription_external_id?: string | null;
  subscription_renews_at?: string | null;
  /** When the last billing event was applied; for an ended plan, when it ended. */
  subscription_event_at?: string | null;
  // ── i18n preference (added via migration; null = follow URL/default) ──
  preferred_locale?: "en" | "bs" | null;
};

export type EventRecord = {
  id: string;
  owner_user_id: string;
  title: string;
  client_name: string | null;
  slug: string;
  event_date: string | null;
  expires_at: string | null;
  upload_pin_hash: string | null;
  gallery_pin_hash: string | null;
  status: EventStatus;
  cover_image_id: string | null;
  created_at: string;
  /** Owner's own wording for guest-facing pages; see src/lib/custom-copy.ts. */
  custom_copy?: Record<string, string> | null;
  /** The QR card saved with "Sačuvaj karticu" (migration round8d_saved_qr_card.sql). */
  qr_card?: unknown;
  qr_card_saved_at?: string | null;
  event_settings?: EventSettingsRecord | null;
};

export type EventSettingsRecord = {
  event_id: string;
  allow_guest_upload: boolean;
  allow_guest_video: boolean;
  require_pin_for_upload: boolean;
  require_pin_for_gallery: boolean;
  max_guest_upload_mb: number;
  /** Guests may record a video message (added in round3_additive.sql). */
  allow_video_messages?: boolean;
  /** Owner's switch: approved video messages also appear in the public gallery (default off). */
  show_video_messages_in_gallery?: boolean;
  /**
   * Guest photos and videos wait hidden for the owner's approval. Off by
   * default since 2026-11-07 (they show at once, also on the venue TV); video
   * messages always wait. Added in round4_partners_and_approval.sql.
   */
  require_upload_approval?: boolean;
  gallery_visibility: "private";
  created_at?: string;
  updated_at?: string;
};

export type MediaPurpose = "media" | "message";

export type MediaFileRecord = {
  id: string;
  event_id: string;
  uploaded_by_user_id: string | null;
  source_type: MediaSourceType;
  storage_key: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
  checksum: string | null;
  thumbnail_key: string | null;
  section_id: string | null;
  upload_session_id: string | null;
  status: MediaStatus;
  hidden_at: string | null;
  deleted_at: string | null;
  created_at: string;
  /** 'message' for a guest's video message, 'media' for everything else. */
  purpose?: MediaPurpose;
  /** How many times processing was started; the nightly recovery stops at 3. */
  processing_attempts?: number;
  // Guest info joined from guest_upload_sessions (always null for photographer uploads)
  guest_name?: string | null;
  guest_email?: string | null;
};

export type GuestUploadSessionRecord = {
  id: string;
  event_id: string;
  guest_name: string | null;
  guest_email: string | null;
  ip_hash: string | null;
  created_at: string;
};

export type EventAnalytics = {
  mediaCount: number;
  guestUploads: number;
  storageUsedBytes: number;
  downloadCount: number;
};

export type UploadRequestFile = {
  name: string;
  size: number;
  type: string;
};

export type UploadGrant = {
  objectKey: string;
  uploadUrl: string;
  contentType: string;
  originalFilename: string;
  size: number;
  sourceType: MediaSourceType;
  confirmToken: string;
  // For videos only: a presigned slot for a client-extracted poster frame.
  thumbnailObjectKey?: string;
  thumbnailUploadUrl?: string;
  thumbnailConfirmToken?: string;
};

export type MediaView = MediaFileRecord & {
  previewUrl: string | null;
  thumbnailUrl: string | null;
  /** Gallery visitors' reports on this file; owner views only. */
  report_count?: number;
  /** The same reports by the reason the visitor picked. */
  report_reasons?: ReportReasonCounts;
};

export type ReportReason = "inappropriate" | "private" | "other";
export type ReportReasonCounts = Partial<Record<ReportReason | "unspecified", number>>;

export type PublicPhotographerProfile = {
  id: string;
  full_name: string | null;
  email: string | null;
  city: string | null;
  avatar_url: string | null;
  website_url: string | null;
  instagram_url: string | null;
  facebook_url: string | null;
  public_email_on_homepage: boolean;
};

export type AccountUsage = {
  liveUsedStorageBytes: number;
  liveAvailableStorageBytes: number;
  liveStorageLimitBytes: number;
  activeEvents: number;
  activeEventLimit: number;
  remainingEventSlots: number;
};


export type GallerySectionRecord = {
  id: string;
  event_id: string;
  name: string;
  sort_order: number;
  created_at: string;
};

export type TrialStatus = "active" | "expired" | "none";

export type TrialState = {
  status: TrialStatus;
  /** Days remaining in trial (0 if expired/none) */
  daysLeft: number;
  /** Days elapsed since account creation (capped at TRIAL_DURATION_DAYS) */
  daysUsed: number;
  photosUsed: number;
  photosLimit: number;
};

export type DownloadRecord = {
  id: string;
  event_id: string;
  user_id: string | null;
  media_file_id: string | null;
  created_at: string;
};

export type EventActivityAction =
  | "media_hidden"
  | "media_unhidden"
  | "media_soft_deleted"
  | "media_restored"
  | "media_permanently_deleted"
  | "cover_set"
  | "cover_cleared";

export type EventActivityRecord = {
  id: string;
  event_id: string;
  media_file_id: string | null;
  actor_user_id: string | null;
  action: EventActivityAction;
  metadata: Record<string, unknown> | null;
  created_at: string;
};
