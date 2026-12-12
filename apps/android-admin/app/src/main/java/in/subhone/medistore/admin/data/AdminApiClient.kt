package `in`.subhone.medistore.admin.data

import android.content.Context
import android.os.Build
import `in`.subhone.medistore.admin.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

class AdminApiException(message: String) : Exception(message)

class AdminApiClient(context: Context) {
    private val prefs = context.getSharedPreferences("subhone_admin_prefs", Context.MODE_PRIVATE)
    private val jsonMedia = "application/json; charset=utf-8".toMediaType()
    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .writeTimeout(25, TimeUnit.SECONDS)
        .build()

    @Volatile
    private var activeHost: String = BuildConfig.DEFAULT_SERVER_HOST

    private fun isEmulator(): Boolean {
        return Build.FINGERPRINT.startsWith("generic") ||
            Build.FINGERPRINT.contains("vbox") ||
            Build.MODEL.contains("Emulator") ||
            Build.MODEL.contains("Android SDK built for")
    }

    private fun candidateHosts(): List<String> = buildList {
        add(activeHost)
        add(BuildConfig.DEFAULT_SERVER_HOST)
        if (isEmulator()) {
            add(BuildConfig.EMULATOR_SERVER_HOST)
            add("http://127.0.0.1:4000")
        }
    }.distinct()

    var token: String?
        get() = prefs.getString("admin_access_token", null)
        set(value) {
            if (value == null) prefs.edit().remove("admin_access_token").apply()
            else prefs.edit().putString("admin_access_token", value).apply()
        }

    fun resolveAssetUrl(raw: String?): String? {
        if (raw.isNullOrBlank()) return null
        val host = activeHost
        val uploadMarker = "/api/uploads/"
        val markerIdx = raw.indexOf(uploadMarker)
        if (markerIdx >= 0 && (raw.startsWith("http://") || raw.startsWith("https://"))) {
            return host + raw.substring(markerIdx)
        }
        return when {
            raw.startsWith("http://localhost:4000") -> raw.replace("http://localhost:4000", host)
            raw.startsWith("http://localhost:3000") -> raw.replace("http://localhost:3000", host)
            raw.startsWith("http://10.0.2.2:4000") -> raw.replace("http://10.0.2.2:4000", host)
            raw.startsWith("http://") || raw.startsWith("https://") -> raw
            raw.startsWith("/") -> "$host$raw"
            else -> "$host/$raw"
        }
    }

    private fun buildRequest(host: String, path: String, method: String, body: JSONObject?): Request {
        val url = "$host/api$path"
        val builder = Request.Builder().url(url)
        token?.let { builder.addHeader("Authorization", "Bearer $it") }
        when (method) {
            "GET" -> builder.get()
            "DELETE" -> builder.delete(body?.toString()?.toRequestBody(jsonMedia))
            else -> builder.method(method, (body ?: JSONObject()).toString().toRequestBody(jsonMedia))
        }
        return builder.build()
    }

    private suspend fun requestJson(
        path: String,
        method: String = "GET",
        body: JSONObject? = null,
    ): JSONObject = withContext(Dispatchers.IO) {
        val candidates = candidateHosts()
        var lastIoError: IOException? = null
        for (host in candidates) {
            try {
                val res = executeRequest(host, path, method, body)
                activeHost = host
                return@withContext res
            } catch (ioErr: IOException) {
                lastIoError = ioErr
            }
        }
        throw AdminApiException(
            "Unable to sync SubhOne Ops data (${lastIoError?.message ?: "network unreachable"}). Ensure your device has internet/network access."
        )
    }

    private fun executeRequest(host: String, path: String, method: String, body: JSONObject?): JSONObject {
        val req = buildRequest(host, path, method, body)
        client.newCall(req).execute().use { resp ->
            val text = resp.body?.string().orEmpty()
            val obj = if (text.isNotBlank()) JSONObject(text) else JSONObject()
            if (!resp.isSuccessful) {
                throw AdminApiException(obj.optString("error", "Request failed (${resp.code})"))
            }
            return obj
        }
    }

    suspend fun loginAdmin(email: String, password: String): AdminUser {
        val res = requestJson(
            "/auth/admin/login",
            method = "POST",
            body = JSONObject().put("email", email.trim()).put("password", password),
        )
        token = res.getString("accessToken")
        return parseAdminUser(res.getJSONObject("user"))
    }

    suspend fun getAdminMe(): AdminUser {
        val res = requestJson("/auth/admin/me")
        return parseAdminUser(res.getJSONObject("user"))
    }

    suspend fun getDashboard(): Pair<DashboardKpis, List<RecentOrderSummary>> {
        val res = requestJson("/admin/dashboard")
        val k = res.getJSONObject("kpis")
        val kpis = DashboardKpis(
            todayOrdersCount = k.optInt("todayOrdersCount", 0),
            todaySalesValue = k.optDouble("todaySalesValue", 0.0),
            retailSales = k.optDouble("retailSales", 0.0),
            wholesaleSales = k.optDouble("wholesaleSales", 0.0),
            pendingPrescriptions = k.optInt("pendingPrescriptions", 0),
            awaitingPacking = k.optInt("awaitingPacking", 0),
            outForDelivery = k.optInt("outForDelivery", 0),
            deliveredOrders = k.optInt("deliveredOrders", 0),
            nearExpiryBatches = k.optInt("nearExpiryBatches", 0),
            expiredBatches = k.optInt("expiredBatches", 0),
            outstandingReceivables = k.optDouble("outstandingReceivables", 0.0),
        )
        val arr = res.optJSONArray("recentOrders") ?: JSONArray()
        val recent = List(arr.length()) { idx ->
            val o = arr.getJSONObject(idx)
            RecentOrderSummary(
                id = o.getString("id"),
                orderNumber = o.optString("orderNumber"),
                storefront = o.optString("storefront", "RETAIL"),
                status = o.optString("status"),
                grandTotal = o.optDouble("grandTotal", 0.0),
                customerName = o.optJSONObject("user")?.optString("name"),
                createdAt = o.optString("createdAt"),
            )
        }
        return kpis to recent
    }

    suspend fun getOrders(): List<AdminOrder> {
        val res = requestJson("/orders")
        val arr = res.optJSONArray("orders") ?: JSONArray()
        return List(arr.length()) { idx ->
            val o = arr.getJSONObject(idx)
            val userObj = o.optJSONObject("user")
            val invoiceObj = o.optJSONObject("invoice")
            val addrSummary = parseAddressSummary(o.optString("deliveryAddressJson", ""))
            val itemsArr = o.optJSONArray("items") ?: JSONArray()
            val items = List(itemsArr.length()) { iIdx ->
                val it = itemsArr.getJSONObject(iIdx)
                val prod = it.optJSONObject("product")
                val batch = it.optJSONObject("batch")
                AdminOrderItem(
                    id = it.getString("id"),
                    productName = prod?.optString("name") ?: "Item",
                    sku = prod?.optString("sku") ?: "",
                    quantity = it.optInt("quantity", 1),
                    unitRate = it.optDouble("unitRate", 0.0),
                    lineTotal = it.optDouble("lineTotal", 0.0),
                    batchNumber = batch?.optString("batchNumber"),
                    rackLocation = batch?.optString("rackLocation"),
                    prescriptionRequired = prod?.optBoolean("prescriptionRequired", false) ?: false,
                    coldChain = prod?.optBoolean("coldChain", false) ?: false,
                    isPicked = it.optBoolean("isPicked", false),
                )
            }
            AdminOrder(
                id = o.getString("id"),
                orderNumber = o.optString("orderNumber"),
                storefront = o.optString("storefront", "RETAIL"),
                status = o.optString("status", "CONFIRMED"),
                deliveryStatus = o.optString("deliveryStatus", "PENDING"),
                prescriptionStatus = o.optString("prescriptionStatus", "NOT_REQUIRED"),
                paymentMethod = o.optString("paymentMethod", "UPI"),
                paymentStatus = o.optString("paymentStatus", "PENDING"),
                grandTotal = o.optDouble("grandTotal", 0.0),
                deliveryOtp = o.optString("deliveryOtp").ifBlank { null },
                riderId = o.optString("riderId").ifBlank { null },
                customerName = userObj?.optString("name"),
                customerMobile = userObj?.optString("mobile"),
                deliveryAddressSummary = addrSummary,
                invoiceNumber = invoiceObj?.optString("invoiceNumber")?.ifBlank { null },
                createdAt = o.optString("createdAt"),
                items = items,
            )
        }
    }

    suspend fun getRiders(): List<RiderOption> {
        val res = requestJson("/admin/riders")
        val arr = res.optJSONArray("riders") ?: JSONArray()
        return List(arr.length()) { idx ->
            val r = arr.getJSONObject(idx)
            val sp = r.optJSONObject("staffProfile")
            RiderOption(
                id = r.getString("id"),
                name = r.optString("name"),
                mobile = r.optString("mobile"),
                vehicleType = sp?.optString("vehicleType")?.ifBlank { null },
                vehicleNumber = sp?.optString("vehicleNumber")?.ifBlank { null },
                assignedZones = sp?.optString("assignedZones")?.ifBlank { null },
                isAvailable = sp?.optBoolean("isAvailableForDispatch", true) ?: true,
            )
        }
    }

    suspend fun packOrder(orderId: String) {
        requestJson("/orders/$orderId/pack", method = "POST")
    }

    suspend fun assignRider(orderId: String, riderId: String) {
        requestJson(
            "/delivery/assign",
            method = "POST",
            body = JSONObject().put("orderId", orderId).put("riderId", riderId),
        )
    }

    suspend fun generateInvoice(orderId: String): String {
        val res = requestJson("/invoices/generate/$orderId", method = "POST")
        return res.getJSONObject("invoice").optString("invoiceNumber", "Generated")
    }

    suspend fun updateDeliveryStatus(
        orderId: String,
        deliveryStatus: String,
        deliveryOtp: String? = null,
        cashCollected: Boolean = false,
        lat: Double? = null,
        lng: Double? = null,
    ) {
        val body = JSONObject().put("deliveryStatus", deliveryStatus)
        if (!deliveryOtp.isNullOrBlank()) body.put("deliveryOtp", deliveryOtp.trim())
        if (cashCollected) body.put("cashCollected", true)
        if (lat != null && lng != null) {
            body.put("lat", lat).put("lng", lng)
        }
        requestJson("/delivery/$orderId/status", method = "POST", body = body)
    }

    suspend fun updateRiderLocation(orderId: String, lat: Double, lng: Double, heading: Float = 0f) {
        requestJson(
            "/delivery/$orderId/location",
            method = "POST",
            body = JSONObject()
                .put("lat", lat)
                .put("lng", lng)
                .put("heading", heading.toDouble()),
        )
    }

    suspend fun getPrescriptions(): List<PrescriptionItem> {
        val res = requestJson("/prescriptions")
        val arr = res.optJSONArray("prescriptions") ?: JSONArray()
        return List(arr.length()) { idx ->
            val rx = arr.getJSONObject(idx)
            val userObj = rx.optJSONObject("user")
            val orderObj = rx.optJSONObject("order")
            val verifiedByObj = rx.optJSONObject("verifiedBy")
            val itemsArr = orderObj?.optJSONArray("items") ?: JSONArray()
            val summaries = List(itemsArr.length()) { iIdx ->
                val prod = itemsArr.getJSONObject(iIdx).optJSONObject("product")
                val name = prod?.optString("name") ?: "Item"
                val sched = prod?.optString("scheduleCategory")?.ifBlank { null }
                if (sched != null) "$name ($sched)" else name
            }
            PrescriptionItem(
                id = rx.getString("id"),
                status = rx.optString("status", "UPLOADED"),
                fileUrl = resolveAssetUrl(rx.optString("fileUrl")) ?: "",
                fileType = rx.optString("fileType", "IMAGE"),
                doctorName = rx.optString("doctorName").ifBlank { null },
                doctorRegNo = rx.optString("doctorRegNo").ifBlank { null },
                diagnosis = rx.optString("diagnosis").ifBlank { null },
                remarks = rx.optString("remarks").ifBlank { null },
                patientName = userObj?.optString("name"),
                patientMobile = userObj?.optString("mobile"),
                orderNumber = orderObj?.optString("orderNumber")?.ifBlank { null },
                orderGrandTotal = if (orderObj != null && orderObj.has("grandTotal")) orderObj.optDouble("grandTotal") else null,
                itemSummaries = summaries,
                verifiedByName = verifiedByObj?.optString("name")?.ifBlank { null },
                createdAt = rx.optString("createdAt"),
            )
        }
    }

    suspend fun verifyPrescription(id: String, status: String, remarks: String) {
        requestJson(
            "/prescriptions/$id/verify",
            method = "POST",
            body = JSONObject().put("status", status).put("remarks", remarks),
        )
    }

    suspend fun getAdminProducts(query: String = "", category: String = "ALL"): List<AdminProductItem> {
        val params = mutableListOf<String>()
        if (query.isNotBlank()) params.add("q=${encode(query.trim())}")
        if (category != "ALL") params.add("category=${encode(category)}")
        val suffix = if (params.isEmpty()) "" else "?${params.joinToString("&")}"
        val res = requestJson("/admin/products$suffix")
        val arr = res.optJSONArray("products") ?: JSONArray()
        return List(arr.length()) { idx ->
            val p = arr.getJSONObject(idx)
            val rawImg = p.optString("imageUrl").ifBlank { null }
            AdminProductItem(
                id = p.getString("id"),
                sku = p.optString("sku"),
                name = p.optString("name"),
                brandName = p.optString("brandName"),
                genericName = p.optString("genericName"),
                composition = p.optString("composition"),
                manufacturer = p.optString("manufacturer"),
                category = p.optString("category"),
                dosageForm = p.optString("dosageForm", "Tablet"),
                packSize = p.optString("packSize"),
                unitOfSale = p.optString("unitOfSale", "unit"),
                hsnCode = p.optString("hsnCode", "30049099"),
                gstRate = p.optDouble("gstRate", 12.0),
                mrp = p.optDouble("mrp", 0.0),
                purchaseRate = p.optDouble("purchaseRate", 0.0),
                ptrRate = p.optDouble("ptrRate", 0.0),
                retailPrice = p.optDouble("retailPrice", 0.0),
                wholesalePrice = p.optDouble("wholesalePrice", 0.0),
                imageUrl = resolveAssetUrl(rawImg),
                rawImageUrl = rawImg,
                description = p.optString("description").ifBlank { null },
                prescriptionRequired = p.optBoolean("prescriptionRequired", false),
                coldChain = p.optBoolean("coldChain", false),
                isFeatured = p.optBoolean("isFeatured", false),
                isActive = p.optBoolean("isActive", true),
                availableStock = p.optInt("availableStock", 0),
                batchCount = p.optInt("batchCount", 0),
            )
        }
    }

    suspend fun uploadProductImage(bytes: ByteArray, fileName: String, mimeType: String): String =
        withContext(Dispatchers.IO) {
            val media = mimeType.toMediaType()
            val body = MultipartBody.Builder()
                .setType(MultipartBody.FORM)
                .addFormDataPart("image", fileName, bytes.toRequestBody(media))
                .build()
            val hosts = candidateHosts()
            var lastErr: IOException? = null
            for (h in hosts) {
                try {
                    val reqBuilder = Request.Builder().url("$h/api/admin/products/upload").post(body)
                    token?.let { reqBuilder.addHeader("Authorization", "Bearer $it") }
                    client.newCall(reqBuilder.build()).execute().use { resp ->
                        val text = resp.body?.string().orEmpty()
                        val obj = if (text.isNotBlank()) JSONObject(text) else JSONObject()
                        if (!resp.isSuccessful) {
                            throw AdminApiException(obj.optString("error", "Upload failed (${resp.code})"))
                        }
                        activeHost = h
                        return@withContext obj.getString("imageUrl")
                    }
                } catch (io: IOException) {
                    lastErr = io
                }
            }
            throw AdminApiException("Upload failed: ${lastErr?.message ?: "network error"}")
        }

    suspend fun saveAdminProduct(productId: String?, payload: JSONObject) {
        if (productId != null) {
            requestJson("/admin/products/$productId", method = "PATCH", body = payload)
        } else {
            requestJson("/admin/products", method = "POST", body = payload)
        }
    }

    suspend fun deleteAdminProduct(productId: String) {
        requestJson("/admin/products/$productId", method = "DELETE")
    }

    suspend fun getInventoryProducts(): List<InventoryProductOption> {
        val res = requestJson("/inventory/products")
        val arr = res.optJSONArray("products") ?: JSONArray()
        return List(arr.length()) { idx ->
            val p = arr.getJSONObject(idx)
            InventoryProductOption(
                id = p.getString("id"),
                sku = p.optString("sku"),
                name = p.optString("name"),
                brandName = p.optString("brandName"),
                packSize = p.optString("packSize"),
                gstRate = p.optDouble("gstRate", 12.0),
                mrp = p.optDouble("mrp", 0.0),
                ptrRate = p.optDouble("ptrRate", 0.0),
                purchaseRate = p.optDouble("purchaseRate", 0.0),
                coldChain = p.optBoolean("coldChain", false),
            )
        }
    }

    suspend fun getInventoryBatches(query: String = "", status: String = ""): List<BatchItem> {
        val params = mutableListOf<String>()
        if (query.isNotBlank()) params.add("q=${encode(query.trim())}")
        if (status.isNotBlank()) params.add("status=${encode(status)}")
        val suffix = if (params.isEmpty()) "" else "?${params.joinToString("&")}"
        val res = requestJson("/inventory/batches$suffix")
        val arr = res.optJSONArray("batches") ?: JSONArray()
        return List(arr.length()) { idx ->
            val b = arr.getJSONObject(idx)
            val prod = b.optJSONObject("product")
            BatchItem(
                id = b.getString("id"),
                productId = b.optString("productId", prod?.optString("id") ?: ""),
                productName = prod?.optString("name") ?: "Product",
                productSku = prod?.optString("sku") ?: "",
                batchNumber = b.optString("batchNumber"),
                mfgDate = b.optString("mfgDate").ifBlank { null },
                expiryDate = b.optString("expiryDate"),
                purchaseInvoiceNo = b.optString("purchaseInvoiceNo").ifBlank { null },
                supplierName = b.optString("supplierName").ifBlank { null },
                purchaseRate = b.optDouble("purchaseRate", 0.0),
                mrp = b.optDouble("mrp", 0.0),
                ptrRate = b.optDouble("ptrRate", 0.0),
                taxRate = b.optDouble("taxRate", 12.0),
                qtyReceived = b.optInt("qtyReceived", 0),
                qtyAvailable = b.optInt("qtyAvailable", 0),
                qtyReserved = b.optInt("qtyReserved", 0),
                qtyDamaged = b.optInt("qtyDamaged", 0),
                rackLocation = b.optString("rackLocation", "A-01"),
                coldChainStatus = b.optString("coldChainStatus", "AMBIENT"),
                status = b.optString("status", "SALEABLE"),
            )
        }
    }

    suspend fun createBatch(payload: JSONObject) {
        requestJson("/inventory/batches", method = "POST", body = payload)
    }

    suspend fun updateBatch(batchId: String, payload: JSONObject) {
        requestJson("/inventory/batches/$batchId", method = "PATCH", body = payload)
    }

    suspend fun adjustBatch(batchId: String, qtyDelta: Int, reason: String) {
        requestJson(
            "/inventory/batches/$batchId/adjust",
            method = "PATCH",
            body = JSONObject().put("qtyDelta", qtyDelta).put("reason", reason),
        )
    }

    suspend fun deleteBatch(batchId: String) {
        requestJson("/inventory/batches/$batchId", method = "DELETE")
    }

    suspend fun getWholesaleBuyers(): List<WholesaleBuyerItem> {
        val res = requestJson("/wholesale/buyers")
        val arr = res.optJSONArray("buyers") ?: JSONArray()
        return List(arr.length()) { idx ->
            val b = arr.getJSONObject(idx)
            val userObj = b.optJSONObject("user")
            WholesaleBuyerItem(
                id = b.getString("id"),
                businessName = b.optString("businessName"),
                ownerName = b.optString("ownerName"),
                gstin = b.optString("gstin"),
                drugLicenceNumber = b.optString("drugLicenceNumber"),
                businessAddress = b.optString("businessAddress"),
                pinCode = b.optString("pinCode"),
                deliveryArea = b.optString("deliveryArea"),
                customerCategory = b.optString("customerCategory", "CHEMIST"),
                kycStatus = b.optString("kycStatus", "PENDING"),
                creditLimit = b.optDouble("creditLimit", 0.0),
                creditDays = b.optInt("creditDays", 0),
                outstandingBalance = b.optDouble("outstandingBalance", 0.0),
                creditHold = b.optBoolean("creditHold", false),
                contactMobile = userObj?.optString("mobile")?.ifBlank { null },
                contactEmail = userObj?.optString("email")?.ifBlank { null },
            )
        }
    }

    suspend fun reviewWholesaleBuyer(id: String, kycStatus: String, creditLimit: Double, creditDays: Int) {
        requestJson(
            "/wholesale/buyers/$id/review",
            method = "PATCH",
            body = JSONObject()
                .put("kycStatus", kycStatus)
                .put("creditLimit", creditLimit)
                .put("creditDays", creditDays),
        )
    }

    suspend fun getMobileTheme(): Pair<String, Boolean> {
        val res = requestJson("/admin/theme")
        return res.optString("statusBarColor", "#EBDEFA") to res.optBoolean("lightStatusBarIcons", true)
    }

    suspend fun saveMobileTheme(statusBarColor: String, lightStatusBarIcons: Boolean): Pair<String, Boolean> {
        val res = requestJson(
            "/admin/theme",
            method = "PATCH",
            body = JSONObject()
                .put("statusBarColor", statusBarColor.trim())
                .put("lightStatusBarIcons", lightStatusBarIcons),
        )
        return res.optString("statusBarColor", "#EBDEFA") to res.optBoolean("lightStatusBarIcons", true)
    }

    suspend fun getBanners(): List<BannerItem> {
        val res = requestJson("/admin/banners")
        val arr = res.optJSONArray("banners") ?: JSONArray()
        return List(arr.length()) { idx ->
            val b = arr.getJSONObject(idx)
            BannerItem(
                id = b.getString("id"),
                title = b.optString("title"),
                subtitle = b.optString("subtitle").ifBlank { null },
                badge = b.optString("badge").ifBlank { null },
                imageUrl = resolveAssetUrl(b.optString("imageUrl")) ?: b.optString("imageUrl"),
                ctaLabel = b.optString("ctaLabel").ifBlank { null },
                ctaLink = b.optString("ctaLink").ifBlank { null },
                sortOrder = b.optInt("sortOrder", 0),
                isActive = b.optBoolean("isActive", true),
            )
        }
    }

    suspend fun saveBanner(bannerId: String?, payload: JSONObject) {
        if (bannerId != null) {
            requestJson("/admin/banners/$bannerId", method = "PATCH", body = payload)
        } else {
            requestJson("/admin/banners", method = "POST", body = payload)
        }
    }

    suspend fun getOfferNotifications(): List<OfferNotificationItem> {
        val res = requestJson("/admin/offer-notifications")
        val arr = res.optJSONArray("notifications") ?: JSONArray()
        return List(arr.length()) { idx ->
            val n = arr.getJSONObject(idx)
            OfferNotificationItem(
                id = n.getString("id"),
                title = n.optString("title"),
                body = n.optString("body"),
                badge = n.optString("badge").ifBlank { null },
                promoCode = n.optString("promoCode").ifBlank { null },
                targetStorefront = n.optString("targetStorefront", "ALL"),
                category = n.optString("category").ifBlank { null },
                createdAt = n.optString("createdAt"),
            )
        }
    }

    suspend fun sendOfferNotification(
        title: String,
        body: String,
        promoCode: String?,
        targetStorefront: String,
        category: String?,
    ): Int {
        val json = JSONObject()
            .put("title", title.trim())
            .put("body", body.trim())
            .put("targetStorefront", targetStorefront)
        if (!promoCode.isNullOrBlank()) json.put("promoCode", promoCode.trim().uppercase())
        if (!category.isNullOrBlank()) json.put("category", category.trim())
        val res = requestJson("/admin/offer-notifications", method = "POST", body = json)
        return res.optInt("recipientsCount", 0)
    }

    suspend fun deleteOfferNotification(id: String) {
        requestJson("/admin/offer-notifications/$id", method = "DELETE")
    }

    suspend fun toggleBannerActive(bannerId: String, isActive: Boolean) {
        requestJson(
            "/admin/banners/$bannerId",
            method = "PATCH",
            body = JSONObject().put("isActive", isActive),
        )
    }

    suspend fun deleteBanner(bannerId: String) {
        requestJson("/admin/banners/$bannerId", method = "DELETE")
    }

    suspend fun getStaffMembers(query: String = "", group: String = "ALL", status: String = ""): List<StaffMember> {
        val params = mutableListOf<String>()
        if (group != "ALL") params.add("group=${encode(group)}")
        if (query.isNotBlank()) params.add("q=${encode(query.trim())}")
        if (status.isNotBlank()) params.add("status=${encode(status)}")
        val suffix = if (params.isEmpty()) "" else "?${params.joinToString("&")}"
        val res = requestJson("/admin/staff$suffix")
        val arr = res.optJSONArray("members") ?: JSONArray()
        return List(arr.length()) { idx ->
            val m = arr.getJSONObject(idx)
            val sp = m.optJSONObject("staffProfile")
            val countObj = m.optJSONObject("_count")
            val activeArr = m.optJSONArray("assignedDeliveries") ?: JSONArray()
            val activeList = List(activeArr.length()) { aIdx ->
                val ad = activeArr.getJSONObject(aIdx)
                AssignedDeliverySummary(
                    id = ad.getString("id"),
                    orderNumber = ad.optString("orderNumber"),
                    deliveryStatus = ad.optString("deliveryStatus"),
                )
            }
            StaffMember(
                id = m.getString("id"),
                name = m.optString("name"),
                mobile = m.optString("mobile"),
                email = m.optString("email").ifBlank { null },
                role = m.optString("role"),
                status = m.optString("status", "ACTIVE"),
                kycStatus = m.optString("kycStatus", "APPROVED"),
                assignedDeliveriesCount = countObj?.optInt("assignedDeliveries", 0) ?: 0,
                verifiedPrescriptionsCount = countObj?.optInt("verifiedPrescriptions", 0) ?: 0,
                activeDeliveries = activeList,
                profile = if (sp == null) null else StaffProfileInfo(
                    employeeCode = sp.optString("employeeCode").ifBlank { null },
                    department = sp.optString("department").ifBlank { null },
                    designation = sp.optString("designation").ifBlank { null },
                    employmentType = sp.optString("employmentType").ifBlank { null },
                    shiftTiming = sp.optString("shiftTiming").ifBlank { null },
                    address = sp.optString("address").ifBlank { null },
                    emergencyContactName = sp.optString("emergencyContactName").ifBlank { null },
                    emergencyContactPhone = sp.optString("emergencyContactPhone").ifBlank { null },
                    governmentIdType = sp.optString("governmentIdType").ifBlank { null },
                    governmentIdNumber = sp.optString("governmentIdNumber").ifBlank { null },
                    pharmacistRegNo = sp.optString("pharmacistRegNo").ifBlank { null },
                    partnerAgency = sp.optString("partnerAgency").ifBlank { null },
                    vehicleType = sp.optString("vehicleType").ifBlank { null },
                    vehicleNumber = sp.optString("vehicleNumber").ifBlank { null },
                    drivingLicenceNo = sp.optString("drivingLicenceNo").ifBlank { null },
                    assignedZones = sp.optString("assignedZones").ifBlank { null },
                    isAvailableForDispatch = sp.optBoolean("isAvailableForDispatch", true),
                    baseSalaryOrPayout = sp.optDouble("baseSalaryOrPayout", 0.0),
                    notes = sp.optString("notes").ifBlank { null },
                ),
            )
        }
    }

    suspend fun saveStaffMember(staffId: String?, payload: JSONObject) {
        if (staffId != null) {
            requestJson("/admin/staff/$staffId", method = "PATCH", body = payload)
        } else {
            requestJson("/admin/staff", method = "POST", body = payload)
        }
    }

    suspend fun deleteStaffMember(staffId: String) {
        requestJson("/admin/staff/$staffId", method = "DELETE")
    }

    suspend fun getAuditLogs(): List<AuditLogItem> {
        val res = requestJson("/admin/audit-logs")
        val arr = res.optJSONArray("logs") ?: JSONArray()
        return List(arr.length()) { idx ->
            val l = arr.getJSONObject(idx)
            val actor = l.optJSONObject("user")
            AuditLogItem(
                id = l.getString("id"),
                action = l.optString("action"),
                entity = l.optString("entity"),
                entityId = l.optString("entityId").ifBlank { null },
                actorName = actor?.optString("name")?.ifBlank { null },
                actorRole = actor?.optString("role")?.ifBlank { null },
                createdAt = l.optString("createdAt"),
            )
        }
    }

    private fun parseAdminUser(u: JSONObject): AdminUser = AdminUser(
        id = u.getString("id"),
        mobile = u.optString("mobile"),
        email = u.optString("email").ifBlank { null },
        name = u.optString("name", "Staff"),
        role = u.optString("role"),
        kycStatus = u.optString("kycStatus", "APPROVED"),
        preferredStorefront = u.optString("preferredStorefront", "RETAIL"),
    )

    private fun parseAddressSummary(rawJson: String): String {
        if (rawJson.isBlank()) return ""
        return try {
            val obj = JSONObject(rawJson)
            listOf(
                obj.optString("line1"),
                obj.optString("area"),
                obj.optString("city"),
                obj.optString("pinCode"),
            ).filter { it.isNotBlank() }.joinToString(", ")
        } catch (_: Exception) {
            ""
        }
    }

    private fun encode(v: String): String = URLEncoder.encode(v, "UTF-8")
}
