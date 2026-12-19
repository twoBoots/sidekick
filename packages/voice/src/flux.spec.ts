import { describe, expect, it } from 'vitest';
import {
  buildDeepgramFluxUrl,
  buildDeepgramSubprotocols,
  createForceEndTurnMessage,
  parseFluxMessage,
} from './flux.js';

describe('Deepgram Flux protocol helpers', () => {
  describe('buildDeepgramFluxUrl', () => {
    it('builds default PTT URL with eot_threshold=1.0 and omits eager_eot_threshold', () => {
      const url = new URL(buildDeepgramFluxUrl({ mode: 'ptt' }));

      expect(url.origin + url.pathname).toBe('wss://api.deepgram.com/v2/listen');
      expect(url.searchParams.get('model')).toBe('flux-general-en');
      expect(url.searchParams.get('encoding')).toBe('linear16');
      expect(url.searchParams.get('sample_rate')).toBe('16000');
      expect(url.searchParams.get('eot_threshold')).toBe('1.0');
      expect(url.searchParams.has('eager_eot_threshold')).toBe(false);
    });

    it('forces eot_threshold=1.0 and omits eager_eot_threshold in ptt mode even when overrides are passed', () => {
      const url = new URL(
        buildDeepgramFluxUrl({
          mode: 'ptt',
          eotThreshold: 0.6,
          eagerEotThreshold: 0.4,
        }),
      );

      expect(url.searchParams.get('eot_threshold')).toBe('1.0');
      expect(url.searchParams.has('eager_eot_threshold')).toBe(false);
    });

    it('builds default live URL with eot_threshold=0.7 and eager_eot_threshold=0.5', () => {
      const url = new URL(buildDeepgramFluxUrl({ mode: 'live' }));

      expect(url.searchParams.get('model')).toBe('flux-general-en');
      expect(url.searchParams.get('encoding')).toBe('linear16');
      expect(url.searchParams.get('sample_rate')).toBe('16000');
      expect(url.searchParams.get('eot_threshold')).toBe('0.7');
      expect(url.searchParams.get('eager_eot_threshold')).toBe('0.5');
    });

    it('supports custom baseUrl, model, encoding, sampleRate, thresholds, and eotTimeoutMs', () => {
      const url = new URL(
        buildDeepgramFluxUrl({
          mode: 'live',
          baseUrl: 'wss://voice.example.com/flux?token=leak&jwt=leak2',
          model: 'flux-custom',
          encoding: 'opus',
          sampleRate: 24000,
          eotThreshold: 0.85,
          eagerEotThreshold: 0.45,
          eotTimeoutMs: 5000,
        }),
      );

      expect(url.origin + url.pathname).toBe('wss://voice.example.com/flux');
      expect(url.searchParams.get('model')).toBe('flux-custom');
      expect(url.searchParams.get('encoding')).toBe('opus');
      expect(url.searchParams.get('sample_rate')).toBe('24000');
      expect(url.searchParams.get('eot_threshold')).toBe('0.85');
      expect(url.searchParams.get('eager_eot_threshold')).toBe('0.45');
      expect(url.searchParams.get('eot_timeout_ms')).toBe('5000');
      expect(url.searchParams.has('token')).toBe(false);
      expect(url.searchParams.has('jwt')).toBe(false);
    });

    it('rejects invalid sampleRate or out-of-range thresholds', () => {
      expect(() => buildDeepgramFluxUrl({ mode: 'live', sampleRate: 0 })).toThrow();
      expect(() => buildDeepgramFluxUrl({ mode: 'live', eotThreshold: 1.5 })).toThrow();
      expect(() => buildDeepgramFluxUrl({ mode: 'live', eagerEotThreshold: -0.1 })).toThrow();
      expect(() => buildDeepgramFluxUrl({ mode: 'live', eotTimeoutMs: -100 })).toThrow();
    });
  });

  describe('buildDeepgramSubprotocols', () => {
    it('returns the token subprotocol tuple for a valid ephemeral JWT', () => {
      expect(buildDeepgramSubprotocols('  eyJhbGciOiJIUzI1NiJ9.payload.sig  ')).toEqual([
        'token',
        'eyJhbGciOiJIUzI1NiJ9.payload.sig',
      ]);
    });

    it('throws when the JWT is empty or whitespace-only', () => {
      expect(() => buildDeepgramSubprotocols('')).toThrow();
      expect(() => buildDeepgramSubprotocols('   \t\n  ')).toThrow();
    });
  });

  describe('createForceEndTurnMessage', () => {
    it('serializes the ForceEndTurn control message', () => {
      expect(createForceEndTurnMessage()).toBe('{"type":"ForceEndTurn"}');
      expect(JSON.parse(createForceEndTurnMessage())).toEqual({ type: 'ForceEndTurn' });
    });
  });

  describe('parseFluxMessage', () => {
    it('parses Connected messages', () => {
      const msg = parseFluxMessage(
        JSON.stringify({
          type: 'Connected',
          request_id: 'req-123',
          sequence_id: 0,
        }),
      );

      expect(msg).toEqual({
        type: 'Connected',
        request_id: 'req-123',
        sequence_id: 0,
      });
    });

    it('parses TurnInfo messages across all turn lifecycle events', () => {
      const events = [
        'StartOfTurn',
        'Update',
        'EagerEndOfTurn',
        'TurnResumed',
        'EndOfTurn',
      ] as const;

      for (const event of events) {
        const msg = parseFluxMessage(
          JSON.stringify({
            type: 'TurnInfo',
            event,
            transcript: 'create a task',
            turn_index: 2,
            end_of_turn_confidence: 0.92,
            sequence_id: 4,
          }),
        );

        expect(msg).toEqual({
          type: 'TurnInfo',
          event,
          transcript: 'create a task',
          turn_index: 2,
          end_of_turn_confidence: 0.92,
          sequence_id: 4,
        });
      }
    });

    it('defaults missing transcript in TurnInfo to an empty string', () => {
      const msg = parseFluxMessage(
        JSON.stringify({
          type: 'TurnInfo',
          event: 'StartOfTurn',
        }),
      );

      expect(msg).toEqual({
        type: 'TurnInfo',
        event: 'StartOfTurn',
        transcript: '',
        turn_index: undefined,
        end_of_turn_confidence: undefined,
        sequence_id: undefined,
      });
    });

    it('parses Error messages', () => {
      const msg = parseFluxMessage(
        JSON.stringify({
          type: 'Error',
          code: 'INVALID_AUDIO',
          description: 'Unsupported sample rate',
          sequence_id: 7,
        }),
      );

      expect(msg).toEqual({
        type: 'Error',
        code: 'INVALID_AUDIO',
        description: 'Unsupported sample rate',
        message: undefined,
        sequence_id: 7,
      });
    });

    it('returns Unknown for unrecognized message types or unknown TurnInfo events', () => {
      expect(parseFluxMessage(JSON.stringify({ type: 'Metadata', duration: 1.5 }))).toEqual({
        type: 'Unknown',
        rawType: 'Metadata',
        payload: { type: 'Metadata', duration: 1.5 },
      });

      expect(parseFluxMessage(JSON.stringify({ type: 'TurnInfo', event: 'FutureEvent' }))).toEqual({
        type: 'Unknown',
        rawType: 'TurnInfo',
        payload: { type: 'TurnInfo', event: 'FutureEvent' },
      });
    });

    it('returns null safely for invalid JSON, non-strings, arrays, and primitives', () => {
      expect(parseFluxMessage(null)).toBeNull();
      expect(parseFluxMessage(undefined)).toBeNull();
      expect(parseFluxMessage(new ArrayBuffer(4))).toBeNull();
      expect(parseFluxMessage('')).toBeNull();
      expect(parseFluxMessage('   ')).toBeNull();
      expect(parseFluxMessage('{not-valid-json')).toBeNull();
      expect(parseFluxMessage('[1, 2, 3]')).toBeNull();
      expect(parseFluxMessage('"plain string"')).toBeNull();
    });
  });
});
