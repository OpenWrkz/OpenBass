package com.openbass.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.audiofx.AudioEffect
import android.util.Log
import androidx.core.content.ContextCompat

/**
 * Listens for audio session lifecycle broadcasts sent by media players
 * (Spotify, YouTube Music, Poweramp, VLC, podcast players, etc.).
 *
 * When an app begins playback, it broadcasts OPEN_AUDIO_EFFECT_CONTROL_SESSION
 * with its unique audio session ID. We capture that session and apply our
 * DSP chain directly to its audio output stream without crashing if backgrounded.
 */
class AudioSessionReceiver : BroadcastReceiver() {

    companion object {
        private const val TAG = "AudioSessionReceiver"
    }

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        val sessionId = intent.getIntExtra(AudioEffect.EXTRA_AUDIO_SESSION, AudioEffect.ERROR_BAD_VALUE)
        val packageName = intent.getStringExtra(AudioEffect.EXTRA_PACKAGE_NAME) ?: "unknown"

        Log.d(TAG, "Audio session event: action=$action, pkg=$packageName, session=$sessionId")

        if (sessionId == AudioEffect.ERROR_BAD_VALUE || sessionId <= 0) {
            return
        }

        // Only start/attach if BassBoost is actively enabled by the user
        if (!BassBoostService.isEnabled(context) && action == AudioEffect.ACTION_OPEN_AUDIO_EFFECT_CONTROL_SESSION) {
            return
        }

        try {
            when (action) {
                AudioEffect.ACTION_OPEN_AUDIO_EFFECT_CONTROL_SESSION -> {
                    val serviceIntent = Intent(context, BassBoostService::class.java).apply {
                        this.action = BassBoostService.ACTION_ATTACH_SESSION
                        putExtra(BassBoostService.EXTRA_SESSION_ID, sessionId)
                        putExtra(BassBoostService.EXTRA_PACKAGE_NAME, packageName)
                    }
                    ContextCompat.startForegroundService(context, serviceIntent)
                }
                AudioEffect.ACTION_CLOSE_AUDIO_EFFECT_CONTROL_SESSION -> {
                    val serviceIntent = Intent(context, BassBoostService::class.java).apply {
                        this.action = BassBoostService.ACTION_DETACH_SESSION
                        putExtra(BassBoostService.EXTRA_SESSION_ID, sessionId)
                    }
                    ContextCompat.startForegroundService(context, serviceIntent)
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "Cannot start foreground service from receiver (Android 12+ FGS guard): ${e.message}")
        }
    }
}
