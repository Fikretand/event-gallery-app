export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/heic", "image/heif"];
// WebM: what Chrome and Firefox record in the browser (the video message
// recorder) and what Android screen recorders save.
export const ACCEPTED_VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];
export const MAX_PHOTOGRAPHER_UPLOAD_MB = 1024;
export const DEFAULT_MAX_GUEST_UPLOAD_MB = 250;
/** One Event: fixed per-file limit for guests; the host cannot change it. */
export const COUPLE_GUEST_UPLOAD_MB = 300;
/** Photographers choose their own guest limit within this range. */
export const GUEST_UPLOAD_MB_RANGE = { min: 10, max: 2048 } as const;
export const MAX_GUEST_FILES_PER_UPLOAD = 25;
export const MAX_PHOTOGRAPHER_FILES_PER_UPLOAD = 150;
export const SOLO_ACTIVE_EVENT_LIMIT = 5;
export const SOLO_STORAGE_LIMIT_BYTES = 200 * 1024 * 1024 * 1024;
export const PRO_ACTIVE_EVENT_LIMIT = 25;
export const PRO_STORAGE_LIMIT_BYTES = 1024 * 1024 * 1024 * 1024;
/**
 * One Event: a ceiling no real event reaches (a big wedding is 10–25 GB), so a
 * single extreme upload cannot cost more than several sales. 100 GB for six
 * months is about 16 KM on R2.
 */
export const ONE_EVENT_STORAGE_LIMIT_BYTES = 100 * 1024 * 1024 * 1024;
export const ONE_EVENT_EVENT_LIMIT = 1;
export const PROFILE_AVATAR_MAX_MB = 5;
export const TRIAL_DURATION_DAYS = 7;
export const TRIAL_PHOTO_LIMIT = 20;
/** PIN guesses on a locked gallery, per link and address — a 4-digit PIN has only 10,000 values. */
export const GALLERY_UNLOCK_RATE_LIMIT = {
  maxRequests: 8,
  windowMs: 15 * 60 * 1000,
};

/** "Report inappropriate" from the public gallery, per address. */
export const MEDIA_REPORT_RATE_LIMIT = {
  maxRequests: 10,
  windowMs: 15 * 60 * 1000,
};

export const GUEST_UPLOAD_RATE_LIMIT = {
  windowMs: 60_000,
  maxRequests: 20,
};
export const PHOTOGRAPHER_UPLOAD_RATE_LIMIT = {
  windowMs: 60_000,
  maxRequests: 60,
};
