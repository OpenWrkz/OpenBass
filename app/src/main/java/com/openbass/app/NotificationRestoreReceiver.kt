package com.openbass.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.core.content.ContextCompat

/**
 * Triggered automatically by the Android system if the user attempts to swipe away
 * or clear the ongoing OpenBass notification while active.
 *
 * If BassBoost is currently enabled, it immediately re-invokes the foreground
 * service to restore and re-post the notification.
 */
class NotificationRestoreReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        Log.d("NotificationRestore", "Notification dismissed/cleared by user. Checking if enabled...")
        if (BassBoostService.isEnabled(context)) {
            Log.d("NotificationRestore", "BassBoost is active! Instantly restoring notification...")
            val serviceIntent = Intent(context, BassBoostService::class.java).apply {
                action = BassBoostService.ACTION_ENSURE_RUNNING
            }
            ContextCompat.startForegroundService(context, serviceIntent)
        }
    }
}
