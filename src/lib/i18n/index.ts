export type Locale = "en" | "bs";

export const locales: Locale[] = ["en", "bs"];

/**
 * The locale served on unprefixed app routes (`/dashboard`, not
 * `/en/dashboard`). This is a *routing* fact and changing it moves URLs.
 */
export const defaultLocale: Locale = "en";

/**
 * The language this site is primarily published in — a *market* fact, not a
 * routing one. Confetti sells in Bosnia and Herzegovina, so Bosnian is the
 * version search engines should treat as canonical (`x-default`) and the one
 * a visitor with no stated language preference lands on.
 *
 * Kept separate from `defaultLocale` on purpose: the two answer different
 * questions, and merging them would silently flip every unprefixed dashboard
 * URL to Bosnian as a side effect of an SEO decision.
 */
export const primaryLocale: Locale = "bs";

// ─── Dictionary shape ─────────────────────────────────────────────────────────

export interface Dict {
  nav: {
    forPhotographers: string;
    forCouples: string;
    pricing: string;
    logIn: string;
    startFree: string;
    switchLang: string; // tooltip for language toggle
  };
  common: {
    cancel: string;
    save: string;
    delete: string;
    edit: string;
    loading: string;
    back: string;
    yes: string;
    no: string;
    or: string;
  };
  /** The two sign-up buttons, used wherever a page asks the reader to start. */
  audienceCta: {
    photographerTitle: string;
    /** {{days}} {{unit}} */
    photographerBody: string;
    eventTitle: string;
    /** {{price}} */
    eventBody: string;
    pricingLink: string;
  };
  landing: {
    /** Small green tag at the start of the hero pill. */
    badgeTag: string;
    badgeText: string;
    /** Words drawn inside the hero's hand-held phone and its two floating cards. */
    heroDevice: {
      screen: {
        eventName: string;
        eventNameCaps: string;
        eventMeta: string;
        camChip: string;
        cameraMode: string;
        noApp: string;
        addPhotos: string;
        addPhotosSub: string;
        selected: string;
        sending: string;
        sent: string;
        send: string;
        notifTime: string;
        notifText: string;
        sheetEyebrow: string;
        sheetTitle: string;
        hidden: string;
        approved: string;
        galleryEyebrow: string;
        galleryName: string;
        date: string;
        photosWord: string;
        guests: string;
        pin: string;
        tabs: string[];
      };
      cards: { qrLabel: string; privateBadge: string };
    };
    heroTitle: string;
    heroBody: string;
    ctaPrimary: string;
    ctaSecondary: string;
    heroCaveat: string;
    stats: Array<{ value: string; label: string }>;
    galleryBandEyebrow: string;
    galleryBandTitle: string;
    /** Second line of the band's title, set in accent italic. */
    galleryBandTitleAccent: string;
    galleryBandBody: string;
    /** The interactive "how it works" section: switcher copy plus the words drawn inside its four animated scenes. */
    howItWorks: {
      eyebrow: string;
      title: string;
      sub: string;
      tablist: string;
      play: string;
      pause: string;
      steps: Array<{ label: string; title: string; body: string }>;
      ui: Record<
        "newEvent"
        | "eventName"
        | "nameVal"
        | "date"
        | "dateVal"
        | "pin"
        | "create"
        | "created"
        | "scanLabel"
        | "cameraHint"
        | "guestUpload"
        | "noApp"
        | "addPhotos"
        | "sent"
        | "queue"
        | "visible"
        | "hidden"
        | "deleted"
        | "hiddenNote"
        | "shareTitle"
        | "shareSub"
        | "copy"
        | "copied"
        | "optional"
        | "privateGallery"
        | "pinProtected"
        | "downloadAll"
        | "downloaded",
        string
      >;
    };
    pricingEyebrow: string;
    pricingTitle: string;
    pricingLink: string;
    footerCtaBadge: string;
    footerCtaTitle: string;
    footerCtaBody: string;
    footerCtaPrimary: string;
    footerCtaSecondary: string;
    footerTagline: string;
    footerLinks: Array<{ label: string; href: string }>;
    photographerSpotlightEyebrow: string;
    photographerSpotlightTitle: string;
    photographerSpotlightBody: string;
    faqEyebrow: string;
    faqTitle: string;
    faqBody: string;
    faqCtaPrimary: string;
    faqCtaSecondary: string;
    forPhotographersEyebrow: string;
    forPhotographersTitle: string;
    forCouplesEyebrow: string;
    forCouplesTitle: string;
    forPhotographersCtaPrimary: string;
    forPhotographersCtaSecondary: string;
    forCouplesCtaPrimary: string;
    forCouplesCtaSecondary: string;
    whoForEyebrow: string;
    whoForTitle: string;
    /** Printed QR card on a table stand: shown without prices, ordered from the dashboard. */
    stands: {
      title: string;
      titleAccent: string;
      body: string;
      steps: string[];
      note: string;
      cta: string;
      /** One name per photo, in the order of STAND_PHOTOS. */
      names: string[];
    };
    photographerCardBody: string;
    coupleCardBody: string;
    /** "now" — the time on the phone notification. */
  };
  upload: {
    badge: string;
    closed: string;
    closedExpired: string;
    closedArchived: string;
    closedWindowEnded: string;
    closedDisabled: string;
    privacyNote: string;
    chipTypes: string;
    chipMaxSize: string;
    chipNoAccount: string;
    chipPinRequired: string;
    chipOpenUntil: string;
  };
  gallery: {
    privateGallery: string;
    clientGallery: string;
    enterPin: string;
    visibleFiles: string;
    browseCurated: string;
    privateNoAccess: string;
    expired: string;
    archived: string;
  };
  galleryUnlock: {
    pinLabel: string;
    pinPlaceholder: string;
    unlocking: string;
    unlock: string;
    wrongPin: string;
    tooManyAttempts: string;
  };
  /** Full-screen slideshow for a TV or projector at the venue. */
  liveSlideshow: {
    /** The QR slide: what the code is for. */
    scanTitle: string;
    scanBody: string;
    scanAppear: string;
    /** "{{count}}" photos and videos shown. */
    inGallery: string;
    /** Shown while there is nothing to show yet. */
    emptyTitle: string;
    emptyBody: string;
    fullscreen: string;
    exitFullscreen: string;
    /** Owner-only switch: include guest uploads nobody has approved yet. */
    includePending: string;
    includePendingWarning: string;
    /** Badge on a photo that arrived since the screen was opened. */
    newBadge: string;
    /** The gallery is PIN-protected and this browser has not unlocked it. */
    lockedTitle: string;
    lockedBody: string;
    lockedCta: string;
    /** Owner dashboard: the link that opens the slideshow. */
    dashboardTitle: string;
    dashboardBody: string;
    dashboardCta: string;
  };
  // Strings inside the shared MediaGrid when shown on the public gallery.
  galleryViewer: {
    filterAll: string;
    filterPhotos: string;
    filterVideos: string;
    filterPhotographer: string;
    filterGuest: string;
    downloadAllZip: string; // {{count}}
    downloadSelectedZip: string; // {{count}}
    downloadSelected: string;
    select: string;
    download: string;
    cover: string;
    byGuest: string; // {{name}}
    emptyTitle: string;
    emptyBody: string;
    swipeHint: string;
    sectionEyebrow: string;
    moreMoments: string;
    everythingElse: string;
    close: string;
    previous: string;
    next: string;
    downloadFailed: string;
    zipFailed: string;
    report: string;
    reportTitle: string;
    reportReasons: { inappropriate: string; private: string; other: string };
    reportSend: string;
    reportCancel: string;
    reportThanks: string;
    reportFailed: string;
    messagesTitle: string;
    messageFrom: string;
    filterMessages: string;
  };
  /**
   * The guest gallery's own chrome (the "Otisak" redesign): select bar, ZIP
   * sheet, viewer controls, load states. Plurals come as `_one/_few/_many`
   * (Bosnian needs three forms; English uses _one and _many).
   */
  guestGallery: {
    coverAlt: string;
    /** "{{date}}, {{count}}" header meta. */
    metaLine: string;
    cancel: string;
    selectPhotos: string;
    selectedCount: string; // {{count}}
    preparingZip_one: string; // {{count}}
    preparingZip_few: string;
    preparingZip_many: string;
    downloaded: string;
    batchTitle_one: string; // {{count}}, {{size}}
    batchTitle_few: string;
    batchTitle_many: string;
    batchDoneTitle: string;
    batchBody: string; // {{size}}
    partTitle: string; // {{n}}, {{total}}
    partFiles_one: string; // {{count}}, {{size}}
    partFiles_few: string;
    partFiles_many: string;
    statusWaiting: string;
    statusPreparing: string;
    statusFailed: string;
    batchDone: string;
    keepOpen: string;
    cancelDownload: string;
    retry: string;
    offline: string;
    notLoaded: string;
    footer: string;
    keysHint: string;
    play: string;
    pause: string;
    photoLabel: string; // {{n}}, {{total}}
    videoLabel: string; // {{n}}, {{total}}
    videoTile: string; // {{n}}, {{total}}
    photoTile: string; // {{n}}, {{total}}
    selectedSuffix: string;
    messageLabel: string; // {{name}}
    failedTitle: string;
    failedBody: string;
    reported: string;
    downloading: string;
    saved: string;
    reportBody: string;
    reportSending: string;
    reportThanksBody: string;
    closedHint: string;
    retryIn: string; // {{time}}
    filterLabel: string;
  };
  auth: {
    // Login page
    loginEyebrow: string;
    loginTitle: string;
    loginBody: string;
    loginMobileBody: string;
    needAccount: string;
    createHere: string;
    // Signup page
    signupPhotographerEyebrow: string;
    signupCoupleEyebrow: string;
    signupPhotographerTitle: string;
    signupCoupleTitle: string;
    signupPhotographerBody: string;
    signupCoupleBody: string;
    signupPhotographerMobile: string;
    signupCoupleMobile: string;
    alreadyHaveAccess: string;
    logIn: string;
    // Verify page
    verifyEyebrow: string;
    verifyPhotographerTitle: string;
    verifyCoupleTitle: string;
    verifyBody: string;
    verifyNote: string;
    verifyNoteCouple: string;
    wrongEmail: string;
    goBackSignup: string;
    // Forgot password page
    forgotEyebrow: string;
    forgotTitle: string;
    forgotBody: string;
    forgotRemembered: string;
    forgotBackLogin: string;
    // Reset password page
    resetEyebrow: string;
    resetTitle: string;
    resetBody: string;
    resetNeedLink: string;
    resetRequestAnother: string;
    // Form labels
    formWelcomeBack: string;
    formStartWorkspace: string;
    formStartCoupleEvent: string;
    formLoginTitle: string;
    formCreatePhotographerTitle: string;
    formCreateCoupleTitle: string;
    formYourName: string;
    formFullName: string;
    formNamePlaceholderCouple: string;
    formNamePlaceholderPhotographer: string;
    formEmail: string;
    formEmailPlaceholder: string;
    forgotForm: {
      eyebrow: string;
      title: string;
      submit: string;
      sending: string;
      sent: string;
      rateLimited: string;
    };
    formPassword: string;
    formPasswordPlaceholder: string;
    /** Shown under the password field, and when the server rejects a weak one. */
    formPasswordRule: string;
    formAuthUnavailable: string;
    formInvalidLogin: string;
    /** The set-new-password form, which used to be English on every locale. */
    resetForm: {
      eyebrow: string;
      title: string;
      newPassword: string;
      confirmPassword: string;
      confirmPlaceholder: string;
      submit: string;
      mismatch: string;
      sessionExpired: string;
      success: string;
      goToLogin: string;
    };
    /** Shown on the login page when an email confirmation link fails. */
    /** Arrived from a discount email: what happens after signing in / up. */
    offerLoginNotice: string;
    offerSignupNotice: string;
    /** The password field's show/hide button. */
    passwordShow: string;
    passwordHide: string;
    confirmLinkFailed: string;
    /** One line per rule, ticked off live under the password field. */
    passwordRules: { length: string; upper: string; lower: string; digit: string; symbol: string };
    formForgotPassword: string;
    formLoginBtn: string;
    formCreateAccountBtn: string;
    formCreateCoupleAccountBtn: string;
    formWorking: string;
  };
  dashboard: {
    // Original (kept for back-compat)
    title: string;
    eyebrow: string;
    newEvent: string;
    noEvents: string;
    noEventsBody: string;
    createFirstEvent: string;
    plan: string;
    activeEvents: string;
    liveStorage: string;
    usageTitle: string;
    // Header chrome
    header: {
      profile: string;
      signOut: string;
      admin: string;
      backToDashboard: string;
      backToEvents: string;
    };
    // Setup notice
    setupNotice: {
      title: string;
      body: string;
    };
    // Home page (event list)
    home: {
      title: string;
      eyebrow: string;
      newEvent: string;
      setupTitle: string;
      setupEyebrow: string;
      eventDeleted: string;
      storageUsed: string;
      remaining: string;
      events: string;
      slotsLeft: string;
      plan: string;
      planProDesc: string;
      planSoloDesc: string;
      managePlan: string;
      noEvents: string;
      noEventsBody: string;
      welcomeTitle: string;
      welcomeBody: string;
      welcomeSteps: string[];
      welcomeProfile: string;
      planTrial: string;
      planTrialDesc: string;
      trialActive: string;        // "Free trial — {{days}} {{unit}} remaining"; unit from daysWord()
      trialExpired: string;
      trialActiveBody: string;    // "{{used}} / {{limit}} photos used · …"
      trialExpiredBody: string;
      choosePlan: string;
    };
    // Event detail page
    // Warning before an expired gallery's files are deleted (src/lib/retention.ts)
    retention: {
      title: string;        // "Files will be deleted on {{date}}"
      urgentTitle: string;  // "{{days}} {{unit}} until your files are deleted"; unit from daysWord()
      coupleBody: string;
      trialBody: string;
      lapsedBody: string;
      openGallery: string;
    };
    event: {
      backToEvents: string;
      eventDate: string;
      expires: string;
      guestUploadsUntil: string;
      mediaFiles: string;
      guestUploads: string;
      storageUsed: string;
      downloads: string;
      guestUploadLink: string;
      /** What the guest link is for — it is the address inside the QR code. */
      guestUploadLinkBody: string;
      clientGalleryLink: string;
      /** When to send the client link — after the event, once photos are chosen. */
      clientGalleryLinkBody: string;
      privateGalleryLink: string;
      privateGalleryLinkBody: string;
      copyLink: string;
      linkCopied: string;
      /** The event's side menu and its three pages: overview, gallery, settings. */
      layout: {
        menuLabel: string;
        navOverview: string;
        navGallery: string;
        navSettings: string;
        navMessages: string;
        navStands: string;
        messagesTitle: string;
        messagesBody: string;
        messagesEmpty: string;
        messagesOff: string;
        messagesShownInGallery: string;
        messagesPrivate: string;
        messagesHidden: string;
        messagesAnonymous: string;
        messagesOpen: string;
        messagesSettingsLink: string;
        navQrCard: string;
        navPreview: string;
        eyebrow: string;
        eyebrowCouple: string;
        guestsTitle: string;
        guestsBody: string;
        guestLinkLabel: string;
        openGuestPage: string;
        afterTitle: string;
        afterBody: string;
        afterBodyCouple: string;
        galleryLinkLabel: string;
        manageGallery: string;
        pendingReview: string;
        reportedFiles: string;
        galleryTitle: string;
        galleryBody: string;
        galleryBodyCouple: string;
        addFilesTitle: string;
        addFilesBody: string;
        sectionsLabel: string;
        sectionsHint: string;
        filesLabel: string;
        previewBtn: string;
        historyTitle: string;
      };
      /** The editor for guest-facing wording (src/lib/custom-copy.ts). */
      copyEditor: {
        title: string;
        body: string;
        languageNote: string;
        groups: { gallery: string; locked: string; guests: string; closed: string };
        reset: string;
        save: string;
        saving: string;
        saved: string;
        failed: string;
        /** {{count}} */
        customCount: string;
        previewGallery: string;
        previewGuests: string;
        /** Label per field key in COPY_FIELDS; custom-copy.test.ts checks none is missing. */
        fields: Record<string, string>;
      };
      /** The cover frame on the event page: set, change or remove the cover right there. */
      cover: {
        emptyTitle: string;
        emptyBody: string;
        uploadBtn: string;
        /** {{count}} */
        chooseBtn: string;
        changeBtn: string;
        removeBtn: string;
        closeBtn: string;
        pickTitle: string;
        uploadNote: string;
        working: string;
        failed: string;
      };
      /** Overrides for the upload dropzone when the owner, not a guest, uploads. */
      ownerUpload: {
        chooseTitle: string;
        chooseTitleCouple: string;
        chooseSubtitle: string;
        chooseSubtitleCouple: string;
        selectPhotosBtn: string;
        reviewTitle: string;
        sendBtn: string;
        uploadingTitle: string;
        successTitle: string;
        successBody: string;
        successBodyCouple: string;
        successNext: string;
        uploadAnotherBtn: string;
        noAccountNeeded: string;
        viewUploads: string;
      };
      permanentLinksNote: string;
      openGuestPage: string;
      openGuestUploadPage: string;
      openClientGallery: string;
      openPrivateGallery: string;
      ownerUploadsUntil: string;
      eventExpired: string;
      eventExpiredCouple: string;
      coverImageHint: string;
      coverImageHintCouple: string;
      guestQrCode: string;
      qrSharingHint: string;
      uploadProTitle: string;
      uploadYourTitle: string;
      uploadProBody: string;
      uploadYourBody: string;
      savedNotice: string;
      // Danger zone
      dangerZone: string;
      dangerZoneBody: string;
      // Gallery sections
      sectionsTitle: string;
      sectionsTitleCouple: string;
      sectionsBody: string;
      sectionsBodyCouple: string;
      // Gallery manager
      managerTitle: string;
      managerTitleCouple: string;
      managerBody: string;
      managerBodyCouple: string;
      managerRecentLabel: string; // "Recent uploads · {{shown}} of {{total}}"
      managerShowAll: string;     // "Show all {{n}} files"
      managerShowFewer: string;
      activityShowToggle: string; // "Show / Hide"
      // Activity
      activityTitle: string;
      activityTitleCouple: string;
      activityBody: string;
      activityBodyCouple: string;
      activityEmpty: string;
      activityFallback: string;
      activityLabels: {
        media_hidden: string;
        media_unhidden: string;
        media_soft_deleted: string;
        media_restored: string;
        media_permanently_deleted: string;
        cover_set: string;
        cover_cleared: string;
      };
    };
    // Create event page
    create: {
      titlePhotographer: string;
      titleCouple: string;
      eyebrowPhotographer: string;
      eyebrowCouple: string;
      // Illustrated banner + the create-event form.
      bannerEyebrow: string;
      bannerTitle: string;
      bannerBody: string;
      step1: string;
      step2: string;
      step3: string;
      form: {
        headingPhotographer: string;
        headingCouple: string;
        introPhotographer: string;
        introCouple: string;
        couplePlanNote: string;
        couplePlanNoteSub: string;
        titleLabel: string;
        titlePlaceholderPhotographer: string;
        titlePlaceholderCouple: string;
        clientNameLabelPhotographer: string;
        clientNameLabelCouple: string;
        clientNamePlaceholderPhotographer: string;
        clientNamePlaceholderCouple: string;
        eventDateLabel: string;
        eventDateHintCouple: string;
        privateAccessTitle: string;
        privateAccessBody: string;
        expiresLabel: string;
        expiresHint: string;
        uploadPinLabel: string;
        uploadPinPlaceholder: string;
        uploadPinHint: string;
        galleryPinLabel: string;
        galleryPinPlaceholder: string;
        maxSizeLabel: string;
        allowGuestUpload: string;
        allowGuestVideo: string;
        requirePinUpload: string;
        requirePinGalleryPhotographer: string;
        requirePinGalleryCouple: string;
        submitPhotographer: string;
        submitCouple: string;
        submitting: string;
      };
      // One question per screen
      wizard: {
        stepOf: string; // {{n}} {{total}}
        next: string;
        back: string;
        skip: string;
        titleQuestionPhotographer: string;
        titleQuestionCouple: string;
        titleHelp: string;
        clientQuestionPhotographer: string;
        clientQuestionCouple: string;
        clientHelp: string;
        dateQuestion: string;
        dateHelpPhotographer: string;
        reviewTitle: string;
        reviewEmpty: string;
        change: string;
        settingsNote: string;
        titleRequired: string;
        dateRequired: string;
        durationQuestion: string;
        durationHelp: string;
        durationMonths: string;
        durationNone: string;
        durationLabel: string;
        windowsNote: string;
        errorEventLimit: string;
        errorDateRequired: string;
      };
    };
    // Event settings form
    settings: {
      heading: string;
      introPhotographer: string;
      introCouple: string;
      linksNote: string;
      planWindowNote: string; // {{uploadEnds}} {{accessEnds}}
      planWindowNoteSub: string;
      titleLabel: string;
      clientNameLabelPhotographer: string;
      clientNameLabelCouple: string;
      eventDateLabel: string;
      eventDateHintCouple: string;
      privateAccessTitle: string;
      privateAccessBody: string; // {{end}}
      privateAccessFallback: string;
      expiresLabel: string;
      expiresHintPhotographer: string;
      errorDateRequired: string;
      errorDateLocked: string;
      errorClosed: string;
      errorEventLimit: string;
      uploadPinLabel: string;
      galleryPinLabel: string;
      pinKeepPlaceholder: string;
      maxSizeLabel: string;
      galleryPinStatus: string;
      uploadPinStatus: string;
      statusSet: string;
      statusNotSet: string;
      allowGuestUpload: string;
      allowGuestVideo: string;
      allowVideoMessages: string;
      showVideoMessagesInGallery: string;
      requireUploadApproval: string;
      requireUploadApprovalHint: string;
      requirePinUpload: string;
      requirePinGalleryPhotographer: string;
      requirePinGalleryCouple: string;
      savedPhotographer: string;
      savedCouple: string;
      saving: string;
      save: string;
    };
    // Photographer profile form
    profileForm: {
      profileImage: string;
      imagePlaceholder: string;
      uploadNewImage: string;
      imageHint: string;
      changeImage: string;
      imagePending: string;
      revertImage: string;
      imageTooLarge: string;
      imageWrongType: string;
      nameLabel: string;
      cityLabel: string;
      phoneLabel: string;
      emailLabel: string;
      websiteLabel: string;
      instagramLabel: string;
      facebookLabel: string;
      bioLabel: string;
      bioPlaceholder: string;
      spotlightTitle: string;
      spotlightBody: string;
      consentSpotlight: string;
      showOnHomepage: string;
      publicEmail: string;
      languageTitle: string;
      languageHint: string;
      saving: string;
      save: string;
    };
    // Gallery sections manager
    sections: {
      addPlaceholder: string;
      adding: string;
      addButton: string;
      empty: string;
      saveName: string;
      deleteButton: string;
      deleteConfirm: string;
      newSection: string;
      cancel: string;
      /** {{name}} — label for the edit button of one section chip. */
      editLabel: string;
    };
    // Permanent delete
    lifecycle: {
      deleting: string;
      deletePermanently: string;
      deleteConfirm: string;
    };
    // Billing plan picker
    billingPlans: {
      soloFeatures: string[];
      proFeatures: string[];
      yearly: string;
      monthly: string;
      mostPopular: string;
      perMonth: string;
      billedYearly: string;
      billedMonthly: string;
      currentPlan: string;
      starting: string;
      switchTo: string; // {{name}}
      get: string; // {{name}}
      paymentsNote: string;
      paymentsUnavailable: string;
      networkError: string;
      genericError: string;
      switchUpgradeTitle: string;
      switchUpgradeBody: string;
      switchDowngradeTitle: string;
      switchDowngradeBody: string;
      switchConfirm: string;
      switchCancel: string;
      switchChanged: string;
      switchPending: string;
      switchScheduled: string;
      switchScheduledNoDate: string;
      switchUnchanged: string;
      cycleChange: string;
      switchFailed: string;
      pastDueSwitch: string;
      alreadySubscribed: string;
    };
    // MediaGrid owner-mode action labels
    mediaOwner: {
      hidden: string;
      deleted: string;
      deletedAutoPurge: string;
      sectionLabel: string;
      unsectioned: string;
      clearCover: string;
      setCover: string;
      unhide: string;
      hide: string;
      delete: string;
      restore: string;
      deletePermanently: string;
      deleteConfirm: string;
      permanentDeleteConfirm: string;
      emptyDeletedTitle: string;
      emptyDeletedBody: string;
      emptyAllTitle: string;
      emptyBodyPhotographer: string;
      emptyBodyCouple: string;
      emptyFilterTitle: string; // {{filter}}
      reported: string; // {{count}}
      reportReasonsLabel: string;
      reasonUnspecified: string;
      dismissReports: string;
    };
    // Profile page
    profile: {
      titlePhotographer: string;
      titleCouple: string;
      eyebrowPhotographer: string;
      eyebrowCouple: string;
      backToDashboard: string;
      accountDetails: string;
      publicProfileSettings: string;
      accountDetailsBody: string;
      publicProfileBody: string;
      savedNotice: string;
      /** Change password while signed in — needs no email, so it works before SMTP. */
      changePassword: {
        title: string;
        body: string;
        current: string;
        next: string;
        confirm: string;
        submit: string;
        success: string;
        wrongCurrent: string;
        samePassword: string;
        mismatch: string;
      };
    };
    /** The event list on the photographer dashboard. */
    eventList: {
      searchLabel: string;
      searchPlaceholder: string;
      count: string; // "{{shown}} / {{total}}"
      clearSearch: string;
      noMatchTitle: string;
      noMatchBody: string;
      noCover: string;
      privateEvent: string;
      eventDate: string;
      expires: string;
      notSet: string;
      statuses: { active: string; expired: string; draft: string; archived: string };
      delete: string;
      deleteConfirm: string; // "{{title}}"
      deleteYes: string;
      cancel: string;
      deleting: string;
      deleteFailed: string;
    };
    // QR poster picker
    /** The event's QR card page and the card editor. */
    qrCard: {
      page: {
        title: string;
        body: string;
        yourCard: string;
        draftNote: string;
        defaultNote: string;
        edit: string;
        downloadPdf: string;
        downloadPng: string;
        preparing: string;
        plainQr: string;
        plainQrBody: string;
        templatesTitle: string;
        templatesBody: string;
        replaceConfirm: string;
        replaceTitle: string;
        replaceCancel: string;
        replaceGo: string;
        failed: string;
        loading: string;
        standsTitle: string;
        standsBody: string;
        standsCta: string;
        standsBack: string;
        savedNote: string;
      };
      editor: {
        back: string;
        saveCard: string;
        saving: string;
        saved: string;
        saveFailed: string;
        saveTooBig: string;
        title: string;
        undo: string;
        redo: string;
        download: string;
        downloadPng: string;
        downloadPdf: string;
        preparing: string;
        loading: string;
        templates: string;
        text: string;
        image: string;
        shapes: string;
        done: string;
        rect: string;
        circle: string;
        line: string;
        color: string;
        customColor: string;
        font: string;
        size: string;
        align: string;
        alignLeft: string;
        alignCenter: string;
        alignRight: string;
        layer: string;
        forward: string;
        backward: string;
        center: string;
        duplicate: string;
        delete: string;
        editText: string;
        newText: string;
        bold: string;
        italic: string;
        resetTemplate: string;
        selectHint: string;
        desktopTip: string;
        exportFailed: string;
        selected: string;
        textType: string;
        imageType: string;
        shapeType: string;
        zoomIn: string;
        zoomOut: string;
        zoomFit: string;
      };
    };
    qrPicker: {
      plainDownload: string;
      plainPreparing: string;
      customize: string;
      customizeHint: string;
    };
    // Shown on the dashboard after returning from the payment provider
    paymentBanner: {
      activatedTitle: string;
      activatedBody: string;   // "{{plan}}"
      pendingTitle: string;
      pendingBody: string;
    };
    // Billing page
    billing: {
      title: string;
      eyebrow: string;
      backToDashboard: string;
      paymentReceived: string;
      currentPlan: string;
      planLabelAdmin: string;
      planLabelActive: string;       // "{{plan}} · active"
      planLabelAdminNote: string;    // "Admin · no limits"
      trialActiveLabel: string;      // "Free trial · {{days}} {{unit}} left"; unit from daysWord()
      trialExpired: string;
      freeTrial: string;
      trialPhotosUsed: string;       // "{{used}} / {{limit}} trial photos used"
      upgradeYourPlan: string;
      oneEvent: string;
      oneTime: string;
      oneEventFeatures: string[];
      buyOneEvent: string;           // "Buy One Event · {{price}}"
      checkoutOpening: string;
      checkoutSecure: string;
      checkoutEmailHint: string;     // "Use {{email}} at checkout…"
      checkoutError: string;
      onlineCheckoutSetup: string;
      checkoutComingSoon: string;
      checkoutTitle: string;         // heading of the embedded checkout dialog
      checkoutClose: string;
      checkoutFailed: string;        // back from 3D Secure etc. without a payment
      cancelSubscription: string;
      cancelTitle: string;
      cancelBody: string;
      cancelBodyNoDate: string;
      cancelConfirm: string;
      cancelKeep: string;
      resumeSubscription: string;
      cancelDone: string;
      resumeDone: string;
      cancelFailed: string;
      cancelWorking: string;
      updateCard: string;
      manageSubscription: string;
      manageHint: string;
      manageUnavailable: string;
      pastDueLabel: string;
      pastDueBody: string;
      renewsOn: string;
      cancelsOn: string;
      scheduledSwitch: string;
    };
  };
  coupleDashboard: {
    // Header
    title: string;
    eyebrow: string;
    manageEventBtn: string;
    // Event card
    eventLabel: string;
    // Status labels
    statusActive: string;
    statusExpired: string;
    statusDraft: string;
    // Quick links
    guestUploadsTitle: string;
    guestUploadsBody: string;
    guestUploadsLink: string;
    galleryTitle: string;
    galleryBody: string;
    galleryLink: string;
    uploadLinkTitle: string;
    uploadLinkBody: string;
    uploadLinkCta: string;
    // Full management panel
    fullManageTitle: string;
    fullManageBody: string;
    fullManageBtn: string;
    // Empty state
    welcomeTitle: string;
    welcomeEyebrow: string;
    emptyTitle: string;
    emptyBody: string;
    createEventBtn: string;
    // Steps
    steps: Array<{ title: string; body: string }>;
    // Trial banner
    trialActive: string;
    trialExpired: string;
    trialPhotosUsed: string;
    trialExpiredBody: string;
    trialChoosePlan: string;
  };
  pricing: {
    eyebrow: string;
    title: string;
    body: string;
    features: Array<{ title: string; body: string }>;
  };
  forPhotographers: {
    eyebrow: string;
    title: string;
    body: string;
    workflowEyebrow: string;
    workflowTitle: string;
    workflowBody: string;
    switchTitle: string;
    switchSubtitle: string;
    ctaPrimary: string;
    ctaSecondary: string;
    workflow: Array<{ title: string; body: string }>;
    replacesEyebrow: string;
    replaces: string[];
    benefitsEyebrow: string;
    pricingEyebrow: string;
    pricingTitle: string;
    pricingBody: string;
  };
  forCouples: {
    eyebrow: string;
    title: string;
    /** Second line of the headline, in accent italic. */
    titleAccent: string;
    body: string;
    ctaPrimary: string;
    ctaSecondary: string;
    benefitsEyebrow: string;
    highlightsEyebrow: string;
    highlightsTitle: string;
    howItWorksEyebrow: string;
    howItWorks: string[];
  };
  marketing: {
    photographerPlans: Array<{
      name: string;
      yearlyLabel: string;
      monthlyLabel: string;
      savingsLabel: string;      // "{{percent}}"
      yearlyTotalNote: string;   // "{{total}}"
      summary: string;
      ctaLabel: string;
      features: string[];
    }>;
    couplePlan: {
      name: string;
      priceLabel: string;
      summary: string;
      ctaLabel: string;
      trialCtaLabel: string;
      features: string[];
    };
    photographerBenefits: Array<{ title: string; body: string }>;
    coupleBenefits: Array<{ title: string; body: string }>;
    faqs: Array<{ question: string; answer: string }>;
    testimonials: Array<{ quote: string; author: string; role: string }>;
    photographerSwitchReasons: string[];
    couplePlanHighlights: string[];
    trustBadges: Array<{ label: string; sub: string }>;
  };
  /**
   * Standalone content pages: one per event type, plus how-it-works, FAQ and
   * an honest explanation of how private a gallery actually is.
   *
   * These exist to be found in search. Each says something different and true
   * about the product; none is a keyword swap of another, and there are no
   * city variants — that is doorway-page territory and Google treats it as
   * such.
   */
  content: {
    breadcrumbHome: string;
    eventTypesLabel: string;
    /** Shared closing call to action on every content page. */
    ctaTitle: string;
    ctaBody: string;
    ctaPrimary: string;
    ctaSecondary: string;
    /** Each becomes /dogadjaji/{slug} in both languages. */
    eventTypes: Array<{
      slug: string;
      name: string;
      seoTitle: string;
      seoDescription: string;
      heroTitle: string;
      heroBody: string;
      sections: Array<{ title: string; body: string }>;
      checklistTitle: string;
      checklist: string[];
    }>;
    howItWorks: {
      seoTitle: string;
      seoDescription: string;
      title: string;
      body: string;
      steps: Array<{ n: string; title: string; body: string }>;
      note: string;
    };
    faq: {
      seoTitle: string;
      seoDescription: string;
      title: string;
      body: string;
      groups: Array<{
        heading: string;
        items: Array<{ question: string; answer: string }>;
      }>;
    };
    privacy: {
      seoTitle: string;
      seoDescription: string;
      title: string;
      body: string;
      sections: Array<{ title: string; body: string }>;
      legalNote: string;
      legalLink: string;
    };
  };
  /** Page titles and descriptions as they appear in search results. */
  seo: {
    home: { title: string; description: string };
    pricing: { title: string; description: string };
    forPhotographers: { title: string; description: string };
    forCouples: { title: string; description: string };
    getStarted: { title: string; description: string };
    privacy: { title: string; description: string };
    terms: { title: string; description: string };
  };
  pricingUi: {
    monthlyBilling: string;
    yearlyBilling: string;
    save20: string;           // "{{percent}}"
    mostPopular: string;
    includes: string;
    oneTimePlan: string;
    oneTimePerfect: string;
    trialNote: string;
    photographerGroup: string;
    photographerGroupNote: string;
    oneTimeGroup: string;
    oneTimeGroupNote: string;
  };
  /** The lead offer: /popust, its unsubscribe page and the code on the billing page. */
  leadOffer: {
    seoTitle: string;
    seoDescription: string;
    title: string; // {{off}}
    lead: string; // {{price}} {{full}} {{days}}
    points: string[];
    emailLabel: string;
    emailPlaceholder: string;
    consent: string;
    submit: string;
    submitting: string;
    note: string;
    privacyLink: string;
    successTitle: string;
    successBody: string; // {{email}}
    existingBody: string; // {{email}}
    errorEmail: string;
    errorConsent: string;
    errorRate: string;
    errorGeneric: string;
    closedTitle: string;
    closedBody: string;
    closedCta: string;
    photoAlt: string;
    unsubTitle: string;
    unsubBody: string;
    unsubButton: string;
    unsubDone: string;
    unsubInvalid: string;
    codeLabel: string;
    codePlaceholder: string;
    codeApply: string;
    codeApplied: string; // {{code}} {{price}} {{full}} {{date}}
    /** One-event dashboard, when a discount is waiting. */
    dashboardNotice: string;
    dashboardCta: string;
    codeRemove: string;
    codeInvalid: string;
    codeExpired: string;
    codeRedeemed: string;
    codeUnavailable: string;
  };
  shop: {
    title: string;
    body: string;
    perPiece: string;
    printSize: string; // {{size}}
    withYourCard: string;
    photoOf: string; // {{n}} {{total}}
    previousPhoto: string;
    nextPhoto: string;
    errorCard: string;
    teaserBody: string;
    teaserCta: string;
    teaserPickEvent: string;
    photographerTitle: string;
    photographerBody: string;
    photographerCta: string;
    photographerPickEvent: string;
    continue: string;
    back: string;
    deliveryTitle: string;
    shipName: string;
    shipPhone: string;
    shipAddress: string;
    shipCity: string;
    shipPostal: string;
    payTitle: string;
    payCod: string;
    payCodHint: string;
    payCard: string;
    payCardHint: string;
    pieces: string;
    delivery: string;
    toPay: string;
    orderCod: string;
    orderCard: string;
    errorDelivery: string;
    errorPayment: string;
    orderedCod: string;
    paidThanks: string;
    /** Choosing between the editor's card and the customer's own design (e.g. from Canva). */
    ownCard: {
      title: string;
      fromEditor: string;
      fromUpload: string;
      upload: string;
      change: string;
      hint: string;
      qrReminder: string;
      reading: string;
      errorType: string;
      errorRead: string;
      usingUpload: string;
    };
    viewProduct: string;
    closeProduct: string;
    /** The stand in 3D, second in the product gallery. */
    model3d: string;
    model3dHint: string;
    model3dThumb: string;
    payStatusPending: string;
    payStatusPaid: string;
    payStatusCod: string;
    payStatusRefunded: string;
    inStock: string; // {{count}}
    quantity: string;
    note: string;
    notePlaceholder: string;
    order: string;
    ordering: string;
    total: string; // {{total}}
    ordered: string;
    errorQuantity: string;
    errorStock: string;
    errorUnavailable: string;
    errorFailed: string;
    myOrders: string;
    statusNew: string;
    statusConfirmed: string;
    statusDelivered: string;
    statusCancelled: string;
    adminEmpty: string;
    adminAdd: string;
  };
  partnerOffers: {
    label: string;
    cta: string;
    codeLabel: string;
    validUntil: string; // {{date}}
    previous: string;
    next: string;
    pause: string;
    play: string;
    slideOf: string; // {{n}} {{total}}
  };
  cookieConsent: {
    label: string;
    text: string;
    accept: string;
    decline: string;
    privacyLink: string;
    settings: string;
  };
  testimonialsUi: {
    sectionEyebrow: string;
    sectionTitle: string;
    badge: string;
  };
  photographerPlaceholder: string;
  getStarted: {
    eyebrow: string;
    title: string;
    body: string;
    photographerLabel: string;
    photographerTitle: string;
    photographerBody: string;
    photographerPlan: string;
    photographerCta: string;
    eventLabel: string;
    eventTitle: string;
    eventBody: string;
    eventPlan: string;
    eventCta: string;
    alreadyHaveAccount: string;
    logIn: string;
  };
  videoMessage: {
    title: string;
    body: string;
    recordBtn: string;
    retakeBtn: string;
    nameLabel: string;
    namePlaceholder: string;
    nameRequired: string;
    tooLong: string; // {{seconds}}
    notVideo: string;
    sendBtn: string;
    sending: string; // {{progress}}
    sentTitle: string;
    sentBody: string;
    failed: string;
    startBtn: string;
    stopBtn: string;
    cancelBtn: string;
    secondsLeft: string; // {{seconds}}
    cameraError: string;
    fallbackBtn: string;
    alreadySentTitle: string;
    alreadySentBody: string;
  };
  uploadDropzone: {
    // Step indicator
    stepChoose: string;
    stepReview: string;
    stepSend: string;
    // Choose phase
    chooseTitle: string;
    chooseSubtitle: string;
    namePlaceholder: string;
    emailPlaceholder: string;
    pinPlaceholder: string;
    nameLabel: string;
    emailLabel: string;
    pinLabel: string;
    selectPhotosBtn: string;
    orClickSelect: string;
    // Review phase
    reviewTitle: string;
    sendBtn: string;
    addMoreBtn: string;
    retryBtn: string;
    // Uploading phase
    uploadingTitle: string;
    // Success phase
    successTitle: string;
    successBody: string;
    uploadAnotherBtn: string;
    // Validation errors
    errFilesRequired: string;
    errVideoNotAllowed: string;
    errPinRequired: string;
    // Everything below used to be hard-coded English in the component.
    optional: string;
    required: string;
    noAccountNeeded: string;
    /** {{count}} */
    selectedCount: string;
    /** {{size}} */
    totalSize: string;
    clearAll: string;
    removeFile: string;
    /** {{count}} */
    retryFailed: string;
    keepPageOpen: string;
    /** {{done}} of {{total}} */
    progress: string;
    tryAgain: string;
    duplicatesSkipped: string;
    sendAnyway: string;
    sentTitle: string;
    sentPendingNote: string;
    sentPublicNote: string;
    successNextPublic: string;
    statuses: {
      queued: string;
      requesting: string;
      uploading: string;
      /** The phone lost its connection; the file resumes when it is back. */
      waiting: string;
      /** A failed attempt is being sent again automatically. */
      retrying: string;
      confirming: string;
      done: string;
      error: string;
    };
    partialBody: string;
    /** What happens next, shown under the success message. */
    successNext: string;
    errNetwork: string;
    errStart: string;
    errUpload: string;
    /** Keyed by the `code` the upload-session routes return next to `error`. */
    apiErrors: {
      EVENT_NOT_FOUND: string;
      EVENT_ARCHIVED: string;
      EVENT_EXPIRED: string;
      UPLOADS_CLOSED: string;
      UPLOADS_DISABLED: string;
      RATE_LIMITED: string;
      WRONG_PIN: string;
      HOST_PLAN_ENDED: string;
      HOST_TRIAL_ENDED: string;
      HOST_TRIAL_LIMIT: string;
      HOST_STORAGE_FULL: string;
      OWNER_ARCHIVED: string;
      OWNER_EXPIRED: string;
      OWNER_WINDOW_CLOSED: string;
      TRIAL_ENDED: string;
      TRIAL_LIMIT: string;
      TRIAL_BATCH_TOO_LARGE: string;
      HOST_TRIAL_BATCH_TOO_LARGE: string;
      MESSAGES_DISABLED: string;
      MESSAGE_INVALID: string;
      NAME_REQUIRED: string;
      STORAGE_FULL: string;
    };
  };
}

// ─── Loader ───────────────────────────────────────────────────────────────────

import { dict as enDict } from "./en";
import { dict as bsDict } from "./bs";

export function getDictionary(locale: Locale): Dict {
  return locale === "bs" ? bsDict : enDict;
}

/**
 * URL path prefix for the given locale. The default locale (`en`) maps to ""
 * so routes stay at `/dashboard/...`; other locales prefix as `/{locale}`.
 * Use as `${localePrefix(locale)}/dashboard/profile`.
 */
export function localePrefix(locale: Locale): string {
  return locale === defaultLocale ? "" : `/${locale}`;
}

/** Tiny helper — call as t(dict.someKey, { name: "Amina" }) to replace {{name}} */
/**
 * "day" / "days" in the reader's language. Bosnian is not English with an
 * "s": 1 dan, 2 dana, 5 dana, 11 dana, 21 dan. Appending "s" made the trial
 * banner read "još 7 dans".
 */
export function daysWord(count: number, locale: Locale): string {
  if (locale === "bs") {
    const n = Math.abs(Math.trunc(count));
    return n % 10 === 1 && n % 100 !== 11 ? "dan" : "dana";
  }
  return count === 1 ? "day" : "days";
}

export function t(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return Object.entries(vars).reduce(
    (acc, [k, v]) => acc.replaceAll(`{{${k}}}`, String(v)),
    template,
  );
}
