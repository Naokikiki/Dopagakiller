package com.dopagakiller.app

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.widget.Button
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import com.google.android.material.switchmaterial.SwitchMaterial

class MainActivity : AppCompatActivity() {

    private lateinit var prefs: DopaGakillerPrefs
    private lateinit var tvServiceStatus: TextView
    private lateinit var tvTodayStats: TextView
    private lateinit var cardOnboardingGuide: View
    private lateinit var swYtShorts: SwitchMaterial
    private lateinit var swIgReels: SwitchMaterial
    private lateinit var swIgExplore: SwitchMaterial
    private lateinit var swTtForYou: SwitchMaterial
    private lateinit var swTtProfileMode: SwitchMaterial
    private lateinit var swFbReels: SwitchMaterial
    private lateinit var swShowToast: SwitchMaterial

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        prefs = DopaGakillerPrefs(this)

        tvServiceStatus = findViewById(R.id.tvServiceStatus)
        tvTodayStats = findViewById(R.id.tvTodayStats)
        cardOnboardingGuide = findViewById(R.id.cardOnboardingGuide)
        swYtShorts = findViewById(R.id.swYtShorts)
        swIgReels = findViewById(R.id.swIgReels)
        swIgExplore = findViewById(R.id.swIgExplore)
        swTtForYou = findViewById(R.id.swTtForYou)
        swTtProfileMode = findViewById(R.id.swTtProfileMode)
        swFbReels = findViewById(R.id.swFbReels)
        swShowToast = findViewById(R.id.swShowToast)

        findViewById<Button>(R.id.btnOpenAccessibility).setOnClickListener {
            startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
        }

        findViewById<Button>(R.id.btnOpenAppDetails).setOnClickListener {
            val intent = Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.fromParts("package", packageName, null)
            )
            startActivity(intent)
        }

        findViewById<Button>(R.id.btnPresetBalanced).setOnClickListener {
            bindConfig(prefs.applyPreset("balanced"))
        }
        findViewById<Button>(R.id.btnPresetStrict).setOnClickListener {
            bindConfig(prefs.applyPreset("strict"))
        }
        findViewById<Button>(R.id.btnPresetChill).setOnClickListener {
            bindConfig(prefs.applyPreset("chill"))
        }

        bindConfig(prefs.loadConfig())
        attachListeners()
    }

    override fun onResume() {
        super.onResume()
        refreshStatus()
    }

    private fun refreshStatus() {
        val enabled = isAccessibilityEnabled()
        tvServiceStatus.text = if (enabled) {
            "🟢 保護中：公式 YouTube / Instagram / TikTok 内で有効です"
        } else {
            "🟠 未有効：下のボタンから「ドパガキラー」を ON にしてください"
        }
        cardOnboardingGuide.visibility = if (enabled) View.GONE else View.VISIBLE
        val count = prefs.getBlockedToday()
        val mins = prefs.getReclaimedMinutesToday()
        tvTodayStats.text = "今日 ${count} 回ブロック・約 ${mins} 分を取り戻しました"
    }

    private fun isAccessibilityEnabled(): Boolean {
        val enabledServices = Settings.Secure.getString(
            contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        ) ?: return false
        return enabledServices.contains("$packageName/${DopaGakillerAccessibilityService::class.java.name}") ||
            enabledServices.contains("$packageName/.DopaGakillerAccessibilityService")
    }

    private var isBinding = false

    private fun bindConfig(cfg: BlockRuleEngine.Config) {
        isBinding = true
        try {
            swYtShorts.isChecked = cfg.blockYtShorts
            swIgReels.isChecked = cfg.blockIgReels
            swIgExplore.isChecked = cfg.blockIgExplore
            swTtForYou.isChecked = cfg.blockTtForYou
            swTtProfileMode.isChecked = cfg.ttRedirectToProfile
            swFbReels.isChecked = cfg.blockFbReels
            swShowToast.isChecked = prefs.showToast
        } finally {
            isBinding = false
        }
    }

    private fun attachListeners() {
        val saveAll = {
            if (!isBinding) {
                val cfg = BlockRuleEngine.Config().apply {
                    blockYtShorts = swYtShorts.isChecked
                    blockIgReels = swIgReels.isChecked
                    blockIgExplore = swIgExplore.isChecked
                    blockTtForYou = swTtForYou.isChecked
                    ttRedirectToProfile = swTtProfileMode.isChecked
                    blockFbReels = swFbReels.isChecked
                }
                prefs.saveConfig(cfg)
                prefs.showToast = swShowToast.isChecked
            }
        }
        listOf(swYtShorts, swIgReels, swIgExplore, swTtForYou, swTtProfileMode, swFbReels, swShowToast)
            .forEach { sw -> sw.setOnCheckedChangeListener { _, _ -> saveAll() } }
    }
}
