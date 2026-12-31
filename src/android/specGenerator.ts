/**
 * Local Chess Star — Native Android (Kotlin/Java) Architecture Spec Exporter
 * Generates a real downloadable ZIP archive containing Jetpack Compose theme tokens,
 * 4dp tactile bezel press components, 5-tab shell, BLE/location radar service contract,
 * Java Room offline cache entity/DAO, and the TypeScript JSON-RPC 2.0 engine bridge.
 */

import JSZip from 'jszip';

export interface SpecFile {
  path: string;
  language: 'markdown' | 'json' | 'kotlin' | 'java';
  summary: string;
  content: string;
}

export const ANDROID_SPEC_FILES: SpecFile[] = [
  {
    path: 'README_ARCHITECTURE.md',
    language: 'markdown',
    summary: 'Strict Android UI vs pure TypeScript engine boundary & QA exit checklist.',
    content: `# Local Chess Star — Native Android Architecture Specification

## Layer Ownership
- **Native Android Layer (Kotlin / Java)**: Owns 100% of Jetpack Compose UI, 5-tab navigation (Radar, Territory, Play, Feed, Profile), Material 3 overrides, Light/Dark theming, haptics, background location/BLE radar services, Room/DataStore offline caching, and push notifications.
- **Cross-Platform Core (TypeScript ONLY)**: Strictly restricted to deterministic chess legality (FEN/PGN, Elo math, clocks), H3-style axial hex territory state machine, Alpha progression math, and hybrid discovery ranking. Communicates via \`bridge/LocalChessStarBridgeContract.json\`.

## 8 Core Modules
1. Design Tokens & Theme (\`TactileTheme.kt\`)
2. Tactile Component Kit (\`TactileBezel.kt\`)
3. 5-Tab Shell & Nav (\`MainShellActivity.kt\`)
4. Map Radar & Proximity (\`ProximityRadarService.kt\`)
5. Hex-Zone Territory Engine (TypeScript Core via \`EngineBridge.kt\`)
6. Chess Board & Matchmaking (TypeScript Core via \`EngineBridge.kt\`)
7. Alpha Companion & Progression (TypeScript Core + Gemini API)
8. Discovery Feed & Offline Cache (\`LocalCacheDatabase.java\`)

## Brand Tokens
- Electric Emerald: \`#10B981\` (bezel \`#047857\`)
- Crown Amber: \`#F59E0B\` (bezel \`#B45309\`)
- Tactile Elevation: 4dp bottom bezel shadow, press-down translates +4dp Y with shadow collapse + crisp haptic tick.
`,
  },
  {
    path: 'bridge/LocalChessStarBridgeContract.json',
    language: 'json',
    summary: 'Versioned JSON-RPC 2.0 contract linking Kotlin/Java to the TypeScript core.',
    content: JSON.stringify(
      {
        bridgeVersion: '1.0.0',
        protocol: 'JSON-RPC 2.0',
        isolationGuarantee: 'Zero UI or Android framework imports inside TypeScript core.',
        methods: [
          { name: 'chess.newGame', params: { fen: 'string?' }, returns: '{ state, fen }' },
          { name: 'chess.legalMoves', params: { state: 'ChessState', from: 'number?' }, returns: '{ moves }' },
          { name: 'chess.makeMove', params: { state: 'ChessState', from: 'number', to: 'number', promotion: 'PieceType?' }, returns: '{ state, fen }' },
          { name: 'chess.chooseBotMove', params: { state: 'ChessState', tier: 'AlphaTier' }, returns: '{ move }' },
          { name: 'chess.exportPgn', params: { state: 'ChessState', white: 'string', black: 'string' }, returns: '{ pgn }' },
          { name: 'chess.eloDelta', params: { playerElo: 'number', opponentElo: 'number', score: '0|0.5|1' }, returns: '{ delta }' },
          { name: 'territory.applyInfluence', params: { zones: 'HexZone[]', zoneId: 'string', playerClub: 'string', playerHandle: 'string', points: 'number' }, returns: 'HexActionResult' },
          { name: 'territory.leaderboard', params: { zones: 'HexZone[]' }, returns: '{ standings }' },
          { name: 'discovery.rankFeed', params: { events: 'FeedEvent[]', userClub: 'string' }, returns: '{ events }' },
          { name: 'radar.fuzzCoords', params: { lat: 'number', lng: 'number', radiusMeters: 'number', seedKey: 'string' }, returns: '{ lat, lng }' },
        ],
      },
      null,
      2,
    ),
  },
  {
    path: 'android/app/src/main/java/com/localchessstar/core/EngineBridge.kt',
    language: 'kotlin',
    summary: 'Kotlin JSON-RPC 2.0 bridge wrapper to invoke the pure TypeScript engine bundle.',
    content: `package com.localchessstar.core

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.util.UUID

/**
 * Versioned JSON-RPC 2.0 bridge between Native Android (Kotlin/Java)
 * and the isolated pure TypeScript Local Chess Star Core Engine.
 *
 * Host runtime can be QuickJS, V8/J2V8, or a headless WebView JS context.
 */
interface JsEngineRuntime {
    suspend fun evaluateJsonRpc(payload: String): String
}

class EngineBridge(
    private val runtime: JsEngineRuntime,
    private val contractVersion: String = "1.0.0"
) {
    suspend fun dispatch(method: String, params: JSONObject): JSONObject = withContext(Dispatchers.Default) {
        val request = JSONObject().apply {
            put("jsonrpc", "2.0")
            put("id", UUID.randomUUID().toString())
            put("version", contractVersion)
            put("method", method)
            put("params", params)
        }
        val raw = runtime.evaluateJsonRpc(request.toString())
        val response = JSONObject(raw)
        if (response.has("error") && !response.isNull("error")) {
            val err = response.getJSONObject("error")
            throw IllegalStateException("Engine RPC \${err.optInt("code")}: \${err.optString("message")}")
        }
        response.optJSONObject("result") ?: JSONObject()
    }
}
`,
  },
  {
    path: 'android/app/src/main/java/com/localchessstar/ui/theme/TactileTheme.kt',
    language: 'kotlin',
    summary: 'Jetpack Compose Light/Dark semantic tokens with Electric Emerald & Crown Amber.',
    content: `package com.localchessstar.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val ElectricEmerald = Color(0xFF10B981)
val EmeraldBezel = Color(0xFF047857)
val CrownAmber = Color(0xFFF59E0B)
val AmberBezel = Color(0xFFB45309)

private val LightTokens = lightColorScheme(
    primary = ElectricEmerald,
    onPrimary = Color(0xFF042F2E),
    secondary = CrownAmber,
    onSecondary = Color(0xFF451A03),
    background = Color(0xFFF4F7F6),
    surface = Color(0xFFFFFFFF),
    onBackground = Color(0xFF0F172A),
    onSurface = Color(0xFF0F172A),
    outline = Color(0xFFD5DEDA),
)

private val DarkTokens = darkColorScheme(
    primary = ElectricEmerald,
    onPrimary = Color(0xFF042F2E),
    secondary = CrownAmber,
    onSecondary = Color(0xFF451A03),
    background = Color(0xFF0B1220),
    surface = Color(0xFF131D31),
    onBackground = Color(0xFFF1F5F9),
    onSurface = Color(0xFFF1F5F9),
    outline = Color(0xFF24324D),
)

@Composable
fun LocalChessStarTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkTokens else LightTokens,
        content = content
    )
}
`,
  },
  {
    path: 'android/app/src/main/java/com/localchessstar/ui/components/TactileBezel.kt',
    language: 'kotlin',
    summary: 'Compose 4dp bottom bezel button translating +4dp Y with haptic feedback.',
    content: `package com.localchessstar.ui.components

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.unit.dp
import com.localchessstar.ui.theme.ElectricEmerald
import com.localchessstar.ui.theme.EmeraldBezel

@Composable
fun TactileBezelButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    faceColor: Color = ElectricEmerald,
    bezelColor: Color = EmeraldBezel,
    content: @Composable () -> Unit
) {
    val haptics = LocalHapticFeedback.current
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val offsetY by animateDpAsState(
        targetValue = if (pressed) 4.dp else 0.dp,
        animationSpec = tween(durationMillis = 100),
        label = "bezelOffset"
    )
    val shape = RoundedCornerShape(14.dp)

    Box(modifier = modifier) {
        Box(
            modifier = Modifier
                .matchParentSize()
                .offset(y = 4.dp)
                .clip(shape)
                .background(bezelColor)
        )
        Box(
            modifier = Modifier
                .offset(y = offsetY)
                .clip(shape)
                .background(faceColor)
                .clickable(interactionSource = interaction, indication = null) {
                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    onClick()
                }
                .padding(horizontal = 20.dp, vertical = 12.dp)
        ) {
            content()
        }
    }
}
`,
  },
  {
    path: 'android/app/src/main/java/com/localchessstar/radar/ProximityRadarService.kt',
    language: 'kotlin',
    summary: 'Privacy-safe foreground location & BLE radar service contract.',
    content: `package com.localchessstar.radar

import android.app.Service
import android.content.Intent
import android.os.IBinder

/**
 * Privacy-Safe Radar Proximity Service.
 * - Requires explicit opt-in visibility flag in DataStore before broadcasting.
 * - Always applies radial coordinate fuzzing via TypeScript radar.fuzzCoords
 *   before transmitting location to matchmaking or map overlays.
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
                // Bind FusedLocationProviderClient + BluetoothLeScanner only after user opt-in.
                require(radius >= 150) { "Minimum privacy fuzz radius is 150m" }
            }
        }
        return START_NOT_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
`,
  },
  {
    path: 'android/app/src/main/java/com/localchessstar/data/LocalCacheDatabase.java',
    language: 'java',
    summary: 'Java Room entity & DAO offline cache specification for matches & hex turf.',
    content: `package com.localchessstar.data;

import androidx.room.Dao;
import androidx.room.Database;
import androidx.room.Entity;
import androidx.room.Insert;
import androidx.room.OnConflictStrategy;
import androidx.room.PrimaryKey;
import androidx.room.Query;
import androidx.room.RoomDatabase;
import java.util.List;

@Database(entities = {LocalCacheDatabase.CachedMatch.class}, version = 1, exportSchema = true)
public abstract class LocalCacheDatabase extends RoomDatabase {

    public abstract MatchDao matchDao();

    @Entity(tableName = "cached_matches")
    public static class CachedMatch {
        @PrimaryKey
        public String matchId;
        public String opponentName;
        public String result;
        public int eloDelta;
        public String fen;
        public String pgn;
        public long timestampMs;
        public boolean syncedToFirestore;
    }

    @Dao
    public interface MatchDao {
        @Query("SELECT * FROM cached_matches ORDER BY timestampMs DESC LIMIT 50")
        List<CachedMatch> getRecentMatches();

        @Query("SELECT * FROM cached_matches WHERE syncedToFirestore = 0")
        List<CachedMatch> getPendingSync();

        @Insert(onConflict = OnConflictStrategy.REPLACE)
        void upsert(CachedMatch match);
    }
}
`,
  },
  {
    path: 'android/app/src/main/java/com/localchessstar/ui/MainShellActivity.kt',
    language: 'kotlin',
    summary: '5-tab persistent navigation Compose shell matching the web app.',
    content: `package com.localchessstar.ui

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import com.localchessstar.ui.theme.LocalChessStarTheme

class MainShellActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            LocalChessStarTheme {
                LocalChessStarShell()
            }
        }
    }
}

@Composable
private fun LocalChessStarShell() {
    val tabs = listOf("Radar", "Territory", "Play", "Feed", "Profile")
    var selected by remember { mutableIntStateOf(2) }

    Scaffold(
        bottomBar = {
            NavigationBar {
                tabs.forEachIndexed { index, label ->
                    NavigationBarItem(
                        selected = selected == index,
                        onClick = { selected = index },
                        icon = { Text(label.take(1)) },
                        label = { Text(label) }
                    )
                }
            }
        }
    ) { innerPadding ->
        Text(
            text = "Active module: \${tabs[selected]}",
            modifier = Modifier.padding(innerPadding)
        )
    }
}
`,
  },
];

export async function downloadAndroidSpecZip(): Promise<void> {
  const zip = new JSZip();
  for (const file of ANDROID_SPEC_FILES) {
    zip.file(file.path, file.content);
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'local-chess-star-android-specs.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
