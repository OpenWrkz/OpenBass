package com.openbass.app

import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.media.audiofx.AudioEffect
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.view.animation.OvershootInterpolator
import android.widget.SeekBar
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.button.MaterialButton
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.openbass.app.databinding.ActivityMainBinding

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private lateinit var prefs: SharedPreferences
    private lateinit var voiceFxAdapter: VoiceFxAdapter
    private var isUpdatingUi = false
    private var isImmersiveMode = false

    // Real-time synchronization listener: immediately updates UI when changed via notification or QS Tile
    private val prefListener = SharedPreferences.OnSharedPreferenceChangeListener { _, _ ->
        runOnUiThread {
            if (!isUpdatingUi) {
                syncUiWithPreferences()
            }
        }
    }

    // Mandatory Notification Permission Launcher (Android 13+)
    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { isGranted ->
        if (!isGranted) {
            showMandatoryPermissionDialog()
        } else {
            ensureServiceNotificationAlive()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        prefs = getSharedPreferences(BassBoostService.PREFS_NAME, Context.MODE_PRIVATE)
        prefs.registerOnSharedPreferenceChangeListener(prefListener)

        setupBackPressHandler()
        checkMandatoryNotificationPermission()
        handleIncomingSession(intent)
        setupVoiceFxRecycler()
        setupListeners()
        syncUiWithPreferences()

        ensureServiceNotificationAlive()
    }

    private fun setupBackPressHandler() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (isImmersiveMode) {
                    exitImmersiveMode()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        setIntent(intent)
        intent?.let { handleIncomingSession(it) }
    }

    override fun onResume() {
        super.onResume()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val status = ContextCompat.checkSelfPermission(this, android.Manifest.permission.POST_NOTIFICATIONS)
            if (status != PackageManager.PERMISSION_GRANTED) {
                showMandatoryPermissionDialog()
                return
            }
        }
        ensureServiceNotificationAlive()
        syncUiWithPreferences()
    }

    override fun onDestroy() {
        prefs.unregisterOnSharedPreferenceChangeListener(prefListener)
        super.onDestroy()
    }

    private fun setupVoiceFxRecycler() {
        voiceFxAdapter = VoiceFxAdapter { mode ->
            val intent = Intent(this, BassBoostService::class.java).apply {
                action = BassBoostService.ACTION_SET_VOICE_FX
                putExtra(BassBoostService.EXTRA_VOICE_FX_ID, mode.id)
            }
            ContextCompat.startForegroundService(this, intent)

            prefs.edit().putString(BassBoostService.KEY_VOICE_FX, mode.id).apply()
            updateActiveFxLabel(mode)
        }

        binding.recyclerVoiceFx.apply {
            layoutManager = LinearLayoutManager(this@MainActivity, RecyclerView.HORIZONTAL, false)
            adapter = voiceFxAdapter
        }

        // Tap listener on the Coming Soon overlay with spring feedback
        binding.overlayComingSoon.setOnClickListener { view ->
            view.animate().scaleX(0.96f).scaleY(0.96f).setDuration(60).withEndAction {
                view.animate().scaleX(1.0f).scaleY(1.0f).setDuration(140).setInterpolator(OvershootInterpolator(1.8f)).start()
            }.start()
            Toast.makeText(this, "Audio changers are coming soon", Toast.LENGTH_SHORT).show()
        }
    }

    private fun ensureServiceNotificationAlive() {
        if (BassBoostService.isEnabled(this)) {
            val intent = Intent(this, BassBoostService::class.java).apply {
                action = BassBoostService.ACTION_ENSURE_RUNNING
            }
            ContextCompat.startForegroundService(this, intent)
        }
    }

    private fun checkMandatoryNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val permission = android.Manifest.permission.POST_NOTIFICATIONS
            val status = ContextCompat.checkSelfPermission(this, permission)
            if (status != PackageManager.PERMISSION_GRANTED) {
                notificationPermissionLauncher.launch(permission)
            }
        }
    }

    private fun showMandatoryPermissionDialog() {
        MaterialAlertDialogBuilder(this)
            .setTitle("Notification Permission Required")
            .setMessage("OpenBass requires Notification permission to run its background audio service, maintain bass boost across apps, and provide quick controls. The app cannot function without it.")
            .setCancelable(false)
            .setPositiveButton("Grant in Settings") { _, _ ->
                val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = Uri.fromParts("package", packageName, null)
                }
                startActivity(intent)
            }
            .setNegativeButton("Exit") { _, _ ->
                finishAffinity()
            }
            .show()
    }

    private fun handleIncomingSession(intent: Intent) {
        val sessionId = intent.getIntExtra(AudioEffect.EXTRA_AUDIO_SESSION, AudioEffect.ERROR_BAD_VALUE)
        val packageName = intent.getStringExtra(AudioEffect.EXTRA_PACKAGE_NAME) ?: "media_panel"
        if (sessionId != AudioEffect.ERROR_BAD_VALUE && sessionId > 0) {
            val serviceIntent = Intent(this, BassBoostService::class.java).apply {
                action = BassBoostService.ACTION_ATTACH_SESSION
                putExtra(BassBoostService.EXTRA_SESSION_ID, sessionId)
                putExtra(BassBoostService.EXTRA_PACKAGE_NAME, packageName)
            }
            ContextCompat.startForegroundService(this, serviceIntent)
        }
    }

    private fun setupListeners() {
        // Icon-Only Immersive Mode Button
        binding.btnImmersive.setOnClickListener {
            binding.btnImmersive.animate()
                .scaleX(0.90f).scaleY(0.90f)
                .setDuration(70)
                .withEndAction {
                    binding.btnImmersive.animate()
                        .scaleX(1.0f).scaleY(1.0f)
                        .setDuration(150)
                        .setInterpolator(OvershootInterpolator(1.5f))
                        .start()
                }.start()

            enterImmersiveMode()
        }

        // Tap anywhere on immersive overlay to seamlessly exit
        binding.immersiveOverlay.setOnClickListener {
            exitImmersiveMode()
        }

        binding.immersiveSubwooferView.setOnClickListener {
            exitImmersiveMode()
        }

        // Material 3 Expressive Tactile Power Button
        binding.btnPowerToggle.setOnClickListener {
            binding.btnPowerToggle.animate()
                .scaleX(0.90f).scaleY(0.90f)
                .setDuration(70)
                .withEndAction {
                    binding.btnPowerToggle.animate()
                        .scaleX(1.0f).scaleY(1.0f)
                        .setDuration(150)
                        .setInterpolator(OvershootInterpolator(1.5f))
                        .start()
                }.start()

            val newEnabled = !BassBoostService.isEnabled(this)
            toggleBoost(newEnabled)
        }

        // Tap on Subwoofer speaker in normal mode toggles Bass Boost with tactile spring bounce
        binding.subwooferView.setOnClickListener {
            binding.subwooferView.animate()
                .scaleX(0.94f).scaleY(0.94f)
                .setDuration(70)
                .withEndAction {
                    binding.subwooferView.animate()
                        .scaleX(1.0f).scaleY(1.0f)
                        .setDuration(160)
                        .setInterpolator(OvershootInterpolator(1.6f))
                        .start()
                }.start()

            val newEnabled = !BassBoostService.isEnabled(this)
            toggleBoost(newEnabled)
        }

        // Master Power Off / Shut Down button with press bounce
        binding.btnMasterOff.setOnClickListener {
            it.animate().scaleX(0.92f).scaleY(0.92f).setDuration(70).withEndAction {
                it.animate().scaleX(1.0f).scaleY(1.0f).setDuration(140).start()
            }.start()

            val intent = Intent(this, BassBoostService::class.java).setAction(BassBoostService.ACTION_STOP)
            startService(intent)

            prefs.edit().putBoolean(BassBoostService.KEY_ENABLED, false).apply()
            syncUiWithPreferences()
        }

        // Bass slider
        binding.seekBass.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {
                binding.labelLevel.text = "Level ${progress / 100}/10"
                binding.subwooferView.setBoostState(BassBoostService.isEnabled(this@MainActivity), progress)
                if (isImmersiveMode) {
                    binding.immersiveSubwooferView.setBoostState(BassBoostService.isEnabled(this@MainActivity), progress)
                }
                updateSegmentedControlState(progress)

                if (fromUser && BassBoostService.isEnabled(this@MainActivity)) {
                    val intent = Intent(this@MainActivity, BassBoostService::class.java)
                        .setAction(BassBoostService.ACTION_SET_LEVEL)
                        .putExtra(BassBoostService.EXTRA_LEVEL, progress)
                    ContextCompat.startForegroundService(this@MainActivity, intent)
                }
            }

            override fun onStartTrackingTouch(seekBar: SeekBar?) {}

            override fun onStopTrackingTouch(seekBar: SeekBar?) {
                val progress = seekBar?.progress ?: return
                val intent = Intent(this@MainActivity, BassBoostService::class.java)
                    .setAction(BassBoostService.ACTION_SET_LEVEL)
                    .putExtra(BassBoostService.EXTRA_LEVEL, progress)
                ContextCompat.startForegroundService(this@MainActivity, intent)
            }
        })

        binding.btnPresetLow.setOnClickListener {
            animatePresetClick(binding.btnPresetLow)
            applyPreset(300)
        }

        binding.btnPresetMed.setOnClickListener {
            animatePresetClick(binding.btnPresetMed)
            applyPreset(600)
        }

        binding.btnPresetMax.setOnClickListener {
            animatePresetClick(binding.btnPresetMax)
            applyPreset(1000)
        }

        binding.btnEarbreak.setOnClickListener {
            animatePresetClick(binding.btnEarbreak)
            val isCurrentlyEarbreak = BassBoostService.isEnabled(this) && BassBoostService.currentLevel(this) >= 1500
            if (isCurrentlyEarbreak) {
                applyPreset(1000)
            } else {
                applyEarbreakMode()
            }
        }
    }

    private fun enterImmersiveMode() {
        isImmersiveMode = true

        val enabled = BassBoostService.isEnabled(this)
        val level = BassBoostService.currentLevel(this)
        binding.immersiveSubwooferView.setBoostState(enabled, level)

        WindowInsetsControllerCompat(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }

        binding.immersiveOverlay.apply {
            alpha = 0f
            visibility = View.VISIBLE
            animate()
                .alpha(1f)
                .setDuration(220)
                .start()
        }

        binding.immersiveSubwooferView.apply {
            scaleX = 0.85f
            scaleY = 0.85f
            animate()
                .scaleX(1.0f)
                .scaleY(1.0f)
                .setDuration(280)
                .setInterpolator(OvershootInterpolator(1.4f))
                .start()
        }

        Toast.makeText(this, "Tap anywhere to exit fullscreen", Toast.LENGTH_SHORT).show()
    }

    private fun exitImmersiveMode() {
        if (!isImmersiveMode) return
        isImmersiveMode = false

        WindowInsetsControllerCompat(window, window.decorView).apply {
            show(WindowInsetsCompat.Type.systemBars())
        }

        binding.immersiveOverlay.animate()
            .alpha(0f)
            .setDuration(180)
            .withEndAction {
                binding.immersiveOverlay.visibility = View.GONE
                syncUiWithPreferences()
            }
            .start()
    }

    private fun animatePresetClick(button: MaterialButton) {
        button.animate()
            .scaleX(0.94f).scaleY(0.94f)
            .setDuration(60)
            .withEndAction {
                button.animate()
                    .scaleX(1.0f).scaleY(1.0f)
                    .setDuration(120)
                    .setInterpolator(OvershootInterpolator(1.6f))
                    .start()
            }.start()
    }

    private fun toggleBoost(enable: Boolean) {
        val current = BassBoostService.currentLevel(this)
        if (!enable && current >= 1500) {
            prefs.edit().putInt(BassBoostService.KEY_LEVEL, 1000).apply()
        }

        val intent = Intent(this, BassBoostService::class.java)
            .setAction(BassBoostService.ACTION_SET_ENABLED)
            .putExtra(BassBoostService.EXTRA_ENABLED, enable)
        ContextCompat.startForegroundService(this, intent)

        prefs.edit().putBoolean(BassBoostService.KEY_ENABLED, enable).apply()
        syncUiWithPreferences()
    }

    private fun applyPreset(level: Int) {
        binding.seekBass.progress = level.coerceAtMost(1000)
        binding.labelLevel.text = "Level ${level / 100}/10"

        binding.subwooferView.setBoostState(BassBoostService.isEnabled(this), level)
        if (isImmersiveMode) {
            binding.immersiveSubwooferView.setBoostState(BassBoostService.isEnabled(this), level)
        }
        updateSegmentedControlState(level)

        prefs.edit().putInt(BassBoostService.KEY_LEVEL, level).apply()
        val intent = Intent(this, BassBoostService::class.java)
            .setAction(BassBoostService.ACTION_SET_LEVEL)
            .putExtra(BassBoostService.EXTRA_LEVEL, level)
        ContextCompat.startForegroundService(this, intent)
    }

    private fun applyEarbreakMode() {
        if (!BassBoostService.isEnabled(this)) {
            prefs.edit().putBoolean(BassBoostService.KEY_ENABLED, true).apply()
            val enableIntent = Intent(this, BassBoostService::class.java)
                .setAction(BassBoostService.ACTION_SET_ENABLED)
                .putExtra(BassBoostService.EXTRA_ENABLED, true)
            ContextCompat.startForegroundService(this, enableIntent)
        }

        prefs.edit().putInt(BassBoostService.KEY_LEVEL, 1500).apply()
        val levelIntent = Intent(this, BassBoostService::class.java)
            .setAction(BassBoostService.ACTION_SET_LEVEL)
            .putExtra(BassBoostService.EXTRA_LEVEL, 1500)
        ContextCompat.startForegroundService(this, levelIntent)

        syncUiWithPreferences()
    }

    private fun syncUiWithPreferences() {
        isUpdatingUi = true
        val enabled = BassBoostService.isEnabled(this)
        val level = BassBoostService.currentLevel(this)
        val voiceFx = BassBoostService.currentVoiceFx(this)
        val isEarbreak = enabled && (level >= 1500)

        if (isEarbreak) {
            binding.labelLevel.text = "Level 15/10"
            binding.labelLevel.setTextColor(ContextCompat.getColor(this, R.color.danger))
            binding.seekBass.progress = 1000
            binding.subwooferView.setBoostState(enabled, 1500)
            if (isImmersiveMode) {
                binding.immersiveSubwooferView.setBoostState(enabled, 1500)
            }

            binding.btnEarbreak.backgroundTintList = ColorStateList.valueOf(ContextCompat.getColor(this, R.color.danger))
            binding.btnEarbreak.setTextColor(ContextCompat.getColor(this, R.color.text_primary))
            binding.btnEarbreak.text = "Earbreak Active"
            binding.btnEarbreak.strokeWidth = 0
        } else {
            binding.labelLevel.text = "Level ${level / 100}/10"
            binding.labelLevel.setTextColor(ContextCompat.getColor(this, R.color.primary))
            binding.seekBass.progress = level.coerceAtMost(1000)
            binding.subwooferView.setBoostState(enabled, level)
            if (isImmersiveMode) {
                binding.immersiveSubwooferView.setBoostState(enabled, level)
            }

            binding.btnEarbreak.backgroundTintList = ColorStateList.valueOf(ContextCompat.getColor(this, R.color.danger_surface))
            binding.btnEarbreak.setTextColor(ContextCompat.getColor(this, R.color.danger))
            binding.btnEarbreak.text = "Earbreak"
            binding.btnEarbreak.strokeWidth = (1.5f * resources.displayMetrics.density).toInt()
        }

        binding.audioWaveform.setActive(enabled)
        voiceFxAdapter.setSelected(voiceFx)
        updateActiveFxLabel(voiceFx)
        updateSegmentedControlState(level)
        updatePowerButtonVisuals(enabled)

        isUpdatingUi = false
    }

    private fun updateActiveFxLabel(mode: VoiceFxMode) {
        binding.labelActiveFx.text = if (mode == VoiceFxMode.NONE) {
            "Off"
        } else {
            "${mode.icon} ${mode.title}"
        }
    }

    private fun updateSegmentedControlState(level: Int) {
        val activeBg = ContextCompat.getColor(this, R.color.surface_selected)
        val activeText = ContextCompat.getColor(this, R.color.text_primary)
        val inactiveText = ContextCompat.getColor(this, R.color.text_secondary)

        fun styleButton(button: MaterialButton, isSelected: Boolean) {
            button.backgroundTintList = ColorStateList.valueOf(if (isSelected) activeBg else 0)
            button.setTextColor(if (isSelected) activeText else inactiveText)
            button.animate().scaleX(if (isSelected) 1.03f else 1.0f).scaleY(if (isSelected) 1.03f else 1.0f).setDuration(100).start()
        }

        if (level >= 1500) {
            styleButton(binding.btnPresetLow, false)
            styleButton(binding.btnPresetMed, false)
            styleButton(binding.btnPresetMax, false)
        } else {
            styleButton(binding.btnPresetLow, level <= 350)
            styleButton(binding.btnPresetMed, level in 351..750)
            styleButton(binding.btnPresetMax, level in 751..1000)
        }
    }

    private fun updatePowerButtonVisuals(enabled: Boolean) {
        val iconColor = ContextCompat.getColor(this, if (enabled) R.color.primary else R.color.text_secondary)
        binding.imgPowerIcon.imageTintList = ColorStateList.valueOf(iconColor)
    }
}
