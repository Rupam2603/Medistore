package `in`.subhone.medistore.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.subhone.medistore.MainViewModel
import `in`.subhone.medistore.formatMoney
import `in`.subhone.medistore.ui.theme.*

@Composable
fun CartScreen(
    vm: MainViewModel,
    onRequestLocationPermission: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val cart = vm.activeCart
    if (cart == null || cart.items.isEmpty()) {
        Box(modifier = modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Outlined.ShoppingBag, contentDescription = null, modifier = Modifier.size(44.dp), tint = Slate500)
                Text("Your cart is currently empty", fontSize = 14.sp, color = Slate500)
            }
        }
        return
    }

    val rxPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri ->
        if (uri != null) {
            val fileLabel = uri.lastPathSegment?.substringAfterLast('/') ?: "prescription.jpg"
            vm.rxFileName = fileLabel
            vm.rxFileUrl = "uploaded://$fileLabel"
        }
    }

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        // Free Delivery Progress Bar
        item {
            val sub = cart.summary.subtotal
            val unlocked = sub > 149.0
            val progress = (sub / 150.0).toFloat().coerceIn(0f, 1f)
            val remaining = kotlin.math.max(0, kotlin.math.ceil(150.0 - sub).toInt())
            Surface(
                color = Emerald50,
                shape = RoundedCornerShape(18.dp),
                border = BorderStroke(1.dp, Emerald600.copy(alpha = 0.25f)),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(
                            text = if (unlocked) "✓ Unlocked FREE same-day delivery!" else "Add ₹$remaining more for FREE delivery",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Emerald700,
                        )
                        Text(
                            text = if (unlocked) "FREE" else "${(progress * 100).toInt()}%",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = Emerald700,
                        )
                    }
                    LinearProgressIndicator(
                        progress = { progress },
                        color = Emerald600,
                        trackColor = Emerald600.copy(alpha = 0.2f),
                        modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(50)),
                    )
                }
            }
        }

        items(cart.items, key = { it.productId }) { item ->
            Surface(
                color = GlassCard,
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, Slate200),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(item.name, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = Slate900)
                        Text(
                            text = "₹${formatMoney(item.unitRate)} × ${item.quantity} · GST ${item.gstRate.toInt()}% (₹${formatMoney(item.taxAmount)})",
                            fontSize = 12.sp,
                            color = Slate500,
                        )
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        IconButton(onClick = { vm.updateCartQty(item.productId, item.quantity - 1) }) {
                            Icon(Icons.Outlined.RemoveCircleOutline, contentDescription = "Decrease")
                        }
                        Text("${item.quantity}", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                        IconButton(onClick = { vm.updateCartQty(item.productId, item.quantity + 1) }) {
                            Icon(Icons.Outlined.AddCircleOutline, contentDescription = "Increase")
                        }
                    }
                }
            }
        }

        // Promo code
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = vm.couponCode,
                    onValueChange = { vm.couponCode = it },
                    placeholder = { Text("Promo code (e.g. SUBH10)", fontSize = 13.sp) },
                    singleLine = true,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.weight(1f),
                )
                Button(
                    onClick = { vm.applyCoupon() },
                    shape = RoundedCornerShape(16.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                ) {
                    Text("Apply", fontSize = 13.sp)
                }
            }
        }

        // Prescription Upload (Schedule H / H1)
        if (cart.summary.prescriptionRequired) {
            item {
                Surface(
                    color = Color(0xFFFFFBEB),
                    shape = RoundedCornerShape(22.dp),
                    border = BorderStroke(1.dp, Color(0xFFFCD34D)),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "Prescription Verification Required",
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 13.sp,
                            color = Color(0xFF92400E),
                        )
                        OutlinedTextField(
                            value = vm.rxDoctor,
                            onValueChange = { vm.rxDoctor = it },
                            placeholder = { Text("Prescribing Doctor Name (e.g. Dr. Ananya Sen)", fontSize = 12.sp) },
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth(),
                        )
                        OutlinedButton(
                            onClick = { rxPickerLauncher.launch("image/*") },
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(1.dp, Color(0xFFF59E0B)),
                            colors = ButtonDefaults.outlinedButtonColors(containerColor = Color.White),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Icon(Icons.Outlined.UploadFile, contentDescription = null, modifier = Modifier.size(16.dp), tint = Color(0xFF92400E))
                            Spacer(Modifier.width(6.dp))
                            Text(
                                text = vm.rxFileName.ifBlank { "Choose Prescription Photo / Document" },
                                fontSize = 12.sp,
                                color = Color(0xFF92400E),
                            )
                        }
                        Button(
                            onClick = { vm.attachPrescription() },
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFB45309)),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(
                                text = if (vm.rxId != null) "✓ Prescription Attached" else "Attach Prescription",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                    }
                }
            }
        }

        // Delivery Details + GPS
        item {
            Surface(
                color = GlassCard,
                shape = RoundedCornerShape(22.dp),
                border = BorderStroke(1.dp, Slate200),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Delivery Details", fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = Slate900)
                        OutlinedButton(
                            onClick = onRequestLocationPermission,
                            enabled = !vm.detectingGps,
                            shape = RoundedCornerShape(12.dp),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                        ) {
                            Icon(Icons.Outlined.MyLocation, contentDescription = null, modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(4.dp))
                            Text(if (vm.detectingGps) "Detecting..." else "Use GPS", fontSize = 11.sp)
                        }
                    }

                    OutlinedTextField(
                        value = vm.addressLine,
                        onValueChange = { vm.addressLine = it },
                        label = { Text("Street Address", fontSize = 12.sp) },
                        singleLine = true,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = vm.city,
                            onValueChange = { vm.city = it },
                            label = { Text("City", fontSize = 12.sp) },
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.weight(1f),
                        )
                        OutlinedTextField(
                            value = vm.pinCode,
                            onValueChange = { vm.pinCode = it },
                            label = { Text("PIN Code", fontSize = 12.sp) },
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.weight(1f),
                        )
                        Button(
                            onClick = { vm.verifyPin(closeOnSuccess = false) },
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 12.dp),
                        ) {
                            Text("Verify", fontSize = 11.sp)
                        }
                    }
                    if (vm.pinStatus.isNotBlank()) {
                        Text(
                            text = vm.pinStatus,
                            fontSize = 11.sp,
                            color = if (vm.pinServiceable == true) Emerald700 else Color(0xFFDC2626),
                        )
                    }
                    val methods = if (vm.currentStorefront == "WHOLESALE") {
                        listOf("CREDIT_ACCOUNT", "NEFT", "UPI")
                    } else {
                        listOf("UPI", "CARD", "COD")
                    }
                    LaunchedEffect(vm.currentStorefront) {
                        if (vm.paymentMethod !in methods) {
                            vm.paymentMethod = methods.first()
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        methods.forEach { method ->
                            FilterChip(
                                selected = vm.paymentMethod == method,
                                onClick = { vm.paymentMethod = method },
                                label = { Text(method.replace("_", " "), fontSize = 11.sp) },
                            )
                        }
                    }
                }
            }
        }

        // GST Summary + Slab Breakdown
        item {
            Surface(
                color = GlassCard,
                shape = RoundedCornerShape(22.dp),
                border = BorderStroke(1.dp, Slate200),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    SummaryRow("Subtotal", "₹${formatMoney(cart.summary.subtotal)}")
                    SummaryRow("Discount", "-₹${formatMoney(cart.summary.discountTotal)}", Emerald700)
                    SummaryRow("GST (Total)", "₹${formatMoney(cart.summary.taxTotal)}", Slate900, bold = true)
                    if (cart.summary.gstBreakdown.isNotEmpty()) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(Color(0xFFF8FAFC), RoundedCornerShape(12.dp))
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            cart.summary.gstBreakdown.forEach { slab ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Text(
                                        text = "GST ${slab.gstRate.toInt()}% (on ₹${formatMoney(slab.taxableAmount)})",
                                        fontSize = 11.sp,
                                        color = Slate500,
                                    )
                                    Text(
                                        text = "₹${formatMoney(slab.taxAmount)}",
                                        fontSize = 11.sp,
                                        color = Slate700,
                                    )
                                }
                            }
                        }
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("Delivery (Free above ₹149)", fontSize = 13.sp, color = Slate500)
                        if (cart.summary.deliveryCharge == 0.0) {
                            Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                                Text("₹30.00", fontSize = 12.sp, color = Slate500, textDecoration = TextDecoration.LineThrough)
                                Text("FREE", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Emerald700)
                            }
                        } else {
                            Text("₹${formatMoney(cart.summary.deliveryCharge)}", fontSize = 13.sp, color = Slate500, fontWeight = FontWeight.Medium)
                        }
                    }
                    HorizontalDivider(modifier = Modifier.padding(vertical = 4.dp), color = Slate200)
                    SummaryRow(
                        "Order Total",
                        "₹${formatMoney(cart.summary.grandTotal)}",
                        Slate900,
                        bold = true,
                        fontSize = 16,
                    )

                    Spacer(Modifier.height(6.dp))
                    Button(
                        onClick = { vm.placeOrder() },
                        enabled = !vm.isLoading,
                        shape = RoundedCornerShape(16.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                        modifier = Modifier.fillMaxWidth().height(48.dp),
                    ) {
                        Text(
                            text = if (vm.user != null) "Confirm & Place Order" else "Sign In to Place Order",
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 14.sp,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun SummaryRow(
    label: String,
    value: String,
    color: Color = Slate500,
    bold: Boolean = false,
    fontSize: Int = 13,
) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, fontSize = fontSize.sp, color = color, fontWeight = if (bold) FontWeight.SemiBold else FontWeight.Normal)
        Text(value, fontSize = fontSize.sp, color = color, fontWeight = if (bold) FontWeight.Bold else FontWeight.Medium)
    }
}

@Composable
fun OrdersScreen(vm: MainViewModel, modifier: Modifier = Modifier) {
    LaunchedEffect(vm.user?.id, vm.orders.size) {
        if (vm.user != null) {
            vm.refreshActiveTracking()
            while (true) {
                kotlinx.coroutines.delay(6_000)
                vm.refreshActiveTracking()
            }
        }
    }

    if (vm.user == null) {
        Box(modifier = modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Sign in to view your orders", fontSize = 14.sp, color = Slate500)
                Button(
                    onClick = { vm.authDialogOpen = true },
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                ) {
                    Text("Sign In / Register")
                }
            }
        }
        return
    }

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (vm.orders.isEmpty()) {
            item {
                Box(modifier = Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                    Text("No orders placed yet.", fontSize = 14.sp, color = Slate500)
                }
            }
        }
        items(vm.orders, key = { it.id }) { order ->
            Surface(
                color = GlassCard,
                shape = RoundedCornerShape(22.dp),
                border = BorderStroke(1.dp, Slate200),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(order.orderNumber, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = Slate900)
                        Text("₹${formatMoney(order.grandTotal)}", fontWeight = FontWeight.Bold, fontSize = 14.sp, color = Slate900)
                    }
                    Text(
                        text = "${order.status.replace("_", " ")} • ${order.deliveryStatus.replace("_", " ")} • ${order.paymentMethod}",
                        fontSize = 12.sp,
                        color = Emerald700,
                    )
                    if (order.status != "CANCELLED") {
                        val stepIndex = when (order.status) {
                            "DELIVERED" -> 3
                            "DISPATCHED", "OUT_FOR_DELIVERY" -> 2
                            "PACKED" -> 1
                            else -> 0
                        }
                        val labels = listOf("Confirmed", "Packed", "Dispatched", "Delivered")
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            labels.forEachIndexed { idx, step ->
                                val reached = idx <= stepIndex
                                Surface(
                                    color = if (reached) Emerald50 else Color(0xFFF1F5F9),
                                    shape = RoundedCornerShape(8.dp),
                                ) {
                                    Text(
                                        text = if (reached) "✓ $step" else step,
                                        fontSize = 9.sp,
                                        fontWeight = if (reached) FontWeight.Bold else FontWeight.Normal,
                                        color = if (reached) Emerald700 else Slate500,
                                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 3.dp),
                                    )
                                }
                            }
                        }
                    }
                    if (!order.deliveryOtp.isNullOrBlank()) {
                        Text("Delivery OTP: ${order.deliveryOtp}", fontSize = 12.sp, color = Slate700, fontWeight = FontWeight.Medium)
                    }
                    if (order.status == "OUT_FOR_DELIVERY" || order.deliveryStatus == "OUT_FOR_DELIVERY") {
                        LiveDeliveryMapCard(
                            order = order,
                            track = vm.activeTracking[order.id],
                            onRefresh = { vm.refreshActiveTracking(order.id) },
                        )
                    } else if (order.status == "DISPATCHED" || !order.riderName.isNullOrBlank()) {
                        var showAssignedMap by remember(order.id) { mutableStateOf(false) }
                        Surface(
                            color = Color(0xFFF0F9FF),
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(1.dp, Color(0xFF0284C7).copy(alpha = 0.25f)),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = order.riderName ?: "Delivery Partner Assigned",
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Slate900,
                                    )
                                    Text(
                                        text = order.riderMobile?.let { "+91 $it • Dispatched" } ?: "Dispatched from hub",
                                        fontSize = 11.sp,
                                        color = Color(0xFF0369A1),
                                    )
                                }
                                TextButton(onClick = { showAssignedMap = !showAssignedMap }) {
                                    Text(if (showAssignedMap) "Hide Map" else "Track Location", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                        if (showAssignedMap) {
                            LiveDeliveryMapCard(
                                order = order,
                                track = vm.activeTracking[order.id],
                                onRefresh = { vm.refreshActiveTracking(order.id) },
                            )
                        }
                    } else if (order.status !in listOf("DELIVERED", "CANCELLED")) {
                        Text(
                            text = "Live delivery partner tracking unlocks once courier is dispatched.",
                            fontSize = 11.sp,
                            color = Slate500,
                        )
                    }
                    order.items.forEach { item ->
                        Text(
                            text = "• ${item.productName} × ${item.quantity} (GST ${item.gstRate.toInt()}%)",
                            fontSize = 11.sp,
                            color = Slate500,
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (order.hasInvoice || order.status in listOf("PACKED", "DISPATCHED", "OUT_FOR_DELIVERY", "DELIVERED")) {
                            OutlinedButton(
                                onClick = { vm.loadInvoice(order.id) },
                                shape = RoundedCornerShape(12.dp),
                            ) {
                                Text("View Invoice", fontSize = 12.sp)
                            }
                        }
                        if (order.status in listOf("CONFIRMED", "PRESCRIPTION_PENDING", "PRESCRIPTION_APPROVED", "PACKED")) {
                            OutlinedButton(
                                onClick = { vm.cancelOrder(order.id) },
                                shape = RoundedCornerShape(12.dp),
                                border = BorderStroke(1.dp, Color(0xFFFCA5A5)),
                                colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFFDC2626)),
                            ) {
                                Text("Cancel Order", fontSize = 12.sp)
                            }
                        }
                    }
                }
            }
        }
    }

    val inv = vm.selectedInvoice
    if (inv != null) {
        AlertDialog(
            onDismissRequest = { vm.selectedInvoice = null },
            containerColor = Color.White,
            shape = RoundedCornerShape(24.dp),
            title = { Text("GST Tax Invoice", fontWeight = FontWeight.SemiBold, fontSize = 17.sp) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("${inv.invoiceNumber} (${inv.invoiceType.replace("_", " ")})", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                    Text("Place of Supply: ${inv.placeOfSupply}", fontSize = 12.sp, color = Slate500)
                    HorizontalDivider(color = Slate200)
                    SummaryRow("Taxable Subtotal", "₹${formatMoney(inv.subtotal)}")
                    SummaryRow("CGST", "₹${formatMoney(inv.cgst)}")
                    SummaryRow("SGST", "₹${formatMoney(inv.sgst)}")
                    SummaryRow("IGST", "₹${formatMoney(inv.igst)}")
                    HorizontalDivider(color = Slate200)
                    SummaryRow("Invoice Total", "₹${formatMoney(inv.totalAmount)}", Slate900, bold = true, fontSize = 15)
                }
            },
            confirmButton = {
                TextButton(onClick = { vm.selectedInvoice = null }) { Text("Close") }
            },
        )
    }
}

@Composable
fun AccountScreen(vm: MainViewModel, modifier: Modifier = Modifier) {
    val currentUser = vm.user
    if (currentUser == null) {
        Box(modifier = modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.padding(24.dp),
            ) {
                Text("Sign in with your SubhOne account", fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = Slate900)
                Text("Syncs seamlessly with your Web Store account, cart, addresses & orders.", fontSize = 12.sp, color = Slate500)
                Button(
                    onClick = { vm.authDialogOpen = true },
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                ) {
                    Text("Sign In / Register")
                }
            }
        }
        return
    }

    var nameInput by remember(currentUser.id) { mutableStateOf(currentUser.name) }
    var emailInput by remember(currentUser.id) { mutableStateOf(currentUser.email.orEmpty()) }
    var marketingConsent by remember(currentUser.id) { mutableStateOf(currentUser.consentMarketing) }
    var currentPwd by remember { mutableStateOf("") }
    var newPwd by remember { mutableStateOf("") }
    var confirmPwd by remember { mutableStateOf("") }
    var addrLine by remember { mutableStateOf("") }
    var addrCity by remember { mutableStateOf(vm.city) }
    var addrPin by remember { mutableStateOf(vm.pinCode) }

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Surface(
                color = GlassCard,
                shape = RoundedCornerShape(22.dp),
                border = BorderStroke(1.dp, Slate200),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Column {
                            Text("Customer Account", fontWeight = FontWeight.SemiBold, fontSize = 16.sp, color = Slate900)
                            Text("${currentUser.role.replace("_", " ")} • ${currentUser.mobile}", fontSize = 12.sp, color = Emerald700)
                        }
                        Surface(color = Emerald50, shape = RoundedCornerShape(50)) {
                            Text(
                                text = "${currentUser.loyaltyPoints} pts • ₹${formatMoney(currentUser.walletBalance)}",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = Emerald700,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                            )
                        }
                    }
                    OutlinedTextField(
                        value = nameInput,
                        onValueChange = { nameInput = it },
                        label = { Text("Full Name", fontSize = 12.sp) },
                        singleLine = true,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = emailInput,
                        onValueChange = { emailInput = it },
                        label = { Text("Email", fontSize = 12.sp) },
                        singleLine = true,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text("Receive offers & health updates", fontSize = 12.sp, color = Slate700)
                        Switch(checked = marketingConsent, onCheckedChange = { marketingConsent = it })
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = { vm.updateProfile(nameInput, emailInput, marketingConsent) },
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                            modifier = Modifier.weight(1f),
                        ) {
                            Text("Save Profile", fontSize = 13.sp)
                        }
                        OutlinedButton(
                            onClick = { vm.logout() },
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFFDC2626)),
                        ) {
                            Text("Sign Out", fontSize = 13.sp)
                        }
                    }
                }
            }
        }

        item {
            Surface(
                color = GlassCard,
                shape = RoundedCornerShape(22.dp),
                border = BorderStroke(1.dp, Slate200),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = if (currentUser.hasPassword) "Change Password" else "Set Account Password",
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 14.sp,
                        color = Slate900,
                    )
                    if (currentUser.hasPassword) {
                        OutlinedTextField(
                            value = currentPwd,
                            onValueChange = { currentPwd = it },
                            placeholder = { Text("Current Password", fontSize = 12.sp) },
                            visualTransformation = PasswordVisualTransformation(),
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                    OutlinedTextField(
                        value = newPwd,
                        onValueChange = { newPwd = it },
                        placeholder = { Text("New Password (min 6 chars)", fontSize = 12.sp) },
                        visualTransformation = PasswordVisualTransformation(),
                        singleLine = true,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = confirmPwd,
                        onValueChange = { confirmPwd = it },
                        placeholder = { Text("Confirm New Password", fontSize = 12.sp) },
                        visualTransformation = PasswordVisualTransformation(),
                        singleLine = true,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Button(
                        onClick = {
                            if (newPwd.length < 6) {
                                vm.errorMessage = "New password must be at least 6 characters"
                            } else if (newPwd != confirmPwd) {
                                vm.errorMessage = "Passwords do not match"
                            } else {
                                vm.updatePassword(currentPwd, newPwd) {
                                    currentPwd = ""
                                    newPwd = ""
                                    confirmPwd = ""
                                }
                            }
                        },
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                    ) {
                        Text("Update Password", fontSize = 12.sp)
                    }
                }
            }
        }

        item {
            Surface(
                color = GlassCard,
                shape = RoundedCornerShape(22.dp),
                border = BorderStroke(1.dp, Slate200),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Saved Delivery Addresses", fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = Slate900)
                    OutlinedTextField(
                        value = addrLine,
                        onValueChange = { addrLine = it },
                        placeholder = { Text("House / Street Address", fontSize = 12.sp) },
                        singleLine = true,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = addrCity,
                            onValueChange = { addrCity = it },
                            placeholder = { Text("City", fontSize = 12.sp) },
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.weight(1f),
                        )
                        OutlinedTextField(
                            value = addrPin,
                            onValueChange = { addrPin = it },
                            placeholder = { Text("PIN", fontSize = 12.sp) },
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.weight(1f),
                        )
                    }
                    Button(
                        onClick = {
                            if (addrLine.isNotBlank()) {
                                vm.addAddress("Home", addrLine, addrCity, "Hooghly", addrPin)
                                addrLine = ""
                            }
                        },
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                    ) {
                        Text("Add Address", fontSize = 12.sp)
                    }
                }
            }
        }

        items(vm.addresses, key = { it.id }) { addr ->
            Surface(
                color = GlassCard,
                shape = RoundedCornerShape(18.dp),
                border = BorderStroke(1.dp, Slate200),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier.padding(12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(addr.label, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = Slate900)
                            if (addr.isDefault) {
                                Text("DEFAULT", fontSize = 9.sp, fontWeight = FontWeight.Bold, color = Emerald700)
                            }
                        }
                        Text("${addr.line1}, ${addr.city} - ${addr.pinCode}", fontSize = 12.sp, color = Slate500)
                    }
                    if (!addr.isDefault) {
                        TextButton(onClick = { vm.setDefaultAddress(addr.id) }) {
                            Text("Set Default", fontSize = 11.sp)
                        }
                    }
                    IconButton(onClick = { vm.deleteAddress(addr.id) }) {
                        Icon(Icons.Outlined.DeleteOutline, contentDescription = "Delete", tint = Color(0xFFDC2626))
                    }
                }
            }
        }

    }
}

@Composable
fun AuthDialog(vm: MainViewModel, onDismiss: () -> Unit) {
    var useOtp by remember { mutableStateOf(false) }
    var isRegister by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    var name by remember { mutableStateOf("") }
    var mobile by remember { mutableStateOf("") }
    var otp by remember { mutableStateOf("") }
    var otpHint by remember { mutableStateOf("") }
    var accountType by remember { mutableStateOf("RETAIL_CUSTOMER") }
    var errorText by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Color.White,
        shape = RoundedCornerShape(24.dp),
        title = {
            Text(
                text = if (useOtp) "Mobile OTP Sign In" else if (isRegister) "Create Customer Account" else "Customer Sign In",
                fontWeight = FontWeight.SemiBold,
                fontSize = 17.sp,
            )
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = !useOtp,
                        onClick = { useOtp = false; errorText = null },
                        label = { Text("Email & Password", fontSize = 12.sp) },
                    )
                    FilterChip(
                        selected = useOtp,
                        onClick = { useOtp = true; errorText = null },
                        label = { Text("Mobile OTP", fontSize = 12.sp) },
                    )
                }

                if (!useOtp) {
                    if (isRegister) {
                        OutlinedTextField(
                            value = name,
                            onValueChange = { name = it },
                            placeholder = { Text("Full Name", fontSize = 12.sp) },
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth(),
                        )
                        OutlinedTextField(
                            value = mobile,
                            onValueChange = { mobile = it },
                            placeholder = { Text("10-digit Mobile", fontSize = 12.sp) },
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FilterChip(
                                selected = accountType == "RETAIL_CUSTOMER",
                                onClick = { accountType = "RETAIL_CUSTOMER" },
                                label = { Text("Retail", fontSize = 11.sp) },
                            )
                            FilterChip(
                                selected = accountType == "WHOLESALE_BUYER",
                                onClick = { accountType = "WHOLESALE_BUYER" },
                                label = { Text("Wholesale", fontSize = 11.sp) },
                            )
                        }
                    }
                    OutlinedTextField(
                        value = email,
                        onValueChange = { email = it },
                        placeholder = { Text("Email address", fontSize = 12.sp) },
                        singleLine = true,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = password,
                        onValueChange = { password = it },
                        placeholder = { Text("Password", fontSize = 12.sp) },
                        singleLine = true,
                        visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                        trailingIcon = {
                            IconButton(onClick = { showPassword = !showPassword }) {
                                Icon(
                                    imageVector = if (showPassword) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                                    contentDescription = null,
                                )
                            }
                        },
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    TextButton(onClick = { isRegister = !isRegister; errorText = null }) {
                        Text(
                            text = if (isRegister) "Already have an account? Sign In" else "New customer? Create account",
                            fontSize = 12.sp,
                        )
                    }
                } else {
                    OutlinedTextField(
                        value = mobile,
                        onValueChange = { mobile = it },
                        placeholder = { Text("10-digit Mobile", fontSize = 12.sp) },
                        singleLine = true,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    if (otpHint.isNotBlank()) {
                        Text(otpHint, fontSize = 11.sp, color = Emerald700)
                        OutlinedTextField(
                            value = otp,
                            onValueChange = { otp = it },
                            placeholder = { Text("Enter OTP", fontSize = 12.sp) },
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }

                if (!errorText.isNullOrBlank()) {
                    Text(errorText!!, fontSize = 12.sp, color = Color(0xFFDC2626))
                }
            }
        },
        confirmButton = {
            Button(
                enabled = !busy,
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                onClick = {
                    busy = true
                    errorText = null
                    if (!useOtp) {
                        if (isRegister) {
                            vm.registerWithPassword(name, mobile, email, password, accountType) { err ->
                                busy = false
                                errorText = err
                            }
                        } else {
                            vm.signInWithPassword(email, password) { err ->
                                busy = false
                                errorText = err
                            }
                        }
                    } else if (otpHint.isBlank()) {
                        vm.sendOtp(mobile) { demo, err ->
                            busy = false
                            if (err != null) errorText = err
                            else otpHint = "OTP sent (Demo: $demo)"
                        }
                    } else {
                        vm.verifyOtp(mobile, otp) { err ->
                            busy = false
                            errorText = err
                        }
                    }
                },
            ) {
                Text(
                    text = if (busy) "Please wait..."
                    else if (!useOtp) (if (isRegister) "Register" else "Sign In")
                    else if (otpHint.isBlank()) "Send OTP" else "Verify OTP",
                )
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        },
    )
}
