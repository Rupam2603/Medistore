package `in`.subhone.medistore.admin

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.subhone.medistore.admin.data.OpsTab
import `in`.subhone.medistore.admin.ui.screens.*
import `in`.subhone.medistore.admin.ui.theme.*

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            SubhOneOpsTheme {
                SubhOneOpsAndroidApp()
            }
        }
    }
}

@Composable
fun SubhOneOpsAndroidApp() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val vm = remember { AdminViewModel(context.applicationContext, scope) }
    val snackbarHostState = remember { SnackbarHostState() }
    val locationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { }

    LaunchedEffect(Unit) {
        vm.initialize()
    }

    LaunchedEffect(vm.adminUser?.role) {
        if (vm.adminUser?.role == "DELIVERY_STAFF") {
            val fineOk = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            val coarseOk = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
            if (!fineOk && !coarseOk) {
                locationPermissionLauncher.launch(
                    arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
                )
            }
        }
    }

    LaunchedEffect(vm.statusMessage, vm.errorMessage) {
        val msg = vm.errorMessage ?: vm.statusMessage
        if (!msg.isNullOrBlank()) {
            snackbarHostState.showSnackbar(msg)
            vm.clearFeedback()
        }
    }

    if (vm.initializing) {
        Box(
            modifier = Modifier.fillMaxSize().background(Slate950),
            contentAlignment = Alignment.Center,
        ) {
            CircularProgressIndicator(color = Color.White)
        }
        return
    }

    val currentUser = vm.adminUser
    if (currentUser == null) {
        Scaffold(snackbarHost = { SnackbarHost(snackbarHostState) }) { padding ->
            Box(modifier = Modifier.padding(padding)) {
                AdminLoginScreen(vm)
            }
        }
        return
    }

    val visibleTabs = vm.visibleTabs

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            Surface(
                color = Slate950,
                shadowElevation = 4.dp,
            ) {
                Column(modifier = Modifier.statusBarsPadding()) {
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
                            modifier = Modifier.weight(1f),
                        ) {
                            Image(
                                painter = painterResource(id = R.drawable.subhone_logo),
                                contentDescription = "SubhOne Ops",
                                contentScale = ContentScale.Fit,
                                modifier = Modifier
                                    .size(34.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(Color.White)
                                    .padding(2.dp),
                            )
                            Column {
                                Text(
                                    text = "SubhOne Ops",
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White,
                                )
                                Text(
                                    text = "${currentUser.name} • ${currentUser.role.replace("_", " ")}",
                                    fontSize = 11.sp,
                                    color = Color(0xFF94A3B8),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }

                        IconButton(onClick = { vm.loadActiveTab() }, enabled = !vm.busy) {
                            Icon(
                                imageVector = Icons.Outlined.Refresh,
                                contentDescription = "Refresh",
                                tint = Color.White,
                            )
                        }
                    }

                    if (vm.busy) {
                        LinearProgressIndicator(
                            modifier = Modifier.fillMaxWidth().height(2.dp),
                            color = Indigo600,
                            trackColor = Color.White.copy(alpha = 0.1f),
                        )
                    }
                }
            }
        },
        bottomBar = {
            Surface(
                color = Color.White,
                shadowElevation = 8.dp,
                modifier = Modifier.navigationBarsPadding(),
            ) {
                LazyRow(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 10.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    items(visibleTabs) { tab ->
                        val selected = vm.activeTab == tab
                        Surface(
                            onClick = { vm.selectTab(tab) },
                            color = if (selected) Slate900 else Slate100,
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(1.dp, if (selected) Slate900 else Slate200),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Icon(
                                    imageVector = tabIcon(tab),
                                    contentDescription = tab.label,
                                    tint = if (selected) Color.White else Slate700,
                                    modifier = Modifier.size(16.dp),
                                )
                                Text(
                                    text = tab.label,
                                    fontSize = 11.sp,
                                    fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                                    color = if (selected) Color.White else Slate700,
                                )
                            }
                        }
                    }
                }
            }
        },
    ) { padding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .background(Brush.verticalGradient(listOf(BgStart, BgEnd))),
        ) {
            when (vm.activeTab) {
                OpsTab.OVERVIEW -> OverviewScreen(vm)
                OpsTab.PRODUCTS -> ProductsScreen(vm)
                OpsTab.ORDERS -> OrdersScreen(vm)
                OpsTab.RX -> PrescriptionsScreen(vm)
                OpsTab.INVENTORY -> InventoryScreen(vm)
                OpsTab.WHOLESALE -> WholesaleScreen(vm)
                OpsTab.BANNERS -> BannersScreen(vm)
                OpsTab.STAFF -> StaffScreen(vm)
                OpsTab.ACCOUNT -> AccountAndAuditScreen(vm)
            }
        }
    }
}

private fun tabIcon(tab: OpsTab): ImageVector = when (tab) {
    OpsTab.OVERVIEW -> Icons.Outlined.Assessment
    OpsTab.PRODUCTS -> Icons.Outlined.AddBusiness
    OpsTab.ORDERS -> Icons.Outlined.LocalShipping
    OpsTab.RX -> Icons.Outlined.FactCheck
    OpsTab.INVENTORY -> Icons.Outlined.Inventory2
    OpsTab.WHOLESALE -> Icons.Outlined.Business
    OpsTab.BANNERS -> Icons.Outlined.Campaign
    OpsTab.STAFF -> Icons.Outlined.Badge
    OpsTab.ACCOUNT -> Icons.Outlined.ManageAccounts
}
