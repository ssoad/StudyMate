package org.armorclub.studymate.util

import org.armorclub.studymate.BuildConfig

/**
 * Differences for the Google Play build (built with -Pplay=true).
 * Play's Payments policy doesn't allow selling digital content outside Play Billing, so the Play
 * build never shows prices, payment forms, plan sheets or redeem codes. Members who bought on the
 * website still get full access when they sign in.
 */
object StoreRules {
    val isPlayBuild: Boolean = BuildConfig.PLAY_BUILD

    /** Purchases, prices and redeem codes are only offered outside Google Play. */
    val canSell: Boolean = !isPlayBuild

    const val SUPPORT_WHATSAPP = "+8801725683936"
    const val SUPPORT_EMAIL = "mdsoad@gmail.com"
    const val MEMBERS_ONLY_TITLE = "Members only"
    const val MEMBERS_ONLY_BODY = "This is available to NiyogNest members. Sign in with your member account to open it."
}
