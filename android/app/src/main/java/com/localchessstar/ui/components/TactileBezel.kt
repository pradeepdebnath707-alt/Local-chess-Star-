package com.localchessstar.ui.components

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
