import { redact } from './redact';

export type DebugReportInput = {
  appVersion: string;
  buildProfile: string;
  device: Record<string, string | number | null>;
  logs: string[];
  /** Compact screen JSON strings from the native ScreenRecorder. */
  screens: string[];
  agt9?: unknown;
  note?: string;
};

/** Row shape for public.debug_reports (supabase/migrations/*_debug_reports.sql). */
export type DebugReportRow = {
  app_version: string;
  build_profile: 'development' | 'preview';
  device: Record<string, string | number | null>;
  logs: string[];
  screens: unknown[];
  agt9: unknown;
  note: string | null;
};

export const MAX_REPORT_LOG_LINES = 500;
export const MAX_REPORT_SCREENS = 20;

/**
 * Builds the row to upload. Throws for production builds: debug reports are
 * development/preview only. Every log line is redacted again here.
 */
export function buildDebugReport(input: DebugReportInput): DebugReportRow {
  if (input.buildProfile !== 'development' && input.buildProfile !== 'preview') {
    throw new Error('Debug reports are only available in development and preview builds.');
  }
  const screens = input.screens.slice(-MAX_REPORT_SCREENS).map((s) => {
    try {
      return JSON.parse(s) as unknown;
    } catch {
      return { unparsable: true };
    }
  });
  return {
    app_version: input.appVersion.slice(0, 50),
    build_profile: input.buildProfile,
    device: input.device,
    logs: input.logs.slice(-MAX_REPORT_LOG_LINES).map(redact),
    screens,
    agt9: input.agt9 ?? null,
    note: input.note ? redact(input.note).slice(0, 2000) : null,
  };
}
