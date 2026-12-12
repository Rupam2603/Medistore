package `in`.subhone.medistore.admin.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import `in`.subhone.medistore.admin.AdminViewModel
import `in`.subhone.medistore.admin.data.AdminProductItem
import `in`.subhone.medistore.admin.ui.theme.*
import org.json.JSONObject

private val PRODUCT_CATEGORY_OPTIONS = listOf(
    "ALL",
    "Skin Care",
    "Pain Relief",
    "Weight Loss",
    "Wellness",
    "Baby Care",
    "Women",
    "Men",
    "Diet",
    "Hair Care",
    "Medical Supplies",
    "Ayurveda",
    "Sexual Health",
)

@Composable
fun ProductsScreen(vm: AdminViewModel) {
    var editingProduct by remember { mutableStateOf<AdminProductItem?>(null) }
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
                        value = vm.productSearch,
                        onValueChange = { vm.productSearch = it },
                        placeholder = { Text("Search name, SKU, salt, brand...", fontSize = 12.sp) },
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
                        items(PRODUCT_CATEGORY_OPTIONS) { cat ->
                            FilterChip(
                                selected = vm.productCategoryFilter == cat,
                                onClick = {
                                    vm.productCategoryFilter = cat
                                    vm.loadActiveTab()
                                },
                                label = { Text(cat, fontSize = 10.sp) },
                            )
                        }
                    }
                    if (vm.canEditInventory) {
                        FilledTonalButton(
                            onClick = { showCreate = true },
                            shape = RoundedCornerShape(12.dp),
                        ) {
                            Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("List New", fontSize = 12.sp)
                        }
                    }
                }
            }
        }

        items(vm.catalogProducts, key = { it.id }) { prod ->
            Surface(
                color = GlassCard,
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, Slate200),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(
                            modifier = Modifier
                                .size(56.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(Color.White),
                            contentAlignment = Alignment.Center,
                        ) {
                            if (!prod.imageUrl.isNullOrBlank()) {
                                AsyncImage(
                                    model = prod.imageUrl,
                                    contentDescription = prod.name,
                                    contentScale = ContentScale.Fit,
                                    modifier = Modifier.fillMaxSize().padding(4.dp),
                                )
                            } else {
                                Icon(Icons.Outlined.Medication, contentDescription = null, tint = Slate500)
                            }
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text(prod.name, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Slate900)
                            Text("${prod.sku} • ${prod.category} • ${prod.packSize}", fontSize = 11.sp, color = Slate500)
                            Text(
                                text = "Retail ₹${prod.retailPrice.toInt()} • MRP ₹${prod.mrp.toInt()} • Stock: ${prod.availableStock}",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = Emerald700,
                            )
                        }
                        Surface(
                            color = if (prod.isActive) Emerald50 else Red50,
                            shape = RoundedCornerShape(50),
                        ) {
                            Text(
                                text = if (prod.isActive) "LIVE" else "HIDDEN",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = if (prod.isActive) Emerald700 else Red600,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                            )
                        }
                    }

                    if (vm.canEditInventory) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(
                                onClick = { vm.toggleProductActive(prod) },
                                shape = RoundedCornerShape(12.dp),
                            ) {
                                Text(if (prod.isActive) "Hide" else "Show", fontSize = 11.sp)
                            }
                            Button(
                                onClick = { editingProduct = prod },
                                colors = ButtonDefaults.buttonColors(containerColor = Slate900),
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.weight(1f),
                            ) {
                                Text("Edit Product", fontSize = 11.sp)
                            }
                            if (vm.canManageBannersAndStaff) {
                                IconButton(onClick = { vm.deleteProduct(prod.id) }) {
                                    Icon(Icons.Outlined.Delete, contentDescription = "Delete", tint = Red600)
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreate) {
        ProductEditorDialog(
            vm = vm,
            product = null,
            onDismiss = { showCreate = false },
            onSave = { payload ->
                vm.saveProduct(null, payload)
                showCreate = false
            },
        )
    }

    editingProduct?.let { prod ->
        ProductEditorDialog(
            vm = vm,
            product = prod,
            onDismiss = { editingProduct = null },
            onSave = { payload ->
                vm.saveProduct(prod.id, payload)
                editingProduct = null
            },
        )
    }
}

@Composable
private fun ProductEditorDialog(
    vm: AdminViewModel,
    product: AdminProductItem?,
    onDismiss: () -> Unit,
    onSave: (JSONObject) -> Unit,
) {
    val context = LocalContext.current
    var sku by remember { mutableStateOf(product?.sku ?: "SUBH-${System.currentTimeMillis().toString().takeLast(5)}") }
    var name by remember { mutableStateOf(product?.name ?: "") }
    var brandName by remember { mutableStateOf(product?.brandName ?: "") }
    var genericName by remember { mutableStateOf(product?.genericName ?: "") }
    var composition by remember { mutableStateOf(product?.composition ?: "") }
    var manufacturer by remember { mutableStateOf(product?.manufacturer ?: "") }
    var category by remember { mutableStateOf(product?.category ?: "Wellness") }
    var dosageForm by remember { mutableStateOf(product?.dosageForm ?: "Tablet") }
    var packSize by remember { mutableStateOf(product?.packSize ?: "10 Tablets") }
    var unitOfSale by remember { mutableStateOf(product?.unitOfSale ?: "strip") }
    var hsnCode by remember { mutableStateOf(product?.hsnCode ?: "30049099") }
    var gstRateText by remember { mutableStateOf((product?.gstRate ?: 12.0).toInt().toString()) }
    var mrpText by remember { mutableStateOf(product?.mrp?.toString() ?: "") }
    var retailText by remember { mutableStateOf(product?.retailPrice?.toString() ?: "") }
    var wholesaleText by remember { mutableStateOf(product?.wholesalePrice?.toString() ?: "") }
    var ptrText by remember { mutableStateOf(product?.ptrRate?.toString() ?: "") }
    var purchaseText by remember { mutableStateOf(product?.purchaseRate?.toString() ?: "") }
    var imageUrl by remember { mutableStateOf(product?.rawImageUrl ?: "") }
    var description by remember { mutableStateOf(product?.description ?: "") }
    var initialStockText by remember { mutableStateOf("50") }
    var initialExpiryText by remember { mutableStateOf("2027-06-30") }
    var rxRequired by remember { mutableStateOf(product?.prescriptionRequired ?: false) }
    var coldChain by remember { mutableStateOf(product?.coldChain ?: false) }
    var isFeatured by remember { mutableStateOf(product?.isFeatured ?: true) }
    var isActive by remember { mutableStateOf(product?.isActive ?: true) }

    val imagePicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) {
            vm.uploadProductPhoto(context.applicationContext, uri) { uploadedPath ->
                imageUrl = uploadedPath
            }
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Color.White,
        title = {
            Text(
                text = if (product == null) "List New Product" else "Edit ${product.name}",
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
            )
        },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                OutlinedTextField(value = sku, onValueChange = { sku = it }, label = { Text("SKU", fontSize = 11.sp) }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Product Name", fontSize = 11.sp) }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = brandName, onValueChange = { brandName = it }, label = { Text("Brand Name", fontSize = 11.sp) }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = genericName, onValueChange = { genericName = it }, label = { Text("Generic / Salt Name", fontSize = 11.sp) }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = composition, onValueChange = { composition = it }, label = { Text("Composition", fontSize = 11.sp) }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = manufacturer, onValueChange = { manufacturer = it }, label = { Text("Manufacturer", fontSize = 11.sp) }, modifier = Modifier.fillMaxWidth())

                Text("Category", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = Slate700)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(PRODUCT_CATEGORY_OPTIONS.drop(1)) { cat ->
                        FilterChip(
                            selected = category == cat,
                            onClick = { category = cat },
                            label = { Text(cat, fontSize = 10.sp) },
                        )
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = dosageForm, onValueChange = { dosageForm = it }, label = { Text("Form", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = packSize, onValueChange = { packSize = it }, label = { Text("Pack Size", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = unitOfSale, onValueChange = { unitOfSale = it }, label = { Text("Unit", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = hsnCode, onValueChange = { hsnCode = it }, label = { Text("HSN", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = gstRateText, onValueChange = { gstRateText = it }, label = { Text("GST %", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = mrpText, onValueChange = { mrpText = it }, label = { Text("MRP ₹", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = retailText, onValueChange = { retailText = it }, label = { Text("Retail ₹", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = wholesaleText, onValueChange = { wholesaleText = it }, label = { Text("Wholesale ₹", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = ptrText, onValueChange = { ptrText = it }, label = { Text("PTR ₹", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = purchaseText, onValueChange = { purchaseText = it }, label = { Text("Buy ₹", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                }

                if (product == null) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = initialStockText, onValueChange = { initialStockText = it }, label = { Text("Initial Qty", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                        OutlinedTextField(value = initialExpiryText, onValueChange = { initialExpiryText = it }, label = { Text("Expiry YYYY-MM-DD", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
                    }
                }

                OutlinedTextField(
                    value = imageUrl,
                    onValueChange = { imageUrl = it },
                    label = { Text("Image URL (or upload)", fontSize = 11.sp) },
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    OutlinedButton(onClick = { imagePicker.launch("image/*") }) {
                        Icon(Icons.Outlined.Upload, contentDescription = null, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Pick Photo", fontSize = 11.sp)
                    }
                    if (imageUrl.isNotBlank()) {
                        AsyncImage(
                            model = vm.resolveAssetUrl(imageUrl),
                            contentDescription = "Preview",
                            contentScale = ContentScale.Fit,
                            modifier = Modifier.size(44.dp).clip(RoundedCornerShape(8.dp)).background(Slate100),
                        )
                    }
                }

                OutlinedTextField(value = description, onValueChange = { description = it }, label = { Text("Description", fontSize = 11.sp) }, modifier = Modifier.fillMaxWidth())

                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = rxRequired, onCheckedChange = { rxRequired = it })
                    Text("Rx Required", fontSize = 11.sp)
                    Spacer(Modifier.width(8.dp))
                    Checkbox(checked = coldChain, onCheckedChange = { coldChain = it })
                    Text("Cold Chain", fontSize = 11.sp)
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = isFeatured, onCheckedChange = { isFeatured = it })
                    Text("Featured", fontSize = 11.sp)
                    Spacer(Modifier.width(8.dp))
                    Checkbox(checked = isActive, onCheckedChange = { isActive = it })
                    Text("Live in Store", fontSize = 11.sp)
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val mrp = mrpText.toDoubleOrNull() ?: 100.0
                    val retail = retailText.toDoubleOrNull() ?: mrp
                    val wholesale = wholesaleText.toDoubleOrNull() ?: retail
                    val ptr = ptrText.toDoubleOrNull() ?: wholesale
                    val buy = purchaseText.toDoubleOrNull() ?: ptr
                    val body = JSONObject()
                        .put("sku", sku.trim())
                        .put("name", name.trim())
                        .put("brandName", brandName.trim())
                        .put("genericName", genericName.trim())
                        .put("composition", composition.trim())
                        .put("manufacturer", manufacturer.trim())
                        .put("category", category)
                        .put("dosageForm", dosageForm.trim())
                        .put("packSize", packSize.trim())
                        .put("unitOfSale", unitOfSale.trim())
                        .put("hsnCode", hsnCode.trim())
                        .put("gstRate", gstRateText.toDoubleOrNull() ?: 12.0)
                        .put("mrp", mrp)
                        .put("retailPrice", retail)
                        .put("wholesalePrice", wholesale)
                        .put("ptrRate", ptr)
                        .put("purchaseRate", buy)
                        .put("imageUrl", imageUrl.trim().ifBlank { JSONObject.NULL })
                        .put("description", description.trim().ifBlank { JSONObject.NULL })
                        .put("prescriptionRequired", rxRequired)
                        .put("coldChain", coldChain)
                        .put("isFeatured", isFeatured)
                        .put("isActive", isActive)
                    if (product == null) {
                        body.put("initialStockQty", initialStockText.toIntOrNull() ?: 50)
                        body.put("initialExpiryDate", initialExpiryText.trim())
                    }
                    onSave(body)
                },
                enabled = name.isNotBlank() && sku.isNotBlank() && brandName.isNotBlank(),
                colors = ButtonDefaults.buttonColors(containerColor = Slate900),
            ) {
                Text(if (product == null) "Publish Live" else "Save Changes")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
