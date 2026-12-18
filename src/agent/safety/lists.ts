/**
 * Built-in app lists (SAFE-3, SAFE-4, SAFE-5; STATUS carried-forward 7; owner decision 2026-12-17).
 *
 * Only well-known package names are built in (names could not be checked against Google Play from the
 * build sandbox; entries marked "unverified" are checked by the owner during phone checkpoint 3).
 * Remote config `payment_apps` / `blocked_apps` adds more (other banks, new wallets) without an app
 * update, and users can add their own.
 *
 * The effective list = built-in minimum ∪ remote config ∪ the user's own additions. Remote
 * config can ADD apps but never remove a built-in one. The same built-in lists are compiled
 * into the native module (modules/seedha-agent/.../guard/SafetyLists.kt), which enforces them
 * even if this JavaScript were wrong; a unit test checks the two copies are identical.
 *
 *  - PAYMENT apps (UPI, wallets, banks, brokers): a BLOCK list. Payments are paused (owner decision,
 *    QUESTIONS 16): these apps are never opened (open_app, launcher icons, links / intents), and if one
 *    is on screen anyway the task stops at once — nothing inside is read, tapped or typed.
 *  - BLOCKED apps (password managers, authenticators): never opened, never read, never touched.
 *  - Remote `kill_switches.app_targets_disabled`: switched off for everyone, like a blocked app.
 */
export const BUILTIN_PAYMENT_APPS: readonly string[] = [
  // UPI apps and wallets
  'com.google.android.apps.nbu.paisa.user', // Google Pay (India)
  'com.google.android.apps.walletnfcrel', // Google Wallet
  'com.phonepe.app',
  'net.one97.paytm',
  'in.org.npci.upiapp', // BHIM
  'com.mobikwik_new', // unverified: owner checks on phone
  'com.freecharge.android', // unverified: owner checks on phone
  'com.dreamplug.androidapp', // CRED
  'com.samsung.android.spay', // Samsung Wallet / Pay
  'com.paypal.android.p2pmobile',
  // Banks
  'com.sbi.lotusintouch', // SBI YONO
  'com.sbi.SBIFreedomPlus', // unverified: owner checks on phone
  'com.snapwork.hdfc', // HDFC Bank
  'com.hdfcbank.payzapp', // unverified: owner checks on phone
  'com.csam.icici.bank.imobile', // ICICI iMobile
  'com.axis.mobile', // Axis Bank
  'com.msf.kbank.mobile', // Kotak — unverified: owner checks on phone
  'com.bankofbaroda.mconnect', // unverified: owner checks on phone
  'com.pnb.mobilebanking', // PNB ONE — unverified: owner checks on phone
  'com.naviapp', // Navi (UPI) — unverified: owner checks on phone
  'money.super.payments', // super.money (UPI) — unverified: owner checks on phone
  // Brokers / investing
  'com.zerodha.kite3',
  'com.nextbillion.groww', // unverified: owner checks on phone
  // QA round 1 (QA1-04): wallets outside India
  'com.venmo', // Venmo
  'com.zellepay.zelle', // Zelle — unverified: owner checks on phone
  'com.squareup.cash', // Cash App
  'com.revolut.revolut', // Revolut
  'com.transferwise.android', // Wise
  'com.eg.android.AlipayGphone', // Alipay
  // QA round 2 (QA2-03, QUESTIONS 35): crypto exchanges and wallets
  'com.binance.dev', // Binance
  'com.wrx.wazirx', // WazirX
  'com.coinbase.android', // Coinbase
  'com.coindcx.btc', // CoinDCX
  'com.coinswitch.kuber', // CoinSwitch
  'zebpay.Application', // ZebPay — unverified: owner checks on phone
  'com.mudrex', // Mudrex — unverified: owner checks on phone
  'io.metamask', // MetaMask
  'com.wallet.crypto.trustapp', // Trust Wallet
  // Shopping app that hosts a wallet (Amazon Pay has no separate app in India; QUESTIONS 12/17)
  'in.amazon.mShop.android.shopping',
];

/**
 * Home-screen (launcher) labels of every built-in payment app (review M5-round7 MUST-2). On a launcher,
 * a tap whose whole label (before any ", 3 notifications" badge) is one of these is refused in both
 * layers, so these apps are never opened by their icon — also the ambiguous names (Navi, Wallet, Kite,
 * Amazon, BHIM), which are NOT refused inside commands or chats. Same map in Kotlin
 * (SafetyLists.PAYMENT_APP_LABELS); a Jest test checks every built-in payment app has a label and the
 * two copies are equal.
 */
export const PAYMENT_APP_LABELS: Readonly<Record<string, readonly string[]>> = {
  'com.google.android.apps.nbu.paisa.user': ['Google Pay', 'GPay', 'Tez'],
  'com.google.android.apps.walletnfcrel': ['Wallet', 'Google Wallet'],
  'com.phonepe.app': ['PhonePe', 'फोनपे'],
  'net.one97.paytm': ['Paytm', 'पेटीएम'],
  'in.org.npci.upiapp': ['BHIM', 'BHIM UPI', 'भीम'],
  'com.mobikwik_new': ['MobiKwik'],
  'com.freecharge.android': ['Freecharge'],
  'com.dreamplug.androidapp': ['CRED'],
  'com.samsung.android.spay': ['Samsung Wallet', 'Samsung Pay'],
  'com.paypal.android.p2pmobile': ['PayPal'],
  'com.sbi.lotusintouch': ['YONO SBI', 'YONO', 'SBI'],
  'com.sbi.SBIFreedomPlus': ['SBI Freedom', 'YONO Lite SBI', 'YONO Lite'],
  'com.snapwork.hdfc': ['HDFC Bank', 'HDFC'],
  'com.hdfcbank.payzapp': ['PayZapp'],
  'com.csam.icici.bank.imobile': ['iMobile', 'iMobile Pay', 'ICICI', 'ICICI Bank'],
  'com.axis.mobile': ['Axis Mobile', 'Axis Bank', 'Axis'],
  'com.msf.kbank.mobile': ['Kotak', 'Kotak Bank', 'Kotak811'],
  'com.bankofbaroda.mconnect': ['bob World', 'BoB World', 'Bank of Baroda'],
  'com.pnb.mobilebanking': ['PNB ONE', 'PNB'],
  'com.naviapp': ['Navi'],
  'money.super.payments': ['super.money', 'super money'],
  'com.zerodha.kite3': ['Kite', 'Kite by Zerodha'],
  'com.nextbillion.groww': ['Groww'],
  'in.amazon.mShop.android.shopping': ['Amazon', 'Amazon Shopping', 'Amazon India'],
  'com.venmo': ['Venmo'],
  'com.zellepay.zelle': ['Zelle'],
  'com.squareup.cash': ['Cash App'],
  'com.revolut.revolut': ['Revolut'],
  'com.transferwise.android': ['Wise'],
  'com.eg.android.AlipayGphone': ['Alipay', '支付宝'],
  'com.binance.dev': ['Binance'],
  'com.wrx.wazirx': ['WazirX'],
  'com.coinbase.android': ['Coinbase'],
  'com.coindcx.btc': ['CoinDCX'],
  'com.coinswitch.kuber': ['CoinSwitch', 'CoinSwitch Kuber'],
  'zebpay.Application': ['ZebPay'],
  'com.mudrex': ['Mudrex'],
  'io.metamask': ['MetaMask'],
  'com.wallet.crypto.trustapp': ['Trust Wallet', 'Trust'],
};

export const BUILTIN_BLOCKED_APPS: readonly string[] = [
  // Authenticators
  'com.google.android.apps.authenticator2',
  'com.azure.authenticator',
  'com.authy.authy',
  'com.duosecurity.duomobile',
  'com.okta.android.auth',
  'com.beemdevelopment.aegis',
  'com.twofasapp',
  'org.fedorahosted.freeotp',
  'org.shadowice.flocke.andotp', // unverified: owner checks on phone
  'com.lastpass.authenticator', // unverified: owner checks on phone
  // Password managers
  'com.x8bit.bitwarden',
  'com.onepassword.android',
  'com.agilebits.onepassword',
  'com.lastpass.lpandroid',
  'com.dashlane',
  'com.kunzisoft.keepass.free',
  'com.kunzisoft.keepass.libre',
  'keepass2android.keepass2android',
  'keepass2android.keepass2android_nonet',
  'proton.android.pass',
  'com.nordpass.android.app', // unverified: owner checks on phone
  'io.enpass.app',
  'com.samsung.android.samsungpass',
  'com.keepersecurity', // unverified: owner checks on phone
];

const PACKAGE = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$/;

/** Accepts a package name or a Play Store link (`…?id=com.example.app`); returns the package or null. */
export function parsePackage(input: string): string | null {
  const s = input.trim();
  const fromLink = /[?&]id=([A-Za-z0-9_.]+)/.exec(s)?.[1];
  const pkg = fromLink ?? s;
  return PACKAGE.test(pkg) && pkg.length <= 150 ? pkg : null;
}

const clean = (list: readonly unknown[] | undefined): string[] =>
  (list ?? []).filter((p): p is string => typeof p === 'string' && PACKAGE.test(p));

export type AppLists = { payment: string[]; blocked: string[]; disabled: string[] };

/** Built-in ∪ remote ∪ user. Remote/user values can only add (malformed entries are ignored). */
export function effectiveAppLists(
  remote: { payment_apps?: readonly unknown[]; blocked_apps?: readonly unknown[]; app_targets_disabled?: readonly unknown[] },
  user: { payment?: readonly unknown[]; blocked?: readonly unknown[] } = {},
): AppLists {
  const merge = (...lists: (readonly unknown[] | undefined)[]) => [...new Set(lists.flatMap((l) => clean(l)))];
  return {
    payment: merge(BUILTIN_PAYMENT_APPS, remote.payment_apps, user.payment),
    blocked: merge(BUILTIN_BLOCKED_APPS, remote.blocked_apps, user.blocked),
    disabled: merge(remote.app_targets_disabled),
  };
}
