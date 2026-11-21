export interface AndroidKotlinFile {
  path: string;
  title: string;
  code: string;
}

export const ANDROID_KOTLIN_FILES: AndroidKotlinFile[] = [
  {
    path: 'app/src/main/java/com/gamekhelbo/chordakat/domain/GameEngine.kt',
    title: 'GameEngine.kt (Domain & Rules)',
    code: `package com.gamekhelbo.chordakat.domain

enum class Role(val points: Int, val titleBn: String, val titleEn: String) {
    BABU(1000, "বাবু", "Babu"),
    POLICE(800, "পুলিশ", "Police"),
    DAKAT(500, "ডাকাত", "Dakat"),
    CHOR(0, "চোর", "Chor")
}

enum class RoundPhase {
    PEEKING, BABU_COMMAND, POLICE_GUESS, ROUND_RESULT, SCOREBOARD, MATCH_OVER
}

data class PlayerSeat(
    val id: Int,
    val name: String,
    val avatarId: String,
    val isBot: Boolean
)

object ChorDakatScoring {
    fun scoreRound(
        roles: Map<Int, Role>,
        suspectChosenByPolice: Int
    ): Map<Int, Int> {
        val chorId = roles.entries.first { it.value == Role.CHOR }.key
        val policeCaughtChor = (suspectChosenByPolice == chorId)
        return roles.mapValues { (_, role) ->
            when (role) {
                Role.BABU -> 1000
                Role.DAKAT -> 500
                Role.POLICE -> if (policeCaughtChor) 800 else 0
                Role.CHOR -> if (policeCaughtChor) 0 else 800
            }
        }
    }
}`,
  },
  {
    path: 'app/src/main/java/com/gamekhelbo/chordakat/ui/TabletopCanvasScreen.kt',
    title: 'TabletopCanvasScreen.kt (Compose UI)',
    code: `package com.gamekhelbo.chordakat.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color

@Composable
fun VillageMelaTabletopCanvas(
    modifier: Modifier = Modifier
) {
    Canvas(modifier = modifier.fillMaxSize()) {
        val center = Offset(size.width / 2f, size.height / 2f)
        val radius = size.minDimension * 0.34f
        drawCircle(
            color = Color(0xFFF59E0B),
            radius = radius * 1.03f,
            center = center
        )
        drawCircle(
            color = Color(0xFF4A1E0E),
            radius = radius,
            center = center
        )
    }
}`,
  },
];
