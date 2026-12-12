package `in`.subhone.medistore

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ReceiptLong
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material.icons.outlined.Storefront
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import `in`.subhone.medistore.ui.screens.*
import `in`.subhone.medistore.ui.theme.*

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            SubhOneTheme {
                SubhOneAndroidApp()
            }
        }
    }
}

@Composable
fun SubhOneAndroidApp() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val vm = remember { MainViewModel(context.applicationContext, scope) }
    val snackbarHostState = remember { SnackbarHostState() }
    val view = LocalView.current

    SideEffect {
        val window = (view.context as? Activity)?.window
        if (window != null) {
            val parsedColor = runCatching {
                android.graphics.Color.parseColor(vm.statusBarColorHex)
            }.getOrDefault(android.graphics.Color.parseColor("#EBDEFA"))
            @Suppress("DEPRECATION")
            window.statusBarColor = parsedColor
            WindowCompat.getInsetsController(window, view).isAppearanceLightStatusBars = vm.lightStatusBarIcons
        }
    }

    LaunchedEffect(Unit) {
        OfferNotificationManager.ensureChannel(context.applicationContext)
        OfferNotificationManager.scheduleBackgroundSync(context.applicationContext)
        vm.initialize()
        val launchIntent = (context as? Activity)?.intent
        val promoFromNotif = launchIntent?.getStringExtra("offer_promo_code")
        val catFromNotif = launchIntent?.getStringExtra("offer_category")
        if (!promoFromNotif.isNullOrBlank()) {
            vm.couponCode = promoFromNotif
            vm.statusMessage = "Offer code $promoFromNotif loaded from notification!"
        }
        if (!catFromNotif.isNullOrBlank()) {
            vm.selectedCategory = catFromNotif
            vm.loadProducts()
        }
    }

    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            vm.loadOfferNotifications()
        }
    }

    LaunchedEffect(Unit) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }

    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                vm.syncIfCatalogueChanged()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    LaunchedEffect(vm.statusMessage, vm.errorMessage) {
        val msg = vm.errorMessage ?: vm.statusMessage
        if (!msg.isNullOrBlank()) {
            snackbarHostState.showSnackbar(msg)
            vm.clearFeedback()
        }
    }

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val granted = grants[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            grants[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (granted) {
            vm.detectGpsFromDevice()
        } else {
            vm.pinServiceable = false
            vm.pinStatus = "Location permission denied. Please enter your PIN code manually."
        }
    }

    val requestGpsOrDetect = {
        val fineGranted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val coarseGranted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED

        if (fineGranted || coarseGranted) {
            vm.detectGpsFromDevice()
        } else {
            locationPermissionLauncher.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION,
                )
            )
        }
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            SubhOneTopBar(vm = vm, onRequestLocationPermission = requestGpsOrDetect)
        },
        bottomBar = {
            NavigationBar(containerColor = Color.White.copy(alpha = 0.94f)) {
                NavigationBarItem(
                    selected = vm.activeTab == AppTab.STORE,
                    onClick = { vm.activeTab = AppTab.STORE },
                    icon = { Icon(Icons.Outlined.Storefront, contentDescription = "Store") },
                    label = { Text("Store", fontSize = 11.sp) },
                )
                NavigationBarItem(
                    selected = vm.activeTab == AppTab.CART,
                    onClick = { vm.activeTab = AppTab.CART },
                    icon = {
                        BadgedBox(badge = {
                            if (vm.cartItemCount > 0) {
                                Badge(containerColor = Emerald600, contentColor = Color.White) {
                                    Text("${vm.cartItemCount}")
                                }
                            }
                        }) {
                            Icon(Icons.Outlined.ShoppingBag, contentDescription = "Cart")
                        }
                    },
                    label = { Text("Cart", fontSize = 11.sp) },
                )
                NavigationBarItem(
                    selected = vm.activeTab == AppTab.ORDERS,
                    onClick = {
                        vm.activeTab = AppTab.ORDERS
                        vm.loadOrders()
                    },
                    icon = { Icon(Icons.AutoMirrored.Outlined.ReceiptLong, contentDescription = "Orders") },
                    label = { Text("Orders", fontSize = 11.sp) },
                )
                NavigationBarItem(
                    selected = vm.activeTab == AppTab.ACCOUNT,
                    onClick = {
                        vm.activeTab = AppTab.ACCOUNT
                        if (vm.user != null) vm.loadAddresses()
                    },
                    icon = { Icon(Icons.Outlined.Person, contentDescription = "Account") },
                    label = { Text(vm.user?.name?.split(" ")?.firstOrNull() ?: "Account", fontSize = 11.sp) },
                )
            }
        },
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Brush.verticalGradient(listOf(BgStart, BgEnd)))
                .padding(innerPadding),
        ) {
            Column(modifier = Modifier.fillMaxWidth()) {
                when (vm.activeTab) {
                    AppTab.STORE -> StoreScreen(vm = vm)
                    AppTab.CART -> CartScreen(vm = vm, onRequestLocationPermission = requestGpsOrDetect)
                    AppTab.ORDERS -> OrdersScreen(vm = vm)
                    AppTab.ACCOUNT -> AccountScreen(vm = vm)
                }
            }
        }
    }

    if (vm.authDialogOpen) {
        AuthDialog(vm = vm, onDismiss = { vm.authDialogOpen = false })
    }
}
