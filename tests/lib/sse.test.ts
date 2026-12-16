import { describe, it, expect } from "vitest";
import {
  consumeSseStream,
  createSseParser,
  type SseMessage,
} from "../../src/lib/sse.ts";

function collect() {
  const messages: SseMessage[] = [];
  const parser = createSseParser((message) => messages.push(message));
  return { messages, parser };
}

describe("Incremental SSE parser", () => {
  it("parses named events with multi-line data and default event name", () => {
    const { messages, parser } = collect();
    parser.feed("event: beat\ndata: {\"a\":1}\n\ndata: line one\ndata:line two\n\n");
    parser.feed("event: done\ndata: ok\n\n");
    expect(messages).toEqual([
      { event: "beat", data: '{"a":1}' },
      { event: "message", data: "line one\nline two" },
      { event: "done", data: "ok" },
    ]);
  });

  it("handles chunks split at arbitrary boundaries including CRLF pairs", () => {
    const { messages, parser } = collect();
    parser.feed("event: be");
    parser.feed("at\r\ndata: hel");
    parser.feed("lo\r");
    parser.feed("\n\r\ndata: second\n\n");
    expect(messages).toEqual([
      { event: "beat", data: "hello" },
      { event: "message", data: "second" },
    ]);
  });

  it("ignores comments and events without data", () => {
    const { messages, parser } = collect();
    parser.feed(": keep-alive\n\nevent: ping\n\ndata: real\n\n:comment line\ndata: value\n\n");
    // "event: ping" followed by a blank line has no data and emits nothing; its
    // following data block then defaults back to the message event. Comments are ignored.
    expect(messages).toEqual([
      { event: "message", data: "real" },
      { event: "message", data: "value" },
    ]);
  });

  it("supports data fields without a space and empty event names falling back to message", () => {
    const { messages, parser } = collect();
    parser.feed("event:\ndata:payload\n\n");
    expect(messages).toEqual([{ event: "message", data: "payload" }]);
  });

  it("flushes a trailing unterminated block and resets the buffer", () => {
    const { messages, parser } = collect();
    parser.feed("event: done\ndata: trailing");
    expect(messages).toEqual([]);
    parser.flush();
    expect(messages).toEqual([{ event: "done", data: "trailing" }]);
    parser.flush();
    expect(messages).toHaveLength(1);

    parser.feed("   \n \n");
    parser.flush();
    expect(messages).toHaveLength(1);
  });
});

describe("consumeSseStream", () => {
  it("decodes a multi-byte UTF-8 stream split across chunks and dispatches in order", async () => {
    const text = 'event: beat\ndata: {"speech":"变量 → 🚀"}\n\nevent: done\ndata: {"ok":true}\n\n';
    const bytes = new TextEncoder().encode(text);
    // Split mid-character by slicing inside the bytes.
    const chunks = [bytes.slice(0, 26), bytes.slice(26, 29), bytes.slice(29, 40), bytes.slice(40)];
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(chunk);
        controller.close();
      },
    });
    const messages: SseMessage[] = [];
    await consumeSseStream(body, (message) => messages.push(message));
    expect(messages).toEqual([
      { event: "beat", data: '{"speech":"变量 → 🚀"}' },
      { event: "done", data: '{"ok":true}' },
    ]);
  });

  it("flushes a final event that lacks a terminating blank line", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("event: final\ndata: last"));
        controller.close();
      },
    });
    const messages: SseMessage[] = [];
    await consumeSseStream(body, (message) => messages.push(message));
    expect(messages).toEqual([{ event: "final", data: "last" }]);
  });
});
