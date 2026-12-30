package com.dopagakiller.app

import android.content.Context
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class DopaGakillerPrefs(context: Context) {
    private val prefs = context.getSharedPreferences("dopagakiller_prefs", Context.MODE_PRIVATE)

    fun loadConfig(): BlockRuleEngine.Config {
        return BlockRuleEngine.Config().apply {
            blockYtShorts = prefs.getBoolean("blockYtShorts", true)
            blockIgReels = prefs.getBoolean("blockIgReels", true)
            blockIgExplore = prefs.getBoolean("blockIgExplore", true)
            blockTtForYou = prefs.getBoolean("blockTtForYou", true)
            ttRedirectToProfile = prefs.getBoolean("ttRedirectToProfile", true)
            blockFbReels = prefs.getBoolean("blockFbReels", true)
        }
    }

    fun saveConfig(cfg: BlockRuleEngine.Config) {
        prefs.edit()
            .putBoolean("blockYtShorts", cfg.blockYtShorts)
            .putBoolean("blockIgReels", cfg.blockIgReels)
            .putBoolean("blockIgExplore", cfg.blockIgExplore)
            .putBoolean("blockTtForYou", cfg.blockTtForYou)
            .putBoolean("ttRedirectToProfile", cfg.ttRedirectToProfile)
            .putBoolean("blockFbReels", cfg.blockFbReels)
            .apply()
    }

    fun applyPreset(preset: String): BlockRuleEngine.Config {
        val cfg = BlockRuleEngine.Config()
        when (preset) {
            "strict" -> {
                cfg.blockYtShorts = true
                cfg.blockIgReels = true
                cfg.blockIgExplore = true
                cfg.blockTtForYou = true
                cfg.ttRedirectToProfile = false
                cfg.blockFbReels = true
            }
            "chill" -> {
                cfg.blockYtShorts = true
                cfg.blockIgReels = true
                cfg.blockIgExplore = false
                cfg.blockTtForYou = true
                cfg.ttRedirectToProfile = true
                cfg.blockFbReels = true
            }
            else -> { // balanced
                cfg.blockYtShorts = true
                cfg.blockIgReels = true
                cfg.blockIgExplore = true
                cfg.blockTtForYou = true
                cfg.ttRedirectToProfile = true
                cfg.blockFbReels = true
            }
        }
        saveConfig(cfg)
        return cfg
    }

    var showToast: Boolean
        get() = prefs.getBoolean("showToast", true)
        set(value) = prefs.edit().putBoolean("showToast", value).apply()

    private fun todayKey(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

    fun recordBlock(): Int {
        val today = todayKey()
        val savedDay = prefs.getString("statsDate", "")
        val next = if (savedDay == today) prefs.getInt("blockedToday", 0) + 1 else 1
        prefs.edit()
            .putString("statsDate", today)
            .putInt("blockedToday", next)
            .apply()
        return next
    }

    fun getBlockedToday(): Int {
        return if (prefs.getString("statsDate", "") == todayKey()) {
            prefs.getInt("blockedToday", 0)
        } else {
            0
        }
    }

    fun getReclaimedMinutesToday(): Int = getBlockedToday() * 5
}
