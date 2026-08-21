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
  }
]), "utf8");
await writeFile(resolve(storageRoot, "groups.json"), "[]", "utf8");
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

  const directCid = Buffer.from([existingEmail, argonEmail].sort().join("|"), "utf8").toString("base64");
  const searchUser = await app.inject({
    method: "POST",
    url: "/api/migration/home/search",
    headers: { cookie: authenticatedCookieHeader },
    payload: { csrf_token: loginPayload.csrfToken, search: argonEmail }
  });
  assert(searchUser.statusCode === 200 && searchUser.json().chatUrl.includes(encodeURIComponent(directCid)), "user search did not resolve the direct chat");

  const sentDirect = await app.inject({
    method: "POST",
    url: "/api/migration/chat/send",
    headers: { cookie: authenticatedCookieHeader },
    payload: { csrf_token: loginPayload.csrfToken, cid: directCid, msg: "Direct behavior message" }
  });
  assert(sentDirect.statusCode === 200 && sentDirect.json().message?.id, "direct message send failed");
  const directMessageId = sentDirect.json().message.id;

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
    { content: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]), contentType: "image/png", fieldName: "image", filename: "fixture.png", urlField: "imageUrl" },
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
  const endedCall = await app.inject({
    method: "POST",
    url: "/api/migration/call/action",
    headers: { cookie: authenticatedCookieHeader },
    payload: { action: "call_end", cid: directCid, csrf_token: loginPayload.csrfToken, session_id: callSessionId }
  });
  assert(endedCall.statusCode === 200 && endedCall.json().call?.status === "ended", "call end failed");

  const hiddenDirect = await app.inject({
    method: "POST",
    url: "/api/migration/chat/delete-for-me",
    headers: { cookie: argonCookieHeader },
    payload: { csrf_token: argonLoginPayload.csrfToken, cid: directCid, message_id: directMessageId }
  });
  assert(hiddenDirect.statusCode === 200, "delete-for-me failed");

  const updatedProfile = await app.inject({
    method: "POST",
    url: "/api/migration/settings/profile",
    headers: { cookie: authenticatedCookieHeader },
    payload: { csrf_token: loginPayload.csrfToken, name: "Updated Existing" }
  });
  assert(updatedProfile.statusCode === 200 && updatedProfile.json().name === "Updated Existing", "settings profile update failed");

  const rememberOnlyCookie = loginCookies.find((cookie) => cookie.startsWith("afteru_remember="));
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

  const endpoint = "https://push.example.test/subscription/one";
  const endpointHash = createHash("sha256").update(endpoint).digest("hex");
  await writeFile(resolve(storageRoot, "push-subscriptions.json"), JSON.stringify({
    [endpointHash]: { email: existingEmail, endpoint }
  }), "utf8");
  const unsubscribe = await app.inject({
    method: "POST",
    url: "/api/migration/notification/push-unsubscribe",
    headers: { cookie: authenticatedCookieHeader },
    payload: {
      action: "push_unsubscribe",
      csrf_token: loginPayload.csrfToken,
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

  console.log("Migration behavior checks passed.");
} finally {
  await app.close();
  await rm(storageRoot, { recursive: true, force: true });
}
