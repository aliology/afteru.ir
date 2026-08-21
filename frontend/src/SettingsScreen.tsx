import { FormEvent, useEffect, useState } from "react";
import type {
  MigrationOkResponse,
  MigrationSettingsBootstrapResponse,
  MigrationSettingsAdminDeleteUserResponse,
  MigrationSettingsChatCleanupStatus,
  MigrationSettingsCleanupOldMessagesResponse,
  MigrationSettingsDeleteAccountResponse,
  MigrationSettingsGlobalVideoUploadsResponse,
  MigrationSettingsFrontendModeResponse,
  MigrationSettingsProfileResponse,
  MigrationSettingsSwitchAccountResponse,
  MigrationSettingsStorageModeResponse,
  MigrationSettingsUserDirectoryItem,
  MigrationSettingsUserDirectoryResponse,
  MigrationSettingsVideoUploadAllowlistEntry,
  MigrationSettingsVideoUploadAllowlistResponse
} from "@afteru/shared";
import { migrationApiRoutes } from "@afteru/shared";
import { SiteNotice } from "./preview/SiteNotice";

function settingsRoute(path: string) {
  return `${window.location.origin}${path}`;
}

function loadLegacyCryptoScript() {
  if (window.ChatCrypto) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>('script[data-afteru-legacy-crypto="true"]');
    if (existingScript) {
      existingScript.addEventListener("load", () => resolve(), { once: true });
      existingScript.addEventListener("error", () => reject(new Error("ماژول رمزنگاری بارگذاری نشد.")), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = "/legacy-assets/crypto.js";
    script.async = true;
    script.dataset.afteruLegacyCrypto = "true";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("ماژول رمزنگاری بارگذاری نشد."));
    document.head.appendChild(script);
  });
}

function publishCryptoGlobals(settings: MigrationSettingsBootstrapResponse) {
  window.CSRF_TOKEN = settings.csrfToken;
  window.MY_EMAIL = settings.email;
  window.CHAT_CRYPTO_AUTO_INIT = false;
  window.CURRENT_USER_CRYPTO = settings.currentUserCrypto;
  window.AfteruLegacyPreviewRuntime = {
    apiUrl: migrationApiRoutes.accountAction,
    csrfToken: settings.csrfToken,
    currentUserCrypto: settings.currentUserCrypto,
    myEmail: settings.email,
    transport: {
      accountApiUrl: migrationApiRoutes.accountAction,
      callActionUrl: "",
      pushAckUrl: "",
      pushPollUrl: "",
      pushPublicKeyUrl: "",
      pushSubscribeUrl: "",
      pushTestUrl: "",
      recentIncomingCallsUrl: "",
      recentMessageNotificationsUrl: ""
    }
  };
}

function formatUnixDateTime(timestamp: number) {
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return "";
  }

  return new Intl.DateTimeFormat("fa-IR", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(timestamp * 1000));
}

function formatAccountDeleteRemaining(remainingBreakdown: {
  directChats: number;
  groups: number;
  profile: number;
  sessions: number;
  sideFiles: number;
  userRecord: number;
}) {
  const parts = [
    remainingBreakdown.directChats > 0 ? `${remainingBreakdown.directChats} گفتگوی مستقیم` : "",
    remainingBreakdown.groups > 0 ? "گروه‌ها" : "",
    remainingBreakdown.sideFiles > 0 ? "فایل‌های جانبی" : "",
    remainingBreakdown.profile > 0 ? "عکس پروفایل" : "",
    remainingBreakdown.sessions > 0 ? "نشست‌ها" : "",
    remainingBreakdown.userRecord > 0 ? "رکورد کاربر" : ""
  ].filter(Boolean);

  return parts.length > 0 ? parts.join("، ") : "موردی باقی نمانده است";
}

async function fetchSettingsJson<T>(url: string, init?: RequestInit): Promise<T> {
  const hasJsonBody = !!init?.body && !(init.body instanceof FormData);
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    credentials: "include",
    headers: {
      ...(init?.headers || {}),
      ...(hasJsonBody ? { "content-type": "application/json" } : {})
    }
  });
  const payload = await response.json().catch(() => null) as { error?: string } | null;
  if (!response.ok) {
    throw new Error(String(payload?.error || "درخواست انجام نشد."));
  }
  return payload as T;
}

export function SettingsScreen() {
  const [settings, setSettings] = useState<MigrationSettingsBootstrapResponse | null>(null);
  const [name, setName] = useState("");
  const [profileImageFile, setProfileImageFile] = useState<File | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [globalVideoUploadsEnabled, setGlobalVideoUploadsEnabled] = useState(false);
  const [frontendMode, setFrontendMode] = useState<"react" | "php">("react");
  const [storageMode, setStorageMode] = useState("json");
  const [storageModeLabel, setStorageModeLabel] = useState("JSON");
  const [cleanupStatus, setCleanupStatus] = useState<MigrationSettingsChatCleanupStatus | null>(null);
  const [allowlistEntries, setAllowlistEntries] = useState<MigrationSettingsVideoUploadAllowlistEntry[]>([]);
  const [allowlistPage, setAllowlistPage] = useState(1);
  const [allowlistTotalPages, setAllowlistTotalPages] = useState(1);
  const [allowlistEmail, setAllowlistEmail] = useState("");
  const [allowlistNote, setAllowlistNote] = useState("");
  const [directoryUsers, setDirectoryUsers] = useState<MigrationSettingsUserDirectoryItem[]>([]);
  const [directoryPage, setDirectoryPage] = useState(1);
  const [directoryTotalPages, setDirectoryTotalPages] = useState(1);
  const [directoryQuery, setDirectoryQuery] = useState("");
  const [activeDirectoryQuery, setActiveDirectoryQuery] = useState("");
  const [notificationStatus, setNotificationStatus] = useState("در حال بررسی وضعیت اعلان مرورگر...");
  const [notificationStatusIsSuccess, setNotificationStatusIsSuccess] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState("default");
  const [notificationEnabled, setNotificationEnabled] = useState(true);
  const [notificationSoundEnabled, setNotificationSoundEnabled] = useState(() => window.localStorage.getItem("notif_pref_sound") === "1");
  const [notificationVibrateEnabled, setNotificationVibrateEnabled] = useState(() => window.localStorage.getItem("notif_pref_vibrate") === "1");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingUserEmail, setDeletingUserEmail] = useState("");

  useEffect(() => {
    let isDisposed = false;
    fetchSettingsJson<MigrationSettingsBootstrapResponse>(settingsRoute(migrationApiRoutes.settingsBootstrap))
      .then((payload) => {
        if (isDisposed) {
          return;
        }
        setSettings(payload);
        setName(payload.name);
        setGlobalVideoUploadsEnabled(payload.globalVideoUploadsEnabled);
        setFrontendMode(payload.productionFrontendMode);
        setStorageMode(payload.currentUserStorageMode);
        setStorageModeLabel(payload.currentUserStorageModeLabel);
        setCleanupStatus(payload.chatCleanupStatus);
        publishCryptoGlobals(payload);
        refreshNotificationUi(payload);
        if (payload.canManageVideoUploads) {
          void loadVideoUploadAllowlist(1);
        }
        if (payload.canViewUserDirectory) {
          void loadUserDirectory("", 1);
        }
      })
      .catch(() => {
        if (!isDisposed) {
          window.location.assign("/");
        }
      })
      .finally(() => {
        if (!isDisposed) {
          setIsLoading(false);
        }
      });
    return () => {
      isDisposed = true;
    };
  }, []);

  async function loadVideoUploadAllowlist(page: number) {
    const url = new URL(settingsRoute(migrationApiRoutes.settingsVideoUploadAllowlist));
    url.searchParams.set("page", String(Math.max(1, page)));
    const payload = await fetchSettingsJson<MigrationSettingsVideoUploadAllowlistResponse>(url.toString());
    setAllowlistEntries(payload.entries);
    setAllowlistPage(payload.pagination.page);
    setAllowlistTotalPages(payload.pagination.total_pages);
  }

  async function loadUserDirectory(query: string, page: number) {
    const normalizedQuery = query.trim().toLowerCase();
    const url = new URL(settingsRoute(migrationApiRoutes.settingsUserDirectory));
    url.searchParams.set("q", normalizedQuery);
    url.searchParams.set("page", String(Math.max(1, page)));
    const payload = await fetchSettingsJson<MigrationSettingsUserDirectoryResponse>(url.toString());
    setDirectoryUsers(payload.users);
    setDirectoryPage(payload.pagination.page);
    setDirectoryTotalPages(payload.pagination.total_pages);
    setActiveDirectoryQuery(payload.pagination.query);
  }

  function submitUserDirectorySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadUserDirectory(directoryQuery, 1);
  }

  async function deleteDirectoryUser(email: string) {
    if (!settings) {
      return;
    }
    const targetEmail = email.trim().toLowerCase();
    if (targetEmail === "" || targetEmail === settings.email.toLowerCase()) {
      return;
    }
    if (!window.confirm("آیا حذف کامل این حساب و همه داده‌های مرتبط با آن را تأیید می‌کنید؟")) {
      return;
    }

    setNotice("");
    setError("");
    setDeletingUserEmail(targetEmail);
    try {
      let payload: MigrationSettingsAdminDeleteUserResponse | null = null;
      do {
        payload = await fetchSettingsJson<MigrationSettingsAdminDeleteUserResponse>(
          settingsRoute(migrationApiRoutes.settingsAdminDeleteUser),
          {
            body: JSON.stringify({
              csrf_token: settings.csrfToken,
              target_email: targetEmail
            }),
            method: "POST"
          }
        );
        if (!payload.completed) {
          setNotice(`بخشی از حذف حساب انجام شد. موارد باقی‌مانده: ${formatAccountDeleteRemaining(payload.remainingBreakdown)}`);
        }
      } while (payload && !payload.completed && payload.remaining > 0);

      setNotice("حساب کاربر و همه داده‌های مرتبط با آن حذف شد.");
      await loadUserDirectory(activeDirectoryQuery, directoryPage);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "حذف کاربر انجام نشد.");
    } finally {
      setDeletingUserEmail("");
    }
  }

  function notificationTransport(currentSettings = settings) {
    if (!currentSettings) {
      return null;
    }

    return {
      apiUrl: "api",
      backendApiUrl: window.location.origin,
      backendKind: "api" as const,
      csrfToken: currentSettings.csrfToken
    };
  }

  function setBrowserNotificationStatus(message: string, isSuccess: boolean) {
    setNotificationStatus(message);
    setNotificationStatusIsSuccess(isSuccess);
  }

  function isIOSDevice() {
    return /iPad|iPhone|iPod/u.test(navigator.userAgent)
      || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function isStandaloneMode() {
    return (window.navigator as Navigator & { standalone?: boolean }).standalone === true
      || window.matchMedia("(display-mode: standalone)").matches;
  }

  function refreshNotificationUi(currentSettings = settings) {
    const currentPermission = window.SiteNotifications?.permission?.() || "unsupported";
    const isEnabled = window.SiteNotifications?.notificationsEnabled?.() !== false;
    setNotificationPermission(currentPermission);
    setNotificationEnabled(isEnabled);

    if (!window.SiteNotifications || !window.SiteNotifications.isSupported?.()) {
      if (isIOSDevice() && !isStandaloneMode()) {
        setBrowserNotificationStatus("برای فعال‌سازی اعلان در iOS، سایت را از Safari به صفحه اصلی اضافه کنید، سپس اپ را از آنجا باز کنید.", false);
      } else {
        setBrowserNotificationStatus("مرورگر شما از اعلان پشتیبانی نمی‌کند.", false);
      }
      try {
        window.AfteruAndroid?.configureBackgroundNotifications?.(window.location.origin, false);
      } catch {
      }
      return;
    }

    try {
      window.AfteruAndroid?.configureBackgroundNotifications?.(window.location.origin, currentPermission === "granted" && isEnabled);
    } catch {
    }

    if (currentPermission === "granted") {
      if (!isEnabled) {
        setBrowserNotificationStatus("اعلان مرورگر از داخل برنامه غیرفعال است.", false);
        return;
      }
      const transport = notificationTransport(currentSettings);
      if (transport && typeof window.SiteNotifications.ensurePushSubscription === "function") {
        window.SiteNotifications.ensurePushSubscription(transport).catch(() => undefined);
      }
      setBrowserNotificationStatus("اعلان مرورگر فعال است.", true);
      return;
    }

    if (currentPermission === "denied") {
      setBrowserNotificationStatus("اعلان هنوز فعال نیست. روی دکمه فعال‌سازی بزنید تا تنظیمات اعلان باز شود یا دوباره درخواست شود.", false);
      return;
    }

    setBrowserNotificationStatus("اعلان هنوز فعال نشده است. روی دکمه فعال‌سازی بزنید تا مرورگر یا برنامه از شما اجازه بگیرد.", false);
  }

  async function enableBrowserNotifications() {
    if (!settings) {
      return;
    }

    if (!window.SiteNotifications || !window.SiteNotifications.isSupported?.()) {
      refreshNotificationUi(settings);
      return;
    }

    setBrowserNotificationStatus("در حال درخواست مجوز اعلان...", false);
    try {
      const beforePermission = window.SiteNotifications.permission();
      if (beforePermission === "granted") {
        const transport = notificationTransport(settings);
        if (transport && window.SiteNotifications.notificationsEnabled?.() === false) {
          await window.SiteNotifications.enableNotifications?.(transport);
        }
        await window.SiteNotifications.ensureServiceWorkerRegistration?.();
        refreshNotificationUi(settings);
        return;
      }

      if (beforePermission === "denied") {
        const openedSettings = window.SiteNotifications.openPermissionSettings?.() === true;
        setBrowserNotificationStatus(
          openedSettings
            ? "تنظیمات اعلان باز شد. لطفاً اعلان‌های این برنامه را فعال کنید و به همین صفحه برگردید."
            : "مجوز اعلان قبلاً مسدود شده است. آن را از تنظیمات مرورگر یا برنامه فعال کنید.",
          false
        );
        setNotificationPermission(window.SiteNotifications.permission());
        return;
      }

      const grantedPermission = await window.SiteNotifications.requestPermission?.();
      if (grantedPermission === "granted") {
        await window.SiteNotifications.ensureServiceWorkerRegistration?.();
        refreshNotificationUi(settings);
        return;
      }

      const currentPermission = window.SiteNotifications.permission();
      const openedSettings = currentPermission === "denied" && window.SiteNotifications.openPermissionSettings?.() === true;
      setNotificationPermission(currentPermission);
      if (openedSettings) {
        setBrowserNotificationStatus("تنظیمات اعلان باز شد. لطفاً اعلان‌های این برنامه را فعال کنید و به همین صفحه برگردید.", false);
        return;
      }
      setBrowserNotificationStatus(
        currentPermission === "denied"
          ? "مرورگر یا برنامه اجازه اعلان را مسدود کرده است. باید اعلان‌های این سایت یا برنامه را از تنظیمات فعال کنید."
          : "درخواست مجوز اعلان ارسال شد. اگر پنجره مجوز باز نشد، مرورگر آن را نمایش نداد یا قبلاً مسدود کرده است.",
        false
      );
    } catch {
      refreshNotificationUi(settings);
    }
  }

  async function toggleBrowserNotifications() {
    if (!settings || !window.SiteNotifications) return;
    if (notificationPermission === "granted" && notificationEnabled) {
      const transport = notificationTransport(settings);
      if (transport) {
        setBrowserNotificationStatus("در حال غیرفعال‌سازی اعلان...", false);
        await window.SiteNotifications.disableNotifications?.(transport);
      }
      refreshNotificationUi(settings);
      return;
    }
    await enableBrowserNotifications();
  }

  async function sendBrowserTestNotification() {
    if (!settings || !window.SiteNotifications || window.SiteNotifications.permission() !== "granted") {
      refreshNotificationUi(settings);
      return;
    }

    const transport = notificationTransport(settings);
    const supportsRemotePush = window.SiteNotifications.supportsRemotePush?.() === true;
    if (transport && typeof window.SiteNotifications.sendTestPush === "function") {
      const pushed = await window.SiteNotifications.sendTestPush(transport).catch(() => false);
      if (pushed) {
        setBrowserNotificationStatus("اعلان آزمایشی به سرویس اعلان ارسال شد. برای تست واقعی، برنامه را ببندید یا به پس‌زمینه ببرید.", true);
        return;
      }

      if (supportsRemotePush) {
        setBrowserNotificationStatus("ارسال اعلان واقعی انجام نشد. برای نتیجه دقیق، برنامه نصب‌شده را یک بار باز کنید و دوباره امتحان کنید.", false);
        return;
      }
    }

    const shown = await window.SiteNotifications.showNotification("اعلان آزمایشی", {
      body: "اعلان مرورگر برای این حساب فعال است.",
      icon: "/icon.png",
      url: window.location.href
    });
    setBrowserNotificationStatus(shown ? "اعلان آزمایشی ارسال شد." : "ارسال اعلان آزمایشی انجام نشد. احتمالاً مرورگر یا WebView آن را پشتیبانی نمی‌کند.", shown);
  }

  function playNotificationChime() {
    try {
      const AudioContextConstructor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextConstructor) {
        return;
      }
      const audioContext = new AudioContextConstructor();
      [[880, 0], [1174.66, 0.13], [1760, 0.26]].forEach(([frequency, delay]) => {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        const startTime = audioContext.currentTime + delay;
        gain.gain.setValueAtTime(0, startTime);
        gain.gain.linearRampToValueAtTime(0.32, startTime + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.42);
        oscillator.start(startTime);
        oscillator.stop(startTime + 0.42);
      });
    } catch {
    }
  }

  function updateNotificationSoundPreference(enabled: boolean) {
    setNotificationSoundEnabled(enabled);
    window.localStorage.setItem("notif_pref_sound", enabled ? "1" : "0");
  }

  function updateNotificationVibratePreference(enabled: boolean) {
    setNotificationVibrateEnabled(enabled);
    window.localStorage.setItem("notif_pref_vibrate", enabled ? "1" : "0");
  }

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings) {
      return;
    }
    setIsSubmitting(true);
    setNotice("");
    setError("");
    try {
      const formData = new FormData();
      formData.set("csrf_token", settings.csrfToken);
      formData.set("name", name);
      if (profileImageFile) {
        formData.set("profile_picture", profileImageFile);
      }

      const payload = await fetchSettingsJson<MigrationSettingsProfileResponse>(settingsRoute(migrationApiRoutes.settingsProfile), {
        body: formData,
        method: "POST"
      });
      setSettings({
        ...settings,
        avatarInitial: payload.avatarInitial,
        avatarUrl: payload.avatarUrl,
        displayName: payload.displayName,
        name: payload.name
      });
      setName(payload.name);
      setProfileImageFile(null);
      setNotice("پروفایل با موفقیت بروزرسانی شد.");
    } catch (profileError) {
      setError(profileError instanceof Error ? profileError.message : "بروزرسانی پروفایل انجام نشد.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings) {
      return;
    }
    setIsSubmitting(true);
    setNotice("");
    setError("");
    try {
      let privateKeyBox: unknown = undefined;
      let currentAuthHash = "";
      if (settings.hasPrivateKeyBox) {
        publishCryptoGlobals(settings);
        await loadLegacyCryptoScript();
        if (!window.ChatCrypto?.preparePrivateKeyBoxForPassword || !window.ChatCrypto.deriveAccountAuthHash) {
          throw new Error("ماژول رمزنگاری برای تغییر رمز عبور آماده نیست.");
        }
        privateKeyBox = await window.ChatCrypto.preparePrivateKeyBoxForPassword(newPassword, currentPassword);
        window.ChatCrypto.savePrivateKeyBoxLocally?.(settings.email, privateKeyBox);
        currentAuthHash = await window.ChatCrypto.deriveAccountAuthHash(currentPassword, settings.email);
      }

      await fetchSettingsJson<MigrationOkResponse>(settingsRoute(migrationApiRoutes.settingsPassword), {
        body: JSON.stringify({
          confirm_password: confirmPassword,
          csrf_token: settings.csrfToken,
          current_auth_hash: currentAuthHash,
          current_password: currentPassword,
          new_password: newPassword,
          private_key_box: privateKeyBox
        }),
        method: "POST"
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setNotice("رمز عبور با موفقیت بروزرسانی شد.");
    } catch (passwordError) {
      setError(passwordError instanceof Error ? passwordError.message : "بروزرسانی رمز عبور انجام نشد.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function submitDeleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings || !window.confirm("حساب کاربری و داده‌های مرتبط با آن حذف می‌شود. آیا مطمئن هستید؟")) {
      return;
    }
    setIsSubmitting(true);
    setNotice("");
    setError("");
    try {
      let payload: MigrationSettingsDeleteAccountResponse | null = null;
      do {
        payload = await fetchSettingsJson<MigrationSettingsDeleteAccountResponse>(
          settingsRoute(migrationApiRoutes.settingsDeleteAccount),
          {
            body: JSON.stringify({
              confirm: "yes",
              csrf_token: settings.csrfToken,
              password: deletePassword
            }),
            method: "POST"
          }
        );
        if (!payload.completed) {
          setNotice(`بخشی از حذف حساب انجام شد. موارد باقی‌مانده: ${formatAccountDeleteRemaining(payload.remainingBreakdown)}`);
        }
      } while (payload && !payload.completed && payload.remaining > 0);

      window.location.assign(payload.redirectUrl || "/");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "حذف حساب انجام نشد.");
      setIsSubmitting(false);
    }
  }

  async function toggleGlobalVideoUploads() {
    if (!settings) {
      return;
    }
    setIsSubmitting(true);
    setNotice("");
    setError("");
    try {
      const payload = await fetchSettingsJson<MigrationSettingsGlobalVideoUploadsResponse>(
        settingsRoute(migrationApiRoutes.settingsGlobalVideoUploads),
        {
          body: JSON.stringify({
            csrf_token: settings.csrfToken,
            enabled: !globalVideoUploadsEnabled
          }),
          method: "POST"
        }
      );
      setGlobalVideoUploadsEnabled(payload.enabled);
      setNotice(payload.enabled ? "آپلود ویدیو برای همه کاربران فعال شد." : "آپلود ویدیو برای همه کاربران غیرفعال شد.");
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : "تغییر وضعیت آپلود ویدیو انجام نشد.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function updateStorageMode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings) {
      return;
    }
    setIsSubmitting(true);
    setNotice("");
    setError("");
    try {
      const payload = await fetchSettingsJson<MigrationSettingsStorageModeResponse>(
        settingsRoute(migrationApiRoutes.settingsStorageMode),
        {
          body: JSON.stringify({
            csrf_token: settings.csrfToken,
            user_storage_mode: storageMode
          }),
          method: "POST"
        }
      );
      setStorageMode(payload.mode);
      setStorageModeLabel(payload.label);
      setNotice(`حالت ذخیره‌سازی کاربران به ${payload.label} تغییر کرد.`);
    } catch (storageError) {
      setError(storageError instanceof Error ? storageError.message : "تغییر حالت ذخیره‌سازی انجام نشد.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function updateFrontendMode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings) {
      return;
    }
    setIsSubmitting(true);
    setNotice("");
    setError("");
    try {
      const payload = await fetchSettingsJson<MigrationSettingsFrontendModeResponse>(
        settingsRoute(migrationApiRoutes.settingsFrontendMode),
        {
          body: JSON.stringify({
            csrf_token: settings.csrfToken,
            frontend_mode: frontendMode
          }),
          method: "POST"
        }
      );
      window.location.assign(payload.redirectUrl || "/settings");
    } catch (modeError) {
      setError(modeError instanceof Error ? modeError.message : "تغییر نسخه اصلی سایت انجام نشد.");
      setIsSubmitting(false);
    }
  }

  async function cleanupOldMessages() {
    if (!settings) {
      return;
    }
    setIsSubmitting(true);
    setNotice("");
    setError("");
    try {
      const payload = await fetchSettingsJson<MigrationSettingsCleanupOldMessagesResponse>(
        settingsRoute(migrationApiRoutes.settingsCleanupOldMessages),
        {
          body: JSON.stringify({
            csrf_token: settings.csrfToken
          }),
          method: "POST"
        }
      );
      setCleanupStatus(payload.status);
      if (payload.result.completed) {
        setNotice(`پاکسازی پیام‌های قدیمی کامل شد. ${payload.result.messages_removed} پیام حذف شد.`);
      } else if (payload.result.ran) {
        setNotice(`یک دسته پاکسازی انجام شد. ${payload.result.processed_this_batch || 0} فایل بررسی شد و ${payload.result.remaining_files} فایل باقی ماند.`);
      } else {
        setNotice("در حال حاضر نیازی به اجرای دسته جدید پاکسازی نبود.");
      }
    } catch (cleanupError) {
      setError(cleanupError instanceof Error ? cleanupError.message : "پاکسازی پیام‌های قدیمی انجام نشد.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function switchAdminAccount() {
    if (!settings?.csrfToken) {
      return;
    }

    setError("");
    setNotice("");
    setIsSubmitting(true);
    try {
      const payload = await fetchSettingsJson<MigrationSettingsSwitchAccountResponse>(
        settingsRoute(migrationApiRoutes.settingsSwitchAccount),
        {
          body: JSON.stringify({
            csrf_token: settings.csrfToken
          }),
          method: "POST"
        }
      );
      window.CSRF_TOKEN = payload.csrfToken;
      window.MY_EMAIL = payload.email;
      window.location.assign(payload.redirectUrl || "/settings");
    } catch (switchError) {
      setError(switchError instanceof Error ? switchError.message : "جابه‌جایی سریع حساب انجام نشد.");
      setIsSubmitting(false);
    }
  }

  async function submitAllowlistEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings) {
      return;
    }
    setIsSubmitting(true);
    setNotice("");
    setError("");
    try {
      await fetchSettingsJson<MigrationOkResponse>(settingsRoute(migrationApiRoutes.settingsVideoUploadAllowlistAction), {
        body: JSON.stringify({
          action: "add",
          csrf_token: settings.csrfToken,
          email: allowlistEmail,
          note: allowlistNote
        }),
        method: "POST"
      });
      setAllowlistEmail("");
      setAllowlistNote("");
      await loadVideoUploadAllowlist(1);
      setNotice("ایمیل با موفقیت به فهرست مجاز ویدیو اضافه شد.");
    } catch (allowlistError) {
      setError(allowlistError instanceof Error ? allowlistError.message : "بروزرسانی فهرست مجاز انجام نشد.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function updateAllowlistEntry(action: "remove" | "update_note", email: string, note = "") {
    if (!settings) {
      return;
    }
    setIsSubmitting(true);
    setNotice("");
    setError("");
    try {
      await fetchSettingsJson<MigrationOkResponse>(settingsRoute(migrationApiRoutes.settingsVideoUploadAllowlistAction), {
        body: JSON.stringify({
          action,
          csrf_token: settings.csrfToken,
          email,
          note
        }),
        method: "POST"
      });
      await loadVideoUploadAllowlist(allowlistPage);
      setNotice(action === "remove" ? "ایمیل از فهرست مجاز ویدیو حذف شد." : "یادداشت بروزرسانی شد.");
    } catch (allowlistError) {
      setError(allowlistError instanceof Error ? allowlistError.message : "بروزرسانی فهرست مجاز انجام نشد.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading) {
    return (
      <main className="migrationAuthShell">
        <div className="migrationInlineLoader" aria-live="polite">
          <div className="app-page-loader-spinner" aria-hidden="true"></div>
          <div className="app-page-loader-text">در حال بارگذاری تنظیمات...</div>
        </div>
      </main>
    );
  }

  if (!settings) {
    return null;
  }

  return (
    <main className="migrationSettingsShell">
      <header className="migrationSettingsTopBar">
        <a href={settings.recentUrl} className="top-link">← بازگشت</a>
        <span>تنظیمات حساب</span>
        <SiteNotice notice={settings.siteNotice} />
      </header>
      <section className="migrationSettingsPanel">
        <div className="migrationSettingsIdentity">
          <span className={`app-avatar app-avatar-large${settings.avatarUrl ? "" : " app-avatar-placeholder"}`} aria-hidden="true">
            {settings.avatarUrl ? (
              <img src={settings.avatarUrl} alt="" className="app-avatar-image" />
            ) : (
              settings.avatarInitial
            )}
          </span>
          <div>
            <h1>{settings.displayName}</h1>
            <p>{settings.email}</p>
          </div>
        </div>

        {notice ? <div className="migrationSettingsMessage is-success">{notice}</div> : null}
        {error ? <div className="migrationSettingsMessage is-error">{error}</div> : null}

        <form className="migrationSettingsForm" onSubmit={submitProfile}>
          <h2>پروفایل</h2>
          <label htmlFor="settings-name">نام نمایشی</label>
          <input id="settings-name" type="text" value={name} onChange={(event) => setName(event.target.value)} />
          <label htmlFor="settings-profile-picture">عکس پروفایل</label>
          <input
            id="settings-profile-picture"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(event) => setProfileImageFile(event.target.files?.[0] || null)}
          />
          <button type="submit" className="migrationHomePrimaryButton" disabled={isSubmitting}>ذخیره پروفایل</button>
        </form>

        <section className="migrationSettingsForm">
          <h2>اعلان مرورگر</h2>
          <div className={`migrationSettingsMessage ${notificationStatusIsSuccess ? "is-success" : "is-error"}`}>
            {notificationStatus}
          </div>
          <div className="migrationSettingsNotificationActions">
            <button
              type="button"
              className="migrationHomePrimaryButton"
              disabled={notificationPermission === "unsupported"}
              onClick={() => void toggleBrowserNotifications()}
            >
              {notificationPermission === "granted" && notificationEnabled ? "غیرفعال‌سازی اعلان مرورگر" : "فعال‌سازی اعلان مرورگر"}
            </button>
            <button
              type="button"
              className="migrationHomePrimaryButton"
              disabled={notificationPermission !== "granted" || !notificationEnabled}
              onClick={() => void sendBrowserTestNotification()}
            >
              ارسال اعلان آزمایشی
            </button>
          </div>
          {notificationPermission === "granted" && notificationEnabled ? (
            <div className="migrationSettingsNotificationPrefs">
              <label>
                <input
                  type="checkbox"
                  checked={notificationSoundEnabled}
                  onChange={(event) => updateNotificationSoundPreference(event.target.checked)}
                />
                <span>صدای اعلان</span>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={notificationVibrateEnabled}
                  onChange={(event) => updateNotificationVibratePreference(event.target.checked)}
                />
                <span>لرزش هنگام اعلان</span>
              </label>
              <button type="button" className="migrationSettingsSecondaryButton" onClick={playNotificationChime}>پخش صدای نمونه</button>
            </div>
          ) : null}
        </section>

        {settings.canManageVideoUploads ? (
          <section className="migrationSettingsForm">
            <h2>مدیریت آپلود ویدیو</h2>
            <button type="button" className="migrationHomePrimaryButton" disabled={isSubmitting} onClick={() => void toggleGlobalVideoUploads()}>
              {globalVideoUploadsEnabled ? "خاموش کردن ویدیو برای همه کاربران" : "روشن کردن ویدیو برای همه کاربران"}
            </button>
            <form className="migrationSettingsInlineForm" onSubmit={submitAllowlistEntry}>
              <input type="email" value={allowlistEmail} onChange={(event) => setAllowlistEmail(event.target.value)} placeholder="name@example.com" dir="ltr" required />
              <input type="text" value={allowlistNote} onChange={(event) => setAllowlistNote(event.target.value)} placeholder="یادداشت" />
              <button type="submit" className="migrationHomePrimaryButton" disabled={isSubmitting}>افزودن</button>
            </form>
            <div className="migrationSettingsAllowlist">
              {allowlistEntries.length === 0 ? (
                <div className="migrationSettingsNote">در حال حاضر ایمیلی در فهرست مجاز ویدیو وجود ندارد.</div>
              ) : allowlistEntries.map((entry) => (
                <div className="migrationSettingsAllowlistItem" key={entry.email}>
                  <span>
                    <strong>{entry.email}</strong>
                    {entry.note ? <small>{entry.note}</small> : null}
                  </span>
                  <span className="migrationSettingsAllowlistActions">
                    <button
                      type="button"
                      onClick={() => {
                        const nextNote = window.prompt("یادداشت این ایمیل را وارد یا ویرایش کنید:", entry.note);
                        if (nextNote !== null) {
                          void updateAllowlistEntry("update_note", entry.email, nextNote);
                        }
                      }}
                    >
                      یادداشت
                    </button>
                    <button type="button" onClick={() => void updateAllowlistEntry("remove", entry.email)}>حذف</button>
                  </span>
                </div>
              ))}
            </div>
            {allowlistTotalPages > 1 ? (
              <div className="migrationSettingsPagination">
                <button type="button" disabled={allowlistPage <= 1} onClick={() => void loadVideoUploadAllowlist(allowlistPage - 1)}>قبلی</button>
                <span>{allowlistPage} / {allowlistTotalPages}</span>
                <button type="button" disabled={allowlistPage >= allowlistTotalPages} onClick={() => void loadVideoUploadAllowlist(allowlistPage + 1)}>بعدی</button>
              </div>
            ) : null}
          </section>
        ) : null}

        {settings.canViewWebsiteStats || settings.canViewUserDirectory ? (
          <section className="migrationSettingsForm">
            <h2>پنل ادمین</h2>
            {settings.canViewWebsiteStats ? (
              <div className="migrationSettingsStatsGrid">
                <div className="migrationSettingsStat">
                  <span>Application Users</span>
                  <strong>{settings.displayWebsiteUserCount}</strong>
                </div>
                <div className="migrationSettingsStat">
                  <span>Hash Rate</span>
                  <strong>{settings.websiteUserCount}</strong>
                </div>
              </div>
            ) : null}

            {settings.canSwitchAccount && settings.switchTargetEmail ? (
              <button type="button" className="migrationHomePrimaryButton" disabled={isSubmitting} onClick={() => void switchAdminAccount()}>
                ورود سریع به {settings.switchTargetEmail}
              </button>
            ) : null}

            {settings.canManageFrontendMode ? (
              <form className="migrationSettingsFrontendMode" onSubmit={updateFrontendMode}>
                <div className="migrationSettingsNote">
                  نسخه انتخاب‌شده برای همه کاربران: <strong>{frontendMode === "react" ? "React / TypeScript" : "PHP قدیمی"}</strong>
                </div>
                <div className="migrationSettingsRadioGroup" role="radiogroup" aria-label="نسخه اصلی سایت">
                  <label>
                    <input
                      type="radio"
                      name="frontend_mode"
                      value="react"
                      checked={frontendMode === "react"}
                      onChange={() => setFrontendMode("react")}
                    />
                    <span>React / TypeScript</span>
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="frontend_mode"
                      value="php"
                      checked={frontendMode === "php"}
                      onChange={() => setFrontendMode("php")}
                    />
                    <span>PHP قدیمی (پشتیبان)</span>
                  </label>
                </div>
                <button type="submit" className="migrationHomePrimaryButton" disabled={isSubmitting}>
                  اعمال نسخه انتخاب‌شده
                </button>
              </form>
            ) : null}

            {settings.canManageStorage ? (
              <div className="migrationSettingsAdminOps">
                <form className="migrationSettingsStorageForm" onSubmit={updateStorageMode}>
                  <div className="migrationSettingsNote">
                    حالت فعلی ذخیره‌سازی کاربران: <strong>{storageModeLabel}</strong>
                  </div>
                  <select value={storageMode} onChange={(event) => setStorageMode(event.target.value)}>
                    <option value="json">JSON</option>
                    <option value="db">MariaDB</option>
                    <option value="hybrid">Hybrid</option>
                  </select>
                  <button type="submit" className="migrationHomePrimaryButton" disabled={isSubmitting}>ذخیره حالت ذخیره‌سازی کاربران</button>
                </form>

                <div className="migrationSettingsCleanupBox">
                  <div className="migrationSettingsNote">
                    پاکسازی پیام‌های قدیمی به‌صورت دسته‌ای اجرا می‌شود تا درخواست سنگین نشود.
                  </div>
                  {cleanupStatus?.is_running ? (
                    <div className="migrationSettingsCleanupStatus">
                      <span>در حال اجرا</span>
                      <strong>{cleanupStatus.processed_files} / {cleanupStatus.total_files}</strong>
                      <small>{cleanupStatus.remaining_files} فایل باقی مانده، {cleanupStatus.messages_removed} پیام حذف شده</small>
                    </div>
                  ) : cleanupStatus?.last_run ? (
                    <div className="migrationSettingsCleanupStatus">
                      <span>آخرین اجرای کامل</span>
                      <strong>{formatUnixDateTime(cleanupStatus.last_run)}</strong>
                      <small>
                        {Math.max(0, Number(cleanupStatus.last_summary.messages_removed || 0))} پیام حذف شد،
                        {" "}{Math.max(0, Number(cleanupStatus.last_summary.threads_changed || 0))} گفتگو تغییر کرد
                      </small>
                    </div>
                  ) : null}
                  {cleanupStatus?.cutoff ? (
                    <div className="migrationSettingsSubtle">مبنای حذف: {formatUnixDateTime(cleanupStatus.cutoff)}</div>
                  ) : null}
                  <button type="button" className="migrationHomePrimaryButton" disabled={isSubmitting} onClick={() => void cleanupOldMessages()}>
                    {cleanupStatus?.is_running ? "ادامه پاکسازی پیام‌های قدیمی" : "پاکسازی پیام‌های قدیمی"}
                  </button>
                </div>
              </div>
            ) : null}

            {settings.canViewUserDirectory ? (
              <div className="migrationSettingsDirectory">
                <form className="migrationSettingsSearchForm" onSubmit={submitUserDirectorySearch}>
                  <input
                    type="search"
                    value={directoryQuery}
                    onChange={(event) => setDirectoryQuery(event.target.value)}
                    placeholder="جستجوی ایمیل"
                    dir="ltr"
                    spellCheck={false}
                  />
                  <button type="submit" className="migrationHomePrimaryButton">جستجو</button>
                </form>
                <div className="migrationSettingsUserList">
                  {directoryUsers.length === 0 ? (
                    <div className="migrationSettingsNote">
                      {activeDirectoryQuery ? "کاربری با این ایمیل پیدا نشد." : "کاربری برای نمایش وجود ندارد."}
                    </div>
                  ) : directoryUsers.map((user) => (
                    <div className="migrationSettingsUserItem" key={user.email}>
                      <span className={`app-avatar${user.avatarUrl ? "" : " app-avatar-placeholder"}`} aria-hidden="true">
                        {user.avatarUrl ? <img src={user.avatarUrl} alt="" className="app-avatar-image" /> : user.avatarInitial}
                      </span>
                      <span>
                        <strong>{user.email}</strong>
                        <small>{user.name || "بدون نام"}</small>
                      </span>
                      {user.email.toLowerCase() !== settings.email.toLowerCase() ? (
                        <button
                          type="button"
                          className="migrationSettingsUserDeleteButton"
                          aria-label="حذف کاربر"
                          title="حذف کاربر"
                          disabled={deletingUserEmail === user.email.toLowerCase()}
                          onClick={() => void deleteDirectoryUser(user.email)}
                        >
                          -
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
                {directoryTotalPages > 1 ? (
                  <div className="migrationSettingsPagination">
                    <button type="button" disabled={directoryPage <= 1} onClick={() => void loadUserDirectory(activeDirectoryQuery, directoryPage - 1)}>قبلی</button>
                    <span>{directoryPage} / {directoryTotalPages}</span>
                    <button type="button" disabled={directoryPage >= directoryTotalPages} onClick={() => void loadUserDirectory(activeDirectoryQuery, directoryPage + 1)}>بعدی</button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : null}

        <form className="migrationSettingsForm" onSubmit={submitPassword}>
          <h2>تغییر رمز عبور</h2>
          <label htmlFor="settings-current-password">رمز عبور فعلی</label>
          <input id="settings-current-password" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" required />
          <label htmlFor="settings-new-password">رمز عبور جدید</label>
          <input id="settings-new-password" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" required />
          <label htmlFor="settings-confirm-password">تکرار رمز عبور جدید</label>
          <input id="settings-confirm-password" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" required />
          {settings.hasPrivateKeyBox ? (
            <div className="migrationSettingsNote">کلید خصوصی گفتگوها پیش از ذخیره رمز جدید در همین مرورگر دوباره رمز می‌شود.</div>
          ) : null}
          <button type="submit" className="migrationHomePrimaryButton" disabled={isSubmitting}>ذخیره رمز عبور جدید</button>
        </form>

        <form className="migrationSettingsForm" onSubmit={submitDeleteAccount}>
          <h2>حذف حساب</h2>
          <p className="migrationSettingsNote">با حذف حساب، گفتگوهای خصوصی، پیام‌های شما در گروه‌ها، عضویت گروه‌ها و داده‌های جانبی پاک می‌شود.</p>
          <label htmlFor="settings-delete-password">رمز عبور فعلی</label>
          <input id="settings-delete-password" type="password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} autoComplete="current-password" required />
          <button type="submit" className="migrationSettingsDangerButton" disabled={isSubmitting}>حذف کامل حساب</button>
        </form>
      </section>
    </main>
  );
}
