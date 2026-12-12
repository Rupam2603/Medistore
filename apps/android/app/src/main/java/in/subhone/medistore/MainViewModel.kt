package `in`.subhone.medistore

import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Bundle
import android.os.Looper
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import `in`.subhone.medistore.data.*
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale
import kotlin.coroutines.resume
import kotlin.math.roundToLong

enum class AppTab { STORE, CART, ORDERS, ACCOUNT }

class MainViewModel(
    private val context: Context,
    private val scope: CoroutineScope,
) {
    private val api = ApiClient(context)
    private val guestPrefs = context.getSharedPreferences("subhone_guest_prefs", Context.MODE_PRIVATE)

    var activeTab by mutableStateOf(AppTab.STORE)
    var user by mutableStateOf<UserInfo?>(null)
    var isLoading by mutableStateOf(false)
    var isRefreshing by mutableStateOf(false)
    var lastCatalogueVersion by mutableStateOf("")
    var statusBarColorHex by mutableStateOf("#EBDEFA")
    var lightStatusBarIcons by mutableStateOf(true)
    var statusMessage by mutableStateOf<String?>(null)
    var errorMessage by mutableStateOf<String?>(null)
    var connectionError by mutableStateOf<String?>(null)

    // Storefront & Catalogue
    var searchQuery by mutableStateOf("")
    var selectedCategory by mutableStateOf("ALL")
    val products = mutableStateListOf<ProductItem>()
    val banners = mutableStateListOf<PromoBannerItem>()
    val offerNotifications = mutableStateListOf<OfferNotificationItem>()
    var offersDialogOpen by mutableStateOf(false)
    var unreadOffersCount by mutableStateOf(0)
    var selectedProduct by mutableStateOf<ProductItem?>(null)

    // Location (GPS & Manual PIN)
    var locationDialogOpen by mutableStateOf(false)
    var pinCode by mutableStateOf("712201")
    var addressLine by mutableStateOf("12 Station Road")
    var city by mutableStateOf("Serampore")
    var district by mutableStateOf("Hooghly")
    var pinStatus by mutableStateOf("")
    var pinServiceable by mutableStateOf<Boolean?>(null)
    var detectingGps by mutableStateOf(false)

    // Cart & Checkout
    private val guestItems = mutableStateListOf<CartItemModel>()
    var serverCart by mutableStateOf<CartModel?>(null)
    var couponCode by mutableStateOf("")
    var paymentMethod by mutableStateOf("UPI")
    var rxDoctor by mutableStateOf("")
    var rxFileUrl by mutableStateOf("")
    var rxFileName by mutableStateOf("")
    var rxId by mutableStateOf<String?>(null)

    // Orders & Account
    val orders = mutableStateListOf<OrderModel>()
    val activeTracking = mutableStateMapOf<String, DeliveryTrackingSnapshot>()
    val addresses = mutableStateListOf<AddressModel>()
    var selectedInvoice by mutableStateOf<InvoiceModel?>(null)
    var authDialogOpen by mutableStateOf(false)

    val currentStorefront: String
        get() = if (user?.isWholesaleCustomer == true) "WHOLESALE" else "RETAIL"

    val activeCart: CartModel?
        get() = if (user != null) serverCart else buildGuestCart()

    val cartItemCount: Int
        get() = activeCart?.items?.sumOf { it.quantity } ?: 0

    val activeOutForDeliveryOrder: OrderModel?
        get() = orders.firstOrNull {
            it.status == "OUT_FOR_DELIVERY" || it.deliveryStatus == "OUT_FOR_DELIVERY"
        } ?: orders.firstOrNull {
            it.status == "DISPATCHED" || !it.riderName.isNullOrBlank()
        }

    fun initialize() {
        loadGuestCartFromPrefs()
        scope.launch {
            if (api.token != null) {
                try {
                    user = api.getMe()
                } catch (_: Exception) {
                    api.token = null
                }
            }
            loadBanners()
            loadProducts()
            loadTheme()
            loadOfferNotifications()
            runCatching { api.getCatalogueVersion() }.onSuccess { lastCatalogueVersion = it }
            refreshCart()
            if (user != null) {
                loadOrders()
                loadAddresses()
            }
            // Live catalogue sync loop so new admin products appear automatically without app updates
            while (scope.isActive) {
                delay(8_000)
                syncIfCatalogueChanged()
                if (user != null && activeOutForDeliveryOrder != null) {
                    refreshActiveTracking()
                }
            }
        }
    }

    fun refreshStore(manual: Boolean = false) {
        scope.launch {
            if (manual) isRefreshing = true
            try {
                loadBanners()
                loadProducts(silent = true)
                loadTheme()
                loadOfferNotifications()
                runCatching { api.getCatalogueVersion() }.onSuccess { lastCatalogueVersion = it }
            } finally {
                if (manual) isRefreshing = false
            }
        }
    }

    fun syncIfCatalogueChanged() {
        scope.launch {
            try {
                val latestVersion = api.getCatalogueVersion()
                if (latestVersion.isNotBlank() && latestVersion != lastCatalogueVersion) {
                    lastCatalogueVersion = latestVersion
                    loadBanners()
                    loadProducts(silent = true)
                    loadTheme()
                    loadOfferNotifications()
                }
            } catch (_: Exception) {
            }
        }
    }

    fun retryConnection() {
        clearFeedback()
        connectionError = null
        loadBanners()
        loadProducts()
        refreshCart()
    }

    fun clearFeedback() {
        statusMessage = null
        errorMessage = null
    }

    fun loadTheme() {
        scope.launch {
            try {
                val (hex, lightIcons) = api.getMobileTheme()
                statusBarColorHex = hex
                lightStatusBarIcons = lightIcons
            } catch (_: Exception) {
            }
        }
    }

    fun loadBanners() {
        scope.launch {
            try {
                val list = api.getBanners()
                banners.clear()
                banners.addAll(list)
            } catch (_: Exception) {
            }
        }
    }

    fun loadOfferNotifications() {
        scope.launch {
            try {
                val list = api.getOfferNotifications(currentStorefront)
                offerNotifications.clear()
                offerNotifications.addAll(list)
                val seenBefore = OfferNotificationManager.getSeenIds(context)
                unreadOffersCount = list.count { !seenBefore.contains(it.id) }
                OfferNotificationManager.dispatchUnseenOffers(context, list)
            } catch (_: Exception) {
            }
        }
    }

    fun markOffersViewed() {
        OfferNotificationManager.markAllSeen(context, offerNotifications.toList())
        unreadOffersCount = 0
    }

    fun applyOfferAlert(offer: OfferNotificationItem) {
        offersDialogOpen = false
        markOffersViewed()
        if (!offer.promoCode.isNullOrBlank()) {
            couponCode = offer.promoCode
            if (user != null) {
                applyCoupon()
            } else {
                statusMessage = "Promo code ${offer.promoCode} ready — add products to cart!"
            }
        }
        if (!offer.category.isNullOrBlank()) {
            selectedCategory = offer.category
            loadProducts()
        }
        activeTab = AppTab.STORE
    }

    fun loadProducts(silent: Boolean = false) {
        scope.launch {
            if (!silent) isLoading = true
            try {
                val list = api.getProducts(currentStorefront, searchQuery, selectedCategory)
                products.clear()
                products.addAll(list)
                connectionError = null
            } catch (e: Exception) {
                val msg = e.message ?: "Unable to load medicines"
                connectionError = msg
                if (!silent) errorMessage = msg
            } finally {
                if (!silent) isLoading = false
            }
        }
    }

    fun refreshCart() {
        scope.launch {
            if (user == null) return@launch
            try {
                serverCart = api.getCart(currentStorefront)
            } catch (_: Exception) {
            }
        }
    }

    fun addToCart(product: ProductItem) {
        clearFeedback()
        if (user == null) {
            val rate = product.retailPrice
            val idx = guestItems.indexOfFirst { it.productId == product.id }
            if (idx >= 0) {
                val existing = guestItems[idx]
                val nextQty = existing.quantity + 1
                val sub = round2(existing.unitRate * nextQty)
                val tax = round2(sub * product.gstRate / 100.0)
                guestItems[idx] = existing.copy(
                    quantity = nextQty,
                    gstRate = product.gstRate,
                    taxAmount = tax,
                    lineTotal = round2(sub + tax),
                )
            } else {
                val tax = round2(rate * product.gstRate / 100.0)
                guestItems.add(
                    CartItemModel(
                        id = product.id,
                        productId = product.id,
                        name = product.name,
                        unitRate = rate,
                        quantity = 1,
                        gstRate = product.gstRate,
                        taxAmount = tax,
                        lineTotal = round2(rate + tax),
                        prescriptionRequired = product.prescriptionRequired,
                        coldChain = product.coldChain,
                    )
                )
            }
            saveGuestCartToPrefs()
            statusMessage = "Added ${product.name} to cart"
            return
        }

        scope.launch {
            try {
                val qty = if (currentStorefront == "WHOLESALE") 10 else 1
                serverCart = api.addToCart(product.id, qty, currentStorefront)
                statusMessage = "Added ${product.name} to cart"
            } catch (e: Exception) {
                errorMessage = e.message ?: "Could not add to cart"
            }
        }
    }

    fun updateCartQty(productId: String, quantity: Int) {
        clearFeedback()
        if (user == null) {
            val idx = guestItems.indexOfFirst { it.productId == productId }
            if (idx >= 0) {
                if (quantity <= 0) {
                    guestItems.removeAt(idx)
                } else {
                    val existing = guestItems[idx]
                    val sub = round2(existing.unitRate * quantity)
                    val tax = round2(sub * existing.gstRate / 100.0)
                    guestItems[idx] = existing.copy(
                        quantity = quantity,
                        taxAmount = tax,
                        lineTotal = round2(sub + tax),
                    )
                }
                saveGuestCartToPrefs()
            }
            return
        }

        scope.launch {
            try {
                serverCart = api.updateCartQty(productId, quantity.coerceAtLeast(0))
            } catch (e: Exception) {
                errorMessage = e.message
            }
        }
    }

    fun applyCoupon() {
        if (user == null) {
            errorMessage = "Please sign in to apply promo codes"
            authDialogOpen = true
            return
        }
        scope.launch {
            clearFeedback()
            try {
                serverCart = api.applyCoupon(couponCode)
                statusMessage = "Promo code applied"
            } catch (e: Exception) {
                errorMessage = e.message
            }
        }
    }

    fun attachPrescription() {
        if (user == null) {
            errorMessage = "Please sign in to attach a prescription"
            authDialogOpen = true
            return
        }
        scope.launch {
            clearFeedback()
            try {
                rxId = api.uploadPrescription(rxDoctor, rxFileUrl)
                statusMessage = "Prescription attached"
            } catch (e: Exception) {
                errorMessage = e.message ?: "Unable to attach prescription"
            }
        }
    }

    fun verifyPin(closeOnSuccess: Boolean = false) {
        scope.launch {
            try {
                val result = api.verifyPin(pinCode)
                pinCode = result.pinCode
                if (result.city.isNotBlank()) city = result.city
                if (result.district.isNotBlank()) district = result.district
                pinServiceable = result.serviceable
                pinStatus = result.statusMessage
                if (result.serviceable && closeOnSuccess) {
                    locationDialogOpen = false
                    statusMessage = result.statusMessage
                }
            } catch (e: Exception) {
                pinServiceable = false
                pinStatus = e.message ?: "Unable to verify PIN right now."
            }
        }
    }

    @SuppressLint("MissingPermission")
    fun detectGpsFromDevice() {
        detectingGps = true
        scope.launch {
            try {
                val lm = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
                val providersToTry = buildList {
                    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S &&
                        lm.isProviderEnabled(LocationManager.FUSED_PROVIDER)
                    ) {
                        add(LocationManager.FUSED_PROVIDER)
                    }
                    if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                        add(LocationManager.GPS_PROVIDER)
                    }
                    if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                        add(LocationManager.NETWORK_PROVIDER)
                    }
                }

                if (providersToTry.isEmpty()) {
                    pinServiceable = false
                    pinStatus = "Location (GPS) is turned off on your phone. Please enable Location or enter PIN manually."
                    return@launch
                }

                // Prefer an ultra-fresh, high-accuracy cached fix first
                val thirtySecondsAgo = System.currentTimeMillis() - 30_000L
                var bestLocation: Location? = null
                for (provider in providersToTry) {
                    val loc = lm.getLastKnownLocation(provider)
                    if (loc != null && loc.time >= thirtySecondsAgo && loc.accuracy <= 45f) {
                        if (bestLocation == null || loc.accuracy < bestLocation.accuracy) {
                            bestLocation = loc
                        }
                    }
                }

                // Actively sample GPS + Network providers to capture exact satellite coordinates
                if (bestLocation == null) {
                    bestLocation = awaitBestLocation(lm, providersToTry)
                }

                // Final cached fallback if satellites couldn't lock indoors
                if (bestLocation == null) {
                    for (provider in providersToTry + LocationManager.PASSIVE_PROVIDER) {
                        if (lm.isProviderEnabled(provider)) {
                            val loc = lm.getLastKnownLocation(provider)
                            if (loc != null && (bestLocation == null || loc.accuracy < bestLocation.accuracy)) {
                                bestLocation = loc
                            }
                        }
                    }
                }

                if (bestLocation == null) {
                    pinServiceable = false
                    pinStatus = "Unable to acquire GPS fix right now. Please enter your PIN code manually."
                    return@launch
                }

                val result = api.reverseGeocode(bestLocation.latitude, bestLocation.longitude)
                if (result.pinCode.isNotBlank()) pinCode = result.pinCode
                if (result.addressLine.isNotBlank()) addressLine = result.addressLine
                if (result.city.isNotBlank()) city = result.city
                if (result.district.isNotBlank()) district = result.district
                pinServiceable = result.serviceable

                val accMeters = bestLocation.accuracy.toInt()
                val placePrefix = if (result.addressLine.isNotBlank()) "${result.addressLine} • " else ""
                pinStatus = "${placePrefix}${result.statusMessage} (±${accMeters}m)"
            } catch (e: Exception) {
                pinServiceable = false
                pinStatus = e.message ?: "Unable to detect GPS location."
            } finally {
                detectingGps = false
            }
        }
    }

    @SuppressLint("MissingPermission")
    private suspend fun awaitBestLocation(lm: LocationManager, providers: List<String>): Location? {
        var best: Location? = null
        val handler = android.os.Handler(Looper.getMainLooper())
        val listeners = mutableListOf<LocationListener>()

        withTimeoutOrNull(6500L) {
            suspendCancellableCoroutine<Location?> { cont ->
                var resolved = false
                fun finish(loc: Location?) {
                    if (resolved) return
                    resolved = true
                    listeners.forEach { lm.removeUpdates(it) }
                    if (cont.isActive) cont.resume(loc)
                }

                val timeoutFallback = Runnable {
                    finish(best)
                }
                handler.postDelayed(timeoutFallback, 6000L)

                for (provider in providers) {
                    val listener = object : LocationListener {
                        override fun onLocationChanged(location: Location) {
                            val currentBest = best
                            if (currentBest == null || location.accuracy <= currentBest.accuracy) {
                                best = location
                            }
                            if (location.accuracy <= 45f) {
                                handler.removeCallbacks(timeoutFallback)
                                finish(location)
                            }
                        }

                        @Deprecated("Deprecated in Android API")
                        override fun onStatusChanged(p: String?, status: Int, extras: Bundle?) {}
                    }
                    listeners.add(listener)
                    try {
                        lm.requestLocationUpdates(provider, 0L, 0f, listener, Looper.getMainLooper())
                    } catch (_: Exception) {
                    }
                }

                cont.invokeOnCancellation {
                    handler.removeCallbacks(timeoutFallback)
                    listeners.forEach { lm.removeUpdates(it) }
                }
            }
        }
        listeners.forEach { lm.removeUpdates(it) }
        return best
    }

    fun placeOrder() {
        if (user == null) {
            errorMessage = "Please sign in to place your order"
            authDialogOpen = true
            return
        }
        scope.launch {
            clearFeedback()
            isLoading = true
            try {
                val order = api.placeOrder(
                    storefront = currentStorefront,
                    paymentMethod = paymentMethod,
                    addressLine = addressLine,
                    city = city,
                    district = district,
                    pinCode = pinCode,
                    prescriptionId = rxId,
                )
                rxId = null
                statusMessage = "Order ${order.orderNumber} placed! OTP: ${order.deliveryOtp ?: "N/A"}"
                refreshCart()
                loadOrders()
                activeTab = AppTab.ORDERS
            } catch (e: Exception) {
                errorMessage = e.message ?: "Order failed"
            } finally {
                isLoading = false
            }
        }
    }

    fun loadOrders() {
        if (user == null) return
        scope.launch {
            try {
                val list = api.getOrders()
                orders.clear()
                orders.addAll(list)
                refreshActiveTracking()
            } catch (_: Exception) {
            }
        }
    }

    fun refreshActiveTracking(targetOrderId: String? = null) {
        if (user == null) return
        val ids = if (targetOrderId != null) {
            listOf(targetOrderId)
        } else {
            orders
                .filter {
                    it.status == "OUT_FOR_DELIVERY" ||
                        it.deliveryStatus == "OUT_FOR_DELIVERY" ||
                        it.status == "DISPATCHED" ||
                        !it.riderName.isNullOrBlank()
                }
                .map { it.id }
        }
        if (ids.isEmpty()) return
        scope.launch {
            ids.forEach { id ->
                runCatching { api.trackDelivery(id) }.onSuccess { snap ->
                    activeTracking[id] = snap
                }
            }
        }
    }

    fun cancelOrder(orderId: String) {
        scope.launch {
            clearFeedback()
            try {
                api.cancelOrder(orderId)
                statusMessage = "Order cancelled"
                loadOrders()
            } catch (e: Exception) {
                errorMessage = e.message
            }
        }
    }

    fun loadAddresses() {
        if (user == null) return
        scope.launch {
            try {
                val list = api.getAddresses()
                addresses.clear()
                addresses.addAll(list)
            } catch (_: Exception) {
            }
        }
    }

    fun loadInvoice(orderId: String) {
        scope.launch {
            clearFeedback()
            try {
                selectedInvoice = api.getInvoice(orderId)
            } catch (e: Exception) {
                errorMessage = e.message ?: "Invoice not generated yet"
            }
        }
    }

    fun updateProfile(name: String, email: String?, consentMarketing: Boolean) {
        scope.launch {
            clearFeedback()
            try {
                user = api.updateProfile(name, email, consentMarketing)
                statusMessage = "Profile updated"
            } catch (e: Exception) {
                errorMessage = e.message
            }
        }
    }

    fun updatePassword(currentPassword: String?, newPassword: String, onSuccess: () -> Unit) {
        scope.launch {
            clearFeedback()
            try {
                api.updatePassword(currentPassword, newPassword)
                user = api.getMe()
                onSuccess()
                statusMessage = "Password updated"
            } catch (e: Exception) {
                errorMessage = e.message ?: "Unable to update password"
            }
        }
    }

    fun setDefaultAddress(id: String) {
        scope.launch {
            clearFeedback()
            try {
                val list = api.setDefaultAddress(id)
                addresses.clear()
                addresses.addAll(list)
                statusMessage = "Default address updated"
            } catch (e: Exception) {
                errorMessage = e.message
            }
        }
    }

    fun addAddress(label: String, line1: String, addrCity: String, addrDistrict: String, addrPin: String) {
        scope.launch {
            clearFeedback()
            try {
                val list = api.addAddress(label, line1, addrCity, addrDistrict, addrPin)
                addresses.clear()
                addresses.addAll(list)
                statusMessage = "Saved address added"
            } catch (e: Exception) {
                errorMessage = e.message
            }
        }
    }

    fun deleteAddress(id: String) {
        scope.launch {
            clearFeedback()
            try {
                val list = api.deleteAddress(id)
                addresses.clear()
                addresses.addAll(list)
                statusMessage = "Address removed"
            } catch (e: Exception) {
                errorMessage = e.message
            }
        }
    }

    fun signInWithPassword(email: String, password: String, onDone: (String?) -> Unit) {
        scope.launch {
            try {
                val loggedIn = api.loginWithPassword(email, password)
                onAuthenticated(loggedIn)
                onDone(null)
            } catch (e: Exception) {
                onDone(e.message ?: "Login failed")
            }
        }
    }

    fun registerWithPassword(
        name: String,
        mobile: String,
        email: String,
        password: String,
        accountType: String,
        onDone: (String?) -> Unit,
    ) {
        scope.launch {
            try {
                val created = api.registerWithPassword(name, mobile, email, password, accountType)
                onAuthenticated(created)
                onDone(null)
            } catch (e: Exception) {
                onDone(e.message ?: "Registration failed")
            }
        }
    }

    fun sendOtp(mobile: String, onResult: (String?, String?) -> Unit) {
        scope.launch {
            try {
                val demoOtp = api.sendOtp(mobile)
                onResult(demoOtp, null)
            } catch (e: Exception) {
                onResult(null, e.message ?: "Failed to send OTP")
            }
        }
    }

    fun verifyOtp(mobile: String, otp: String, onDone: (String?) -> Unit) {
        scope.launch {
            try {
                val loggedIn = api.loginWithOtp(mobile, otp)
                onAuthenticated(loggedIn)
                onDone(null)
            } catch (e: Exception) {
                onDone(e.message ?: "OTP verification failed")
            }
        }
    }

    private suspend fun onAuthenticated(loggedIn: UserInfo) {
        user = loggedIn
        authDialogOpen = false
        if (!loggedIn.isWholesaleCustomer && guestItems.isNotEmpty()) {
            for (item in guestItems) {
                try {
                    api.addToCart(item.productId, item.quantity, "RETAIL")
                } catch (_: Exception) {
                }
            }
            guestItems.clear()
            saveGuestCartToPrefs()
        }
        statusMessage = "Welcome, ${loggedIn.name}"
        loadProducts()
        refreshCart()
        loadOrders()
        loadAddresses()
    }

    fun logout() {
        api.token = null
        user = null
        serverCart = null
        rxId = null
        orders.clear()
        addresses.clear()
        activeTab = AppTab.STORE
        statusMessage = "Signed out"
        loadProducts()
    }

    private fun saveGuestCartToPrefs() {
        val arr = JSONArray()
        for (i in guestItems) {
            arr.put(
                JSONObject()
                    .put("id", i.id)
                    .put("productId", i.productId)
                    .put("name", i.name)
                    .put("unitRate", i.unitRate)
                    .put("quantity", i.quantity)
                    .put("gstRate", i.gstRate)
                    .put("taxAmount", i.taxAmount)
                    .put("lineTotal", i.lineTotal)
                    .put("prescriptionRequired", i.prescriptionRequired)
                    .put("coldChain", i.coldChain)
            )
        }
        guestPrefs.edit().putString("guest_cart", arr.toString()).apply()
    }

    private fun loadGuestCartFromPrefs() {
        val raw = guestPrefs.getString("guest_cart", null) ?: return
        try {
            val arr = JSONArray(raw)
            guestItems.clear()
            for (idx in 0 until arr.length()) {
                val o = arr.getJSONObject(idx)
                guestItems.add(
                    CartItemModel(
                        id = o.optString("id"),
                        productId = o.getString("productId"),
                        name = o.getString("name"),
                        unitRate = o.getDouble("unitRate"),
                        quantity = o.getInt("quantity"),
                        gstRate = o.getDouble("gstRate"),
                        taxAmount = o.getDouble("taxAmount"),
                        lineTotal = o.getDouble("lineTotal"),
                        prescriptionRequired = o.optBoolean("prescriptionRequired", false),
                        coldChain = o.optBoolean("coldChain", false),
                    )
                )
            }
        } catch (_: Exception) {
        }
    }

    private fun buildGuestCart(): CartModel? {
        if (guestItems.isEmpty()) return null
        val subtotal = round2(guestItems.sumOf { it.unitRate * it.quantity })
        val taxTotal = round2(guestItems.sumOf { it.taxAmount })
        val delivery = if (subtotal > 149.0) 0.0 else 30.0
        val breakdown = guestItems
            .groupBy { it.gstRate }
            .toSortedMap()
            .map { (rate, list) ->
                val taxable = round2(list.sumOf { it.unitRate * it.quantity })
                val tax = round2(list.sumOf { it.taxAmount })
                GstBreakdownItem(gstRate = rate, taxableAmount = taxable, taxAmount = tax)
            }
        return CartModel(
            storefront = "RETAIL",
            items = guestItems.toList(),
            summary = CartSummary(
                subtotal = subtotal,
                discountTotal = 0.0,
                taxTotal = taxTotal,
                gstBreakdown = breakdown,
                deliveryCharge = delivery,
                grandTotal = round2(subtotal + taxTotal + delivery),
                prescriptionRequired = guestItems.any { it.prescriptionRequired },
                coldChainRequired = guestItems.any { it.coldChain },
            ),
        )
    }
}

fun round2(value: Double): Double = (value * 100.0).roundToLong() / 100.0

fun formatMoney(value: Double): String = String.format(Locale.US, "%.2f", value)
