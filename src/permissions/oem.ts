import { brand } from '../brand';

/**
 * Phone-maker battery tips for ONB-2(e). Many Android brands close background apps
 * on their own; these steps keep a running task alive. Keyed by Build.MANUFACTURER
 * (and Build.BRAND, because e.g. Redmi/POCO phones report "Xiaomi" or their own brand).
 * Kept in TypeScript so the wording can be fixed over the air.
 */
export type OemFamily = 'xiaomi' | 'oppo_realme' | 'vivo' | 'samsung' | 'oneplus' | 'other';

export type OemTips = {
  family: OemFamily;
  /** Shown in the heading, e.g. "Xiaomi, Redmi and POCO phones". */
  label: string;
  steps: string[];
  /** Maker settings screens to try, in order (package, activity). Phones differ, so several are listed. */
  components: { pkg: string; cls: string; label: string }[];
};

const MATCHERS: [OemFamily, RegExp][] = [
  ['xiaomi', /xiaomi|redmi|poco|blackshark/],
  ['oneplus', /oneplus/],
  ['oppo_realme', /oppo|realme/],
  ['vivo', /vivo|iqoo/],
  ['samsung', /samsung/],
];

export function oemFamily(manufacturer: string, deviceBrand = ''): OemFamily {
  const m = manufacturer.toLowerCase();
  const b = deviceBrand.toLowerCase();
  // Brand first: some OnePlus phones report manufacturer "OPPO" but brand "OnePlus".
  for (const [family, re] of MATCHERS) if (re.test(b)) return family;
  for (const [family, re] of MATCHERS) if (re.test(m)) return family;
  return 'other';
}

const name = brand.displayName;
const lockInRecents = `Open the recent apps screen, press and hold the ${name} card and tap the lock icon, so it is not cleared.`;

export const OEM_TIPS: Record<OemFamily, OemTips> = {
  xiaomi: {
    family: 'xiaomi',
    label: 'Xiaomi, Redmi and POCO phones',
    steps: [
      `Settings → Apps → Manage apps → ${name} → turn on Autostart.`,
      `In the same screen: Battery saver → No restrictions.`,
      lockInRecents,
    ],
    components: [
      { pkg: 'com.miui.securitycenter', cls: 'com.miui.permcenter.autostart.AutoStartManagementActivity', label: 'Autostart' },
      { pkg: 'com.miui.powerkeeper', cls: 'com.miui.powerkeeper.ui.HiddenAppsConfigActivity', label: 'Battery saver' },
    ],
  },
  oppo_realme: {
    family: 'oppo_realme',
    label: 'Oppo and Realme phones',
    steps: [
      `Settings → Apps → App management → ${name} → Battery usage → turn on "Allow background activity" (and "Allow auto launch" if you see it).`,
      `If you see "Battery optimisation", choose ${name} → Don't optimise.`,
      lockInRecents,
    ],
    components: [
      { pkg: 'com.coloros.safecenter', cls: 'com.coloros.safecenter.permission.startup.StartupAppListActivity', label: 'Auto launch' },
      { pkg: 'com.coloros.safecenter', cls: 'com.coloros.safecenter.startupapp.StartupAppListActivity', label: 'Auto launch' },
      { pkg: 'com.oppo.safe', cls: 'com.oppo.safe.permission.startup.StartupAppListActivity', label: 'Auto launch' },
    ],
  },
  vivo: {
    family: 'vivo',
    label: 'Vivo and iQOO phones',
    steps: [
      `Settings → Battery → Background power consumption management → ${name} → Allow (or "Don't restrict").`,
      `i Manager (or Settings → Apps) → Autostart → turn on ${name}.`,
      lockInRecents,
    ],
    components: [
      { pkg: 'com.vivo.permissionmanager', cls: 'com.vivo.permissionmanager.activity.BgStartUpManagerActivity', label: 'Autostart' },
      { pkg: 'com.iqoo.secure', cls: 'com.iqoo.secure.ui.phoneoptimize.BgStartUpManager', label: 'Autostart' },
    ],
  },
  samsung: {
    family: 'samsung',
    label: 'Samsung phones',
    steps: [
      `Settings → Apps → ${name} → Battery → choose Unrestricted.`,
      `Settings → Battery → Background usage limits: make sure ${name} is NOT in "Sleeping apps" or "Deep sleeping apps" (you can add it to "Never sleeping apps").`,
    ],
    components: [
      { pkg: 'com.samsung.android.lool', cls: 'com.samsung.android.sm.battery.ui.BatteryActivity', label: 'Battery' },
      { pkg: 'com.samsung.android.sm', cls: 'com.samsung.android.sm.battery.ui.BatteryActivity', label: 'Battery' },
    ],
  },
  oneplus: {
    family: 'oneplus',
    label: 'OnePlus phones',
    steps: [
      `Settings → Apps → ${name} → Battery usage → turn on "Allow background activity" (older phones: Battery optimisation → Don't optimise).`,
      lockInRecents,
    ],
    components: [
      { pkg: 'com.oneplus.security', cls: 'com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity', label: 'Auto launch' },
    ],
  },
  other: {
    family: 'other',
    label: 'Your phone',
    steps: [
      `Settings → Apps → ${name} → Battery → choose Unrestricted (or "Don't optimise").`,
      `If your phone has an "Autostart" or "Background activity" switch for apps, turn it on for ${name}.`,
    ],
    components: [],
  },
};

export const tipsFor = (manufacturer: string, deviceBrand = ''): OemTips => OEM_TIPS[oemFamily(manufacturer, deviceBrand)];
