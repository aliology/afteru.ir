Each issue below follows this format:

1. **Issue Title** — what is wrong
2. **Where in the Code** — exact line references in `crypto.js`
3. **Possible Attacks / Compromises** — what an attacker can do because of this issue
4. **Required Fix(es)** — exactly what must change, with code examples

---

## Issue #1: Plaintext Password Sent to Server (SEVERITY: CRITICAL)

### The Problem

The function `verifyAccountPassword()` (lines 268–278) sends the user's password **in plaintext** to the server via a POST request. The same password is used by `derivePasswordKey()` to encrypt the user's private key box. This means the server receives both **the password** and **the encrypted private key box** — giving it everything needed to decrypt the private key and read all messages.

**Code location — `crypto.js` lines 268–278:**
```javascript
async function verifyAccountPassword(password) {
    const response = await window.fetch('api', {
        method: 'POST',
        body: new URLSearchParams({
            action: 'verify_password',
            csrf_token: window.CSRF_TOKEN || '',
            password: String(password || '')   // ← PLAINTEXT PASSWORD TO SERVER
        })
    });
    return response.ok;
}
```

### Possible Attacks / Compromises

- **Server operator reads all messages:** The server has the password + the encrypted private key box. It can derive the AES-GCM wrapping key using PBKDF2 (same parameters are stored in the box), decrypt the private RSA key, and then decrypt every message ever sent to that user.
- **Government compulsion:** Iranian authorities compel the hosting provider (Hostiran) to hand over the database. They now have passwords + encrypted private keys for every user. All conversations are decryptable in minutes.
- **Server-side logging:** Even if the developer claims not to store passwords, the web server (Nginx/Apache) can log POST request bodies by default or by configuration. Any admin, hosting support staff, or attacker with server access could read these logs.
- **Network interception at hosting layer:** The hosting provider terminates TLS. They can inspect the decrypted HTTP traffic between their load balancer and the application server, capturing passwords in transit within their own infrastructure.

### Required Fix

**Replace plaintext password verification with a zero-knowledge proof protocol (SRP-6a) or at minimum a separate client-side hash.**

The key principle: the server must **never** receive any value that can be used to derive the private key box's encryption key.

**Option A — Minimum interim fix (separate client-side hash for auth):**

Derive **two different keys** from the password — one for authentication (sent to server as a hash), one for private key encryption (never leaves the browser). Use different salts/contexts so one cannot be used to derive the other.

```javascript
// Authentication hash — this goes to the server (safe, cannot decrypt the key box)
async function deriveAuthHash(password, email) {
    const baseKey = await window.crypto.subtle.importKey(
        'raw', textEncoder.encode(password), 'PBKDF2', false, ['deriveBits']
    );
    const hashBytes = new Uint8Array(await window.crypto.subtle.deriveBits(
        {
            name: 'PBKDF2',
            // Use a DIFFERENT salt than what's used for the private key box
            salt: textEncoder.encode('afteru-auth-v1:' + normalizeEmail(email)),
            iterations: 210000,
            hash: 'SHA-256'
        },
        baseKey,
        256
    ));
    return bytesToBase64(hashBytes);
}

async function verifyAccountPassword(password) {
    const email = normalizeEmail(
        window.CURRENT_USER_CRYPTO && window.CURRENT_USER_CRYPTO.email
    );
    const authHash = await deriveAuthHash(password, email);

    const response = await window.fetch('api', {
        method: 'POST',
        body: new URLSearchParams({
            action: 'verify_password',
            csrf_token: window.CSRF_TOKEN || '',
            auth_hash: authHash   // ← HASH only, NOT the plaintext password
        })
    });
    return response.ok;
}
```

**Server-side change required:** The server must store and compare `auth_hash` instead of the plaintext password. During registration, the client sends `auth_hash`; the server stores it (ideally after an additional server-side hash with bcrypt/argon2). During verification, the client sends `auth_hash`; the server compares.

**Option B — Best practice (SRP-6a protocol):**

Use the `secure-remote-password` npm package or implement SRP-6a. This is a mathematically proven zero-knowledge password proof — the server never learns the password or any value that could be used offline to derive it.

**Why this matters:** This single fix is the difference between "the server can read everything" and "the server cannot read anything." Without it, the entire E2EE claim is false.

---

## Issue #2: Encrypted Private Key Box Uploaded to Server (SEVERITY: CRITICAL)

### The Problem

The function `postKeyMaterial()` (lines 253–266) uploads the user's **encrypted private key box** to the server. Even after Fix #1 is applied, this gives the server a target for offline brute-force attacks against weak user passwords.

**Code location — `crypto.js` lines 253–266:**
```javascript
async function postKeyMaterial(action, publicKey, privateKeyBox) {
    const response = await window.fetch('api', {
        method: 'POST',
        body: new URLSearchParams({
            action: action,
            csrf_token: window.CSRF_TOKEN || '',
            public_key: JSON.stringify(publicKey),
            private_key_box: JSON.stringify(privateKeyBox)  // ← ENCRYPTED PRIVATE KEY TO SERVER
        })
    });
    ...
}
```

### Possible Attacks / Compromises

- **Offline brute-force:** The server (or anyone who obtains the database) can run PBKDF2 + AES-GCM decryption attempts against the private key box using common passwords. 210,000 PBKDF2 iterations slows this down but does not prevent it for weak passwords.
- **Combined with Issue #1:** If the plaintext password is also available (see Issue #1), no brute-force is even needed — instant decryption.
- **Future compromise:** Even if the server is honest today, a future breach, government seizure, or rogue employee gives attackers the encrypted private keys to attack at their leisure.

### Required Fix

**Store the private key box only in the user's browser (localStorage or IndexedDB), never on the server.**

```javascript
// Save private key box locally instead of uploading to server
function savePrivateKeyBoxLocally(email, privateKeyBox) {
    try {
        const storageKey = 'e2ee_private_key_box_' + normalizeEmail(email);
        window.localStorage.setItem(storageKey, JSON.stringify(privateKeyBox));
    } catch (e) {
        // Handle storage quota exceeded
    }
}

function loadPrivateKeyBoxLocally(email) {
    try {
        const storageKey = 'e2ee_private_key_box_' + normalizeEmail(email);
        const raw = window.localStorage.getItem(storageKey);
        return raw ? JSON.parse(raw) : null;
    } catch (e) {
        return null;
    }
}
```

**For multi-device support:** Implement a device-linking protocol where the user scans a QR code on the new device. The QR code contains a one-time key. The existing device encrypts the private key with this one-time key and sends it through the server. The server sees only an opaque blob it cannot decrypt.

**Server-side change required:** Remove the `private_key_box` column/field from the database. Only store public keys on the server.

**Why this matters:** If the server never has the encrypted private key, it cannot brute-force the password offline. The encryption keys exist only in the user's browser.

---

## Issue #3: No Public Key Verification — Server Can MITM (SEVERITY: CRITICAL)

### The Problem

Public keys for other users come directly from the server (via `window.CURRENT_USER_CRYPTO` and the `publicKeyMap` passed to `encryptMessageForMany()`). There is:
- No safety number / key fingerprint for users to compare
- No key pinning (Trust On First Use)
- No warning when a contact's public key changes

### Possible Attacks / Compromises

- **Man-in-the-Middle (MITM):** The server replaces User B's real public key with a key the server controls. User A encrypts messages with the fake key. The server decrypts, reads the message, re-encrypts with User B's real key, and forwards. Neither user detects anything.
- **Targeted surveillance:** The server can MITM specific users (e.g., political activists) while leaving others alone, making detection harder.
- **Government-ordered interception:** Iranian authorities order the developer to swap keys for a specific user. All future messages from/to that user are readable.

### Required Fix

**Implement safety numbers (like Signal) and key change warnings.**

```javascript
// Compute a safety number from two users' public keys
async function computeSafetyNumber(myPublicJwk, theirPublicJwk) {
    // Deterministic ordering: lower email's key first
    const myFingerprint = await computeKeyFingerprint(myPublicJwk);
    const theirFingerprint = await computeKeyFingerprint(theirPublicJwk);
    return myFingerprint + ' ' + theirFingerprint;
}

async function computeKeyFingerprint(publicJwk) {
    const keyBytes = textEncoder.encode(JSON.stringify(publicJwk));
    const hash = new Uint8Array(await window.crypto.subtle.digest('SHA-256', keyBytes));
    // Format as 5-digit groups (like Signal's safety numbers)
    const numbers = [];
    for (let i = 0; i < hash.length; i += 2) {
        const num = ((hash[i] << 8) | hash[i + 1]) % 100000;
        numbers.push(String(num).padStart(5, '0'));
    }
    return numbers.join(' ');
}
```

**Additionally:**
- Store each contact's public key locally (TOFU — Trust On First Use) using `localStorage`.
- On every session, compare the server-provided public key against the locally stored one.
- If the key changed, show a **prominent warning**: "This contact's security key has changed. Verify their identity before continuing."

**Display the safety number** in the chat UI so users can compare it via a separate channel (phone call, in-person meeting).

**Why this matters:** Without key verification, the server is a trusted middleman — which defeats the entire purpose of E2EE. Users must have a way to verify they are encrypting to the right person's key.

---

## Issue #4: No Forward Secrecy — One Key Compromise Exposes All History (SEVERITY: CRITICAL)

### The Problem

The system uses **static long-lived RSA keypairs** (lines 218–237). The same RSA private key decrypts every message ever sent to that user. There is no ephemeral key exchange.

**Code location — `crypto.js` lines 218–237:**
```javascript
const pair = await window.crypto.subtle.generateKey(
    {
        name: 'RSA-OAEP',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256'
    },
    true,
    ['encrypt', 'decrypt']
);
```

### Possible Attacks / Compromises

- **Retroactive decryption:** If the private key is ever compromised (server breach, device seizure, password cracking) — whether today or 10 years from now — **every message ever sent to that user is decryptable**. All past conversations are exposed.
- **"Record now, decrypt later":** An adversary (e.g., Iranian intelligence) records the encrypted traffic today and stores it. Years later, when they obtain the private key through any means, they decrypt the entire history.
- **No damage limitation:** A compromise of one key compromises the entire conversation history, not just recent messages.

### Required Fix

**Implement the Double Ratchet algorithm (as used by Signal, WhatsApp, Wire) or at minimum ephemeral ECDH key exchange per message/session.**

**Minimum viable approach — ephemeral ECDH per session:**

```javascript
// Each message exchange uses a fresh ephemeral key pair
async function generateEphemeralKeyPair() {
    return window.crypto.subtle.generateKey(
        { name: 'ECDH', namedCurve: 'P-256' },
        true,
        ['deriveKey', 'deriveBits']
    );
}

// Derive a shared secret from my ephemeral private + their ephemeral public
async function deriveSharedSecret(myPrivateKey, theirPublicKey) {
    return window.crypto.subtle.deriveBits(
        { name: 'ECDH', public: theirPublicKey },
        myPrivateKey,
        256
    );
}
```

**Best practice:** Implement the full Signal Protocol (X3DH + Double Ratchet). Use `libsignal-protocol-javascript` if licensing permits, or implement from the published specification.

**Why this matters:** Forward secrecy ensures that even if an attacker eventually gets a key, they can only read a tiny window of messages — not the entire history. For users in Iran whose devices or accounts may be seized at any time, this is essential.

---

## Issue #5: Plaintext Password and Private Key Stored in sessionStorage (SEVERITY: HIGH)

### The Problem

- `savePendingPassword()` (lines 97–100) stores the **plaintext password** in `sessionStorage`.
- `saveUnlockedPrivateJwk()` (lines 107–114) stores the **raw RSA private key (JWK)** in `sessionStorage`.

`sessionStorage` is accessible to **any JavaScript running on the same origin** — including scripts injected via XSS vulnerabilities, browser extensions, or by the hosting provider modifying the served HTML.

**Code location — `crypto.js` lines 97–100:**
```javascript
function savePendingPassword(email, password) {
    writeSession(PENDING_AUTH_KEY, JSON.stringify({
        email: normalizeEmail(email),
        password: String(password)     // ← plaintext password in sessionStorage
    }));
}
```

**Code location — `crypto.js` lines 107–114:**
```javascript
function saveUnlockedPrivateJwk(email, jwk) {
    writeSession(PRIVATE_JWK_KEY, JSON.stringify(jwk));  // ← raw private key in sessionStorage
}
```

### Possible Attacks / Compromises

- **XSS → full key theft:** A single XSS vulnerability anywhere on the page allows an attacker to run: `JSON.parse(sessionStorage.getItem('chat_pending_auth'))` → gets the password; or `JSON.parse(sessionStorage.getItem('chat_unlocked_private_jwk'))` → gets the private key.
- **Hosting provider injection:** The hosting provider (Hostiran) can inject a `<script>` tag into the HTML that reads sessionStorage and sends it to a collection endpoint. The user would never notice.
- **Browser extension access:** Malicious browser extensions with "read data on all sites" permission can read sessionStorage.
- **Shared computer risk:** If the tab is left open, another user of the same computer can open DevTools and read the private key.

### Required Fix

**A. Remove plaintext password from sessionStorage entirely:**
```javascript
// Instead of saving to sessionStorage, use a short-lived in-memory variable
let _pendingPasswordCache = null;

function savePendingPassword(email, password) {
    if (!email || !password) return;
    _pendingPasswordCache = {
        email: normalizeEmail(email),
        password: String(password)
    };
    // Auto-clear after 30 seconds
    setTimeout(() => { _pendingPasswordCache = null; }, 30000);
}

function takePendingPassword(email) {
    if (!_pendingPasswordCache) return '';
    if (normalizeEmail(_pendingPasswordCache.email) === normalizeEmail(email)) {
        const pw = _pendingPasswordCache.password;
        _pendingPasswordCache = null;
        return pw;
    }
    return '';
}
```

**B. Use non-extractable CryptoKey objects instead of JWK in sessionStorage:**
```javascript
// When generating keys, set extractable to false after initial export
// Keep the CryptoKey object in memory, not as exportable JWK
let _inMemoryPrivateKey = null; // CryptoKey, not extractable

// Only store a reference, never the raw key material in sessionStorage
```

**C. Add Content Security Policy (CSP) headers to block XSS:**
```
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none';
```

**Why this matters:** sessionStorage is like leaving your house key under the doormat. Any script on the page can pick it up.

---

## Issue #6: No Message Signing — Server Can Forge Messages (SEVERITY: HIGH)

### The Problem

Messages are encrypted with AES-GCM (which provides ciphertext integrity), but there is **no digital signature from the sender**. The server or any party controlling the message relay can:
- Inject fake messages that appear to come from any user
- Replace messages in transit
- Replay old messages

### Possible Attacks / Compromises

- **Message forgery:** The server creates a message "from" User A to User B containing fabricated content. User B believes User A sent it. This can be used to entrap, frame, or manipulate users.
- **Evidence fabrication:** Government authorities could instruct the server operator to inject messages that are then used as "evidence" against a user.
- **Message deletion/replacement:** The server can selectively drop or replace messages between users.
- **Deniability abuse:** Because there is no signature, neither party can prove to a third party what was actually said — which sounds good for privacy, but in this case it means the server can fabricate anything.

### Required Fix

**Add a signing keypair (ECDSA or Ed25519) per user. Sign every message before encryption. Verify signatures on decryption.**

```javascript
// During key generation, create a signing keypair alongside the encryption keypair
async function generateSigningKeys() {
    return window.crypto.subtle.generateKey(
        { name: 'ECDSA', namedCurve: 'P-256' },
        true,
        ['sign', 'verify']
    );
}

// Before encrypting a message, sign the plaintext
async function signMessage(signingPrivateKey, plaintext) {
    const signature = await window.crypto.subtle.sign(
        { name: 'ECDSA', hash: 'SHA-256' },
        signingPrivateKey,
        textEncoder.encode(plaintext)
    );
    return bytesToBase64(new Uint8Array(signature));
}

// After decrypting a message, verify the sender's signature
async function verifyMessageSignature(senderVerifyKey, plaintext, signatureBase64) {
    return window.crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        senderVerifyKey,
        base64ToBytes(signatureBase64),
        textEncoder.encode(plaintext)
    );
}
```

**The message format should include the signature:**
```javascript
return {
    version: 'e2ee-v2',
    ciphertext: bytesToBase64(ciphertext),
    iv: bytesToBase64(iv),
    keys: keys,
    signature: signatureBase64,  // ← NEW: sender's signature over the plaintext
    senderEmail: ready.email     // ← so the recipient knows which verify key to use
};
```

**Why this matters:** Without signatures, you cannot prove who sent a message. The server can put words in anyone's mouth.

---

## Issue #7: RSA-2048 Key Size — Insufficient for Long-Term Protection (SEVERITY: MEDIUM)

### The Problem

RSA-2048 (line 221) provides approximately 112 bits of security. While this meets the current minimum standard, it is **not recommended for long-term protection** by NIST (which recommends 3072+ bits post-2030) or BSI (which recommends 3072+ now).

**Code location — `crypto.js` line 221:**
```javascript
modulusLength: 2048,
```

### Possible Attacks / Compromises

- **Future factoring advances:** Encrypted messages captured today could be decrypted in the future as computing power increases or algorithmic breakthroughs occur.
- **Quantum computing threat:** RSA is particularly vulnerable to quantum attacks (Shor's algorithm). RSA-2048 would fall to a sufficiently large quantum computer. While not an immediate threat, messages captured today may need to remain secret for decades.

### Required Fix

**Option A — Upgrade to RSA-4096** (minimal change):
```javascript
modulusLength: 4096,  // instead of 2048
```

**Option B — Switch to ECDH (preferred)** — smaller keys, faster, stronger:
```javascript
const pair = await window.crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-384' },  // 192-bit security
    true,
    ['deriveKey', 'deriveBits']
);
```

**Why this matters:** Users in Iran may have their encrypted messages stored by the government for years. The encryption must be strong enough to resist future attacks, not just today's.

---

## Issue #8: No Content Security Policy (CSP) or Subresource Integrity (SRI) (SEVERITY: HIGH)

### The Problem

There are no indications of Content Security Policy headers or Subresource Integrity attributes in the code. Without these, the application is vulnerable to script injection attacks.

### Possible Attacks / Compromises

- **XSS attacks:** Without CSP, a successful XSS injection can execute arbitrary JavaScript, steal sessionStorage contents (see Issue #5), and exfiltrate private keys.
- **Hosting provider script injection:** Without SRI, the hosting provider can modify `crypto.js` and the browser will execute the modified version without warning.
- **Third-party script injection:** If the HTML ever loads any third-party resource (analytics, fonts, CDN library), that resource could be compromised to inject malicious code.

### Required Fix

**A. Add strict CSP headers (server-side):**
```
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self';
```

**B. Add SRI hashes to all script tags:**
```html
<script src="crypto.js"
    integrity="sha384-[hash-of-your-file]"
    crossorigin="anonymous"></script>
```

Generate the hash with:
```bash
cat crypto.js | openssl dgst -sha384 -binary | openssl base64 -A
```

**C. Add additional security headers:**
```
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: no-referrer
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

> **Note:** SRI only protects against CDN/proxy modifications — it does NOT protect against the hosting provider modifying the HTML page itself (which includes the SRI hash). This is a defense-in-depth measure, not a complete solution. The real fix is Issue #8 (move hosting).

**Why this matters:** CSP is the primary browser-level defense against XSS. Without it, a single injection point compromises the entire encryption system.

---

## Issue #9: No Message Replay, Reordering, or Deletion Protection (SEVERITY: MEDIUM)

### The Problem

There is no mechanism to detect:
- **Replay attacks:** The server re-delivers old messages as if they are new.
- **Message reordering:** The server delivers messages in a different order than sent.
- **Selective deletion:** The server drops specific messages so the recipient never sees them.
- **Message duplication:** The server delivers the same message multiple times.

### Possible Attacks / Compromises

- **Manipulation of conversations:** The server can change the perceived context of a conversation by reordering or removing messages.
- **Confusion and distrust:** Replaying old messages out of context can cause confusion or manipulate decisions.
- **Censorship:** Specific messages containing sensitive content can be silently dropped.

### Required Fix

**Add sequential message counters and hash chains:**

```javascript
// Each message includes a counter and a hash of the previous message
function createMessageEnvelope(plaintext, previousMessageHash, messageCounter) {
    return JSON.stringify({
        content: plaintext,
        counter: messageCounter,
        previousHash: previousMessageHash,
        timestamp: Date.now()
    });
}
```

- Each message includes an incrementing counter per conversation.
- Each message includes a hash of the previous message, forming a chain.
- The client tracks the last seen counter and hash — any gap, reorder, or replay is detected.

**Why this matters:** Without these protections, the server can silently manipulate conversations even without breaking the encryption.

---

## Summary Table — All Issues at a Glance

| # | Issue | Severity | Effort to Fix |
|---|---|---|---|
| 1 | Plaintext password sent to server | **CRITICAL** | Medium — requires client + server changes |
| 2 | Encrypted private key box uploaded to server | **CRITICAL** | Medium — requires client + server changes |
| 3 | No public key verification (MITM possible) | **CRITICAL** | Medium — client-side UI + logic |
| 4 | No forward secrecy | **CRITICAL** | High — requires protocol redesign |
| 5 | Secrets in sessionStorage (XSS risk) | **HIGH** | Low — client-side refactor |
| 6 | No message signing (forgery possible) | **HIGH** | Medium — client-side crypto addition |
| 7 | RSA-2048 insufficient for long-term | **MEDIUM** | Low — parameter change or algorithm swap |
| 8 | No CSP / SRI headers | **HIGH** | Low — server configuration |
| 9 | No replay / reorder / deletion protection | **MEDIUM** | Medium — protocol addition |

---

## Recommended Priority Order

1. **Fix #1** (password) + **Fix #2** (private key box) — do these together, as they are related. This is the most critical change.
2. **Fix #3** (key verification) — without this, MITM is trivial.
3. **Fix #5** (sessionStorage secrets) — quick win, significant risk reduction.
4. **Fix #8** (CSP/SRI headers) — quick win, protects against injection.
5. **Fix #6** (message signing) — prevents forgery.
6. **Fix #4** (forward secrecy) — most complex but essential for long-term safety.
7. **Fix #7** (key size upgrade) — straightforward improvement.
8. **Fix #9** (replay protection) — defense-in-depth.

---
