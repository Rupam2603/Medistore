package `in`.subhone.medistore.ui.screens

import android.graphics.Bitmap
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import coil.request.CachePolicy
import coil.request.ImageRequest
import coil.size.Size
import coil.transform.Transformation
import `in`.subhone.medistore.AppTab
import `in`.subhone.medistore.MainViewModel
import `in`.subhone.medistore.R
import `in`.subhone.medistore.data.ProductItem
import `in`.subhone.medistore.data.STORE_CATEGORIES
import `in`.subhone.medistore.formatMoney
import `in`.subhone.medistore.ui.theme.*
import kotlinx.coroutines.delay

@Composable
fun SubhOneTopBar(
    vm: MainViewModel,
    onRequestLocationPermission: () -> Unit,
) {
    val statusBarColor = runCatching {
        Color(android.graphics.Color.parseColor(vm.statusBarColorHex))
    }.getOrDefault(Color(0xFFEBDEFA))

    Surface(
        color = GlassSurface,
        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.85f)),
        shadowElevation = 2.dp,
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .windowInsetsTopHeight(WindowInsets.statusBars)
                    .background(statusBarColor),
            )
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Image(
                    painter = painterResource(id = R.drawable.subhone_logo),
                    contentDescription = "SubhOne Logo",
                    modifier = Modifier
                        .size(38.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(Color.White),
                    contentScale = ContentScale.Fit,
                )
                Column {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Text(
                            text = "SubhOne",
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 16.sp,
                            color = Slate900,
                        )
                        Surface(
                            color = if (vm.currentStorefront == "WHOLESALE") Color(0xFFEEF2FF) else Emerald50,
                            shape = RoundedCornerShape(50),
                        ) {
                            Text(
                                text = if (vm.currentStorefront == "WHOLESALE") "Wholesale" else "Retail",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = if (vm.currentStorefront == "WHOLESALE") Color(0xFF4338CA) else Emerald700,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
                            )
                        }
                    }
                    Text(
                        text = "PIN ${vm.pinCode} • ${vm.city}",
                        fontSize = 11.sp,
                        color = Slate500,
                    )
                }
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                // Offers & Deal Notifications Bell button
                FilledTonalIconButton(
                    onClick = {
                        vm.offersDialogOpen = true
                        vm.markOffersViewed()
                    },
                    colors = IconButtonDefaults.filledTonalIconButtonColors(
                        containerColor = Color.White,
                        contentColor = Slate700,
                    ),
                ) {
                    BadgedBox(
                        badge = {
                            if (vm.unreadOffersCount > 0 || vm.offerNotifications.isNotEmpty()) {
                                val badgeNum = if (vm.unreadOffersCount > 0) vm.unreadOffersCount else vm.offerNotifications.size
                                Badge(containerColor = Color(0xFFDC2626), contentColor = Color.White) {
                                    Text("$badgeNum", fontSize = 9.sp)
                                }
                            }
                        }
                    ) {
                        Icon(Icons.Outlined.Notifications, contentDescription = "Offers & Deals")
                    }
                }

                // Location icon button
                FilledTonalIconButton(
                    onClick = { vm.locationDialogOpen = true },
                    colors = IconButtonDefaults.filledTonalIconButtonColors(
                        containerColor = Color.White,
                        contentColor = if (vm.pinServiceable == true) Emerald600 else Slate700,
                    ),
                ) {
                    Icon(Icons.Outlined.LocationOn, contentDescription = "Delivery Location")
                }

                // Cart button with badge
                FilledTonalIconButton(
                    onClick = { vm.activeTab = AppTab.CART },
                    colors = IconButtonDefaults.filledTonalIconButtonColors(
                        containerColor = Slate900,
                        contentColor = Color.White,
                    ),
                ) {
                    BadgedBox(
                        badge = {
                            if (vm.cartItemCount > 0) {
                                Badge(containerColor = Emerald600, contentColor = Color.White) {
                                    Text("${vm.cartItemCount}", fontSize = 10.sp)
                                }
                            }
                        }
                    ) {
                        Icon(Icons.Outlined.ShoppingBag, contentDescription = "Cart")
                    }
                }
            }
        }
        }
    }

    if (vm.locationDialogOpen) {
        LocationDialog(
            vm = vm,
            onDetectGps = onRequestLocationPermission,
            onDismiss = { vm.locationDialogOpen = false },
        )
    }

    if (vm.offersDialogOpen) {
        AlertDialog(
            onDismissRequest = { vm.offersDialogOpen = false },
            containerColor = Color(0xF5F8FAFC),
            shape = RoundedCornerShape(24.dp),
            title = {
                Text("Offers & Deals Alerts", fontWeight = FontWeight.Bold, fontSize = 17.sp, color = Slate900)
            },
            text = {
                if (vm.offerNotifications.isEmpty()) {
                    Text(
                        text = "No new offer alerts right now. Check back soon for exclusive store deals!",
                        fontSize = 12.sp,
                        color = Slate500,
                    )
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        vm.offerNotifications.take(6).forEach { offer ->
                            Surface(
                                color = Color.White,
                                shape = RoundedCornerShape(16.dp),
                                border = BorderStroke(1.dp, Slate200),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column(
                                    modifier = Modifier.padding(12.dp),
                                    verticalArrangement = Arrangement.spacedBy(5.dp),
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Text(
                                            text = offer.badge ?: "OFFER",
                                            fontSize = 9.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = Emerald700,
                                        )
                                        if (!offer.promoCode.isNullOrBlank()) {
                                            Surface(color = Slate900, shape = RoundedCornerShape(6.dp)) {
                                                Text(
                                                    text = offer.promoCode,
                                                    fontSize = 10.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = Color.White,
                                                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                                                )
                                            }
                                        }
                                    }
                                    Text(offer.title, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Slate900)
                                    Text(offer.body, fontSize = 11.sp, color = Slate700)
                                    if (!offer.promoCode.isNullOrBlank() || !offer.category.isNullOrBlank()) {
                                        TextButton(
                                            onClick = { vm.applyOfferAlert(offer) },
                                            contentPadding = PaddingValues(0.dp),
                                        ) {
                                            Text(
                                                text = if (!offer.promoCode.isNullOrBlank()) "Apply Code & Shop ›" else "Browse Offer ›",
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = Emerald700,
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { vm.offersDialogOpen = false }) { Text("Close") }
            },
        )
    }
}

@Composable
private fun LocationDialog(
    vm: MainViewModel,
    onDetectGps: () -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Color.White,
        shape = RoundedCornerShape(24.dp),
        title = {
            Text("Delivery Location", fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedButton(
                    onClick = onDetectGps,
                    enabled = !vm.detectingGps,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    border = BorderStroke(1.dp, Emerald600.copy(alpha = 0.4f)),
                    colors = ButtonDefaults.outlinedButtonColors(
                        containerColor = Emerald50,
                        contentColor = Emerald700,
                    ),
                ) {
                    Icon(Icons.Outlined.MyLocation, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(if (vm.detectingGps) "Detecting GPS..." else "Use Current Location (GPS)", fontSize = 13.sp)
                }

                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    HorizontalDivider(modifier = Modifier.weight(1f), color = Slate200)
                    Text("OR ENTER PIN", fontSize = 10.sp, color = Slate500)
                    HorizontalDivider(modifier = Modifier.weight(1f), color = Slate200)
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = vm.pinCode,
                        onValueChange = { vm.pinCode = it },
                        placeholder = { Text("Enter PIN code", fontSize = 13.sp) },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(14.dp),
                    )
                    Button(
                        onClick = { vm.verifyPin(closeOnSuccess = true) },
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                    ) {
                        Text("Verify", fontSize = 13.sp)
                    }
                }

                if (vm.pinStatus.isNotBlank()) {
                    Text(
                        text = vm.pinStatus,
                        fontSize = 12.sp,
                        color = if (vm.pinServiceable == true) Emerald700 else Color(0xFFDC2626),
                    )
                }

                Text("Popular Hooghly PINs", fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = Slate500)
                val quickPins = listOf(
                    "712201" to "Serampore",
                    "712203" to "Mallickpara",
                    "712235" to "Konnagar",
                    "712248" to "Rishra",
                    "712258" to "Uttarpara",
                )
                quickPins.chunked(3).forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        row.forEach { (pin, area) ->
                            FilterChip(
                                selected = vm.pinCode == pin,
                                onClick = {
                                    vm.pinCode = pin
                                    vm.verifyPin(closeOnSuccess = true)
                                },
                                label = { Text("$pin $area", fontSize = 10.sp) },
                            )
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text("Close") }
        },
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StoreScreen(vm: MainViewModel, modifier: Modifier = Modifier) {
    PullToRefreshBox(
        isRefreshing = vm.isRefreshing,
        onRefresh = { vm.refreshStore(manual = true) },
        modifier = modifier.fillMaxSize(),
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
        // Search Bar at top
        item {
            OutlinedTextField(
                value = vm.searchQuery,
                onValueChange = {
                    vm.searchQuery = it
                    vm.loadProducts()
                },
                placeholder = { Text("Search medicines, salts, or brands...", fontSize = 13.sp) },
                leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                trailingIcon = {
                    if (vm.searchQuery.isNotBlank()) {
                        IconButton(onClick = {
                            vm.searchQuery = ""
                            vm.loadProducts()
                        }) {
                            Icon(Icons.Outlined.Close, contentDescription = "Clear")
                        }
                    }
                },
                singleLine = true,
                shape = RoundedCornerShape(24.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedContainerColor = Color.White,
                    unfocusedContainerColor = Color.White.copy(alpha = 0.88f),
                    focusedBorderColor = Emerald600,
                    unfocusedBorderColor = Slate200,
                ),
                modifier = Modifier.fillMaxWidth(),
            )
        }

        // Category Bar with modern icons
        item {
            LazyRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                contentPadding = PaddingValues(vertical = 2.dp),
            ) {
                items(STORE_CATEGORIES) { cat ->
                    val selected = vm.selectedCategory == cat.value
                    Surface(
                        onClick = {
                            vm.selectedCategory = cat.value
                            vm.loadProducts()
                        },
                        color = if (selected) Slate900 else GlassCard,
                        shape = RoundedCornerShape(50),
                        border = BorderStroke(1.dp, if (selected) Slate900 else Slate200),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(
                                imageVector = categoryIcon(cat.value),
                                contentDescription = null,
                                modifier = Modifier.size(15.dp),
                                tint = if (selected) Color.White else Emerald700,
                            )
                            Text(
                                text = cat.label,
                                fontSize = 12.sp,
                                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                                color = if (selected) Color.White else Slate700,
                            )
                        }
                    }
                }
            }
        }

        // Promotional Banners Slider
        if (vm.banners.isNotEmpty()) {
            item {
                val pagerState = rememberPagerState(pageCount = { vm.banners.size })
                LaunchedEffect(vm.banners.size) {
                    while (true) {
                        delay(4500)
                        if (vm.banners.size > 1) {
                            pagerState.animateScrollToPage((pagerState.currentPage + 1) % vm.banners.size)
                        }
                    }
                }
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    HorizontalPager(
                        state = pagerState,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(148.dp)
                            .clip(RoundedCornerShape(22.dp)),
                    ) { page ->
                        val banner = vm.banners[page]
                        Box(modifier = Modifier.fillMaxSize().background(Color(0xFFE2E8F0))) {
                            AsyncImage(
                                model = banner.imageUrl,
                                contentDescription = banner.title.ifBlank { "Promotional Offer" },
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxSize(),
                            )
                        }
                    }
                    if (vm.banners.size > 1) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.Center,
                        ) {
                            repeat(vm.banners.size) { i ->
                                val active = pagerState.currentPage == i
                                Box(
                                    modifier = Modifier
                                        .padding(horizontal = 3.dp)
                                        .height(6.dp)
                                        .width(if (active) 18.dp else 6.dp)
                                        .clip(CircleShape)
                                        .background(if (active) Slate900 else Slate200),
                                )
                            }
                        }
                    }
                }
            }
        }

        // Guest info banner (when unauthenticated)
        if (vm.user == null) {
            item {
                Surface(
                    color = Emerald50,
                    shape = RoundedCornerShape(18.dp),
                    border = BorderStroke(1.dp, Emerald600.copy(alpha = 0.25f)),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            text = "Add products freely. Sign in to place your order.",
                            fontSize = 12.sp,
                            color = Emerald700,
                            modifier = Modifier.weight(1f),
                        )
                        TextButton(onClick = { vm.authDialogOpen = true }) {
                            Text("Sign In", fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
                        }
                    }
                }
            }
        }

        if (vm.connectionError != null && vm.products.isEmpty()) {
            item {
                Surface(
                    color = GlassCard,
                    shape = RoundedCornerShape(20.dp),
                    border = BorderStroke(1.dp, Color(0xFFFCA5A5)),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Text(
                            text = "Unable to sync store right now",
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 14.sp,
                            color = Slate900,
                        )
                        Text(
                            text = vm.connectionError ?: "Check your connection and try again.",
                            fontSize = 12.sp,
                            color = Slate500,
                        )
                        Button(
                            onClick = { vm.retryConnection() },
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                        ) {
                            Text("Retry Sync", fontSize = 12.sp)
                        }
                    }
                }
            }
        }

        if (vm.isLoading && vm.products.isEmpty()) {
            item {
                Box(
                    modifier = Modifier.fillMaxWidth().padding(32.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    CircularProgressIndicator(color = Slate900)
                }
            }
        }

        val isFiltered = vm.selectedCategory != "ALL" || vm.searchQuery.isNotBlank()
        val isWholesale = vm.currentStorefront == "WHOLESALE"

        if (!isFiltered && vm.products.isNotEmpty()) {
            // Section 1: Everyday Essentials horizontal cards
            item {
                var essentialFilter by remember { mutableStateOf("ALL") }
                val essentials = remember(vm.products.toList(), essentialFilter) {
                    val base = if (essentialFilter == "ALL") vm.products else vm.products.filter { it.category == essentialFilter }
                    base.take(6)
                }
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Everyday Essentials", fontSize = 17.sp, fontWeight = FontWeight.Bold, color = Slate900)
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(
                            listOf(
                                "Top Picks" to "ALL",
                                "Pain Relief" to "Pain Relief",
                                "Skin Care" to "Skin Care",
                                "Wellness" to "Wellness",
                            )
                        ) { (label, value) ->
                            val selected = essentialFilter == value
                            FilterChip(
                                selected = selected,
                                onClick = { essentialFilter = value },
                                label = { Text(label, fontSize = 11.sp) },
                            )
                        }
                    }
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        items(essentials, key = { "ess_${it.id}" }) { product ->
                            CompactShowcaseProductCard(
                                product = product,
                                isWholesale = isWholesale,
                                qtyInCart = vm.activeCart?.items?.find { it.productId == product.id }?.quantity ?: 0,
                                onOpenDetails = { vm.selectedProduct = product },
                                onAdd = { vm.addToCart(product) },
                                onChangeQty = { next -> vm.updateCartQty(product.id, next) },
                            )
                        }
                    }
                    OutlinedButton(
                        onClick = { vm.selectedCategory = essentialFilter },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.dp, Emerald600.copy(alpha = 0.4f)),
                    ) {
                        Text("View All Products  ›", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Emerald700)
                    }
                }
            }

            // Promo Strip
            item {
                Surface(
                    color = Emerald50,
                    shape = RoundedCornerShape(16.dp),
                    border = BorderStroke(1.dp, Emerald600.copy(alpha = 0.25f)),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            text = "OFFER: Extra 10% OFF with SUBH10 above ₹299",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Emerald700,
                        )
                        TextButton(onClick = {
                            vm.couponCode = "SUBH10"
                            vm.activeTab = AppTab.CART
                        }) {
                            Text("Cart ›", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }

            // Section 2: Everything for Your Well-Being (Single-Line Side-Scrolling Categories)
            item {
                val tiles = listOf(
                    Triple("Skin Care", "Skin Care", "file:///android_asset/categories/cat-skin-care.jpg"),
                    Triple("Pain Relief", "Pain Relief", "file:///android_asset/categories/cat-pain-relief.jpg"),
                    Triple("Weight Loss", "Weight Loss", "file:///android_asset/categories/cat-weight-loss.jpg"),
                    Triple("Wellness", "Wellness", "file:///android_asset/categories/cat-wellness.jpg"),
                    Triple("Baby Care", "Baby Care", "file:///android_asset/categories/cat-baby-care.jpg"),
                    Triple("Women", "Women", "file:///android_asset/categories/cat-women.jpg"),
                    Triple("Men", "Men", "file:///android_asset/categories/cat-men.jpg"),
                    Triple("Diet", "Diet", "file:///android_asset/categories/cat-diet.jpg"),
                    Triple("Hair Care", "Hair Care", "file:///android_asset/categories/cat-hair-care.jpg"),
                    Triple("Medical Supplies", "Medical Supplies", "file:///android_asset/categories/cat-medical-supplies.jpg"),
                    Triple("Ayurveda", "Ayurveda", "file:///android_asset/categories/cat-ayurveda.jpg"),
                    Triple("Sexual Health", "Sexual Health", "file:///android_asset/categories/cat-sexual-health.jpg"),
                )
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Everything for Your Well-Being", fontSize = 17.sp, fontWeight = FontWeight.Bold, color = Slate900)
                    LazyRow(
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        contentPadding = PaddingValues(vertical = 2.dp),
                    ) {
                        items(tiles) { (label, catValue, assetImg) ->
                            Surface(
                                onClick = {
                                    vm.selectedCategory = catValue
                                    vm.loadProducts()
                                },
                                color = GlassCard,
                                shape = RoundedCornerShape(16.dp),
                                border = BorderStroke(1.dp, Slate200),
                                modifier = Modifier.width(114.dp),
                            ) {
                                Column(
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                ) {
                                    AsyncImage(
                                        model = assetImg,
                                        contentDescription = label,
                                        contentScale = ContentScale.Fit,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .aspectRatio(1f)
                                            .clip(RoundedCornerShape(topStart = 16.dp, topEnd = 16.dp))
                                            .background(Color.White),
                                    )
                                    Text(
                                        text = label,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = Slate900,
                                        textAlign = TextAlign.Center,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 7.dp),
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Section 3: In The Spotlight
            item {
                val spotlights = listOf(
                    Triple("Skin & Barrier Care", "Skin Care", "file:///android_asset/products/SKIN-CETAPHIL-125.jpg"),
                    Triple("Cold-Chain Diabetes", "Medical Supplies", "file:///android_asset/products/MED-LANTUS-PEN.jpg"),
                    Triple("Vitamins & Nutrition", "Wellness", "file:///android_asset/products/WELL-SUPRADYN-15.jpg"),
                )
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("In The Spotlight", fontSize = 17.sp, fontWeight = FontWeight.Bold, color = Slate900)
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        items(spotlights) { (title, catValue, img) ->
                            Surface(
                                onClick = {
                                    vm.selectedCategory = catValue
                                    vm.loadProducts()
                                },
                                shape = RoundedCornerShape(18.dp),
                                border = BorderStroke(1.dp, Color.White),
                                modifier = Modifier.width(210.dp),
                            ) {
                                Row(
                                    modifier = Modifier
                                        .background(Brush.linearGradient(listOf(Color(0xFFECFDF5), Color(0xFFE0F2FE))))
                                        .padding(12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("FEATURED", fontSize = 9.sp, fontWeight = FontWeight.Bold, color = Emerald700)
                                        Text(title, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Slate900, maxLines = 2)
                                    }
                                    SeamlessProductImage(
                                        imageUrl = img,
                                        contentDescription = title,
                                        modifier = Modifier.size(56.dp),
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Section 4: Lowest Prices & Best Deals
            item {
                val deals = remember(vm.products.toList()) {
                    vm.products.sortedByDescending { (it.mrp - it.retailPrice) / it.mrp }.take(6)
                }
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Lowest Prices & Value Picks", fontSize = 17.sp, fontWeight = FontWeight.Bold, color = Slate900)
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        items(deals, key = { "deal_${it.id}" }) { product ->
                            CompactShowcaseProductCard(
                                product = product,
                                isWholesale = isWholesale,
                                qtyInCart = vm.activeCart?.items?.find { it.productId == product.id }?.quantity ?: 0,
                                onOpenDetails = { vm.selectedProduct = product },
                                onAdd = { vm.addToCart(product) },
                                onChangeQty = { next -> vm.updateCartQty(product.id, next) },
                            )
                        }
                    }
                }
            }

            item {
                Text("All Medicines & Healthcare", fontSize = 17.sp, fontWeight = FontWeight.Bold, color = Slate900)
            }
        } else if (isFiltered) {
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = if (vm.selectedCategory != "ALL") vm.selectedCategory else "Search Results (${vm.products.size})",
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                        color = Slate900,
                    )
                    TextButton(onClick = {
                        vm.selectedCategory = "ALL"
                        vm.searchQuery = ""
                        vm.loadProducts()
                    }) {
                        Text("Reset Filter", fontSize = 12.sp)
                    }
                }
            }
        }

        items(vm.products, key = { it.id }, contentType = { "product" }) { product ->
            ProductCard(
                product = product,
                isWholesale = isWholesale,
                qtyInCart = vm.activeCart?.items?.find { it.productId == product.id }?.quantity ?: 0,
                onOpenDetails = { vm.selectedProduct = product },
                onAddToCart = { vm.addToCart(product) },
                onChangeQty = { next -> vm.updateCartQty(product.id, next) },
            )
        }

        // Dispatch Hub Near You Card at bottom
        if (vm.products.isNotEmpty()) {
            item {
                Surface(
                    color = GlassCard,
                    shape = RoundedCornerShape(22.dp),
                    border = BorderStroke(1.dp, Slate200),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Dispatch Hub Near You", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Slate900)
                        Text("SubhOne Pharmacy • ${vm.city}, ${vm.district}", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Emerald700)
                        Text("Delivering across 17 Hooghly PINs • Free above ₹149", fontSize = 11.sp, color = Slate500)
                    }
                }
            }
        }
        }
    }

    val detailProd = vm.selectedProduct
    if (detailProd != null) {
        val qty = vm.activeCart?.items?.find { it.productId == detailProd.id }?.quantity ?: 0
        val activePrice = if (vm.currentStorefront == "WHOLESALE" && detailProd.wholesalePrice != null) {
            detailProd.wholesalePrice
        } else {
            detailProd.retailPrice
        }
        val disc = if (detailProd.mrp > activePrice) (((detailProd.mrp - activePrice) / detailProd.mrp) * 100).toInt() else 0
        AlertDialog(
            onDismissRequest = { vm.selectedProduct = null },
            containerColor = Color(0xEBF4FAF8),
            shape = RoundedCornerShape(24.dp),
            title = {
                Text(detailProd.name, fontWeight = FontWeight.Bold, fontSize = 16.sp, color = Slate900)
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(140.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        if (!detailProd.imageUrl.isNullOrBlank()) {
                            SeamlessProductImage(
                                imageUrl = detailProd.imageUrl,
                                contentDescription = detailProd.name,
                                modifier = Modifier.fillMaxSize().padding(2.dp),
                            )
                        }
                    }
                    Text(detailProd.composition, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Emerald700)
                    Text("${detailProd.manufacturer} • ${detailProd.packSize}", fontSize = 11.sp, color = Slate500)
                    if (!detailProd.description.isNullOrBlank()) {
                        Text(detailProd.description, fontSize = 12.sp, color = Slate700)
                    }
                    Surface(
                        color = Color(0xFFF8FAFC),
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, Slate200),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Text("Storage: ${detailProd.storageConditions ?: "Store in a cool, dry place"}", fontSize = 11.sp, color = Slate700)
                            Text("Tax: GST ${detailProd.gstRate.toInt()}%${detailProd.hsnCode?.let { " • HSN $it" } ?: ""}", fontSize = 11.sp, color = Slate700)
                            Text("Policy: ${detailProd.returnPolicy ?: "7 days returnable if unopened"}", fontSize = 11.sp, color = Slate500)
                        }
                    }
                    Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("₹${formatMoney(activePrice)}", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = Slate900)
                        if (detailProd.mrp > activePrice) {
                            Text("₹${formatMoney(detailProd.mrp)}", fontSize = 12.sp, color = Slate500, textDecoration = TextDecoration.LineThrough)
                        }
                        if (disc > 0) {
                            Text("Save $disc%", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Emerald700)
                        }
                    }
                }
            },
            confirmButton = {
                if (detailProd.inStock) {
                    if (qty > 0) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            OutlinedButton(onClick = { vm.updateCartQty(detailProd.id, qty - 1) }) { Text("−") }
                            Text("$qty in Cart", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Button(
                                onClick = { vm.updateCartQty(detailProd.id, qty + 1) },
                                colors = ButtonDefaults.buttonColors(containerColor = Emerald600),
                            ) { Text("+") }
                        }
                    } else {
                        Button(
                            onClick = { vm.addToCart(detailProd) },
                            colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                        ) {
                            Text("Add to Cart")
                        }
                    }
                }
            },
            dismissButton = {
                TextButton(onClick = { vm.selectedProduct = null }) { Text("Close") }
            },
        )
    }
}

@Composable
private fun CompactShowcaseProductCard(
    product: ProductItem,
    isWholesale: Boolean,
    qtyInCart: Int,
    onOpenDetails: () -> Unit,
    onAdd: () -> Unit,
    onChangeQty: (Int) -> Unit,
) {
    val activePrice = if (isWholesale && product.wholesalePrice != null) product.wholesalePrice else product.retailPrice
    val discountPct = if (product.mrp > activePrice) (((product.mrp - activePrice) / product.mrp) * 100).toInt() else 0
    Surface(
        onClick = onOpenDetails,
        color = GlassCard,
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.78f)),
        shadowElevation = 0.dp,
        modifier = Modifier.width(154.dp),
    ) {
        Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(104.dp),
            ) {
                if (!product.imageUrl.isNullOrBlank()) {
                    SeamlessProductImage(
                        imageUrl = product.imageUrl,
                        contentDescription = product.name,
                        modifier = Modifier.fillMaxSize().padding(2.dp),
                    )
                }
                if (discountPct > 0) {
                    Surface(
                        color = Emerald600,
                        shape = RoundedCornerShape(6.dp),
                        modifier = Modifier.align(Alignment.TopStart).padding(6.dp),
                    ) {
                        Text(
                            text = "$discountPct% OFF",
                            fontSize = 9.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color.White,
                            modifier = Modifier.padding(horizontal = 5.dp, vertical = 2.dp),
                        )
                    }
                }
                if (product.inStock) {
                    if (qtyInCart > 0) {
                        Surface(
                            color = Emerald600,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.align(Alignment.BottomEnd).padding(6.dp),
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 3.dp),
                            ) {
                                Surface(onClick = { onChangeQty(qtyInCart - 1) }, color = Color.Transparent) {
                                    Text("−", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                }
                                Text("$qtyInCart", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                                Surface(onClick = { onChangeQty(qtyInCart + 1) }, color = Color.Transparent) {
                                    Text("+", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                }
                            }
                        }
                    } else {
                        Surface(
                            onClick = onAdd,
                            color = Color.White,
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, Emerald600),
                            modifier = Modifier.align(Alignment.BottomEnd).padding(6.dp),
                        ) {
                            Text(
                                text = "Add",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = Emerald700,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                            )
                        }
                    }
                }
            }

            Text(
                text = product.name,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = Slate900,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                lineHeight = 15.sp,
            )
            Text(
                text = product.packSize,
                fontSize = 10.sp,
                color = Slate500,
                maxLines = 1,
            )
            Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                Text("₹${formatMoney(activePrice)}", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Slate900)
                if (product.mrp > activePrice) {
                    Text(
                        text = "₹${product.mrp.toInt()}",
                        fontSize = 10.sp,
                        color = Slate500,
                        textDecoration = TextDecoration.LineThrough,
                    )
                }
            }
        }
    }
}

@Composable
private fun ProductCard(
    product: ProductItem,
    isWholesale: Boolean,
    qtyInCart: Int,
    onOpenDetails: () -> Unit,
    onAddToCart: () -> Unit,
    onChangeQty: (Int) -> Unit,
) {
    val activePrice = if (isWholesale && product.wholesalePrice != null) product.wholesalePrice else product.retailPrice
    Surface(
        onClick = onOpenDetails,
        color = GlassCard,
        shape = RoundedCornerShape(22.dp),
        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.78f)),
        shadowElevation = 0.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                modifier = Modifier.size(84.dp),
                contentAlignment = Alignment.Center,
            ) {
                if (!product.imageUrl.isNullOrBlank()) {
                    SeamlessProductImage(
                        imageUrl = product.imageUrl,
                        contentDescription = product.name,
                        modifier = Modifier.fillMaxSize().padding(2.dp),
                    )
                } else {
                    Icon(Icons.Outlined.Medication, contentDescription = null, tint = Emerald600)
                }
            }

            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        text = product.category,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Emerald700,
                    )
                    if (product.prescriptionRequired) {
                        Text(
                            text = "• Rx ${product.scheduleCategory ?: ""}",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Color(0xFFB45309),
                        )
                    }
                    if (product.coldChain) {
                        Text(
                            text = "• 2–8°C",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Color(0xFF0369A1),
                        )
                    }
                }

                Text(
                    text = product.name,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Slate900,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = "${product.genericName} • ${product.packSize}",
                    fontSize = 11.sp,
                    color = Slate500,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )

                Row(
                    modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column {
                        Row(
                            verticalAlignment = Alignment.Bottom,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Text(
                                text = "₹${formatMoney(activePrice)}",
                                fontSize = 16.sp,
                                fontWeight = FontWeight.Bold,
                                color = Slate900,
                            )
                            if (product.mrp > activePrice) {
                                Text(
                                    text = "₹${formatMoney(product.mrp)}",
                                    fontSize = 11.sp,
                                    color = Slate500,
                                    textDecoration = TextDecoration.LineThrough,
                                )
                            }
                        }
                        Text(
                            text = if (isWholesale && product.ptrRate != null) {
                                "PTR ₹${formatMoney(product.ptrRate)} • Stock ${product.availableStock ?: 0} • GST ${product.gstRate.toInt()}%"
                            } else {
                                "GST ${product.gstRate.toInt()}%"
                            },
                            fontSize = 10.sp,
                            color = Slate500,
                        )
                    }

                    if (product.inStock && qtyInCart > 0) {
                        Surface(
                            color = Emerald600,
                            shape = RoundedCornerShape(14.dp),
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                            ) {
                                Surface(onClick = { onChangeQty(qtyInCart - 1) }, color = Color.Transparent) {
                                    Text("−", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                                }
                                Text("$qtyInCart", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                Surface(onClick = { onChangeQty(qtyInCart + 1) }, color = Color.Transparent) {
                                    Text("+", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                                }
                            }
                        }
                    } else {
                        Button(
                            onClick = onAddToCart,
                            enabled = product.inStock,
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                        ) {
                            Text(
                                text = if (product.inStock) (if (isWholesale) "Add 10" else "Add") else "Out",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                    }
                }
            }
        }
    }
}

private fun categoryIcon(value: String): ImageVector = when (value) {
    "ALL" -> Icons.Outlined.GridView
    "Skin Care" -> Icons.Outlined.AutoAwesome
    "Pain Relief" -> Icons.Outlined.Medication
    "Weight Loss" -> Icons.Outlined.MonitorWeight
    "Wellness" -> Icons.Outlined.FavoriteBorder
    "Baby Care" -> Icons.Outlined.ChildCare
    "Women" -> Icons.Outlined.Spa
    "Men" -> Icons.Outlined.FitnessCenter
    "Diet" -> Icons.Outlined.Restaurant
    "Hair Care" -> Icons.Outlined.WaterDrop
    "Medical Supplies" -> Icons.Outlined.MedicalServices
    "Ayurveda" -> Icons.Outlined.Spa
    "Sexual Health" -> Icons.Outlined.FavoriteBorder
    else -> Icons.Outlined.LocalPharmacy
}

private object BorderWhiteFadeTransformation : Transformation {
    override val cacheKey: String = "border_white_fade_v1"

    override suspend fun transform(input: Bitmap, size: Size): Bitmap {
        val out = input.copy(Bitmap.Config.ARGB_8888, true)
        val w = out.width
        val h = out.height
        if (w <= 2 || h <= 2) return out

        val pixels = IntArray(w * h)
        out.getPixels(pixels, 0, w, 0, 0, w, h)
        val visited = BooleanArray(w * h)
        val queue = IntArray(w * h)
        var head = 0
        var tail = 0

        fun isNearWhite(px: Int): Boolean {
            val a = (px ushr 24) and 0xFF
            if (a < 20) return true
            val r = (px ushr 16) and 0xFF
            val g = (px ushr 8) and 0xFF
            val b = px and 0xFF
            return r >= 232 && g >= 232 && b >= 232
        }

        fun tryPush(idx: Int) {
            if (!visited[idx] && isNearWhite(pixels[idx])) {
                visited[idx] = true
                queue[tail++] = idx
            }
        }

        for (x in 0 until w) {
            tryPush(x)
            tryPush((h - 1) * w + x)
        }
        for (y in 0 until h) {
            tryPush(y * w)
            tryPush(y * w + (w - 1))
        }

        while (head < tail) {
            val idx = queue[head++]
            pixels[idx] = pixels[idx] and 0x00FFFFFF
            val x = idx % w
            val y = idx / w
            if (x > 0) tryPush(idx - 1)
            if (x < w - 1) tryPush(idx + 1)
            if (y > 0) tryPush(idx - w)
            if (y < h - 1) tryPush(idx + w)
        }

        out.setPixels(pixels, 0, w, 0, 0, w, h)
        return out
    }
}

@Composable
private fun SeamlessProductImage(
    imageUrl: String,
    contentDescription: String,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val request = remember(imageUrl) {
        ImageRequest.Builder(context)
            .data(imageUrl)
            .crossfade(120)
            .memoryCachePolicy(CachePolicy.ENABLED)
            .diskCachePolicy(CachePolicy.ENABLED)
            .transformations(BorderWhiteFadeTransformation)
            .build()
    }
    AsyncImage(
        model = request,
        contentDescription = contentDescription,
        contentScale = ContentScale.Fit,
        modifier = modifier,
    )
}
