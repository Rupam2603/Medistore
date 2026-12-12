package `in`.subhone.medistore.admin.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import `in`.subhone.medistore.admin.AdminViewModel
import `in`.subhone.medistore.admin.data.AdminOrder
import `in`.subhone.medistore.admin.data.PrescriptionItem
import `in`.subhone.medistore.admin.ui.theme.*

@Composable
fun OrdersScreen(vm: AdminViewModel) {
    var assignTarget by remember { mutableStateOf<AdminOrder?>(null) }
    var deliverTarget by remember { mutableStateOf<AdminOrder?>(null) }

    val filters = listOf("ALL", "CONFIRMED", "PACKED", "DISPATCHED", "OUT_FOR_DELIVERY", "DELIVERED")
    val filtered = remember(vm.orders.size, vm.orderStatusFilter, vm.orders.toList()) {
        if (vm.orderStatusFilter == "ALL") vm.orders.toList()
        else vm.orders.filter { it.status == vm.orderStatusFilter }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                items(filters) { f ->
                    val selected = vm.orderStatusFilter == f
                    FilterChip(
                        selected = selected,
                        onClick = { vm.orderStatusFilter = f },
                        label = { Text(f.replace("_", " "), fontSize = 11.sp) },
                    )
                }
            }
        }

        if (filtered.isEmpty()) {
            item {
                Box(
                    modifier = Modifier.fillMaxWidth().padding(32.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text("No orders match this status filter.", fontSize = 13.sp, color = Slate500)
                }
            }
        } else {
            items(filtered, key = { it.id }) { order ->
                Surface(
                    color = GlassCard,
                    shape = RoundedCornerShape(20.dp),
                    border = BorderStroke(1.dp, Slate200),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(order.orderNumber, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Slate900)
                                Text(
                                    text = "${order.customerName ?: "Guest"} • ${order.customerMobile ?: ""} • ${order.storefront}",
                                    fontSize = 11.sp,
                                    color = Slate500,
                                )
                            }
                            Surface(
                                color = Indigo50,
                                shape = RoundedCornerShape(50),
                            ) {
                                Text(
                                    text = order.status.replace("_", " "),
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = Indigo600,
                                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp),
                                )
                            }
                        }

                        if (order.deliveryAddressSummary.isNotBlank()) {
                            Text(
                                text = "Deliver to: ${order.deliveryAddressSummary}",
                                fontSize = 11.sp,
                                color = Slate700,
                            )
                        }

                        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            order.items.forEach { item ->
                                Text(
                                    text = "• ${item.quantity}x ${item.productName} ${item.batchNumber?.let { "[Batch $it • Rack ${item.rackLocation ?: "-"}]" } ?: ""}",
                                    fontSize = 11.sp,
                                    color = Slate700,
                                )
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = "₹${order.grandTotal.toInt()} • ${order.paymentMethod} (${order.paymentStatus})",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = Slate900,
                            )
                            if (order.invoiceNumber != null) {
                                Text(order.invoiceNumber, fontSize = 11.sp, color = Emerald700, fontWeight = FontWeight.Medium)
                            }
                        }

                        if (order.prescriptionStatus != "NOT_REQUIRED") {
                            Text(
                                text = "Rx Status: ${order.prescriptionStatus.replace("_", " ")}",
                                fontSize = 11.sp,
                                color = if (order.prescriptionStatus == "APPROVED") Emerald700 else Amber700,
                                fontWeight = FontWeight.Medium,
                            )
                        }

                        // Role-aware action buttons
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            if (vm.canPackOrAssign && order.status in listOf("CONFIRMED", "PICKING")) {
                                Button(
                                    onClick = { vm.packOrder(order.id) },
                                    colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.weight(1f),
                                ) {
                                    Text("Pack FEFO", fontSize = 11.sp)
                                }
                            }
                            if (vm.canPackOrAssign && order.status in listOf("PACKED", "READY_FOR_DISPATCH") && vm.riders.isNotEmpty()) {
                                Button(
                                    onClick = { assignTarget = order },
                                    colors = ButtonDefaults.buttonColors(containerColor = Indigo600),
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.weight(1f),
                                ) {
                                    Text("Assign Rider", fontSize = 11.sp)
                                }
                            }
                            if (vm.canBilling && order.invoiceNumber == null) {
                                OutlinedButton(
                                    onClick = { vm.generateInvoice(order.id) },
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.weight(1f),
                                ) {
                                    Text("GST Bill", fontSize = 11.sp)
                                }
                            }
                        }

                        if (vm.canDeliver && order.status in listOf("DISPATCHED", "OUT_FOR_DELIVERY")) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                if (order.deliveryStatus != "OUT_FOR_DELIVERY") {
                                    OutlinedButton(
                                        onClick = { vm.updateDeliveryStatus(order.id, "OUT_FOR_DELIVERY", null, false) },
                                        shape = RoundedCornerShape(12.dp),
                                        modifier = Modifier.weight(1f),
                                    ) {
                                        Text("Start Delivery", fontSize = 11.sp)
                                    }
                                } else {
                                    OutlinedButton(
                                        onClick = { vm.pingRiderGps(order.id) },
                                        shape = RoundedCornerShape(12.dp),
                                        modifier = Modifier.weight(1f),
                                    ) {
                                        Text("Share GPS", fontSize = 11.sp)
                                    }
                                }
                                Button(
                                    onClick = { deliverTarget = order },
                                    colors = ButtonDefaults.buttonColors(containerColor = Emerald600),
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.weight(1f),
                                ) {
                                    Text("Mark Delivered", fontSize = 11.sp)
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    assignTarget?.let { order ->
        AlertDialog(
            onDismissRequest = { assignTarget = null },
            containerColor = Color.White,
            title = { Text("Assign Rider — ${order.orderNumber}", fontSize = 16.sp, fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    vm.riders.forEach { rider ->
                        Surface(
                            onClick = {
                                vm.assignRider(order.id, rider.id)
                                assignTarget = null
                            },
                            color = Slate100,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(modifier = Modifier.padding(12.dp)) {
                                Text(rider.name, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = Slate900)
                                Text(
                                    text = "${rider.mobile} • ${rider.vehicleType ?: "Rider"} ${rider.vehicleNumber ?: ""} • ${rider.assignedZones ?: "All Zones"}",
                                    fontSize = 11.sp,
                                    color = Slate500,
                                )
                            }
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { assignTarget = null }) { Text("Close") } },
        )
    }

    deliverTarget?.let { order ->
        var otp by remember { mutableStateOf("") }
        var cashCollected by remember { mutableStateOf(order.paymentMethod == "COD") }
        AlertDialog(
            onDismissRequest = { deliverTarget = null },
            containerColor = Color.White,
            title = { Text("Complete Delivery", fontSize = 16.sp, fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = "Order ${order.orderNumber}${order.deliveryOtp?.let { " (Expected OTP: $it)" } ?: ""}",
                        fontSize = 12.sp,
                        color = Slate700,
                    )
                    OutlinedTextField(
                        value = otp,
                        onValueChange = { otp = it },
                        label = { Text("Customer Delivery OTP", fontSize = 12.sp) },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = cashCollected, onCheckedChange = { cashCollected = it })
                        Text("COD / Cash Collected", fontSize = 12.sp, color = Slate700)
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        vm.updateDeliveryStatus(order.id, "DELIVERED", otp, cashCollected)
                        deliverTarget = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Emerald600),
                ) {
                    Text("Confirm Delivered")
                }
            },
            dismissButton = { TextButton(onClick = { deliverTarget = null }) { Text("Cancel") } },
        )
    }
}

@Composable
fun PrescriptionsScreen(vm: AdminViewModel) {
    var reviewTarget by remember { mutableStateOf<Pair<PrescriptionItem, String>?>(null) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (vm.prescriptions.isEmpty()) {
            item {
                Box(
                    modifier = Modifier.fillMaxWidth().padding(32.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text("No prescriptions in queue.", fontSize = 13.sp, color = Slate500)
                }
            }
        } else {
            items(vm.prescriptions, key = { it.id }) { rx ->
                Surface(
                    color = GlassCard,
                    shape = RoundedCornerShape(20.dp),
                    border = BorderStroke(1.dp, Slate200),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(rx.patientName ?: "Patient", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Slate900)
                                Text(
                                    text = "${rx.patientMobile ?: ""} • ${rx.orderNumber ?: "Standalone Rx"}",
                                    fontSize = 11.sp,
                                    color = Slate500,
                                )
                            }
                            Surface(
                                color = if (rx.status == "APPROVED") Emerald50 else Amber50,
                                shape = RoundedCornerShape(50),
                            ) {
                                Text(
                                    text = rx.status.replace("_", " "),
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (rx.status == "APPROVED") Emerald700 else Amber700,
                                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp),
                                )
                            }
                        }

                        if (rx.doctorName != null || rx.diagnosis != null) {
                            Text(
                                text = "Dr. ${rx.doctorName ?: "Unknown"} ${rx.doctorRegNo?.let { "($it)" } ?: ""} • ${rx.diagnosis ?: ""}",
                                fontSize = 11.sp,
                                color = Slate700,
                            )
                        }

                        if (rx.itemSummaries.isNotEmpty()) {
                            Text(
                                text = "Items: ${rx.itemSummaries.joinToString(", ")}",
                                fontSize = 11.sp,
                                color = Slate700,
                            )
                        }

                        if (rx.fileUrl.isNotBlank() && rx.fileType == "IMAGE") {
                            AsyncImage(
                                model = rx.fileUrl,
                                contentDescription = "Prescription",
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(140.dp)
                                    .clip(RoundedCornerShape(14.dp)),
                            )
                        }

                        if (!rx.remarks.isNullOrBlank()) {
                            Text("Remarks: ${rx.remarks}", fontSize = 11.sp, color = Slate500)
                        }

                        if (rx.status in listOf("UPLOADED", "UNDER_REVIEW")) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(
                                    onClick = { reviewTarget = rx to "APPROVED" },
                                    colors = ButtonDefaults.buttonColors(containerColor = Emerald600),
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.weight(1f),
                                ) {
                                    Text("Approve Rx", fontSize = 12.sp)
                                }
                                OutlinedButton(
                                    onClick = { reviewTarget = rx to "REJECTED" },
                                    shape = RoundedCornerShape(12.dp),
                                    border = BorderStroke(1.dp, Red600.copy(alpha = 0.5f)),
                                    modifier = Modifier.weight(1f),
                                ) {
                                    Text("Reject", fontSize = 12.sp, color = Red600)
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    reviewTarget?.let { (rx, targetStatus) ->
        var remarks by remember {
            mutableStateOf(
                if (targetStatus == "APPROVED") "Verified by registered pharmacist"
                else "Unclear or invalid prescription"
            )
        }
        AlertDialog(
            onDismissRequest = { reviewTarget = null },
            containerColor = Color.White,
            title = { Text("$targetStatus Prescription", fontSize = 16.sp, fontWeight = FontWeight.Bold) },
            text = {
                OutlinedTextField(
                    value = remarks,
                    onValueChange = { remarks = it },
                    label = { Text("Pharmacist Remarks", fontSize = 12.sp) },
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        vm.verifyPrescription(rx.id, targetStatus, remarks)
                        reviewTarget = null
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (targetStatus == "APPROVED") Emerald600 else Red600,
                    ),
                ) {
                    Text("Submit")
                }
            },
            dismissButton = { TextButton(onClick = { reviewTarget = null }) { Text("Cancel") } },
        )
    }
}
