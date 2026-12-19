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
    // QA round 1 (QA1-04): wallets outside India
    "com.venmo", // Venmo
    "com.zellepay.zelle", // Zelle — unverified: owner checks on phone
    "com.squareup.cash", // Cash App
    "com.revolut.revolut", // Revolut
    "com.transferwise.android", // Wise
    "com.eg.android.AlipayGphone", // Alipay
    // QA round 2 (QA2-03, QUESTIONS 35): crypto exchanges and wallets
    "com.binance.dev", // Binance
    "com.wrx.wazirx", // WazirX
    "com.coinbase.android", // Coinbase
    "com.coindcx.btc", // CoinDCX
    "com.coinswitch.kuber", // CoinSwitch
    "zebpay.Application", // ZebPay — unverified: owner checks on phone
    "com.mudrex", // Mudrex — unverified: owner checks on phone
    "io.metamask", // MetaMask
    "com.wallet.crypto.trustapp", // Trust Wallet
  )

  /**
   * Home-screen labels of every built-in payment app (review M5-round7 MUST-2): on a launcher a tap whose
   * whole label is one of these is refused. Same map as PAYMENT_APP_LABELS in src/agent/safety/lists.ts.
   */
  val PAYMENT_APP_LABELS: Map<String, List<String>> = mapOf(
    "com.google.android.apps.nbu.paisa.user" to listOf("Google Pay", "GPay", "Tez"),
    "com.google.android.apps.walletnfcrel" to listOf("Wallet", "Google Wallet"),
    "com.phonepe.app" to listOf("PhonePe", "फोनपे"),
    "net.one97.paytm" to listOf("Paytm", "पेटीएम"),
    "in.org.npci.upiapp" to listOf("BHIM", "BHIM UPI", "भीम"),
    "com.mobikwik_new" to listOf("MobiKwik"),
    "com.freecharge.android" to listOf("Freecharge"),
    "com.dreamplug.androidapp" to listOf("CRED"),
    "com.samsung.android.spay" to listOf("Samsung Wallet", "Samsung Pay"),
    "com.paypal.android.p2pmobile" to listOf("PayPal"),
    "com.sbi.lotusintouch" to listOf("YONO SBI", "YONO", "SBI"),
    "com.sbi.SBIFreedomPlus" to listOf("SBI Freedom", "YONO Lite SBI", "YONO Lite"),
    "com.snapwork.hdfc" to listOf("HDFC Bank", "HDFC"),
    "com.hdfcbank.payzapp" to listOf("PayZapp"),
    "com.csam.icici.bank.imobile" to listOf("iMobile", "iMobile Pay", "ICICI", "ICICI Bank"),
    "com.axis.mobile" to listOf("Axis Mobile", "Axis Bank", "Axis"),
    "com.msf.kbank.mobile" to listOf("Kotak", "Kotak Bank", "Kotak811"),
    "com.bankofbaroda.mconnect" to listOf("bob World", "BoB World", "Bank of Baroda"),
    "com.pnb.mobilebanking" to listOf("PNB ONE", "PNB"),
    "com.naviapp" to listOf("Navi"),
    "money.super.payments" to listOf("super.money", "super money"),
    "com.zerodha.kite3" to listOf("Kite", "Kite by Zerodha"),
    "com.nextbillion.groww" to listOf("Groww"),
    "in.amazon.mShop.android.shopping" to listOf("Amazon", "Amazon Shopping", "Amazon India"),
    "com.venmo" to listOf("Venmo"),
    "com.zellepay.zelle" to listOf("Zelle"),
    "com.squareup.cash" to listOf("Cash App"),
    "com.revolut.revolut" to listOf("Revolut"),
    "com.transferwise.android" to listOf("Wise"),
    "com.eg.android.AlipayGphone" to listOf("Alipay", "支付宝"),
    "com.binance.dev" to listOf("Binance"),
    "com.wrx.wazirx" to listOf("WazirX"),
    "com.coinbase.android" to listOf("Coinbase"),
    "com.coindcx.btc" to listOf("CoinDCX"),
    "com.coinswitch.kuber" to listOf("CoinSwitch", "CoinSwitch Kuber"),
    "zebpay.Application" to listOf("ZebPay"),
    "com.mudrex" to listOf("Mudrex"),
    "io.metamask" to listOf("MetaMask"),
    "com.wallet.crypto.trustapp" to listOf("Trust Wallet", "Trust"),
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
