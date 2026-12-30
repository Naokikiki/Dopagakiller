package com.dopagakiller.app;

import java.util.Collection;
import java.util.Locale;

/**
 * ドパガキラー Android 版のコア判定エンジン（Android フレームワーク非依存の純粋 Java 実装）。
 * AccessibilityService から渡された画面スナップショットを判定し、
 * 「何もしない / 戻るキーで閉じる / TikTok プロフィールタブへ切替」を決定します。
 */
public final class BlockRuleEngine {

    public static final String PKG_YOUTUBE = "com.google.android.youtube";
    public static final String PKG_INSTAGRAM = "com.instagram.android";
    public static final String PKG_TIKTOK_GLOBAL = "com.zhiliaoapp.musically";
    public static final String PKG_TIKTOK_ASIA = "com.ss.android.ugc.trill";
    public static final String PKG_FACEBOOK = "com.facebook.katana";
    public static final String PKG_FACEBOOK_LITE = "com.facebook.lite";

    public static final long DEFAULT_COOLDOWN_MS = 900L;

    public enum ActionType {
        ALLOW,
        NAVIGATE_BACK,
        CLICK_TIKTOK_PROFILE_TAB
    }

    public static final class Config {
        public boolean blockYtShorts = true;
        public boolean blockIgReels = true;
        public boolean blockIgExplore = true;
        public boolean blockTtForYou = true;
        public boolean ttRedirectToProfile = true;
        public boolean blockFbReels = true;
    }

    public static final class ScreenSnapshot {
        public final String packageName;
        public final Collection<String> viewIds;
        public final Collection<String> selectedTabLabels;
        public final boolean hasFocusedSearchInput;
        public final boolean hasTikTokProfileTab;

        public ScreenSnapshot(
                String packageName,
                Collection<String> viewIds,
                Collection<String> selectedTabLabels,
                boolean hasFocusedSearchInput,
                boolean hasTikTokProfileTab
        ) {
            this.packageName = packageName == null ? "" : packageName;
            this.viewIds = viewIds;
            this.selectedTabLabels = selectedTabLabels;
            this.hasFocusedSearchInput = hasFocusedSearchInput;
            this.hasTikTokProfileTab = hasTikTokProfileTab;
        }
    }

    public static final class Decision {
        public final ActionType action;
        public final String reason;

        public Decision(ActionType action, String reason) {
            this.action = action;
            this.reason = reason;
        }
    }

    private long lastActionTimeMs = 0L;
    private final long cooldownMs;

    public BlockRuleEngine() {
        this(DEFAULT_COOLDOWN_MS);
    }

    public BlockRuleEngine(long cooldownMs) {
        this.cooldownMs = cooldownMs;
    }

    public Decision evaluate(ScreenSnapshot snap, Config cfg, long nowMs) {
        if (snap == null || cfg == null || snap.packageName.isEmpty()) {
            return new Decision(ActionType.ALLOW, "");
        }

        Decision raw = evaluateRaw(snap, cfg);
        if (raw.action == ActionType.ALLOW) {
            return raw;
        }

        // 連続 BACK 発火でアプリごと閉じてしまう誤作動を防止するデバウンス
        if (lastActionTimeMs > 0L && (nowMs - lastActionTimeMs) < cooldownMs) {
            return new Decision(ActionType.ALLOW, "cooldown");
        }
        lastActionTimeMs = nowMs;
        return raw;
    }

    public void resetCooldown() {
        lastActionTimeMs = 0L;
    }

    private Decision evaluateRaw(ScreenSnapshot snap, Config cfg) {
        String pkg = snap.packageName;

        // 1. YouTube Shorts（公式アプリ内）
        if (PKG_YOUTUBE.equals(pkg) && cfg.blockYtShorts) {
            if (hasAnyViewIdSuffix(snap.viewIds,
                    ":id/reel_player_page_container",
                    ":id/reel_watch_player",
                    ":id/reel_recycler",
                    ":id/shorts_player_view",
                    ":id/reel_watch_fragment_root",
                    ":id/reel_watch_player_overlay")
                    || hasAnyLabel(snap.selectedTabLabels, "shorts", "ショート")) {
                return new Decision(ActionType.NAVIGATE_BACK, "YouTube Shorts");
            }
        }

        // 2. Instagram Reels / Explore（DM・ホーム・検索入力中は許可）
        if (PKG_INSTAGRAM.equals(pkg)) {
            if (cfg.blockIgReels && (hasAnyViewIdSuffix(snap.viewIds,
                    ":id/clips_viewer_view_pager",
                    ":id/clips_viewer_video_layout",
                    ":id/clips_video_container",
                    ":id/clips_viewer_root")
                    || hasAnyLabel(snap.selectedTabLabels, "reels", "リール"))) {
                return new Decision(ActionType.NAVIGATE_BACK, "Instagram Reels");
            }
            if (cfg.blockIgExplore && !snap.hasFocusedSearchInput
                    && hasAnyViewIdSuffix(snap.viewIds,
                    ":id/explore_grid",
                    ":id/discovery_grid",
                    ":id/explore_home_recycler_view")) {
                return new Decision(ActionType.NAVIGATE_BACK, "Instagram Explore");
            }
        }

        // 3. TikTok For You（プロフィール・検索・DM・フォロー中一覧は許可）
        if ((PKG_TIKTOK_GLOBAL.equals(pkg) || PKG_TIKTOK_ASIA.equals(pkg)) && cfg.blockTtForYou) {
            boolean onForYouTab = hasAnyLabel(snap.selectedTabLabels, "for you", "おすすめ");
            boolean onSafeTab = hasAnyLabel(snap.selectedTabLabels,
                    "profile", "プロフィール", "following", "フォロー中", "friends", "友達", "inbox", "メッセージ", "受信トレイ");
            if (onForYouTab && !onSafeTab) {
                if (cfg.ttRedirectToProfile && snap.hasTikTokProfileTab) {
                    return new Decision(ActionType.CLICK_TIKTOK_PROFILE_TAB, "TikTok For You -> Profile");
                }
                return new Decision(ActionType.NAVIGATE_BACK, "TikTok For You");
            }
        }

        // 4. Facebook Reels
        if ((PKG_FACEBOOK.equals(pkg) || PKG_FACEBOOK_LITE.equals(pkg)) && cfg.blockFbReels) {
            if (hasAnyViewIdSuffix(snap.viewIds, ":id/fb_shorts_viewer", ":id/reels_viewer")
                    || hasAnyLabel(snap.selectedTabLabels, "reels", "リール")) {
                return new Decision(ActionType.NAVIGATE_BACK, "Facebook Reels");
            }
        }

        return new Decision(ActionType.ALLOW, "");
    }

    private static boolean hasAnyViewIdSuffix(Collection<String> ids, String... suffixes) {
        if (ids == null || ids.isEmpty()) return false;
        for (String id : ids) {
            if (id == null) continue;
            String lower = id.toLowerCase(Locale.ROOT);
            for (String s : suffixes) {
                if (lower.endsWith(s)) return true;
            }
        }
        return false;
    }

    private static boolean hasAnyLabel(Collection<String> labels, String... targets) {
        if (labels == null || labels.isEmpty()) return false;
        for (String lbl : labels) {
            if (lbl == null) continue;
            String norm = lbl.trim().toLowerCase(Locale.ROOT);
            for (String t : targets) {
                if (norm.equals(t)) return true;
            }
        }
        return false;
    }
}
