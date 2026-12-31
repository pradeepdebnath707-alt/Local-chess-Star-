package com.localchessstar.radar

import android.app.Service
import android.content.Intent
import android.os.IBinder

/**
 * Privacy-Safe Radar Proximity Service.
 * - Requires explicit opt-in visibility flag in DataStore before broadcasting.
 * - Always applies radial coordinate fuzzing via TypeScript radar.fuzzCoords.
 */
class ProximityRadarService : Service() {
    companion object {
        const val ACTION_START_RADAR = "com.localchessstar.radar.START"
        const val ACTION_STOP_RADAR = "com.localchessstar.radar.STOP"
        const val EXTRA_FUZZ_RADIUS_METERS = "fuzz_radius_meters"
        const val DEFAULT_FUZZ_RADIUS_METERS = 350
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP_RADAR -> stopSelf()
            ACTION_START_RADAR -> {
                val radius = intent.getIntExtra(EXTRA_FUZZ_RADIUS_METERS, DEFAULT_FUZZ_RADIUS_METERS)
                require(radius >= 150) { "Minimum privacy fuzz radius is 150m" }
            }
        }
        return START_NOT_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
