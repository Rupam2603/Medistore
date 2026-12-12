package `in`.subhone.medistore.data

import android.content.Context
import android.os.Build
import `in`.subhone.medistore.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

class ApiException(message: String) : Exception(message)

class ApiClient(context: Context) {
    private val prefs = context.getSharedPreferences("subhone_prefs", Context.MODE_PRIVATE)
    private val jsonMedia = "application/json; charset=utf-8".toMediaType()
    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .writeTimeout(25, TimeUnit.SECONDS)
        .build()

    @Volatile
    private var activeHost: String = resolveInitialHost()

    private fun resolveInitialHost(): String {
        val lastDefault = prefs.getString("default_api_host", null)
        if (lastDefault != BuildConfig.DEFAULT_SERVER_HOST) {
            prefs.edit()
                .putString("default_api_host", BuildConfig.DEFAULT_SERVER_HOST)
                .putString("active_api_host", BuildConfig.DEFAULT_SERVER_HOST)
                .apply()
            return BuildConfig.DEFAULT_SERVER_HOST
        }
        return prefs.getString("active_api_host", null) ?: BuildConfig.DEFAULT_SERVER_HOST
    }

    private fun isEmulator(): Boolean {
        return Build.FINGERPRINT.startsWith("generic") ||
            Build.FINGERPRINT.contains("vbox") ||
            Build.MODEL.contains("Emulator") ||
            Build.MODEL.contains("Android SDK built for")
    }

    var token: String?
        get() = prefs.getString("access_token", null)
        set(value) {
            if (value == null) prefs.edit().remove("access_token").apply()
            else prefs.edit().putString("access_token", value).apply()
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
            raw.startsWith("http://localhost:4000") ->
                raw.replace("http://localhost:4000", host)
            raw.startsWith("http://localhost:3000") ->
                raw.replace("http://localhost:3000", host)
            raw.startsWith("http://10.0.2.2:4000") ->
                raw.replace("http://10.0.2.2:4000", host)
            raw.startsWith("http://10.0.2.2:3000") ->
                raw.replace("http://10.0.2.2:3000", host)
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
        val candidates = buildList {
            add(activeHost)
            add(BuildConfig.DEFAULT_SERVER_HOST)
            if (isEmulator()) add(BuildConfig.EMULATOR_SERVER_HOST)
        }.distinct()
        var primaryErr: IOException? = null
        for (host in candidates) {
            try {
                val res = executeRequest(host, path, method, body)
                if (activeHost != host) {
                    activeHost = host
                    prefs.edit().putString("active_api_host", host).apply()
                }
                return@withContext res
            } catch (ioErr: IOException) {
                if (primaryErr == null) primaryErr = ioErr
            }
        }
        throw ApiException("Unable to sync with SubhOne Store (${primaryErr?.message ?: "network unreachable"}). Ensure your device has network access.")
    }

    private fun executeRequest(host: String, path: String, method: String, body: JSONObject?): JSONObject {
        val req = buildRequest(host, path, method, body)
        client.newCall(req).execute().use { resp ->
            val text = resp.body?.string().orEmpty()
            val obj = if (text.isNotBlank()) JSONObject(text) else JSONObject()
            if (!resp.isSuccessful) {
                throw ApiException(obj.optString("error", "Request failed (${resp.code})"))
            }
            return obj
        }
    }

    suspend fun getMobileTheme(): Pair<String, Boolean> {
        val res = requestJson("/catalogue/theme")
        val hex = res.optString("statusBarColor", "#EBDEFA")
        val lightIcons = res.optBoolean("lightStatusBarIcons", true)
        return hex to lightIcons
    }

    suspend fun getCatalogueVersion(): String {
        val res = requestJson("/catalogue/version")
        return res.optString("version", "")
    }

    suspend fun getProducts(storefront: String, query: String, category: String): List<ProductItem> {
        val params = mutableListOf("storefront=${encode(storefront)}", "limit=300")
        if (query.isNotBlank()) params.add("q=${encode(query.trim())}")
        if (category != "ALL") params.add("category=${encode(category)}")
        val res = requestJson("/catalogue/products?${params.joinToString("&")}")
        val arr = res.optJSONArray("products") ?: JSONArray()
        return List(arr.length()) { idx ->
            val p = arr.getJSONObject(idx)
            ProductItem(
                id = p.getString("id"),
                sku = p.optString("sku"),
                name = p.getString("name"),
                brandName = p.optString("brandName"),
                genericName = p.optString("genericName"),
                composition = p.optString("composition"),
                manufacturer = p.optString("manufacturer"),
                category = p.optString("category"),
                packSize = p.optString("packSize"),
                unitOfSale = p.optString("unitOfSale", "unit"),
                gstRate = p.optDouble("gstRate", 12.0),
                mrp = p.optDouble("mrp", 0.0),
                retailPrice = p.optDouble("retailPrice", 0.0),
                wholesalePrice = if (p.has("wholesalePrice") && !p.isNull("wholesalePrice")) p.optDouble("wholesalePrice") else null,
                ptrRate = if (p.has("ptrRate") && !p.isNull("ptrRate")) p.optDouble("ptrRate") else null,
                availableStock = if (p.has("availableStock") && !p.isNull("availableStock")) p.optInt("availableStock") else null,
                imageUrl = resolveAssetUrl(p.optString("imageUrl", "")),
                prescriptionRequired = p.optBoolean("prescriptionRequired", false),
                scheduleCategory = p.optString("scheduleCategory", "").ifBlank { null },
                coldChain = p.optBoolean("coldChain", false),
                inStock = p.optBoolean("inStock", true),
                hsnCode = p.optString("hsnCode", "").ifBlank { null },
                description = p.optString("description", "").ifBlank { null },
                storageConditions = p.optString("storageConditions", "").ifBlank { null },
                returnPolicy = p.optString("returnPolicy", "").ifBlank { null },
            )
        }
    }

    suspend fun getBanners(): List<PromoBannerItem> {
        val res = requestJson("/catalogue/banners")
        val arr = res.optJSONArray("banners") ?: JSONArray()
        return List(arr.length()) { idx ->
            val b = arr.getJSONObject(idx)
            PromoBannerItem(
                id = b.getString("id"),
                title = b.optString("title"),
                subtitle = b.optString("subtitle").ifBlank { null },
                badge = b.optString("badge").ifBlank { null },
                imageUrl = resolveAssetUrl(b.optString("imageUrl")) ?: "",
                ctaLabel = b.optString("ctaLabel").ifBlank { null },
            )
        }
    }

    suspend fun verifyPin(pinCode: String): LocationCheckResult {
        val res = requestJson("/catalogue/delivery-areas?pinCode=${encode(pinCode.trim())}")
        val serviceable = res.optBoolean("serviceable", false)
        val area = res.optJSONObject("area")
        return if (serviceable && area != null) {
            LocationCheckResult(
                pinCode = area.optString("pinCode", pinCode),
                city = area.optString("city"),
                district = area.optString("district"),
                serviceable = true,
                statusMessage = "Serviceable: ${area.optString("areaName")}, ${area.optString("city")} — Free delivery above ₹${area.optInt("freeDeliveryThreshold", 149)}",
            )
        } else {
            LocationCheckResult(
                pinCode = pinCode,
                serviceable = false,
                statusMessage = "Not serviceable for PIN $pinCode. Please verify a Hooghly delivery PIN.",
            )
        }
    }

    suspend fun reverseGeocode(lat: Double, lng: Double): LocationCheckResult {
        val res = requestJson("/catalogue/reverse-geocode?lat=$lat&lng=$lng")
        val pin = res.optString("pinCode")
        val addressLine = res.optString("addressLine")
        val city = res.optString("city")
        val district = res.optString("district")
        val serviceable = res.optBoolean("serviceable", false)
        val area = res.optJSONObject("area")
        val msg = when {
            serviceable && area != null ->
                "GPS detected: ${area.optString("areaName")}, ${area.optString("city")} ($pin) — Free delivery above ₹${area.optInt("freeDeliveryThreshold", 149)}"
            pin.isNotBlank() ->
                "Detected PIN $pin${if (city.isNotBlank()) " ($city)" else ""}, outside our Hooghly delivery zone."
            else ->
                "Coordinates detected, but no postal PIN code was found. Please verify manually."
        }
        return LocationCheckResult(
            pinCode = pin,
            addressLine = addressLine,
            city = city,
            district = district,
            serviceable = serviceable,
            statusMessage = msg,
        )
    }

    suspend fun loginWithPassword(email: String, password: String): UserInfo {
        val res = requestJson(
            "/auth/login",
            method = "POST",
            body = JSONObject().put("email", email.trim()).put("password", password),
        )
        token = res.getString("accessToken")
        return parseUser(res.getJSONObject("user"))
    }

    suspend fun registerWithPassword(
        name: String,
        mobile: String,
        email: String,
        password: String,
        accountType: String,
    ): UserInfo {
        val res = requestJson(
            "/auth/register",
            method = "POST",
            body = JSONObject()
                .put("name", name.trim())
                .put("mobile", mobile.trim())
                .put("email", email.trim())
                .put("password", password)
                .put("accountType", accountType),
        )
        token = res.getString("accessToken")
        return parseUser(res.getJSONObject("user"))
    }

    suspend fun sendOtp(mobile: String): String {
        val res = requestJson(
            "/auth/send-otp",
            method = "POST",
            body = JSONObject().put("mobile", mobile.trim()),
        )
        return res.optString("demoOtp", "123456")
    }

    suspend fun loginWithOtp(mobile: String, otp: String): UserInfo {
        val res = requestJson(
            "/auth/verify-otp",
            method = "POST",
            body = JSONObject().put("mobile", mobile.trim()).put("otp", otp.trim()),
        )
        token = res.getString("accessToken")
        return parseUser(res.getJSONObject("user"))
    }

    suspend fun getMe(): UserInfo {
        val res = requestJson("/auth/me")
        return parseUser(res.getJSONObject("user"))
    }

    suspend fun updateProfile(name: String, email: String?, consentMarketing: Boolean): UserInfo {
        val body = JSONObject()
            .put("name", name.trim())
            .put("consentMarketing", consentMarketing)
        if (!email.isNullOrBlank()) body.put("email", email.trim())
        val res = requestJson("/auth/me", method = "PATCH", body = body)
        return parseUser(res.getJSONObject("user"))
    }

    suspend fun updatePassword(currentPassword: String?, newPassword: String) {
        val body = JSONObject().put("newPassword", newPassword)
        if (!currentPassword.isNullOrBlank()) body.put("currentPassword", currentPassword)
        requestJson("/auth/password", method = "PATCH", body = body)
    }

    suspend fun setDefaultAddress(id: String): List<AddressModel> {
        requestJson("/auth/addresses/$id/default", method = "PATCH")
        return getAddresses()
    }

    suspend fun getAddresses(): List<AddressModel> {
        val res = requestJson("/auth/addresses")
        val arr = res.optJSONArray("addresses") ?: JSONArray()
        return List(arr.length()) { idx ->
            val a = arr.getJSONObject(idx)
            AddressModel(
                id = a.getString("id"),
                label = a.optString("label", "Home"),
                line1 = a.optString("line1"),
                city = a.optString("city"),
                district = a.optString("district"),
                pinCode = a.optString("pinCode"),
                isDefault = a.optBoolean("isDefault", false),
            )
        }
    }

    suspend fun addAddress(label: String, line1: String, city: String, district: String, pinCode: String): List<AddressModel> {
        requestJson(
            "/auth/addresses",
            method = "POST",
            body = JSONObject()
                .put("label", label.trim().ifBlank { "Home" })
                .put("line1", line1.trim())
                .put("city", city.trim())
                .put("district", district.trim().ifBlank { "Hooghly" })
                .put("pinCode", pinCode.trim()),
        )
        return getAddresses()
    }

    suspend fun deleteAddress(id: String): List<AddressModel> {
        requestJson("/auth/addresses/$id", method = "DELETE")
        return getAddresses()
    }

    suspend fun getCart(storefront: String): CartModel {
        val res = requestJson("/cart?storefront=${encode(storefront)}")
        return parseCart(res.getJSONObject("cart"))
    }

    suspend fun addToCart(productId: String, quantity: Int, storefront: String): CartModel {
        val res = requestJson(
            "/cart/items",
            method = "POST",
            body = JSONObject()
                .put("productId", productId)
                .put("quantity", quantity)
                .put("storefront", storefront),
        )
        return parseCart(res.getJSONObject("cart"))
    }

    suspend fun updateCartQty(productId: String, quantity: Int): CartModel {
        val res = requestJson(
            "/cart/items/$productId",
            method = "PATCH",
            body = JSONObject().put("quantity", quantity),
        )
        return parseCart(res.getJSONObject("cart"))
    }

    suspend fun applyCoupon(code: String): CartModel {
        val res = requestJson(
            "/cart/coupon",
            method = "POST",
            body = JSONObject().put("code", code.trim()),
        )
        return parseCart(res.getJSONObject("cart"))
    }

    suspend fun uploadPrescription(doctorName: String, fileUrl: String): String {
        val res = requestJson(
            "/prescriptions",
            method = "POST",
            body = JSONObject()
                .put("doctorName", doctorName.trim().ifBlank { "Dr. S. Mukherjee" })
                .put("fileUrl", fileUrl.trim().ifBlank { "https://subhone.in/rx-upload.jpg" })
                .put("fileType", "IMAGE"),
        )
        return res.getJSONObject("prescription").getString("id")
    }

    suspend fun placeOrder(
        storefront: String,
        paymentMethod: String,
        addressLine: String,
        city: String,
        district: String,
        pinCode: String,
        prescriptionId: String? = null,
    ): OrderModel {
        val body = JSONObject()
            .put("storefront", storefront)
            .put("paymentMethod", paymentMethod)
            .put(
                "deliveryAddress",
                JSONObject()
                    .put("line1", addressLine.trim())
                    .put("city", city.trim())
                    .put("district", district.trim().ifBlank { "Hooghly" })
                    .put("pinCode", pinCode.trim()),
            )
        if (!prescriptionId.isNullOrBlank()) {
            body.put("prescriptionId", prescriptionId)
        }
        val res = requestJson("/orders", method = "POST", body = body)
        return parseOrder(res.getJSONObject("order"))
    }

    suspend fun getOrders(): List<OrderModel> {
        val res = requestJson("/orders")
        val arr = res.optJSONArray("orders") ?: JSONArray()
        return List(arr.length()) { idx -> parseOrder(arr.getJSONObject(idx)) }
    }

    suspend fun getInvoice(orderId: String): InvoiceModel {
        val res = requestJson("/invoices/$orderId")
        val inv = res.getJSONObject("invoice")
        return InvoiceModel(
            invoiceNumber = inv.getString("invoiceNumber"),
            invoiceType = inv.optString("invoiceType", "RETAIL_BILL"),
            placeOfSupply = inv.optString("placeOfSupply", "West Bengal (19)"),
            subtotal = inv.optDouble("subtotal", 0.0),
            cgst = inv.optDouble("cgst", 0.0),
            sgst = inv.optDouble("sgst", 0.0),
            igst = inv.optDouble("igst", 0.0),
            totalAmount = inv.optDouble("totalAmount", 0.0),
            status = inv.optString("status", "ISSUED"),
        )
    }

    suspend fun cancelOrder(orderId: String) {
        requestJson(
            "/orders/$orderId/cancel",
            method = "POST",
            body = JSONObject().put("reason", "Cancelled by customer from Android app"),
        )
    }

    private fun parseUser(u: JSONObject): UserInfo {
        val cp = u.optJSONObject("customerProfile")
        return UserInfo(
            id = u.getString("id"),
            name = u.optString("name", "Customer"),
            mobile = u.optString("mobile"),
            email = u.optString("email").ifBlank { null },
            role = u.optString("role", "RETAIL_CUSTOMER"),
            kycStatus = u.optString("kycStatus", "APPROVED"),
            preferredStorefront = u.optString("preferredStorefront", "RETAIL"),
            consentMarketing = u.optBoolean("consentMarketing", false),
            hasPassword = u.optBoolean("hasPassword", true),
            loyaltyPoints = cp?.optInt("loyaltyPoints", 0) ?: 0,
            walletBalance = cp?.optDouble("walletBalance", 0.0) ?: 0.0,
        )
    }

    private fun parseCart(c: JSONObject): CartModel {
        val itemsArr = c.optJSONArray("items") ?: JSONArray()
        val items = List(itemsArr.length()) { idx ->
            val i = itemsArr.getJSONObject(idx)
            CartItemModel(
                id = i.optString("id"),
                productId = i.getString("productId"),
                name = i.optString("name"),
                unitRate = i.optDouble("unitRate", 0.0),
                quantity = i.optInt("quantity", 1),
                freeQty = i.optInt("freeQty", 0),
                gstRate = i.optDouble("gstRate", 12.0),
                taxAmount = i.optDouble("taxAmount", 0.0),
                lineTotal = i.optDouble("lineTotal", 0.0),
                prescriptionRequired = i.optBoolean("prescriptionRequired", false),
                coldChain = i.optBoolean("coldChain", false),
            )
        }
        val s = c.getJSONObject("summary")
        val gstArr = s.optJSONArray("gstBreakdown") ?: JSONArray()
        val gstBreakdown = List(gstArr.length()) { idx ->
            val g = gstArr.getJSONObject(idx)
            GstBreakdownItem(
                gstRate = g.optDouble("gstRate", 0.0),
                taxableAmount = g.optDouble("taxableAmount", 0.0),
                taxAmount = g.optDouble("taxAmount", 0.0),
            )
        }
        return CartModel(
            storefront = c.optString("storefront", "RETAIL"),
            couponCode = c.optString("couponCode").ifBlank { null },
            items = items,
            summary = CartSummary(
                subtotal = s.optDouble("subtotal", 0.0),
                discountTotal = s.optDouble("discountTotal", 0.0),
                taxTotal = s.optDouble("taxTotal", 0.0),
                gstBreakdown = gstBreakdown,
                deliveryCharge = s.optDouble("deliveryCharge", 0.0),
                grandTotal = s.optDouble("grandTotal", 0.0),
                prescriptionRequired = s.optBoolean("prescriptionRequired", false),
                coldChainRequired = s.optBoolean("coldChainRequired", false),
            ),
        )
    }

    private fun parseOrder(o: JSONObject): OrderModel {
        val itemsArr = o.optJSONArray("items") ?: JSONArray()
        val items = List(itemsArr.length()) { idx ->
            val i = itemsArr.getJSONObject(idx)
            val prod = i.optJSONObject("product")
            OrderItemModel(
                productName = prod?.optString("name") ?: i.optString("productName", "Medicine"),
                quantity = i.optInt("quantity", 1),
                unitRate = i.optDouble("unitRate", 0.0),
                gstRate = i.optDouble("gstRate", 12.0),
                lineTotal = i.optDouble("lineTotal", 0.0),
            )
        }
        val riderObj = o.optJSONObject("rider")
        val spObj = riderObj?.optJSONObject("staffProfile")
        val vType = spObj?.optString("vehicleType")?.ifBlank { null }
        val vNum = spObj?.optString("vehicleNumber")?.ifBlank { null }
        val vehicleSummary = listOfNotNull(vType, vNum).joinToString(" • ").ifBlank { null }

        return OrderModel(
            id = o.getString("id"),
            orderNumber = o.optString("orderNumber"),
            storefront = o.optString("storefront", "RETAIL"),
            status = o.optString("status", "CONFIRMED"),
            deliveryStatus = o.optString("deliveryStatus", "PENDING"),
            paymentMethod = o.optString("paymentMethod", "UPI"),
            paymentStatus = o.optString("paymentStatus", "PENDING"),
            grandTotal = o.optDouble("grandTotal", 0.0),
            deliveryOtp = o.optString("deliveryOtp").ifBlank { null },
            hasInvoice = o.has("invoice") && !o.isNull("invoice"),
            prescriptionStatus = o.optString("prescriptionStatus", "NOT_REQUIRED"),
            riderName = riderObj?.optString("name")?.ifBlank { null },
            riderMobile = riderObj?.optString("mobile")?.ifBlank { null },
            riderVehicle = vehicleSummary,
            createdAt = o.optString("createdAt"),
            items = items,
        )
    }

    suspend fun getOfferNotifications(storefront: String = "ALL"): List<OfferNotificationItem> {
        val res = requestJson("/catalogue/offer-notifications?storefront=${encode(storefront)}")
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

    suspend fun trackDelivery(orderId: String): DeliveryTrackingSnapshot {
        val res = requestJson("/delivery/$orderId/track")
        val riderObj = res.optJSONObject("rider")
        val locObj = res.optJSONObject("riderLocation") ?: JSONObject()
        val destObj = res.optJSONObject("destination") ?: JSONObject()
        return DeliveryTrackingSnapshot(
            orderId = res.optString("orderId", orderId),
            orderNumber = res.optString("orderNumber"),
            status = res.optString("status"),
            deliveryStatus = res.optString("deliveryStatus"),
            deliveryOtp = res.optString("deliveryOtp").ifBlank { null },
            riderName = riderObj?.optString("name")?.ifBlank { null },
            riderMobile = riderObj?.optString("mobile")?.ifBlank { null },
            vehicleType = riderObj?.optString("vehicleType")?.ifBlank { null },
            vehicleNumber = riderObj?.optString("vehicleNumber")?.ifBlank { null },
            riderLat = locObj.optDouble("lat", 22.7525),
            riderLng = locObj.optDouble("lng", 88.3421),
            riderUpdatedAt = locObj.optString("updatedAt").ifBlank { null },
            destinationLat = destObj.optDouble("lat", 22.7350),
            destinationLng = destObj.optDouble("lng", 88.3450),
            addressSummary = destObj.optString("addressSummary"),
            distanceKm = res.optDouble("distanceKm", 0.0),
            etaMinutes = res.optInt("etaMinutes", 5),
        )
    }

    private fun encode(v: String): String = URLEncoder.encode(v, "UTF-8")
}
