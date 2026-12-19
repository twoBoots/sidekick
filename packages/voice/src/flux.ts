import type {
  BuildDeepgramFluxUrlOptions,
  DeepgramFluxServerMessage,
  DeepgramFluxTurnEventType,
} from './types.js';

export const DEFAULT_DEEPGRAM_FLUX_URL = 'wss://api.deepgram.com/v2/listen';
export const DEFAULT_DEEPGRAM_FLUX_MODEL = 'flux-general-en';
export const DEFAULT_DEEPGRAM_FLUX_ENCODING = 'linear16';
export const DEFAULT_DEEPGRAM_FLUX_SAMPLE_RATE = 16000;
export const DEFAULT_LIVE_EOT_THRESHOLD = 0.7;
export const DEFAULT_LIVE_EAGER_EOT_THRESHOLD = 0.5;

const TURN_EVENT_TYPES: ReadonlySet<string> = new Set<DeepgramFluxTurnEventType>([
  'StartOfTurn',
  'Update',
  'EagerEndOfTurn',
  'TurnResumed',
  'EndOfTurn',
]);

const FORBIDDEN_URL_TOKEN_PARAMS = ['token', 'jwt', 'access_token', 'authorization'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isTurnEventType(value: unknown): value is DeepgramFluxTurnEventType {
  return typeof value === 'string' && TURN_EVENT_TYPES.has(value);
}

function assertValidThreshold(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`${label} must be a finite number between 0 and 1.`);
  }
}

/**
 * Builds a Deepgram Flux WebSocket URL without ever embedding authentication tokens in query params.
 */
export function buildDeepgramFluxUrl(options: BuildDeepgramFluxUrlOptions): string {
  const url = new URL(options.baseUrl ?? DEFAULT_DEEPGRAM_FLUX_URL);

  for (const param of FORBIDDEN_URL_TOKEN_PARAMS) {
    url.searchParams.delete(param);
  }

  const model = options.model ?? DEFAULT_DEEPGRAM_FLUX_MODEL;
  const encoding = options.encoding ?? DEFAULT_DEEPGRAM_FLUX_ENCODING;
  const sampleRate = options.sampleRate ?? DEFAULT_DEEPGRAM_FLUX_SAMPLE_RATE;

  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new Error('sampleRate must be a positive finite number.');
  }

  url.searchParams.set('model', model);
  url.searchParams.set('encoding', encoding);
  url.searchParams.set('sample_rate', String(sampleRate));

  if (options.eotTimeoutMs !== undefined) {
    if (!Number.isFinite(options.eotTimeoutMs) || options.eotTimeoutMs <= 0) {
      throw new Error('eotTimeoutMs must be a positive finite number.');
    }
    url.searchParams.set('eot_timeout_ms', String(options.eotTimeoutMs));
  }

  if (options.mode === 'ptt') {
    url.searchParams.set('eot_threshold', '1.0');
    url.searchParams.delete('eager_eot_threshold');
  } else {
    const eotThreshold = options.eotThreshold ?? DEFAULT_LIVE_EOT_THRESHOLD;
    const eagerEotThreshold = options.eagerEotThreshold ?? DEFAULT_LIVE_EAGER_EOT_THRESHOLD;

    assertValidThreshold(eotThreshold, 'eotThreshold');
    assertValidThreshold(eagerEotThreshold, 'eagerEotThreshold');

    url.searchParams.set('eot_threshold', String(eotThreshold));
    url.searchParams.set('eager_eot_threshold', String(eagerEotThreshold));
  }

  return url.toString();
}

/**
 * Builds the WebSocket subprotocol tuple `['token', jwt]` after validating the ephemeral JWT.
 */
export function buildDeepgramSubprotocols(jwt: string): [string, string] {
  if (typeof jwt !== 'string') {
    throw new Error('Ephemeral JWT must be a non-empty string.');
  }

  const trimmed = jwt.trim();
  if (trimmed.length === 0) {
    throw new Error('Ephemeral JWT must be a non-empty string.');
  }

  return ['token', trimmed];
}

/**
 * Creates the Deepgram Flux `ForceEndTurn` JSON control message used when releasing push-to-talk.
 */
export function createForceEndTurnMessage(): string {
  return JSON.stringify({ type: 'ForceEndTurn' });
}

/**
 * Safely parses an incoming Deepgram Flux WebSocket JSON payload without throwing.
 */
export function parseFluxMessage(raw: unknown): DeepgramFluxServerMessage | null {
  if (typeof raw !== 'string') {
    return null;
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }

  if (!isRecord(parsed)) {
    return null;
  }

  const rawType = typeof parsed.type === 'string' ? parsed.type : undefined;

  if (rawType === 'Connected') {
    return {
      type: 'Connected',
      request_id: typeof parsed.request_id === 'string' ? parsed.request_id : undefined,
      sequence_id: typeof parsed.sequence_id === 'number' ? parsed.sequence_id : undefined,
    };
  }

  if (rawType === 'TurnInfo') {
    if (!isTurnEventType(parsed.event)) {
      return {
        type: 'Unknown',
        rawType,
        payload: parsed,
      };
    }

    return {
      type: 'TurnInfo',
      event: parsed.event,
      transcript: typeof parsed.transcript === 'string' ? parsed.transcript : '',
      turn_index: typeof parsed.turn_index === 'number' ? parsed.turn_index : undefined,
      end_of_turn_confidence:
        typeof parsed.end_of_turn_confidence === 'number'
          ? parsed.end_of_turn_confidence
          : undefined,
      sequence_id: typeof parsed.sequence_id === 'number' ? parsed.sequence_id : undefined,
    };
  }

  if (rawType === 'Error') {
    return {
      type: 'Error',
      code: typeof parsed.code === 'string' ? parsed.code : undefined,
      description: typeof parsed.description === 'string' ? parsed.description : undefined,
      message: typeof parsed.message === 'string' ? parsed.message : undefined,
      sequence_id: typeof parsed.sequence_id === 'number' ? parsed.sequence_id : undefined,
    };
  }

  return {
    type: 'Unknown',
    rawType,
    payload: parsed,
  };
}
