package com.openbass.app

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import androidx.core.content.ContextCompat

/**
 * Tap: toggles bass boost on/off (via the foreground service).
 * Long-press: system opens MainActivity automatically (default QS tile behavior),
 * where the full slider lives.
 */
class BassTileService : TileService() {

    companion object {
        fun requestListeningStateUpdate(context: Context) {
            try {
                requestListeningState(context, ComponentName(context, BassTileService::class.java))
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    override fun onStartListening() {
        super.onStartListening()
        if (BassBoostService.isEnabled(this)) {
            val intent = Intent(this, BassBoostService::class.java).setAction(BassBoostService.ACTION_ENSURE_RUNNING)
            ContextCompat.startForegroundService(this, intent)
        }
        updateTile()
    }

    override fun onClick() {
        super.onClick()
        val intent = Intent(this, BassBoostService::class.java).setAction(BassBoostService.ACTION_TOGGLE)
        ContextCompat.startForegroundService(this, intent)
        updateTile()
    }

    private fun updateTile() {
        val enabled = BassBoostService.isEnabled(this)
        val level = BassBoostService.currentLevel(this)
        qsTile?.apply {
            state = if (enabled) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
            label = "Bass Boost"
            subtitle = if (enabled) "Level ${level / 100}/10" else "Off"
            updateTile()
        }
    }
}
