# HermCord Design Spec

**Date:** 2026-04-07
**Author:** Eric + Claude
**Status:** Draft

## Overview

HermCord is Hermes' local command center — a Discord-shaped interface purpose-built for the Hermes agent ecosystem. It uses TealClaw's proven engine (provider routing, voice I/O, markdown, streaming, inline apps) reshaped into a server/channel/thread layout where everything happens through conversation.

The goal: replace Discord as the primary way to interact with Hermes. Discord mirroring is a feature, not a dependency.

## Core Identity

- **Hermes-first, not Discord-clone.** The UI metaphor is channels and threads, but every feature serves the agent.
- **All text channels.** No special panels or dashboards — controls, status, memory, everything lives in chat as messages.
- **Offline-native.** Local models via Ollama mean the core experience works with zero internet.
- **PWA on Cloudflare Pages.** Same deployment model as TealClaw. Installable, offline-capable, no build step.

## Architecture

### Tech Stack

| Aspect | Choice |
|--------|--------|
| Architecture | Single HTML file, forked from TealClaw |
| Framework | None — vanilla JS, CSS variables |
| Build step | None |
| Hosting | Cloudflare Pages (PWA) |
| Offline | Service Worker + IndexedDB |
| State | localStorage (config/keys) + IndexedDB (messages/channels) |
| AI providers | All TealClaw providers + Ollama local |
| Discord bridge | Cloudflare Worker proxy (optional) |
| Agent protocol | OpenClaw gateway (WebSocket) + Clawhip daemon |
| Voice | Groq Whisper (input) + Orpheus TTS (output) |
| Skills | File-based skill system (chatskill.md index) |

### Approach

Fork TealClaw's `index.html` as the starting point. Reshape from single-chat to server/channel/thread layout. Keep everything that works — provider routing, voice, markdown rendering, streaming, IndexedDB, service worker, config system, tc-action protocol, inline apps.

## Layout

```
+----------+------------+-----------------------------+
| Servers  | Channels   | Chat Area                   |
| (icons)  | (list)     |                             |
|          |            |  [messages + agent output]   |
| H Local  | #hermes    |                             |
| S Snail  | #sessions  |  [session embeds]           |
| P Supa   | #tasks     |  [inline apps]              |
|          | #memory    |  [thread spawns]            |
|          | #models    |                             |
|          |            |-----------------------------|
|          |            | [input + voice + attach]    |
+----------+------------+-----------------------------+
```

### Server Rail (left, 72px)

Icon-based vertical list. "Hermes Local" is always first — the home server. Discord mirrors (Snail, SupaClaw) appear below a divider when the optional bridge is active.

### Channel Sidebar (240px)

Text channel list for the selected server. No categories in the Discord sense — just a flat list with visual section labels. Threads nest under their parent channel as indented items. Unread badges and active status dots.

Bottom: user panel showing name, online status.

### Chat Area (flex)

- **Header:** Channel name, description, action buttons (voice, search, settings)
- **Connection bar:** Active model, provider status, Discord sync indicator
- **Messages:** Discord-style message list with avatars, author names, timestamps, badges
- **Typing indicator:** "Hermes is thinking..."
- **Input bar:** Textarea with file attach, voice input, send button. Placeholder shows available slash commands.

### Thread View

When a thread is opened, it slides in from the right side of the chat area (or replaces the main view on narrow screens). Threads auto-spawn when you message Hermes in a channel.

## Navigation Model

**Servers > Channels > Threads**

No categories. Servers are top-level contexts. Channels are flat lists within a server. Threads branch off messages.

### Default Local Server Channels

| Channel | Purpose |
|---------|---------|
| `#hermes` | Main agent conversation. Messages here auto-thread. |
| `#sessions` | Active Claude Code / agent sessions with live logs |
| `#tasks` | Task queue, assignments, status updates |
| `#memory` | View/edit Hermes' memory files, personality, tools |
| `#models` | Model switching, provider status, health checks |

Users can create additional channels (e.g., per-project channels like `#snailstudio`, `#tealclaw`, `#hermcord`).

## Agent Capabilities

All TealClaw capabilities carry over, plus new agent-specific features. Capabilities are organized in skill files.

### Carried Over from TealClaw

- Drag-drop file/image attachments with EXIF extraction
- Inline app rendering (sandboxed iframes)
- Image generation routing (Gemini, OpenRouter)
- Voice I/O (Groq Whisper input, Orpheus TTS output, 6 personas)
- Markdown rendering (code blocks, tables, blockquotes)
- GIF reactions
- Conversation compaction/summarization
- tc-action protocol for agent-generated content
- Provider routing (multi-backend support)
- Config import/export

### New for HermCord

- **Session spawning:** `/spawn <task>` kicks off a Claude Code session via Clawhip, streams logs to a thread
- **Model switching:** `/models` lists available models (local + cloud), `/models switch <name>` to change
- **Memory management:** `/memory` browses Hermes' memory files, edit personality/tools/identity in-chat
- **Task queue:** `/tasks` shows active work, assignments, status
- **Discord mirror toggle:** `/mirror` enables/disables per-channel Discord sync
- **Session embeds:** Rich message cards showing session status, live logs, progress
- **Thread auto-spawn:** Messaging Hermes in a channel automatically creates a thread for that conversation
- **Bridge notifications:** Clawhip bridge messages show sync status with dedup indicators

### Message Types

| Type | Avatar | Badge | Description |
|------|--------|-------|-------------|
| User | Initial (colored) | — | Eric's messages |
| Hermes | H (teal) | AGENT | Hermes responses |
| Clawhip | C (amber) | BRIDGE | Sync/bridge notifications |
| System | Gear (gray) | — | Session start, status changes |

### Rich Embeds in Chat

- **Session embeds:** Title, status (running/complete/failed), task description, model, workdir, live log tail
- **Inline apps:** Sandboxed HTML apps (diff viewers, dashboards, tools) rendered in-message
- **Thread spawn indicators:** Clickable thread previews with message count

## Skill System

TealClaw's tc-action protocol becomes a file-based skill system. The agent reads `chatskill.md` as its entry point and looks up capabilities by category.

```
skills/
  chatskill.md          -- master index
  chat/
    messaging.md        -- markdown, streaming, reactions
    voice.md            -- whisper input, TTS output, personas
    attachments.md      -- drag-drop, images, files, EXIF
  display/
    inline-apps.md      -- sandboxed HTML apps in chat
    image-gen.md        -- /imagine, provider routing
    rich-embeds.md      -- link previews, code blocks, tables
  agent/
    sessions.md         -- spawn/kill Claude Code, live logs
    memory.md           -- view/edit memory, personality
    models.md           -- switch providers, health checks
    tasks.md            -- task queue, assignment, status
  discord/
    mirror.md           -- sync protocol, dedup, channel mapping
    presence.md         -- online/offline, typing indicators
  system/
    commands.md         -- slash commands registry
    config.md           -- settings, theming, import/export
```

## Storage

Same TealClaw pattern (localStorage + IndexedDB), extended for multi-channel.

### localStorage

| Key | Contents |
|-----|----------|
| `hc-config` | Theme, settings, provider keys (same pattern as tc-config) |
| `hc-device-id` | Ed25519 device identity |
| `hc-servers` | Server list + channel mappings |

### IndexedDB (HermCordDB)

| Store | Schema | Purpose |
|-------|--------|---------|
| `channels` | channelId, serverId, name, discordId?, unread | Channel registry |
| `messages` | msgId, channelId, threadId?, role, text, time, sourceId, processedBy | All messages |
| `threads` | threadId, parentMsgId, channelId, title, archived | Thread metadata |
| `sessions` | sessionId, status, logs[], channelId, threadId | Claude Code sessions |
| `queue` | outbound messages awaiting connectivity | Offline queue |

Messages keyed by channel, indexed by time. Thread messages are messages with a `threadId`. Compaction runs per-channel using TealClaw's algorithm.

## Discord Mirroring (Optional Feature)

When enabled, a Cloudflare Worker acts as a bridge between HermCord and Discord.

### Sync Protocol

- Each mirrored Discord channel has a local counterpart mapped by channel ID
- Messages carry `{ localId, discordId, processedBy }` for deduplication
- If Hermes already processed a message on one side, it shows the response but doesn't re-trigger on the other
- Outbound: messages relay to Discord via bot REST API through the Worker
- Inbound: Discord gateway WebSocket through the Worker pushes to HermCord

### Offline Behavior

- Mirror channels go read-only for the Discord side
- Outbound messages queue in IndexedDB with a pending indicator
- When connection returns, queue flushes and channels resync
- Local channels (Hermes, sessions, tasks, etc.) work 100% offline via Ollama

## Offline Strategy

| Component | Online | Offline |
|-----------|--------|---------|
| Local channels | Full functionality | Full functionality |
| Hermes agent | Local or cloud models | Local models (Ollama) |
| Claude Code sessions | Spawns via Clawhip | Spawns via Clawhip (local) |
| Cloud AI providers | Available | Auto-fallback to local |
| Discord mirrors | Real-time sync | Read-only, messages queue |
| Voice I/O | Groq cloud | Disabled (requires Groq) |
| Inline apps | Full | Full (runs client-side) |

## Theming

CSS variables for full customization, same approach as TealClaw. Default dark theme with teal (#0d9488) as the accent — Hermes' color.

## Deployment

- Cloudflare Pages (static files, zero backend)
- PWA manifest + Service Worker for installability and offline
- Cloudflare Worker for Discord bridge proxy (optional)
- No build step — push to git, auto-deploys

## Out of Scope (for v1)

- Voice channels / real-time audio
- Video/screen sharing
- Multi-user (HermCord is single-user: Eric + agents)
- Mobile-native app (PWA covers mobile)
- End-to-end encryption (local-first, keys in localStorage)
