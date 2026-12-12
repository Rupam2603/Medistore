package `in`.subhone.medistore.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import coil.request.ImageRequest
import `in`.subhone.medistore.data.DeliveryTrackingSnapshot
import `in`.subhone.medistore.data.OrderModel
import `in`.subhone.medistore.ui.theme.*
import kotlin.math.*

private fun projectMercator(lat: Double, lng: Double, zoom: Int): Pair<Double, Double> {
    val sinLat = sin(Math.toRadians(lat)).coerceIn(-0.9999, 0.9999)
    val n = 2.0.pow(zoom)
    val x = ((lng + 180.0) / 360.0) * n
    val y = (0.5 - ln((1.0 + sinLat) / (1.0 - sinLat)) / (4.0 * PI)) * n
    return x to y
}

private fun unprojectMercator(tileX: Double, tileY: Double, zoom: Int): Pair<Double, Double> {
    val n = 2.0.pow(zoom)
    val lng = ((tileX / n) * 360.0 - 180.0 + 540.0) % 360.0 - 180.0
    val latRad = atan(sinh(PI * (1.0 - 2.0 * tileY / n)))
    val lat = Math.toDegrees(latRad).coerceIn(-85.0, 85.0)
    return lat to lng
}

@Composable
fun LiveDeliveryMapCard(
    order: OrderModel,
    track: DeliveryTrackingSnapshot?,
    onRefresh: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    var zoom by remember { mutableIntStateOf(14) }
    var customCenter by remember(order.id) { mutableStateOf<Pair<Double, Double>?>(null) }
    val isOutForDelivery = order.status == "OUT_FOR_DELIVERY" || order.deliveryStatus == "OUT_FOR_DELIVERY"

    LaunchedEffect(order.id) {
        if (track == null) {
            onRefresh()
        }
    }

    val riderLat = track?.riderLat ?: 22.7525
    val riderLng = track?.riderLng ?: 88.3421
    val destLat = track?.destinationLat ?: 22.7350
    val destLng = track?.destinationLng ?: 88.3450
    val riderName = track?.riderName ?: order.riderName ?: "Assigned Delivery Partner"
    val riderMobile = track?.riderMobile ?: order.riderMobile
    val vehicleLabel = listOfNotNull(
        track?.vehicleType ?: order.riderVehicle,
        track?.vehicleNumber,
    ).joinToString(" • ").ifBlank { "Express Delivery" }

    Surface(
        color = Color(0xFFF2FBF7),
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, Emerald600.copy(alpha = 0.35f)),
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text(
                        text = if (isOutForDelivery) "OUT FOR DELIVERY • LIVE MAP" else "COURIER ASSIGNED • DISPATCH HUB",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (isOutForDelivery) Emerald700 else Color(0xFF0369A1),
                    )
                    Text(
                        text = if (track != null) "~${track.etaMinutes} mins away (${track.distanceKm} km)" else "Syncing live GPS...",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        color = Slate900,
                    )
                }
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (!order.deliveryOtp.isNullOrBlank()) {
                        Surface(
                            color = Slate900,
                            shape = RoundedCornerShape(50),
                        ) {
                            Text(
                                text = "OTP ${order.deliveryOtp}",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color.White,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                            )
                        }
                    }
                    IconButton(onClick = onRefresh, modifier = Modifier.size(30.dp)) {
                        Icon(Icons.Outlined.Refresh, contentDescription = "Refresh GPS", tint = Slate700, modifier = Modifier.size(17.dp))
                    }
                }
            }

            // Embedded OpenStreetMap mini map (movable/pannable + zoomable)
            val defaultCenterLat = (riderLat + destLat) / 2.0
            val defaultCenterLng = (riderLng + destLng) / 2.0
            val centerLat = customCenter?.first ?: defaultCenterLat
            val centerLng = customCenter?.second ?: defaultCenterLng
            val latestCenterLat by rememberUpdatedState(centerLat)
            val latestCenterLng by rememberUpdatedState(centerLng)
            val latestZoom by rememberUpdatedState(zoom)
            val density = LocalDensity.current
            val tilePx = with(density) { 180.dp.toPx() }

            BoxWithConstraints(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(190.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(Color(0xFFE2E8F0))
                    .pointerInput(order.id) {
                        detectDragGestures { change, dragAmount ->
                            change.consume()
                            val (curTileX, curTileY) = projectMercator(latestCenterLat, latestCenterLng, latestZoom)
                            val nextTileX = curTileX - dragAmount.x / tilePx
                            val nextTileY = curTileY - dragAmount.y / tilePx
                            customCenter = unprojectMercator(nextTileX, nextTileY, latestZoom)
                        }
                    },
            ) {
                val widthPx = with(density) { maxWidth.toPx() }
                val heightPx = with(density) { maxHeight.toPx() }

                val (cx, cy) = projectMercator(centerLat, centerLng, zoom)
                val (rx, ry) = projectMercator(riderLat, riderLng, zoom)
                val (dx, dy) = projectMercator(destLat, destLng, zoom)

                val riderOffsetX = ((rx - cx) * tilePx + widthPx / 2f).toFloat()
                val riderOffsetY = ((ry - cy) * tilePx + heightPx / 2f).toFloat()
                val destOffsetX = ((dx - cx) * tilePx + widthPx / 2f).toFloat()
                val destOffsetY = ((dy - cy) * tilePx + heightPx / 2f).toFloat()

                val centerTileX = floor(cx).toInt()
                val centerTileY = floor(cy).toInt()
                val maxTile = 1 shl zoom

                for (txOff in -3..3) {
                    for (tyOff in -2..2) {
                        val tx = ((centerTileX + txOff) % maxTile + maxTile) % maxTile
                        val ty = centerTileY + tyOff
                        if (ty in 0 until maxTile) {
                            val leftPx = ((centerTileX + txOff - cx) * tilePx + widthPx / 2f).roundToInt()
                            val topPx = ((ty - cy) * tilePx + heightPx / 2f).roundToInt()
                            AsyncImage(
                                model = ImageRequest.Builder(context)
                                    .data("https://tile.openstreetmap.org/$zoom/$tx/$ty.png")
                                    .setHeader("User-Agent", "SubhOneMediStoreAndroid/1.2")
                                    .build(),
                                contentDescription = null,
                                contentScale = ContentScale.FillBounds,
                                modifier = Modifier
                                    .offset { IntOffset(leftPx, topPx) }
                                    .size(180.dp),
                            )
                        }
                    }
                }

                // Dashed route line
                Canvas(modifier = Modifier.fillMaxSize()) {
                    drawLine(
                        color = Color(0xFF059669),
                        start = Offset(riderOffsetX, riderOffsetY),
                        end = Offset(destOffsetX, destOffsetY),
                        strokeWidth = 6f,
                        pathEffect = PathEffect.dashPathEffect(floatArrayOf(14f, 10f), 0f),
                    )
                }

                // Destination Drop Pin
                Box(
                    modifier = Modifier
                        .offset {
                            IntOffset(
                                (destOffsetX - with(density) { 14.dp.toPx() }).roundToInt(),
                                (destOffsetY - with(density) { 28.dp.toPx() }).roundToInt(),
                            )
                        }
                        .size(28.dp)
                        .clip(CircleShape)
                        .background(Slate900),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(Icons.Outlined.Home, contentDescription = "Destination", tint = Color.White, modifier = Modifier.size(15.dp))
                }

                // Live Delivery Partner Pin
                Box(
                    modifier = Modifier
                        .offset {
                            IntOffset(
                                (riderOffsetX - with(density) { 17.dp.toPx() }).roundToInt(),
                                (riderOffsetY - with(density) { 17.dp.toPx() }).roundToInt(),
                            )
                        }
                        .size(34.dp)
                        .clip(CircleShape)
                        .background(Emerald600),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(Icons.Outlined.TwoWheeler, contentDescription = "Delivery Partner", tint = Color.White, modifier = Modifier.size(19.dp))
                }

                // Zoom & Recenter Controls
                Column(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(8.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Surface(
                        onClick = { zoom = (zoom + 1).coerceAtMost(18) },
                        color = Color.White.copy(alpha = 0.94f),
                        shape = RoundedCornerShape(8.dp),
                        modifier = Modifier.size(28.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text("+", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = Slate900)
                        }
                    }
                    Surface(
                        onClick = { zoom = (zoom - 1).coerceAtLeast(11) },
                        color = Color.White.copy(alpha = 0.94f),
                        shape = RoundedCornerShape(8.dp),
                        modifier = Modifier.size(28.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text("−", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = Slate900)
                        }
                    }
                    Surface(
                        onClick = { customCenter = null },
                        color = if (customCenter != null) Emerald50 else Color.White.copy(alpha = 0.94f),
                        shape = RoundedCornerShape(8.dp),
                        modifier = Modifier.size(28.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                Icons.Outlined.MyLocation,
                                contentDescription = "Recenter",
                                tint = if (customCenter != null) Emerald700 else Slate700,
                                modifier = Modifier.size(15.dp),
                            )
                        }
                    }
                }

                // Coordinates & Open Maps pill
                Surface(
                    onClick = {
                        val uri = Uri.parse(
                            "https://www.google.com/maps/dir/?api=1&origin=$riderLat,$riderLng&destination=$destLat,$destLng"
                        )
                        runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, uri)) }
                    },
                    color = Color.White.copy(alpha = 0.94f),
                    shape = RoundedCornerShape(50),
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .padding(8.dp),
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Icon(Icons.Outlined.NearMe, contentDescription = null, tint = Emerald700, modifier = Modifier.size(12.dp))
                        Text("Open Maps", fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = Slate900)
                    }
                }
            }

            // Delivery Partner Details + Direct Call Button
            Surface(
                color = Color.White,
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.dp, Slate200),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(riderName, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Slate900)
                        Text(
                            text = if (!riderMobile.isNullOrBlank()) "$vehicleLabel • +91 $riderMobile" else vehicleLabel,
                            fontSize = 11.sp,
                            color = Slate500,
                        )
                    }
                    if (!riderMobile.isNullOrBlank()) {
                        Button(
                            onClick = {
                                val dial = Intent(Intent.ACTION_DIAL, Uri.parse("tel:+91$riderMobile"))
                                runCatching { context.startActivity(dial) }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = Emerald600),
                            shape = RoundedCornerShape(50),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                        ) {
                            Icon(Icons.Outlined.Call, contentDescription = "Call", modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Call", fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }
        }
    }
}
