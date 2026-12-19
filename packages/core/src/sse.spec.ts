import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createSSEParser, parseSSEStream, type SidekickSSEParseResult } from './sse.js';

function encode(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function streamFromChunks(chunks: readonly Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(chunk);
      }
      controller.close();
    },
  });
}

describe('createSSEParser', () => {
  it('parses valid SSE frames with id, event, comments, and keep-alives', () => {
    const results: SidekickSSEParseResult[] = [];
    const parser = createSSEParser((result) => results.push(result));

    parser.feed(
      [
        ': keep-alive',
        '',
        'id: evt-1',
        'event: sidekick',
        'data: {"type":"turn_start","turnId":"t1","mode":"command"}',
        '',
        ': another comment',
        'retry: 3000',
        'data:{"type":"turn_end","turnId":"t1","finishReason":"stop"}',
        '',
        '',
      ].join('\n'),
    );
    parser.flush();

    expect(results).toHaveLength(2);
    expect(results[0]).toEqual({
      ok: true,
      id: 'evt-1',
      eventName: 'sidekick',
      event: { type: 'turn_start', turnId: 't1', mode: 'command' },
    });
    expect(results[1]).toEqual({
      ok: true,
      event: { type: 'turn_end', turnId: 't1', finishReason: 'stop' },
    });
  });

  it('handles multi-byte UTF-8 characters split across Uint8Array chunks', () => {
    const results: SidekickSSEParseResult[] = [];
    const parser = createSSEParser((result) => results.push(result));

    const payload =
      'data: {"type":"spoken","turnId":"t1","delta":"Hello 🚀 世界","final":true}\n\n';
    const bytes = encode(payload);

    // Split inside the 4-byte UTF-8 sequence for 🚀 and 3-byte sequence for 世
    for (let i = 0; i < bytes.length; i += 2) {
      parser.feed(bytes.subarray(i, i + 2));
    }
    parser.flush();

    expect(results).toHaveLength(1);
    expect(results[0]).toEqual({
      ok: true,
      event: {
        type: 'spoken',
        turnId: 't1',
        delta: 'Hello 🚀 世界',
        final: true,
      },
    });
  });

  it('normalizes CRLF, CR, LF, and split CRLF boundaries across chunks', () => {
    const results: SidekickSSEParseResult[] = [];
    const parser = createSSEParser((result) => results.push(result));

    // Split right between \r and \n across chunks, and test standalone \r
    parser.feed('data: {"type":"spoken",');
    parser.feed('\r');
    parser.feed('\ndata: "turnId":"t1","delta":"line1\\nline2","final":false}\r\n\r');
    parser.feed('\n');
    parser.feed('data: {"type":"turn_end","turnId":"t1","finishReason":"stop"}\r\r');
    parser.flush();

    expect(results).toHaveLength(2);
    expect(results[0]).toEqual({
      ok: true,
      event: {
        type: 'spoken',
        turnId: 't1',
        delta: 'line1\nline2',
        final: false,
      },
    });
    expect(results[1]).toEqual({
      ok: true,
      event: {
        type: 'turn_end',
        turnId: 't1',
        finishReason: 'stop',
      },
    });
  });

  it('joins multi-line data fields with newline and flushes trailing incomplete termination', () => {
    const results: SidekickSSEParseResult[] = [];
    const parser = createSSEParser((result) => results.push(result));

    parser.feed('data: {\n');
    parser.feed('data: "type":"invalidate",\n');
    parser.feed('data: "turnId":"t1",\n');
    parser.feed('data: "keys":["tasks"]\n');
    parser.feed('data: }');
    parser.flush();

    expect(results).toHaveLength(1);
    expect(results[0]).toEqual({
      ok: true,
      event: {
        type: 'invalidate',
        turnId: 't1',
        keys: ['tasks'],
      },
    });
  });

  it('reports malformed JSON and Zod schema failures without terminating subsequent frames', () => {
    const results: SidekickSSEParseResult[] = [];
    const parser = createSSEParser((result) => results.push(result));

    parser.feed(
      [
        'id: bad-json',
        'event: err',
        'data: {not valid json',
        '',
        'id: bad-schema',
        'data: {"type":"spoken","turnId":"t1","delta":123}',
        '',
        'data: {"type":"turn_end","turnId":"t1","finishReason":"cancelled"}',
        '',
      ].join('\n'),
    );
    parser.flush();

    expect(results).toHaveLength(3);

    expect(results[0]?.ok).toBe(false);
    if (results[0] && !results[0].ok) {
      expect(results[0].rawData).toBe('{not valid json');
      expect(results[0].error).toBeInstanceOf(Error);
      expect(results[0].id).toBe('bad-json');
      expect(results[0].eventName).toBe('err');
    }

    expect(results[1]?.ok).toBe(false);
    if (results[1] && !results[1].ok) {
      expect(results[1].rawData).toBe('{"type":"spoken","turnId":"t1","delta":123}');
      expect(results[1].error).toBeInstanceOf(z.ZodError);
      expect(results[1].id).toBe('bad-schema');
    }

    expect(results[2]).toEqual({
      ok: true,
      event: {
        type: 'turn_end',
        turnId: 't1',
        finishReason: 'cancelled',
      },
    });
  });

  it('handles field lines without colon and ignores id values containing NUL', () => {
    const results: SidekickSSEParseResult[] = [];
    const parser = createSSEParser((result) => results.push(result));

    parser.feed(
      'id: bad\0id\ndata: {"type":"error","code":"E1","message":"Oops","retryable":false}\n\ndata\ndata: line2\n\n',
    );
    parser.flush();

    expect(results).toHaveLength(2);
    expect(results[0]?.ok).toBe(true);
    expect(results[0]?.id).toBeUndefined();

    expect(results[1]?.ok).toBe(false);
    if (results[1] && !results[1].ok) {
      expect(results[1].rawData).toBe('\nline2');
    }
  });
});

describe('parseSSEStream', () => {
  it('yields parsed SSE events from a ReadableStream<Uint8Array>', async () => {
    const stream = streamFromChunks([
      encode('data: {"type":"turn_start","turnId":"t1","mode":"conversation"}\n'),
      encode('\n'),
      encode('data: {"type":"spoken","turnId":"t1","delta":"Hi","final":true}\n\n'),
      encode('data: {"type":"turn_end","turnId":"t1","finishReason":"stop"}\n\n'),
    ]);

    const collected: SidekickSSEParseResult[] = [];
    for await (const item of parseSSEStream(stream)) {
      collected.push(item);
    }

    expect(collected).toHaveLength(3);
    expect(collected.every((item) => item.ok)).toBe(true);
    if (collected[0]?.ok && collected[1]?.ok && collected[2]?.ok) {
      expect(collected[0].event.type).toBe('turn_start');
      expect(collected[1].event.type).toBe('spoken');
      expect(collected[2].event.type).toBe('turn_end');
    }
  });

  it('flushes a trailing SSE frame at EOF without a final blank line in parseSSEStream', async () => {
    const stream = streamFromChunks([
      encode('data: {"type":"turn_end","turnId":"t1","finishReason":"stop"}'),
    ]);

    const collected: SidekickSSEParseResult[] = [];
    for await (const item of parseSSEStream(stream)) {
      collected.push(item);
    }

    expect(collected).toEqual([
      {
        ok: true,
        event: { type: 'turn_end', turnId: 't1', finishReason: 'stop' },
      },
    ]);
  });

  it('releases the stream reader lock when consumer breaks early', async () => {
    const stream = streamFromChunks([
      encode('data: {"type":"turn_start","turnId":"t1","mode":"command"}\n\n'),
      encode('data: {"type":"turn_end","turnId":"t1","finishReason":"stop"}\n\n'),
    ]);

    for await (const item of parseSSEStream(stream)) {
      expect(item.ok).toBe(true);
      break;
    }

    expect(stream.locked).toBe(false);
  });
});
