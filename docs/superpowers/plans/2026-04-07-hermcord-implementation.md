# HermCord Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local-first, Discord-shaped command center for the Hermes agent, forking TealClaw's proven engine into a server/channel/thread layout.

**Architecture:** Single HTML file (forked from TealClaw), vanilla JS/CSS, no build step. PWA on Cloudflare Pages. Storage via localStorage (config) + IndexedDB (messages per channel). Multi-provider AI routing carried over from TealClaw. Skill system replaces hardcoded tc-actions.

**Tech Stack:** Vanilla HTML/CSS/JS, Cloudflare Pages, Service Worker, IndexedDB, WebSocket (OpenClaw gateway), Ollama (local models)

**Security note:** All user-generated text is escaped via `esc()` (HTML entity encoding) before rendering. Markdown output follows TealClaw's proven pattern. Consider adding DOMPurify in a future iteration for defense-in-depth.

**Reference codebase:** TealClaw at `/Users/snailmac/tealclaw/index.html` — key line numbers: CSS (35-1247), HTML body (1250-1772), Script (1773-20310), renderMd (1988), getK/setK (2280), ConvDB (2557), PROVIDERS (2945), renderChat (6140), transcribe (8188), speakGroq (8492), parseTcActions (11148), send (14259), CONFIG_KEYS (17314), SW registration (20046).

---

## File Structure

```
HermCord/
├── index.html              ← The entire app (forked from TealClaw, reshaped)
├── sw.js                   ← Service Worker (adapted from TealClaw)
├── manifest.json           ← PWA manifest (HermCord branding)
├── skills/
│   ├── chatskill.md        ← Master skill index for the agent
│   ├── chat/
│   │   └── messaging.md
│   ├── agent/
│   │   ├── sessions.md
│   │   └── models.md
│   └── system/
│       └── commands.md
└── docs/
    └── superpowers/
        ├── specs/
        │   └── 2026-04-07-hermcord-design.md
        └── plans/
            └── 2026-04-07-hermcord-implementation.md
```

---

## Task 1: Bootstrap — PWA Shell & Manifest

**Files:**
- Create: `manifest.json`
- Create: `sw.js`
- Create: `index.html` (shell with three-column layout)

Creates PWA infrastructure with HermCord branding and the full three-column layout (server rail, channel sidebar, chat area). No functionality yet — just DOM, CSS, and PWA registration.

- [ ] **Step 1: Create manifest.json**

```json
{
  "name": "HermCord",
  "short_name": "HermCord",
  "description": "Hermes command center — local-first agent interface",
  "start_url": "/",
  "id": "/",
  "scope": "/",
  "display": "standalone",
  "background_color": "#111111",
  "theme_color": "#0d9488",
  "orientation": "any",
  "lang": "en",
  "categories": ["productivity", "utilities"],
  "icons": [
    { "src": "/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
    { "src": "/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable" }
  ],
  "shortcuts": [
    { "name": "New Thread", "url": "/?action=new", "description": "Start a new conversation thread" },
    { "name": "Settings", "url": "/?action=settings", "description": "Open settings" }
  ]
}
```

- [ ] **Step 2: Create sw.js**

Adapted from TealClaw's service worker. Changed cache name, network-first for navigation with offline fallback to cached root.

```javascript
const CACHE = 'hermcord-v1';
const ASSETS = ['/manifest.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('message', e => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', e => {
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/')));
    return;
  }
  if (
    e.request.url.includes('/api/') ||
    e.request.url.includes('/v1/') ||
    e.request.url.includes('localhost:') ||
    e.request.url.includes('127.0.0.1')
  ) {
    return;
  }
  e.respondWith((async () => {
    if (e.request.method !== 'GET') return fetch(e.request);
    const url = new URL(e.request.url);
    const sameOrigin = url.origin === self.location.origin;
    const dest = e.request.destination;
    const isStatic = dest === 'script' || dest === 'style' || dest === 'image' || dest === 'font' || dest === 'manifest';
    if (!sameOrigin || !isStatic) return fetch(e.request);
    const cached = await caches.match(e.request, { ignoreSearch: true });
    if (cached) return cached;
    const res = await fetch(e.request);
    if (res && res.ok && res.type === 'basic') {
      const cache = await caches.open(CACHE);
      cache.put(e.request, res.clone());
    }
    return res;
  })());
});
```

- [ ] **Step 3: Create index.html**

Full three-column layout with all CSS and HTML structure. The CSS includes: theme variables (ported from TealClaw lines 36-63), server rail, channel sidebar, chat area, messages, input bar, session embeds, thread indicators, typing indicator, settings sheet, markdown content, drag-drop overlay, attachment previews, and responsive breakpoints. The HTML has: server rail with home icon, channel sidebar with header/list/user-panel, main chat area with header/connection-bar/messages/typing/input, settings sheet overlay, drag overlay, and hidden file input.

The script section contains only helpers (`$`, `on`, `esc`) and service worker registration.

Reference the mockup at `.superpowers/brainstorm/64262-1775587466/content/hermcord-layout.html` for visual design. The CSS in this task is the production version of that mockup's styles, using TealClaw's CSS variable system.

Key CSS from TealClaw to port:
- `:root` variables (line 36-44)
- `[data-theme="dark"]` (line 46-53) — adjusted for HermCord's darker bg (#111 root)
- `[data-theme="light"]` (line 55-63)
- Reset and body (line 64-66)

New CSS for HermCord (not in TealClaw):
- `.server-rail` — 72px vertical icon strip
- `.channel-sidebar` — 240px channel list
- `.channel`, `.thread-item` — navigation items
- `.message`, `.msg-avatar`, `.msg-body` — Discord-style messages
- `.session-embed` — rich session status cards
- `.thread-spawn` — thread branch indicators
- `.conn-bar` — model/connection status strip

```html
<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <meta name="color-scheme" content="dark light">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <meta name="theme-color" content="#0d9488">
  <title>HermCord</title>
  <link rel="manifest" href="/manifest.json">
  <style>
    :root {
      --t: 0.2s;
      --r-sm: 8px; --r-md: 12px; --r-lg: 20px;
      --font: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', system-ui, sans-serif;
      --mono: 'SF Mono', 'Fira Code', Menlo, monospace;
      --teal: #0d9488; --teal-dim: rgba(13,148,136,0.12); --teal-hover: #0f766e;
      --sat: env(safe-area-inset-top, 0px); --sab: env(safe-area-inset-bottom, 0px);
      --sal: env(safe-area-inset-left, 0px); --sar: env(safe-area-inset-right, 0px);
    }
    [data-theme="dark"] {
      --bg-root: #111; --bg-1: #1e1e1e; --bg-2: #1a1a1a; --bg-card: #2a2a2a;
      --bg-hover: #303030; --bg-input: #2a2a2a; --bg-overlay: rgba(0,0,0,0.85);
      --border: #2a2a2a; --border-2: #333;
      --text: #e0e0e0; --text-2: #999; --text-3: #666;
      --ok: #22c55e; --err: #ef4444; --warn: #f59e0b;
      --shadow: 0 1px 3px rgba(0,0,0,0.2);
    }
    [data-theme="light"] {
      --bg-root: #f0f0f0; --bg-1: #e8e8e8; --bg-2: #eee; --bg-card: #f5f5f5;
      --bg-hover: #e3e3e3; --bg-input: #eaeaea; --bg-overlay: rgba(240,240,240,0.95);
      --border: #d5d5d5; --border-2: #c4c4c4;
      --text: #1a1a1a; --text-2: #5a5a5a; --text-3: #606060;
      --ok: #16a34a; --err: #dc2626; --warn: #d97706;
      --shadow: 0 1px 3px rgba(0,0,0,0.08);
    }
    *,*::before,*::after { margin:0; padding:0; box-sizing:border-box }
    html, body { overscroll-behavior:none; overflow:hidden }
    body {
      background: var(--bg-root); color: var(--text); font-family: var(--font);
      height: 100vh; height: 100dvh; line-height: 1.5;
      -webkit-font-smoothing: antialiased; display: flex;
    }
    .server-rail {
      width: 72px; background: var(--bg-root); display: flex; flex-direction: column;
      align-items: center; padding: 12px 0; gap: 8px;
      border-right: 1px solid var(--border); flex-shrink: 0; overflow-y: auto;
    }
    .server-rail::-webkit-scrollbar { display: none }
    .server-icon {
      width: 48px; height: 48px; border-radius: 24px; display: flex;
      align-items: center; justify-content: center; font-size: 20px;
      cursor: pointer; transition: border-radius var(--t), background var(--t);
      position: relative; color: var(--text); background: var(--bg-card); flex-shrink: 0; user-select: none;
    }
    .server-icon:hover, .server-icon.active { border-radius: 16px }
    .server-icon.active::before {
      content: ''; position: absolute; left: -12px; width: 4px; height: 32px;
      background: var(--teal); border-radius: 0 4px 4px 0;
    }
    .server-icon.home { background: var(--teal); color: white; font-weight: 700 }
    .server-divider { width: 32px; height: 2px; background: var(--border); border-radius: 1px; flex-shrink: 0 }
    .server-add {
      width: 48px; height: 48px; border-radius: 24px; display: flex;
      align-items: center; justify-content: center; font-size: 24px;
      cursor: pointer; color: var(--ok); background: var(--bg-card);
      transition: border-radius var(--t), background var(--t), color var(--t); flex-shrink: 0;
    }
    .server-add:hover { border-radius: 16px; background: var(--ok); color: white }
    .channel-sidebar {
      width: 240px; background: var(--bg-1); display: flex; flex-direction: column;
      border-right: 1px solid var(--border); flex-shrink: 0;
    }
    .server-header {
      padding: 16px; border-bottom: 1px solid var(--border);
      font-weight: 700; font-size: 15px; display: flex; align-items: center; gap: 8px; flex-shrink: 0;
    }
    .channel-list { flex: 1; overflow-y: auto; padding: 8px 0 }
    .channel-list::-webkit-scrollbar { width: 4px }
    .channel-list::-webkit-scrollbar-thumb { background: var(--border); border-radius: 2px }
    .channel-category {
      padding: 16px 16px 4px; font-size: 11px; font-weight: 700;
      text-transform: uppercase; letter-spacing: 0.5px; color: var(--text-3);
    }
    .channel {
      display: flex; align-items: center; padding: 6px 16px; gap: 8px;
      cursor: pointer; color: var(--text-2); font-size: 14px;
      transition: background 0.1s, color 0.1s; border-radius: 4px; margin: 0 8px;
    }
    .channel:hover { background: var(--bg-hover); color: var(--text) }
    .channel.active { background: var(--bg-card); color: #fff }
    .channel .hash { color: var(--text-3); font-size: 18px; font-weight: 300 }
    .channel .unread {
      margin-left: auto; background: var(--teal); color: white;
      font-size: 11px; padding: 1px 6px; border-radius: 8px; font-weight: 700;
    }
    .channel .status-dot {
      margin-left: auto; width: 8px; height: 8px; border-radius: 50%;
      background: var(--ok); animation: pulse 2s infinite;
    }
    @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
    .thread-list { padding-left: 24px }
    .thread-item {
      display: flex; align-items: center; padding: 4px 16px; gap: 6px;
      cursor: pointer; color: var(--text-3); font-size: 13px; border-radius: 4px; margin: 0 8px;
    }
    .thread-item:hover { color: var(--text); background: var(--bg-hover) }
    .thread-item.active { color: var(--text); background: var(--bg-card) }
    .thread-item .thread-icon { font-size: 10px; color: var(--text-3) }
    .user-panel {
      padding: 12px 16px; border-top: 1px solid var(--border);
      display: flex; align-items: center; gap: 10px; background: var(--bg-2); flex-shrink: 0;
    }
    .user-avatar {
      width: 32px; height: 32px; border-radius: 50%; background: var(--teal);
      display: flex; align-items: center; justify-content: center;
      font-size: 14px; font-weight: 700; color: white;
    }
    .user-info { flex: 1 }
    .user-name { font-size: 13px; font-weight: 600 }
    .user-status { font-size: 11px; color: var(--ok) }
    .chat-area { flex: 1; display: flex; flex-direction: column; min-width: 0 }
    .chat-header {
      padding: 12px 16px; border-bottom: 1px solid var(--border);
      display: flex; align-items: center; gap: 10px; background: var(--bg-1); flex-shrink: 0;
    }
    .chat-header .hash { color: var(--text-3); font-size: 22px }
    .chat-header-title { font-weight: 700; font-size: 15px }
    .chat-header-desc {
      color: var(--text-2); font-size: 13px; margin-left: 8px;
      padding-left: 12px; border-left: 1px solid var(--border-2);
    }
    .header-actions { margin-left: auto; display: flex; gap: 4px }
    .header-btn {
      background: none; border: none; color: var(--text-2); font-size: 16px;
      cursor: pointer; padding: 6px 8px; border-radius: 4px;
    }
    .header-btn:hover { color: var(--text); background: var(--bg-card) }
    .conn-bar {
      padding: 4px 16px; font-size: 11px; display: flex; align-items: center;
      gap: 6px; background: var(--bg-2); border-bottom: 1px solid var(--border); flex-shrink: 0;
    }
    .conn-dot { width: 6px; height: 6px; border-radius: 50% }
    .conn-dot.online { background: var(--ok) }
    .conn-dot.offline { background: var(--err) }
    .conn-label { color: var(--text-2) }
    .conn-model { color: var(--teal); font-weight: 600 }
    .messages {
      flex: 1; overflow-y: auto; padding: 16px; display: flex;
      flex-direction: column; gap: 2px;
    }
    .messages::-webkit-scrollbar { width: 6px }
    .messages::-webkit-scrollbar-thumb { background: var(--border); border-radius: 3px }
    .message { display: flex; gap: 12px; padding: 4px 8px; border-radius: 4px }
    .message:hover { background: rgba(255,255,255,0.02) }
    .msg-avatar {
      width: 40px; height: 40px; border-radius: 50%; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
      font-size: 16px; font-weight: 700; color: white;
    }
    .msg-avatar.hermes { background: var(--teal) }
    .msg-avatar.user { background: #6366f1 }
    .msg-avatar.system { background: var(--bg-card) }
    .msg-avatar.clawhip { background: var(--warn) }
    .msg-body { flex: 1; min-width: 0 }
    .msg-header { display: flex; align-items: baseline; gap: 8px; margin-bottom: 2px }
    .msg-author { font-weight: 700; font-size: 14px }
    .msg-author.hermes { color: var(--teal) }
    .msg-author.clawhip { color: var(--warn) }
    .msg-author.user-color { color: #818cf8 }
    .msg-badge { font-size: 10px; padding: 1px 5px; border-radius: 3px; font-weight: 600 }
    .msg-badge.bot { background: #5865F2; color: white }
    .msg-badge.agent { background: var(--teal); color: white }
    .msg-time { font-size: 11px; color: var(--text-3) }
    .msg-text { font-size: 14px; line-height: 1.5; color: var(--text) }
    .msg-text code {
      background: var(--bg-card); padding: 1px 6px; border-radius: 3px;
      font-size: 13px; color: var(--teal); font-family: var(--mono);
    }
    .msg-text pre {
      background: var(--bg-2); padding: 12px; border-radius: var(--r-md);
      overflow-x: auto; margin: 8px 0; font-size: 13px; font-family: var(--mono);
      border: 1px solid var(--border);
    }
    .msg-text .mention {
      background: var(--teal-dim); color: var(--teal); padding: 0 2px;
      border-radius: 3px; font-weight: 600;
    }
    .model-tag {
      font-size: 10px; padding: 1px 5px; border-radius: 3px;
      background: var(--bg-card); color: var(--text-2); font-family: var(--mono);
    }
    .session-embed {
      margin-top: 6px; padding: 10px 12px; background: var(--bg-2);
      border-radius: var(--r-md); border-left: 3px solid var(--warn); font-size: 13px;
    }
    .session-embed .session-title {
      font-weight: 700; color: var(--warn); margin-bottom: 4px;
      display: flex; align-items: center; gap: 6px;
    }
    .session-embed .session-status { color: var(--ok); font-size: 12px }
    .session-embed .session-log {
      color: var(--text-2); font-family: var(--mono); font-size: 12px;
      margin-top: 4px; padding: 6px 8px; background: var(--bg-root);
      border-radius: 4px; max-height: 120px; overflow-y: auto;
    }
    .thread-spawn {
      margin-top: 6px; padding: 6px 10px; background: var(--bg-2);
      border-radius: 6px; border-left: 3px solid var(--teal);
      font-size: 13px; color: var(--text-2); cursor: pointer;
      display: flex; align-items: center; gap: 6px;
    }
    .thread-spawn:hover { background: var(--bg-card); color: var(--text) }
    .thread-spawn .count { color: var(--teal); font-weight: 600 }
    .inline-app { margin-top: 8px; border-radius: var(--r-md); overflow: hidden; border: 1px solid var(--border) }
    .inline-app-header {
      background: var(--bg-2); padding: 6px 10px; font-size: 12px;
      color: var(--text-2); display: flex; align-items: center; gap: 6px;
    }
    .inline-app-body { background: var(--bg-root); min-height: 80px }
    .inline-app-body iframe { width: 100%; border: none; min-height: 120px }
    .typing-indicator {
      padding: 4px 16px 8px; font-size: 12px; color: var(--text-2); flex-shrink: 0; display: none;
    }
    .typing-indicator.active { display: block }
    .typing-indicator .dots { display: inline-flex; gap: 2px; margin-right: 4px }
    .typing-indicator .dot {
      width: 4px; height: 4px; border-radius: 50%; background: var(--teal);
      animation: typingBounce 1.4s infinite;
    }
    .typing-indicator .dot:nth-child(2) { animation-delay: 0.2s }
    .typing-indicator .dot:nth-child(3) { animation-delay: 0.4s }
    @keyframes typingBounce { 0%,60%,100%{transform:translateY(0)} 30%{transform:translateY(-4px)} }
    .input-bar { padding: 0 16px 16px; flex-shrink: 0 }
    .attach-preview { display: flex; gap: 8px; padding: 8px 16px; overflow-x: auto; flex-shrink: 0 }
    .attach-preview:empty { display: none }
    .attach-thumb { width: 60px; height: 60px; border-radius: var(--r-sm); object-fit: cover; border: 1px solid var(--border) }
    .attach-item { position: relative }
    .attach-remove {
      position: absolute; top: -4px; right: -4px; width: 18px; height: 18px;
      border-radius: 50%; background: var(--err); color: white; border: none;
      font-size: 12px; cursor: pointer; display: flex; align-items: center; justify-content: center;
    }
    .input-container {
      background: var(--bg-input); border-radius: var(--r-md);
      display: flex; align-items: flex-end; padding: 4px;
    }
    .input-actions { display: flex; gap: 2px; padding: 6px 4px }
    .input-btn {
      background: none; border: none; color: var(--text-2); font-size: 18px;
      cursor: pointer; padding: 4px 6px; border-radius: 4px;
    }
    .input-btn:hover { color: var(--text); background: var(--bg-hover) }
    .input-field {
      flex: 1; background: none; border: none; color: var(--text);
      font-size: 14px; padding: 10px 8px; outline: none;
      font-family: inherit; resize: none; line-height: 1.4;
    }
    .input-field::placeholder { color: var(--text-3) }
    .send-btn {
      background: var(--teal); border: none; color: white;
      width: 32px; height: 32px; border-radius: 50%; cursor: pointer;
      display: flex; align-items: center; justify-content: center; font-size: 16px;
      transition: background var(--t);
    }
    .send-btn:hover { background: var(--teal-hover) }
    .md-content { line-height: 1.6 }
    .md-content p { margin-bottom: 8px }
    .md-content p:last-child { margin-bottom: 0 }
    .md-content ul, .md-content ol { padding-left: 20px; margin-bottom: 8px }
    .md-content blockquote {
      border-left: 3px solid var(--teal); padding: 4px 12px; margin: 8px 0; color: var(--text-2);
    }
    .md-content table { border-collapse: collapse; margin: 8px 0; width: 100%; font-size: 13px }
    .md-content th, .md-content td { border: 1px solid var(--border); padding: 6px 10px; text-align: left }
    .md-content th { background: var(--bg-card); font-weight: 600 }
    .md-content img { max-width: 100%; border-radius: var(--r-md); margin: 8px 0 }
    .md-content a { color: var(--teal); text-decoration: underline }
    .sheet-overlay {
      position: fixed; inset: 0; z-index: 500; background: var(--bg-overlay);
      display: none; align-items: center; justify-content: center; backdrop-filter: blur(4px);
    }
    .sheet-overlay.open { display: flex }
    .sheet {
      background: var(--bg-1); border: 1px solid var(--border);
      border-radius: var(--r-lg); max-width: 520px; width: 92%;
      max-height: 80vh; display: flex; flex-direction: column;
      box-shadow: 0 8px 32px rgba(0,0,0,0.4);
    }
    .sheet-title {
      padding: 16px 20px 12px; border-bottom: 1px solid var(--border);
      font-weight: 700; font-size: 15px; display: flex; align-items: center;
      justify-content: space-between; flex-shrink: 0;
    }
    .sheet-body { flex: 1; overflow-y: auto; padding: 16px 20px }
    .sheet-close {
      width: 28px; height: 28px; border-radius: 50%; border: none;
      background: var(--bg-input); color: var(--text-2); font-size: 16px;
      cursor: pointer; display: flex; align-items: center; justify-content: center;
    }
    .sheet-close:hover { background: var(--err); color: #fff }
    .gm-field { margin-bottom: 12px }
    .gm-field label { display: block; font-size: 12px; font-weight: 600; margin-bottom: 4px; color: var(--text-2) }
    .gm-field input, .gm-field select, .gm-field textarea {
      width: 100%; padding: 8px 10px; background: var(--bg-input);
      border: 1px solid var(--border); border-radius: var(--r-sm);
      color: var(--text); font-size: 13px; font-family: inherit; outline: none;
    }
    .gm-field input:focus, .gm-field select:focus, .gm-field textarea:focus { border-color: var(--teal) }
    .gm-toggle {
      display: flex; align-items: center; justify-content: space-between; padding: 8px 0; cursor: pointer;
    }
    .gm-toggle-track {
      width: 36px; height: 20px; border-radius: 10px; background: var(--border);
      position: relative; transition: background var(--t);
    }
    .gm-toggle-track.on { background: var(--teal) }
    .gm-toggle-thumb {
      width: 16px; height: 16px; border-radius: 50%; background: white;
      position: absolute; top: 2px; left: 2px; transition: left var(--t);
    }
    .gm-toggle-track.on .gm-toggle-thumb { left: 18px }
    .drag-overlay {
      position: fixed; inset: 0; z-index: 999; background: rgba(13,148,136,0.15);
      border: 3px dashed var(--teal); display: none; align-items: center;
      justify-content: center; font-size: 18px; font-weight: 700; color: var(--teal);
      pointer-events: none;
    }
    .drag-overlay.active { display: flex }
    @media (max-width: 768px) {
      .server-rail { width: 56px }
      .server-icon { width: 40px; height: 40px; font-size: 16px }
      .channel-sidebar { width: 200px }
      .chat-header-desc { display: none }
    }
    @media (max-width: 600px) {
      .channel-sidebar { display: none }
      .channel-sidebar.open { display: flex; position: fixed; left: 56px; top: 0; bottom: 0; z-index: 200 }
    }
  </style>
</head>
<body>
  <nav class="server-rail" id="serverRail">
    <div class="server-icon home active" data-server="local" title="Hermes Local">H</div>
    <div class="server-divider"></div>
    <div class="server-add" title="Add Server">+</div>
  </nav>
  <aside class="channel-sidebar" id="channelSidebar">
    <div class="server-header" id="serverHeader"><span>&#x26A1;</span> Hermes Local</div>
    <div class="channel-list" id="channelList"></div>
    <div class="user-panel">
      <div class="user-avatar" id="userAvatar">E</div>
      <div class="user-info">
        <div class="user-name" id="userName">Eric</div>
        <div class="user-status" id="userStatus">Online</div>
      </div>
    </div>
  </aside>
  <main class="chat-area" id="chatArea">
    <div class="chat-header" id="chatHeader">
      <span class="hash">#</span>
      <span class="chat-header-title" id="chatTitle">hermes</span>
      <span class="chat-header-desc" id="chatDesc">Main agent channel</span>
      <div class="header-actions">
        <button class="header-btn" id="btnVoice" title="Voice">&#x1f3a4;</button>
        <button class="header-btn" id="btnSearch" title="Search">&#x1f50d;</button>
        <button class="header-btn" id="btnSettings" title="Settings">&#x2699;</button>
      </div>
    </div>
    <div class="conn-bar" id="connBar">
      <span class="conn-dot online" id="connDot"></span>
      <span class="conn-label">Hermes via</span>
      <span class="conn-model" id="connModel">not connected</span>
    </div>
    <div class="messages" id="messages" role="log" aria-live="polite"></div>
    <div class="typing-indicator" id="typingIndicator">
      <span class="dots"><span class="dot"></span><span class="dot"></span><span class="dot"></span></span>
      <strong style="color:var(--teal)">Hermes</strong> is thinking...
    </div>
    <div class="input-bar">
      <div class="attach-preview" id="attachPreview"></div>
      <div class="input-container">
        <div class="input-actions">
          <button class="input-btn" id="btnAttach" title="Attach file">&#x1f4ce;</button>
        </div>
        <textarea class="input-field" id="textIn" rows="1" placeholder="Message #hermes  —  /help /models /spawn"></textarea>
        <div class="input-actions">
          <button class="input-btn" id="btnMic" title="Voice input">&#x1f3a4;</button>
          <button class="send-btn" id="sendBtn" title="Send">&#x25B6;</button>
        </div>
      </div>
    </div>
  </main>
  <div class="sheet-overlay" id="settingsOverlay">
    <div class="sheet" id="settingsSheet">
      <div class="sheet-title">Settings<button class="sheet-close" id="settingsClose">&times;</button></div>
      <div class="sheet-body" id="settingsBody"></div>
    </div>
  </div>
  <div class="drag-overlay" id="dragOverlay">Drop files here</div>
  <input type="file" id="fileInput" multiple accept="image/*,.pdf,.txt,.md,.json,.csv" style="display:none">
  <script>
    const $ = id => document.getElementById(id);
    const on = (el, event, handler, opts) => { if (!el) return; el.addEventListener(event, handler, opts) };
    function esc(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').then(reg => {
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              if (confirm('HermCord update available. Refresh?')) location.reload();
              try { (reg.waiting || nw)?.postMessage('skipWaiting') } catch {}
            }
          });
        });
      }).catch(() => {});
      setInterval(() => navigator.serviceWorker.getRegistration().then(r => r?.update()), 3600000);
    }

    console.log('HermCord shell loaded');
  </script>
</body>
</html>
```

- [ ] **Step 4: Verify layout renders**

Run: `npx serve "/Users/snailmac/Desktop/custom stuff - do not delete/HermCord" -l 7779`

Open `http://localhost:7779`. Verify: three-column layout visible — server rail with "H" icon on far left, channel sidebar with "Hermes Local" header and user panel at bottom, main chat area with header/connection bar/empty messages area/input bar. Dark theme applied.

- [ ] **Step 5: Commit**

```bash
cd "/Users/snailmac/Desktop/custom stuff - do not delete/HermCord"
git add index.html sw.js manifest.json
git commit -m "feat: bootstrap HermCord PWA shell with three-column layout"
```

---

## Task 2: Config & Storage System

**Files:**
- Modify: `index.html` — add to script section (after `esc()`, before SW registration)

Port TealClaw's config system (getK/setK from line 2280) and IndexedDB storage (ConvDB from line 2557), adapted for HermCord's multi-channel model with stores for channels, messages, threads, sessions, and queue.

- [ ] **Step 1: Add config functions**

Insert after `esc()` function:

```javascript
/* ── Config ── */
function getK() { try { return JSON.parse(localStorage.getItem('hc-keys') || '{}') } catch { return {} } }
function setK(k) {
  try { localStorage.setItem('hc-keys', JSON.stringify(k)); return true }
  catch (e) { console.warn('Config save failed:', e?.message || e); return false }
}
function getServers() { try { return JSON.parse(localStorage.getItem('hc-servers') || '[]') } catch { return [] } }
function setServers(s) { localStorage.setItem('hc-servers', JSON.stringify(s)) }
```

- [ ] **Step 2: Add HermDB (IndexedDB)**

```javascript
/* ── IndexedDB ── */
const HermDB = {
  _db: null,
  open() {
    if (this._db) return Promise.resolve(this._db);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('hermcord', 1);
      req.onupgradeneeded = e => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('channels')) {
          const cs = db.createObjectStore('channels', { keyPath: 'id' });
          cs.createIndex('serverId', 'serverId', { unique: false });
        }
        if (!db.objectStoreNames.contains('messages')) {
          const ms = db.createObjectStore('messages', { keyPath: 'id' });
          ms.createIndex('channelId', 'channelId', { unique: false });
          ms.createIndex('threadId', 'threadId', { unique: false });
          ms.createIndex('time', 'time', { unique: false });
        }
        if (!db.objectStoreNames.contains('threads')) {
          const ts = db.createObjectStore('threads', { keyPath: 'id' });
          ts.createIndex('channelId', 'channelId', { unique: false });
        }
        if (!db.objectStoreNames.contains('sessions')) {
          db.createObjectStore('sessions', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('queue')) {
          db.createObjectStore('queue', { keyPath: 'id', autoIncrement: true });
        }
      };
      req.onsuccess = e => { this._db = e.target.result; resolve(this._db) };
      req.onerror = () => reject(req.error);
    });
  },
  async put(store, record) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },
  async get(store, id) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const req = db.transaction(store).objectStore(store).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  },
  async getAll(store, indexName, key) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store);
      const src = indexName ? tx.objectStore(store).index(indexName) : tx.objectStore(store);
      const req = key ? src.getAll(key) : src.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },
  async delete(store, id) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
};
```

- [ ] **Step 3: Add default state initialization**

```javascript
/* ── Default State ── */
const DEFAULT_CHANNELS = [
  { id: 'hermes', serverId: 'local', name: 'hermes', description: 'Main agent channel — messages auto-thread' },
  { id: 'sessions', serverId: 'local', name: 'sessions', description: 'Active Claude Code sessions' },
  { id: 'tasks', serverId: 'local', name: 'tasks', description: 'Task queue and status' },
  { id: 'memory', serverId: 'local', name: 'memory', description: 'Hermes memory and personality' },
  { id: 'models', serverId: 'local', name: 'models', description: 'Model switching and provider status' },
];

async function initDefaultState() {
  const servers = getServers();
  if (servers.length === 0) {
    setServers([{ id: 'local', name: 'Hermes Local', icon: 'H', color: 'var(--teal)' }]);
  }
  for (const ch of DEFAULT_CHANNELS) {
    const existing = await HermDB.get('channels', ch.id);
    if (!existing) await HermDB.put('channels', { ...ch, unread: 0, createdAt: Date.now() });
  }
}
```

- [ ] **Step 4: Replace console.log with init call**

Replace `console.log('HermCord shell loaded')` with:

```javascript
(async () => {
  await initDefaultState();
  console.log('HermCord initialized');
})();
```

- [ ] **Step 5: Verify in browser console**

Open DevTools console. Run `await HermDB.getAll('channels')` — should return 5 channel objects. Run `getServers()` — should return the local server object.

- [ ] **Step 6: Commit**

```bash
git add index.html
git commit -m "feat: add config system and IndexedDB storage with default channels"
```

---

## Task 3: Channel Navigation & Rendering

**Files:**
- Modify: `index.html` — add to script section

Render the channel list from IndexedDB, handle clicks to switch channels, update chat header, and render messages (empty state for now).

- [ ] **Step 1: Add app state variables**

Insert after `initDefaultState`:

```javascript
/* ── App State ── */
let activeServerId = 'local';
let activeChannelId = 'hermes';
let activeThreadId = null;
```

- [ ] **Step 2: Add channel rendering**

```javascript
/* ── Channel Rendering ── */
async function renderChannels() {
  const channels = await HermDB.getAll('channels', 'serverId', activeServerId);
  const threads = await HermDB.getAll('threads');
  let html = '';
  for (const ch of channels) {
    html += '<div class="channel' + (ch.id === activeChannelId && !activeThreadId ? ' active' : '') + '" data-channel="' + ch.id + '">'
      + '<span class="hash">#</span> ' + esc(ch.name)
      + (ch.unread > 0 ? '<span class="unread">' + ch.unread + '</span>' : '')
      + '</div>';
    const chThreads = threads.filter(t => t.channelId === ch.id && !t.archived).slice(-5);
    if (chThreads.length > 0) {
      html += '<div class="thread-list">';
      for (const t of chThreads) {
        html += '<div class="thread-item' + (t.id === activeThreadId ? ' active' : '') + '" data-thread="' + t.id + '" data-channel="' + ch.id + '">'
          + '<span class="thread-icon">&#x2514;</span> ' + esc(t.title)
          + '</div>';
      }
      html += '</div>';
    }
  }
  $('channelList').innerHTML = html;
}
```

- [ ] **Step 3: Add channel and thread switching**

```javascript
async function switchChannel(channelId) {
  activeChannelId = channelId;
  activeThreadId = null;
  const ch = await HermDB.get('channels', channelId);
  if (ch) {
    $('chatTitle').textContent = ch.name;
    $('chatDesc').textContent = ch.description || '';
    $('textIn').placeholder = 'Message #' + ch.name + '  \u2014  /help /models /spawn';
    if (ch.unread > 0) { ch.unread = 0; await HermDB.put('channels', ch) }
  }
  await renderChannels();
  await renderMessages();
}

async function openThread(channelId, threadId) {
  activeChannelId = channelId;
  activeThreadId = threadId;
  const thread = await HermDB.get('threads', threadId);
  $('chatTitle').textContent = thread?.title || 'Thread';
  $('chatDesc').textContent = 'Thread in #' + channelId;
  $('textIn').placeholder = 'Reply in thread';
  await renderChannels();
  await renderMessages();
}

function switchServer(serverId) {
  activeServerId = serverId;
  document.querySelectorAll('.server-icon').forEach(el => {
    el.classList.toggle('active', el.dataset.server === serverId);
  });
  const servers = getServers();
  const server = servers.find(s => s.id === serverId);
  if (server) $('serverHeader').innerHTML = '<span>&#x26A1;</span> ' + esc(server.name);
  activeChannelId = null;
  renderChannels().then(() => {
    const first = $('channelList')?.querySelector('.channel');
    if (first) switchChannel(first.dataset.channel);
  });
}
```

- [ ] **Step 4: Add click handlers for navigation**

```javascript
on($('serverRail'), 'click', e => {
  const icon = e.target.closest('.server-icon');
  if (icon && icon.dataset.server) switchServer(icon.dataset.server);
});

on($('channelList'), 'click', e => {
  const thread = e.target.closest('.thread-item');
  if (thread) { openThread(thread.dataset.channel, thread.dataset.thread); return }
  const ch = e.target.closest('.channel');
  if (ch) switchChannel(ch.dataset.channel);
});
```

- [ ] **Step 5: Add message rendering**

```javascript
/* ── Message Rendering ── */
async function renderMessages() {
  const container = $('messages');
  if (!activeChannelId) { container.innerHTML = ''; return }
  const messages = await HermDB.getAll('messages', 'channelId', activeChannelId);
  const filtered = activeThreadId
    ? messages.filter(m => m.threadId === activeThreadId)
    : messages.filter(m => !m.threadId);
  if (filtered.length === 0) {
    const name = activeThreadId ? 'this thread' : '#' + esc(activeChannelId);
    container.innerHTML = '<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;flex:1;color:var(--text-3)">'
      + '<div style="font-size:32px;margin-bottom:8px">#</div>'
      + '<div style="font-size:15px;font-weight:600">Welcome to ' + name + '</div>'
      + '<div style="font-size:13px;margin-top:4px">This is the start of the conversation.</div>'
      + '</div>';
    return;
  }
  const sorted = filtered.sort((a, b) => a.time - b.time);
  const parts = await Promise.all(sorted.map(m => renderMessage(m)));
  container.innerHTML = parts.join('');
  container.scrollTop = container.scrollHeight;
}

async function renderMessage(m) {
  const avatarClass = m.role === 'user' ? 'user' : m.role === 'system' ? 'system' : 'hermes';
  const authorClass = m.role === 'user' ? 'user-color' : m.role === 'hermes' ? 'hermes' : '';
  const authorName = m.role === 'user' ? (m.author || 'Eric') : m.role === 'system' ? 'System' : 'Hermes';
  const avatarLetter = m.role === 'user' ? 'E' : m.role === 'system' ? '\u2699' : 'H';
  const badge = m.role === 'hermes' ? '<span class="msg-badge agent">AGENT</span>' : '';
  const modelTag = m.model ? '<span class="model-tag">' + esc(m.model) + '</span>' : '';
  const timeStr = m.time ? new Date(m.time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  const imageHtml = m.image ? '<img src="' + esc(m.image) + '" style="max-width:400px;max-height:300px;border-radius:var(--r-md);margin-bottom:8px;display:block">' : '';
  const content = m.raw ? m.text : esc(m.text);

  let threadHtml = '';
  if (!m.threadId) {
    const threads = await HermDB.getAll('threads', 'channelId', m.channelId);
    const thread = threads.find(t => t.parentMsgId === m.id);
    if (thread) {
      const threadMsgs = (await HermDB.getAll('messages', 'threadId', thread.id)).length;
      threadHtml = '<div class="thread-spawn" onclick="openThread(\'' + m.channelId + '\',\'' + thread.id + '\')">'
        + '\uD83E\uDDF5 <span class="count">' + threadMsgs + ' messages</span> \u2014 ' + esc(thread.title)
        + '</div>';
    }
  }

  return '<div class="message" data-msg-id="' + m.id + '">'
    + '<div class="msg-avatar ' + avatarClass + '">' + avatarLetter + '</div>'
    + '<div class="msg-body">'
    + '<div class="msg-header">'
    + '<span class="msg-author ' + authorClass + '">' + esc(authorName) + '</span> '
    + badge + ' ' + modelTag + ' '
    + '<span class="msg-time">' + timeStr + '</span>'
    + '</div>'
    + imageHtml
    + '<div class="msg-text">' + content + '</div>'
    + threadHtml
    + '</div></div>';
}
```

- [ ] **Step 6: Update init to render and select default channel**

Replace the init block:

```javascript
(async () => {
  await initDefaultState();
  await renderChannels();
  await switchChannel('hermes');
})();
```

- [ ] **Step 7: Test navigation**

Refresh browser. Should see 5 channels in sidebar. Click each one — header and placeholder update. Empty state message shows.

- [ ] **Step 8: Commit**

```bash
git add index.html
git commit -m "feat: add channel navigation, server switching, and message rendering"
```

---

## Task 4: Message Input, Send, & AI Streaming

**Files:**
- Modify: `index.html` — add to script section

Send user messages, save to IndexedDB, stream AI responses. Includes provider routing (local Ollama + cloud), markdown rendering, typing indicator, auto-threading in #hermes.

- [ ] **Step 1: Add message helpers**

```javascript
/* ── Message Helpers ── */
function createId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8) }

async function addMessage(channelId, msg) {
  const record = {
    id: createId(),
    channelId,
    threadId: msg.threadId || null,
    role: msg.role || 'user',
    author: msg.author || null,
    text: msg.text,
    raw: msg.raw || false,
    model: msg.model || null,
    image: msg.image || null,
    time: Date.now(),
    sourceId: msg.sourceId || null,
    processedBy: msg.processedBy || 'local',
  };
  await HermDB.put('messages', record);
  return record;
}
```

- [ ] **Step 2: Add markdown renderer**

```javascript
/* ── Markdown ── */
function renderMd(text) {
  if (!text) return '';
  let html = esc(text);
  html = html.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const label = lang ? '<div style="font-size:11px;color:var(--text-3);padding:4px 12px;border-bottom:1px solid var(--border)">' + lang + '</div>' : '';
    return '<pre>' + label + '<code>' + code + '</code></pre>';
  });
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');
  html = html.replace(/~~(.+?)~~/g, '<del>$1</del>');
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  html = html.replace(/^### (.+)$/gm, '<h4>$1</h4>');
  html = html.replace(/^## (.+)$/gm, '<h3>$1</h3>');
  html = html.replace(/^# (.+)$/gm, '<h2>$1</h2>');
  html = html.replace(/^&gt; (.+)$/gm, '<blockquote>$1</blockquote>');
  html = html.replace(/^[*-] (.+)$/gm, '<li>$1</li>');
  html = html.replace(/((?:<li>.*<\/li>\n?)+)/g, '<ul>$1</ul>');
  html = html.replace(/\n/g, '<br>');
  html = html.replace(/<\/(pre|blockquote|ul|table|h[2-4])><br>/g, '</$1>');
  html = html.replace(/<br><(pre|blockquote|ul|table|h[2-4])/g, '<$1');
  return html;
}
```

- [ ] **Step 3: Update renderMessage to use markdown**

In the `renderMessage` function, change the content line from:
```javascript
const content = m.raw ? m.text : esc(m.text);
```
to:
```javascript
const content = m.raw ? m.text : renderMd(m.text);
```

And update the msg-text div to add md-content class:
```javascript
+ '<div class="msg-text md-content">' + content + '</div>'
```

- [ ] **Step 4: Add provider routing**

```javascript
/* ── Provider Routing ── */
const PROVIDERS = {
  local: { label: 'Local (Ollama)', apiType: 'openai', baseUrl: 'http://localhost:11434/v1', chatModel: '', maxTokens: 8192 },
  groq: { label: 'Groq', apiType: 'openai', baseUrl: 'https://api.groq.com/openai/v1', chatModel: 'llama-3.3-70b-versatile', maxTokens: 4096 },
  openrouter: { label: 'OpenRouter', apiType: 'openai', baseUrl: 'https://openrouter.ai/api/v1', chatModel: 'minimax/minimax-m2.7', maxTokens: 8192 },
  fireworks: { label: 'Fireworks', apiType: 'openai', baseUrl: 'https://api.fireworks.ai/inference/v1', chatModel: 'accounts/fireworks/models/kimi-k2p5', maxTokens: 16384 },
  anthropic: { label: 'Anthropic', apiType: 'anthropic', baseUrl: 'https://api.anthropic.com', chatModel: 'claude-sonnet-4-20250514', maxTokens: 8192 },
};

function getProvider(k) {
  const id = k?.aiProvider || 'local';
  const preset = PROVIDERS[id] || PROVIDERS.local;
  return { ...preset, id, baseUrl: k?.aiBaseUrl || preset.baseUrl, chatModel: k?.aiModel || preset.chatModel, apiKey: k?.aiKey || '' };
}
```

- [ ] **Step 5: Add streaming chat function**

```javascript
async function streamChat(messages, onChunk, onDone) {
  const k = getK();
  const provider = getProvider(k);
  const headers = { 'Content-Type': 'application/json' };
  let url, body;

  if (provider.apiType === 'anthropic') {
    headers['x-api-key'] = provider.apiKey;
    headers['anthropic-version'] = '2023-06-01';
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
    url = provider.baseUrl + '/v1/messages';
    body = JSON.stringify({
      model: provider.chatModel, max_tokens: provider.maxTokens,
      messages: messages.map(m => ({ role: m.role === 'hermes' ? 'assistant' : m.role === 'system' ? 'user' : 'user', content: m.text })),
      stream: true,
    });
  } else {
    if (provider.apiKey) headers['Authorization'] = 'Bearer ' + provider.apiKey;
    url = provider.baseUrl + '/chat/completions';
    body = JSON.stringify({
      model: provider.chatModel, max_tokens: provider.maxTokens,
      messages: messages.map(m => ({ role: m.role === 'hermes' ? 'assistant' : m.role === 'system' ? 'system' : 'user', content: m.text })),
      stream: true,
    });
  }

  const res = await fetch(url, { method: 'POST', headers, body });
  if (!res.ok) { const err = await res.text(); throw new Error('Provider error (' + res.status + '): ' + err.slice(0, 200)) }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '', full = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const data = line.slice(6).trim();
      if (data === '[DONE]') continue;
      try {
        const json = JSON.parse(data);
        let chunk = '';
        if (provider.apiType === 'anthropic') {
          if (json.type === 'content_block_delta') chunk = json.delta?.text || '';
        } else {
          chunk = json.choices?.[0]?.delta?.content || '';
        }
        if (chunk) { full += chunk; onChunk(full, chunk) }
      } catch {}
    }
  }
  onDone(full);
  return full;
}
```

- [ ] **Step 6: Add thread creation helper**

```javascript
/* ── Threads ── */
async function createThread(channelId, parentMsgId, title) {
  const thread = { id: createId(), channelId, parentMsgId, title: title || 'New thread', createdAt: Date.now(), archived: false };
  await HermDB.put('threads', thread);
  return thread;
}
```

- [ ] **Step 7: Add send function**

```javascript
/* ── Send ── */
let _sending = false;
let pendingFiles = [];

async function send() {
  if (_sending) return;
  const text = $('textIn').value.trim();
  const images = pendingFiles.filter(f => f.type === 'image').map(f => f.dataUrl);
  const firstImage = images[0] || null;
  if (!text && !firstImage) return;

  _sending = true;
  $('textIn').value = '';
  $('textIn').style.height = 'auto';
  pendingFiles = [];
  $('attachPreview').innerHTML = '';

  // Check for slash command
  if (text.startsWith('/')) {
    const cmd = parseCommand(text);
    if (cmd) { await cmd.handler(cmd.args); _sending = false; return }
  }

  // Save user message
  const userMsg = await addMessage(activeChannelId, { role: 'user', text, author: getK().userName || 'Eric', image: firstImage, threadId: activeThreadId });

  // Auto-thread in #hermes
  if (activeChannelId === 'hermes' && !activeThreadId) {
    const thread = await createThread('hermes', userMsg.id, text.slice(0, 60));
    activeThreadId = thread.id;
    userMsg.threadId = thread.id;
    await HermDB.put('messages', userMsg);
    await renderChannels();
  }

  await renderMessages();
  $('typingIndicator').classList.add('active');

  // Build context
  const allMsgs = await HermDB.getAll('messages', 'channelId', activeChannelId);
  const recent = allMsgs
    .filter(m => activeThreadId ? m.threadId === activeThreadId : !m.threadId)
    .sort((a, b) => a.time - b.time)
    .slice(-20);
  const k = getK();
  const contextMsgs = [];
  if (k.sysPrompt) contextMsgs.push({ role: 'system', text: k.sysPrompt });
  contextMsgs.push(...recent);

  try {
    const provider = getProvider(k);
    const aiMsg = await addMessage(activeChannelId, { role: 'hermes', text: '...', model: provider.chatModel, threadId: activeThreadId });

    await streamChat(contextMsgs, (full) => {
      const el = document.querySelector('[data-msg-id="' + aiMsg.id + '"] .msg-text');
      if (el) el.innerHTML = renderMd(full);
      $('messages').scrollTop = $('messages').scrollHeight;
    }, async (full) => {
      aiMsg.text = full;
      await HermDB.put('messages', aiMsg);
    });
  } catch (err) {
    await addMessage(activeChannelId, { role: 'system', text: 'Error: ' + err.message, threadId: activeThreadId });
  } finally {
    _sending = false;
    $('typingIndicator').classList.remove('active');
    await renderMessages();
  }
}
```

- [ ] **Step 8: Wire up input handlers**

```javascript
on($('sendBtn'), 'click', send);
on($('textIn'), 'keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } });
on($('textIn'), 'input', () => { const el = $('textIn'); el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 200) + 'px' });
```

- [ ] **Step 9: Test sending and streaming**

Make sure Ollama is running. Send a message in #hermes. Verify: user message appears, typing indicator shows, AI response streams in, thread auto-created and visible in sidebar. If Ollama isn't running, configure a cloud provider: `setK({aiProvider:'groq', aiKey:'YOUR_GROQ_KEY'})` and reload.

- [ ] **Step 10: Commit**

```bash
git add index.html
git commit -m "feat: add message input, AI streaming, markdown rendering, and auto-threading"
```

---

## Task 5: File Attachments & Drag-Drop

**Files:**
- Modify: `index.html` — add to script section

- [ ] **Step 1: Add attachment functions**

```javascript
/* ── Attachments ── */
function addAttachment(file) {
  const reader = new FileReader();
  reader.onload = () => {
    pendingFiles.push({ name: file.name, type: file.type.startsWith('image/') ? 'image' : 'document', dataUrl: reader.result });
    renderAttachPreview();
  };
  reader.readAsDataURL(file);
}

function renderAttachPreview() {
  $('attachPreview').innerHTML = pendingFiles.map((f, i) => {
    if (f.type === 'image') {
      return '<div class="attach-item"><img class="attach-thumb" src="' + f.dataUrl + '"><button class="attach-remove" onclick="removeAttachment(' + i + ')">&times;</button></div>';
    }
    return '<div class="attach-item" style="padding:8px;background:var(--bg-card);border-radius:var(--r-sm);font-size:12px">'
      + esc(f.name) + '<button class="attach-remove" onclick="removeAttachment(' + i + ')">&times;</button></div>';
  }).join('');
}

function removeAttachment(i) { pendingFiles.splice(i, 1); renderAttachPreview() }
```

- [ ] **Step 2: Wire up file input and drag-drop**

```javascript
on($('btnAttach'), 'click', () => $('fileInput').click());
on($('fileInput'), 'change', e => { for (const f of e.target.files) addAttachment(f); e.target.value = '' });
on(document, 'dragover', e => { e.preventDefault(); $('dragOverlay').classList.add('active') });
on(document, 'dragleave', e => { if (e.relatedTarget === null) $('dragOverlay').classList.remove('active') });
on(document, 'drop', e => { e.preventDefault(); $('dragOverlay').classList.remove('active'); for (const f of e.dataTransfer.files) addAttachment(f) });
```

- [ ] **Step 3: Test attachments**

Click paperclip — file picker opens. Select an image — thumbnail preview appears above input. Drag an image onto the page — overlay appears, drops show preview. Send with text — image appears in message.

- [ ] **Step 4: Commit**

```bash
git add index.html
git commit -m "feat: add file attachments with drag-drop and image preview"
```

---

## Task 6: Slash Commands & Settings

**Files:**
- Modify: `index.html` — add to script section

- [ ] **Step 1: Add command system**

```javascript
/* ── Commands ── */
const COMMANDS = {
  help: { desc: 'Show available commands', handler: cmdHelp },
  clear: { desc: 'Clear current channel messages', handler: cmdClear },
  models: { desc: 'List and switch AI models', handler: cmdModels },
  spawn: { desc: 'Spawn a Claude Code session', handler: cmdSpawn },
  memory: { desc: 'View Hermes memory', handler: cmdMemory },
  channel: { desc: 'Create a new channel', handler: cmdChannel },
};

function parseCommand(text) {
  if (!text.startsWith('/')) return null;
  const parts = text.slice(1).split(/\s+/);
  const name = parts[0].toLowerCase();
  const args = parts.slice(1).join(' ');
  if (COMMANDS[name]) return { name, args, handler: COMMANDS[name].handler };
  return null;
}

async function cmdHelp() {
  const lines = Object.entries(COMMANDS).map(([n, c]) => '**/' + n + '** \u2014 ' + c.desc).join('\n');
  await addMessage(activeChannelId, { role: 'system', text: lines, threadId: activeThreadId });
  await renderMessages();
}

async function cmdClear() {
  const msgs = await HermDB.getAll('messages', 'channelId', activeChannelId);
  for (const m of msgs) await HermDB.delete('messages', m.id);
  await renderMessages();
}

async function cmdModels(args) {
  if (args && args.startsWith('switch ')) {
    const target = args.slice(7).trim();
    const k = getK();
    if (PROVIDERS[target]) {
      k.aiProvider = target; k.aiModel = PROVIDERS[target].chatModel; setK(k);
      $('connModel').textContent = PROVIDERS[target].chatModel || PROVIDERS[target].label;
      await addMessage(activeChannelId, { role: 'system', text: 'Switched to **' + PROVIDERS[target].label + '** (`' + PROVIDERS[target].chatModel + '`)', threadId: activeThreadId });
    } else {
      k.aiProvider = 'local'; k.aiModel = target; setK(k);
      $('connModel').textContent = target;
      await addMessage(activeChannelId, { role: 'system', text: 'Switched to local model: `' + target + '`', threadId: activeThreadId });
    }
    await renderMessages(); return;
  }
  const k = getK(); const current = getProvider(k);
  let text = '**Active:** `' + (current.chatModel || current.label) + '` via ' + current.label + '\n\n**Providers:**\n';
  text += Object.entries(PROVIDERS).map(([id, p]) => '- `' + id + '` \u2014 ' + p.label + (id === current.id ? ' \u2705' : '')).join('\n');
  text += '\n\nSwitch: `/models switch <name>`';
  try {
    const res = await fetch('http://localhost:11434/api/tags');
    const data = await res.json();
    if (data.models?.length) {
      text += '\n\n**Local Ollama:**\n' + data.models.map(m => '- `' + m.name + '` (' + (m.size / 1e9).toFixed(1) + 'GB)').join('\n');
    }
  } catch {}
  await addMessage(activeChannelId, { role: 'system', text, threadId: activeThreadId });
  await renderMessages();
}

async function cmdSpawn(args) {
  await addMessage(activeChannelId, { role: 'system', text: '\uD83D\uDEA7 Session spawning via Clawhip coming soon.\nTask: ' + (args || '(none)'), threadId: activeThreadId });
  await renderMessages();
}

async function cmdMemory() {
  await addMessage(activeChannelId, { role: 'system', text: '\uD83D\uDEA7 Memory viewer coming soon. Files at `/Users/snailmac/hermes/`.', threadId: activeThreadId });
  await renderMessages();
}

async function cmdChannel(args) {
  if (!args) { await addMessage(activeChannelId, { role: 'system', text: 'Usage: `/channel <name>`', threadId: activeThreadId }); await renderMessages(); return }
  const name = args.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
  if (await HermDB.get('channels', name)) { await addMessage(activeChannelId, { role: 'system', text: '#' + name + ' already exists.', threadId: activeThreadId }); await renderMessages(); return }
  await HermDB.put('channels', { id: name, serverId: activeServerId, name, description: '', unread: 0, createdAt: Date.now() });
  await renderChannels();
  await addMessage(activeChannelId, { role: 'system', text: 'Created **#' + name + '**', threadId: activeThreadId });
  await renderMessages();
}
```

- [ ] **Step 2: Add settings sheet**

```javascript
/* ── Settings ── */
function renderSettings() {
  const k = getK();
  const settingsHtml = '<div class="gm-field"><label>AI Provider</label>'
    + '<select onchange="updateSetting(\'aiProvider\', this.value)">'
    + Object.entries(PROVIDERS).map(([id, p]) => '<option value="' + id + '"' + (k.aiProvider === id ? ' selected' : '') + '>' + p.label + '</option>').join('')
    + '</select></div>'
    + '<div class="gm-field"><label>API Key</label><input type="password" value="' + (k.aiKey || '') + '" placeholder="sk-... or gsk_..." onchange="updateSetting(\'aiKey\', this.value)"></div>'
    + '<div class="gm-field"><label>Model</label><input type="text" value="' + (k.aiModel || '') + '" placeholder="Auto-detect from provider" onchange="updateSetting(\'aiModel\', this.value)"></div>'
    + '<div class="gm-field"><label>Custom Base URL</label><input type="text" value="' + (k.aiBaseUrl || '') + '" placeholder="Leave blank for default" onchange="updateSetting(\'aiBaseUrl\', this.value)"></div>'
    + '<div class="gm-field"><label>System Prompt</label><textarea rows="4" placeholder="You are Hermes..." onchange="updateSetting(\'sysPrompt\', this.value)">' + esc(k.sysPrompt || '') + '</textarea></div>'
    + '<div class="gm-field"><label>Your Name</label><input type="text" value="' + esc(k.userName || 'Eric') + '" onchange="updateSetting(\'userName\', this.value)"></div>'
    + '<div class="gm-toggle" onclick="toggleTheme()"><span>Light Mode</span>'
    + '<div class="gm-toggle-track' + (document.documentElement.dataset.theme === 'light' ? ' on' : '') + '"><div class="gm-toggle-thumb"></div></div></div>';
  $('settingsBody').innerHTML = settingsHtml;
}

function updateSetting(key, value) {
  const k = getK(); k[key] = value; setK(k);
  const provider = getProvider(k);
  $('connModel').textContent = k.aiModel || provider.chatModel || provider.label;
}

function toggleTheme() {
  const html = document.documentElement;
  html.dataset.theme = html.dataset.theme === 'dark' ? 'light' : 'dark';
  renderSettings();
}

on($('btnSettings'), 'click', () => { renderSettings(); $('settingsOverlay').classList.add('open') });
on($('settingsClose'), 'click', () => $('settingsOverlay').classList.remove('open'));
on($('settingsOverlay'), 'click', e => { if (e.target === $('settingsOverlay')) $('settingsOverlay').classList.remove('open') });
```

- [ ] **Step 3: Update init to show provider in connection bar**

In the init block, after `switchChannel('hermes')`, add:

```javascript
const k = getK();
const provider = getProvider(k);
$('connModel').textContent = k.aiModel || provider.chatModel || provider.label;
```

- [ ] **Step 4: Test commands and settings**

Type `/help` — should list all commands. `/models` — shows providers + Ollama models. `/models switch groq` — switches provider. `/channel test` — creates channel. `/clear` — clears messages. Click gear — settings open with current values. Change provider — connection bar updates.

- [ ] **Step 5: Commit**

```bash
git add index.html
git commit -m "feat: add slash commands and settings sheet"
```

---

## Task 7: Skill Files

**Files:**
- Create: `skills/chatskill.md`
- Create: `skills/chat/messaging.md`
- Create: `skills/agent/sessions.md`
- Create: `skills/agent/models.md`
- Create: `skills/system/commands.md`

Agent-readable skill documentation.

- [ ] **Step 1: Create directory structure**

```bash
mkdir -p skills/chat skills/agent skills/display skills/discord skills/system
```

- [ ] **Step 2: Create skills/chatskill.md**

```markdown
# HermCord Agent Skills

You are Hermes, operating inside HermCord. These skills define your capabilities.

## Categories

- **chat/** — Messaging, voice I/O, file attachments
- **display/** — Inline apps, image generation, rich embeds
- **agent/** — Session management, memory, models, tasks
- **discord/** — Mirror sync, presence
- **system/** — Slash commands, configuration

## Quick Reference

| Command | Description |
|---------|-------------|
| /spawn <task> | Spawn a Claude Code session |
| /models | List and switch AI models |
| /memory | View/edit your memory files |
| /tasks | Task queue and status |
| /channel <name> | Create a new channel |
| /clear | Clear current channel |
| /help | Show all commands |
```

- [ ] **Step 3: Create skills/chat/messaging.md**

```markdown
# Chat Messaging

Messages appear in Discord-style layout with avatars, usernames, timestamps, and badges.
Full markdown rendering: bold, italic, code blocks with language labels, tables, blockquotes, lists, links, images, headings.
In #hermes, every new user message auto-creates a thread. The agent responds within the thread.
```

- [ ] **Step 4: Create skills/agent/sessions.md**

```markdown
# Session Management

`/spawn <task>` — Spawns a Claude Code session via Clawhip.
Sessions render as rich embeds showing ID, status, task, model, workdir, and live log tail.
Each session gets a thread for its output.
```

- [ ] **Step 5: Create skills/agent/models.md**

```markdown
# Model Management

- `/models` — List all available models (local + cloud)
- `/models switch <name>` — Switch active model

HermCord queries Ollama at localhost:11434 for local models.
Cloud providers: Groq, OpenRouter, Fireworks, Anthropic (configure keys in Settings).
```

- [ ] **Step 6: Create skills/system/commands.md**

```markdown
# Slash Commands

| Command | Args | Description |
|---------|------|-------------|
| /help | — | Show all available commands |
| /clear | — | Clear messages in current channel |
| /models | [switch <name>] | List models or switch active model |
| /spawn | <task> | Spawn Claude Code session |
| /memory | — | View Hermes memory files |
| /channel | <name> | Create a new channel |
```

- [ ] **Step 7: Commit**

```bash
git add skills/
git commit -m "feat: add skill files for agent capability documentation"
```

---

## Task 8: Push to GitHub

- [ ] **Step 1: Add .gitignore**

```
.superpowers/
.omc/
node_modules/
.DS_Store
```

- [ ] **Step 2: Push**

```bash
git add .gitignore
git commit -m "chore: add .gitignore"
git push -u origin main
```

- [ ] **Step 3: Verify**

```bash
gh repo view Snail3D/HermCord --web
```

---

## Task Summary

| Task | What it builds | Depends on |
|------|---------------|------------|
| 1 | PWA shell + three-column layout + all CSS | None |
| 2 | Config + IndexedDB + default channels | Task 1 |
| 3 | Channel navigation + message rendering | Task 2 |
| 4 | Send, AI streaming, markdown, auto-threading | Task 3 |
| 5 | File attachments + drag-drop | Task 4 |
| 6 | Slash commands + settings sheet | Task 4 |
| 7 | Skill files | None |
| 8 | Push to GitHub | All |

After Task 8, HermCord is a working local-first agent interface with: three-column Discord layout, multi-channel messaging with IndexedDB persistence, auto-threading in #hermes, streaming AI responses (Ollama/cloud), markdown rendering, file attachments, slash commands, settings, PWA offline support, and agent skill documentation.
