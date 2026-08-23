import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import argon2 from "argon2";
import bcrypt from "bcryptjs";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function responseCookies(response) {
  const value = response.headers["set-cookie"];
  return (Array.isArray(value) ? value : value ? [value] : [])
    .flatMap((header) => String(header).split(/,(?=[^;,]+=)/u));
}

function cookieHeader(cookies) {
  return cookies.map((cookie) => cookie.split(";", 1)[0]).join("; ");
}

function multipartBody(fields, file) {
  const boundary = `afteru-behavior-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const chunks = [];
  for (const [name, value] of Object.entries(fields)) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`, "utf8"));
  }
  chunks.push(Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="${file.fieldName}"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`,
    "utf8"
  ));
  chunks.push(file.content);
  chunks.push(Buffer.from(`\r\n--${boundary}--\r\n`, "utf8"));
  return {
    contentType: `multipart/form-data; boundary=${boundary}`,
    payload: Buffer.concat(chunks)
  };
}

const storageRoot = await mkdtemp(resolve(tmpdir(), "afteru-migration-behavior-"));
for (const directory of ["cache", "messages", "push-queue", "recent", "sessions", "voices"]) {
  await mkdir(resolve(storageRoot, directory), { recursive: true });
}

const existingEmail = "existing@example.com";
const argonEmail = "argon@example.com";
const memberEmail = "member@example.com";
const adminEmail = "admin@afteru.ir";
await writeFile(resolve(storageRoot, "users.json"), JSON.stringify([
  {
    email: existingEmail,
    name: "Existing",
    password: await bcrypt.hash("correct-password", 10)
  },
  {
    email: argonEmail,
    name: "Argon",
    password: await argon2.hash("argon-password", { type: argon2.argon2id })
  },
  {
    email: memberEmail,
    name: "Member",
    password: await bcrypt.hash("member-password", 10)
  },
  {
    email: adminEmail,
    name: "Admin",
    password: await bcrypt.hash("admin-password", 10)
  }
]), "utf8");
await writeFile(resolve(storageRoot, "groups.json"), "[]", "utf8");
await writeFile(resolve(storageRoot, "site-flags.json"), JSON.stringify({ global_video_upload_enabled: true }), "utf8");
await writeFile(resolve(storageRoot, "server_fallback.key"), "behavior-test-key", "utf8");
const ffmpegStub = resolve(storageRoot, "ffmpeg-stub");
await writeFile(ffmpegStub, "#!/bin/sh\nexit 0\n", { encoding: "utf8", mode: 0o755 });

process.env.AFTERU_MAINTENANCE_DISABLED = "1";
process.env.AFTERU_PUBLIC_ORIGIN = "https://afteru.invalid";
process.env.AFTERU_REQUIRE_READY_ON_START = "1";
process.env.AFTERU_SECURE_COOKIES = "never";
process.env.AFTERU_TRUST_PROXY = "1";
process.env.AFTERU_USER_STORAGE_MODE = "json";
process.env.AFTERU_WRITER_INSTANCES = "1";
process.env.CHAT_STORAGE_DIR = storageRoot;
process.env.AFTERU_LEGACY_STORAGE_DIR = storageRoot;
process.env.CHAT_FFMPEG_BIN = ffmpegStub;
process.env.NODE_ENV = "production";

const { createApp } = await import("../backend/dist/app.js");
const app = createApp();

try {
  const shell = await app.inject({ method: "GET", url: "/" });
  assert(shell.statusCode === 200, "React shell must return 200");
  assert(shell.headers["content-security-policy"]?.includes("default-src 'self'"), "CSP header is missing");
  assert(shell.headers["x-frame-options"] === "DENY", "frame protection must match production");

  const readiness = await app.inject({ method: "GET", url: "/ready" });
  assert(readiness.statusCode === 200, `fixture readiness failed with ${readiness.statusCode}`);
  assert(!readiness.body.includes(storageRoot), "public readiness response leaked its storage path");

  const anonymousSession = await app.inject({ method: "GET", url: "/api/migration/auth/session" });
  assert(anonymousSession.statusCode === 200, "anonymous auth session must return 200");
  const anonymousPayload = anonymousSession.json();
  const anonymousCookies = responseCookies(anonymousSession);
  assert(anonymousPayload.authenticated === false, "anonymous session must not be authenticated");
  assert(typeof anonymousPayload.csrfToken === "string" && anonymousPayload.csrfToken.length === 64, "anonymous CSRF token must be persisted");
  assert(anonymousCookies.some((cookie) => cookie.startsWith("PHPSESSID=")), "anonymous session cookie is missing");
  const anonymousCookieHeader = cookieHeader(anonymousCookies);

  const rejectedLogin = await app.inject({
    method: "POST",
    url: "/api/migration/auth/submit",
    headers: { cookie: anonymousCookieHeader },
    payload: { authMode: "login", email: existingEmail, password: "correct-password", csrfToken: "wrong" }
  });
  assert(rejectedLogin.statusCode === 403 && rejectedLogin.json().error === "CSRF", "login must reject an invalid CSRF token");

  const login = await app.inject({
    method: "POST",
    url: "/api/migration/auth/submit",
    headers: { cookie: anonymousCookieHeader },
    payload: {
      authMode: "login",
      csrfToken: anonymousPayload.csrfToken,
      email: existingEmail,
      password: "correct-password",
      stayLoggedIn: true
    }
  });
  assert(login.statusCode === 200, `valid login failed with ${login.statusCode}`);
  const loginPayload = login.json();
  const loginCookies = responseCookies(login);
  const authenticatedCookieHeader = cookieHeader(loginCookies);
  assert(loginCookies.some((cookie) => cookie.startsWith("PHPSESSID=")), "authenticated session cookie is missing");
  assert(loginCookies.some((cookie) => cookie.startsWith("afteru_remember=")), "persistent login cookie is missing");

  const recentBootstrap = await app.inject({
    method: "GET",
    url: "/api/migration/bootstrap/recent",
    headers: { cookie: authenticatedCookieHeader }
  });
  const recentBootstrapPayload = recentBootstrap.json();
  assert(recentBootstrap.statusCode === 200 && recentBootstrapPayload.ok === true, "recent bootstrap failed");
  assert(recentBootstrapPayload.pageTitle === "صفحه اصلی", "recent page title must match production");
  assert(recentBootstrapPayload.siteNotice?.primaryText?.startsWith("این پلتفرم از اولین روز"), "site notice primary text is missing");
  assert(recentBootstrapPayload.siteNotice?.items?.length === 3, "site notice must retain the three production items");
  assert(recentBootstrapPayload.siteNotice.items[0].includes("در ۳ مرحله رمزنگاری می‌شوند"), "site notice security text was shortened");

  const argonSession = await app.inject({ method: "GET", url: "/api/migration/auth/session" });
  const argonLogin = await app.inject({
    method: "POST",
    url: "/api/migration/auth/submit",
    headers: { cookie: cookieHeader(responseCookies(argonSession)) },
    payload: {
      authMode: "login",
      csrfToken: argonSession.json().csrfToken,
      email: argonEmail,
      password: "argon-password"
    }
  });
  assert(argonLogin.statusCode === 200, "PHP-compatible Argon2id login failed");
  const argonLoginPayload = argonLogin.json();
  const argonCookieHeader = cookieHeader(responseCookies(argonLogin));

  const memberSession = await app.inject({ method: "GET", url: "/api/migration/auth/session" });
  const memberLogin = await app.inject({
    method: "POST",
    url: "/api/migration/auth/submit",
    headers: { cookie: cookieHeader(responseCookies(memberSession)) },
    payload: {
      authMode: "login",
      csrfToken: memberSession.json().csrfToken,
      email: memberEmail,
      password: "member-password"
    }
  });
  assert(memberLogin.statusCode === 200, "group member login failed");
  const memberLoginPayload = memberLogin.json();
  const memberCookieHeader = cookieHeader(responseCookies(memberLogin));

  const adminSession = await app.inject({ method: "GET", url: "/api/migration/auth/session" });
  const adminLogin = await app.inject({
    method: "POST",
    url: "/api/migration/auth/submit",
    headers: { cookie: cookieHeader(responseCookies(adminSession)) },
    payload: {
      authMode: "login",
      csrfToken: adminSession.json().csrfToken,
      email: adminEmail,
      password: "admin-password"
    }
  });
  assert(adminLogin.statusCode === 200, "settings administrator login failed");
  const adminLoginPayload = adminLogin.json();
  const adminCookieHeader = cookieHeader(responseCookies(adminLogin));

  const directCid = Buffer.from([existingEmail, argonEmail].sort().join("|"), "utf8").toString("base64");
  const searchUser = await app.inject({
    method: "POST",
    url: "/api/migration/home/search",
    headers: { cookie: authenticatedCookieHeader },
    payload: { csrf_token: loginPayload.csrfToken, search: argonEmail }
  });
  assert(searchUser.statusCode === 200 && searchUser.json().chatUrl.includes(encodeURIComponent(directCid)), "user search did not resolve the direct chat");

  const legacySearch = await app.inject({
    method: "GET",
    url: `/api.php?action=search&q=${encodeURIComponent(argonEmail)}`,
    headers: { cookie: authenticatedCookieHeader }
  });
  assert(legacySearch.statusCode === 200 && legacySearch.json()[0] === argonEmail, "legacy API user search compatibility failed");

  const pushPublicKey = await app.inject({ method: "GET", url: "/api/migration/notification/push-public-key" });
  assert(pushPublicKey.statusCode === 200 && pushPublicKey.json().publicKey, "push public key initialization failed");
  const endpoint = "https://push.example.test/subscription/one";
  const endpointHash = createHash("sha256").update(endpoint).digest("hex");
  const pushSubscription = JSON.stringify({
    endpoint,
    expirationTime: null,
    keys: { auth: "dGVzdC1hdXRo", p256dh: "dGVzdC1wMjU2ZGg" }
  });
  const subscribed = await app.inject({
    method: "POST",
    url: "/api/migration/notification/push-subscribe",
    headers: { cookie: argonCookieHeader },
    payload: {
      action: "push_subscribe",
      csrf_token: argonLoginPayload.csrfToken,
      subscription: pushSubscription
    }
  });
  assert(subscribed.statusCode === 200, "notification subscription failed");

  const sentDirect = await app.inject({
    method: "POST",
    url: "/api/migration/chat/send",
    headers: { cookie: authenticatedCookieHeader },
    payload: { csrf_token: loginPayload.csrfToken, cid: directCid, msg: "Direct behavior message" }
  });
  assert(sentDirect.statusCode === 200 && sentDirect.json().message?.id, "direct message send failed");
  const directMessageId = sentDirect.json().message.id;

  const queuedNotification = JSON.parse(await readFile(resolve(storageRoot, "push-queue", `${endpointHash}.json`), "utf8"));
  const queuedNotificationId = queuedNotification.events?.[0]?.id;
  assert(typeof queuedNotificationId === "string", "direct message notification was not queued");
  const acknowledgedNotification = await app.inject({
    method: "POST",
    url: "/api/migration/notification/push-ack",
    payload: { endpoint_hash: endpointHash, event_ids: [queuedNotificationId] }
  });
  assert(acknowledgedNotification.statusCode === 200 && acknowledgedNotification.json().removed === 1, "notification acknowledgement failed");

  const testedNotification = await app.inject({
    method: "POST",
    url: "/api/migration/notification/push-test",
    headers: { cookie: argonCookieHeader },
    payload: { action: "push_test_notification", csrf_token: argonLoginPayload.csrfToken }
  });
  assert(testedNotification.statusCode === 200, "test notification enqueue failed");
  const polledNotifications = await app.inject({
    method: "GET",
    url: `/api/migration/notification/push-poll?endpoint_hash=${endpointHash}`
  });
  assert(polledNotifications.statusCode === 200 && polledNotifications.json().events.some((event) => event.type === "test"), "notification polling failed");

  const fetchedDirect = await app.inject({
    method: "GET",
    url: `/api/migration/chat/fetch?cid=${encodeURIComponent(directCid)}&last=0&limit=50`,
    headers: { cookie: argonCookieHeader }
  });
  assert(fetchedDirect.statusCode === 200, "direct message fetch failed");
  assert(fetchedDirect.json().messages.some((message) => message.id === directMessageId && message.text === "Direct behavior message"), "recipient could not read the direct message");

  const reactedDirect = await app.inject({
    method: "POST",
    url: "/api/migration/chat/react-message",
    headers: { cookie: argonCookieHeader },
    payload: { csrf_token: argonLoginPayload.csrfToken, cid: directCid, message_id: directMessageId, emoji: "👍" }
  });
  assert(reactedDirect.statusCode === 200 && reactedDirect.json().message?.ownReaction === "👍", "direct message reaction failed");

  const editedDirect = await app.inject({
    method: "POST",
    url: "/api/migration/chat/edit-own-message",
    headers: { cookie: authenticatedCookieHeader },
    payload: { csrf_token: loginPayload.csrfToken, cid: directCid, message_id: directMessageId, msg: "Edited behavior message" }
  });
  assert(editedDirect.statusCode === 200, "direct message edit failed");

  const concurrentSends = await Promise.all(["Concurrent A", "Concurrent B"].map((msg) => app.inject({
    method: "POST",
    url: "/api/migration/chat/send",
    headers: { cookie: authenticatedCookieHeader },
    payload: { csrf_token: loginPayload.csrfToken, cid: directCid, msg }
  })));
  assert(concurrentSends.every((response) => response.statusCode === 200), "concurrent direct sends failed");
  const fetchedAfterConcurrentSends = await app.inject({
    method: "GET",
    url: `/api/migration/chat/fetch?cid=${encodeURIComponent(directCid)}&last=0&limit=50`,
    headers: { cookie: argonCookieHeader }
  });
  const directTexts = fetchedAfterConcurrentSends.json().messages.map((message) => message.text);
  assert(directTexts.includes("Edited behavior message"), "edited message was not persisted");
  assert(directTexts.includes("Concurrent A") && directTexts.includes("Concurrent B"), "a concurrent direct message was lost");

  const attachmentFixtures = [
    { content: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01]), contentType: "image/png", fieldName: "image", filename: "fixture.png", urlField: "imageUrl" },
    { content: Buffer.from("video-fixture", "latin1"), contentType: "video/mp4", fieldName: "video", filename: "fixture.mp4", urlField: "videoUrl" },
    { content: Buffer.from("%PDF-1.4\nfixture", "latin1"), contentType: "application/pdf", fieldName: "pdf", filename: "fixture.pdf", urlField: "pdfUrl" },
    { content: Buffer.from("ID3fixture", "latin1"), contentType: "audio/mpeg", fieldName: "audio", filename: "fixture.mp3", urlField: "audioUrl" },
    { content: Buffer.from("voice-fixture", "latin1"), contentType: "audio/webm", fieldName: "voice", filename: "fixture.webm", urlField: "voiceUrl", voiceDuration: "1000" }
  ];
  for (const fixture of attachmentFixtures) {
    const multipart = multipartBody({
      csrf_token: loginPayload.csrfToken,
      cid: directCid,
      ...(fixture.voiceDuration ? { voice_duration_ms: fixture.voiceDuration } : {})
    }, fixture);
    const uploaded = await app.inject({
      method: "POST",
      url: "/api/migration/chat/send",
      headers: {
        cookie: authenticatedCookieHeader,
        "content-type": multipart.contentType
      },
      payload: multipart.payload
    });
    assert(uploaded.statusCode === 200, `${fixture.fieldName} upload failed with ${uploaded.statusCode}`);
    const mediaUrl = uploaded.json().message?.[fixture.urlField];
    assert(typeof mediaUrl === "string" && mediaUrl !== "", `${fixture.fieldName} upload returned no media URL`);
    const parsedMediaUrl = new URL(mediaUrl, "https://afteru.invalid");
    const streamed = await app.inject({
      method: "GET",
      url: `${parsedMediaUrl.pathname}${parsedMediaUrl.search}`,
      headers: { cookie: argonCookieHeader }
    });
    assert(streamed.statusCode === 200 && streamed.rawPayload.length > 0, `${fixture.fieldName} recipient streaming failed`);
  }

  const invalidChatImageBody = multipartBody({ csrf_token: loginPayload.csrfToken, cid: directCid }, {
    content: Buffer.from("not-an-image", "utf8"),
    contentType: "image/png",
    fieldName: "image",
    filename: "invalid.png"
  });
  const invalidChatImage = await app.inject({
    method: "POST",
    url: "/api/migration/chat/send",
    headers: { cookie: authenticatedCookieHeader, "content-type": invalidChatImageBody.contentType },
    payload: invalidChatImageBody.payload
  });
  assert(invalidChatImage.statusCode === 400, "invalid chat image must be rejected");

  const legacyMultipart = multipartBody({
    action: "send",
    csrf_token: loginPayload.csrfToken,
    cid: directCid,
    response_format: "json"
  }, {
    content: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01]),
    contentType: "image/png",
    fieldName: "image",
    filename: "legacy-fixture.png"
  });
  const legacyUpload = await app.inject({
    method: "POST",
    url: "/api.php",
    headers: {
      cookie: authenticatedCookieHeader,
      "content-type": legacyMultipart.contentType
    },
    payload: legacyMultipart.payload
  });
  assert(legacyUpload.statusCode === 200 && legacyUpload.json().ok === true, "legacy multipart chat upload compatibility failed");

  const createdGroup = await app.inject({
    method: "POST",
    url: "/api/migration/home/group",
    headers: { cookie: authenticatedCookieHeader },
    payload: {
      csrf_token: loginPayload.csrfToken,
      group_name: "Behavior Group",
      group_members_json: JSON.stringify([argonEmail])
    }
  });
  assert(createdGroup.statusCode === 200, "group creation failed");
  const groupId = new URL(createdGroup.json().chatUrl, "https://afteru.invalid").searchParams.get("gid");
  assert(/^[a-f0-9]{16}$/u.test(groupId || ""), "group creation returned an invalid id");

  const sentGroup = await app.inject({
    method: "POST",
    url: "/api/migration/chat/send",
    headers: { cookie: authenticatedCookieHeader },
    payload: { csrf_token: loginPayload.csrfToken, gid: groupId, msg: "Group behavior message" }
  });
  assert(sentGroup.statusCode === 200 && sentGroup.json().message?.id, "group message send failed");
  const fetchedGroup = await app.inject({
    method: "GET",
    url: `/api/migration/chat/fetch?gid=${encodeURIComponent(groupId)}&last=0&limit=50`,
    headers: { cookie: argonCookieHeader }
  });
  assert(fetchedGroup.statusCode === 200 && fetchedGroup.json().messages.some((message) => message.text === "Group behavior message"), "group member could not read the message");

  const renamedGroup = await app.inject({
    method: "POST",
    url: "/api/migration/chat/group-action",
    headers: { cookie: authenticatedCookieHeader },
    payload: { action: "rename_group", csrf_token: loginPayload.csrfToken, gid: groupId, group_name: "Renamed Behavior Group" }
  });
  assert(renamedGroup.statusCode === 200, "group rename failed");

  const invalidGroupAvatarBody = multipartBody({
    action: "update_group_avatar",
    csrf_token: loginPayload.csrfToken,
    gid: groupId
  }, {
    content: Buffer.from("not-an-image", "utf8"),
    contentType: "image/png",
    fieldName: "group_avatar",
    filename: "invalid.png"
  });
  const invalidGroupAvatar = await app.inject({
    method: "POST",
    url: "/api/migration/chat/group-action",
    headers: { cookie: authenticatedCookieHeader, "content-type": invalidGroupAvatarBody.contentType },
    payload: invalidGroupAvatarBody.payload
  });
  assert(invalidGroupAvatar.statusCode === 400, "invalid group avatar must be rejected");

  const groupAvatarBody = multipartBody({
    action: "update_group_avatar",
    csrf_token: loginPayload.csrfToken,
    gid: groupId
  }, {
    content: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01]),
    contentType: "image/png",
    fieldName: "group_avatar",
    filename: "group.png"
  });
  const updatedGroupAvatar = await app.inject({
    method: "POST",
    url: "/api/migration/chat/group-action",
    headers: { cookie: authenticatedCookieHeader, "content-type": groupAvatarBody.contentType },
    payload: groupAvatarBody.payload
  });
  assert(updatedGroupAvatar.statusCode === 200, "group avatar update failed");
  const streamedGroupAvatar = await app.inject({
    method: "GET",
    url: `/api/migration/account/group-avatar?gid=${encodeURIComponent(groupId)}`
  });
  assert(streamedGroupAvatar.statusCode === 200 && streamedGroupAvatar.headers["content-type"] === "image/png", "group avatar streaming failed");

  const addedGroupMember = await app.inject({
    method: "POST",
    url: "/api/migration/chat/group-action",
    headers: { cookie: authenticatedCookieHeader },
    payload: { action: "add_group_members", csrf_token: loginPayload.csrfToken, gid: groupId, group_members: [memberEmail] }
  });
  assert(addedGroupMember.statusCode === 200, "adding a group member failed");
  const rejectedMemberRename = await app.inject({
    method: "POST",
    url: "/api/migration/chat/group-action",
    headers: { cookie: memberCookieHeader },
    payload: { action: "rename_group", csrf_token: memberLoginPayload.csrfToken, gid: groupId, group_name: "Denied Rename" }
  });
  assert(rejectedMemberRename.statusCode === 400, "non-admin group rename must be rejected");
  const leftGroup = await app.inject({
    method: "POST",
    url: "/api/migration/chat/group-action",
    headers: { cookie: memberCookieHeader },
    payload: { action: "leave_group", csrf_token: memberLoginPayload.csrfToken, gid: groupId }
  });
  assert(leftGroup.statusCode === 200 && leftGroup.json().redirectUrl === "/home", "group leave failed");
  const readdedGroupMember = await app.inject({
    method: "POST",
    url: "/api/migration/chat/group-action",
    headers: { cookie: authenticatedCookieHeader },
    payload: { action: "add_group_members", csrf_token: loginPayload.csrfToken, gid: groupId, group_members: [memberEmail] }
  });
  assert(readdedGroupMember.statusCode === 200, "re-adding a group member failed");
  const removedGroupMember = await app.inject({
    method: "POST",
    url: "/api/migration/chat/group-action",
    headers: { cookie: authenticatedCookieHeader },
    payload: { action: "remove_group_member", csrf_token: loginPayload.csrfToken, gid: groupId, member_email: memberEmail }
  });
  assert(removedGroupMember.statusCode === 200, "removing a group member failed");

  const startedCall = await app.inject({
    method: "POST",
    url: "/api/migration/call/action",
    headers: { cookie: authenticatedCookieHeader },
    payload: {
      action: "call_start",
      cid: directCid,
      csrf_token: loginPayload.csrfToken,
      media_mode: "voice_relay",
      offer: { type: "offer", sdp: "v=0" }
    }
  });
  assert(startedCall.statusCode === 200 && startedCall.json().call?.status === "ringing", "call start failed");
  const callSessionId = startedCall.json().call.sessionId;
  const answeredCall = await app.inject({
    method: "POST",
    url: "/api/migration/call/action",
    headers: { cookie: argonCookieHeader },
    payload: {
      action: "call_answer",
      answer: { type: "answer", sdp: "v=0" },
      cid: directCid,
      csrf_token: argonLoginPayload.csrfToken,
      session_id: callSessionId
    }
  });
  assert(answeredCall.statusCode === 200 && answeredCall.json().call?.status === "active", "call answer failed");

  const callAudioBody = multipartBody({
    action: "call_audio_push",
    cid: directCid,
    csrf_token: loginPayload.csrfToken,
    session_id: callSessionId,
    voice_duration_ms: "1000"
  }, {
    content: Buffer.from("call-audio-fixture", "utf8"),
    contentType: "audio/webm",
    fieldName: "voice",
    filename: "call.webm"
  });
  const pushedCallAudio = await app.inject({
    method: "POST",
    url: "/api.php",
    headers: { cookie: authenticatedCookieHeader, "content-type": callAudioBody.contentType },
    payload: callAudioBody.payload
  });
  assert(pushedCallAudio.statusCode === 200 && pushedCallAudio.json().chunk?.id, "legacy multipart call-audio push failed");
  const fetchedCallAudio = await app.inject({
    method: "GET",
    url: `/api/migration/call/audio-fetch?cid=${encodeURIComponent(directCid)}&session_id=${callSessionId}&after_seq=0`,
    headers: { cookie: argonCookieHeader }
  });
  assert(fetchedCallAudio.statusCode === 200 && fetchedCallAudio.json().chunks.length === 1, "call-audio fetch failed");
  const callAudioStreamUrl = new URL(fetchedCallAudio.json().chunks[0].streamUrl, "https://afteru.invalid");
  const streamedCallAudio = await app.inject({
    method: "GET",
    url: `${callAudioStreamUrl.pathname}${callAudioStreamUrl.search}`,
    headers: { cookie: argonCookieHeader }
  });
  assert(streamedCallAudio.statusCode === 200 && streamedCallAudio.rawPayload.length > 0, "call-audio streaming failed");

  const endedCall = await app.inject({
    method: "POST",
    url: "/api/migration/call/action",
    headers: { cookie: authenticatedCookieHeader },
    payload: { action: "call_end", cid: directCid, csrf_token: loginPayload.csrfToken, session_id: callSessionId }
  });
  assert(endedCall.statusCode === 200 && endedCall.json().call?.status === "ended", "call end failed");

  const startedVideoCall = await app.inject({
    method: "POST",
    url: "/api/migration/call/action",
    headers: { cookie: authenticatedCookieHeader },
    payload: {
      action: "call_start",
      cid: directCid,
      csrf_token: loginPayload.csrfToken,
      media_mode: "video_relay",
      offer: { type: "offer", sdp: "v=0" }
    }
  });
  assert(startedVideoCall.statusCode === 200, "video call start failed");
  const videoCallSessionId = startedVideoCall.json().call.sessionId;
  const answeredVideoCall = await app.inject({
    method: "POST",
    url: "/api/migration/call/action",
    headers: { cookie: argonCookieHeader },
    payload: {
      action: "call_answer",
      answer: { type: "answer", sdp: "v=0" },
      cid: directCid,
      csrf_token: argonLoginPayload.csrfToken,
      session_id: videoCallSessionId
    }
  });
  assert(answeredVideoCall.statusCode === 200, "video call answer failed");
  const callVideoBody = multipartBody({
    action: "call_video_push",
    cid: directCid,
    csrf_token: loginPayload.csrfToken,
    session_id: videoCallSessionId,
    video_duration_ms: "1000"
  }, {
    content: Buffer.from("call-video-fixture", "utf8"),
    contentType: "video/webm",
    fieldName: "video",
    filename: "call.webm"
  });
  const pushedCallVideo = await app.inject({
    method: "POST",
    url: "/api/migration/call/action",
    headers: { cookie: authenticatedCookieHeader, "content-type": callVideoBody.contentType },
    payload: callVideoBody.payload
  });
  assert(pushedCallVideo.statusCode === 200 && pushedCallVideo.json().chunk?.id, "call-video push failed");
  const fetchedCallVideo = await app.inject({
    method: "GET",
    url: `/api/migration/call/video-fetch?cid=${encodeURIComponent(directCid)}&session_id=${videoCallSessionId}&after_seq=0`,
    headers: { cookie: argonCookieHeader }
  });
  assert(fetchedCallVideo.statusCode === 200 && fetchedCallVideo.json().chunks.length === 1, "call-video fetch failed");
  const callVideoStreamUrl = new URL(fetchedCallVideo.json().chunks[0].streamUrl, "https://afteru.invalid");
  const streamedCallVideo = await app.inject({
    method: "GET",
    url: `${callVideoStreamUrl.pathname}${callVideoStreamUrl.search}`,
    headers: { cookie: argonCookieHeader }
  });
  assert(streamedCallVideo.statusCode === 200 && streamedCallVideo.rawPayload.length > 0, "call-video streaming failed");
  const endedVideoCall = await app.inject({
    method: "POST",
    url: "/api/migration/call/action",
    headers: { cookie: authenticatedCookieHeader },
    payload: { action: "call_end", cid: directCid, csrf_token: loginPayload.csrfToken, session_id: videoCallSessionId }
  });
  assert(endedVideoCall.statusCode === 200, "video call end failed");

  const hiddenDirect = await app.inject({
    method: "POST",
    url: "/api/migration/chat/delete-for-me",
    headers: { cookie: argonCookieHeader },
    payload: { csrf_token: argonLoginPayload.csrfToken, cid: directCid, message_id: directMessageId }
  });
  assert(hiddenDirect.statusCode === 200, "delete-for-me failed");

  const legacyRecentChats = await app.inject({
    method: "GET",
    url: "/recent-chats?format=json&limit=10&offset=0",
    headers: { cookie: authenticatedCookieHeader }
  });
  assert(legacyRecentChats.statusCode === 200 && legacyRecentChats.json().ok === true, "legacy recent-chats route failed");
  assert(typeof legacyRecentChats.json().html === "string", "legacy recent-chats HTML payload is missing");

  const updatedProfile = await app.inject({
    method: "POST",
    url: "/api/migration/settings/profile",
    headers: { cookie: authenticatedCookieHeader },
    payload: { csrf_token: loginPayload.csrfToken, name: "Updated Existing" }
  });
  assert(updatedProfile.statusCode === 200 && updatedProfile.json().name === "Updated Existing", "settings profile update failed");

  const invalidProfileImageBody = multipartBody({
    csrf_token: loginPayload.csrfToken,
    name: "Invalid Image"
  }, {
    content: Buffer.from("not-an-image", "utf8"),
    contentType: "image/png",
    fieldName: "profile_picture",
    filename: "invalid.png"
  });
  const invalidProfileImage = await app.inject({
    method: "POST",
    url: "/api/migration/settings/profile",
    headers: { cookie: authenticatedCookieHeader, "content-type": invalidProfileImageBody.contentType },
    payload: invalidProfileImageBody.payload
  });
  assert(invalidProfileImage.statusCode === 400, "invalid profile image must be rejected");

  const profileImageBody = multipartBody({
    csrf_token: loginPayload.csrfToken,
    name: "Updated Existing With Image"
  }, {
    content: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01]),
    contentType: "image/png",
    fieldName: "profile_picture",
    filename: "profile.png"
  });
  const updatedProfileImage = await app.inject({
    method: "POST",
    url: "/api/migration/settings/profile",
    headers: { cookie: authenticatedCookieHeader, "content-type": profileImageBody.contentType },
    payload: profileImageBody.payload
  });
  assert(updatedProfileImage.statusCode === 200 && updatedProfileImage.json().avatarUrl, "settings profile-image update failed");
  const profileImageUrl = new URL(updatedProfileImage.json().avatarUrl, "https://afteru.invalid");
  const streamedProfileImage = await app.inject({ method: "GET", url: `${profileImageUrl.pathname}${profileImageUrl.search}` });
  assert(streamedProfileImage.statusCode === 200 && streamedProfileImage.headers["content-type"] === "image/png", "profile-image streaming failed");

  const changedPassword = await app.inject({
    method: "POST",
    url: "/api/migration/settings/password",
    headers: { cookie: authenticatedCookieHeader },
    payload: {
      confirm_password: "changed-password",
      csrf_token: loginPayload.csrfToken,
      current_password: "correct-password",
      new_password: "changed-password"
    }
  });
  assert(changedPassword.statusCode === 200, "settings password update failed");
  const reloginSession = await app.inject({ method: "GET", url: "/api/migration/auth/session" });
  const relogin = await app.inject({
    method: "POST",
    url: "/api/migration/auth/submit",
    headers: { cookie: cookieHeader(responseCookies(reloginSession)) },
    payload: {
      authMode: "login",
      csrfToken: reloginSession.json().csrfToken,
      email: existingEmail,
      password: "changed-password",
      stayLoggedIn: true
    }
  });
  assert(relogin.statusCode === 200, "login with the changed password failed");
  const reloginCookies = responseCookies(relogin);

  const adminSettings = await app.inject({
    method: "GET",
    url: "/api/migration/settings/bootstrap",
    headers: { cookie: adminCookieHeader }
  });
  assert(adminSettings.statusCode === 200 && adminSettings.json().canViewUserDirectory === true, "administrator settings bootstrap failed");
  assert(adminSettings.json().canManageFrontendMode === true && adminSettings.json().productionFrontendMode === "php", "production frontend mode bootstrap failed");
  const deniedFrontendSwitch = await app.inject({
    method: "POST",
    url: "/api/migration/settings/frontend-mode",
    headers: { cookie: memberCookieHeader },
    payload: { csrf_token: memberLoginPayload.csrfToken, frontend_mode: "react" }
  });
  assert(deniedFrontendSwitch.statusCode === 403, "non-admin production frontend switch must be denied");
  const enabledReactFrontend = await app.inject({
    method: "POST",
    url: "/api/migration/settings/frontend-mode",
    headers: { cookie: adminCookieHeader },
    payload: { csrf_token: adminLoginPayload.csrfToken, frontend_mode: "react" }
  });
  assert(enabledReactFrontend.statusCode === 200 && enabledReactFrontend.json().mode === "react", "enabling React production mode failed");
  assert(await readFile(resolve(storageRoot, ".afteru-react-enabled"), "utf8") === "react\n", "React production marker was not persisted");
  assert(await readFile(resolve(storageRoot, ".afteru-node-proxy-enabled"), "utf8") === "node\n", "Node proxy marker was not persisted");
  const reactModeSettings = await app.inject({
    method: "GET",
    url: "/api/migration/settings/bootstrap",
    headers: { cookie: adminCookieHeader }
  });
  assert(reactModeSettings.json().productionFrontendMode === "react", "React production mode was not reported after switching");
  const enabledPhpFrontend = await app.inject({
    method: "POST",
    url: "/api/migration/settings/frontend-mode",
    headers: { cookie: adminCookieHeader },
    payload: { csrf_token: adminLoginPayload.csrfToken, frontend_mode: "php" }
  });
  assert(enabledPhpFrontend.statusCode === 200 && enabledPhpFrontend.json().mode === "php", "restoring PHP production mode failed");
  const frontendMarkerStillExists = await readFile(resolve(storageRoot, ".afteru-react-enabled")).then(() => true, () => false);
  const nodeProxyMarkerStillExists = await readFile(resolve(storageRoot, ".afteru-node-proxy-enabled")).then(() => true, () => false);
  assert(!frontendMarkerStillExists, "PHP production mode did not remove the React marker");
  assert(!nodeProxyMarkerStillExists, "PHP production mode did not remove the Node proxy marker");
  const adminDirectory = await app.inject({
    method: "GET",
    url: `/api/migration/settings/user-directory?q=${encodeURIComponent(existingEmail)}&page=1`,
    headers: { cookie: adminCookieHeader }
  });
  assert(adminDirectory.statusCode === 200 && adminDirectory.json().users.some((user) => user.email === existingEmail), "administrator user directory failed");
  const disabledGlobalVideo = await app.inject({
    method: "POST",
    url: "/api/migration/settings/global-video-uploads",
    headers: { cookie: adminCookieHeader },
    payload: { csrf_token: adminLoginPayload.csrfToken, enabled: false }
  });
  assert(disabledGlobalVideo.statusCode === 200 && disabledGlobalVideo.json().enabled === false, "disabling global video uploads failed");
  const enabledGlobalVideo = await app.inject({
    method: "POST",
    url: "/api/migration/settings/global-video-uploads",
    headers: { cookie: adminCookieHeader },
    payload: { csrf_token: adminLoginPayload.csrfToken, enabled: true }
  });
  assert(enabledGlobalVideo.statusCode === 200 && enabledGlobalVideo.json().enabled === true, "enabling global video uploads failed");
  for (const [action, note] of [["add", "behavior"], ["update_note", "updated"], ["remove", ""]]) {
    const allowlistAction = await app.inject({
      method: "POST",
      url: "/api/migration/settings/video-upload-allowlist/action",
      headers: { cookie: adminCookieHeader },
      payload: { action, csrf_token: adminLoginPayload.csrfToken, email: memberEmail, note }
    });
    assert(allowlistAction.statusCode === 200, `video allowlist ${action} failed`);
  }
  const storageMode = await app.inject({
    method: "POST",
    url: "/api/migration/settings/storage-mode",
    headers: { cookie: adminCookieHeader },
    payload: { csrf_token: adminLoginPayload.csrfToken, user_storage_mode: "json" }
  });
  assert(storageMode.statusCode === 200 && storageMode.json().mode === "json", "settings storage-mode verification failed");
  delete process.env.AFTERU_USER_STORAGE_MODE;
  const hybridStorageMode = await app.inject({
    method: "POST",
    url: "/api/migration/settings/storage-mode",
    headers: { cookie: adminCookieHeader },
    payload: { csrf_token: adminLoginPayload.csrfToken, user_storage_mode: "hybrid" }
  });
  assert(hybridStorageMode.statusCode === 200 && hybridStorageMode.json().mode === "hybrid", "settings hybrid storage-mode selection failed");
  const restoredJsonStorageMode = await app.inject({
    method: "POST",
    url: "/api/migration/settings/storage-mode",
    headers: { cookie: adminCookieHeader },
    payload: { csrf_token: adminLoginPayload.csrfToken, user_storage_mode: "json" }
  });
  assert(restoredJsonStorageMode.statusCode === 200 && restoredJsonStorageMode.json().mode === "json", "settings JSON storage-mode restoration failed");
  process.env.AFTERU_USER_STORAGE_MODE = "json";
  const cleanupMessages = await app.inject({
    method: "POST",
    url: "/api/migration/settings/cleanup-old-messages",
    headers: { cookie: adminCookieHeader },
    payload: { csrf_token: adminLoginPayload.csrfToken }
  });
  assert(cleanupMessages.statusCode === 200 && cleanupMessages.json().ok === true, "settings message cleanup failed");

  const rememberOnlyCookie = reloginCookies.find((cookie) => cookie.startsWith("afteru_remember="));
  const restored = await app.inject({
    method: "GET",
    url: "/api/migration/auth/session",
    headers: { cookie: cookieHeader([rememberOnlyCookie]) }
  });
  assert(restored.statusCode === 200 && restored.json().authenticated === true, "persistent login must restore an authenticated session");
  assert(responseCookies(restored).some((cookie) => cookie.startsWith("afteru_remember=")), "persistent login must rotate its token");
  const restoredPayload = restored.json();
  const restoredCookieHeader = cookieHeader(responseCookies(restored));

  const rejectedLogout = await app.inject({
    method: "POST",
    url: "/api/migration/home/logout",
    headers: { cookie: restoredCookieHeader },
    payload: { csrf_token: "wrong" }
  });
  assert(rejectedLogout.statusCode === 403, "logout must reject an invalid CSRF token");

  const unsubscribe = await app.inject({
    method: "POST",
    url: "/api/migration/notification/push-unsubscribe",
    headers: { cookie: argonCookieHeader },
    payload: {
      action: "push_unsubscribe",
      csrf_token: argonLoginPayload.csrfToken,
      subscription: JSON.stringify({ endpoint })
    }
  });
  assert(unsubscribe.statusCode === 200, "notification unsubscribe failed");
  assert(JSON.parse(await readFile(resolve(storageRoot, "push-subscriptions.json"), "utf8"))[endpointHash] === undefined, "subscription was not removed");

  const logout = await app.inject({
    method: "POST",
    url: "/api/migration/home/logout",
    headers: { cookie: restoredCookieHeader },
    payload: { csrf_token: restoredPayload.csrfToken }
  });
  assert(logout.statusCode === 200, "valid logout failed");
  assert(responseCookies(logout).some((cookie) => cookie.startsWith("afteru_remember=") && cookie.includes("Max-Age=0")), "logout must clear persistent login");

  const registrationSession = await app.inject({ method: "GET", url: "/api/migration/auth/session" });
  const registrationSessionPayload = registrationSession.json();
  const registration = await app.inject({
    method: "POST",
    url: "/api/migration/auth/submit",
    headers: { cookie: cookieHeader(responseCookies(registrationSession)) },
    payload: {
      authMode: "register",
      csrfToken: registrationSessionPayload.csrfToken,
      email: "new-user@example.com",
      name: "New User",
      password: "new-password",
      stayLoggedIn: false
    }
  });
  assert(registration.statusCode === 200, "registration failed");
  const registrationPayload = registration.json();
  const registrationCookieHeader = cookieHeader(responseCookies(registration));
  const concurrentSessions = await Promise.all([
    app.inject({ method: "GET", url: "/api/migration/auth/session" }),
    app.inject({ method: "GET", url: "/api/migration/auth/session" })
  ]);
  const concurrentRegistrations = await Promise.all(concurrentSessions.map((session, index) => app.inject({
    method: "POST",
    url: "/api/migration/auth/submit",
    headers: { cookie: cookieHeader(responseCookies(session)) },
    payload: {
      authMode: "register",
      csrfToken: session.json().csrfToken,
      email: `concurrent-${index + 1}@example.com`,
      name: `Concurrent ${index + 1}`,
      password: "new-password",
      stayLoggedIn: false
    }
  })));
  assert(concurrentRegistrations.every((response) => response.statusCode === 200), "concurrent registrations failed");

  const storedUsers = JSON.parse(await readFile(resolve(storageRoot, "users.json"), "utf8"));
  assert(storedUsers.some((user) => user.email === "new-user@example.com"), "registration did not persist the new user");
  assert(storedUsers.find((user) => user.email === "new-user@example.com")?.password?.startsWith("$argon2id$"), "registration did not use PHP-compatible Argon2id");
  assert(storedUsers.some((user) => user.email === "concurrent-1@example.com"), "first concurrent user was lost");
  assert(storedUsers.some((user) => user.email === "concurrent-2@example.com"), "second concurrent user was lost");

  let adminDeleteResponse = null;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    adminDeleteResponse = await app.inject({
      method: "POST",
      url: "/api/migration/settings/admin-delete-user",
      headers: { cookie: adminCookieHeader },
      payload: { csrf_token: adminLoginPayload.csrfToken, target_email: "concurrent-1@example.com" }
    });
    assert(adminDeleteResponse.statusCode === 200, "administrator account deletion failed");
    if (adminDeleteResponse.json().completed === true) break;
  }
  assert(adminDeleteResponse?.json().completed === true, "administrator account deletion did not complete");
  const usersAfterAdminDeletion = JSON.parse(await readFile(resolve(storageRoot, "users.json"), "utf8"));
  assert(!usersAfterAdminDeletion.some((user) => user.email === "concurrent-1@example.com"), "administrator deletion left the user record behind");

  const deletedAccount = await app.inject({
    method: "POST",
    url: "/api/migration/settings/delete-account",
    headers: { cookie: registrationCookieHeader },
    payload: {
      confirm: "yes",
      csrf_token: registrationPayload.csrfToken,
      password: "new-password"
    }
  });
  assert(deletedAccount.statusCode === 200 && deletedAccount.json().completed === true, "self account deletion did not complete");
  const usersAfterDeletion = JSON.parse(await readFile(resolve(storageRoot, "users.json"), "utf8"));
  assert(!usersAfterDeletion.some((user) => user.email === "new-user@example.com"), "self account deletion left the user record behind");

  const groupsBeforeDeletion = JSON.parse(await readFile(resolve(storageRoot, "groups.json"), "utf8"));
  const groupBeforeDeletion = groupsBeforeDeletion.find((group) => group.id === groupId);
  assert(groupBeforeDeletion?.avatar?.token && groupBeforeDeletion?.avatar?.ext, "group avatar record was not persisted");
  const groupAvatarPath = resolve(storageRoot, "group-profiles", `${groupBeforeDeletion.avatar.token}.${groupBeforeDeletion.avatar.ext}`);
  const deletedGroup = await app.inject({
    method: "POST",
    url: "/api/migration/chat/group-action",
    headers: { cookie: authenticatedCookieHeader },
    payload: { action: "delete_group", csrf_token: loginPayload.csrfToken, gid: groupId }
  });
  assert(deletedGroup.statusCode === 200 && deletedGroup.json().redirectUrl === "/home", "group deletion failed");
  const groupsAfterDeletion = JSON.parse(await readFile(resolve(storageRoot, "groups.json"), "utf8"));
  assert(!groupsAfterDeletion.some((group) => group.id === groupId), "group deletion left the group record behind");
  const groupMessageStillExists = await readFile(resolve(storageRoot, "messages", `group_${groupId}.json`)).then(() => true, () => false);
  const groupAvatarStillExists = await readFile(groupAvatarPath).then(() => true, () => false);
  assert(!groupMessageStillExists && !groupAvatarStillExists, "group deletion left messages or avatar media behind");

  console.log("Migration behavior checks passed.");
} finally {
  await app.close();
  await rm(storageRoot, { recursive: true, force: true });
}
