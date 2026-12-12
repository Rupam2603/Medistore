package `in`.subhone.medistore.admin.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.subhone.medistore.admin.AdminViewModel
import `in`.subhone.medistore.admin.data.OpsTab
import `in`.subhone.medistore.admin.ui.theme.*
import java.util.Locale

@Composable
fun OverviewScreen(vm: AdminViewModel) {
    val k = vm.kpis
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (k == null) {
            item {
                Box(
                    modifier = Modifier.fillMaxWidth().padding(40.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = if (vm.busy) "Loading operations KPIs..." else "Tap refresh to sync KPIs",
                        fontSize = 13.sp,
                        color = Slate500,
                    )
                }
            }
        } else {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        KpiTile(
                            title = "Today's Sales",
                            value = "₹${String.format(Locale.US, "%.0f", k.todaySalesValue)}",
                            sub = "Retail ₹${k.retailSales.toInt()} • B2B ₹${k.wholesaleSales.toInt()}",
                            accent = Emerald700,
                            modifier = Modifier.weight(1f),
                        )
                        KpiTile(
                            title = "Today's Orders",
                            value = "${k.todayOrdersCount}",
                            sub = "${k.deliveredOrders} delivered total",
                            accent = Slate900,
                            modifier = Modifier.weight(1f),
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        KpiTile(
                            title = "Pending Rx Queue",
                            value = "${k.pendingPrescriptions}",
                            sub = "Awaiting pharmacist review",
                            accent = if (k.pendingPrescriptions > 0) Amber700 else Emerald700,
                            modifier = Modifier.weight(1f),
                        )
                        KpiTile(
                            title = "Dispatch Pipeline",
                            value = "${k.awaitingPacking} / ${k.outForDelivery}",
                            sub = "Packing / Out for delivery",
                            accent = Indigo600,
                            modifier = Modifier.weight(1f),
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        KpiTile(
                            title = "FEFO Stock Alerts",
                            value = "${k.nearExpiryBatches} / ${k.expiredBatches}",
                            sub = "Near-expiry / Expired batches",
                            accent = if (k.expiredBatches > 0) Red600 else Amber700,
                            modifier = Modifier.weight(1f),
                        )
                        KpiTile(
                            title = "B2B Receivables",
                            value = "₹${String.format(Locale.US, "%.0f", k.outstandingReceivables)}",
                            sub = "Approved wholesale credit",
                            accent = Slate700,
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
            }

            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Recent Orders", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Slate900)
                    if (OpsTab.ORDERS in vm.visibleTabs) {
                        TextButton(onClick = { vm.selectTab(OpsTab.ORDERS) }) {
                            Text("Open Queue", fontSize = 12.sp)
                        }
                    }
                }
            }

            items(vm.recentOrders, key = { it.id }) { o ->
                Surface(
                    color = GlassCard,
                    shape = RoundedCornerShape(18.dp),
                    border = BorderStroke(1.dp, Slate200),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(o.orderNumber, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Slate900)
                            Text(
                                text = "${o.customerName ?: "Customer"} • ${o.storefront}",
                                fontSize = 11.sp,
                                color = Slate500,
                            )
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text("₹${o.grandTotal.toInt()}", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Slate900)
                            Text(
                                text = o.status.replace("_", " "),
                                fontSize = 10.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = Indigo600,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun KpiTile(
    title: String,
    value: String,
    sub: String,
    accent: Color,
    modifier: Modifier = Modifier,
) {
    Surface(
        color = GlassCard,
        shape = RoundedCornerShape(20.dp),
        border = BorderStroke(1.dp, Slate200),
        modifier = modifier,
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(title, fontSize = 11.sp, fontWeight = FontWeight.Medium, color = Slate500)
            Text(value, fontSize = 20.sp, fontWeight = FontWeight.Bold, color = accent)
            Text(sub, fontSize = 10.sp, color = Slate500)
        }
    }
}
