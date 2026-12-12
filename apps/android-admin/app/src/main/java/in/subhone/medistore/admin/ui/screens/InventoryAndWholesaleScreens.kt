package `in`.subhone.medistore.admin.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.subhone.medistore.admin.AdminViewModel
import `in`.subhone.medistore.admin.data.BatchItem
import `in`.subhone.medistore.admin.data.WholesaleBuyerItem
import `in`.subhone.medistore.admin.ui.theme.*
import org.json.JSONObject

@Composable
fun InventoryScreen(vm: AdminViewModel) {
    var editingBatch by remember { mutableStateOf<BatchItem?>(null) }
    var showCreateDialog by remember { mutableStateOf(false) }

    val statusOptions = listOf("", "SALEABLE", "NEAR_EXPIRY", "EXPIRED", "QUARANTINE", "DAMAGED")

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    OutlinedTextField(
                        value = vm.batchSearch,
                        onValueChange = { vm.batchSearch = it },
                        placeholder = { Text("Search product, batch, rack...", fontSize = 12.sp) },
                        leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                        singleLine = true,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.weight(1f),
                    )
                    Button(
                        onClick = { vm.loadActiveTab() },
                        colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                        shape = RoundedCornerShape(14.dp),
                    ) {
                        Text("Find", fontSize = 12.sp)
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    LazyRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        modifier = Modifier.weight(1f),
                    ) {
                        items(statusOptions) { st ->
                            FilterChip(
                                selected = vm.batchStatusFilter == st,
                                onClick = {
                                    vm.batchStatusFilter = st
                                    vm.loadActiveTab()
                                },
                                label = { Text(if (st.isBlank()) "ALL" else st.replace("_", " "), fontSize = 10.sp) },
                            )
                        }
                    }
                    if (vm.canEditInventory) {
                        FilledTonalButton(
                            onClick = { showCreateDialog = true },
                            shape = RoundedCornerShape(12.dp),
                        ) {
                            Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Add", fontSize = 12.sp)
                        }
                    }
                }
            }
        }

        items(vm.batches, key = { it.id }) { batch ->
            Surface(
                color = GlassCard,
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, Slate200),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(batch.productName, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Slate900)
                            Text(
                                text = "Batch ${batch.batchNumber} • Rack ${batch.rackLocation} • Exp ${batch.expiryDate.take(10)}",
                                fontSize = 11.sp,
                                color = Slate500,
                            )
                        }
                        Surface(
                            color = when (batch.status) {
                                "SALEABLE" -> Emerald50
                                "NEAR_EXPIRY" -> Amber50
                                else -> Red50
                            },
                            shape = RoundedCornerShape(50),
                        ) {
                            Text(
                                text = batch.status.replace("_", " "),
                                fontSize = 10.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = when (batch.status) {
                                    "SALEABLE" -> Emerald700
                                    "NEAR_EXPIRY" -> Amber700
                                    else -> Red600
                                },
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            text = "Avail: ${batch.qtyAvailable} • Rsrv: ${batch.qtyReserved} • Dmg: ${batch.qtyDamaged}",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Slate700,
                        )
                        Text(
                            text = "MRP ₹${batch.mrp.toInt()} • PTR ₹${batch.ptrRate.toInt()}",
                            fontSize = 11.sp,
                            color = Slate500,
                        )
                    }

                    if (vm.canEditInventory) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            OutlinedButton(
                                onClick = { vm.adjustBatch(batch.id, 10, "Quick stock +10 via mobile app") },
                                shape = RoundedCornerShape(10.dp),
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                            ) {
                                Text("+10", fontSize = 11.sp)
                            }
                            OutlinedButton(
                                onClick = { vm.adjustBatch(batch.id, -1, "Quick stock -1 via mobile app") },
                                enabled = batch.qtyAvailable > 0,
                                shape = RoundedCornerShape(10.dp),
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                            ) {
                                Text("-1", fontSize = 11.sp)
                            }
                            Button(
                                onClick = { editingBatch = batch },
                                colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier.weight(1f),
                            ) {
                                Text("Edit Batch", fontSize = 11.sp)
                            }
                            IconButton(onClick = { vm.deleteBatch(batch.id) }) {
                                Icon(Icons.Outlined.Delete, contentDescription = "Delete", tint = Red600)
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreateDialog) {
        BatchEditorDialog(
            batch = null,
            products = vm.inventoryProducts,
            onDismiss = { showCreateDialog = false },
            onSave = { payload ->
                vm.createBatch(payload)
                showCreateDialog = false
            },
        )
    }

    editingBatch?.let { b ->
        BatchEditorDialog(
            batch = b,
            products = vm.inventoryProducts,
            onDismiss = { editingBatch = null },
            onSave = { payload ->
                vm.updateBatch(b.id, payload)
                editingBatch = null
            },
        )
    }
}

@Composable
private fun BatchEditorDialog(
    batch: BatchItem?,
    products: List<`in`.subhone.medistore.admin.data.InventoryProductOption>,
    onDismiss: () -> Unit,
    onSave: (JSONObject) -> Unit,
) {
    var selectedProductId by remember { mutableStateOf(batch?.productId ?: products.firstOrNull()?.id ?: "") }
    var batchNumber by remember { mutableStateOf(batch?.batchNumber ?: "") }
    var expiryDate by remember { mutableStateOf(batch?.expiryDate?.take(10) ?: "2027-06-30") }
    var rackLocation by remember { mutableStateOf(batch?.rackLocation ?: "A-01") }
    var supplierName by remember { mutableStateOf(batch?.supplierName ?: "") }
    var qtyText by remember { mutableStateOf((batch?.qtyAvailable ?: 50).toString()) }
    var mrpText by remember {
        mutableStateOf((batch?.mrp ?: products.firstOrNull()?.mrp ?: 100.0).toString())
    }
    var ptrText by remember {
        mutableStateOf((batch?.ptrRate ?: products.firstOrNull()?.ptrRate ?: 70.0).toString())
    }
    var purchaseText by remember {
        mutableStateOf((batch?.purchaseRate ?: products.firstOrNull()?.purchaseRate ?: 60.0).toString())
    }
    var status by remember { mutableStateOf(batch?.status ?: "SALEABLE") }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Color.White,
        title = {
            Text(
                text = if (batch == null) "Receive New FEFO Batch" else "Edit Batch ${batch.batchNumber}",
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
            )
        },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                if (batch == null && products.isNotEmpty()) {
                    Text("Product: ${products.find { it.id == selectedProductId }?.name ?: "Select"}", fontSize = 12.sp, fontWeight = FontWeight.Medium)
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(products) { p ->
                            FilterChip(
                                selected = selectedProductId == p.id,
                                onClick = {
                                    selectedProductId = p.id
                                    mrpText = p.mrp.toString()
                                    ptrText = p.ptrRate.toString()
                                    purchaseText = p.purchaseRate.toString()
                                },
                                label = { Text(p.name, fontSize = 10.sp) },
                            )
                        }
                    }
                }
                OutlinedTextField(
                    value = batchNumber,
                    onValueChange = { batchNumber = it },
                    label = { Text("Batch Number", fontSize = 11.sp) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = expiryDate,
                    onValueChange = { expiryDate = it },
                    label = { Text("Expiry (YYYY-MM-DD)", fontSize = 11.sp) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = qtyText,
                        onValueChange = { qtyText = it },
                        label = { Text(if (batch == null) "Qty Received" else "Qty Avail", fontSize = 11.sp) },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                    OutlinedTextField(
                        value = rackLocation,
                        onValueChange = { rackLocation = it },
                        label = { Text("Rack", fontSize = 11.sp) },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = mrpText,
                        onValueChange = { mrpText = it },
                        label = { Text("MRP", fontSize = 11.sp) },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                    OutlinedTextField(
                        value = ptrText,
                        onValueChange = { ptrText = it },
                        label = { Text("PTR", fontSize = 11.sp) },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                    OutlinedTextField(
                        value = purchaseText,
                        onValueChange = { purchaseText = it },
                        label = { Text("Buy", fontSize = 11.sp) },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                }
                OutlinedTextField(
                    value = supplierName,
                    onValueChange = { supplierName = it },
                    label = { Text("Supplier", fontSize = 11.sp) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(listOf("SALEABLE", "NEAR_EXPIRY", "EXPIRED", "QUARANTINE", "DAMAGED")) { st ->
                        FilterChip(
                            selected = status == st,
                            onClick = { status = st },
                            label = { Text(st.replace("_", " "), fontSize = 10.sp) },
                        )
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val qty = qtyText.toIntOrNull() ?: 0
                    val mrp = mrpText.toDoubleOrNull() ?: 1.0
                    val ptr = ptrText.toDoubleOrNull() ?: 1.0
                    val buy = purchaseText.toDoubleOrNull() ?: 1.0
                    val body = JSONObject()
                        .put("batchNumber", batchNumber.trim())
                        .put("expiryDate", expiryDate.trim())
                        .put("rackLocation", rackLocation.trim().ifBlank { "A-01" })
                        .put("supplierName", supplierName.trim())
                        .put("mrp", mrp)
                        .put("ptrRate", ptr)
                        .put("purchaseRate", buy)
                        .put("status", status)
                    if (batch == null) {
                        body.put("productId", selectedProductId).put("qtyReceived", qty.coerceAtLeast(1))
                    } else {
                        body.put("qtyAvailable", qty.coerceAtLeast(0))
                    }
                    onSave(body)
                },
                colors = ButtonDefaults.buttonColors(containerColor = Slate900),
            ) {
                Text("Save Batch")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
fun WholesaleScreen(vm: AdminViewModel) {
    var reviewTarget by remember { mutableStateOf<WholesaleBuyerItem?>(null) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (vm.wholesaleBuyers.isEmpty()) {
            item {
                Box(
                    modifier = Modifier.fillMaxWidth().padding(32.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text("No wholesale KYC profiles found.", fontSize = 13.sp, color = Slate500)
                }
            }
        } else {
            items(vm.wholesaleBuyers, key = { it.id }) { wb ->
                Surface(
                    color = GlassCard,
                    shape = RoundedCornerShape(20.dp),
                    border = BorderStroke(1.dp, Slate200),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(wb.businessName, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Slate900)
                                Text("${wb.ownerName} • ${wb.customerCategory}", fontSize = 11.sp, color = Slate500)
                            }
                            Surface(
                                color = when (wb.kycStatus) {
                                    "APPROVED" -> Emerald50
                                    "REJECTED", "SUSPENDED" -> Red50
                                    else -> Amber50
                                },
                                shape = RoundedCornerShape(50),
                            ) {
                                Text(
                                    text = wb.kycStatus,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = when (wb.kycStatus) {
                                        "APPROVED" -> Emerald700
                                        "REJECTED", "SUSPENDED" -> Red600
                                        else -> Amber700
                                    },
                                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp),
                                )
                            }
                        }

                        Text("GSTIN: ${wb.gstin} • DL: ${wb.drugLicenceNumber}", fontSize = 11.sp, color = Slate700)
                        Text("${wb.businessAddress} (${wb.deliveryArea} - ${wb.pinCode})", fontSize = 11.sp, color = Slate500)
                        Text(
                            text = "Credit Limit: ₹${wb.creditLimit.toInt()} (${wb.creditDays}d) • Outstanding: ₹${wb.outstandingBalance.toInt()}",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Medium,
                            color = Slate700,
                        )

                        if (vm.canBilling) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(
                                    onClick = { reviewTarget = wb },
                                    colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.weight(1f),
                                ) {
                                    Text("Review / Credit Settings", fontSize = 12.sp)
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    reviewTarget?.let { wb ->
        var creditLimit by remember { mutableStateOf((if (wb.creditLimit > 0) wb.creditLimit else 150000.0).toInt().toString()) }
        var creditDays by remember { mutableStateOf((if (wb.creditDays > 0) wb.creditDays else 30).toString()) }

        AlertDialog(
            onDismissRequest = { reviewTarget = null },
            containerColor = Color.White,
            title = { Text("KYC Review — ${wb.businessName}", fontSize = 16.sp, fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = creditLimit,
                        onValueChange = { creditLimit = it },
                        label = { Text("Approved Credit Limit (₹)", fontSize = 11.sp) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = creditDays,
                        onValueChange = { creditDays = it },
                        label = { Text("Credit Days", fontSize = 11.sp) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        vm.reviewWholesale(
                            wb.id,
                            "APPROVED",
                            creditLimit.toDoubleOrNull() ?: 150000.0,
                            creditDays.toIntOrNull() ?: 30,
                        )
                        reviewTarget = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Emerald600),
                ) {
                    Text("Approve")
                }
            },
            dismissButton = {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    TextButton(
                        onClick = {
                            vm.reviewWholesale(wb.id, "REJECTED", 0.0, 0)
                            reviewTarget = null
                        },
                    ) {
                        Text("Reject", color = Red600)
                    }
                    TextButton(onClick = { reviewTarget = null }) { Text("Cancel") }
                }
            },
        )
    }
}
