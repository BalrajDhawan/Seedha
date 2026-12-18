import { Link } from 'expo-router';
import { useMemo } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';

import { checkSigning, readInstalledCerts } from '../about/signing';
import { brand } from '../brand';
import { buildInfo } from '../config/build';
import { nativeAgent } from '../native/agent';
import { Button } from '../ui/Button';
import { useTheme } from '../ui/AppearanceProvider';
import { installedNativeBuild } from '../updates/UpdatesProvider';

/** The official download places (the same list the "Update needed" button is limited to — UPD-2). */
const officialDownloadPages = (): string[] => brand.officialDownloadPrefixes.map((p) => `https://${p.host}${p.path}`);

/**
 * OSS-4 About: version, open-source licence, the signing certificate fingerprint (published one + the one this
 * installed copy is signed with), and how to check an APK before installing it. Official links only.
 */
export default function About() {
  const { colors, ui } = useTheme();
  const check = useMemo(() => checkSigning(readInstalledCerts(nativeAgent), brand.officialSigningCertSha256), []);
  const build = installedNativeBuild().installed;

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} testID="about-screen">
      <Text style={ui.h1}>{brand.displayName}</Text>
      <Text style={ui.body}>{brand.tagline}</Text>
      <Text style={ui.muted} testID="about-version">
        Version {buildInfo.appVersion}
        {build !== null ? ` · build ${build}` : ''} · {buildInfo.buildProfile}
      </Text>

      <View style={ui.card} testID="about-signing">
        <Text style={ui.h2}>Is this the official app?</Text>
        <Text style={ui.body}>Official builds are signed with this certificate (SHA-256 fingerprint):</Text>
        <Text style={ui.mono} selectable testID="about-official-fp">
          {brand.officialSigningCertSha256 ?? 'Not published yet — the app is in a private test. It will be shown here and on the releases page.'}
        </Text>
        <Text style={ui.body}>This copy on your phone is signed with:</Text>
        <Text style={ui.mono} selectable testID="about-installed-fp">
          {check.kind === 'unknown' ? 'Your phone could not tell (or this is not the Android app).' : check.kind === 'official' ? check.installed : check.installed.join('\n')}
        </Text>
        <Text
          style={[ui.body, { fontWeight: '700', color: check.kind === 'official' ? colors.ok : check.kind === 'different' ? colors.bad : colors.text }]}
          testID="about-signing-result"
        >
          {check.kind === 'official'
            ? 'Match: this copy is signed with the official key.'
            : check.kind === 'different'
              ? 'Different: this copy was NOT signed with the official key. It may be a test build or an unofficial copy. Install the app only from the official links below.'
              : check.kind === 'not-published'
                ? 'No official fingerprint has been published yet, so there is nothing to compare with.'
                : 'Nothing to compare.'}
        </Text>
        <Text style={ui.muted}>
          A fake copy could change this screen too, so the safest check is on the file before you install it (below).
        </Text>
      </View>

      <View style={ui.card} testID="about-verify">
        <Text style={ui.h2}>Install only from official links</Text>
        {officialDownloadPages().map((u) => (
          <Text key={u} style={ui.mono} selectable>
            {u}
          </Text>
        ))}
        <Button title="Open the official download page" secondary onPress={() => void Linking.openURL(brand.releasesUrl).catch(() => {})} testID="about-releases" />
        <Text style={ui.h2}>Check a downloaded APK</Text>
        <Text style={ui.body}>
          1. Every release note lists the APK&apos;s SHA-256 and the certificate fingerprint above.{'\n'}
          2. On a computer: <Text style={ui.mono}>sha256sum file.apk</Text> (Windows:{' '}
          <Text style={ui.mono}>certutil -hashfile file.apk SHA256</Text>) and compare with the release note. Phone
          apps that show a file&apos;s SHA-256 work too.{'\n'}
          3. Developers: <Text style={ui.mono}>apksigner verify --print-certs file.apk</Text> must show the certificate
          fingerprint above.{'\n'}
          If anything differs, do not install it.
        </Text>
      </View>

      <View style={ui.card} testID="about-oss">
        <Text style={ui.h2}>Open source</Text>
        <Text style={ui.body}>
          Free and open source under the {brand.license} licence. Anyone may read, use and change the code. The name and
          logo are not part of the licence: copies made by others must use their own name.
        </Text>
        <Text style={ui.mono} selectable testID="about-source">
          {brand.sourceUrl}
        </Text>
      </View>

      <Link href="/collect" style={ui.link} testID="about-collect">
        What we collect
      </Link>
      <Link href="/legal/privacy" style={ui.link}>
        Privacy policy
      </Link>
      <Link href="/legal/terms" style={ui.link}>
        Terms of use
      </Link>
    </ScrollView>
  );
}
