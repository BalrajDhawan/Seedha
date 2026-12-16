import { ProviderError } from './errors';
import type { FetchLike } from './http';
import { OpenAIResponsesProvider } from './openai';
import type { ChatGptSession } from './siwc/flow';
import type { AIProvider, CompleteInput, ProviderResponse } from './types';

/**
 * ChatGPT plan (AI-5): the Responses API with the signed-in user's access token,
 * `store: false` and `stream: true`. An expired token is refreshed before the call; on a
 * 401 we refresh once and retry. Plan usage limits come back as rate limits.
 */
export class ChatGptProvider implements AIProvider {
  readonly id = 'chatgpt';
  private forceRefresh = false;
  private readonly inner: OpenAIResponsesProvider;

  constructor(
    private readonly session: ChatGptSession,
    opts: { baseUrl: string; fetchImpl?: FetchLike },
  ) {
    this.inner = new OpenAIResponsesProvider({
      providerId: 'chatgpt',
      stream: true,
      baseUrl: opts.baseUrl,
      fetchImpl: opts.fetchImpl,
      getToken: () => {
        const force = this.forceRefresh;
        this.forceRefresh = false;
        return this.session.getAccessToken(force);
      },
    });
  }

  async complete(input: CompleteInput): Promise<ProviderResponse> {
    try {
      return await this.inner.complete(input);
    } catch (e) {
      if (e instanceof ProviderError && e.kind === 'auth' && e.status === 401) {
        this.forceRefresh = true;
        return this.inner.complete(input);
      }
      throw e;
    }
  }
}
