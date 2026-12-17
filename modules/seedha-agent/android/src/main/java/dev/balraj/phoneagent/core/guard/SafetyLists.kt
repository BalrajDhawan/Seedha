package dev.balraj.phoneagent.core.guard

/**
 * Built-in app lists, compiled into the APK (SAFE-3, SAFE-4; STATUS carried-forward 7; owner decision 2026-12-17).
 * Remote config and the user can only ADD to them (via [SafetyPolicy]); nothing can remove a
 * built-in entry. Same lists as src/agent/safety/lists.ts — a Jest test compares the two copies.
 */
object SafetyLists {
  /**
   * Payment, UPI, wallet, banking and broker apps — a BLOCK list (payments paused, owner decision
   * 2026-12-17, QUESTIONS 16): never opened, never read, never touched; on screen, the task stops.
   */
  val BUILTIN_PAYMENT_APPS: Set<String> = setOf(
    "com.google.android.apps.nbu.paisa.user", // Google Pay (India)
    "com.google.android.apps.walletnfcrel", // Google Wallet
    "com.phonepe.app",
    "net.one97.paytm",
    "in.org.npci.upiapp", // BHIM
    "com.mobikwik_new", // unverified: owner checks on phone
    "com.freecharge.android", // unverified: owner checks on phone
    "com.dreamplug.androidapp", // CRED
    "com.samsung.android.spay", // Samsung Wallet / Pay
    "com.paypal.android.p2pmobile",
    "com.sbi.lotusintouch", // SBI YONO
    "com.sbi.SBIFreedomPlus", // unverified: owner checks on phone
    "com.snapwork.hdfc", // HDFC Bank
    "com.hdfcbank.payzapp", // unverified: owner checks on phone
    "com.csam.icici.bank.imobile", // ICICI iMobile
    "com.axis.mobile", // Axis Bank
    "com.msf.kbank.mobile", // Kotak — unverified: owner checks on phone
    "com.bankofbaroda.mconnect", // unverified: owner checks on phone
    "com.pnb.mobilebanking", // PNB ONE — unverified: owner checks on phone
    "com.naviapp", // Navi (UPI) — unverified: owner checks on phone
    "money.super.payments", // super.money (UPI) — unverified: owner checks on phone
    "com.zerodha.kite3",
    "com.nextbillion.groww", // unverified: owner checks on phone
    "in.amazon.mShop.android.shopping", // Amazon shopping (hosts Amazon Pay; QUESTIONS 12/17)
  )

  /** Password managers and authenticators: never opened, read or touched. */
  val BUILTIN_BLOCKED_APPS: Set<String> = setOf(
    "com.google.android.apps.authenticator2",
    "com.azure.authenticator",
    "com.authy.authy",
    "com.duosecurity.duomobile",
    "com.okta.android.auth",
    "com.beemdevelopment.aegis",
    "com.twofasapp",
    "org.fedorahosted.freeotp",
    "org.shadowice.flocke.andotp", // unverified: owner checks on phone
    "com.lastpass.authenticator", // unverified: owner checks on phone
    "com.x8bit.bitwarden",
    "com.onepassword.android",
    "com.agilebits.onepassword",
    "com.lastpass.lpandroid",
    "com.dashlane",
    "com.kunzisoft.keepass.free",
    "com.kunzisoft.keepass.libre",
    "keepass2android.keepass2android",
    "keepass2android.keepass2android_nonet",
    "proton.android.pass",
    "com.nordpass.android.app", // unverified: owner checks on phone
    "io.enpass.app",
    "com.samsung.android.samsungpass",
    "com.keepersecurity", // unverified: owner checks on phone
  )
}
