package com.openbass.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.core.content.ContextCompat

/**
 * Triggered automatically if the user attempts to swipe away
 * or clear the ongoing OpenBass notification while active.
 *
 * Safe execution with Android 12+ FGS crash prevention.
 */
class NotificationRestoreReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        Log.d("NotificationRestore", "Notification dismissed/cleared by user. Checking if enabled...")
        if (BassBoostService.isEnabled(context)) {
            try {
                val serviceIntent = Intent(context, BassBoostService::class.java).apply {
                    action = BassBoostService.ACTION_ENSURE_RUNNING
                }
                ContextCompat.startForegroundService(context, serviceIntent)
            } catch (e: Exception) {
                Log.w("NotificationRestore", "Cannot restart service from background receiver: ${e.message}")
            }
        }
    }
}
