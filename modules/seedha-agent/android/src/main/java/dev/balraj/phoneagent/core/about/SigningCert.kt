package dev.balraj.phoneagent.core.about

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import java.security.MessageDigest

/**
 * OSS-4: the SHA-256 fingerprint of the certificate this installed copy of the app is signed with, so the
 * About screen can show it next to the officially published one. Read-only; nothing leaves the phone.
 * The formatting is pure (JVM-tested in SigningCertTest); only [read] touches Android.
 */
object SigningCert {
  /** "AB:CD:…" (32 upper-case hex pairs), the same format `apksigner` / `keytool` print. */
  fun sha256Fingerprint(der: ByteArray): String =
    MessageDigest.getInstance("SHA-256").digest(der).joinToString(":") { "%02X".format(it) }

  /** The current signer(s) of this app (normally one). Empty if Android does not say. */
  fun read(context: Context): List<String> {
    val pm = context.packageManager
    val info = if (Build.VERSION.SDK_INT >= 33) {
      pm.getPackageInfo(context.packageName, PackageManager.PackageInfoFlags.of(PackageManager.GET_SIGNING_CERTIFICATES.toLong()))
    } else {
      @Suppress("DEPRECATION")
      pm.getPackageInfo(context.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
    }
    // apkContentsSigners = the certificate(s) that signed this APK now, without older rotated keys.
    val signers = info.signingInfo?.apkContentsSigners ?: return emptyList()
    return signers.map { sha256Fingerprint(it.toByteArray()) }.distinct()
  }
}
