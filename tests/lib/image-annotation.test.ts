import { describe, it, expect } from "vitest";
import {
  MAX_LEARNER_IMAGE_DATA_URL_CHARS,
  isSupportedLearnerImageDataUrl,
} from "../../src/lib/image-annotation.ts";

describe("Learner image data URL guards", () => {
  it("accepts bounded png/jpeg/webp/gif base64 data URLs", () => {
    expect(isSupportedLearnerImageDataUrl("data:image/png;base64,AAAA")).toBe(true);
    expect(isSupportedLearnerImageDataUrl("data:image/jpeg;base64,AAAA")).toBe(true);
    expect(isSupportedLearnerImageDataUrl("data:image/jpg;base64,AAAA")).toBe(true);
    expect(isSupportedLearnerImageDataUrl("data:image/webp;base64,AAAA")).toBe(true);
    expect(isSupportedLearnerImageDataUrl("DATA:IMAGE/PNG;BASE64,AAAA")).toBe(true);
    expect(isSupportedLearnerImageDataUrl("data:image/gif;base64,AAAA")).toBe(true);
  });

  it("rejects other MIME types, remote URLs, and oversized data URLs", () => {
    expect(isSupportedLearnerImageDataUrl("data:image/svg+xml;base64,AAAA")).toBe(false);
    expect(isSupportedLearnerImageDataUrl("data:text/html;base64,AAAA")).toBe(false);
    expect(isSupportedLearnerImageDataUrl("data:application/pdf;base64,AAAA")).toBe(false);
    expect(isSupportedLearnerImageDataUrl("https://example.com/a.png")).toBe(false);
    expect(isSupportedLearnerImageDataUrl("")).toBe(false);
    expect(isSupportedLearnerImageDataUrl("data:image/png;base64")).toBe(false);
    expect(isSupportedLearnerImageDataUrl("data:image/png,raw-payload")).toBe(false);
  });

  it("enforces the exact 900,000 character payload bound", () => {
    expect(MAX_LEARNER_IMAGE_DATA_URL_CHARS).toBe(900_000);
    const prefix = "data:image/png;base64,";
    const exact = prefix + "A".repeat(MAX_LEARNER_IMAGE_DATA_URL_CHARS - prefix.length);
    expect(exact).toHaveLength(MAX_LEARNER_IMAGE_DATA_URL_CHARS);
    expect(isSupportedLearnerImageDataUrl(exact)).toBe(true);
    expect(isSupportedLearnerImageDataUrl(exact + "A")).toBe(false);
  });
});
