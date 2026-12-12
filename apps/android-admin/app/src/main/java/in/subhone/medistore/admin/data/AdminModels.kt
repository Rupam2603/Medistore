package `in`.subhone.medistore.admin.data

data class AdminUser(
    val id: String,
    val mobile: String,
    val email: String?,
    val name: String,
    val role: String,
    val kycStatus: String,
    val preferredStorefront: String,
)

data class DashboardKpis(
    val todayOrdersCount: Int,
    val todaySalesValue: Double,
    val retailSales: Double,
    val wholesaleSales: Double,
    val pendingPrescriptions: Int,
    val awaitingPacking: Int,
    val outForDelivery: Int,
    val deliveredOrders: Int,
    val nearExpiryBatches: Int,
    val expiredBatches: Int,
    val outstandingReceivables: Double,
)

data class RecentOrderSummary(
    val id: String,
    val orderNumber: String,
    val storefront: String,
    val status: String,
    val grandTotal: Double,
    val customerName: String?,
    val createdAt: String,
)

data class AdminOrderItem(
    val id: String,
    val productName: String,
    val sku: String,
    val quantity: Int,
    val unitRate: Double,
    val lineTotal: Double,
    val batchNumber: String?,
    val rackLocation: String?,
    val prescriptionRequired: Boolean,
    val coldChain: Boolean,
    val isPicked: Boolean,
)

data class AdminOrder(
    val id: String,
    val orderNumber: String,
    val storefront: String,
    val status: String,
    val deliveryStatus: String,
    val prescriptionStatus: String,
    val paymentMethod: String,
    val paymentStatus: String,
    val grandTotal: Double,
    val deliveryOtp: String?,
    val riderId: String?,
    val customerName: String?,
    val customerMobile: String?,
    val deliveryAddressSummary: String,
    val invoiceNumber: String?,
    val createdAt: String,
    val items: List<AdminOrderItem>,
)

data class RiderOption(
    val id: String,
    val name: String,
    val mobile: String,
    val vehicleType: String?,
    val vehicleNumber: String?,
    val assignedZones: String?,
    val isAvailable: Boolean,
)

data class PrescriptionItem(
    val id: String,
    val status: String,
    val fileUrl: String,
    val fileType: String,
    val doctorName: String?,
    val doctorRegNo: String?,
    val diagnosis: String?,
    val remarks: String?,
    val patientName: String?,
    val patientMobile: String?,
    val orderNumber: String?,
    val orderGrandTotal: Double?,
    val itemSummaries: List<String>,
    val verifiedByName: String?,
    val createdAt: String,
)

data class InventoryProductOption(
    val id: String,
    val sku: String,
    val name: String,
    val brandName: String,
    val packSize: String,
    val gstRate: Double,
    val mrp: Double,
    val ptrRate: Double,
    val purchaseRate: Double,
    val coldChain: Boolean,
)

data class BatchItem(
    val id: String,
    val productId: String,
    val productName: String,
    val productSku: String,
    val batchNumber: String,
    val mfgDate: String?,
    val expiryDate: String,
    val purchaseInvoiceNo: String?,
    val supplierName: String?,
    val purchaseRate: Double,
    val mrp: Double,
    val ptrRate: Double,
    val taxRate: Double,
    val qtyReceived: Int,
    val qtyAvailable: Int,
    val qtyReserved: Int,
    val qtyDamaged: Int,
    val rackLocation: String,
    val coldChainStatus: String,
    val status: String,
)

data class WholesaleBuyerItem(
    val id: String,
    val businessName: String,
    val ownerName: String,
    val gstin: String,
    val drugLicenceNumber: String,
    val businessAddress: String,
    val pinCode: String,
    val deliveryArea: String,
    val customerCategory: String,
    val kycStatus: String,
    val creditLimit: Double,
    val creditDays: Int,
    val outstandingBalance: Double,
    val creditHold: Boolean,
    val contactMobile: String?,
    val contactEmail: String?,
)

data class BannerItem(
    val id: String,
    val title: String,
    val subtitle: String?,
    val badge: String?,
    val imageUrl: String,
    val ctaLabel: String?,
    val ctaLink: String?,
    val sortOrder: Int,
    val isActive: Boolean,
)

data class OfferNotificationItem(
    val id: String,
    val title: String,
    val body: String,
    val badge: String?,
    val promoCode: String?,
    val targetStorefront: String,
    val category: String?,
    val createdAt: String,
)

data class AssignedDeliverySummary(
    val id: String,
    val orderNumber: String,
    val deliveryStatus: String,
)

data class StaffProfileInfo(
    val employeeCode: String?,
    val department: String?,
    val designation: String?,
    val employmentType: String?,
    val shiftTiming: String?,
    val address: String?,
    val emergencyContactName: String?,
    val emergencyContactPhone: String?,
    val governmentIdType: String?,
    val governmentIdNumber: String?,
    val pharmacistRegNo: String?,
    val partnerAgency: String?,
    val vehicleType: String?,
    val vehicleNumber: String?,
    val drivingLicenceNo: String?,
    val assignedZones: String?,
    val isAvailableForDispatch: Boolean,
    val baseSalaryOrPayout: Double,
    val notes: String?,
)

data class StaffMember(
    val id: String,
    val name: String,
    val mobile: String,
    val email: String?,
    val role: String,
    val status: String,
    val kycStatus: String,
    val assignedDeliveriesCount: Int,
    val verifiedPrescriptionsCount: Int,
    val activeDeliveries: List<AssignedDeliverySummary>,
    val profile: StaffProfileInfo?,
)

data class AuditLogItem(
    val id: String,
    val action: String,
    val entity: String,
    val entityId: String?,
    val actorName: String?,
    val actorRole: String?,
    val createdAt: String,
)

data class AdminProductItem(
    val id: String,
    val sku: String,
    val name: String,
    val brandName: String,
    val genericName: String,
    val composition: String,
    val manufacturer: String,
    val category: String,
    val dosageForm: String,
    val packSize: String,
    val unitOfSale: String,
    val hsnCode: String,
    val gstRate: Double,
    val mrp: Double,
    val purchaseRate: Double,
    val ptrRate: Double,
    val retailPrice: Double,
    val wholesalePrice: Double,
    val imageUrl: String?,
    val rawImageUrl: String?,
    val description: String?,
    val prescriptionRequired: Boolean,
    val coldChain: Boolean,
    val isFeatured: Boolean,
    val isActive: Boolean,
    val availableStock: Int,
    val batchCount: Int,
)

enum class OpsTab(val label: String, val roles: Set<String>) {
    OVERVIEW(
        "Overview",
        setOf("SUPER_ADMIN", "MANAGER", "BILLING_STAFF", "INVENTORY_STAFF")
    ),
    PRODUCTS(
        "Products",
        setOf("SUPER_ADMIN", "MANAGER", "INVENTORY_STAFF", "PHARMACIST")
    ),
    ORDERS(
        "Orders",
        setOf("SUPER_ADMIN", "MANAGER", "PICKER", "DELIVERY_STAFF", "BILLING_STAFF", "INVENTORY_STAFF", "SUPPORT_AGENT")
    ),
    RX(
        "Rx Queue",
        setOf("SUPER_ADMIN", "MANAGER", "PHARMACIST")
    ),
    INVENTORY(
        "FEFO Stock",
        setOf("SUPER_ADMIN", "MANAGER", "INVENTORY_STAFF", "PHARMACIST", "PICKER")
    ),
    WHOLESALE(
        "Wholesale",
        setOf("SUPER_ADMIN", "MANAGER", "BILLING_STAFF", "SALESPERSON")
    ),
    BANNERS(
        "Banners",
        setOf("SUPER_ADMIN", "MANAGER")
    ),
    STAFF(
        "Staff",
        setOf("SUPER_ADMIN", "MANAGER")
    ),
    ACCOUNT(
        "Ops & Audit",
        setOf(
            "SUPER_ADMIN", "MANAGER", "PHARMACIST", "BILLING_STAFF",
            "INVENTORY_STAFF", "PICKER", "DELIVERY_STAFF", "SALESPERSON", "SUPPORT_AGENT"
        )
    );

    companion object {
        fun forRole(role: String): List<OpsTab> = entries.filter { role in it.roles }
    }
}
