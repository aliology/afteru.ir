<?php
require_once __DIR__ . '/bootstrap.php';
if (!isset($_GET['api'])) {
    app_start_session();
}

// ============================================================
// videocall.php — Server-Relayed Video Call
// Upload ONE file to your shared PHP host. That's it.
//
// HOW IT WORKS: No WebRTC, no P2P, no STUN/TURN.
// Video frames and audio chunks travel THROUGH your server.
// Both users just need HTTP access to your PHP host.
//
// REQUIREMENTS:
// - PHP 7.4+
// - The folder containing this file must be WRITABLE
// (script creates a vc_data/ subfolder for temp files)
// - HTTPS (browsers block camera/mic on plain HTTP)
// ============================================================
define('VC_DIR', __DIR__ . '/vc_data/');
define('VC_TTL', 7200); // auto-delete rooms older than 2 h
define('VC_AUDIO_KEEP', 12); // keep last N audio chunks per side (reduced for less disk usage)
define('MAX_VIDEO', 90000);    // Reduced for lower delay
define('MAX_AUDIO', 140000);   // Reduced for lower delay
// ── utils ────────────────────────────────────────────────────
function rp($room, $sfx) { return VC_DIR . $room . '_' . $sfx; }
function sr($r) { return strtoupper(preg_replace('/[^A-Z0-9]/', '', $r)); }
function sl($r) { return in_array($r, ['caller','callee']) ? $r : ''; }
function meta_r($room) {
    $f = rp($room, 'meta.json');
    if (!file_exists($f)) return null;
    return json_decode(@file_get_contents($f), true) ?: null;
}
function meta_w($room, $d) {
    if (!is_dir(VC_DIR)) mkdir(VC_DIR, 0755, true);
    file_put_contents(rp($room, 'meta.json'), json_encode($d), LOCK_EX);
}
function new_id() {
    do { $id = strtoupper(substr(bin2hex(random_bytes(4)), 0, 6)); }
    while (file_exists(rp($id, 'meta.json')));
    return $id;
}
function cleanup() {
    if (!is_dir(VC_DIR)) return;
    foreach (glob(VC_DIR . '*') as $f)
        if (is_file($f) && time() - filemtime($f) > VC_TTL) @unlink($f);
    // delete old audio chunks that are already used (older than 12 seconds)
    foreach (glob(VC_DIR . '*_audio_*.bin') as $f) {
        if (is_file($f) && time() - filemtime($f) > 12) @unlink($f);
    }
}
// 1x1 dark-gray JPEG placeholder shown before partner connects
function placeholder_jpg() {
    return base64_decode(
        '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoH'.
        'BwYIDAoMCwsKCwsNCxAQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQME'.
        'BAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQU'.
        'FBQUFBQUFBT/wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/E'.
        'ABQQAQAAAAAAAAAAAAAAAAAAAAn/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAA'.
        'AAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/ACWQAP/Z'
    );
}
// ── API ──────────────────────────────────────────────────────
if (isset($_GET['api'])) {
    if (rand(1, 30) === 1) cleanup();
    $api = $_GET['api'] ?? '';
    $room = sr($_GET['room'] ?? '');
    $role = sl($_GET['role'] ?? '');
    $from = sl($_GET['from'] ?? '');
    $seq = max(0, (int)($_GET['seq'] ?? 0));
    // --- binary responses (image / audio) --------------------
    if ($api === 'pull_video') {
        header('Cache-Control: no-store, no-cache, must-revalidate');
        header('Content-Type: image/jpeg');
        $f = ($room && $from) ? rp($room, $from . '_video.jpg') : null;
        if ($f && file_exists($f)) readfile($f);
        else echo placeholder_jpg();
        exit;
    }
    if ($api === 'pull_audio') {
        header('Cache-Control: no-store, no-cache');
        if ($room && $from && $seq > 0) {
            $m = meta_r($room);
            $f = rp($room, $from . '_audio_' . sprintf('%05d', $seq) . '.bin');
            if ($m && file_exists($f)) {
                $mime = $m[$from . '_audio_mime'] ?: 'audio/webm';
                header('Content-Type: ' . $mime);
                readfile($f);
                exit;
            }
        }
        http_response_code(404); exit;
    }
    // --- JSON responses --------------------------------------
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    switch ($api) {
        case 'create':
            if (!is_dir(VC_DIR) && !@mkdir(VC_DIR, 0755, true)) {
                echo json_encode(['error' =>
                    'امکان ایجاد پوشه vc_data/ وجود ندارد. ' .
                    'مطمئن شوید پوشه حاوی این فایل PHP قابل نوشتن است (chmod 755 یا 777).']);
                break;
            }
            $id = new_id();
            meta_w($id, [
                'created' => time(),
                'caller_ping' => 0,
                'callee_ping' => 0,
                'caller_audio_seq' => 0,
                'callee_audio_seq' => 0,
                'caller_audio_mime' => '',
                'callee_audio_mime' => '',
            ]);
            echo json_encode(['ok' => true, 'room' => $id]);
            break;
        case 'meta':
            $m = $room ? meta_r($room) : null;
            echo json_encode($m ?: ['error' => 'room not found']);
            break;
        case 'ping':
            $m = ($room && $role) ? meta_r($room) : null;
            if (!$m) { echo json_encode(['error' => 'room not found']); break; }
            $other = $role === 'caller' ? 'callee' : 'caller';
            $m[$role . '_ping'] = time();
            meta_w($room, $m);
            $online = $m[$other . '_ping'] > 0 && (time() - $m[$other . '_ping']) < 9;
            echo json_encode(['ok' => true, 'partner_online' => $online]);
            break;
        case 'push_video':
            if (!$room || !$role) { echo json_encode(['error' => 'bad params']); break; }
            $raw = file_get_contents('php://input');
            if (strlen($raw) < 200 || strlen($raw) > MAX_VIDEO) {
                echo json_encode(['error' => 'bad frame size']); break;
            }
            $tmp = rp($room, $role . '_video.tmp');
            $dest = rp($room, $role . '_video.jpg');
            file_put_contents($tmp, $raw);
            rename($tmp, $dest); // atomic swap
            echo json_encode(['ok' => true]);
            break;
        case 'push_audio':
            if (!$room || !$role) { echo json_encode(['error' => 'bad params']); break; }
            $raw = file_get_contents('php://input');
            if (strlen($raw) < 100 || strlen($raw) > MAX_AUDIO) {
                echo json_encode(['error' => 'bad audio size']); break;
            }
            $mime = substr($_SERVER['CONTENT_TYPE'] ?? 'audio/webm', 0, 60);
            $m = meta_r($room);
            if (!$m) { echo json_encode(['error' => 'room not found']); break; }
            $next = $m[$role . '_audio_seq'] + 1;
            // FIX: write the .bin file to disk FIRST, then update the seq in meta.
            // Previously meta was updated before the file was written, causing the
            // client to fetch a seq number that didn't exist yet → 404 → chunk lost.
            file_put_contents(rp($room, $role . '_audio_' . sprintf('%05d', $next) . '.bin'), $raw);
            $m[$role . '_audio_seq'] = $next;
            $m[$role . '_audio_mime'] = $mime;
            meta_w($room, $m);
            // prune old chunk outside keep window
            $old = rp($room, $role . '_audio_' . sprintf('%05d', max(0, $next - VC_AUDIO_KEEP)) . '.bin');
            if (file_exists($old)) @unlink($old);
            echo json_encode(['ok' => true, 'seq' => $next]);
            break;
        default:
            echo json_encode(['error' => 'unknown api']);
    }
    exit;
}
// pass URL room param to JS safely
$init_room = sr($_GET['room'] ?? '');
$init_role = sl($_GET['role'] ?? '');
$init_autostart = (string) ($_GET['autostart'] ?? '') === '1';
$init_cid = (string) ($_GET['cid'] ?? '');
$init_session_id = strtolower(preg_replace('/[^a-f0-9]/', '', (string) ($_GET['session_id'] ?? '')));
$init_return_url = $init_cid !== '' ? app_url('chat', ['cid' => $init_cid]) : '';
?>
<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<title>تماس تصویری افتریو</title>
<style>
@font-face {
  font-family: 'Parastoo';
  src: url('/assets/font/Parastoo.woff2') format('woff2'),
       url('/assets/font/Parastoo.woff') format('woff'),
       url('/assets/font/Parastoo.ttf') format('truetype');
  font-weight: normal;
  font-style: normal;
  font-display: swap;
}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{
  --bg:#0b0b0f;--sur:#13131a;--bdr:#21212c;--acc:#4ade80;--dim:#22c55e;
  --red:#ef4444;--txt:#e8e8f0;--r:13px;
}
html,body{height:100%;background:var(--bg);color:var(--txt);
  font-family:'Parastoo','Segoe UI',Tahoma,'B Nazanin','B Yekan',Arial,sans-serif;
  -webkit-font-smoothing:antialiased;direction:rtl}
.btn, input[type=text], .sbtn, button { font-family: inherit; }
/* ── HOME ─────────────────────────────────────────────────── */
#home{display:flex;flex-direction:column;align-items:center;
  justify-content:center;min-height:100vh;padding:24px;gap:10px}
.brand{display:flex;flex-direction:column;align-items:center;gap:12px;margin-bottom:20px}
.brand-ic{width:5rem;height:100%;object-fit:contain;flex-shrink:0}
.brand-tx{font-size:2.2rem;font-weight:700;letter-spacing:-.5px}
.card{background:var(--sur);border:1px solid var(--bdr);border-radius:var(--r);
  padding:24px;width:100%;max-width:340px}
.clabel{color:var(--txt);font-size:1.05rem;letter-spacing:.5px;margin-bottom:14px}
.sep{display:flex;align-items:center;gap:12px;padding: 1rem 0;width:100%;max-width:340px;
  color:var(--txt);font-size:1.05rem}
.sep::before,.sep::after{content:'';flex:1;height:1px;background:var(--txt)}
.btn{display:flex;align-items:center;justify-content:center;gap:8px;
  width:100%;padding:13px 18px;border:none;border-radius:10px;
  font-size:1.26rem;cursor:pointer;transition:all .15s;outline:none}
.btn:active{transform:scale(.97)}
.btn-g{background:var(--acc);color:#000}.btn-g:hover{background:var(--dim)}
.btn-d{background:var(--bdr);color:var(--txt);margin-top:10px}.btn-d:hover{background:#2b2b38}
input[type=text]{width:100%;padding:13px 16px;background:var(--bg);border:1px solid var(--bdr);
  border-radius:10px;color:var(--txt);font-size:1.76rem;font-weight:700;letter-spacing:6px;
  text-align:center;text-transform:uppercase;outline:none;transition:border-color .18s;margin-bottom:10px}
input[type=text]::placeholder{font-weight:400;letter-spacing:2px;color:var(--txt);font-size:1.15rem}
input[type=text]:focus{border-color:var(--acc)}
/* ── CALL ─────────────────────────────────────────────────── */
#call{display:none;flex-direction:column;height:100vh;background:#080810}
.vwrap{flex:1;position:relative;overflow:hidden;background:#080810}
#remote-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
#local-video{position:absolute;bottom:14px;right:14px;width:130px;height:90px;
  object-fit:cover;border-radius:10px;border:2px solid rgba(255,255,255,.14);background:#111;z-index:5}
/* waiting overlay */
#ov{position:absolute;inset:0;z-index:10;display:flex;flex-direction:column;
  align-items:center;justify-content:center;gap:20px;padding:24px;
  background:#080810;transition:opacity .4s}
#ov.fade{opacity:0;pointer-events:none}
#ov.gone{display:none}
.sbox{background:var(--sur);border:1px solid var(--bdr);border-radius:18px;padding:22px 28px;text-align:center}
.slabel{color:var(--txt);font-size:1.11rem;letter-spacing:.5px;margin-bottom:10px}
.rcode{font-size:2.6rem;font-weight:800;letter-spacing:8px;color:var(--acc);font-family:monospace}
.sbtns{display:flex;gap:8px;margin-top:14px}
.sbtn{flex:1;padding:9px 12px;background:transparent;border:1px solid var(--acc);
  color:var(--acc);border-radius:8px;cursor:pointer;font-size:1.05rem;font-weight:600;transition:all .15s}
.sbtn:hover{background:rgba(74,222,128,.1)}
.ovst{color:var(--txt);font-size:1.19rem;display:flex;align-items:center;gap:8px}
.dot{width:8px;height:8px;border-radius:50%;background:var(--acc);flex-shrink:0;
  animation:blink 1.5s infinite}
@keyframes blink{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.25;transform:scale(.7)}}
/* controls */
#ctrls{display:flex;align-items:center;justify-content:center;gap:12px;
  padding:16px 24px 20px;background:#0c0c13;border-top:1px solid var(--bdr)}
.ctl{width:52px;height:52px;border-radius:50%;border:none;font-size:1.62rem;
  cursor:pointer;display:flex;align-items:center;justify-content:center;
  transition:all .15s;outline:none}
.ctl:active{transform:scale(.9)}
.cn{background:var(--sur);color:var(--txt)}.cn:hover{background:#1e1e2c}
.coff{background:#2a1515;color:var(--red)}.coff:hover{background:#3a1a1a}
.cend{background:var(--red);color:#fff;width:60px;height:60px;font-size:1.4rem}
.cend:hover{background:#dc2626}
/* toast */
#toast{position:fixed;bottom:88px;left:50%;transform:translateX(-50%);
  background:var(--sur);border:1px solid var(--bdr);padding:9px 20px;
  border-radius:20px;font-size:1.11rem;opacity:0;transition:opacity .25s;
  pointer-events:none;z-index:200;white-space:nowrap}
#toast.on{opacity:1}
/* error modal */
#errbox{display:none;position:fixed;inset:0;z-index:300;
  background:rgba(0,0,0,.85);align-items:center;justify-content:center;padding:24px}
.ei{background:var(--sur);border:1px solid var(--red);border-radius:var(--r);
  padding:28px 22px;max-width:330px;text-align:center}
.ei h3{color:var(--red);margin-bottom:10px}
.ei p{color:var(--txt);font-size:1.15rem;line-height:1.55;margin-bottom:18px}
</style>
</head>
<body>
<div id="toast"></div>
<div id="errbox" style="display:none;position:fixed;inset:0;z-index:300;
  background:rgba(0,0,0,.85);align-items:center;justify-content:center;padding:24px">
  <div class="ei">
    <h3 id="eh">خطا</h3>
    <p id="ep"></p>
    <button class="btn btn-d" style="max-width:180px" onclick="closeErr()">باشه</button>
  </div>
</div>
<!-- ═══════════════ HOME ═══════════════ -->
<div id="home">
  <div class="brand">
    <img src="/icon.png" class="brand-ic" alt="افتریو">
    <span class="brand-tx">تماس تصویری افتریو</span>
  </div>
  <div class="card">
    <!--<div class="clabel">شروع تماس جدید</div>-->
    <button class="btn btn-g" onclick="createCall()">📞 &nbsp;تماس جدید</button>
  </div>
  <div class="sep"> یا با کد به تماس موجود بپیوندید </div>
  <div class="card">
    <!--<div class="clabel">پیوستن به تماس موجود</div>-->
    <input type="text" id="cin" placeholder="کد ۶ کاراکتری را وارد کنید" maxlength="6"
           oninput="this.value=this.value.replace(/[^A-Za-z0-9]/g,'').toUpperCase()"
           onkeydown="if(event.key==='Enter')joinCall()"/>
    <button class="btn btn-d" onclick="joinCall()">🔗 &nbsp;پیوستن به تماس</button>
  </div>
</div>
<!-- ═══════════════ CALL ═══════════════ -->
<div id="call">
  <div class="vwrap">
    <!-- remote stream: refreshed <img> updated by JS at ~4 fps -->
    <img id="remote-img" alt="" src="">
    <!-- local preview -->
    <video id="local-video" autoplay playsinline muted></video>
    <!-- waiting overlay -->
    <div id="ov">
      <div id="sbox" class="sbox" style="display:none">
        <div class="slabel">کد را با طرف مقابل به اشتراک بگذارید</div>
        <div class="rcode" id="rcode">——————</div>
        <div class="sbtns">
          <button class="sbtn" onclick="copyCode()">📋 کد</button>
          <button class="sbtn" onclick="copyLink()">🔗 لینک</button>
        </div>
      </div>
      <div class="ovst">
        <span class="dot"></span>
        <span id="ovmsg">در حال راه‌اندازی…</span>
      </div>
    </div>
  </div>
  <div id="ctrls">
    <button id="bmic" class="ctl cn" onclick="toggleMic()" title="قطع/وصل میکروفون">🎤</button>
    <button id="bcam" class="ctl cn" onclick="toggleCam()" title="دوربین">📷</button>
    <button class="ctl cend" onclick="endCall()" title="پایان تماس">📵</button>
    <button id="bswap" class="ctl cn" onclick="swapViews()" title="جابجایی">🔄</button>
  </div>
</div>
<script>
'use strict';
// ── tuneable constants ────────────────────────────────────────
const JPEG_Q = 0.68;           // lowered
const FRAME_W = 640;
const FRAME_H = 240;
const VIDEO_MS = 220;          // lowered for less delay
const CHUNK_MS = 400;          // FIX: reduced from 600 → lower audio latency floor
const PING_MS = 3000;
const Q_MAX = 10;              // increased buffer
// ── state ─────────────────────────────────────────────────────
const B = location.pathname; // same PHP file handles API
window.CSRF_TOKEN = <?= json_encode(csrf_token()) ?>;
const PLATFORM_CID = <?= json_encode($init_cid) ?>;
const PLATFORM_SESSION_ID = <?= json_encode($init_session_id) ?>;
const PLATFORM_RETURN_URL = <?= json_encode($init_return_url) ?>;
let inCall = false, room = '', myRole = '';
let localStream = null;
let micOn = true, camOn = true, swapped = false;
let partnerOnline = false;
let audioMime = '';
let audioSeq = 0; // seq number of chunks we've pushed
let remoteReq = 0; // highest remote seq we've dispatched a fetch for
let audioQ = []; // {seq, blob} objects waiting to play, kept sorted
let audioPlay = false; // currently playing?
// FIX: track in-flight fetches to avoid duplicate requests for the same chunk
const inFlight = new Set();
// off-screen canvas for frame capture
const cap = document.createElement('canvas');
cap.width = FRAME_W; cap.height = FRAME_H;
const ctx = cap.getContext('2d');
// ── helpers ───────────────────────────────────────────────────
const sleep = ms => new Promise(r => setTimeout(r, ms));
const peer = () => myRole === 'caller' ? 'callee' : 'caller';
const $ = id => document.getElementById(id);
function ovMsg(t) { $('ovmsg').textContent = t; }
function toast(msg, ms = 2600) {
    const el = $('toast');
    el.textContent = msg; el.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('on'), ms);
}
function showErr(h, msg) {
    $('eh').textContent = h; $('ep').textContent = msg;
    $('errbox').style.display = 'flex';
}
function closeErr() { $('errbox').style.display = 'none'; }
// low-level fetch wrapper
async function apiFetch(action, params, body, headers) {
    let url = B + '?api=' + action;
    if (room) url += '&room=' + room;
    if (params) for (const [k,v] of Object.entries(params))
        url += '&' + k + '=' + encodeURIComponent(v);
    const opts = { method: body !== undefined ? 'POST' : 'GET' };
    if (body !== undefined) { opts.body = body; opts.headers = headers || {}; }
    return fetch(url, opts);
}
async function apiJSON(action, params, body, headers) {
    return (await apiFetch(action, params, body, headers)).json();
}
async function platformCallState() {
    if (!PLATFORM_CID || !PLATFORM_SESSION_ID) return null;
    const url = 'api?action=read_state&cid=' + encodeURIComponent(PLATFORM_CID) + '&_=' + Date.now();
    const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
    if (!response.ok) return null;
    return response.json();
}
// ── get camera + mic ──────────────────────────────────────────
async function getMedia() {
    try {
        localStream = await navigator.mediaDevices.getUserMedia({
            video: { width:{ideal:640}, height:{ideal:480}, facingMode:'user' },
            audio: true
        });
        $('local-video').srcObject = localStream;
        return true;
    } catch(e) {
        const denied = /NotAllowed|PermissionDenied/.test(e.name);
        showErr(
            denied ? 'دسترسی به دوربین/میکروفون رد شد' : 'خطای رسانه',
            denied ? 'لطفاً دسترسی به دوربین و میکروفون را در مرورگر خود فعال کنید، سپس صفحه را رفرش کنید.'
                   : 'دوربین یا میکروفون باز نشد: ' + e.message
        );
        return false;
    }
}
// ── create room ───────────────────────────────────────────────
async function createCall() {
    if (!await getMedia()) return;
    let d;
    try { d = await apiJSON('create'); } catch(e) {
        showErr('خطای شبکه', 'سرور در دسترس نیست: ' + e.message); return;
    }
    if (d.error) {
        showErr('خطای سرور', d.error); return;
    }
    room = d.room; myRole = 'caller'; inCall = true;
    showCallScreen();
    $('rcode').textContent = room;
    $('sbox').style.display = '';
    ovMsg('منتظر طرف مقابل…');
    startAll();
}
// ── join room ─────────────────────────────────────────────────
async function joinCall(roleOverride) {
    const code = $('cin').value.trim().toUpperCase();
    if (code.length < 4) { showErr('کد نادرست', 'لطفاً کد ۶ کاراکتری اتاق را وارد کنید.'); return; }
    if (!await getMedia()) return;
    room = code; myRole = roleOverride === 'caller' ? 'caller' : 'callee'; inCall = true;
    showCallScreen();
    ovMsg('در حال اتصال…');
    try {
        const m = await apiJSON('meta');
        if (m.error) {
            showErr('اتاق پیدا نشد', 'اتاقی با کد «' + room + '» یافت نشد. کد را بررسی کنید.');
            endCall(); return;
        }
    } catch(e) {
        showErr('خطای شبکه', 'سرور در دسترس نیست: ' + e.message);
        endCall(); return;
    }
    startAll();
}
function showCallScreen() {
    $('home').style.display = 'none';
    $('call').style.display = 'flex';
}
// ── start all background loops ────────────────────────────────
async function startAll() {
    try {
        const m = await apiJSON('meta');
        remoteReq = m[peer() + '_audio_seq'] || 0;
    } catch (_) {}
    pingLoop();
    videoPushLoop();
    videoPullLoop();
    startAudioPush();
    audioPullLoop();
    platformStateLoop();
}
async function platformStateLoop() {
    if (!PLATFORM_CID || !PLATFORM_SESSION_ID) return;
    while (inCall) {
        try {
            const payload = await platformCallState();
            const call = payload && payload.current_call;
            const status = String(call && call.status || '');
            const sessionId = String(call && call.session_id || '');
            if (!call || sessionId !== PLATFORM_SESSION_ID || status === 'ended' || status === 'declined') {
                toast('تماس پایان یافت', 1200);
                endCall();
                return;
            }
        } catch (_) {}
        await sleep(1400);
    }
}
// ── partner detection (ping) ──────────────────────────────────
async function pingLoop() {
    while (inCall) {
        try {
            const d = await apiJSON('ping', { role: myRole }, ' ', {'Content-Type':'text/plain'});
            if (d.partner_online && !partnerOnline) {
                partnerOnline = true;
                const ov = $('ov');
                ov.classList.add('fade');
                setTimeout(() => ov.classList.add('gone'), 450);
                toast('✅ طرف مقابل متصل شد', 3000);
            } else if (!d.partner_online && partnerOnline) {
                partnerOnline = false;
                const ov = $('ov');
                ov.classList.remove('gone', 'fade');
                ovMsg('طرف مقابل قطع شد…');
                toast('⚠️ طرف مقابل قطع شد', 4000);
            }
        } catch (_) {}
        await sleep(PING_MS);
    }
}
// ── video push (local cam → server) ──────────────────────────
async function videoPushLoop() {
    const lv = $('local-video');
    while (inCall) {
        const t = Date.now();
        try {
            if (lv.videoWidth > 0) {
                const ratio = lv.videoWidth / lv.videoHeight;
                const capW = 320;
                const capH = Math.round(capW / ratio);
                if (cap.width !== capW || cap.height !== capH) {
                    cap.width = capW; cap.height = capH;
                }
                ctx.drawImage(lv, 0, 0, capW, capH);
                const blob = await new Promise(res =>
                    cap.toBlob(res, 'image/jpeg', JPEG_Q)
                );
                if (blob && inCall) {
                    apiFetch('push_video', { role: myRole }, blob,
                        { 'Content-Type': 'image/jpeg' }).catch(() => {});
                }
            }
        } catch (_) {}
        const wait = VIDEO_MS - (Date.now() - t);
        if (wait > 0) await sleep(wait);
    }
}
// ── video pull (server → remote-img) ─────────────────────────
async function videoPullLoop() {
    const img = $('remote-img');
    while (inCall) {
        const t = Date.now();
        try {
            const r = await apiFetch('pull_video', { from: peer(), t: Date.now() });
            if (r.ok) {
                const blob = await r.blob();
                const url = URL.createObjectURL(blob);
                const old = img.src;
                img.src = url;
                if (old && old.startsWith('blob:')) URL.revokeObjectURL(old);
            }
        } catch (_) {}
        const elapsed = Date.now() - t;
        if (elapsed < 180) await sleep(180 - elapsed);
    }
}
// ── audio push (local mic → server as sequential chunks) ─────
function detectMime() {
    const types = [
        'audio/webm;codecs=opus', 'audio/ogg;codecs=opus',
        'audio/webm', 'audio/ogg', 'audio/mp4'
    ];
    for (const t of types) if (MediaRecorder.isTypeSupported(t)) return t;
    return '';
}
function startAudioPush() {
    audioMime = detectMime();
    if (!audioMime) { console.warn('[audio] No supported MIME — audio disabled'); return; }
    recordChunk();
}
function recordChunk() {
    if (!inCall || !localStream) return;
    const tracks = localStream.getAudioTracks();
    if (!tracks.length) return;
    const stream = new MediaStream(tracks);
    let rec;
    try {
        rec = new MediaRecorder(stream, { mimeType: audioMime, audioBitsPerSecond: 48000 });
    } catch(_) {
        rec = new MediaRecorder(stream);
        audioMime = rec.mimeType;
    }
    rec.ondataavailable = async (e) => {
        if (e.data && e.data.size > 100 && inCall) {
            audioSeq++;
            try {
                await apiFetch('push_audio',
                    { role: myRole, seq: audioSeq },
                    e.data,
                    { 'Content-Type': audioMime }
                );
            } catch (_) {}
        }
        if (inCall) setTimeout(recordChunk, 10);
    };
    rec.start();
    setTimeout(() => { if (rec.state === 'recording') rec.stop(); }, CHUNK_MS);
}
// ── audio pull - fixed: ordered playback + retry on failure ───
async function audioPullLoop() {
    while (inCall) {
        try {
            const m = await apiJSON('meta');
            if (!m.error) {
                const remoteSeq = m[peer() + '_audio_seq'] || 0;
                // FIX: if we've fallen too far behind, skip ahead to stay near live
                if (remoteSeq - remoteReq > Q_MAX + 8) {
                    remoteReq = remoteSeq - 3;
                    audioQ = [];
                    inFlight.clear();
                }
                // FIX: dispatch fetches only for seqs not already in-flight
                // count = audioQ items already received + fetches currently running
                while (remoteReq < remoteSeq &&
                       (audioQ.length + inFlight.size) < Q_MAX) {
                    remoteReq++;
                    inFlight.add(remoteReq);
                    fetchChunk(remoteReq); // fire-and-forget; inFlight prevents duplicates
                }
            }
        } catch (_) {}
        await sleep(100);   // faster polling to fix one-sided voice
    }
}
// FIX: retry up to 4 times on any failure (handles the PHP race condition
// fallback and transient network errors). Stores {seq, blob} and sorts
// audioQ so chunks always play in the correct order even if they arrive late.
async function fetchChunk(seq) {
    for (let attempt = 0; attempt < 4 && inCall; attempt++) {
        if (attempt > 0) await sleep(150); // brief back-off before retry
        try {
            const r = await apiFetch('pull_audio', { from: peer(), seq });
            if (r.ok) {
                const blob = await r.blob();
                inFlight.delete(seq);
                if (blob.size > 60 && inCall) {
                    audioQ.push({ seq, blob });
                    // FIX: keep queue sorted so out-of-order arrivals play correctly
                    audioQ.sort((a, b) => a.seq - b.seq);
                    if (!audioPlay) playNext();
                }
                return;
            }
        } catch (_) {}
    }
    // give up after 4 attempts — remove from in-flight so the slot is freed
    inFlight.delete(seq);
}
// FIX: updated to work with {seq, blob} objects in audioQ
function playNext() {
    if (!audioQ.length || !inCall) { audioPlay = false; return; }
    audioPlay = true;
    const item = audioQ.shift();
    const url = URL.createObjectURL(item.blob);
    const aud = new Audio(url);
    aud.onended = () => { URL.revokeObjectURL(url); playNext(); };
    aud.onerror = () => { URL.revokeObjectURL(url); playNext(); };
    aud.play().catch(() => { URL.revokeObjectURL(url); playNext(); });
}
// ── controls ─────────────────────────────────────────────────
function toggleMic() {
    micOn = !micOn;
    localStream?.getAudioTracks().forEach(t => t.enabled = micOn);
    $('bmic').textContent = micOn ? '🎤' : '🔇';
    $('bmic').className = 'ctl ' + (micOn ? 'cn' : 'coff');
    toast(micOn ? 'میکروفون روشن' : 'میکروفون قطع');
}
function toggleCam() {
    camOn = !camOn;
    localStream?.getVideoTracks().forEach(t => t.enabled = camOn);
    $('bcam').textContent = camOn ? '📷' : '🚫';
    $('bcam').className = 'ctl ' + (camOn ? 'cn' : 'coff');
    toast(camOn ? 'دوربین روشن' : 'دوربین خاموش');
}
function swapViews() {
    swapped = !swapped;
    const lv = $('local-video'), ri = $('remote-img');
    if (swapped) {
        Object.assign(lv.style, {position:'absolute',inset:'0',width:'100%',
            height:'100%',borderRadius:'0',border:'none',zIndex:'1'});
        Object.assign(ri.style, {position:'absolute',bottom:'14px',right:'14px',
            width:'130px',height:'90px',objectFit:'cover',borderRadius:'10px',
            border:'2px solid rgba(255,255,255,.14)',zIndex:'2'});
    } else {
        lv.removeAttribute('style'); ri.removeAttribute('style');
    }
}
function notifyPlatformCallEnded() {
    if (!PLATFORM_CID || !PLATFORM_SESSION_ID) return;
    try {
        const body = new FormData();
        body.set('action', 'call_end');
        body.set('csrf_token', window.CSRF_TOKEN || '');
        body.set('cid', PLATFORM_CID);
        body.set('session_id', PLATFORM_SESSION_ID);
        if (navigator.sendBeacon) {
            navigator.sendBeacon('api', body);
            return;
        }
        fetch('api', { method: 'POST', body, credentials: 'same-origin', keepalive: true }).catch(() => {});
    } catch (_) {}
}
window.addEventListener('pagehide', () => { if (inCall) notifyPlatformCallEnded(); });
function endCall(options) {
    const shouldReturnToChat = !(options && options.skipReturn) && !!PLATFORM_RETURN_URL;
    notifyPlatformCallEnded();
    inCall = false;
    localStream?.getTracks().forEach(t => t.stop());
    localStream = null;
    $('local-video').srcObject = null;
    const ri = $('remote-img');
    if (ri.src?.startsWith('blob:')) URL.revokeObjectURL(ri.src);
    ri.src = '';
    audioQ = []; audioPlay = false; audioSeq = 0; remoteReq = 0;
    inFlight.clear(); // FIX: release all pending chunk fetches on hang-up
    swapped = false; micOn = true; camOn = true; partnerOnline = false;
    $('local-video').removeAttribute('style');
    $('remote-img').removeAttribute('style');
    $('bmic').textContent = '🎤'; $('bmic').className = 'ctl cn';
    $('bcam').textContent = '📷'; $('bcam').className = 'ctl cn';
    $('call').style.display = 'none';
    $('home').style.display = 'flex';
    $('ov').classList.remove('gone','fade');
    $('sbox').style.display = 'none';
    room = ''; myRole = '';
    if (shouldReturnToChat) {
        window.location.href = PLATFORM_RETURN_URL;
    }
}
function copyCode() {
    navigator.clipboard.writeText(room)
        .then(() => toast('کد کپی شد: ' + room))
        .catch(() => toast('کد: ' + room, 5000));
}
function copyLink() {
    const url = location.origin + location.pathname + '?room=' + room;
    navigator.clipboard.writeText(url)
        .then(() => toast('لینک کپی شد!'))
        .catch(() => toast(url, 7000));
}
// ── auto-join from URL ?room=XXXXXX ──────────────────────────
(function(){
    const r = <?= json_encode($init_room) ?>;
    const role = <?= json_encode($init_role) ?>;
    const autostart = <?= json_encode($init_autostart) ?>;
    if (r) {
        $('cin').value = r;
        if (autostart && role) {
            setTimeout(() => joinCall(role), 120);
        } else {
            setTimeout(() => { if (confirm('می‌خواهید به اتاق ' + r + ' بپیوندید؟')) joinCall(); }, 300);
        }
    }
})();
</script>
</body>
</html>
