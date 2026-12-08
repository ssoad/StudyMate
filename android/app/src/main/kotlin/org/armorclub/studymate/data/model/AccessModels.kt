package org.armorclub.studymate.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** Levels: 0 = Free, 1 = Pro, 2 = All-Access (pricing_plans.access_level). */
object AccessLevels {
    const val FREE = 0
    const val PRO = 1
    const val ALL_ACCESS = 2
    fun label(level: Int) = when (level) { 1 -> "Pro"; 2 -> "All-Access"; else -> "Free" }
}

@Serializable
data class ActiveSubscription(
    val id: String,
    @SerialName("plan_name") val planName: String,
    @SerialName("access_level") val accessLevel: Int,
    val source: String,
    @SerialName("starts_at") val startsAt: String? = null,
    @SerialName("ends_at") val endsAt: String? = null
)

/** Response of the my_access RPC. */
@Serializable
data class AccessSummary(
    val level: Int = 0,
    @SerialName("is_admin") val isAdmin: Boolean = false,
    val subscriptions: List<ActiveSubscription> = emptyList()
)

/** A row of feature_access: what level a section needs and its free preview size. */
@Serializable
data class FeatureRule(
    val key: String,
    val label: String,
    val description: String = "",
    @SerialName("required_level") val requiredLevel: Int = 1,
    @SerialName("free_limit") val freeLimit: Int? = null,
    @SerialName("limit_unit") val limitUnit: String = ""
)

@Serializable
data class RedeemResult(
    val ok: Boolean = false,
    val error: String? = null,
    @SerialName("plan_name") val planName: String? = null,
    @SerialName("ends_at") val endsAt: String? = null
)

/** A purchasable tier from pricing_plans (only the fields the app shows). */
@Serializable
data class PricingPlanRow(
    val id: String,
    val name: String,
    val tagline: String = "",
    val currency: String = "৳",
    @SerialName("price_monthly") val priceMonthly: Double = 0.0,
    @SerialName("price_quarterly") val priceQuarterly: Double = 0.0,
    @SerialName("price_lifetime") val priceLifetime: Double = 0.0,
    @SerialName("access_level") val accessLevel: Int = 1,
    @SerialName("is_featured") val isFeatured: Boolean = false,
    @SerialName("sort_order") val sortOrder: Int = 0
) {
    fun price(cycle: BillingCycle): Double = when (cycle) {
        BillingCycle.MONTHLY -> priceMonthly
        BillingCycle.QUARTERLY -> priceQuarterly
        BillingCycle.LIFETIME -> priceLifetime
    }
}

enum class BillingCycle(val key: String, val label: String, val suffix: String) {
    MONTHLY("monthly", "Monthly", "/month"),
    QUARTERLY("quarterly", "3 months", "/3 months"),
    LIFETIME("lifetime", "Lifetime", " once")
}
