export interface SseMessage {
  event: string;
  data: string;
}

export interface SseParser {
  feed(chunk: string): void;
  flush(): void;
}

/**
 * Incremental Server-Sent Events parser. Handles events split across arbitrary
 * network chunks, CRLF line endings, comments, and multi-line data fields.
 */
export function createSseParser(onMessage: (message: SseMessage) => void): SseParser {
  let buffer = "";

  const emit = (rawBlock: string) => {
    let event = "message";
    const dataLines: string[] = [];
    for (const line of rawBlock.split("\n")) {
      if (!line || line.startsWith(":")) continue;
      const colon = line.indexOf(":");
      const field = colon === -1 ? line : line.slice(0, colon);
      let value = colon === -1 ? "" : line.slice(colon + 1);
      if (value.startsWith(" ")) value = value.slice(1);
      if (field === "event") event = value || "message";
      else if (field === "data") dataLines.push(value);
    }
    if (dataLines.length > 0) {
      onMessage({ event, data: dataLines.join("\n") });
    }
  };

  const drain = () => {
    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      emit(block);
      boundary = buffer.indexOf("\n\n");
    }
  };

  return {
    feed(chunk: string) {
      buffer += chunk.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
      drain();
    },
    flush() {
      if (buffer.trim()) {
        emit(buffer);
      }
      buffer = "";
    },
  };
}

/** Reads a fetch Response body as SSE and dispatches each parsed message. */
export async function consumeSseStream(
  body: ReadableStream<Uint8Array>,
  onMessage: (message: SseMessage) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const parser = createSseParser(onMessage);
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) parser.feed(decoder.decode(value, { stream: true }));
    }
    const trailing = decoder.decode();
    if (trailing) parser.feed(trailing);
    parser.flush();
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Stream may already be closed.
    }
  }
}
