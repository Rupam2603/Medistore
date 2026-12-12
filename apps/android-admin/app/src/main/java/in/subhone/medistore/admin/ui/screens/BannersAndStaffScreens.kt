package `in`.subhone.medistore.admin.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import `in`.subhone.medistore.admin.AdminViewModel
import `in`.subhone.medistore.admin.data.BannerItem
import `in`.subhone.medistore.admin.data.StaffMember
import `in`.subhone.medistore.admin.ui.theme.*
import org.json.JSONObject

@Composable
fun BannersScreen(vm: AdminViewModel) {
    var editingBanner by remember { mutableStateOf<BannerItem?>(null) }
    var showCreate by remember { mutableStateOf(false) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            var colorInput by remember(vm.storeStatusBarHex) { mutableStateOf(vm.storeStatusBarHex) }
            var darkIcons by remember(vm.storeLightStatusIcons) { mutableStateOf(vm.storeLightStatusIcons) }
            val previewColor = runCatching {
                Color(android.graphics.Color.parseColor(colorInput))
            }.getOrDefault(Color(0xFFEBDEFA))

            Surface(
                color = GlassCard,
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, Slate200),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Store Mobile Notification Bar Color", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Slate900)
                    Text("Updates live in the Store mobile app without app update.", fontSize = 11.sp, color = Slate500)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(previewColor),
                        )
                        OutlinedTextField(
                            value = colorInput,
                            onValueChange = { colorInput = it },
                            label = { Text("Hex Color", fontSize = 11.sp) },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                        Button(
                            onClick = { vm.updateStoreTheme(colorInput, darkIcons) },
                            colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                            shape = RoundedCornerShape(12.dp),
                        ) {
                            Text("Apply Live", fontSize = 11.sp)
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = darkIcons, onCheckedChange = { darkIcons = it })
                        Text("Dark notification bar icons (clock/battery)", fontSize = 11.sp, color = Slate700)
                    }
                }
            }
        }

        item {
            var notifTitle by remember { mutableStateOf("") }
            var notifBody by remember { mutableStateOf("") }
            var notifCode by remember { mutableStateOf("") }
            var notifTarget by remember { mutableStateOf("ALL") }

            Surface(
                color = GlassCard,
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, Slate200),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Send Offer & Deal Notification", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Slate900)
                    Text("Pushes instant deal notifications to Customer Android phones.", fontSize = 11.sp, color = Slate500)
                    OutlinedTextField(
                        value = notifTitle,
                        onValueChange = { notifTitle = it },
                        label = { Text("Offer Title", fontSize = 11.sp) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = notifBody,
                        onValueChange = { notifBody = it },
                        label = { Text("Offer Message", fontSize = 11.sp) },
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = notifCode,
                            onValueChange = { notifCode = it.uppercase() },
                            label = { Text("Promo Code", fontSize = 11.sp) },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                        Button(
                            onClick = {
                                if (notifTitle.isNotBlank() && notifBody.isNotBlank()) {
                                    vm.sendOfferNotification(
                                        title = notifTitle,
                                        body = notifBody,
                                        promoCode = notifCode.ifBlank { null },
                                        targetStorefront = notifTarget,
                                        category = null,
                                    ) {
                                        notifTitle = ""
                                        notifBody = ""
                                        notifCode = ""
                                    }
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = Emerald600),
                            shape = RoundedCornerShape(12.dp),
                        ) {
                            Icon(Icons.Outlined.NotificationsActive, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Send", fontSize = 12.sp)
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("ALL", "RETAIL", "WHOLESALE").forEach { target ->
                            FilterChip(
                                selected = notifTarget == target,
                                onClick = { notifTarget = target },
                                label = { Text(target, fontSize = 10.sp) },
                            )
                        }
                    }
                    if (vm.offerNotifications.isNotEmpty()) {
                        HorizontalDivider(color = Slate200)
                        Text("Recent Sent Alerts", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = Slate500)
                        vm.offerNotifications.take(5).forEach { alert ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(alert.title, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Slate900)
                                    Text(
                                        text = "${alert.targetStorefront}${alert.promoCode?.let { " • Code $it" } ?: ""} • ${alert.body}",
                                        fontSize = 10.sp,
                                        color = Slate500,
                                    )
                                }
                                IconButton(onClick = { vm.deleteOfferNotification(alert.id) }) {
                                    Icon(Icons.Outlined.Delete, contentDescription = "Delete", tint = Color(0xFFDC2626), modifier = Modifier.size(16.dp))
                                }
                            }
                        }
                    }
                }
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Promotional Banners (${vm.banners.size})", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Slate900)
                Button(
                    onClick = { showCreate = true },
                    colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Add Banner", fontSize = 12.sp)
                }
            }
        }

        items(vm.banners, key = { it.id }) { banner ->
            Surface(
                color = GlassCard,
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, Slate200),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    AsyncImage(
                        model = banner.imageUrl,
                        contentDescription = banner.title,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(120.dp)
                            .clip(RoundedCornerShape(14.dp)),
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(banner.title.ifBlank { "(Image-only banner)" }, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Slate900)
                            if (!banner.subtitle.isNullOrBlank()) {
                                Text(banner.subtitle, fontSize = 11.sp, color = Slate500)
                            }
                            Text("Sort #${banner.sortOrder}", fontSize = 10.sp, color = Slate500)
                        }
                        Switch(
                            checked = banner.isActive,
                            onCheckedChange = { vm.toggleBanner(banner.id, it) },
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = { editingBanner = banner },
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.weight(1f),
                        ) {
                            Text("Edit", fontSize = 12.sp)
                        }
                        IconButton(onClick = { vm.deleteBanner(banner.id) }) {
                            Icon(Icons.Outlined.Delete, contentDescription = "Delete", tint = Red600)
                        }
                    }
                }
            }
        }
    }

    if (showCreate) {
        BannerEditorDialog(
            banner = null,
            onDismiss = { showCreate = false },
            onSave = { payload ->
                vm.saveBanner(null, payload)
                showCreate = false
            },
        )
    }

    editingBanner?.let { b ->
        BannerEditorDialog(
            banner = b,
            onDismiss = { editingBanner = null },
            onSave = { payload ->
                vm.saveBanner(b.id, payload)
                editingBanner = null
            },
        )
    }
}

@Composable
private fun BannerEditorDialog(
    banner: BannerItem?,
    onDismiss: () -> Unit,
    onSave: (JSONObject) -> Unit,
) {
    var title by remember { mutableStateOf(banner?.title ?: "") }
    var subtitle by remember { mutableStateOf(banner?.subtitle ?: "") }
    var badge by remember { mutableStateOf(banner?.badge ?: "") }
    var imageUrl by remember { mutableStateOf(banner?.imageUrl ?: "/banners/promo-wellness-care.jpg") }
    var ctaLabel by remember { mutableStateOf(banner?.ctaLabel ?: "Shop Now") }
    var sortOrderText by remember { mutableStateOf((banner?.sortOrder ?: 0).toString()) }
    var isActive by remember { mutableStateOf(banner?.isActive ?: true) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Color.White,
        title = { Text(if (banner == null) "Add Promo Banner" else "Edit Promo Banner", fontSize = 16.sp, fontWeight = FontWeight.Bold) },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                OutlinedTextField(value = imageUrl, onValueChange = { imageUrl = it }, label = { Text("Image URL", fontSize = 11.sp) }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Title (optional)", fontSize = 11.sp) }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = subtitle, onValueChange = { subtitle = it }, label = { Text("Subtitle (optional)", fontSize = 11.sp) }, modifier = Modifier.fillMaxWidth())
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = badge, onValueChange = { badge = it }, label = { Text("Badge", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = sortOrderText, onValueChange = { sortOrderText = it }, label = { Text("Sort Order", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                }
                OutlinedTextField(value = ctaLabel, onValueChange = { ctaLabel = it }, label = { Text("CTA Label", fontSize = 11.sp) }, modifier = Modifier.fillMaxWidth())
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = isActive, onCheckedChange = { isActive = it })
                    Text("Visible on Storefront", fontSize = 12.sp)
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val body = JSONObject()
                        .put("title", title.trim())
                        .put("subtitle", subtitle.trim().ifBlank { JSONObject.NULL })
                        .put("badge", badge.trim().ifBlank { JSONObject.NULL })
                        .put("imageUrl", imageUrl.trim())
                        .put("ctaLabel", ctaLabel.trim().ifBlank { JSONObject.NULL })
                        .put("sortOrder", sortOrderText.toIntOrNull() ?: 0)
                        .put("isActive", isActive)
                    onSave(body)
                },
                colors = ButtonDefaults.buttonColors(containerColor = Slate900),
            ) {
                Text("Save Banner")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
fun StaffScreen(vm: AdminViewModel) {
    var editingStaff by remember { mutableStateOf<StaffMember?>(null) }
    var showCreate by remember { mutableStateOf(false) }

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
                        value = vm.staffSearch,
                        onValueChange = { vm.staffSearch = it },
                        placeholder = { Text("Search name, phone, code, zone...", fontSize = 12.sp) },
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
                        items(listOf("ALL" to "All", "DELIVERY" to "Delivery", "STAFF" to "Store Staff")) { (grp, label) ->
                            FilterChip(
                                selected = vm.staffGroupFilter == grp,
                                onClick = {
                                    vm.staffGroupFilter = grp
                                    vm.loadActiveTab()
                                },
                                label = { Text(label, fontSize = 11.sp) },
                            )
                        }
                    }
                    FilledTonalButton(
                        onClick = { showCreate = true },
                        shape = RoundedCornerShape(12.dp),
                    ) {
                        Icon(Icons.Outlined.PersonAdd, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Add", fontSize = 12.sp)
                    }
                }
            }
        }

        items(vm.staffMembers, key = { it.id }) { member ->
            val p = member.profile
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
                            Text(member.name, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Slate900)
                            Text(
                                text = "${member.mobile} ${member.email?.let { "• $it" } ?: ""}",
                                fontSize = 11.sp,
                                color = Slate500,
                            )
                        }
                        Surface(
                            color = if (member.status == "ACTIVE") Emerald50 else Red50,
                            shape = RoundedCornerShape(50),
                        ) {
                            Text(
                                text = member.role.replace("_", " "),
                                fontSize = 10.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = if (member.status == "ACTIVE") Emerald700 else Red600,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                            )
                        }
                    }

                    Text(
                        text = buildString {
                            append("Status: ${member.status} • KYC: ${member.kycStatus}")
                            p?.employeeCode?.let { append(" • Code: $it") }
                            p?.department?.let { append(" • $it") }
                        },
                        fontSize = 11.sp,
                        color = Slate700,
                    )

                    if (member.role == "DELIVERY_STAFF" && p != null) {
                        Text(
                            text = "Vehicle: ${p.vehicleType ?: "-"} ${p.vehicleNumber ?: ""} • Zones: ${p.assignedZones ?: "-"} • ${if (p.isAvailableForDispatch) "On Duty" else "Off Duty"}",
                            fontSize = 11.sp,
                            color = Indigo600,
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (member.role == "DELIVERY_STAFF") {
                            OutlinedButton(
                                onClick = { vm.toggleStaffDispatch(member) },
                                shape = RoundedCornerShape(12.dp),
                            ) {
                                Text(
                                    text = if (p?.isAvailableForDispatch == true) "Set Off Duty" else "Set On Duty",
                                    fontSize = 11.sp,
                                )
                            }
                        }
                        Button(
                            onClick = { editingStaff = member },
                            colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.weight(1f),
                        ) {
                            Text("Edit Profile", fontSize = 11.sp)
                        }
                        if (member.id != vm.adminUser?.id) {
                            IconButton(onClick = { vm.deleteStaff(member.id) }) {
                                Icon(Icons.Outlined.Delete, contentDescription = "Delete", tint = Red600)
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreate) {
        StaffEditorDialog(
            member = null,
            onDismiss = { showCreate = false },
            onSave = { payload ->
                vm.saveStaff(null, payload)
                showCreate = false
            },
        )
    }

    editingStaff?.let { m ->
        StaffEditorDialog(
            member = m,
            onDismiss = { editingStaff = null },
            onSave = { payload ->
                vm.saveStaff(m.id, payload)
                editingStaff = null
            },
        )
    }
}

@Composable
private fun StaffEditorDialog(
    member: StaffMember?,
    onDismiss: () -> Unit,
    onSave: (JSONObject) -> Unit,
) {
    val roles = listOf(
        "DELIVERY_STAFF", "PHARMACIST", "PICKER", "INVENTORY_STAFF",
        "BILLING_STAFF", "SALESPERSON", "SUPPORT_AGENT", "MANAGER", "SUPER_ADMIN",
    )
    var name by remember { mutableStateOf(member?.name ?: "") }
    var mobile by remember { mutableStateOf(member?.mobile ?: "") }
    var email by remember { mutableStateOf(member?.email ?: "") }
    var password by remember { mutableStateOf("") }
    var role by remember { mutableStateOf(member?.role ?: "DELIVERY_STAFF") }
    var status by remember { mutableStateOf(member?.status ?: "ACTIVE") }
    var employeeCode by remember { mutableStateOf(member?.profile?.employeeCode ?: "") }
    var department by remember { mutableStateOf(member?.profile?.department ?: "") }
    var vehicleType by remember { mutableStateOf(member?.profile?.vehicleType ?: "SCOOTER") }
    var vehicleNumber by remember { mutableStateOf(member?.profile?.vehicleNumber ?: "") }
    var assignedZones by remember { mutableStateOf(member?.profile?.assignedZones ?: "") }
    var shiftTiming by remember { mutableStateOf(member?.profile?.shiftTiming ?: "") }
    var payoutText by remember { mutableStateOf((member?.profile?.baseSalaryOrPayout ?: 0.0).toInt().toString()) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Color.White,
        title = {
            Text(
                text = if (member == null) "Add Staff / Delivery Partner" else "Edit ${member.name}",
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
            )
        },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Full Name", fontSize = 11.sp) }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = mobile, onValueChange = { mobile = it }, label = { Text("Mobile (10-15 digits)", fontSize = 11.sp) }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email", fontSize = 11.sp) }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(
                    value = password,
                    onValueChange = { password = it },
                    label = { Text(if (member == null) "Login Password" else "New Password (optional)", fontSize = 11.sp) },
                    modifier = Modifier.fillMaxWidth(),
                )
                Text("Role", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = Slate700)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(roles) { r ->
                        FilterChip(
                            selected = role == r,
                            onClick = { role = r },
                            label = { Text(r.replace("_", " "), fontSize = 10.sp) },
                        )
                    }
                }
                Text("Account Status", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = Slate700)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(listOf("ACTIVE", "SUSPENDED", "BLACKLISTED")) { st ->
                        FilterChip(selected = status == st, onClick = { status = st }, label = { Text(st, fontSize = 10.sp) })
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = employeeCode, onValueChange = { employeeCode = it }, label = { Text("Emp Code", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = department, onValueChange = { department = it }, label = { Text("Department", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = shiftTiming, onValueChange = { shiftTiming = it }, label = { Text("Shift", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = payoutText, onValueChange = { payoutText = it }, label = { Text("Salary/Payout ₹", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = vehicleType, onValueChange = { vehicleType = it }, label = { Text("Vehicle Type", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = vehicleNumber, onValueChange = { vehicleNumber = it }, label = { Text("Vehicle No.", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                }
                OutlinedTextField(value = assignedZones, onValueChange = { assignedZones = it }, label = { Text("Assigned PIN Zones", fontSize = 11.sp) }, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val profileObj = JSONObject()
                        .put("employeeCode", employeeCode.trim().ifBlank { JSONObject.NULL })
                        .put("department", department.trim().ifBlank { JSONObject.NULL })
                        .put("shiftTiming", shiftTiming.trim().ifBlank { JSONObject.NULL })
                        .put("vehicleType", vehicleType.trim().ifBlank { JSONObject.NULL })
                        .put("vehicleNumber", vehicleNumber.trim().ifBlank { JSONObject.NULL })
                        .put("assignedZones", assignedZones.trim().ifBlank { JSONObject.NULL })
                        .put("baseSalaryOrPayout", payoutText.toDoubleOrNull() ?: 0.0)
                    val body = JSONObject()
                        .put("name", name.trim())
                        .put("mobile", mobile.trim())
                        .put("email", email.trim())
                        .put("role", role)
                        .put("status", status)
                        .put("profile", profileObj)
                    if (password.isNotBlank()) body.put("password", password)
                    onSave(body)
                },
                colors = ButtonDefaults.buttonColors(containerColor = Slate900),
            ) {
                Text("Save Member")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
