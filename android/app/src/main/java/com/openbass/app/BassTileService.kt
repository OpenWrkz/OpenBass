package com.openbass.app

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import android.util.Log
import androidx.core.content.ContextCompat

/**
 * Tap: toggles bass boost on/off (via the foreground service).
 * Long-press: system opens MainActivity automatically (default QS tile behavior).
 */
class BassTileService : TileService() {

    companion object {
        private const val TAG = "BassTileService"

        fun requestListeningStateUpdate(context: Context) {
            try {
                requestListeningState(context, ComponentName(context, BassTileService::class.java))
            } catch (e: Exception) {
                Log.w(TAG, "Tile state update failed: ${e.message}")
            }
        }
    }

    override fun onStartListening() {
        super.onStartListening()
        updateTile()
    }

    override fun onClick() {
        super.onClick()
        try {
            val intent = Intent(this, BassBoostService::class.java).setAction(BassBoostService.ACTION_TOGGLE)
            ContextCompat.startForegroundService(this, intent)
        } catch (e: Exception) {
            Log.w(TAG, "Cannot start service from QS Tile onClick: ${e.message}")
        }
        updateTile()
    }

    private fun updateTile() {
        try {
            val enabled = BassBoostService.isEnabled(this)
            val level = BassBoostService.currentLevel(this)
            qsTile?.apply {
                state = if (enabled) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
                label = "Bass Boost"
                subtitle = if (enabled) {
                    if (level >= 1500) "Earbreak" else "Level ${level / 100}/10"
                } else {
                    "Off"
                }
                updateTile()
            }
        } catch (e: Exception) {
            Log.w(TAG, "updateTile error: ${e.message}")
        }
    }
}
