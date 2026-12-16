import { requireOptionalNativeModule } from 'expo';

import type { PhoneAgentCoreNative } from './PhoneAgentCore.types';

/** Null on web and in tests; the wrapper in src/native/agent.ts falls back to a mock. */
export default requireOptionalNativeModule<PhoneAgentCoreNative>('PhoneAgentCore');
