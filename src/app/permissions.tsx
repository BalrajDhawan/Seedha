import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { trackSetupStep } from '../analytics/client';
import { useSetup } from '../onboarding/SetupProvider';
import { fixPermission, openMakerSettings } from '../permissions/actions';
import { buildChecklist, isComplete, progress, type ChecklistItem, type StepState } from '../permissions/checklist';
import { STEP_COPY } from '../permissions/copy';
import { tipsFor } from '../permissions/oem';
import { usePermissionStates } from '../permissions/usePermissionStates';
import { useTheme } from '../ui/AppearanceProvider';
import { Button } from '../ui/Button';

/**
 * ONB-2: guided permission setup. Shows the REAL state of each permission (✓/✗), read
 * from the phone and re-read whenever the user comes back from Settings. Used both as
 * the first-run setup step and later from Settings → Phone setup.
 */
export default function Permissions() {
  const router = useRouter();
  const { ui } = useTheme();
  const setup = useSetup();
  const { states, refresh } = usePermissionStates();
  const items = buildChecklist(states);
  const { done, total } = progress(items);
  const a11yOn = items.find((i) => i.id === 'accessibility')?.state === 'done';
  const onboarding = setup.status !== 'done';
  // ANL-2 setup funnel: the checklist was shown (once per account).
  useEffect(() => trackSetupStep('setup_shown'), []);

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} testID="permissions-screen">
      <Text style={ui.h1} accessibilityRole="header">
        Set up your phone
      </Text>
      <Text style={ui.body} testID="perm-progress">
        {done} of {total} ready
      </Text>
      <Text style={ui.muted}>
        Only &quot;Screen access&quot; is required. The others make voice commands and long tasks work better. Come back
        here any time from Settings → Phone setup.
      </Text>

      {items.map((item) => (
        <PermissionCard
          key={item.id}
          item={item}
          onFix={async () => {
            await fixPermission(item.id, states.sdkInt);
            refresh();
          }}
          battery={item.id === 'battery' ? tipsFor(states.manufacturer, states.brand) : undefined}
        />
      ))}

      <Button title="Check again" secondary onPress={refresh} testID="perm-recheck" />

      {onboarding && (
        <View style={ui.card}>
          {!a11yOn && (
            <Text style={ui.body} testID="perm-required-note">
              Tasks can&apos;t start until Screen access is on. You can finish this later.
            </Text>
          )}
          <Button
            title={a11yOn ? 'Continue' : 'Skip for now'}
            secondary={!a11yOn}
            onPress={() => router.push('/tutorial')}
            testID="perm-continue"
          />
        </View>
      )}
    </ScrollView>
  );
}

function StateBadge({ id, state }: { id: string; state: StepState }) {
  const { ui, colors } = useTheme();
  const label: Record<StepState, string> = {
    done: '✓ Done',
    not_needed: '✓ Not needed on this phone',
    todo: '✗ Not yet',
    unknown: '? Could not check — follow the steps',
  };
  const color = isComplete(state) ? colors.ok : state === 'todo' ? colors.bad : colors.muted;
  return (
    <Text
      style={[ui.body, { color, fontWeight: '700' }]}
      testID={`perm-${id}-state`}
      accessibilityLabel={isComplete(state) ? 'Done' : state === 'todo' ? 'Not done yet' : 'Unknown'}
    >
      {label[state]}
    </Text>
  );
}

function PermissionCard({
  item,
  onFix,
  battery,
}: {
  item: ChecklistItem;
  onFix: () => void;
  battery?: ReturnType<typeof tipsFor>;
}) {
  const { ui } = useTheme();
  const copy = STEP_COPY[item.id];
  const [opened, setOpened] = useState('');
  const complete = isComplete(item.state);
  return (
    <View style={ui.card} testID={`perm-${item.id}`}>
      <Text style={ui.h2} accessibilityRole="header">
        {copy.title}
        {item.required ? ' (required)' : ''}
      </Text>
      <StateBadge id={item.id} state={item.state} />
      <Text style={ui.body}>{copy.why}</Text>
      {!!item.note && (
        <Text style={ui.body} testID={`perm-${item.id}-note`}>
          {item.note}
        </Text>
      )}
      {!complete && (
        <>
          {copy.how.map((line, i) => (
            <Text key={i} style={ui.muted}>
              {i + 1}. {line}
            </Text>
          ))}
          <Button title={copy.button} onPress={onFix} testID={`perm-${item.id}-fix`} />
        </>
      )}
      {battery && complete && battery.family !== 'other' && (
        <Text style={ui.body} testID="perm-battery-oem-note">
          Android allows it, but {battery.label} can still close apps in the background. Also check the extra steps
          below.
        </Text>
      )}
      {battery && (
        <View testID="oem-tips" style={{ gap: 6 }}>
          <Text style={[ui.body, { fontWeight: '700' }]} testID="oem-label">
            Extra steps for {battery.label}
          </Text>
          {battery.steps.map((line, i) => (
            <Text key={i} style={ui.muted}>
              • {line}
            </Text>
          ))}
          <Button
            title={battery.components.length ? "Open the phone maker's settings" : 'Open App info'}
            secondary
            onPress={() => setOpened(openMakerSettings(battery))}
            testID="oem-open"
          />
          {!!opened && <Text style={ui.muted}>Opened: {opened}</Text>}
        </View>
      )}
    </View>
  );
}
