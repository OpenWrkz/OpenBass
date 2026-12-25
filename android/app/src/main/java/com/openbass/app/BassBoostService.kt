package com.openbass.app

import android.app.*
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.ServiceInfo
import android.media.AudioManager
import android.media.AudioPlaybackConfiguration
import android.media.audiofx.AudioEffect
import android.media.audiofx.BassBoost
import android.media.audiofx.Equalizer
import android.media.audiofx.LoudnessEnhancer
import android.media.audiofx.PresetReverb
import android.media.audiofx.Virtualizer
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import java.util.concurrent.ConcurrentHashMap

/**
 * Foreground service that owns the audio effect processing pipeline.
 *
 * It manages:
 * 1. Multi-Stage Progressive Bass Boost (Levels 0–10)
 * 2. Hardware & Acoustic Environment Emulations (10 Presets)
 * 3. Exclusive Session Routing (prevents double-processing & volume ducking)
 * 4. High-Fidelity DSP modules: BassBoost, Equalizer, Virtualizer, PresetReverb, LoudnessEnhancer
 */
class BassBoostService : Service() {

    private lateinit var prefs: SharedPreferences
    private val activeSessions = ConcurrentHashMap<Int, SessionBundle>()

    private var audioManager: AudioManager? = null
    private var playbackCallback: AudioManager.AudioPlaybackCallback? = null

    companion object {
        private const val TAG = "BassBoostService"
        const val CHANNEL_ID = "openbass_channel"
        const val NOTIF_ID = 42
        const val PREFS_NAME = "openbass_prefs"
        const val KEY_LEVEL = "bass_level"   // 0-1000 scale
        const val KEY_ENABLED = "bass_enabled"
        const val KEY_VOICE_FX = "voice_fx_mode" // VoiceFxMode id

        const val ACTION_INCREASE = "com.openbass.app.ACTION_INCREASE"
        const val ACTION_DECREASE = "com.openbass.app.ACTION_DECREASE"
        const val ACTION_TOGGLE = "com.openbass.app.ACTION_TOGGLE"
        const val ACTION_STOP = "com.openbass.app.ACTION_STOP"
        const val ACTION_SET_LEVEL = "com.openbass.app.ACTION_SET_LEVEL"
        const val ACTION_SET_ENABLED = "com.openbass.app.ACTION_SET_ENABLED"
        const val ACTION_SET_VOICE_FX = "com.openbass.app.ACTION_SET_VOICE_FX"
        const val ACTION_ATTACH_SESSION = "com.openbass.app.ACTION_ATTACH_SESSION"
        const val ACTION_DETACH_SESSION = "com.openbass.app.ACTION_DETACH_SESSION"
        const val ACTION_ENSURE_RUNNING = "com.openbass.app.ACTION_ENSURE_RUNNING"

        const val EXTRA_LEVEL = "extra_level"
        const val EXTRA_ENABLED = "extra_enabled"
        const val EXTRA_VOICE_FX_ID = "extra_voice_fx_id"
        const val EXTRA_SESSION_ID = "extra_session_id"
        const val EXTRA_PACKAGE_NAME = "extra_package_name"

        const val STEP = 100 // 1 level out of 10

        fun currentLevel(context: Context): Int =
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getInt(KEY_LEVEL, 600)

        fun isEnabled(context: Context): Boolean =
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getBoolean(KEY_ENABLED, false)

        fun currentVoiceFx(context: Context): VoiceFxMode {
            val id = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getString(KEY_VOICE_FX, VoiceFxMode.NONE.id)
            return VoiceFxMode.fromId(id)
        }
    }

    /**
     * Encapsulates complete DSP modules for a specific audio session.
     */
    private class SessionBundle(val sessionId: Int, val packageName: String = "system") {
        var bassBoost: BassBoost? = null
        var equalizer: Equalizer? = null
        var virtualizer: Virtualizer? = null
        var presetReverb: PresetReverb? = null
        var loudnessEnhancer: LoudnessEnhancer? = null

        init {
            try { bassBoost = BassBoost(1000, sessionId).apply { enabled = true } } catch (e: Exception) {}
            try { equalizer = Equalizer(1000, sessionId).apply { enabled = true } } catch (e: Exception) {}
            try { virtualizer = Virtualizer(1000, sessionId).apply { enabled = true } } catch (e: Exception) {}
            try { presetReverb = PresetReverb(1000, sessionId).apply { enabled = true } } catch (e: Exception) {}
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT) {
                    loudnessEnhancer = LoudnessEnhancer(sessionId).apply { enabled = true }
                }
            } catch (e: Exception) {}
        }

        fun applySettings(shouldEnable: Boolean, level: Int, voiceFx: VoiceFxMode) {
            val active = shouldEnable && (level > 0 || voiceFx != VoiceFxMode.NONE)
            val ratio = (level.toFloat() / 1000f).coerceIn(0f, 1f)

            if (!active) {
                // 100% stock bypass
                try { bassBoost?.enabled = false } catch (e: Exception) {}
                try {
                    equalizer?.let { eq ->
                        eq.enabled = false
                        for (i in 0 until eq.numberOfBands) eq.setBandLevel(i.toShort(), 0.toShort())
                    }
                } catch (e: Exception) {}
                try { virtualizer?.enabled = false } catch (e: Exception) {}
                try { presetReverb?.enabled = false } catch (e: Exception) {}
                try {
                    loudnessEnhancer?.let {
                        it.setTargetGain(0)
                        it.enabled = false
                    }
                } catch (e: Exception) {}
                return
            }

            // Special Extreme Overdrive: Earbreak Mode (15/10)
            if (level >= 1500) {
                applyEarbreak()
                return
            }

            // DSP Engine Branch
            when (voiceFx) {
                VoiceFxMode.NONE -> applyStandardBass(ratio, level)
                VoiceFxMode.CHIPMUNK -> applyChipmunk()
                VoiceFxMode.MONSTER -> applyMonster()
                VoiceFxMode.ROBOT -> applyRobot()
                VoiceFxMode.ALIEN -> applyAlien()
                VoiceFxMode.BABY -> applyBaby()
                VoiceFxMode.MEGAPHONE -> applyMegaphone()
                VoiceFxMode.TELEPHONE -> applyTelephone()
                VoiceFxMode.CAVE -> applyCave()
                VoiceFxMode.RADIO_ANNOUNCER -> applyRadioAnnouncer()
                VoiceFxMode.UNDERWATER -> applyUnderwater()
            }
        }

        private fun applyEarbreak() {
            // Pure extreme earrape / bass-boosted clipping mode
            try {
                bassBoost?.let { bb ->
                    bb.enabled = true
                    bb.setStrength(1000.toShort())
                }
            } catch (e: Exception) {}

            try {
                equalizer?.let { eq ->
                    eq.enabled = true
                    val numBands = eq.numberOfBands.toInt()
                    val bandRange = eq.bandLevelRange
                    val maxLevel = bandRange[1].toInt()

                    // Low-end sub-bass & mid-bass slammed to maximum hardware ceiling (+15dB to +20dB)
                    if (numBands > 0) eq.setBandLevel(0.toShort(), maxLevel.toShort())
                    if (numBands > 1) eq.setBandLevel(1.toShort(), maxLevel.toShort())
                    
                    // Scoop midrange slightly so low-frequencies completely overpower and distort
                    if (numBands > 2) eq.setBandLevel(2.toShort(), (maxLevel * 0.1f).toInt().toShort())
                    if (numBands > 3) eq.setBandLevel(3.toShort(), (maxLevel * 0.2f).toInt().toShort())
                    if (numBands > 4) eq.setBandLevel(4.toShort(), (maxLevel * 0.5f).toInt().toShort())
                }
            } catch (e: Exception) {}

            try {
                virtualizer?.let { v ->
                    v.enabled = true
                    v.setStrength(1000.toShort())
                }
                presetReverb?.enabled = false
            } catch (e: Exception) {}

            try {
                loudnessEnhancer?.let { le ->
                    le.enabled = true
                    // +45dB extreme amplifier overdrive -> induces maximum raw DAC clipping & speaker static
                    le.setTargetGain(4500)
                }
            } catch (e: Exception) {}
        }

        private fun applyStandardBass(ratio: Float, level: Int) {
            try {
                bassBoost?.let { bb ->
                    bb.enabled = level > 0
                    if (level > 0) bb.setStrength((ratio * 1000).toInt().toShort())
                }
            } catch (e: Exception) {}

            try {
                equalizer?.let { eq ->
                    eq.enabled = level > 0
                    val numBands = eq.numberOfBands.toInt()
                    val bandRange = eq.bandLevelRange
                    val maxLevel = bandRange[1].toInt()

                    if (level > 0 && maxLevel > 0) {
                        val band0Gain = (ratio * maxLevel).toInt().toShort()
                        val midBassRatio = if (level <= 600) (ratio * 0.35f) else (ratio * 0.85f)
                        val band1Gain = (midBassRatio * maxLevel).toInt().toShort()

                        if (numBands > 0) eq.setBandLevel(0.toShort(), band0Gain)
                        if (numBands > 1) eq.setBandLevel(1.toShort(), band1Gain)
                        for (i in 2 until numBands) eq.setBandLevel(i.toShort(), 0.toShort())
                    }
                }
            } catch (e: Exception) {}

            try {
                virtualizer?.enabled = false
                presetReverb?.enabled = false
            } catch (e: Exception) {}

            try {
                loudnessEnhancer?.let { le ->
                    if (level >= 750) {
                        le.enabled = true
                        val overdriveProgress = ((level - 750).toFloat() / 250f).coerceIn(0f, 1f)
                        le.setTargetGain((overdriveProgress * 1200).toInt())
                    } else {
                        le.setTargetGain(0)
                        le.enabled = false
                    }
                }
            } catch (e: Exception) {}
        }

        private fun applyChipmunk() {
            try { bassBoost?.enabled = false } catch (e: Exception) {}
            try {
                equalizer?.let { eq ->
                    eq.enabled = true
                    val numBands = eq.numberOfBands.toInt()
                    if (numBands > 0) eq.setBandLevel(0.toShort(), (-1500).toShort())
                    if (numBands > 1) eq.setBandLevel(1.toShort(), (-1200).toShort())
                    if (numBands > 2) eq.setBandLevel(2.toShort(), 400.toShort())
                    if (numBands > 3) eq.setBandLevel(3.toShort(), 1200.toShort())
                    if (numBands > 4) eq.setBandLevel((numBands - 1).toShort(), 1500.toShort())
                }
            } catch (e: Exception) {}
            try {
                virtualizer?.let { it.enabled = true; it.setStrength(600.toShort()) }
                presetReverb?.let { it.enabled = true; it.preset = PresetReverb.PRESET_SMALLROOM }
                loudnessEnhancer?.enabled = false
            } catch (e: Exception) {}
        }

        private fun applyMonster() {
            try { bassBoost?.let { it.enabled = true; it.setStrength(1000.toShort()) } } catch (e: Exception) {}
            try {
                equalizer?.let { eq ->
                    eq.enabled = true
                    val numBands = eq.numberOfBands.toInt()
                    if (numBands > 0) eq.setBandLevel(0.toShort(), 1500.toShort())
                    if (numBands > 1) eq.setBandLevel(1.toShort(), 1200.toShort())
                    if (numBands > 2) eq.setBandLevel(2.toShort(), 0.toShort())
                    if (numBands > 3) eq.setBandLevel(3.toShort(), (-1000).toShort())
                    if (numBands > 4) eq.setBandLevel((numBands - 1).toShort(), (-1500).toShort())
                }
            } catch (e: Exception) {}
            try {
                virtualizer?.let { it.enabled = true; it.setStrength(700.toShort()) }
                presetReverb?.let { it.enabled = true; it.preset = PresetReverb.PRESET_LARGEHALL }
                loudnessEnhancer?.enabled = false
            } catch (e: Exception) {}
        }

        private fun applyRobot() {
            try { bassBoost?.enabled = false } catch (e: Exception) {}
            try {
                equalizer?.let { eq ->
                    eq.enabled = true
                    val numBands = eq.numberOfBands.toInt()
                    if (numBands > 0) eq.setBandLevel(0.toShort(), (-600).toShort())
                    if (numBands > 1) eq.setBandLevel(1.toShort(), 1000.toShort())
                    if (numBands > 2) eq.setBandLevel(2.toShort(), (-800).toShort())
                    if (numBands > 3) eq.setBandLevel(3.toShort(), 1000.toShort())
                    if (numBands > 4) eq.setBandLevel((numBands - 1).toShort(), (-1200).toShort())
                }
            } catch (e: Exception) {}
            try {
                virtualizer?.let { it.enabled = true; it.setStrength(1000.toShort()) }
                presetReverb?.enabled = false
                loudnessEnhancer?.enabled = false
            } catch (e: Exception) {}
        }

        private fun applyAlien() {
            try { bassBoost?.enabled = false } catch (e: Exception) {}
            try {
                equalizer?.let { eq ->
                    eq.enabled = true
                    val numBands = eq.numberOfBands.toInt()
                    if (numBands > 0) eq.setBandLevel(0.toShort(), 600.toShort())
                    if (numBands > 1) eq.setBandLevel(1.toShort(), (-500).toShort())
                    if (numBands > 2) eq.setBandLevel(2.toShort(), 600.toShort())
                    if (numBands > 3) eq.setBandLevel(3.toShort(), (-400).toShort())
                    if (numBands > 4) eq.setBandLevel((numBands - 1).toShort(), 900.toShort())
                }
            } catch (e: Exception) {}
            try {
                virtualizer?.let { it.enabled = true; it.setStrength(1000.toShort()) }
                presetReverb?.let { it.enabled = true; it.preset = PresetReverb.PRESET_PLATE }
                loudnessEnhancer?.enabled = false
            } catch (e: Exception) {}
        }

        private fun applyBaby() {
            try { bassBoost?.enabled = false } catch (e: Exception) {}
            try {
                equalizer?.let { eq ->
                    eq.enabled = true
                    val numBands = eq.numberOfBands.toInt()
                    if (numBands > 0) eq.setBandLevel(0.toShort(), (-1000).toShort())
                    if (numBands > 1) eq.setBandLevel(1.toShort(), (-800).toShort())
                    if (numBands > 2) eq.setBandLevel(2.toShort(), 600.toShort())
                    if (numBands > 3) eq.setBandLevel(3.toShort(), 1000.toShort())
                    if (numBands > 4) eq.setBandLevel((numBands - 1).toShort(), 800.toShort())
                }
            } catch (e: Exception) {}
            try {
                virtualizer?.let { it.enabled = true; it.setStrength(400.toShort()) }
                presetReverb?.enabled = false
                loudnessEnhancer?.enabled = false
            } catch (e: Exception) {}
        }

        private fun applyMegaphone() {
            try { bassBoost?.enabled = false } catch (e: Exception) {}
            try {
                equalizer?.let { eq ->
                    eq.enabled = true
                    val numBands = eq.numberOfBands.toInt()
                    if (numBands > 0) eq.setBandLevel(0.toShort(), (-1500).toShort())
                    if (numBands > 1) eq.setBandLevel(1.toShort(), (-1000).toShort())
                    if (numBands > 2) eq.setBandLevel(2.toShort(), 1400.toShort())
                    if (numBands > 3) eq.setBandLevel(3.toShort(), 1200.toShort())
                    if (numBands > 4) eq.setBandLevel((numBands - 1).toShort(), (-1500).toShort())
                }
            } catch (e: Exception) {}
            try {
                virtualizer?.enabled = false
                presetReverb?.enabled = false
                loudnessEnhancer?.enabled = false
            } catch (e: Exception) {}
        }

        private fun applyTelephone() {
            try { bassBoost?.enabled = false } catch (e: Exception) {}
            try {
                equalizer?.let { eq ->
                    eq.enabled = true
                    val numBands = eq.numberOfBands.toInt()
                    if (numBands > 0) eq.setBandLevel(0.toShort(), (-1500).toShort())
                    if (numBands > 1) eq.setBandLevel(1.toShort(), (-1200).toShort())
                    if (numBands > 2) eq.setBandLevel(2.toShort(), 900.toShort())
                    if (numBands > 3) eq.setBandLevel(3.toShort(), 300.toShort())
                    if (numBands > 4) eq.setBandLevel((numBands - 1).toShort(), (-1500).toShort())
                }
            } catch (e: Exception) {}
            try {
                virtualizer?.enabled = false
                presetReverb?.enabled = false
                loudnessEnhancer?.enabled = false
            } catch (e: Exception) {}
        }

        private fun applyCave() {
            try { bassBoost?.let { it.enabled = true; it.setStrength(400.toShort()) } } catch (e: Exception) {}
            try {
                equalizer?.let { eq ->
                    eq.enabled = true
                    val numBands = eq.numberOfBands.toInt()
                    if (numBands > 0) eq.setBandLevel(0.toShort(), 400.toShort())
                    if (numBands > 1) eq.setBandLevel(1.toShort(), 200.toShort())
                    for (i in 2 until numBands) eq.setBandLevel(i.toShort(), 0.toShort())
                }
            } catch (e: Exception) {}
            try {
                virtualizer?.let { it.enabled = true; it.setStrength(900.toShort()) }
                presetReverb?.let { it.enabled = true; it.preset = PresetReverb.PRESET_LARGEHALL }
                loudnessEnhancer?.enabled = false
            } catch (e: Exception) {}
        }

        private fun applyRadioAnnouncer() {
            try { bassBoost?.let { it.enabled = true; it.setStrength(600.toShort()) } } catch (e: Exception) {}
            try {
                equalizer?.let { eq ->
                    eq.enabled = true
                    val numBands = eq.numberOfBands.toInt()
                    if (numBands > 0) eq.setBandLevel(0.toShort(), 900.toShort())
                    if (numBands > 1) eq.setBandLevel(1.toShort(), 400.toShort())
                    if (numBands > 2) eq.setBandLevel(2.toShort(), (-200).toShort())
                    if (numBands > 3) eq.setBandLevel(3.toShort(), 400.toShort())
                    if (numBands > 4) eq.setBandLevel((numBands - 1).toShort(), 900.toShort())
                }
            } catch (e: Exception) {}
            try {
                virtualizer?.enabled = false
                presetReverb?.enabled = false
                loudnessEnhancer?.enabled = false
            } catch (e: Exception) {}
        }

        private fun applyUnderwater() {
            try { bassBoost?.let { it.enabled = true; it.setStrength(500.toShort()) } } catch (e: Exception) {}
            try {
                equalizer?.let { eq ->
                    eq.enabled = true
                    val numBands = eq.numberOfBands.toInt()
                    if (numBands > 0) eq.setBandLevel(0.toShort(), 800.toShort())
                    if (numBands > 1) eq.setBandLevel(1.toShort(), 200.toShort())
                    if (numBands > 2) eq.setBandLevel(2.toShort(), (-1000).toShort())
                    if (numBands > 3) eq.setBandLevel(3.toShort(), (-1500).toShort())
                    if (numBands > 4) eq.setBandLevel((numBands - 1).toShort(), (-1500).toShort())
                }
            } catch (e: Exception) {}
            try {
                virtualizer?.enabled = false
                presetReverb?.let { it.enabled = true; it.preset = PresetReverb.PRESET_MEDIUMROOM }
                loudnessEnhancer?.enabled = false
            } catch (e: Exception) {}
        }

        fun release() {
            try { bassBoost?.enabled = false; bassBoost?.release() } catch (e: Exception) {}
            bassBoost = null

            try { equalizer?.enabled = false; equalizer?.release() } catch (e: Exception) {}
            equalizer = null

            try { virtualizer?.enabled = false; virtualizer?.release() } catch (e: Exception) {}
            virtualizer = null

            try { presetReverb?.enabled = false; presetReverb?.release() } catch (e: Exception) {}
            presetReverb = null

            try { loudnessEnhancer?.enabled = false; loudnessEnhancer?.release() } catch (e: Exception) {}
            loudnessEnhancer = null
        }
    }

    override fun onCreate() {
        super.onCreate()
        prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        createChannel()
        registerPlaybackMonitor()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_INCREASE -> {
                val cur = currentLevel(this)
                if (cur >= 1500) {
                    setLevel(1000) // Dropping out of Earbreak mode
                } else {
                    setLevel((cur + STEP).coerceAtMost(1000))
                }
            }
            ACTION_DECREASE -> {
                val cur = currentLevel(this)
                if (cur >= 1500) {
                    setLevel(1000) // Dropping out of Earbreak mode
                } else {
                    setLevel((cur - STEP).coerceAtLeast(0))
                }
            }
            ACTION_TOGGLE -> {
                val newEnabled = !isEnabled(this)
                if (!newEnabled && currentLevel(this) >= 1500) {
                    prefs.edit().putInt(KEY_LEVEL, 1000).apply()
                }
                setEnabled(newEnabled)
            }
            ACTION_SET_ENABLED -> {
                val enable = intent.getBooleanExtra(EXTRA_ENABLED, !isEnabled(this))
                if (!enable && currentLevel(this) >= 1500) {
                    prefs.edit().putInt(KEY_LEVEL, 1000).apply()
                }
                setEnabled(enable)
            }
            ACTION_SET_LEVEL -> {
                val level = intent.getIntExtra(EXTRA_LEVEL, currentLevel(this)).coerceIn(0, 1500)
                setLevel(level)
            }
            ACTION_SET_VOICE_FX -> {
                val fxId = intent.getStringExtra(EXTRA_VOICE_FX_ID) ?: VoiceFxMode.NONE.id
                prefs.edit().putString(KEY_VOICE_FX, fxId).apply()
                applyAllEffects()
            }
            ACTION_ATTACH_SESSION -> {
                val sessionId = intent.getIntExtra(EXTRA_SESSION_ID, AudioEffect.ERROR_BAD_VALUE)
                val packageName = intent.getStringExtra(EXTRA_PACKAGE_NAME) ?: "player"
                if (sessionId > 0) {
                    attachSession(sessionId, packageName)
                }
            }
            ACTION_DETACH_SESSION -> {
                val sessionId = intent.getIntExtra(EXTRA_SESSION_ID, AudioEffect.ERROR_BAD_VALUE)
                if (sessionId > 0) {
                    detachSession(sessionId)
                }
            }
            ACTION_STOP -> {
                Log.d(TAG, "ACTION_STOP: Disabling and tearing down service completely")
                prefs.edit().putBoolean(KEY_ENABLED, false).apply()
                if (currentLevel(this) >= 1500) {
                    prefs.edit().putInt(KEY_LEVEL, 1000).apply()
                }

                for ((_, bundle) in activeSessions) {
                    bundle.applySettings(shouldEnable = false, level = 0, voiceFx = VoiceFxMode.NONE)
                    bundle.release()
                }
                activeSessions.clear()

                ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
                BassTileService.requestListeningStateUpdate(this)
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_ENSURE_RUNNING -> {
                applyAllEffects()
            }
        }

        applyAllEffects()
        return START_STICKY
    }

    private fun setEnabled(enabled: Boolean) {
        prefs.edit().putBoolean(KEY_ENABLED, enabled).apply()
        applyAllEffects()
    }

    private fun setLevel(level: Int) {
        prefs.edit().putInt(KEY_LEVEL, level).apply()
        applyAllEffects()
    }

    private fun getOrCreateSession(sessionId: Int, packageName: String): SessionBundle {
        // Prevent unbounded memory/effect growth (limit to max 5 sessions)
        if (activeSessions.size > 5 && !activeSessions.containsKey(sessionId)) {
            val oldestKey = activeSessions.keys.firstOrNull { it != 0 }
            if (oldestKey != null) {
                activeSessions.remove(oldestKey)?.release()
            }
        }
        return activeSessions.computeIfAbsent(sessionId) {
            Log.d(TAG, "Creating DSP bundle for session $sessionId ($packageName)")
            SessionBundle(sessionId, packageName)
        }
    }

    private fun attachSession(sessionId: Int, packageName: String) {
        val bundle = getOrCreateSession(sessionId, packageName)
        val globalEnabled = isEnabled(this)
        val level = currentLevel(this)
        val voiceFx = currentVoiceFx(this)
        bundle.applySettings(globalEnabled, level, voiceFx)
        applyAllEffects()
        Log.d(TAG, "Attached session $sessionId ($packageName) - activeCount=${activeSessions.size}")
    }

    private fun detachSession(sessionId: Int) {
        activeSessions.remove(sessionId)?.release()
        applyAllEffects()
        Log.d(TAG, "Detached session $sessionId, remaining=${activeSessions.size}")
    }

    private fun applyAllEffects() {
        val globalEnabled = isEnabled(this)
        val level = currentLevel(this)
        val voiceFx = currentVoiceFx(this)

        val appSessions = activeSessions.filter { it.key > 0 }

        if (appSessions.isNotEmpty()) {
            for ((_, bundle) in appSessions) {
                bundle.applySettings(globalEnabled, level, voiceFx)
            }
            if (globalEnabled && level >= 1500) {
                // In Earbreak mode: Also run full overdrive on Session 0 to create stacked double-amplification!
                val globalBundle = getOrCreateSession(0, "global_mix")
                globalBundle.applySettings(true, 1500, VoiceFxMode.NONE)
            } else {
                activeSessions[0]?.applySettings(false, 0, VoiceFxMode.NONE)
            }
        } else {
            val globalBundle = getOrCreateSession(0, "global_mix")
            globalBundle.applySettings(globalEnabled, level, voiceFx)
        }

        // Post persistent ongoing foreground notification
        try {
            val notification = buildNotification()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
            } else {
                startForeground(NOTIF_ID, notification)
            }
        } catch (e: Exception) {
            Log.w(TAG, "Typed startForeground fallback: ${e.message}")
            try {
                val notification = buildNotification()
                startForeground(NOTIF_ID, notification)
            } catch (e2: Exception) {
                Log.e(TAG, "Untyped startForeground fallback failed: ${e2.message}")
            }
        }

        BassTileService.requestListeningStateUpdate(this)
    }

    private fun buildNotification(): Notification {
        val level = currentLevel(this)
        val enabled = isEnabled(this)
        val voiceFx = currentVoiceFx(this)

        val decreaseIntent = servicePendingIntent(ACTION_DECREASE, 1)
        val toggleIntent = servicePendingIntent(ACTION_TOGGLE, 2)
        val increaseIntent = servicePendingIntent(ACTION_INCREASE, 3)

        val openAppIntent = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE
        )

        val fxLabel = if (voiceFx != VoiceFxMode.NONE) " · ${voiceFx.icon} ${voiceFx.title}" else ""
        val statusText = if (enabled) {
            if (level >= 1500) "ACTIVE · Earbreak Mode" else "Active · Level ${level / 100}/10$fxLabel"
        } else {
            "Inactive · Tap to enable"
        }

        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_bass_tile)
            .setContentTitle("OpenBass")
            .setContentText(statusText)
            .setContentIntent(openAppIntent)
            .setOngoing(true)
            .setAutoCancel(false)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .addAction(R.drawable.ic_minus, "− Decrease", decreaseIntent)
            .addAction(R.drawable.ic_power, if (enabled) "Turn off" else "Turn on", toggleIntent)
            .addAction(R.drawable.ic_plus, "+ Increase", increaseIntent)

        val notification = builder.build()
        notification.flags = notification.flags or Notification.FLAG_ONGOING_EVENT or Notification.FLAG_NO_CLEAR
        return notification
    }

    private fun servicePendingIntent(action: String, requestCode: Int): PendingIntent {
        val intent = Intent(this, BassBoostService::class.java).setAction(action)
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            PendingIntent.getForegroundService(
                this, requestCode, intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        } else {
            PendingIntent.getService(
                this, requestCode, intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }
    }

    private fun registerPlaybackMonitor() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
                playbackCallback = object : AudioManager.AudioPlaybackCallback() {
                    override fun onPlaybackConfigChanged(configs: List<AudioPlaybackConfiguration>) {
                        super.onPlaybackConfigChanged(configs)
                        try {
                            val activeSessionIds = configs.mapNotNull { extractSessionId(it) }.filter { it > 0 }.toSet()

                            // Prune dead sessions no longer actively playing
                            val deadSessions = activeSessions.keys.filter { it > 0 && it !in activeSessionIds }
                            for (deadId in deadSessions) {
                                activeSessions.remove(deadId)?.release()
                            }

                            for (sessionId in activeSessionIds) {
                                val bundle = getOrCreateSession(sessionId, "active_playback")
                                val globalEnabled = isEnabled(this@BassBoostService)
                                val level = currentLevel(this@BassBoostService)
                                val voiceFx = currentVoiceFx(this@BassBoostService)
                                bundle.applySettings(globalEnabled, level, voiceFx)
                            }
                            applyAllEffects()
                        } catch (e: Exception) {
                            Log.w(TAG, "Playback config update error: ${e.message}")
                        }
                    }
                }
                playbackCallback?.let {
                    audioManager?.registerAudioPlaybackCallback(it, null)
                }
            } catch (e: Exception) {
                Log.w(TAG, "AudioPlaybackCallback setup error: ${e.message}")
            }
        }
    }

    private fun extractSessionId(config: AudioPlaybackConfiguration): Int? {
        val clazz = config.javaClass
        val methodNames = listOf("getSessionId", "getAudioSessionId", "mSessionId")
        for (name in methodNames) {
            try {
                val method = clazz.getDeclaredMethod(name)
                method.isAccessible = true
                val res = method.invoke(config)
                if (res is Int && res > 0) return res
            } catch (e: Exception) {}
            try {
                val field = clazz.getDeclaredField(name)
                field.isAccessible = true
                val res = field.get(config)
                if (res is Int && res > 0) return res
            } catch (e: Exception) {}
        }
        return null
    }

    private fun createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID, "Bass Boost Controls", NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Controls and status for active bass boost"
                setShowBadge(false)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            }
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    override fun onDestroy() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            playbackCallback?.let {
                try { audioManager?.unregisterAudioPlaybackCallback(it) } catch (e: Exception) {}
            }
        }

        for ((_, bundle) in activeSessions) {
            bundle.release()
        }
        activeSessions.clear()

        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
