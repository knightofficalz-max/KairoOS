package com.kairoos.app

import android.content.Intent
import android.net.Uri
import android.service.quicksettings.TileService

class KairoQuickTileService : TileService() {
    override fun onClick() {
        super.onClick()
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse("kairoos://quick-capture")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startActivityAndCollapse(intent)
    }
}
