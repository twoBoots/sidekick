import { SidekickEventSchema, type SidekickEvent } from './events.js';

/**
 * Discriminated result emitted for each completed SSE frame.
 */
export type SidekickSSEParseResult =
  | {
      readonly ok: true;
      readonly event: SidekickEvent;
      readonly id?: string;
      readonly eventName?: string;
    }
  | {
      readonly ok: false;
      readonly rawData: string;
      readonly error: Error;
      readonly id?: string;
      readonly eventName?: string;
    };

/**
 * Incremental line-buffered SSE parser controller.
 */
export interface SidekickSSEParser {
  feed(chunk: Uint8Array | string): void;
  flush(): void;
}

/**
 * Creates a stateful, incremental SSE parser that decodes UTF-8 chunks,
 * normalizes `\r\n` / `\r` / `\n` line endings across chunk boundaries,
 * ignores comments and keep-alives, concatenates multi-line `data:` fields,
 * and validates payloads against `SidekickEventSchema`.
 */
export function createSSEParser(
  onResult: (result: SidekickSSEParseResult) => void,
): SidekickSSEParser {
  const decoder = new TextDecoder('utf-8');

  let lineBuffer = '';
  let pendingCR = false;
  let dataLines: string[] = [];
  let currentId: string | undefined;
  let currentEventName: string | undefined;

  function dispatchFrame(): void {
    const id = currentId;
    const eventName = currentEventName;
    currentId = undefined;
    currentEventName = undefined;

    if (dataLines.length === 0) {
      return;
    }

    const rawData = dataLines.join('\n');
    dataLines = [];

    const metadata = {
      ...(id !== undefined ? { id } : {}),
      ...(eventName !== undefined ? { eventName } : {}),
    };

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawData);
    } catch (error) {
      onResult({
        ok: false,
        rawData,
        error: error instanceof Error ? error : new Error(String(error)),
        ...metadata,
      });
      return;
    }

    const validation = SidekickEventSchema.safeParse(parsedJson);
    if (!validation.success) {
      onResult({
        ok: false,
        rawData,
        error: validation.error,
        ...metadata,
      });
      return;
    }

    onResult({
      ok: true,
      event: validation.data,
      ...metadata,
    });
  }

  function processLine(line: string): void {
    if (line === '') {
      dispatchFrame();
      return;
    }

    if (line.startsWith(':')) {
      return;
    }

    const colonIndex = line.indexOf(':');
    let field: string;
    let value: string;

    if (colonIndex === -1) {
      field = line;
      value = '';
    } else {
      field = line.slice(0, colonIndex);
      const rawValue = line.slice(colonIndex + 1);
      value = rawValue.startsWith(' ') ? rawValue.slice(1) : rawValue;
    }

    if (field === 'data') {
      dataLines.push(value);
    } else if (field === 'event') {
      currentEventName = value;
    } else if (field === 'id' && !value.includes('\0')) {
      currentId = value;
    }
  }

  function processText(text: string): void {
    if (text.length === 0) {
      return;
    }

    let startIndex = 0;
    if (pendingCR) {
      pendingCR = false;
      if (text.startsWith('\n')) {
        startIndex = 1;
      }
    }

    for (let i = startIndex; i < text.length; i += 1) {
      const char = text[i];
      if (char === '\r') {
        lineBuffer += text.slice(startIndex, i);
        processLine(lineBuffer);
        lineBuffer = '';
        if (i + 1 < text.length && text[i + 1] === '\n') {
          i += 1;
        } else if (i + 1 === text.length) {
          pendingCR = true;
        }
        startIndex = i + 1;
      } else if (char === '\n') {
        lineBuffer += text.slice(startIndex, i);
        processLine(lineBuffer);
        lineBuffer = '';
        startIndex = i + 1;
      }
    }

    if (startIndex < text.length) {
      lineBuffer += text.slice(startIndex);
    }
  }

  function feed(chunk: Uint8Array | string): void {
    const decoded = typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
    processText(decoded);
  }

  function flush(): void {
    const remaining = decoder.decode();
    processText(remaining);
    pendingCR = false;

    if (lineBuffer.length > 0) {
      processLine(lineBuffer);
      lineBuffer = '';
    }

    if (dataLines.length > 0) {
      dispatchFrame();
    }
  }

  return { feed, flush };
}

/**
 * Asynchronously parses a `ReadableStream<Uint8Array>` of Server-Sent Events
 * into validated `SidekickSSEParseResult` frames.
 */
export async function* parseSSEStream(
  stream: ReadableStream<Uint8Array>,
): AsyncGenerator<SidekickSSEParseResult> {
  const queue: SidekickSSEParseResult[] = [];
  const parser = createSSEParser((result) => {
    queue.push(result);
  });

  const reader = stream.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        parser.flush();
        while (queue.length > 0) {
          const next = queue.shift();
          if (next !== undefined) {
            yield next;
          }
        }
        return;
      }

      if (value !== undefined) {
        parser.feed(value);
        while (queue.length > 0) {
          const next = queue.shift();
          if (next !== undefined) {
            yield next;
          }
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}
