package `in`.subhone.medistore.data

data class UserInfo(
    val id: String,
    val name: String,
    val mobile: String,
    val email: String? = null,
    val role: String = "RETAIL_CUSTOMER",
    val kycStatus: String = "APPROVED",
    val preferredStorefront: String = "RETAIL",
    val consentMarketing: Boolean = false,
    val hasPassword: Boolean = false,
    val loyaltyPoints: Int = 0,
    val walletBalance: Double = 0.0,
) {
    val isWholesaleCustomer: Boolean
        get() = role == "WHOLESALE_BUYER" || role == "CORPORATE_BUYER"
}

data class ProductItem(
    val id: String,
    val sku: String,
    val name: String,
    val brandName: String,
    val genericName: String,
    val composition: String,
    val manufacturer: String,
    val category: String,
    val packSize: String,
    val unitOfSale: String,
    val gstRate: Double,
    val mrp: Double,
    val retailPrice: Double,
    val wholesalePrice: Double? = null,
    val ptrRate: Double? = null,
    val availableStock: Int? = null,
    val imageUrl: String? = null,
    val prescriptionRequired: Boolean = false,
    val scheduleCategory: String? = null,
    val coldChain: Boolean = false,
    val inStock: Boolean = true,
    val hsnCode: String? = null,
    val description: String? = null,
    val storageConditions: String? = null,
    val returnPolicy: String? = null,
)

data class PromoBannerItem(
    val id: String,
    val title: String,
    val subtitle: String? = null,
    val badge: String? = null,
    val imageUrl: String,
    val ctaLabel: String? = null,
)

data class OfferNotificationItem(
    val id: String,
    val title: String,
    val body: String,
    val badge: String? = null,
    val promoCode: String? = null,
    val targetStorefront: String = "ALL",
    val category: String? = null,
    val createdAt: String,
)

data class CartItemModel(
    val id: String,
    val productId: String,
    val name: String,
    val unitRate: Double,
    val quantity: Int,
    val freeQty: Int = 0,
    val gstRate: Double,
    val taxAmount: Double,
    val lineTotal: Double,
    val prescriptionRequired: Boolean = false,
    val coldChain: Boolean = false,
)

data class GstBreakdownItem(
    val gstRate: Double,
    val taxableAmount: Double,
    val taxAmount: Double,
)

data class CartSummary(
    val subtotal: Double,
    val discountTotal: Double,
    val taxTotal: Double,
    val gstBreakdown: List<GstBreakdownItem>,
    val deliveryCharge: Double,
    val grandTotal: Double,
    val prescriptionRequired: Boolean,
    val coldChainRequired: Boolean,
)

data class CartModel(
    val storefront: String,
    val couponCode: String? = null,
    val items: List<CartItemModel>,
    val summary: CartSummary,
)

data class OrderItemModel(
    val productName: String,
    val quantity: Int,
    val unitRate: Double,
    val gstRate: Double,
    val lineTotal: Double,
)

data class OrderModel(
    val id: String,
    val orderNumber: String,
    val storefront: String,
    val status: String,
    val deliveryStatus: String,
    val paymentMethod: String,
    val paymentStatus: String,
    val grandTotal: Double,
    val deliveryOtp: String? = null,
    val hasInvoice: Boolean = false,
    val prescriptionStatus: String = "NOT_REQUIRED",
    val riderName: String? = null,
    val riderMobile: String? = null,
    val riderVehicle: String? = null,
    val createdAt: String,
    val items: List<OrderItemModel> = emptyList(),
)

data class DeliveryTrackingSnapshot(
    val orderId: String,
    val orderNumber: String,
    val status: String,
    val deliveryStatus: String,
    val deliveryOtp: String? = null,
    val riderName: String? = null,
    val riderMobile: String? = null,
    val vehicleType: String? = null,
    val vehicleNumber: String? = null,
    val riderLat: Double,
    val riderLng: Double,
    val riderUpdatedAt: String? = null,
    val destinationLat: Double,
    val destinationLng: Double,
    val addressSummary: String = "",
    val distanceKm: Double = 0.0,
    val etaMinutes: Int = 5,
)

data class InvoiceModel(
    val invoiceNumber: String,
    val invoiceType: String,
    val placeOfSupply: String,
    val subtotal: Double,
    val cgst: Double,
    val sgst: Double,
    val igst: Double,
    val totalAmount: Double,
    val status: String,
)

data class AddressModel(
    val id: String,
    val label: String,
    val line1: String,
    val city: String,
    val district: String,
    val pinCode: String,
    val isDefault: Boolean = false,
)

data class LocationCheckResult(
    val pinCode: String,
    val addressLine: String = "",
    val city: String = "",
    val district: String = "",
    val serviceable: Boolean = false,
    val statusMessage: String = "",
)

data class CategoryOption(
    val label: String,
    val value: String,
)

val STORE_CATEGORIES = listOf(
    CategoryOption("All", "ALL"),
    CategoryOption("Skin Care", "Skin Care"),
    CategoryOption("Pain Relief", "Pain Relief"),
    CategoryOption("Weight Loss", "Weight Loss"),
    CategoryOption("Wellness", "Wellness"),
    CategoryOption("Baby Care", "Baby Care"),
    CategoryOption("Women", "Women"),
    CategoryOption("Men", "Men"),
    CategoryOption("Diet", "Diet"),
    CategoryOption("Hair Care", "Hair Care"),
    CategoryOption("Medical Supplies", "Medical Supplies"),
    CategoryOption("Ayurveda", "Ayurveda"),
    CategoryOption("Sexual Health", "Sexual Health"),
)
