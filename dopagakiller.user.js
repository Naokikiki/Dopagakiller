// ==UserScript==
// @name         ドパガキラー (DopaGakiller) - 脱ショート動画無限スクロール
// @namespace    https://github.com/Naokikiki/Dopagakiller
// @version      1.0.1
// @description  完全無料・オープンソース・外部通信ゼロ。Instagram・YouTube・TikTok・X・Facebookのショート動画無限スクロールとおすすめアルゴリズムを遮断し、友人の投稿やストーリー・フォロー中・検索だけを残します。
// @license      MIT
// @match        *://*.instagram.com/*
// @match        *://*.youtube.com/*
// @match        *://m.youtube.com/*
// @match        *://www.youtube.com/*
// @match        *://*.tiktok.com/*
// @match        *://*.facebook.com/*
// @match        *://*.x.com/*
// @match        *://*.twitter.com/*
// @run-at       document-start
// @inject-into  content
// @noframes
// @grant        none
// ==/UserScript==

/*
 * ============================================================================
 * ドパガキラー (DopaGakiller) v1.0.1 — MIT License
 * ============================================================================
 * AI で自分好みにカスタマイズしやすいよう、以下の構成で整理しています：
 *   1. DEFAULT_SETTINGS & PRESETS  … 初期設定と3段階プリセット
 *   2. SITE CSS RULES              … サイト別の非表示 CSS
 *   3. SCROLL LOCK ENGINE          … 単発動画視聴時の連続スワイプ防止
 *   4. SHADOW DOM UI               … ピル・リマインダー・クールダウン画面・設定画面
 *   5. PLATFORM GUARD HANDLERS     … Instagram / YouTube / TikTok / Facebook / X
 *   6. ORCHESTRATOR & TIMER        … SPA遷移監視・滞在時間・取り戻した時間カウント
 * ============================================================================
 */
(function () {
  'use strict';

  if (window.__DOPAGAKILLER_LOADED__) return;
  window.__DOPAGAKILLER_LOADED__ = true;

  const STORAGE_KEY = '__dopagakiller_settings_v1__';
  const STATS_KEY = '__dopagakiller_stats_v1__';
  const STYLE_ID = 'dopagakiller-site-style';
  const HOST_ID = 'dopagakiller-ui-host';
  const RECLAIMED_MIN_PER_BLOCK = 5; // 1回の衝動ブロックで取り戻した推定時間（分）

  // ---------------------------------------------------------------------------
  // 1. DEFAULT_SETTINGS & PRESETS（AIでカスタマイズする際はここを変更）
  // ---------------------------------------------------------------------------
  const DEFAULT_SETTINGS = Object.freeze({
    preset: 'balanced', // 'balanced' | 'strict' | 'chill' | 'custom'

    // Instagram
    igBlockReelsTab: true,
    igBlockReelsFeed: true,
    igLockSingleReelScroll: true,
    igHideExploreGrid: true,
    igForceFollowingFeed: false, // false: ストーリー表示を維持したままフォロー外投稿を除去 / true: /?variant=following へ強制切替（Instagram仕様でストーリー非表示）
    igHideSuggestedPosts: true,

    // YouTube
    ytHideShortsTab: true,
    ytHideShortsShelves: true,
    ytShortsMode: 'redirect', // 'redirect' (通常再生へ変換) | 'block' (完全ブロック)
    ytDisableAutoplay: true,
    ytHideRecommendations: false,
    ytHideComments: false,

    // TikTok
    ttBlockForYou: true,
    ttForYouMode: 'profile', // 'profile' (自分のプロフィールへ) | 'following' (フォロー中へ) | 'block' (ブロック画面)
    ttMyUsername: '', // 例: @your_id（空欄ならログイン中プロフィールを自動検出）
    ttLockSingleVideoScroll: true,

    // Facebook
    fbBlockReels: true,

    // X (Twitter)
    xPreferFollowing: true,
    xLockImmersiveVideoScroll: true,

    // ドパガキラー共通 UI・意識ブレーキ
    showStatusPill: true,
    nudgeMinutes: 15, // 0 = OFF, 15 = 15分ごとに優しいリマインド
  });

  const PRESETS = Object.freeze({
    balanced: Object.freeze({
      preset: 'balanced',
      igBlockReelsTab: true,
      igBlockReelsFeed: true,
      igLockSingleReelScroll: true,
      igHideExploreGrid: true,
      igForceFollowingFeed: false,
      igHideSuggestedPosts: true,
      ytHideShortsTab: true,
      ytHideShortsShelves: true,
      ytShortsMode: 'redirect',
      ytDisableAutoplay: true,
      ytHideRecommendations: false,
      ytHideComments: false,
      ttBlockForYou: true,
      ttForYouMode: 'profile',
      ttLockSingleVideoScroll: true,
      fbBlockReels: true,
      xPreferFollowing: true,
      xLockImmersiveVideoScroll: true,
      showStatusPill: true,
      nudgeMinutes: 15,
    }),
    strict: Object.freeze({
      preset: 'strict',
      igBlockReelsTab: true,
      igBlockReelsFeed: true,
      igLockSingleReelScroll: true,
      igHideExploreGrid: true,
      igForceFollowingFeed: false,
      igHideSuggestedPosts: true,
      ytHideShortsTab: true,
      ytHideShortsShelves: true,
      ytShortsMode: 'block',
      ytDisableAutoplay: true,
      ytHideRecommendations: true,
      ytHideComments: true,
      ttBlockForYou: true,
      ttForYouMode: 'block',
      ttLockSingleVideoScroll: true,
      fbBlockReels: true,
      xPreferFollowing: true,
      xLockImmersiveVideoScroll: true,
      showStatusPill: true,
      nudgeMinutes: 10,
    }),
    chill: Object.freeze({
      preset: 'chill',
      igBlockReelsTab: true,
      igBlockReelsFeed: true,
      igLockSingleReelScroll: false,
      igHideExploreGrid: false,
      igForceFollowingFeed: false,
      igHideSuggestedPosts: true,
      ytHideShortsTab: true,
      ytHideShortsShelves: true,
      ytShortsMode: 'redirect',
      ytDisableAutoplay: true,
      ytHideRecommendations: false,
      ytHideComments: false,
      ttBlockForYou: true,
      ttForYouMode: 'following',
      ttLockSingleVideoScroll: false,
      fbBlockReels: true,
      xPreferFollowing: true,
      xLockImmersiveVideoScroll: false,
      showStatusPill: true,
      nudgeMinutes: 30,
    }),
  });

  // ---------------------------------------------------------------------------
  // プラットフォーム判定 & ローカル保存（外部通信ゼロ）
  // ---------------------------------------------------------------------------
  function detectPlatform(hostname) {
    const h = (hostname || '').toLowerCase();
    if (h === 'instagram.com' || h.endsWith('.instagram.com')) return 'instagram';
    if (h === 'youtube.com' || h.endsWith('.youtube.com')) return 'youtube';
    if (h === 'tiktok.com' || h.endsWith('.tiktok.com')) return 'tiktok';
    if (h === 'facebook.com' || h.endsWith('.facebook.com')) return 'facebook';
    if (h === 'x.com' || h.endsWith('.x.com') || h === 'twitter.com' || h.endsWith('.twitter.com')) return 'x';
    return null;
  }

  const PLATFORM = detectPlatform(location.hostname);
  if (!PLATFORM) return;

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return Object.assign({}, DEFAULT_SETTINGS);
      return Object.assign({}, DEFAULT_SETTINGS, JSON.parse(raw));
    } catch (_) {
      return Object.assign({}, DEFAULT_SETTINGS);
    }
  }

  function saveSettings(next) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (_) {
      // プライベートブラウズ等で保存不可でも動作継続
    }
  }

  function getTodayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function loadStats() {
    const today = getTodayKey();
    try {
      const raw = localStorage.getItem(STATS_KEY);
      if (!raw) return { date: today, blockedCount: 0, secondsToday: 0 };
      const parsed = JSON.parse(raw);
      if (parsed.date !== today) {
        return { date: today, blockedCount: 0, secondsToday: 0 };
      }
      return {
        date: today,
        blockedCount: Number(parsed.blockedCount) || 0,
        secondsToday: Number(parsed.secondsToday) || 0,
      };
    } catch (_) {
      return { date: today, blockedCount: 0, secondsToday: 0 };
    }
  }

  function saveStats(st) {
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(st));
    } catch (_) {
      // ignore
    }
  }

  let settings = loadSettings();
  let stats = loadStats();
  let sessionSeconds = 0;
  let lastNudgeMilestone = 0;

  function recordBlockedEvent(amount) {
    const n = amount || 1;
    const today = getTodayKey();
    if (stats.date !== today) {
      stats = { date: today, blockedCount: 0, secondsToday: 0 };
    }
    stats.blockedCount += n;
    saveStats(stats);
  }

  function getReclaimedMinutes() {
    return stats.blockedCount * RECLAIMED_MIN_PER_BLOCK;
  }

  // ---------------------------------------------------------------------------
  // DOM ヘルパー（YouTube 等の Trusted Types CSP 準拠：innerHTML 不使用）
  // ---------------------------------------------------------------------------
  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const key of Object.keys(attrs)) {
        const val = attrs[key];
        if (val === null || val === undefined || val === false) continue;
        if (key === 'style' && typeof val === 'object') {
          for (const sk of Object.keys(val)) {
            node.style[sk] = val[sk];
          }
        } else if (key.startsWith('on') && typeof val === 'function') {
          node.addEventListener(key.slice(2).toLowerCase(), val);
        } else if (key === 'className') {
          node.className = val;
        } else if (key === 'checked') {
          node.checked = Boolean(val);
        } else if (key === 'value') {
          node.value = String(val);
        } else {
          node.setAttribute(key, String(val));
        }
      }
    }
    if (children !== undefined && children !== null) {
      const list = Array.isArray(children) ? children : [children];
      for (const child of list) {
        if (child === null || child === undefined || child === false) continue;
        if (typeof child === 'string' || typeof child === 'number') {
          node.appendChild(document.createTextNode(String(child)));
        } else {
          node.appendChild(child);
        }
      }
    }
    return node;
  }

  function clearChildren(node) {
    while (node && node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    const mm = String(mins).padStart(2, '0');
    const ss = String(secs).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  function pauseVideosInside(root) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    const videos = root.querySelectorAll('video');
    for (let i = 0; i < videos.length; i++) {
      const v = videos[i];
      try {
        if (!v.paused) v.pause();
        v.muted = true;
      } catch (_) {
        // ignore
      }
    }
  }

  function pauseAllVideos() {
    pauseVideosInside(document);
  }

  function hideElement(node) {
    if (!node || node.nodeType !== 1) return false;
    if (node.getAttribute('data-dgk-hidden') === '1') return false;
    node.setAttribute('data-dgk-hidden', '1');
    node.style.setProperty('display', 'none', 'important');
    return true;
  }

  function unhideElement(node) {
    if (!node || node.nodeType !== 1) return false;
    if (node.getAttribute('data-dgk-hidden') !== '1') return false;
    node.removeAttribute('data-dgk-hidden');
    if (node.style && typeof node.style.removeProperty === 'function') {
      node.style.removeProperty('display');
    } else if (node.style) {
      node.style.display = '';
    }
    return true;
  }

  // ---------------------------------------------------------------------------
  // 2. SITE CSS RULES（プラットフォーム別の非表示ルール）
  // ---------------------------------------------------------------------------
  function buildSiteCss(cfg) {
    const rules = [];

    if (PLATFORM === 'instagram') {
      if (cfg.igForceFollowingFeed) {
        rules.push(`
          a[href="/?variant=home"],
          a[href^="/?variant=home&"] {
            display: none !important;
          }
        `);
      }

      if (cfg.igBlockReelsTab) {
        rules.push(`
          a[href="/reels/"],
          a[href="/reels"],
          nav a[href^="/reels"],
          header a[href^="/reels"],
          [role="tablist"] a[href^="/reels"],
          a[aria-label="Reels"],
          a[aria-label="リール"] {
            display: none !important;
          }
        `);
      }

      if (cfg.igHideExploreGrid) {
        rules.push(`
          html[data-dgk-ig-explore="1"] main a[href^="/p/"],
          html[data-dgk-ig-explore="1"] main a[href^="/reel/"],
          html[data-dgk-ig-explore="1"] main a[href^="/reels/"] {
            display: none !important;
          }
        `);
      }

      if (cfg.igLockSingleReelScroll) {
        rules.push(`
          html[data-dgk-scroll-lock="1"],
          html[data-dgk-scroll-lock="1"] body {
            overflow: hidden !important;
            overscroll-behavior: none !important;
          }
          html[data-dgk-scroll-lock="1"] main {
            overflow: hidden !important;
            touch-action: manipulation !important;
          }
        `);
      }
    }

    if (PLATFORM === 'youtube') {
      if (cfg.ytHideShortsTab) {
        rules.push(`
          ytm-pivot-bar-item-renderer:has(.pivot-shorts),
          ytm-pivot-bar-item-renderer:has(a[href="/shorts"]),
          ytm-pivot-bar-item-renderer:has(a[href^="/shorts/"]),
          ytd-guide-entry-renderer:has(a[title="Shorts"]),
          ytd-guide-entry-renderer:has(a[title="ショート"]),
          ytd-guide-entry-renderer:has(a[href="/shorts"]),
          ytd-mini-guide-entry-renderer:has(a[title="Shorts"]),
          ytd-mini-guide-entry-renderer:has(a[title="ショート"]),
          ytd-mini-guide-entry-renderer:has(a[href="/shorts"]),
          yt-tab-shape[tab-title="Shorts"],
          yt-tab-shape[tab-title="ショート"] {
            display: none !important;
          }
        `);
      }

      if (cfg.ytHideShortsShelves) {
        rules.push(`
          html:not([data-dgk-yt-history="1"]) ytm-reel-shelf-renderer,
          html:not([data-dgk-yt-history="1"]) ytd-reel-shelf-renderer,
          html:not([data-dgk-yt-history="1"]) ytd-rich-shelf-renderer[is-shorts],
          html:not([data-dgk-yt-history="1"]) ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts]),
          html:not([data-dgk-yt-history="1"]) ytm-rich-section-renderer:has(ytm-reel-shelf-renderer),
          html:not([data-dgk-yt-history="1"]) ytm-rich-section-renderer:has(ytm-shorts-lockup-view-model),
          html:not([data-dgk-yt-history="1"]) ytm-rich-section-renderer:has(ytm-shorts-lockup-view-model-v2),
          html:not([data-dgk-yt-history="1"]) grid-shelf-view-model:has(ytm-shorts-lockup-view-model),
          html:not([data-dgk-yt-history="1"]) grid-shelf-view-model:has(ytm-shorts-lockup-view-model-v2),
          html:not([data-dgk-yt-history="1"]) grid-shelf-view-model:has(a[href^="/shorts/"]),
          html:not([data-dgk-yt-history="1"]) ytd-rich-item-renderer:has(ytm-shorts-lockup-view-model),
          html:not([data-dgk-yt-history="1"]) ytd-rich-item-renderer:has(ytm-shorts-lockup-view-model-v2),
          html:not([data-dgk-yt-history="1"]) ytd-rich-item-renderer:has(a[href^="/shorts/"]),
          html:not([data-dgk-yt-history="1"]) ytm-rich-item-renderer:has(ytm-shorts-lockup-view-model),
          html:not([data-dgk-yt-history="1"]) ytm-rich-item-renderer:has(ytm-shorts-lockup-view-model-v2),
          html:not([data-dgk-yt-history="1"]) ytm-rich-item-renderer:has(a[href^="/shorts/"]),
          html:not([data-dgk-yt-history="1"]) ytm-video-with-context-renderer:has([data-style="SHORTS"]),
          html:not([data-dgk-yt-history="1"]) ytm-video-with-context-renderer:has(a[href^="/shorts/"]),
          html:not([data-dgk-yt-history="1"]) ytd-video-renderer:has([overlay-style="SHORTS"]),
          html:not([data-dgk-yt-history="1"]) ytd-video-renderer:has(a[href^="/shorts/"]),
          html:not([data-dgk-yt-history="1"]) ytd-grid-video-renderer:has([overlay-style="SHORTS"]),
          html:not([data-dgk-yt-history="1"]) ytm-compact-video-renderer:has(a[href^="/shorts/"]),
          html:not([data-dgk-yt-history="1"]) ytm-shorts-lockup-view-model,
          html:not([data-dgk-yt-history="1"]) ytm-shorts-lockup-view-model-v2,
          ytm-chip-cloud-chip-renderer:has([aria-label="Shorts"]),
          ytm-chip-cloud-chip-renderer:has([aria-label="ショート"]) {
            display: none !important;
          }
        `);
      }

      if (cfg.ytHideRecommendations) {
        rules.push(`
          #related,
          ytm-item-section-renderer[section-identifier="related-items"],
          .ytp-endscreen-content,
          .ytp-ce-element {
            display: none !important;
          }
        `);
      }

      if (cfg.ytHideComments) {
        rules.push(`
          #comments,
          ytm-comment-section-renderer,
          ytm-comments-entry-point-header-renderer {
            display: none !important;
          }
        `);
      }
    }

    if (PLATFORM === 'tiktok') {
      if (cfg.ttBlockForYou) {
        rules.push(`
          [data-e2e="nav-foryou"],
          [data-e2e="nav-explore"],
          a[href="/foryou"],
          a[href^="/foryou?"],
          a[href="/explore"],
          a[href^="/explore?"] {
            display: none !important;
          }
        `);
      }
      if (cfg.ttLockSingleVideoScroll) {
        rules.push(`
          html[data-dgk-scroll-lock="1"],
          html[data-dgk-scroll-lock="1"] body {
            overflow: hidden !important;
            overscroll-behavior: none !important;
          }
        `);
      }
    }

    if (PLATFORM === 'facebook') {
      if (cfg.fbBlockReels) {
        rules.push(`
          a[href="/reels/"],
          a[href^="/reels/"],
          a[href="/watch/"],
          a[href^="/watch"],
          a[aria-label="Reels"],
          a[aria-label="リール"],
          a[aria-label="Watch"],
          [role="tab"][aria-label="Reels"],
          [role="tab"][aria-label="リール"],
          [role="tab"][aria-label="Watch"] {
            display: none !important;
          }
          html[data-dgk-scroll-lock="1"],
          html[data-dgk-scroll-lock="1"] body {
            overflow: hidden !important;
            overscroll-behavior: none !important;
          }
        `);
      }
    }

    if (PLATFORM === 'x') {
      if (cfg.xLockImmersiveVideoScroll) {
        rules.push(`
          html[data-dgk-scroll-lock="1"],
          html[data-dgk-scroll-lock="1"] body {
            overflow: hidden !important;
            overscroll-behavior: none !important;
          }
        `);
      }
    }

    return rules.join('\n');
  }

  function applySiteCss() {
    const css = buildSiteCss(settings);
    let styleEl = document.getElementById(STYLE_ID);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = STYLE_ID;
      const target = document.head || document.documentElement;
      if (target) target.appendChild(styleEl);
    }
    if (styleEl.textContent !== css) {
      styleEl.textContent = css;
    }
  }

  // ---------------------------------------------------------------------------
  // 3. SCROLL LOCK ENGINE（単発視聴モードの連続スワイプ物理ロック）
  // ---------------------------------------------------------------------------
  let scrollLockActive = false;
  let touchStartY = null;

  function isInsideScrollableOverlay(target) {
    if (!target || typeof target.closest !== 'function') return false;
    if (target.closest('#' + HOST_ID)) return true;
    const dialog = target.closest('[role="dialog"], [data-e2e="comment-list"], .comment-container');
    return Boolean(dialog);
  }

  function onTouchStart(e) {
    if (!scrollLockActive) return;
    if (e.touches && e.touches.length === 1) {
      touchStartY = e.touches[0].clientY;
    }
  }

  function onTouchMove(e) {
    if (!scrollLockActive) return;
    if (isInsideScrollableOverlay(e.target)) return;
    if (touchStartY !== null && e.touches && e.touches.length === 1) {
      const dy = Math.abs(e.touches[0].clientY - touchStartY);
      if (dy > 10) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }
  }

  function onTouchEnd() {
    touchStartY = null;
  }

  function onWheel(e) {
    if (!scrollLockActive) return;
    if (isInsideScrollableOverlay(e.target)) return;
    if (Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }

  function onKeyDown(e) {
    if (!scrollLockActive) return;
    if (isInsideScrollableOverlay(e.target)) return;
    const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'PageDown' || e.key === 'PageUp') {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }

  window.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
  window.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
  window.addEventListener('touchend', onTouchEnd, { capture: true, passive: true });
  window.addEventListener('wheel', onWheel, { capture: true, passive: false });
  window.addEventListener('keydown', onKeyDown, { capture: true });

  function setScrollLock(enabled, bannerText, backUrl) {
    scrollLockActive = Boolean(enabled);
    if (document.documentElement) {
      if (scrollLockActive) {
        document.documentElement.setAttribute('data-dgk-scroll-lock', '1');
      } else {
        document.documentElement.removeAttribute('data-dgk-scroll-lock');
      }
    }
    updateSingleModeBanner(scrollLockActive ? bannerText : null, backUrl);
  }

  // ---------------------------------------------------------------------------
  // 4. SHADOW DOM UI（ドパガキラー独自ブランドUI：シアン＆ディープスレート）
  // ---------------------------------------------------------------------------
  let shadowRoot = null;
  let pillTimeNode = null;
  let pillWrapNode = null;
  let nudgeToastNode = null;
  let nudgeTextNode = null;
  let guardOverlayNode = null;
  let guardTitleNode = null;
  let guardDescNode = null;
  let guardReclaimNode = null;
  let guardExtraNode = null;
  let guardActionsNode = null;
  let singleBannerNode = null;
  let singleBannerTextNode = null;
  let singleBannerBackBtn = null;
  let settingsModalNode = null;
  let settingsBodyNode = null;
  let currentGuardActive = false;
  let currentGuardKey = '';

  const SHADOW_CSS = `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Hiragino Kaku Gothic ProN", sans-serif;
    }
    * { box-sizing: border-box; }

    .dgk-pill {
      position: fixed;
      right: 12px;
      bottom: calc(env(safe-area-inset-bottom, 0px) + 74px);
      z-index: 2147483645;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 11px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.86);
      color: #f8fafc;
      border: 1px solid rgba(56, 189, 248, 0.35);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.02em;
      box-shadow: 0 6px 18px rgba(2, 6, 23, 0.38);
      cursor: pointer;
      user-select: none;
      -webkit-user-select: none;
      -webkit-tap-highlight-color: transparent;
      transition: transform 0.15s ease, opacity 0.15s ease, border-color 0.2s ease;
    }
    .dgk-pill:active { transform: scale(0.95); }
    .dgk-pill-alert {
      border-color: rgba(251, 146, 60, 0.85);
      background: rgba(67, 20, 7, 0.9);
    }
    .dgk-pill-minimal {
      padding: 6px 8px;
      opacity: 0.48;
    }
    .dgk-pill-minimal .dgk-pill-dot,
    .dgk-pill-minimal .dgk-pill-time {
      display: none !important;
    }
    .dgk-pill-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #38bdf8;
      flex-shrink: 0;
    }
    .dgk-pill-alert .dgk-pill-dot {
      background: #fb923c;
    }
    .dgk-pill-time {
      font-variant-numeric: tabular-nums;
    }

    .dgk-nudge {
      position: fixed;
      left: 50%;
      bottom: calc(env(safe-area-inset-bottom, 0px) + 120px);
      transform: translateX(-50%);
      z-index: 2147483645;
      display: none;
      align-items: center;
      gap: 10px;
      max-width: calc(100vw - 24px);
      padding: 10px 14px;
      border-radius: 14px;
      background: rgba(15, 23, 42, 0.94);
      color: #f8fafc;
      border: 1px solid rgba(251, 146, 60, 0.65);
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.42);
      font-size: 12px;
      font-weight: 600;
      line-height: 1.45;
    }
    .dgk-nudge.open { display: inline-flex; }
    .dgk-nudge-close {
      border: none;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.14);
      color: #f8fafc;
      padding: 4px 9px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
    }

    .dgk-single-banner {
      position: fixed;
      top: calc(env(safe-area-inset-top, 0px) + 10px);
      left: 50%;
      transform: translateX(-50%);
      z-index: 2147483644;
      display: none;
      align-items: center;
      gap: 10px;
      max-width: calc(100vw - 24px);
      padding: 8px 12px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.9);
      color: #f8fafc;
      border: 1px solid rgba(56, 189, 248, 0.35);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      font-size: 12px;
      font-weight: 600;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
    }
    .dgk-single-banner.open { display: inline-flex; }
    .dgk-single-back {
      border: none;
      border-radius: 999px;
      background: #38bdf8;
      color: #082f49;
      padding: 4px 10px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
      white-space: nowrap;
    }

    .dgk-guard {
      position: fixed;
      inset: 0;
      z-index: 2147483646;
      display: none;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 28px 20px;
      background: radial-gradient(circle at top, rgba(30, 41, 59, 0.97), rgba(2, 6, 23, 0.98));
      color: #f8fafc;
      text-align: center;
    }
    .dgk-guard.open { display: flex; }
    .dgk-guard-card {
      width: 100%;
      max-width: 370px;
      padding: 26px 22px;
      border-radius: 22px;
      background: #0f172a;
      border: 1px solid rgba(56, 189, 248, 0.25);
      box-shadow: 0 20px 55px rgba(0, 0, 0, 0.55);
    }
    .dgk-guard-badge {
      display: inline-block;
      padding: 4px 11px;
      border-radius: 999px;
      background: rgba(56, 189, 248, 0.14);
      color: #38bdf8;
      font-size: 12px;
      font-weight: 800;
      margin-bottom: 12px;
      letter-spacing: 0.03em;
    }
    .dgk-guard-title {
      margin: 0 0 8px;
      font-size: 19px;
      font-weight: 800;
      line-height: 1.4;
      color: #ffffff;
    }
    .dgk-guard-desc {
      margin: 0 0 14px;
      font-size: 13.5px;
      line-height: 1.65;
      color: #94a3b8;
    }
    .dgk-guard-reclaim {
      margin: 0 0 18px;
      padding: 9px 12px;
      border-radius: 12px;
      background: rgba(56, 189, 248, 0.09);
      border: 1px solid rgba(56, 189, 248, 0.2);
      color: #bae6fd;
      font-size: 12px;
      font-weight: 700;
    }
    .dgk-guard-actions {
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    .dgk-btn {
      width: 100%;
      padding: 12px 16px;
      border-radius: 12px;
      border: none;
      font-size: 14px;
      font-weight: 800;
      cursor: pointer;
    }
    .dgk-btn-primary {
      background: #38bdf8;
      color: #082f49;
    }
    .dgk-btn-secondary {
      background: rgba(255, 255, 255, 0.08);
      color: #e2e8f0;
    }

    .dgk-modal-backdrop {
      position: fixed;
      inset: 0;
      z-index: 2147483647;
      display: none;
      align-items: flex-end;
      justify-content: center;
      background: rgba(2, 6, 23, 0.62);
      backdrop-filter: blur(5px);
      -webkit-backdrop-filter: blur(5px);
    }
    .dgk-modal-backdrop.open { display: flex; }
    .dgk-modal {
      width: 100%;
      max-width: 480px;
      max-height: 84vh;
      overflow-y: auto;
      background: #0f172a;
      color: #f8fafc;
      border-radius: 22px 22px 0 0;
      border-top: 1px solid rgba(56, 189, 248, 0.25);
      padding: 18px 18px calc(env(safe-area-inset-bottom, 0px) + 28px);
      box-shadow: 0 -10px 40px rgba(0, 0, 0, 0.55);
    }
    .dgk-modal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 14px;
    }
    .dgk-modal-title {
      font-size: 16px;
      font-weight: 800;
      color: #ffffff;
    }
    .dgk-close-btn {
      border: none;
      background: rgba(255, 255, 255, 0.1);
      color: #e2e8f0;
      width: 30px;
      height: 30px;
      border-radius: 50%;
      font-size: 15px;
      cursor: pointer;
    }
    .dgk-stats-row {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-bottom: 14px;
    }
    .dgk-stat-box {
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 12px;
      padding: 10px 6px;
      text-align: center;
    }
    .dgk-stat-val {
      font-size: 15px;
      font-weight: 800;
      color: #38bdf8;
      font-variant-numeric: tabular-nums;
    }
    .dgk-stat-lbl {
      font-size: 11px;
      color: #94a3b8;
      margin-top: 3px;
    }
    .dgk-preset-bar {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      margin-bottom: 14px;
    }
    .dgk-preset-btn {
      padding: 9px 6px;
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.04);
      color: #cbd5e1;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .dgk-preset-btn.active {
      background: rgba(56, 189, 248, 0.18);
      border-color: #38bdf8;
      color: #e0f2fe;
    }
    .dgk-section-title {
      font-size: 11.5px;
      font-weight: 800;
      color: #94a3b8;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin: 14px 0 8px;
    }
    .dgk-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 11px 12px;
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.04);
      margin-bottom: 8px;
    }
    .dgk-row-text {
      flex: 1;
      min-width: 0;
    }
    .dgk-row-label {
      font-size: 13.5px;
      font-weight: 700;
      color: #f8fafc;
    }
    .dgk-row-sub {
      font-size: 11.5px;
      color: #94a3b8;
      margin-top: 2px;
      line-height: 1.4;
    }
    .dgk-switch {
      position: relative;
      width: 44px;
      height: 26px;
      flex-shrink: 0;
    }
    .dgk-switch input {
      opacity: 0;
      width: 0;
      height: 0;
      position: absolute;
    }
    .dgk-slider {
      position: absolute;
      inset: 0;
      border-radius: 999px;
      background: #334155;
      transition: background 0.2s ease;
      cursor: pointer;
    }
    .dgk-slider::before {
      content: "";
      position: absolute;
      width: 20px;
      height: 20px;
      left: 3px;
      top: 3px;
      border-radius: 50%;
      background: #ffffff;
      transition: transform 0.2s ease;
    }
    .dgk-switch input:checked + .dgk-slider {
      background: #38bdf8;
    }
    .dgk-switch input:checked + .dgk-slider::before {
      transform: translateX(18px);
    }
    .dgk-select {
      background: #1e293b;
      color: #f8fafc;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 8px;
      padding: 6px 8px;
      font-size: 12px;
      font-weight: 700;
    }
    .dgk-input {
      background: #1e293b;
      color: #f8fafc;
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 10px;
      padding: 8px 10px;
      font-size: 13px;
      width: 124px;
    }
    .dgk-guard-extra:not(:empty) {
      margin-bottom: 10px;
    }
    .dgk-guard-profile-form {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .dgk-guard-input {
      width: 100%;
      padding: 11px 12px;
      font-size: 14px;
    }
    .dgk-footer-actions {
      display: flex;
      gap: 8px;
      margin-top: 16px;
    }
    .dgk-privacy-note {
      text-align: center;
      font-size: 11px;
      color: #64748b;
      margin-top: 12px;
    }
  `;

  function ensureUiHost() {
    const existing = document.getElementById(HOST_ID);
    if (shadowRoot) {
      if (existing && document.body && existing.parentNode !== document.body) {
        document.body.appendChild(existing);
      }
      return true;
    }
    const parent = document.body || document.documentElement;
    if (!parent) return false;

    if (existing && existing.shadowRoot) {
      shadowRoot = existing.shadowRoot;
      return true;
    }

    const host = document.createElement('div');
    host.id = HOST_ID;
    shadowRoot = host.attachShadow({ mode: 'open' });

    const styleEl = document.createElement('style');
    styleEl.textContent = SHADOW_CSS;
    shadowRoot.appendChild(styleEl);

    // 1. ステータスピル（滞在タイマー＆設定ボタン）
    pillTimeNode = el('span', { className: 'dgk-pill-time' }, '00:00');
    pillWrapNode = el(
      'button',
      {
        type: 'button',
        className: 'dgk-pill',
        'aria-label': 'ドパガキラー設定を開く',
        onClick: openSettingsModal,
      },
      [el('span', { className: 'dgk-pill-dot' }), pillTimeNode, el('span', null, '⚡')]
    );
    shadowRoot.appendChild(pillWrapNode);
    updatePillVisibility();

    // 2. 滞在リマインドトースト（意識ブレーキ）
    nudgeTextNode = el('span', null, '');
    nudgeToastNode = el('div', { className: 'dgk-nudge' }, [
      nudgeTextNode,
      el(
        'button',
        {
          type: 'button',
          className: 'dgk-nudge-close',
          onClick: function () {
            nudgeToastNode.classList.remove('open');
          },
        },
        '閉じる'
      ),
    ]);
    shadowRoot.appendChild(nudgeToastNode);

    // 3. 単発視聴モードバナー
    singleBannerTextNode = el('span', null, '');
    singleBannerBackBtn = el('button', { type: 'button', className: 'dgk-single-back' }, '← 戻る');
    singleBannerNode = el('div', { className: 'dgk-single-banner' }, [
      singleBannerTextNode,
      singleBannerBackBtn,
    ]);
    shadowRoot.appendChild(singleBannerNode);

    // 4. クールダウン＆ブロック画面
    guardTitleNode = el('h2', { className: 'dgk-guard-title' }, '');
    guardDescNode = el('p', { className: 'dgk-guard-desc' }, '');
    guardReclaimNode = el('div', { className: 'dgk-guard-reclaim' }, '');
    guardExtraNode = el('div', { className: 'dgk-guard-extra' });
    guardActionsNode = el('div', { className: 'dgk-guard-actions' });
    guardOverlayNode = el('div', { className: 'dgk-guard' }, [
      el('div', { className: 'dgk-guard-card' }, [
        el('div', { className: 'dgk-guard-badge' }, '⚡ ドパガキラー 保護中'),
        guardTitleNode,
        guardDescNode,
        guardReclaimNode,
        guardExtraNode,
        guardActionsNode,
      ]),
    ]);
    shadowRoot.appendChild(guardOverlayNode);

    // 5. 設定モーダル
    settingsBodyNode = el('div');
    settingsModalNode = el(
      'div',
      {
        className: 'dgk-modal-backdrop',
        onClick: function (e) {
          if (e.target === settingsModalNode) closeSettingsModal();
        },
      },
      [
        el('div', { className: 'dgk-modal' }, [
          el('div', { className: 'dgk-modal-header' }, [
            el('div', { className: 'dgk-modal-title' }, '⚡ ドパガキラー 設定'),
            el('button', { type: 'button', className: 'dgk-close-btn', onClick: closeSettingsModal }, '×'),
          ]),
          settingsBodyNode,
        ]),
      ]
    );
    shadowRoot.appendChild(settingsModalNode);

    parent.appendChild(host);
    return true;
  }

  function updatePillVisibility() {
    if (!pillWrapNode) return;
    if (settings.showStatusPill) {
      pillWrapNode.classList.remove('dgk-pill-minimal');
    } else {
      pillWrapNode.classList.add('dgk-pill-minimal');
    }
  }

  function showNudgeToast(minutes) {
    if (!ensureUiHost() || !nudgeToastNode) return;
    nudgeTextNode.textContent = `⏱ ${minutes}分経過しました。見たいものは見終わりましたか？`;
    nudgeToastNode.classList.add('open');
    if (pillWrapNode) pillWrapNode.classList.add('dgk-pill-alert');
  }

  function updateSingleModeBanner(text, backUrl) {
    if (!ensureUiHost() || !singleBannerNode) return;
    if (!text) {
      singleBannerNode.classList.remove('open');
      return;
    }
    singleBannerTextNode.textContent = text;
    singleBannerBackBtn.onclick = function () {
      if (backUrl) {
        location.href = backUrl;
      } else if (history.length > 1) {
        history.back();
      } else {
        location.href = '/';
      }
    };
    singleBannerNode.classList.add('open');
  }

  function showGuardOverlay(title, desc, buttons, guardKey, extraBuilder) {
    pauseAllVideos();
    if (!ensureUiHost() || !guardOverlayNode) return;
    const key = guardKey || `${title}|${desc}|${buttons.length}`;
    if (currentGuardActive && currentGuardKey === key && guardOverlayNode.classList.contains('open')) {
      return;
    }
    if (!currentGuardActive) {
      recordBlockedEvent(1);
    }
    currentGuardActive = true;
    currentGuardKey = key;
    guardTitleNode.textContent = title;
    guardDescNode.textContent = desc;
    guardReclaimNode.textContent = `今日 ${stats.blockedCount} 回ブロック・約 ${getReclaimedMinutes()} 分を取り戻しました`;
    clearChildren(guardExtraNode);
    if (typeof extraBuilder === 'function') {
      const extraEl = extraBuilder();
      if (extraEl) guardExtraNode.appendChild(extraEl);
    }
    clearChildren(guardActionsNode);
    for (const b of buttons) {
      const btn = el(
        'button',
        {
          type: 'button',
          className: b.primary ? 'dgk-btn dgk-btn-primary' : 'dgk-btn dgk-btn-secondary',
          onClick: b.onClick,
        },
        b.label
      );
      guardActionsNode.appendChild(btn);
    }
    guardOverlayNode.classList.add('open');
  }

  function hideGuardOverlay() {
    currentGuardActive = false;
    currentGuardKey = '';
    if (guardOverlayNode) {
      guardOverlayNode.classList.remove('open');
    }
  }

  function buildToggleRow(label, sub, key, draft) {
    const input = el('input', {
      type: 'checkbox',
      checked: Boolean(draft[key]),
      onChange: function (e) {
        draft[key] = Boolean(e.target.checked);
        draft.preset = 'custom';
      },
    });
    return el('div', { className: 'dgk-row' }, [
      el('div', { className: 'dgk-row-text' }, [
        el('div', { className: 'dgk-row-label' }, label),
        sub ? el('div', { className: 'dgk-row-sub' }, sub) : null,
      ]),
      el('label', { className: 'dgk-switch' }, [input, el('span', { className: 'dgk-slider' })]),
    ]);
  }

  function renderSettingsModalBody(draft) {
    clearChildren(settingsBodyNode);

    // 統計（今回の滞在・今日のブロック数・取り戻した推定時間）
    settingsBodyNode.appendChild(
      el('div', { className: 'dgk-stats-row' }, [
        el('div', { className: 'dgk-stat-box' }, [
          el('div', { className: 'dgk-stat-val' }, formatDuration(sessionSeconds)),
          el('div', { className: 'dgk-stat-lbl' }, '今回の滞在'),
        ]),
        el('div', { className: 'dgk-stat-box' }, [
          el('div', { className: 'dgk-stat-val' }, `${stats.blockedCount}回`),
          el('div', { className: 'dgk-stat-lbl' }, '今日のブロック'),
        ]),
        el('div', { className: 'dgk-stat-box' }, [
          el('div', { className: 'dgk-stat-val' }, `約${getReclaimedMinutes()}分`),
          el('div', { className: 'dgk-stat-lbl' }, '取り戻した時間'),
        ]),
      ])
    );

    // 3段階プリセットバー
    settingsBodyNode.appendChild(el('div', { className: 'dgk-section-title' }, '強さプリセット'));
    const presetDefs = [
      { id: 'balanced', label: 'バランス' },
      { id: 'strict', label: 'ストイック' },
      { id: 'chill', label: 'ゆるめ' },
    ];
    settingsBodyNode.appendChild(
      el(
        'div',
        { className: 'dgk-preset-bar' },
        presetDefs.map(function (p) {
          return el(
            'button',
            {
              type: 'button',
              className: draft.preset === p.id ? 'dgk-preset-btn active' : 'dgk-preset-btn',
              onClick: function () {
                const keepUsername = draft.ttMyUsername || '';
                Object.assign(draft, PRESETS[p.id], { ttMyUsername: keepUsername });
                renderSettingsModalBody(draft);
              },
            },
            p.label
          );
        })
      )
    );

    const platformNames = {
      instagram: 'Instagram 設定',
      youtube: 'YouTube 設定',
      tiktok: 'TikTok 設定',
      facebook: 'Facebook 設定',
      x: 'X (Twitter) 設定',
    };
    settingsBodyNode.appendChild(el('div', { className: 'dgk-section-title' }, platformNames[PLATFORM]));

    if (PLATFORM === 'instagram') {
      settingsBodyNode.appendChild(
        buildToggleRow('Reels タブを非表示', 'ナビゲーションのリールアイコンを消します', 'igBlockReelsTab', draft)
      );
      settingsBodyNode.appendChild(
        buildToggleRow('Reels フィードをブロック', '/reels/ の無限スクロールを遮断します', 'igBlockReelsFeed', draft)
      );
      settingsBodyNode.appendChild(
        buildToggleRow(
          '単発リール視聴ロック',
          'DM等で送られた1本は再生可・次へのスワイプ不可',
          'igLockSingleReelScroll',
          draft
        )
      );
      settingsBodyNode.appendChild(
        buildToggleRow(
          '発見 (Explore) グリッドを非表示',
          '検索バーを残し、おすすめ一覧を消します',
          'igHideExploreGrid',
          draft
        )
      );
      settingsBodyNode.appendChild(
        buildToggleRow(
          'フォロー外・おすすめ・広告を非表示（推奨）',
          'ストーリー欄を残したまま、Follow付き投稿・広告・おすすめリール棚を自動除去',
          'igHideSuggestedPosts',
          draft
        )
      );
      settingsBodyNode.appendChild(
        buildToggleRow(
          'フォロー中専用URLへ強制切替（ストーリー非表示）',
          '/?variant=following に固定（Instagramの仕様上、上部ストーリー欄は消えます）',
          'igForceFollowingFeed',
          draft
        )
      );
    }

    if (PLATFORM === 'youtube') {
      settingsBodyNode.appendChild(
        buildToggleRow('Shorts タブを非表示', '下部バー・チャンネル内のショートタブを消します', 'ytHideShortsTab', draft)
      );
      settingsBodyNode.appendChild(
        buildToggleRow(
          'Shorts 棚・検索結果を非表示',
          'ホーム・検索・登録チャンネルからショートを除去',
          'ytHideShortsShelves',
          draft
        )
      );

      const select = el(
        'select',
        {
          className: 'dgk-select',
          onChange: function (e) {
            draft.ytShortsMode = e.target.value;
            draft.preset = 'custom';
          },
        },
        [
          el('option', { value: 'redirect', selected: draft.ytShortsMode === 'redirect' ? 'selected' : null }, '通常再生へ変換'),
          el('option', { value: 'block', selected: draft.ytShortsMode === 'block' ? 'selected' : null }, '完全ブロック'),
        ]
      );
      select.value = draft.ytShortsMode;
      settingsBodyNode.appendChild(
        el('div', { className: 'dgk-row' }, [
          el('div', { className: 'dgk-row-text' }, [
            el('div', { className: 'dgk-row-label' }, 'Shorts リンクを開いたとき'),
            el('div', { className: 'dgk-row-sub' }, '通常再生ならスワイプせず1本だけ見られます'),
          ]),
          select,
        ])
      );

      settingsBodyNode.appendChild(
        buildToggleRow('自動連続再生をOFF', '動画終了後に自動で次へ行くのを防ぎます', 'ytDisableAutoplay', draft)
      );
      settingsBodyNode.appendChild(
        buildToggleRow('関連動画・おすすめを非表示', '集中視聴モード（デフォルトOFF）', 'ytHideRecommendations', draft)
      );
      settingsBodyNode.appendChild(
        buildToggleRow('コメント欄を非表示', '集中視聴モード（デフォルトOFF）', 'ytHideComments', draft)
      );
    }

    if (PLATFORM === 'tiktok') {
      settingsBodyNode.appendChild(
        buildToggleRow('For You (おすすめ) を無効化', 'おすすめ・発見の無限スクロールを遮断します', 'ttBlockForYou', draft)
      );

      const ttMode = draft.ttForYouMode || 'profile';
      const ttSelect = el(
        'select',
        {
          className: 'dgk-select',
          onChange: function (e) {
            draft.ttForYouMode = e.target.value;
            draft.preset = 'custom';
          },
        },
        [
          el('option', { value: 'profile', selected: ttMode === 'profile' ? 'selected' : null }, '自分のプロフィールへ'),
          el('option', { value: 'following', selected: ttMode === 'following' ? 'selected' : null }, 'フォロー中フィードへ'),
          el('option', { value: 'block', selected: ttMode === 'block' ? 'selected' : null }, 'ブロック画面を表示'),
        ]
      );
      ttSelect.value = ttMode;
      settingsBodyNode.appendChild(
        el('div', { className: 'dgk-row' }, [
          el('div', { className: 'dgk-row-text' }, [
            el('div', { className: 'dgk-row-label' }, 'おすすめを開いたとき'),
            el('div', { className: 'dgk-row-sub' }, 'プロフィールからフォロー中→相手の動画一覧を見る設定がおすすめ'),
          ]),
          ttSelect,
        ])
      );

      const userInput = el('input', {
        type: 'text',
        className: 'dgk-input',
        placeholder: '@your_id',
        value: draft.ttMyUsername || '',
        autocomplete: 'off',
        autocapitalize: 'none',
        onInput: function (e) {
          draft.ttMyUsername = e.target.value;
        },
      });
      settingsBodyNode.appendChild(
        el('div', { className: 'dgk-row' }, [
          el('div', { className: 'dgk-row-text' }, [
            el('div', { className: 'dgk-row-label' }, '自分の TikTok ID'),
            el('div', { className: 'dgk-row-sub' }, '設定すると自動で自分のプロフィールへ移動します'),
          ]),
          userInput,
        ])
      );

      settingsBodyNode.appendChild(
        buildToggleRow('単発動画の連続スワイプを禁止', '1本視聴時の次スワイプを防ぎ、一覧から選んで見られます', 'ttLockSingleVideoScroll', draft)
      );
    }

    if (PLATFORM === 'facebook') {
      settingsBodyNode.appendChild(
        buildToggleRow('Reels / Watch をブロック', 'リールタブ・棚・連続スワイプを遮断します', 'fbBlockReels', draft)
      );
    }

    if (PLATFORM === 'x') {
      settingsBodyNode.appendChild(
        buildToggleRow('「フォロー中」タブを優先', 'ホーム表示時に自動でフォロー中へ切替', 'xPreferFollowing', draft)
      );
      settingsBodyNode.appendChild(
        buildToggleRow('縦動画スワイプをブロック', '動画フルスクリーン時の連続スクロールを禁止', 'xLockImmersiveVideoScroll', draft)
      );
    }

    settingsBodyNode.appendChild(el('div', { className: 'dgk-section-title' }, '共通・意識ブレーキ'));
    settingsBodyNode.appendChild(
      buildToggleRow('滞在タイマーを表示', '画面右下に経過時間と ⚡ 設定ボタンを表示', 'showStatusPill', draft)
    );

    const nudgeVal = Number(draft.nudgeMinutes) || 0;
    const nudgeSelect = el(
      'select',
      {
        className: 'dgk-select',
        onChange: function (e) {
          draft.nudgeMinutes = Number(e.target.value) || 0;
          draft.preset = 'custom';
        },
      },
      [
        el('option', { value: '0', selected: nudgeVal === 0 ? 'selected' : null }, 'OFF'),
        el('option', { value: '10', selected: nudgeVal === 10 ? 'selected' : null }, '10分ごと'),
        el('option', { value: '15', selected: nudgeVal === 15 ? 'selected' : null }, '15分ごと'),
        el('option', { value: '30', selected: nudgeVal === 30 ? 'selected' : null }, '30分ごと'),
      ]
    );
    nudgeSelect.value = String(nudgeVal);
    settingsBodyNode.appendChild(
      el('div', { className: 'dgk-row' }, [
        el('div', { className: 'dgk-row-text' }, [
          el('div', { className: 'dgk-row-label' }, '滞在リマインダー'),
          el('div', { className: 'dgk-row-sub' }, '一定時間ごとにそっと声かけしてダラダラ視聴を防止'),
        ]),
        nudgeSelect,
      ])
    );

    settingsBodyNode.appendChild(
      el('div', { className: 'dgk-footer-actions' }, [
        el(
          'button',
          {
            type: 'button',
            className: 'dgk-btn dgk-btn-secondary',
            onClick: function () {
              settings = Object.assign({}, DEFAULT_SETTINGS);
              saveSettings(settings);
              closeSettingsModal();
              location.reload();
            },
          },
          '初期値に戻す'
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'dgk-btn dgk-btn-primary',
            onClick: function () {
              settings = Object.assign({}, draft);
              saveSettings(settings);
              closeSettingsModal();
              applySiteCss();
              updatePillVisibility();
              runRouteAndDomGuard(true);
            },
          },
          '保存して反映'
        ),
      ])
    );

    settingsBodyNode.appendChild(
      el('div', { className: 'dgk-privacy-note' }, 'ドパガキラー v1.0.0 — 完全無料・外部通信ゼロ・MITオープンソース')
    );
  }

  function openSettingsModal() {
    if (!ensureUiHost() || !settingsModalNode) return;
    const draft = Object.assign({}, settings);
    renderSettingsModalBody(draft);
    settingsModalNode.classList.add('open');
  }

  function closeSettingsModal() {
    if (settingsModalNode) {
      settingsModalNode.classList.remove('open');
    }
  }

  // ---------------------------------------------------------------------------
  // 5. PLATFORM GUARD HANDLERS
  // ---------------------------------------------------------------------------
  let lastNonShortPath = '/';
  let lastTikTokSafePath = '/following';
  let allowedSingleId = null;
  let lastCheckedHref = '';
  let xSwitchedFollowingOnce = false;
  const IG_FOLLOWING_REDIR_KEY = '__dopagakiller_ig_following_redir__';
  let igLastFollowingRedirAt = 0;
  let igHomeClickListenerAttached = false;
  const TT_REDIR_KEY = '__dopagakiller_tt_redir__';
  const TT_PROFILE_CACHE_KEY = '__dopagakiller_tt_profile__';
  let ttLastRedirectAt = 0;
  let ttTriedFollowingTab = false;

  // --- Instagram ---
  function getInstagramVariant(searchStr) {
    const m = /(?:^|[?&])variant=([^&#]+)/i.exec(searchStr || '');
    if (!m) return '';
    try {
      return decodeURIComponent(m[1]).toLowerCase();
    } catch (_) {
      return m[1].toLowerCase();
    }
  }

  function buildInstagramFollowingUrl() {
    const raw = (location.search || '').replace(/^\?/, '');
    const parts = raw
      ? raw.split('&').filter(function (p) {
          return p && !/^variant=/i.test(p);
        })
      : [];
    parts.push('variant=following');
    return `${location.origin}/?${parts.join('&')}`;
  }

  function readIgFollowingRedirectTs() {
    let ts = igLastFollowingRedirAt;
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage) {
        const raw = Number(sessionStorage.getItem(IG_FOLLOWING_REDIR_KEY) || '0');
        if (raw > ts) ts = raw;
      }
    } catch (_) {
      // ignore
    }
    return ts;
  }

  function writeIgFollowingRedirectTs(ts) {
    igLastFollowingRedirAt = ts;
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage) {
        if (ts > 0) {
          sessionStorage.setItem(IG_FOLLOWING_REDIR_KEY, String(ts));
        } else {
          sessionStorage.removeItem(IG_FOLLOWING_REDIR_KEY);
        }
      }
    } catch (_) {
      // ignore
    }
  }

  function isInstagramLoginScreen() {
    return Boolean(document.querySelector('form#loginForm, input[name="password"], input[name="username"]'));
  }

  function ensureInstagramHomeLinkGuard() {
    if (igHomeClickListenerAttached) return;
    igHomeClickListenerAttached = true;
    document.addEventListener(
      'click',
      function (e) {
        if (!settings.igForceFollowingFeed) return;
        const target = e.target;
        if (!target || typeof target.closest !== 'function') return;
        const link = target.closest('a[href]');
        if (!link) return;
        const href = (link.getAttribute('href') || '').trim();
        const isRootHomeLink =
          href === '/' ||
          href === '/?variant=home' ||
          href.startsWith('/?variant=home&') ||
          link.getAttribute('data-dgk-ig-home') === '1';
        if (!isRootHomeLink) return;
        if (href.indexOf('variant=favorites') !== -1) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        writeIgFollowingRedirectTs(0);
        location.href = `${location.origin}/?variant=following`;
      },
      true
    );
  }

  function containsInstagramStories(node) {
    if (!node || typeof node.querySelector !== 'function') return false;
    return Boolean(
      node.querySelector(
        'a[href*="/stories/"], [aria-label*="Story by"], [aria-label*="ストーリーズ"], [aria-label*="ストーリー"], [role="menu"] canvas'
      )
    );
  }

  function isSuggestedOrAdInstagramArticle(art) {
    if (containsInstagramStories(art)) {
      return false;
    }
    if (art.querySelector('a[href*="/ads/about"], a[href*="ad_id="]')) {
      return true;
    }

    // 投稿ヘッダー付近の「Follow / フォローする」ボタン ＝ フォロー外の差し込み投稿
    const btns = art.querySelectorAll(
      'header button, header [role="button"], header span, header div[dir="auto"], button, [role="button"]'
    );
    const btnLimit = Math.min(btns.length, 18);
    for (let b = 0; b < btnLimit; b++) {
      const btn = btns[b];
      if (typeof btn.closest === 'function' && btn.closest('ul, form')) continue;
      const bt = (btn.textContent || '').trim();
      if (bt === 'Follow' || bt === 'フォローする') {
        return true;
      }
    }

    const SUGGESTED_EXACT = [
      'おすすめ',
      'おすすめの投稿',
      'おすすめのリール',
      'おすすめのアカウント',
      '広告',
      'タイアップ投稿',
      'Threads',
      'Suggested for you',
      'Suggested posts',
      'Suggested reels',
      'Sponsored',
      'Ad',
      'Paid partnership',
    ];
    const spans = art.querySelectorAll('span, div[dir="auto"], a');
    const limit = Math.min(spans.length, 36);
    for (let j = 0; j < limit; j++) {
      const node = spans[j];
      const aria = node.getAttribute ? (node.getAttribute('aria-label') || '').trim() : '';
      if (aria === 'Sponsored' || aria === '広告' || aria === 'Ad') {
        return true;
      }
      const txt = (node.textContent || '').trim();
      if (!txt || txt.length > 48) continue;
      if (SUGGESTED_EXACT.indexOf(txt) !== -1) {
        return true;
      }
      const lower = txt.toLowerCase();
      if (
        lower.startsWith('because you ') ||
        lower.startsWith('followed by ') ||
        (txt.length <= 32 && lower.startsWith('suggested '))
      ) {
        return true;
      }
    }

    return false;
  }

  function handleInstagram(isRouteChange) {
    const path = location.pathname;
    const isHomePath = path === '/' || path === '';
    const igVariant = getInstagramVariant(location.search);
    const homeTargetUrl = settings.igForceFollowingFeed ? '/?variant=following' : '/';
    const isExplore = path === '/explore' || path.startsWith('/explore/');
    if (document.documentElement) {
      if (isExplore) {
        document.documentElement.setAttribute('data-dgk-ig-explore', '1');
      } else {
        document.documentElement.removeAttribute('data-dgk-ig-explore');
      }
    }

    // 0. ホームを「フォロー中のみ (/?variant=following)」に自動固定
    if (settings.igForceFollowingFeed) {
      ensureInstagramHomeLinkGuard();

      const homeLinks = document.querySelectorAll('a[href="/"], a[href="/?variant=home"]');
      for (let i = 0; i < homeLinks.length; i++) {
        const hl = homeLinks[i];
        hl.setAttribute('data-dgk-ig-home', '1');
        hl.setAttribute('href', '/?variant=following');
      }

      if (isHomePath && igVariant !== 'following' && igVariant !== 'favorites' && !isInstagramLoginScreen()) {
        const now = Date.now();
        const prevTs = readIgFollowingRedirectTs();
        if (!prevTs || now - prevTs > 4000) {
          writeIgFollowingRedirectTs(now);
          pauseAllVideos();
          location.replace(buildInstagramFollowingUrl());
          return;
        }
      }
    }

    // 1. /reels、/reels/、/reels/audio/... (無限リールフィード)
    const isReelsFeedRoot = /^\/reels\/?$/.test(path) || /^\/reels\/audio\b/.test(path);
    const singleReelMatch = isReelsFeedRoot ? null : path.match(/^\/(?:reel|reels)\/([A-Za-z0-9_-]+)/);

    if (isReelsFeedRoot) {
      allowedSingleId = null;
      setScrollLock(false, null, null);
      if (settings.igBlockReelsFeed) {
        showGuardOverlay(
          'Reels フィードをブロックしました',
          '短い動画の無限スクロールを停止しています。DM やフォロー中の投稿はそのまま使えます。',
          [
            {
              label: 'ホーム（フォロー中）に戻る',
              primary: true,
              onClick: function () {
                location.href = homeTargetUrl;
              },
            },
            {
              label: 'DM（メッセージ）を開く',
              primary: false,
              onClick: function () {
                location.href = '/direct/inbox/';
              },
            },
          ]
        );
        return;
      }
    } else if (singleReelMatch) {
      const reelId = singleReelMatch[1];
      if (settings.igLockSingleReelScroll) {
        if (allowedSingleId === null) {
          allowedSingleId = reelId;
        }
        if (reelId !== allowedSingleId) {
          setScrollLock(false, null, null);
          showGuardOverlay(
            '次のリールへの移動をブロックしました',
            '送られた1本目の動画のみ視聴できます。連続スクロールを防ぐため停止しました。',
            [
              {
                label: '元の画面に戻る',
                primary: true,
                onClick: function () {
                  allowedSingleId = null;
                  location.href = lastNonShortPath || homeTargetUrl;
                },
              },
              {
                label: 'DM を開く',
                primary: false,
                onClick: function () {
                  allowedSingleId = null;
                  location.href = '/direct/inbox/';
                },
              },
            ]
          );
          return;
        }
        hideGuardOverlay();
        setScrollLock(true, '🔒 単発視聴モード（次へのスワイプ不可）', lastNonShortPath || homeTargetUrl);
      } else if (settings.igBlockReelsFeed && path.startsWith('/reels/')) {
        showGuardOverlay(
          'Reels をブロックしました',
          'リール再生は設定によりブロックされています。',
          [
            {
              label: 'ホーム（フォロー中）に戻る',
              primary: true,
              onClick: function () {
                location.href = homeTargetUrl;
              },
            },
          ]
        );
        return;
      }
    } else {
      if (!path.startsWith('/reel')) {
        lastNonShortPath = path + location.search;
      }
      allowedSingleId = null;
      hideGuardOverlay();
      setScrollLock(false, null, null);
    }

    // 2. DOM クリーンアップ
    if (settings.igBlockReelsTab) {
      const navLinks = document.querySelectorAll('a[href="/reels/"], a[href="/reels"]');
      for (let i = 0; i < navLinks.length; i++) {
        hideElement(navLinks[i]);
      }
    }

    if (settings.igHideSuggestedPosts && isHomePath) {
      let suggestedDivider = null;
      if (igVariant !== 'following' && igVariant !== 'favorites') {
        const dividerCandidates = document.querySelectorAll('main span, main h2, main h3');
        for (let i = 0; i < dividerCandidates.length; i++) {
          const dt = (dividerCandidates[i].textContent || '').trim();
          if (
            dt === 'Suggested posts' ||
            dt === 'おすすめの投稿' ||
            dt === 'Suggested Posts' ||
            dt === "You're all caught up" ||
            dt === 'You\u2019re all caught up' ||
            dt.indexOf('すべてチェックしました') !== -1
          ) {
            suggestedDivider = dividerCandidates[i];
            break;
          }
        }
      }

      const articles = document.querySelectorAll('article');
      for (let i = 0; i < articles.length; i++) {
        const art = articles[i];
        if (containsInstagramStories(art)) {
          if (art.getAttribute('data-dgk-hidden') === '1') unhideElement(art);
          continue;
        }
        let afterSuggestedDivider = false;
        if (
          suggestedDivider &&
          typeof suggestedDivider.compareDocumentPosition === 'function' &&
          (suggestedDivider.compareDocumentPosition(art) & 4) !== 0
        ) {
          afterSuggestedDivider = true;
        }
        if (afterSuggestedDivider || isSuggestedOrAdInstagramArticle(art)) {
          pauseVideosInside(art);
          if (hideElement(art)) recordBlockedEvent(1);
        } else if (art.getAttribute('data-dgk-hidden') === '1') {
          unhideElement(art);
        }
      }
    }

    if ((settings.igBlockReelsFeed || settings.igHideSuggestedPosts) && isHomePath) {
      const headings = document.querySelectorAll('main span, main h2, main h3');
      for (let i = 0; i < headings.length; i++) {
        const t = (headings[i].textContent || '').trim();
        const isReelShelfHeading =
          settings.igBlockReelsFeed &&
          (t === 'Suggested reels' || t === 'おすすめのリール' || t === 'Reels' || t === 'リール');
        const isSuggestedCardHeading =
          settings.igHideSuggestedPosts &&
          (t === 'Suggested for you' ||
            t === 'おすすめのアカウント' ||
            t === 'Suggested posts' ||
            t === 'おすすめの投稿' ||
            t === 'Threads');
        if (!isReelShelfHeading && !isSuggestedCardHeading) continue;

        const section = headings[i].closest('article, section');
        if (section && !containsInstagramStories(section) && section.querySelectorAll('article').length <= 1) {
          if (isReelShelfHeading) {
            if (section.querySelectorAll('a[href*="/reel/"]').length >= 1) {
              pauseVideosInside(section);
              if (hideElement(section)) recordBlockedEvent(1);
            }
          } else {
            pauseVideosInside(section);
            if (hideElement(section)) recordBlockedEvent(1);
          }
        }
      }
    }

    void isRouteChange;
  }

  // --- YouTube ---
  function handleYouTube() {
    const path = location.pathname;
    const isHistory = path.startsWith('/feed/history');
    if (document.documentElement) {
      if (isHistory) {
        document.documentElement.setAttribute('data-dgk-yt-history', '1');
      } else {
        document.documentElement.removeAttribute('data-dgk-yt-history');
      }
    }

    const channelShortsMatch = path.match(/^\/(@[^/]+|channel\/[^/]+|c\/[^/]+|user\/[^/]+)\/shorts\/?$/);
    if (channelShortsMatch && settings.ytHideShortsTab) {
      pauseAllVideos();
      location.replace(`${location.origin}/${channelShortsMatch[1]}/videos`);
      return;
    }

    const shortsVideoMatch = path.match(/^\/shorts\/([A-Za-z0-9_-]+)/);
    const isShortsRoot = /^\/shorts\/?$/.test(path);

    if (shortsVideoMatch) {
      const videoId = shortsVideoMatch[1];
      pauseAllVideos();
      if (settings.ytShortsMode === 'block') {
        showGuardOverlay(
          'YouTube Shorts をブロックしました',
          'ショート動画の再生を止めています。通常動画や登録チャンネルを見ましょう。',
          [
            {
              label: 'ホームに戻る',
              primary: true,
              onClick: function () {
                location.replace(`${location.origin}/`);
              },
            },
            {
              label: '通常プレイヤーでこの動画だけ見る',
              primary: false,
              onClick: function () {
                location.replace(`${location.origin}/watch?v=${encodeURIComponent(videoId)}`);
              },
            },
          ]
        );
        return;
      } else {
        recordBlockedEvent(1);
        location.replace(`${location.origin}/watch?v=${encodeURIComponent(videoId)}`);
        return;
      }
    } else if (isShortsRoot) {
      pauseAllVideos();
      showGuardOverlay(
        'YouTube Shorts をブロックしました',
        'ショート動画フィードは無効化されています。登録チャンネルや検索から見たい動画を探しましょう。',
        [
          {
            label: 'ホームに戻る',
            primary: true,
            onClick: function () {
              location.replace(`${location.origin}/`);
            },
          },
          {
            label: '登録チャンネルを開く',
            primary: false,
            onClick: function () {
              location.replace(`${location.origin}/feed/subscriptions`);
            },
          },
        ]
      );
      return;
    } else {
      hideGuardOverlay();
      setScrollLock(false, null, null);
    }

    if (settings.ytHideShortsTab) {
      const pivotItems = document.querySelectorAll('ytm-pivot-bar-item-renderer');
      for (let i = 0; i < pivotItems.length; i++) {
        const item = pivotItems[i];
        const txt = (item.textContent || '').trim();
        if (txt === 'Shorts' || txt === 'ショート' || item.querySelector('.pivot-shorts, a[href^="/shorts"]')) {
          hideElement(item);
        }
      }
    }

    if (settings.ytHideShortsShelves && !isHistory) {
      const chips = document.querySelectorAll('ytm-chip-cloud-chip-renderer, yt-chip-cloud-chip-renderer');
      for (let i = 0; i < chips.length; i++) {
        const txt = (chips[i].textContent || '').trim();
        if (txt === 'Shorts' || txt === 'ショート') {
          hideElement(chips[i]);
        }
      }

      const shelves = document.querySelectorAll('ytm-reel-shelf-renderer, grid-shelf-view-model');
      for (let i = 0; i < shelves.length; i++) {
        const sh = shelves[i];
        if (
          sh.tagName.toLowerCase() === 'ytm-reel-shelf-renderer' ||
          sh.querySelector('ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2, a[href^="/shorts/"]')
        ) {
          hideElement(sh);
        }
      }
    }

    if (settings.ytDisableAutoplay && path === '/watch') {
      const autoPlayBtn = document.querySelector(
        'button.ytm-autonav-toggle-button-container[aria-pressed="true"], button.ytp-autonav-toggle-button[aria-checked="true"]'
      );
      if (autoPlayBtn && autoPlayBtn.getAttribute('data-dgk-autoplay-off') !== '1') {
        autoPlayBtn.setAttribute('data-dgk-autoplay-off', '1');
        try {
          autoPlayBtn.click();
        } catch (_) {
          // ignore
        }
      }
    }
  }

  // --- TikTok ---
  function normalizeTikTokProfilePath(raw) {
    let s = String(raw || '').trim();
    if (!s) return '';
    s = s.replace(/^https?:\/\/(?:www\.|m\.)?tiktok\.com\//i, '');
    s = s.replace(/^\/+/, '');
    s = s.split(/[?#]/)[0];
    s = s.split('/')[0];
    s = s.replace(/^@+/, '').trim();
    if (!s || !/^[A-Za-z0-9._-]+$/.test(s)) return '';
    return '/@' + s;
  }

  function readCachedTikTokProfilePath() {
    try {
      return normalizeTikTokProfilePath(localStorage.getItem(TT_PROFILE_CACHE_KEY));
    } catch (_) {
      return '';
    }
  }

  function writeCachedTikTokProfilePath(profilePath) {
    const normalized = normalizeTikTokProfilePath(profilePath);
    if (!normalized) return;
    try {
      localStorage.setItem(TT_PROFILE_CACHE_KEY, normalized);
    } catch (_) {
      // ignore
    }
  }

  function detectTikTokOwnProfilePath() {
    const configured = normalizeTikTokProfilePath(settings.ttMyUsername);
    if (configured) return configured;

    const navProfile = document.querySelector(
      'a[data-e2e="nav-profile"][href^="/@"], [data-e2e="nav-profile"] a[href^="/@"], a[data-e2e="profile-icon"][href^="/@"], [data-e2e="profile-icon"] a[href^="/@"], a[aria-label="Profile"][href^="/@"], a[aria-label="プロフィール"][href^="/@"]'
    );
    if (navProfile && navProfile.getAttribute) {
      const fromDom = normalizeTikTokProfilePath(navProfile.getAttribute('href'));
      if (fromDom) {
        writeCachedTikTokProfilePath(fromDom);
        return fromDom;
      }
    }

    return readCachedTikTokProfilePath();
  }

  function readTikTokRedirectTs() {
    let ts = ttLastRedirectAt;
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage) {
        const raw = Number(sessionStorage.getItem(TT_REDIR_KEY) || '0');
        if (raw > ts) ts = raw;
      }
    } catch (_) {
      // ignore
    }
    return ts;
  }

  function writeTikTokRedirectTs(ts) {
    ttLastRedirectAt = ts;
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage) {
        if (ts > 0) {
          sessionStorage.setItem(TT_REDIR_KEY, String(ts));
        } else {
          sessionStorage.removeItem(TT_REDIR_KEY);
        }
      }
    } catch (_) {
      // ignore
    }
  }

  function findTikTokFollowingTab() {
    const candidates = document.querySelectorAll(
      '[data-e2e="nav-following"], a[href="/following"], a[href^="/following?"], [role="tab"], header button, nav button, header a, nav a'
    );
    let fallback = null;
    for (let i = 0; i < candidates.length; i++) {
      const elNode = candidates[i];
      const href = elNode.getAttribute ? elNode.getAttribute('href') || '' : '';
      const txt = (elNode.textContent || '').trim();
      const lower = txt.toLowerCase();
      const isFollowingMatch =
        elNode.getAttribute('data-e2e') === 'nav-following' ||
        href === '/following' ||
        href.startsWith('/following?') ||
        lower === 'following' ||
        txt === 'フォロー中';
      if (!isFollowingMatch) continue;
      const isActive =
        elNode.getAttribute('aria-selected') === 'true' ||
        elNode.getAttribute('aria-current') === 'page' ||
        elNode.getAttribute('aria-pressed') === 'true' ||
        elNode.getAttribute('data-active') === 'true';
      const entry = { node: elNode, isActive: isActive, isHrefLink: Boolean(href) };
      if (isActive) return entry;
      if (!fallback) fallback = entry;
    }
    return fallback;
  }

  function hasTikTokLoginModal() {
    return Boolean(
      document.querySelector('#loginContainer, [data-e2e="login-modal"], form[action*="login"]')
    );
  }

  function showTikTokGuardOverlay(isExplore, profilePath) {
    const title = isExplore
      ? 'TikTok「発見」をブロックしました'
      : 'TikTok「おすすめ」をブロックしました';
    const desc = profilePath
      ? 'おすすめ（For You）の無限スクロールを停止しています。自分のプロフィールからフォロー中一覧・相手の動画一覧を見られます。'
      : 'おすすめ（For You）の無限スクロールを停止しています。自分の TikTok ID を入力すると、次回からプロフィールへ自動で開きます。';

    const buttons = [];
    let extraBuilder = null;

    if (profilePath) {
      buttons.push({
        label: `自分のプロフィールを開く (${profilePath.slice(1)})`,
        primary: true,
        onClick: function () {
          writeTikTokRedirectTs(0);
          location.href = profilePath;
        },
      });
    } else {
      extraBuilder = function () {
        const input = el('input', {
          type: 'text',
          className: 'dgk-input dgk-guard-input',
          placeholder: '自分のTikTok ID（例: @your_id）',
          autocomplete: 'off',
          autocapitalize: 'none',
        });
        const go = function () {
          const target = normalizeTikTokProfilePath(input.value);
          if (!target) {
            input.focus();
            return;
          }
          settings.ttMyUsername = target.slice(1);
          saveSettings(settings);
          writeCachedTikTokProfilePath(target);
          writeTikTokRedirectTs(0);
          location.href = target;
        };
        input.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') go();
        });
        const btn = el(
          'button',
          {
            type: 'button',
            className: 'dgk-btn dgk-btn-primary',
            onClick: go,
          },
          '自分のプロフィールを開いて保存'
        );
        return el('div', { className: 'dgk-guard-profile-form' }, [input, btn]);
      };
    }

    buttons.push(
      {
        label: 'フォロー中フィードを見る',
        primary: false,
        onClick: function () {
          writeTikTokRedirectTs(0);
          location.href = '/following';
        },
      },
      {
        label: 'ログインする',
        primary: false,
        onClick: function () {
          location.href = '/login';
        },
      },
      {
        label: '検索する',
        primary: false,
        onClick: function () {
          location.href = '/search';
        },
      },
      {
        label: 'メッセージを開く',
        primary: false,
        onClick: function () {
          location.href = '/messages';
        },
      }
    );

    const guardKey = `tt:${isExplore ? 'explore' : 'foryou'}:${profilePath || 'noid'}`;
    showGuardOverlay(title, desc, buttons, guardKey, extraBuilder);
  }

  function handleTikTok(isRouteChange) {
    const path = location.pathname;
    const isSingleVideo = /^\/@[^/]+\/video\/(\d+)/.exec(path) || /^\/t\/([A-Za-z0-9]+)/.exec(path);
    const isFollowingPage =
      path === '/following' ||
      path.startsWith('/following/') ||
      path === '/friends' ||
      path.startsWith('/friends/');
    const isForYouHome =
      path === '/' || /^\/(ja-JP|en|ja)\/?$/.test(path) || path.startsWith('/foryou');
    const isExplore = path === '/explore' || path.startsWith('/explore/');

    const ownProfilePath = detectTikTokOwnProfilePath();

    if (isRouteChange) {
      ttTriedFollowingTab = false;
    }

    if (isFollowingPage) {
      lastTikTokSafePath = path + location.search;
      allowedSingleId = null;
      hideGuardOverlay();
      setScrollLock(false, null, null);
      return;
    }

    if ((isForYouHome || isExplore) && settings.ttBlockForYou) {
      allowedSingleId = null;
      setScrollLock(false, null, null);

      if (hasTikTokLoginModal()) {
        hideGuardOverlay();
        return;
      }

      const followingTab = findTikTokFollowingTab();
      if (isForYouHome && followingTab && followingTab.isActive) {
        hideGuardOverlay();
        return;
      }

      const mode = settings.ttForYouMode || 'profile';
      if (isForYouHome && mode === 'profile') {
        if (ownProfilePath) {
          const now = Date.now();
          const prevTs = readTikTokRedirectTs();
          if (!prevTs || now - prevTs > 4000) {
            writeTikTokRedirectTs(now);
            pauseAllVideos();
            recordBlockedEvent(1);
            location.replace(`${location.origin}${ownProfilePath}`);
            return;
          }
        }
        showTikTokGuardOverlay(false, ownProfilePath);
        return;
      }

      if (isForYouHome && mode === 'following') {
        if (ttTriedFollowingTab && followingTab && !followingTab.isHrefLink) {
          hideGuardOverlay();
          return;
        }
        const now = Date.now();
        const prevTs = readTikTokRedirectTs();
        if (!prevTs || now - prevTs > 4000) {
          writeTikTokRedirectTs(now);
          pauseAllVideos();
          recordBlockedEvent(1);
          location.replace(`${location.origin}/following`);
          return;
        }
        if (followingTab && !ttTriedFollowingTab) {
          ttTriedFollowingTab = true;
          try {
            followingTab.node.click();
            if (!followingTab.isHrefLink) {
              hideGuardOverlay();
            }
            return;
          } catch (_) {
            // fallback
          }
        }
      }

      showTikTokGuardOverlay(isExplore, ownProfilePath);
      return;
    }

    if (isSingleVideo && settings.ttLockSingleVideoScroll) {
      const vid = isSingleVideo[1];
      if (allowedSingleId === null) {
        allowedSingleId = vid;
      }
      const fallbackBack = lastTikTokSafePath || ownProfilePath || '/following';
      const isFromProfile = /^\/@[^/]+/.test(fallbackBack);
      if (vid !== allowedSingleId) {
        setScrollLock(false, null, null);
        const backButtons = [
          {
            label: isFromProfile ? '動画一覧に戻る' : 'フォロー中に戻る',
            primary: true,
            onClick: function () {
              allowedSingleId = null;
              location.href = fallbackBack;
            },
          },
        ];
        if (ownProfilePath && fallbackBack !== ownProfilePath) {
          backButtons.push({
            label: '自分のプロフィールへ',
            primary: false,
            onClick: function () {
              allowedSingleId = null;
              location.href = ownProfilePath;
            },
          });
        } else {
          backButtons.push({
            label: 'メッセージを開く',
            primary: false,
            onClick: function () {
              allowedSingleId = null;
              location.href = '/messages';
            },
          });
        }
        showGuardOverlay(
          '次の動画へのスクロールをブロックしました',
          '連続スワイプを止めています。別の動画を見るには一覧へ戻って選んでください。',
          backButtons
        );
        return;
      }
      hideGuardOverlay();
      setScrollLock(true, '🔒 単発視聴モード（次へのスワイプ不可）', fallbackBack);
      return;
    }

    if (!isSingleVideo && !isForYouHome && !isExplore && !path.startsWith('/login')) {
      lastTikTokSafePath = path + location.search;
    }
    allowedSingleId = null;
    hideGuardOverlay();
    setScrollLock(false, null, null);
  }

  // --- Facebook ---
  function handleFacebook() {
    if (!settings.fbBlockReels) {
      hideGuardOverlay();
      setScrollLock(false, null, null);
      return;
    }

    const path = location.pathname;
    const isReelsRoot = /^\/(reels|watch)\/?$/.test(path);
    const singleReel = path.match(/^\/reel\/([A-Za-z0-9_-]+)/);

    if (isReelsRoot) {
      allowedSingleId = null;
      setScrollLock(false, null, null);
      showGuardOverlay(
        'Facebook Reels / Watch をブロックしました',
        'ショート動画の無限スクロールを停止しています。',
        [
          {
            label: 'ホームに戻る',
            primary: true,
            onClick: function () {
              location.href = '/';
            },
          },
        ]
      );
      return;
    }

    if (singleReel) {
      const id = singleReel[1];
      if (allowedSingleId === null) allowedSingleId = id;
      if (id !== allowedSingleId) {
        setScrollLock(false, null, null);
        showGuardOverlay(
          '次のリールへの移動をブロックしました',
          '1本目の動画のみ視聴できます。',
          [
            {
              label: 'ホームに戻る',
              primary: true,
              onClick: function () {
                allowedSingleId = null;
                location.href = '/';
              },
            },
          ]
        );
        return;
      }
      hideGuardOverlay();
      setScrollLock(true, '🔒 単発視聴モード（次へのスワイプ不可）', '/');
      return;
    }

    allowedSingleId = null;
    hideGuardOverlay();
    setScrollLock(false, null, null);
  }

  // --- X (Twitter) ---
  function handleX(isRouteChange) {
    const path = location.pathname;

    if (settings.xPreferFollowing && (path === '/home' || path === '/')) {
      if (isRouteChange) xSwitchedFollowingOnce = false;
      if (!xSwitchedFollowingOnce) {
        const tabs = document.querySelectorAll('[role="tablist"] [role="tab"]');
        if (tabs.length >= 2) {
          let forYouSelected = false;
          let followingTab = null;
          for (let i = 0; i < tabs.length; i++) {
            const txt = (tabs[i].textContent || '').trim();
            const selected = tabs[i].getAttribute('aria-selected') === 'true';
            if ((txt === 'For you' || txt === 'おすすめ') && selected) {
              forYouSelected = true;
            }
            if (txt === 'Following' || txt === 'フォロー中') {
              followingTab = tabs[i];
            }
          }
          if (forYouSelected && followingTab) {
            xSwitchedFollowingOnce = true;
            try {
              followingTab.click();
            } catch (_) {
              // ignore
            }
          }
        }
      }
    }

    if (settings.xLockImmersiveVideoScroll) {
      const isImmersive =
        path.includes('/i/immersive_media_viewer') ||
        Boolean(document.querySelector('[data-testid="immersiveMediaViewer"]'));
      if (isImmersive) {
        setScrollLock(true, '🔒 縦動画の連続スクロールをロック中', '/home');
        return;
      }
    }
    setScrollLock(false, null, null);
  }

  // ---------------------------------------------------------------------------
  // 6. ORCHESTRATOR & TIMER（SPA遷移監視・滞在時間・優しいリマインダー）
  // ---------------------------------------------------------------------------
  function runRouteAndDomGuard(forceRoute) {
    const href = location.href;
    const isRouteChange = Boolean(forceRoute) || href !== lastCheckedHref;
    lastCheckedHref = href;

    applySiteCss();

    if (PLATFORM === 'instagram') handleInstagram(isRouteChange);
    else if (PLATFORM === 'youtube') handleYouTube(isRouteChange);
    else if (PLATFORM === 'tiktok') handleTikTok(isRouteChange);
    else if (PLATFORM === 'facebook') handleFacebook(isRouteChange);
    else if (PLATFORM === 'x') handleX(isRouteChange);
  }

  let rafScheduled = false;
  function scheduleGuard() {
    if (rafScheduled) return;
    rafScheduled = true;
    const cb = function () {
      rafScheduled = false;
      runRouteAndDomGuard(false);
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(cb);
    } else {
      setTimeout(cb, 50);
    }
  }

  applySiteCss();
  runRouteAndDomGuard(true);

  function startObserver() {
    ensureUiHost();
    runRouteAndDomGuard(false);

    if (typeof MutationObserver === 'function' && document.documentElement) {
      const observer = new MutationObserver(function () {
        scheduleGuard();
      });
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver, { once: true });
  } else {
    startObserver();
  }

  window.addEventListener('popstate', function () {
    runRouteAndDomGuard(true);
  });
  window.addEventListener('hashchange', function () {
    runRouteAndDomGuard(true);
  });
  window.addEventListener('yt-navigate-finish', function () {
    runRouteAndDomGuard(true);
  });
  window.addEventListener('yt-page-data-updated', function () {
    runRouteAndDomGuard(false);
  });

  setInterval(function () {
    if (location.href !== lastCheckedHref) {
      runRouteAndDomGuard(true);
    } else if (currentGuardActive) {
      pauseAllVideos();
    }
  }, 400);

  setInterval(function () {
    if (document.visibilityState === 'hidden') return;
    sessionSeconds += 1;
    const today = getTodayKey();
    if (stats.date !== today) {
      stats = { date: today, blockedCount: 0, secondsToday: 0 };
    }
    stats.secondsToday += 1;
    if (sessionSeconds % 5 === 0) {
      saveStats(stats);
    }
    if (pillTimeNode) {
      pillTimeNode.textContent = formatDuration(sessionSeconds);
    }

    const intervalMin = Number(settings.nudgeMinutes) || 0;
    if (intervalMin > 0 && sessionSeconds > 0 && sessionSeconds % (intervalMin * 60) === 0) {
      const elapsedMin = Math.floor(sessionSeconds / 60);
      if (elapsedMin > lastNudgeMilestone) {
        lastNudgeMilestone = elapsedMin;
        showNudgeToast(elapsedMin);
      }
    }
  }, 1000);
})();
