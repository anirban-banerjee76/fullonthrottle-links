#!/usr/bin/env node
/**
 * Generates a static HTML card page in v/<videoId>.html with real YouTube
 * Open Graph meta tags so WhatsApp shows the exact video thumbnail & title.
 *
 * Usage:
 *   node scripts/generate-card.mjs "https://www.youtube.com/watch?v=v-9XvMhJ2PM"
 */
import fs from "node:fs";
import path from "node:path";

const rawInput = (process.argv[2] || "").trim();
if (!rawInput) {
  console.error("Usage: node scripts/generate-card.mjs <youtube-url-or-id>");
  process.exit(1);
}

function parseYouTubeInput(raw) {
  if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) {
    return { videoId: raw, isShort: false };
  }
  let url;
  try {
    url = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
  } catch {
    throw new Error(`Invalid URL: ${raw}`);
  }
  const host = url.hostname.replace(/^www\.|^m\./, "").toLowerCase();
  if (host === "youtu.be") {
    const id = url.pathname.split("/").filter(Boolean)[0] || "";
    if (/^[a-zA-Z0-9_-]{11}$/.test(id)) return { videoId: id, isShort: false };
  }
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] === "shorts" && parts[1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[1])) {
    return { videoId: parts[1], isShort: true };
  }
  if ((parts[0] === "embed" || parts[0] === "live") && parts[1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[1])) {
    return { videoId: parts[1], isShort: false };
  }
  const v = url.searchParams.get("v");
  if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return { videoId: v, isShort: false };
  throw new Error(`Could not extract a valid YouTube video ID from: ${raw}`);
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getJpegSize(buf) {
  let i = 2;
  while (i < buf.length) {
    while (buf[i] === 0xff) i++;
    const marker = buf[i++];
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      const h = buf.readUInt16BE(i + 3);
      const w = buf.readUInt16BE(i + 5);
      return { w, h };
    }
    const len = buf.readUInt16BE(i);
    i += len;
  }
  return null;
}

const parsed = parseYouTubeInput(rawInput);
const { videoId } = parsed;
const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;

// Fetch title & channel handle from YouTube oEmbed
let title = process.env.CARD_TITLE || "";
let handle = "@FullOnThrottle";
try {
  const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`);
  if (res.ok) {
    const data = await res.json();
    if (!title && data.title) title = data.title;
    if (data.author_url) {
      const m = data.author_url.match(/\/(@[a-zA-Z0-9._-]+)/);
      if (m && m[1]) handle = m[1];
    }
  }
} catch {
  // Fallback if oEmbed is unreachable
}

// Detect Short vs Long-form via frame0.jpg aspect ratio
let isShort = parsed.isShort;
if (!isShort) {
  try {
    const imgRes = await fetch(`https://i.ytimg.com/vi/${videoId}/frame0.jpg`);
    if (imgRes.ok) {
      const buf = Buffer.from(await imgRes.arrayBuffer());
      const size = getJpegSize(buf);
      if (size && size.h > size.w) isShort = true;
    }
  } catch {
    // Keep URL hint
  }
}

if (!title) {
  title = isShort ? `New ${handle} Short` : `New ${handle} Video`;
}

const videoUrl = isShort
  ? `https://youtube.com/shorts/${videoId}`
  : `https://www.youtube.com/watch?v=${videoId}`;
const thumbUrl = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
const subscribeUrl = `https://www.youtube.com/${encodeURIComponent(handle)}?sub_confirmation=1`.replace("%40", "@");
const watchLabel = isShort ? "2. Watch the Short" : "2. Watch the Video";
const formatWord = isShort ? "Short" : "video";
const description = `Tap to subscribe to ${handle} or jump straight into this ${formatWord} on YouTube.`;

const safeTitle = escapeHtml(title);
const safeHandle = escapeHtml(handle);
const safeDesc = escapeHtml(description);

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>${safeTitle} — ${safeHandle}</title>
  <meta name="description" content="${safeDesc}" />

  <!-- Static WhatsApp / Social Preview (exact video thumbnail & title) -->
  <meta property="og:type" content="video.other" />
  <meta property="og:title" content="${safeTitle} — ${safeHandle}" />
  <meta property="og:description" content="${safeDesc}" />
  <meta property="og:image" content="${thumbUrl}" />
  <meta property="og:image:width" content="480" />
  <meta property="og:image:height" content="360" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${safeTitle} — ${safeHandle}" />
  <meta name="twitter:description" content="${safeDesc}" />
  <meta name="twitter:image" content="${thumbUrl}" />
  <meta name="theme-color" content="#0d0f14" />

  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link
    href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
    rel="stylesheet"
  />

  <style>
    :root {
      --bg-base: #0d0f14;
      --bg-surface: rgba(24, 27, 35, 0.92);
      --bg-elevated: #222631;
      --border-subtle: rgba(255, 255, 255, 0.08);
      --text-primary: #f6f7f9;
      --text-secondary: #a1a8b8;
      --text-muted: #70788b;
      --yt-red: #ff0033;
      --yt-red-hover: #e0002d;
      --yt-red-active: #c20027;
      --radius-card: 24px;
      --radius-btn: 14px;
      --shadow-card: 0 28px 80px rgba(0, 0, 0, 0.65), 0 4px 16px rgba(0, 0, 0, 0.4);
    }

    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    html, body {
      min-height: 100%;
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background-color: var(--bg-base);
      color: var(--text-primary);
      -webkit-font-smoothing: antialiased;
    }

    body {
      min-height: 100dvh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: max(20px, env(safe-area-inset-top)) 16px max(24px, env(safe-area-inset-bottom));
      position: relative;
      overflow-x: hidden;
    }

    .backdrop-image {
      position: fixed;
      inset: -40px;
      background-image: url("${thumbUrl}");
      background-size: cover;
      background-position: center;
      filter: blur(42px) saturate(1.15) brightness(0.32);
      transform: scale(1.12);
      z-index: 0;
      pointer-events: none;
    }

    .backdrop-scrim {
      position: fixed;
      inset: 0;
      background: radial-gradient(circle at 50% 28%, rgba(13,15,20,0.25) 0%, rgba(13,15,20,0.82) 70%, rgba(13,15,20,0.96) 100%);
      z-index: 1;
      pointer-events: none;
    }

    .popup-card {
      position: relative;
      z-index: 2;
      width: 100%;
      max-width: 400px;
      background: var(--bg-surface);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-card);
      box-shadow: var(--shadow-card);
      overflow: hidden;
      animation: cardEnter 0.48s cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    @keyframes cardEnter {
      from { opacity: 0; transform: translateY(18px) scale(0.97); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }

    .media-link {
      display: block;
      position: relative;
      width: 100%;
      aspect-ratio: 16 / 10;
      background-color: #14171f;
      overflow: hidden;
      text-decoration: none;
    }

    .media-thumb {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);
    }

    .media-link:hover .media-thumb { transform: scale(1.04); }

    .media-gradient {
      position: absolute;
      inset: 0;
      background: linear-gradient(to top, rgba(24,27,35,1) 0%, rgba(24,27,35,0.38) 38%, rgba(0,0,0,0.1) 100%);
      pointer-events: none;
    }

    .play-overlay {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 58px;
      height: 58px;
      border-radius: 50%;
      background: rgba(13, 15, 20, 0.72);
      backdrop-filter: blur(8px);
      border: 1px solid rgba(255, 255, 255, 0.22);
      display: flex;
      align-items: center;
      justify-content: center;
      transition: transform 0.25s ease, background-color 0.25s ease;
    }

    .media-link:hover .play-overlay {
      transform: translate(-50%, -50%) scale(1.08);
      background: rgba(255, 0, 51, 0.92);
      border-color: transparent;
    }

    .play-overlay svg { width: 22px; height: 22px; fill: #fff; margin-left: 3px; }

    .card-body { padding: 6px 24px 24px; text-align: center; }

    .channel-row {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 12px;
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--text-secondary);
    }

    .channel-dot {
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: linear-gradient(135deg, #ff512f, #ff0033);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 0.68rem;
      font-weight: 800;
      color: #fff;
    }

    h1 {
      font-size: 1.38rem;
      font-weight: 800;
      line-height: 1.24;
      letter-spacing: -0.025em;
      color: var(--text-primary);
      margin-bottom: 8px;
      word-break: break-word;
    }

    .subtitle {
      font-size: 0.92rem;
      line-height: 1.5;
      color: var(--text-secondary);
      margin-bottom: 24px;
    }

    .actions { display: flex; flex-direction: column; gap: 12px; }

    .btn {
      width: 100%;
      min-height: 54px;
      padding: 14px 20px;
      border-radius: var(--radius-btn);
      border: 1px solid transparent;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      font-family: inherit;
      font-size: 0.98rem;
      font-weight: 700;
      letter-spacing: -0.01em;
      text-decoration: none;
      cursor: pointer;
      transition: transform 0.16s ease, background-color 0.2s ease, box-shadow 0.2s ease;
    }

    .btn:active { transform: scale(0.98); }
    .btn svg { width: 20px; height: 20px; flex-shrink: 0; }

    .btn-subscribe {
      background-color: var(--yt-red);
      color: #fff;
      box-shadow: 0 10px 24px rgba(255, 0, 51, 0.28);
    }

    .btn-subscribe:hover {
      background-color: var(--yt-red-hover);
      box-shadow: 0 12px 28px rgba(255, 0, 51, 0.38);
      transform: translateY(-1px);
    }

    .btn-watch {
      background-color: var(--bg-elevated);
      color: var(--text-primary);
      border-color: var(--border-subtle);
    }

    .btn-watch:hover {
      background-color: #2b303e;
      transform: translateY(-1px);
    }

    .card-footer {
      margin-top: 20px;
      font-size: 0.78rem;
      color: var(--text-muted);
      line-height: 1.5;
    }

    .builder-link {
      display: inline-block;
      margin-top: 10px;
      font-size: 0.76rem;
      font-weight: 600;
      color: var(--text-secondary);
      text-decoration: none;
      border-bottom: 1px dotted rgba(255, 255, 255, 0.24);
      padding-bottom: 1px;
    }

    .toast {
      margin-top: 12px;
      font-size: 0.82rem;
      font-weight: 600;
      color: #f6f7f9;
      opacity: 0;
      max-height: 0;
      overflow: hidden;
      transition: opacity 0.25s ease, max-height 0.25s ease;
    }

    .toast.visible { opacity: 1; max-height: 40px; }
  </style>
</head>
<body>
  <div class="backdrop-image" aria-hidden="true"></div>
  <div class="backdrop-scrim" aria-hidden="true"></div>

  <main class="popup-card" role="dialog" aria-labelledby="video-title">
    <a class="media-link" href="${videoUrl}" target="_blank" rel="noopener noreferrer" aria-label="Watch video on YouTube">
      <img class="media-thumb" src="${thumbUrl}" alt="${safeTitle} thumbnail" loading="eager" />
      <div class="media-gradient" aria-hidden="true"></div>
      <div class="play-overlay" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M8 5.14v14l11-7-11-7z" /></svg>
      </div>
    </a>

    <div class="card-body">
      <div class="channel-row">
        <span class="channel-dot" aria-hidden="true">FT</span>
        <span>${safeHandle}</span>
      </div>

      <h1 id="video-title">${safeTitle}</h1>
      <p class="subtitle">${safeDesc}</p>

      <div class="actions">
        <a id="subscribe-btn" class="btn btn-subscribe" href="${subscribeUrl}" target="_blank" rel="noopener noreferrer">
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6v-5a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z" />
          </svg>
          <span>1. Subscribe to ${safeHandle}</span>
        </a>

        <a class="btn btn-watch" href="${videoUrl}" target="_blank" rel="noopener noreferrer">
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5.14v14l11-7-11-7z" />
          </svg>
          <span>${watchLabel}</span>
        </a>
      </div>

      <p id="status-toast" class="toast" role="status" aria-live="polite">
        Opening YouTube… tap Subscribe, then come back to watch!
      </p>

      <p class="card-footer">
        Both buttons open YouTube directly.<br />
        <a class="builder-link" href="../create.html">Create a link for another video</a>
      </p>
    </div>
  </main>

  <script>
    const btn = document.getElementById("subscribe-btn");
    const toast = document.getElementById("status-toast");
    btn.addEventListener("click", () => toast.classList.add("visible"));
  </script>
</body>
</html>
`;

const outDir = path.join(process.cwd(), "v");
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, `${videoId}.html`);
fs.writeFileSync(outFile, html, "utf8");
console.log(`Generated ${outFile} (${isShort ? "Short" : "Long-form"}) — ${title}`);
