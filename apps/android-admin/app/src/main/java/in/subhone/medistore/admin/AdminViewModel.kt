package `in`.subhone.medistore.admin

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.ContextCompat
import `in`.subhone.medistore.admin.data.*
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import org.json.JSONObject

class AdminViewModel(
    context: Context,
    private val scope: CoroutineScope,
) {
    private val appContext = context.applicationContext
    private val api = AdminApiClient(context)

    var adminUser by mutableStateOf<AdminUser?>(null)
    var initializing by mutableStateOf(true)
    var busy by mutableStateOf(false)
    var activeTab by mutableStateOf(OpsTab.OVERVIEW)

    var statusMessage by mutableStateOf<String?>(null)
    var errorMessage by mutableStateOf<String?>(null)

    // Data collections
    var kpis by mutableStateOf<DashboardKpis?>(null)
    val recentOrders = mutableStateListOf<RecentOrderSummary>()
    val orders = mutableStateListOf<AdminOrder>()
    val riders = mutableStateListOf<RiderOption>()
    val prescriptions = mutableStateListOf<PrescriptionItem>()
    val batches = mutableStateListOf<BatchItem>()
    val inventoryProducts = mutableStateListOf<InventoryProductOption>()
    val wholesaleBuyers = mutableStateListOf<WholesaleBuyerItem>()
    val banners = mutableStateListOf<BannerItem>()
    val offerNotifications = mutableStateListOf<OfferNotificationItem>()
    val staffMembers = mutableStateListOf<StaffMember>()
    val auditLogs = mutableStateListOf<AuditLogItem>()
    val catalogProducts = mutableStateListOf<AdminProductItem>()
    var storeStatusBarHex by mutableStateOf("#EBDEFA")
    var storeLightStatusIcons by mutableStateOf(true)

    // Filters
    var productSearch by mutableStateOf("")
    var productCategoryFilter by mutableStateOf("ALL")
    var orderStatusFilter by mutableStateOf("ALL")
    var batchSearch by mutableStateOf("")
    var batchStatusFilter by mutableStateOf("")
    var staffSearch by mutableStateOf("")
    var staffGroupFilter by mutableStateOf("ALL")
    var staffStatusFilter by mutableStateOf("")

    val visibleTabs: List<OpsTab>
        get() = adminUser?.let { OpsTab.forRole(it.role) } ?: emptyList()

    val canEditInventory: Boolean
        get() = adminUser?.role in setOf("SUPER_ADMIN", "MANAGER", "INVENTORY_STAFF")

    val canManageBannersAndStaff: Boolean
        get() = adminUser?.role in setOf("SUPER_ADMIN", "MANAGER")

    val canAudit: Boolean
        get() = adminUser?.role in setOf("SUPER_ADMIN", "MANAGER")

    val canBilling: Boolean
        get() = adminUser?.role in setOf("SUPER_ADMIN", "MANAGER", "BILLING_STAFF")

    val canPackOrAssign: Boolean
        get() = adminUser?.role in setOf("SUPER_ADMIN", "MANAGER", "PICKER", "INVENTORY_STAFF")

    val canDeliver: Boolean
        get() = adminUser?.role in setOf("SUPER_ADMIN", "MANAGER", "DELIVERY_STAFF")

    fun initialize() {
        scope.launch {
            if (api.token != null) {
                try {
                    val user = api.getAdminMe()
                    adminUser = user
                    selectDefaultTabForRole(user.role)
                    loadActiveTab()
                } catch (_: Exception) {
                    api.token = null
                    adminUser = null
                }
            }
            initializing = false
            // Auto-broadcast rider GPS every 8s while active OUT_FOR_DELIVERY orders exist
            while (scope.isActive) {
                delay(8_000)
                if (adminUser?.role == "DELIVERY_STAFF") {
                    val activeDeliveries = orders.filter { it.status == "OUT_FOR_DELIVERY" }
                    if (activeDeliveries.isNotEmpty()) {
                        val loc = readDeviceLocation()
                        if (loc != null) {
                            activeDeliveries.forEach { order ->
                                runCatching { api.updateRiderLocation(order.id, loc.first, loc.second) }
                            }
                        }
                    }
                }
            }
        }
    }

    @SuppressLint("MissingPermission")
    private fun readDeviceLocation(): Pair<Double, Double>? {
        val fineOk = ContextCompat.checkSelfPermission(
            appContext,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val coarseOk = ContextCompat.checkSelfPermission(
            appContext,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        if (!fineOk && !coarseOk) return null
        val lm = appContext.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return null
        val providers = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
        var best: Location? = null
        for (p in providers) {
            val l = runCatching { lm.getLastKnownLocation(p) }.getOrNull() ?: continue
            if (best == null || l.time > best.time) best = l
        }
        return best?.let { it.latitude to it.longitude }
    }

    fun selectDefaultTabForRole(role: String) {
        activeTab = when (role) {
            "PHARMACIST" -> OpsTab.RX
            "PICKER", "DELIVERY_STAFF" -> OpsTab.ORDERS
            "SALESPERSON" -> OpsTab.WHOLESALE
            "SUPPORT_AGENT" -> OpsTab.ORDERS
            else -> OpsTab.OVERVIEW
        }
    }

    fun selectTab(tab: OpsTab) {
        activeTab = tab
        loadActiveTab()
    }

    fun clearFeedback() {
        statusMessage = null
        errorMessage = null
    }

    fun login(email: String, password: String) {
        scope.launch {
            busy = true
            errorMessage = null
            try {
                val user = api.loginAdmin(email, password)
                adminUser = user
                selectDefaultTabForRole(user.role)
                statusMessage = "Welcome, ${user.name} (${user.role.replace('_', ' ')})"
                loadActiveTab()
            } catch (e: Exception) {
                errorMessage = e.message ?: "Authentication failed"
            } finally {
                busy = false
            }
        }
    }

    fun logout() {
        api.token = null
        adminUser = null
        kpis = null
        recentOrders.clear()
        orders.clear()
        riders.clear()
        prescriptions.clear()
        batches.clear()
        inventoryProducts.clear()
        wholesaleBuyers.clear()
        banners.clear()
        offerNotifications.clear()
        staffMembers.clear()
        auditLogs.clear()
        catalogProducts.clear()
        statusMessage = "Signed out"
    }

    fun loadActiveTab() {
        val currentUser = adminUser ?: return
        scope.launch {
            busy = true
            try {
                when (activeTab) {
                    OpsTab.OVERVIEW -> {
                        val (k, recent) = api.getDashboard()
                        kpis = k
                        recentOrders.clear()
                        recentOrders.addAll(recent)
                    }
                    OpsTab.PRODUCTS -> {
                        catalogProducts.clear()
                        catalogProducts.addAll(api.getAdminProducts(productSearch, productCategoryFilter))
                    }
                    OpsTab.ORDERS -> {
                        orders.clear()
                        orders.addAll(api.getOrders())
                        if (canPackOrAssign) {
                            riders.clear()
                            runCatching { api.getRiders() }.onSuccess { riders.addAll(it) }
                        }
                    }
                    OpsTab.RX -> {
                        prescriptions.clear()
                        prescriptions.addAll(api.getPrescriptions())
                    }
                    OpsTab.INVENTORY -> {
                        batches.clear()
                        batches.addAll(api.getInventoryBatches(batchSearch, batchStatusFilter))
                        if (canEditInventory && inventoryProducts.isEmpty()) {
                            runCatching { api.getInventoryProducts() }.onSuccess {
                                inventoryProducts.clear()
                                inventoryProducts.addAll(it)
                            }
                        }
                    }
                    OpsTab.WHOLESALE -> {
                        wholesaleBuyers.clear()
                        wholesaleBuyers.addAll(api.getWholesaleBuyers())
                    }
                    OpsTab.BANNERS -> {
                        banners.clear()
                        banners.addAll(api.getBanners())
                        offerNotifications.clear()
                        runCatching { api.getOfferNotifications() }.onSuccess { offerNotifications.addAll(it) }
                        runCatching { api.getMobileTheme() }.onSuccess { (hex, light) ->
                            storeStatusBarHex = hex
                            storeLightStatusIcons = light
                        }
                    }
                    OpsTab.STAFF -> {
                        staffMembers.clear()
                        staffMembers.addAll(api.getStaffMembers(staffSearch, staffGroupFilter, staffStatusFilter))
                    }
                    OpsTab.ACCOUNT -> {
                        if (currentUser.role in setOf("SUPER_ADMIN", "MANAGER")) {
                            auditLogs.clear()
                            runCatching { api.getAuditLogs() }.onSuccess { auditLogs.addAll(it) }
                        }
                    }
                }
            } catch (e: Exception) {
                errorMessage = e.message ?: "Failed to load ${activeTab.label}"
            } finally {
                busy = false
            }
        }
    }

    // Order Actions
    fun packOrder(orderId: String) = runAction("Order packed with FEFO allocation") {
        api.packOrder(orderId)
    }

    fun assignRider(orderId: String, riderId: String) = runAction("Rider assigned and order dispatched") {
        api.assignRider(orderId, riderId)
    }

    fun generateInvoice(orderId: String) {
        scope.launch {
            busy = true
            try {
                val invNo = api.generateInvoice(orderId)
                statusMessage = "GST Invoice $invNo generated"
                loadActiveTab()
            } catch (e: Exception) {
                errorMessage = e.message
            } finally {
                busy = false
            }
        }
    }

    fun updateDeliveryStatus(orderId: String, deliveryStatus: String, otp: String?, cashCollected: Boolean) =
        runAction("Delivery updated to ${deliveryStatus.replace('_', ' ')}") {
            val loc = if (deliveryStatus == "OUT_FOR_DELIVERY") readDeviceLocation() else null
            api.updateDeliveryStatus(
                orderId = orderId,
                deliveryStatus = deliveryStatus,
                deliveryOtp = otp,
                cashCollected = cashCollected,
                lat = loc?.first,
                lng = loc?.second,
            )
        }

    fun pingRiderGps(orderId: String) {
        scope.launch {
            val loc = readDeviceLocation()
            if (loc == null) {
                errorMessage = "Enable location permission to share rider GPS"
                return@launch
            }
            busy = true
            try {
                api.updateRiderLocation(orderId, loc.first, loc.second)
                statusMessage = "Live GPS updated (${String.format("%.4f", loc.first)}, ${String.format("%.4f", loc.second)})"
            } catch (e: Exception) {
                errorMessage = e.message ?: "GPS ping failed"
            } finally {
                busy = false
            }
        }
    }

    // Prescription Actions
    fun verifyPrescription(id: String, status: String, remarks: String) =
        runAction("Prescription marked ${status.lowercase()}") {
            api.verifyPrescription(id, status, remarks)
        }

    // Batch Actions
    fun createBatch(payload: JSONObject) = runAction("Batch added to FEFO inventory") {
        api.createBatch(payload)
    }

    fun updateBatch(batchId: String, payload: JSONObject) = runAction("Batch updated") {
        api.updateBatch(batchId, payload)
    }

    fun adjustBatch(batchId: String, delta: Int, reason: String) = runAction("Stock adjusted") {
        api.adjustBatch(batchId, delta, reason)
    }

    fun deleteBatch(batchId: String) = runAction("Batch deleted") {
        api.deleteBatch(batchId)
    }

    // Wholesale KYC Actions
    fun reviewWholesale(id: String, kycStatus: String, creditLimit: Double, creditDays: Int) =
        runAction("Wholesale buyer marked ${kycStatus.lowercase()}") {
            api.reviewWholesaleBuyer(id, kycStatus, creditLimit, creditDays)
        }

    // Banner Actions
    fun saveBanner(bannerId: String?, payload: JSONObject) =
        runAction(if (bannerId == null) "Banner created" else "Banner updated") {
            api.saveBanner(bannerId, payload)
        }

    fun toggleBanner(bannerId: String, isActive: Boolean) =
        runAction(if (isActive) "Banner activated" else "Banner hidden") {
            api.toggleBannerActive(bannerId, isActive)
        }

    fun deleteBanner(bannerId: String) = runAction("Banner deleted") {
        api.deleteBanner(bannerId)
    }

    fun sendOfferNotification(
        title: String,
        body: String,
        promoCode: String?,
        targetStorefront: String,
        category: String?,
        onSent: () -> Unit,
    ) {
        scope.launch {
            busy = true
            try {
                val count = api.sendOfferNotification(title, body, promoCode, targetStorefront, category)
                onSent()
                loadActiveTab()
                statusMessage = "Offer alert sent to mobile apps ($count customer accounts)"
            } catch (e: Exception) {
                errorMessage = e.message ?: "Failed to send notification"
            } finally {
                busy = false
            }
        }
    }

    fun deleteOfferNotification(id: String) = runAction("Offer notification deleted") {
        api.deleteOfferNotification(id)
    }

    fun updateStoreTheme(hex: String, darkIcons: Boolean) {
        scope.launch {
            busy = true
            try {
                val (savedHex, savedIcons) = api.saveMobileTheme(hex, darkIcons)
                storeStatusBarHex = savedHex
                storeLightStatusIcons = savedIcons
                statusMessage = "Mobile notification bar updated live to $savedHex"
            } catch (e: Exception) {
                errorMessage = e.message ?: "Failed to update theme"
            } finally {
                busy = false
            }
        }
    }

    // Staff & Delivery Partner Actions
    fun saveStaff(staffId: String?, payload: JSONObject) =
        runAction(if (staffId == null) "Staff member added" else "Staff member updated") {
            api.saveStaffMember(staffId, payload)
        }

    fun deleteStaff(staffId: String) = runAction("Staff member deleted") {
        api.deleteStaffMember(staffId)
    }

    fun resolveAssetUrl(raw: String?): String? = api.resolveAssetUrl(raw)

    fun uploadProductPhoto(appContext: Context, uri: Uri, onUploaded: (String) -> Unit) {
        scope.launch {
            busy = true
            try {
                val cr = appContext.contentResolver
                val mime = cr.getType(uri) ?: "image/jpeg"
                val bytes = cr.openInputStream(uri)?.use { it.readBytes() }
                    ?: throw AdminApiException("Could not read selected image")
                val ext = if (mime.contains("png")) "png" else if (mime.contains("webp")) "webp" else "jpg"
                val url = api.uploadProductImage(bytes, "product.$ext", mime)
                onUploaded(url)
                statusMessage = "Product photo uploaded"
            } catch (e: Exception) {
                errorMessage = e.message ?: "Photo upload failed"
            } finally {
                busy = false
            }
        }
    }

    fun saveProduct(productId: String?, payload: JSONObject) =
        runAction(
            if (productId == null) "Product published live to Store & Mobile apps"
            else "Product updated across Store & Mobile apps"
        ) {
            api.saveAdminProduct(productId, payload)
            inventoryProducts.clear()
        }

    fun toggleProductActive(product: AdminProductItem) =
        runAction(if (!product.isActive) "Product published live" else "Product hidden from store") {
            api.saveAdminProduct(product.id, JSONObject().put("isActive", !product.isActive))
        }

    fun deleteProduct(productId: String) = runAction("Product removed or archived") {
        api.deleteAdminProduct(productId)
        inventoryProducts.clear()
    }

    fun toggleStaffDispatch(member: StaffMember) = runAction(
        if (member.profile?.isAvailableForDispatch == true) "Marked off duty" else "Marked available for dispatch"
    ) {
        val current = member.profile?.isAvailableForDispatch ?: true
        api.saveStaffMember(
            member.id,
            JSONObject().put("profile", JSONObject().put("isAvailableForDispatch", !current)),
        )
    }

    private fun runAction(successText: String, block: suspend () -> Unit) {
        scope.launch {
            busy = true
            try {
                block()
                statusMessage = successText
                loadActiveTab()
            } catch (e: Exception) {
                errorMessage = e.message ?: "Action failed"
            } finally {
                busy = false
            }
        }
    }
}
