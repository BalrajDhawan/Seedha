package dev.balraj.phoneagent.core

import dev.balraj.phoneagent.core.permissions.PermissionLogic
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PermissionLogicTest {
  private val pkg = "dev.balraj.phoneagent"
  private val cls = "dev.balraj.phoneagent.core.AgentAccessibilityService"

  @Test
  fun restrictedSettingsNotNeededBeforeAndroid13() {
    assertEquals("not_needed", PermissionLogic.restrictedSettingsState(32, PermissionLogic.MODE_ERRORED, false))
    assertEquals("not_needed", PermissionLogic.restrictedSettingsState(28, null, false))
  }

  @Test
  fun restrictedSettingsFollowsAppOpOnAndroid13Plus() {
    assertEquals("restricted", PermissionLogic.restrictedSettingsState(33, PermissionLogic.MODE_ERRORED, false))
    assertEquals("restricted", PermissionLogic.restrictedSettingsState(35, PermissionLogic.MODE_IGNORED, false))
    assertEquals("allowed", PermissionLogic.restrictedSettingsState(34, PermissionLogic.MODE_ALLOWED, false))
    assertEquals("allowed", PermissionLogic.restrictedSettingsState(34, PermissionLogic.MODE_DEFAULT, false))
    assertEquals("allowed", PermissionLogic.restrictedSettingsState(33, PermissionLogic.MODE_DEFAULT, false))
    assertEquals("unknown", PermissionLogic.restrictedSettingsState(36, null, false))
  }

  @Test
  fun modeDefaultOnAndroid15PlusIsNeverShownAsAllowed() {
    for (sdk in listOf(35, 36)) {
      // Sideloaded from a browser download (our only channel): still blocked.
      assertEquals("restricted", PermissionLogic.restrictedSettingsState(sdk, PermissionLogic.MODE_DEFAULT, false, installedFromStore = false))
      // Store install or installer unknown: we cannot tell, so "?" — never ✓.
      assertEquals("unknown", PermissionLogic.restrictedSettingsState(sdk, PermissionLogic.MODE_DEFAULT, false, installedFromStore = true))
      assertEquals("unknown", PermissionLogic.restrictedSettingsState(sdk, PermissionLogic.MODE_DEFAULT, false, installedFromStore = null))
      // Only an explicit allow (or Accessibility already on) gives ✓.
      assertEquals("allowed", PermissionLogic.restrictedSettingsState(sdk, PermissionLogic.MODE_ALLOWED, false, installedFromStore = false))
      assertEquals("allowed", PermissionLogic.restrictedSettingsState(sdk, PermissionLogic.MODE_DEFAULT, true, installedFromStore = false))
      assertEquals("restricted", PermissionLogic.restrictedSettingsState(sdk, PermissionLogic.MODE_ERRORED, false, installedFromStore = true))
    }
  }

  @Test
  fun installSourceClassification() {
    assertEquals(false, PermissionLogic.installedFromStore(null, lookupFailed = false))
    assertEquals(false, PermissionLogic.installedFromStore("com.google.android.packageinstaller", lookupFailed = false))
    assertEquals(false, PermissionLogic.installedFromStore("com.android.chrome", lookupFailed = false))
    assertEquals(true, PermissionLogic.installedFromStore("com.android.vending", lookupFailed = false))
    assertEquals(null, PermissionLogic.installedFromStore("com.android.vending", lookupFailed = true))
  }

  @Test
  fun restrictedSettingsCountsAsAllowedOnceAccessibilityIsOn() {
    assertEquals("allowed", PermissionLogic.restrictedSettingsState(35, PermissionLogic.MODE_ERRORED, true))
    assertEquals("allowed", PermissionLogic.restrictedSettingsState(35, null, true))
  }

  @Test
  fun findsServiceInEnabledListFullAndShortForms() {
    assertTrue(PermissionLogic.isServiceInEnabledList("$pkg/$cls", pkg, cls))
    assertTrue(PermissionLogic.isServiceInEnabledList("com.other/.X:$pkg/.core.AgentAccessibilityService", pkg, cls))
    assertTrue(PermissionLogic.isServiceInEnabledList("com.a/com.a.B:$pkg/$cls:com.c/.D", pkg, cls))
  }

  @Test
  fun rejectsMissingOrLookalikeServices() {
    assertFalse(PermissionLogic.isServiceInEnabledList(null, pkg, cls))
    assertFalse(PermissionLogic.isServiceInEnabledList("", pkg, cls))
    assertFalse(PermissionLogic.isServiceInEnabledList("com.other/.X", pkg, cls))
    // Same class name in another package (a fake app) does not count.
    assertFalse(PermissionLogic.isServiceInEnabledList("dev.balraj.phoneagent.evil/$cls", pkg, cls))
    // The sandbox app's package is a prefix lookalike.
    assertFalse(PermissionLogic.isServiceInEnabledList("$pkg.sandbox/.core.AgentAccessibilityService", pkg, cls))
    assertFalse(PermissionLogic.isServiceInEnabledList("garbage-without-slash", pkg, cls))
  }

  @Test
  fun notificationsNeedBothSwitchAndAndroid13Permission() {
    assertTrue(PermissionLogic.notificationsOn(33, runtimePermissionGranted = true, notificationsEnabled = true))
    assertFalse(PermissionLogic.notificationsOn(33, runtimePermissionGranted = false, notificationsEnabled = true))
    assertFalse(PermissionLogic.notificationsOn(30, runtimePermissionGranted = true, notificationsEnabled = false))
    assertTrue(PermissionLogic.notificationsOn(30, runtimePermissionGranted = false, notificationsEnabled = true))
  }
}
