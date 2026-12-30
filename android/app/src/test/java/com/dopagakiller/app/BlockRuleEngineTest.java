package com.dopagakiller.app;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/**
 * 外部依存ゼロの純粋 Java ユニットテスト。
 * 実行例:
 *   javac -d /tmp/dgk_test android/app/src/main/java/com/dopagakiller/app/BlockRuleEngine.java \
 *     android/app/src/test/java/com/dopagakiller/app/BlockRuleEngineTest.java && \
 *   java -cp /tmp/dgk_test com.dopagakiller.app.BlockRuleEngineTest
 */
public final class BlockRuleEngineTest {

    private static int passed = 0;

    private static void assertEq(String name, Object actual, Object expected) {
        if ((actual == null && expected != null) || (actual != null && !actual.equals(expected))) {
            throw new AssertionError(name + ": expected <" + expected + "> but got <" + actual + ">");
        }
        passed++;
        System.out.println("  PASS: " + name);
    }

    private static BlockRuleEngine.ScreenSnapshot snap(
            String pkg,
            List<String> viewIds,
            List<String> selectedTabs,
            boolean focusedSearch,
            boolean hasTtProfileTab
    ) {
        return new BlockRuleEngine.ScreenSnapshot(pkg, viewIds, selectedTabs, focusedSearch, hasTtProfileTab);
    }

    public static void main(String[] args) {
        BlockRuleEngine.Config defaultCfg = new BlockRuleEngine.Config();

        // 1. YouTube Shorts by viewId -> NAVIGATE_BACK
        {
            BlockRuleEngine engine = new BlockRuleEngine();
            BlockRuleEngine.Decision d = engine.evaluate(
                    snap(BlockRuleEngine.PKG_YOUTUBE,
                            Arrays.asList("com.google.android.youtube:id/reel_player_page_container"),
                            Collections.emptyList(), false, false),
                    defaultCfg, 10_000L);
            assertEq("YouTube Shorts viewId triggers NAVIGATE_BACK", d.action, BlockRuleEngine.ActionType.NAVIGATE_BACK);
        }

        // 2. YouTube Shorts by Japanese selected tab -> NAVIGATE_BACK
        {
            BlockRuleEngine engine = new BlockRuleEngine();
            BlockRuleEngine.Decision d = engine.evaluate(
                    snap(BlockRuleEngine.PKG_YOUTUBE,
                            Collections.emptyList(),
                            Arrays.asList("ショート"), false, false),
                    defaultCfg, 10_000L);
            assertEq("YouTube Shorts JP tab triggers NAVIGATE_BACK", d.action, BlockRuleEngine.ActionType.NAVIGATE_BACK);
        }

        // 3. Normal YouTube watch screen -> ALLOW
        {
            BlockRuleEngine engine = new BlockRuleEngine();
            BlockRuleEngine.Decision d = engine.evaluate(
                    snap(BlockRuleEngine.PKG_YOUTUBE,
                            Arrays.asList("com.google.android.youtube:id/watch_player"),
                            Arrays.asList("ホーム"), false, false),
                    defaultCfg, 10_000L);
            assertEq("YouTube normal watch screen is ALLOWED", d.action, BlockRuleEngine.ActionType.ALLOW);
        }

        // 4. Instagram Reels -> NAVIGATE_BACK
        {
            BlockRuleEngine engine = new BlockRuleEngine();
            BlockRuleEngine.Decision d = engine.evaluate(
                    snap(BlockRuleEngine.PKG_INSTAGRAM,
                            Arrays.asList("com.instagram.android:id/clips_viewer_view_pager"),
                            Arrays.asList("Reels"), false, false),
                    defaultCfg, 10_000L);
            assertEq("Instagram Reels triggers NAVIGATE_BACK", d.action, BlockRuleEngine.ActionType.NAVIGATE_BACK);
        }

        // 5. Instagram Explore grid (not searching) -> NAVIGATE_BACK
        {
            BlockRuleEngine engine = new BlockRuleEngine();
            BlockRuleEngine.Decision d = engine.evaluate(
                    snap(BlockRuleEngine.PKG_INSTAGRAM,
                            Arrays.asList("com.instagram.android:id/explore_grid"),
                            Collections.emptyList(), false, false),
                    defaultCfg, 10_000L);
            assertEq("Instagram Explore without search focus triggers NAVIGATE_BACK", d.action, BlockRuleEngine.ActionType.NAVIGATE_BACK);
        }

        // 6. Instagram Explore while search EditText is focused -> ALLOW
        {
            BlockRuleEngine engine = new BlockRuleEngine();
            BlockRuleEngine.Decision d = engine.evaluate(
                    snap(BlockRuleEngine.PKG_INSTAGRAM,
                            Arrays.asList("com.instagram.android:id/explore_grid",
                                    "com.instagram.android:id/action_bar_search_edit_text"),
                            Collections.emptyList(), true, false),
                    defaultCfg, 10_000L);
            assertEq("Instagram Explore with focused search input is ALLOWED", d.action, BlockRuleEngine.ActionType.ALLOW);
        }

        // 7. Instagram Home / DM -> ALLOW
        {
            BlockRuleEngine engine = new BlockRuleEngine();
            BlockRuleEngine.Decision d = engine.evaluate(
                    snap(BlockRuleEngine.PKG_INSTAGRAM,
                            Arrays.asList("com.instagram.android:id/direct_thread_recycler_view"),
                            Arrays.asList("Home"), false, false),
                    defaultCfg, 10_000L);
            assertEq("Instagram DM/Home is ALLOWED", d.action, BlockRuleEngine.ActionType.ALLOW);
        }

        // 8. TikTok For You (profile redirect ON & profile tab available) -> CLICK_TIKTOK_PROFILE_TAB
        {
            BlockRuleEngine engine = new BlockRuleEngine();
            BlockRuleEngine.Decision d = engine.evaluate(
                    snap(BlockRuleEngine.PKG_TIKTOK_ASIA,
                            Collections.emptyList(),
                            Arrays.asList("おすすめ"), false, true),
                    defaultCfg, 10_000L);
            assertEq("TikTok For You redirects to Profile tab when available", d.action, BlockRuleEngine.ActionType.CLICK_TIKTOK_PROFILE_TAB);
        }

        // 9. TikTok For You (strict mode: ttRedirectToProfile=false) -> NAVIGATE_BACK
        {
            BlockRuleEngine engine = new BlockRuleEngine();
            BlockRuleEngine.Config strictCfg = new BlockRuleEngine.Config();
            strictCfg.ttRedirectToProfile = false;
            BlockRuleEngine.Decision d = engine.evaluate(
                    snap(BlockRuleEngine.PKG_TIKTOK_GLOBAL,
                            Collections.emptyList(),
                            Arrays.asList("For You"), false, true),
                    strictCfg, 10_000L);
            assertEq("TikTok For You in strict mode triggers NAVIGATE_BACK", d.action, BlockRuleEngine.ActionType.NAVIGATE_BACK);
        }

        // 10. TikTok Profile / Following / Inbox tabs -> ALLOW
        {
            BlockRuleEngine engine = new BlockRuleEngine();
            for (String tab : Arrays.asList("Profile", "プロフィール", "Following", "フォロー中", "Inbox", "受信トレイ")) {
                BlockRuleEngine.Decision d = engine.evaluate(
                        snap(BlockRuleEngine.PKG_TIKTOK_ASIA,
                                Collections.emptyList(),
                                Arrays.asList(tab), false, true),
                        defaultCfg, 10_000L);
                assertEq("TikTok safe tab '" + tab + "' is ALLOWED", d.action, BlockRuleEngine.ActionType.ALLOW);
            }
        }

        // 11. Facebook Reels -> NAVIGATE_BACK
        {
            BlockRuleEngine engine = new BlockRuleEngine();
            BlockRuleEngine.Decision d = engine.evaluate(
                    snap(BlockRuleEngine.PKG_FACEBOOK,
                            Arrays.asList("com.facebook.katana:id/fb_shorts_viewer"),
                            Collections.emptyList(), false, false),
                    defaultCfg, 10_000L);
            assertEq("Facebook Reels triggers NAVIGATE_BACK", d.action, BlockRuleEngine.ActionType.NAVIGATE_BACK);
        }

        // 12. Cooldown debounce prevents rapid double-BACK (< 900ms suppressed, >= 900ms allowed again)
        {
            BlockRuleEngine engine = new BlockRuleEngine(900L);
            BlockRuleEngine.ScreenSnapshot ytShorts = snap(
                    BlockRuleEngine.PKG_YOUTUBE,
                    Arrays.asList("com.google.android.youtube:id/reel_watch_player"),
                    Collections.emptyList(), false, false);

            BlockRuleEngine.Decision first = engine.evaluate(ytShorts, defaultCfg, 1_000L);
            BlockRuleEngine.Decision tooSoon = engine.evaluate(ytShorts, defaultCfg, 1_500L);
            BlockRuleEngine.Decision afterCooldown = engine.evaluate(ytShorts, defaultCfg, 1_900L);

            assertEq("First Shorts block fires immediately", first.action, BlockRuleEngine.ActionType.NAVIGATE_BACK);
            assertEq("Second block within 900ms is suppressed by cooldown", tooSoon.action, BlockRuleEngine.ActionType.ALLOW);
            assertEq("Cooldown decision reason is 'cooldown'", tooSoon.reason, "cooldown");
            assertEq("Block after 900ms fires again", afterCooldown.action, BlockRuleEngine.ActionType.NAVIGATE_BACK);
        }

        // 13. Feature toggle OFF allows YouTube Shorts
        {
            BlockRuleEngine engine = new BlockRuleEngine();
            BlockRuleEngine.Config offCfg = new BlockRuleEngine.Config();
            offCfg.blockYtShorts = false;
            BlockRuleEngine.Decision d = engine.evaluate(
                    snap(BlockRuleEngine.PKG_YOUTUBE,
                            Arrays.asList("com.google.android.youtube:id/shorts_player_view"),
                            Arrays.asList("Shorts"), false, false),
                    offCfg, 10_000L);
            assertEq("YouTube Shorts allowed when toggle is OFF", d.action, BlockRuleEngine.ActionType.ALLOW);
        }

        System.out.println("\nAll " + passed + " Android BlockRuleEngine assertions passed!");
    }
}
