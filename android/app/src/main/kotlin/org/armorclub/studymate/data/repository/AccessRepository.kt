package org.armorclub.studymate.data.repository

import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.armorclub.studymate.data.BundledCourses
import org.armorclub.studymate.data.model.AccessSummary
import org.armorclub.studymate.data.model.BillingCycle
import org.armorclub.studymate.data.model.FeatureRule
import org.armorclub.studymate.data.model.PricingPlanRow
import org.armorclub.studymate.data.model.RedeemResult
import java.util.concurrent.TimeUnit

data class AccessState(
    val loaded: Boolean = false,
    val summary: AccessSummary = AccessSummary(),
    val rules: Map<String, FeatureRule> = emptyMap()
) {
    val level: Int get() = summary.level
    /** Mirrors the server: unknown features need Pro. */
    fun canUse(feature: String): Boolean = level >= (rules[feature]?.requiredLevel ?: 1)
}

/** Which premium sheet the app should show (hosted once at the root). */
enum class PremiumSheet { NONE, UPGRADE, REDEEM }

/**
 * Premium access for the signed-in user. The server enforces access with row level
 * security; this only drives what the app shows (banners, locked states, sheets).
 * One instance for the app, so any screen can show a banner without plumbing.
 */
class AccessRepository(
    private val courseRepository: CourseRepository,
    private val authRepository: AuthRepository
) {
    companion object {
        @Volatile var instance: AccessRepository? = null
            private set
    }

    private val json = Json { ignoreUnknownKeys = true; isLenient = true }
    private val http = OkHttpClient.Builder()
        .connectTimeout(8, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .build()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val _state = MutableStateFlow(AccessState())
    val state: StateFlow<AccessState> = _state.asStateFlow()

    private val _sheet = MutableStateFlow(PremiumSheet.NONE)
    val sheet: StateFlow<PremiumSheet> = _sheet.asStateFlow()

    init {
        instance = this
        scope.launch {
            authRepository.currentUser.map { it?.id }.distinctUntilChanged().collect { refresh() }
        }
    }

    fun showUpgrade() { _sheet.value = PremiumSheet.UPGRADE }
    fun showRedeem() { _sheet.value = PremiumSheet.REDEEM }
    fun hideSheet() { _sheet.value = PremiumSheet.NONE }

    private fun base() = courseRepository.getBaseUrl().trimEnd('/')

    private fun authed(builder: Request.Builder): Request.Builder {
        builder.addHeader("apikey", BundledCourses.SUPABASE_ANON_KEY)
        authRepository.getAuthToken()?.takeIf { it.isNotBlank() }?.let { builder.addHeader("Authorization", "Bearer $it") }
        return builder
    }

    private fun rpc(name: String, body: String = "{}"): String? {
        val req = authed(Request.Builder().url("${base()}/rest/v1/rpc/$name"))
            .post(body.toRequestBody("application/json".toMediaType()))
            .build()
        http.newCall(req).execute().use { resp ->
            val text = resp.body?.string().orEmpty()
            if (!resp.isSuccessful) {
                if (resp.code == 401) authRepository.onUnauthorized()
                // PostgREST returns {"message": "..."} for raised exceptions.
                val message = runCatching { json.decodeFromString<Map<String, String?>>(text)["message"] }.getOrNull()
                throw IllegalStateException(message ?: "Request failed (${resp.code})")
            }
            return text
        }
    }

    /** Reloads the user's level, subscriptions and the feature rules. Network errors keep the last state. */
    suspend fun refresh() = withContext(Dispatchers.IO) {
        try {
            val summary = rpc("my_access")?.let { json.decodeFromString<AccessSummary>(it) } ?: AccessSummary()
            val rulesReq = authed(Request.Builder().url("${base()}/rest/v1/feature_access?select=key,label,description,required_level,free_limit,limit_unit&order=sort_order"))
                .get().build()
            val rules = http.newCall(rulesReq).execute().use { r ->
                if (r.isSuccessful) json.decodeFromString<List<FeatureRule>>(r.body?.string().orEmpty()) else emptyList()
            }
            val next = AccessState(loaded = true, summary = summary, rules = rules.associateBy { it.key })
            _state.value = next
        } catch (e: Exception) {
            Log.w("AccessRepository", "Access refresh failed: ${e.message}")
            if (!_state.value.loaded) _state.value = _state.value.copy(loaded = true)
        }
    }

    suspend fun redeem(code: String): RedeemResult = withContext(Dispatchers.IO) {
        try {
            val body = buildJsonObject { put("p_code", code.trim()) }.toString()
            val result = json.decodeFromString<RedeemResult>(rpc("redeem_coupon", body).orEmpty())
            if (result.ok) refresh()
            result
        } catch (e: Exception) {
            RedeemResult(ok = false, error = e.message ?: "Couldn't reach the server. Try again.")
        }
    }

    /** Paid tiers students can buy, cheapest level first. */
    suspend fun plans(): List<PricingPlanRow> = withContext(Dispatchers.IO) {
        try {
            val req = authed(Request.Builder().url(
                "${base()}/rest/v1/pricing_plans?select=id,name,tagline,currency,price_monthly,price_quarterly,price_lifetime,access_level,is_featured,sort_order" +
                    "&is_active=eq.true&access_level=gt.0&order=sort_order"
            )).get().build()
            http.newCall(req).execute().use { r ->
                if (r.isSuccessful) json.decodeFromString<List<PricingPlanRow>>(r.body?.string().orEmpty()) else emptyList()
            }
        } catch (e: Exception) {
            Log.w("AccessRepository", "Plans unavailable: ${e.message}")
            emptyList()
        }
    }

    /** Sends a manual payment for review. Returns an error message, or null on success. */
    suspend fun submitPayment(
        plan: PricingPlanRow,
        cycle: BillingCycle,
        paymentMethod: String,
        senderNumber: String,
        transactionId: String,
        notes: String
    ): String? = withContext(Dispatchers.IO) {
        if (authRepository.getAuthToken().isNullOrBlank()) return@withContext "Sign in first"
        try {
            val body = buildJsonObject {
                put("plan_id", plan.id)
                put("plan_name", plan.name)
                put("billing_cycle", cycle.key)
                put("amount", plan.price(cycle))
                put("currency", plan.currency)
                put("payment_method", paymentMethod.take(60))
                put("sender_number", senderNumber.trim().take(40))
                put("transaction_id", transactionId.trim().take(100))
                put("notes", notes.trim().take(500))
            }.toString()
            val req = authed(Request.Builder().url("${base()}/rest/v1/plan_subscription_requests"))
                .post(body.toRequestBody("application/json".toMediaType()))
                .addHeader("Prefer", "return=minimal")
                .build()
            http.newCall(req).execute().use { r ->
                if (r.isSuccessful) null else "Couldn't submit (code ${r.code}). Check your details and try again."
            }
        } catch (e: Exception) {
            "Couldn't reach the server: ${e.message}"
        }
    }
}
