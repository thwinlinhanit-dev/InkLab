import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  assertPiCliAllowed,
  extractPiAssistantText,
  generateOpenAiCompatibleJson,
  getConfiguredLlmProvider,
  isLlmConfigured,
  normalizePiModel,
  resolveOpenAiCompatibleConfig,
  resolvePiConfig,
} from "../../src/ai/providers.ts";
import { generateStructuredJson } from "../../src/ai/llm.ts";

type Env = Record<string, string | undefined>;

function withEnv<T>(vars: Env, fn: () => T | Promise<T>): Promise<T> {
  const previous: Env = {};
  for (const key of Object.keys(vars)) previous[key] = process.env[key];
  for (const [key, value] of Object.entries(vars)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  const restore = () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
  try {
    return Promise.resolve(fn()).finally(restore);
  } catch (error) {
    restore();
    return Promise.reject(error);
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function completion(text: string): Response {
  return jsonResponse({ choices: [{ message: { role: "assistant", content: text } }] });
}

const OPENAI_ENV: Env = {
  LLM_PROVIDER: "openai-compatible",
  LLM_BASE_URL: "http://localhost:11434",
  LLM_MODEL: "qwen3:8b",
  LLM_JSON_MODE: "object",
  GEMINI_API_KEY: undefined,
  PI_MODEL: undefined,
};

const VALID_SCHEMA = {
  type: "object",
  properties: { value: { type: "number" } },
  required: ["value"],
};

const ValueSchema = z.object({ value: z.number() });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("LLM provider selection", () => {
  it("keeps Gemini as the default when GEMINI_API_KEY is present", () => {
    expect(
      getConfiguredLlmProvider({ GEMINI_API_KEY: "key", LLM_BASE_URL: "http://x/v1" }),
    ).toBe("gemini");
  });

  it("honors explicit provider aliases", () => {
    expect(getConfiguredLlmProvider({ LLM_PROVIDER: "google" })).toBe("gemini");
    expect(getConfiguredLlmProvider({ LLM_PROVIDER: "ollama" })).toBe("openai-compatible");
    expect(getConfiguredLlmProvider({ LLM_PROVIDER: "openrouter" })).toBe("openai-compatible");
    expect(getConfiguredLlmProvider({ LLM_PROVIDER: "lmstudio" })).toBe("openai-compatible");
    expect(getConfiguredLlmProvider({ LLM_PROVIDER: "pi-cli" })).toBe("pi");
  });

  it("detects a keyless free/local setup from its configuration", () => {
    expect(getConfiguredLlmProvider({})).toBe("gemini");
    expect(getConfiguredLlmProvider({ LLM_BASE_URL: "http://localhost:11434/v1" })).toBe(
      "openai-compatible",
    );
    expect(getConfiguredLlmProvider({ PI_MODEL: "openrouter/openrouter/free:off" })).toBe("pi");
  });

  it("rejects unknown provider names", () => {
    expect(() => getConfiguredLlmProvider({ LLM_PROVIDER: "mystery" })).toThrow(/Unknown LLM_PROVIDER/);
  });

  it("reports whether the selected provider is usable", () => {
    expect(isLlmConfigured({ GEMINI_API_KEY: "key" })).toBe(true);
    expect(isLlmConfigured({})).toBe(false);
    expect(isLlmConfigured({ LLM_PROVIDER: "openai-compatible", LLM_BASE_URL: "http://x" })).toBe(
      false,
    );
    expect(
      isLlmConfigured({
        LLM_PROVIDER: "openai-compatible",
        LLM_BASE_URL: "http://x",
        LLM_MODEL: "m",
      }),
    ).toBe(true);
    expect(isLlmConfigured({ LLM_PROVIDER: "pi", PI_MODEL: "openrouter/openrouter/free:off" })).toBe(
      true,
    );
  });
});

describe("OpenAI-compatible configuration", () => {
  it("normalizes a bare host to the /v1 API root", () => {
    const config = resolveOpenAiCompatibleConfig({
      LLM_BASE_URL: "http://localhost:11434/",
      LLM_MODEL: "qwen3:8b",
    });
    expect(config.baseUrl).toBe("http://localhost:11434/v1");
    expect(config.model).toBe("qwen3:8b");
    expect(config.timeoutMs).toBe(90_000);
    expect(config.jsonMode).toBe("object");
    expect(config.temperature).toBe(0.2);
  });

  it("keeps explicit paths and parses tuning values", () => {
    const config = resolveOpenAiCompatibleConfig({
      LLM_BASE_URL: "https://openrouter.ai/api/v1/",
      LLM_MODEL: "meta/llama:free",
      LLM_API_KEY: " test-key ",
      LLM_JSON_MODE: "schema",
      LLM_TIMEOUT_MS: "15000",
      LLM_MAX_TOKENS: "2048",
      LLM_TEMPERATURE: "0.7",
      LLM_HTTP_REFERER: "http://localhost:3000",
      LLM_APP_TITLE: "InkLab",
    });
    expect(config.baseUrl).toBe("https://openrouter.ai/api/v1");
    expect(config.apiKey).toBe("test-key");
    expect(config.jsonMode).toBe("schema");
    expect(config.timeoutMs).toBe(15_000);
    expect(config.maxTokens).toBe(2048);
    expect(config.temperature).toBe(0.7);
    expect(config.referer).toBe("http://localhost:3000");
    expect(config.appTitle).toBe("InkLab");
  });

  it("supports disabling JSON mode for strict local servers", () => {
    const config = resolveOpenAiCompatibleConfig({
      LLM_BASE_URL: "http://localhost:1234/v1",
      LLM_MODEL: "local",
      LLM_JSON_MODE: "off",
    });
    expect(config.jsonMode).toBe("off");
  });

  it("requires both a base URL and a model", () => {
    expect(() => resolveOpenAiCompatibleConfig({})).toThrow(/LLM_BASE_URL/);
    expect(() =>
      resolveOpenAiCompatibleConfig({ LLM_BASE_URL: "http://localhost:11434" }),
    ).toThrow(/LLM_MODEL/);
  });
});

describe("OpenAI-compatible JSON generation", () => {
  it("posts a schema-guided chat completion and returns the assistant text", async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
      completion("  {\"value\":42}  "),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await withEnv(
      { ...OPENAI_ENV, LLM_API_KEY: "sk-secret" },
      () =>
        generateOpenAiCompatibleJson({
          systemInstruction: "sys",
          userPrompt: "user",
          jsonSchema: VALID_SCHEMA,
        }),
    );

    expect(result.text).toBe("{\"value\":42}");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://localhost:11434/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk-secret");
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.model).toBe("qwen3:8b");
    expect(body.stream).toBe(false);
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(body.messages).toEqual([
      { role: "system", content: "sys" },
      { role: "user", content: "user" },
    ]);
  });

  it("downgrades the response format when a provider rejects json_object", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ error: "response_format json_object is unsupported" }, 400),
      )
      .mockResolvedValueOnce(completion("{\"value\":1}"));
    vi.stubGlobal("fetch", fetchMock);

    const result = await withEnv(OPENAI_ENV, () =>
      generateOpenAiCompatibleJson({
        systemInstruction: "sys",
        userPrompt: "user",
        jsonSchema: VALID_SCHEMA,
      }),
    );

    expect(result.text).toBe("{\"value\":1}");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondBody = JSON.parse(
      String((fetchMock.mock.calls[1] as [string, RequestInit])[1].body),
    ) as Record<string, unknown>;
    expect(secondBody.response_format).toBeUndefined();
  });

  it("redacts credentials from provider error details", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ error: "bad key sk-abcdef123456 and Bearer abc.def" }, 401),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      withEnv(OPENAI_ENV, () =>
        generateOpenAiCompatibleJson({
          systemInstruction: "sys",
          userPrompt: "user",
          jsonSchema: VALID_SCHEMA,
        }),
      ),
    ).rejects.toThrow(/HTTP 401: .*sk-\*\*\*/);
  });

  it("rejects an empty assistant response", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => completion("")));

    await expect(
      withEnv(OPENAI_ENV, () =>
        generateOpenAiCompatibleJson({
          systemInstruction: "sys",
          userPrompt: "user",
          jsonSchema: VALID_SCHEMA,
        }),
      ),
    ).rejects.toThrow(/empty response/);
  });
});

describe("generateStructuredJson provider dispatch", () => {
  it("validates fenced JSON from an OpenAI-compatible provider", async () => {
    const fetchMock = vi.fn(async () => completion("```json\n{\"value\":7}\n```"));
    vi.stubGlobal("fetch", fetchMock);

    const result = await withEnv(OPENAI_ENV, () =>
      generateStructuredJson({
        systemInstruction: "sys",
        userPrompt: "user",
        jsonSchema: VALID_SCHEMA,
        zodSchema: ValueSchema,
      }),
    );

    expect(result.data).toEqual({ value: 7 });
    expect(result.inputChars).toBe("sys".length + "user".length);
    expect(result.outputChars).toBe("```json\n{\"value\":7}\n```".length);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("repairs an invalid response with one feedback retry", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(completion("{\"value\":\"not-a-number\"}"))
      .mockResolvedValueOnce(completion("{\"value\":3}"));
    vi.stubGlobal("fetch", fetchMock);

    const result = await withEnv(OPENAI_ENV, () =>
      generateStructuredJson({
        systemInstruction: "sys",
        userPrompt: "user",
        jsonSchema: VALID_SCHEMA,
        zodSchema: ValueSchema,
      }),
    );

    expect(result.data).toEqual({ value: 3 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const repairBody = JSON.parse(
      String((fetchMock.mock.calls[1] as [string, RequestInit])[1].body),
    ) as { messages: Array<{ role: string; content: string }> };
    expect(repairBody.messages[1].content).toContain("failed schema validation");
    expect(repairBody.messages[1].content).toContain("not-a-number");
  });

  it("treats null optional fields from weaker models as absent", async () => {
    const schema = z.object({
      name: z.string(),
      note: z.object({ text: z.string() }).optional(),
    });
    vi.stubGlobal("fetch", vi.fn(async () => completion('{"name":"x","note":null}')));

    const result = await withEnv(OPENAI_ENV, () =>
      generateStructuredJson({
        systemInstruction: "sys",
        userPrompt: "user",
        jsonSchema: VALID_SCHEMA,
        zodSchema: schema,
      }),
    );

    expect(result.data).toEqual({ name: "x" });
  });

  it("fails clearly when Gemini is selected without a key", async () => {
    await expect(
      withEnv(
        { LLM_PROVIDER: "gemini", GEMINI_API_KEY: undefined, LLM_BASE_URL: undefined, PI_MODEL: undefined },
        () =>
          generateStructuredJson({
            systemInstruction: "sys",
            userPrompt: "user",
            jsonSchema: VALID_SCHEMA,
            zodSchema: ValueSchema,
          }),
      ),
    ).rejects.toThrow(/GEMINI_API_KEY is not configured/);
  });
});

describe("Pi CLI provider guards", () => {
  it("suffixes free models so Pi does not parse :free as a thinking level", () => {
    expect(normalizePiModel("openrouter/openrouter/free:free")).toBe(
      "openrouter/openrouter/free:free:off",
    );
    expect(normalizePiModel("openrouter/openrouter/free:off")).toBe(
      "openrouter/openrouter/free:off",
    );
    expect(normalizePiModel("anthropic/claude-sonnet-4")).toBe("anthropic/claude-sonnet-4");
  });

  it("resolves safe defaults and overrides", () => {
    const config = resolvePiConfig({
      PI_MODEL: "openrouter/openrouter/free:free",
      PI_BIN: "C:/tools/pi-launcher.js",
      PI_TIMEOUT_MS: "45000",
      PI_THINKING: "low",
    });
    expect(config.model).toBe("openrouter/openrouter/free:free:off");
    expect(config.bin).toBe("C:/tools/pi-launcher.js");
    expect(config.timeoutMs).toBe(45_000);
    expect(config.thinking).toBe("low");
    expect(config.allowExtensions).toBe(false);
    expect(() => resolvePiConfig({})).toThrow(/PI_MODEL/);
  });

  it("is disabled in production unless explicitly allowed", () => {
    const config = resolvePiConfig({ PI_MODEL: "m" });
    expect(() =>
      assertPiCliAllowed(config, { NODE_ENV: "production" }),
    ).toThrow(/disabled in production/);
    expect(() => assertPiCliAllowed(config, { NODE_ENV: "development" })).not.toThrow();
    const allowed = resolvePiConfig({ PI_MODEL: "m", ALLOW_PI_CLI: "true" });
    expect(() =>
      assertPiCliAllowed(allowed, { NODE_ENV: "production", ALLOW_PI_CLI: "true" }),
    ).not.toThrow();
  });

  it("never spawns Pi in production", async () => {
    const { generatePiJson } = await import("../../src/ai/providers.ts");
    await expect(
      withEnv({ NODE_ENV: "production", PI_MODEL: "openrouter/openrouter/free:off" }, () =>
        generatePiJson({
          systemInstruction: "sys",
          userPrompt: "user",
          jsonSchema: VALID_SCHEMA,
        }),
      ),
    ).rejects.toThrow(/disabled in production/);
  });

  it("extracts assistant text from Pi JSON events", () => {
    expect(
      extractPiAssistantText({
        type: "agent_end",
        messages: [
          { role: "user", content: "hi" },
          {
            role: "assistant",
            content: [
              { type: "text", text: "{\"value\":" },
              { type: "text", text: "5}" },
            ],
          },
        ],
      }),
    ).toBe("{\"value\":5}");

    expect(
      extractPiAssistantText({
        type: "message_end",
        message: { role: "assistant", content: "plain" },
      }),
    ).toBe("plain");

    expect(
      extractPiAssistantText({
        type: "message_update",
        assistantMessageEvent: { type: "text_end", content: "streamed" },
      }),
    ).toBe("streamed");

    expect(extractPiAssistantText({ type: "agent_start" })).toBeNull();
    expect(extractPiAssistantText(null)).toBeNull();
  });
});
