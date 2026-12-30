package com.dopagakiller.app

import android.accessibilityservice.AccessibilityService
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Toast

/**
 * 公式 YouTube / Instagram / TikTok / Facebook アプリ内でショート動画だけを検出して閉じるサービス。
 * 入力内容（パスワード・DM文面等）は一切読み取らず、画面のビューIDと選択タブ名のみを端末内で検査します。
 */
class DopaGakillerAccessibilityService : AccessibilityService() {

    private val engine = BlockRuleEngine()
    private lateinit var prefs: DopaGakillerPrefs

    override fun onServiceConnected() {
        super.onServiceConnected()
        prefs = DopaGakillerPrefs(this)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        val pkg = event?.packageName?.toString() ?: return
        val root = rootInActiveWindow ?: return
        if (!::prefs.isInitialized) prefs = DopaGakillerPrefs(this)

        val viewIds = HashSet<String>()
        val selectedLabels = HashSet<String>()
        var hasFocusedSearch = false
        var tikTokProfileNode: AccessibilityNodeInfo? = null

        fun inspect(node: AccessibilityNodeInfo?, depth: Int) {
            if (node == null || depth > 18) return
            node.viewIdResourceName?.let { id ->
                viewIds.add(id)
                if (id.endsWith(":id/action_bar_search_edit_text") && node.isFocused) {
                    hasFocusedSearch = true
                }
            }
            if (node.className?.toString()?.contains("EditText") == true && node.isFocused) {
                hasFocusedSearch = true
            }

            val label = (node.contentDescription ?: node.text)?.toString()?.trim()
            if (!label.isNullOrEmpty() && label.length <= 24) {
                if (node.isSelected) {
                    selectedLabels.add(label)
                }
                if ((pkg == BlockRuleEngine.PKG_TIKTOK_GLOBAL || pkg == BlockRuleEngine.PKG_TIKTOK_ASIA)
                    && tikTokProfileNode == null
                    && (label.equals("Profile", ignoreCase = true) || label == "プロフィール")
                ) {
                    tikTokProfileNode = findClickableAncestor(node)
                }
            }

            val count = node.childCount
            for (i in 0 until count) {
                inspect(node.getChild(i), depth + 1)
            }
        }

        inspect(root, 0)

        val snap = BlockRuleEngine.ScreenSnapshot(
            pkg,
            viewIds,
            selectedLabels,
            hasFocusedSearch,
            tikTokProfileNode != null
        )
        val decision = engine.evaluate(snap, prefs.loadConfig(), SystemClock.elapsedRealtime())

        when (decision.action) {
            BlockRuleEngine.ActionType.NAVIGATE_BACK -> {
                performGlobalAction(GLOBAL_ACTION_BACK)
                notifyBlock(decision.reason)
            }
            BlockRuleEngine.ActionType.CLICK_TIKTOK_PROFILE_TAB -> {
                val clicked = tikTokProfileNode?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true
                if (!clicked) {
                    performGlobalAction(GLOBAL_ACTION_BACK)
                }
                notifyBlock(getString(R.string.reason_tiktok_profile))
            }
            BlockRuleEngine.ActionType.ALLOW -> Unit
        }
    }

    private fun findClickableAncestor(start: AccessibilityNodeInfo): AccessibilityNodeInfo? {
        var cur: AccessibilityNodeInfo? = start
        var hops = 0
        while (cur != null && hops < 4) {
            if (cur.isClickable) return cur
            cur = cur.parent
            hops++
        }
        return null
    }

    private fun notifyBlock(reason: String) {
        val count = prefs.recordBlock()
        if (prefs.showToast) {
            Toast.makeText(
                applicationContext,
                getString(R.string.toast_blocked_fmt, reason, count, count * 5),
                Toast.LENGTH_SHORT
            ).show()
        }
    }

    override fun onInterrupt() {
        engine.resetCooldown()
    }
}
