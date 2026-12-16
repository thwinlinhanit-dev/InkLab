import { spawn } from "node:child_process";
import fs from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";

export type LlmProviderId = "gemini" | "openai-compatible" | "pi";

export type Env = Record<string, string | undefined>;

export interface LlmGenerationParams {
  systemInstruction: string;
  userPrompt: string;
  jsonSchema: Record<string, unknown>;
}

export interface RawGeneration {
  text: string;
}

export type OpenAiJsonMode = "off" | "object" | "schema";

export interface OpenAiCompatibleConfig {
  baseUrl: string;
  apiKey?: string;
  model: string;
  timeoutMs: number;
  jsonMode: OpenAiJsonMode;
  temperature: number;
  maxTokens?: number;
  referer?: string;
  appTitle?: string;
}

export interface PiConfig {
  bin: string;
  model: string;
  timeoutMs: number;
  thinking: string;
  allowExtensions: boolean;
  allowInProduction: boolean;
}

const DEFAULT_LLM_TIMEOUT_MS = 90_000;
const DEFAULT_PI_TIMEOUT_MS = 120_000;
const MAX_PROVIDER_ERROR_CHARS = 500;

export function getConfiguredLlmProvider(env: Env = process.env): LlmProviderId {
  const configured = env.LLM_PROVIDER?.trim().toLowerCase();
  if (configured) {
    if (configured === "gemini" || configured === "google") return "gemini";
    if (configured === "pi" || configured === "pi-cli") return "pi";
    if (
      configured === "openai-compatible" ||
      configured === "openai" ||
      configured === "ollama" ||
      configured === "openrouter" ||
      configured === "groq" ||
      configured === "lmstudio" ||
      configured === "local"
    ) {
      return "openai-compatible";
    }
    throw new Error(
      `Unknown LLM_PROVIDER "${configured}". Use "gemini", "openai-compatible", or "pi".`,
    );
  }

  // Preserve the existing Gemini behavior when a key is present. An explicit
  // LLM_PROVIDER is required to prefer a free/local endpoint in that case.
  if (env.GEMINI_API_KEY?.trim()) return "gemini";
  if (env.LLM_BASE_URL?.trim()) return "openai-compatible";
  if (env.PI_MODEL?.trim()) return "pi";
  return "gemini";
}

export function isLlmConfigured(env: Env = process.env): boolean {
  const provider = getConfiguredLlmProvider(env);
  if (provider === "gemini") return Boolean(env.GEMINI_API_KEY?.trim());
  if (provider === "openai-compatible") {
    return Boolean(env.LLM_BASE_URL?.trim() && env.LLM_MODEL?.trim());
  }
  return Boolean(env.PI_MODEL?.trim());
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function parseFiniteNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeBaseUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, "");
  try {
    const url = new URL(trimmed);
    if (url.pathname === "" || url.pathname === "/") {
      return `${trimmed}/v1`;
    }
  } catch {
    // Leave non-URL values unchanged so the provider can return a useful error.
  }
  return trimmed;
}

function buildChatCompletionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.replace(/\/+$/, "");
  if (trimmed.endsWith("/chat/completions")) return trimmed;
  return `${trimmed}/chat/completions`;
}

export function resolveOpenAiCompatibleConfig(
  env: Env = process.env,
): OpenAiCompatibleConfig {
  const rawBaseUrl = env.LLM_BASE_URL?.trim();
  if (!rawBaseUrl) {
    throw new Error(
      "LLM_BASE_URL is not configured. Set it to an OpenAI-compatible endpoint such as http://localhost:11434/v1 or https://openrouter.ai/api/v1.",
    );
  }
  const model = env.LLM_MODEL?.trim();
  if (!model) {
    throw new Error("LLM_MODEL is not configured for the OpenAI-compatible provider.");
  }

  const jsonModeValue = env.LLM_JSON_MODE?.trim().toLowerCase();
  const jsonMode: OpenAiJsonMode =
    jsonModeValue === "off" || jsonModeValue === "false"
      ? "off"
      : jsonModeValue === "schema"
        ? "schema"
        : "object";
  const maxTokens = env.LLM_MAX_TOKENS?.trim()
    ? parsePositiveInt(env.LLM_MAX_TOKENS, 0)
    : undefined;

  return {
    baseUrl: normalizeBaseUrl(rawBaseUrl),
    apiKey: env.LLM_API_KEY?.trim() || undefined,
    model,
    timeoutMs: parsePositiveInt(env.LLM_TIMEOUT_MS, DEFAULT_LLM_TIMEOUT_MS),
    jsonMode,
    temperature: parseFiniteNumber(env.LLM_TEMPERATURE, 0.2),
    ...(maxTokens && maxTokens > 0 ? { maxTokens } : {}),
    referer: env.LLM_HTTP_REFERER?.trim() || undefined,
    appTitle: env.LLM_APP_TITLE?.trim() || undefined,
  };
}

function redactSecrets(value: string): string {
  return value
    .replace(/sk-[A-Za-z0-9_-]{6,}/g, "sk-***")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer ***");
}

function formatProviderError(status: number, detail: string): string {
  const cleaned = redactSecrets(detail).trim().replace(/\s+/g, " ");
  const preview = cleaned.slice(0, MAX_PROVIDER_ERROR_CHARS);
  return preview
    ? `LLM provider returned HTTP ${status}: ${preview}`
    : `LLM provider returned HTTP ${status}.`;
}

function extractOpenAiText(payload: unknown): string {
  const choices = (payload as { choices?: unknown } | null)?.choices;
  if (!Array.isArray(choices) || choices.length === 0) return "";
  const first = choices[0] as {
    text?: unknown;
    message?: { content?: unknown };
  } | null;
  if (!first) return "";

  const content = first.message?.content ?? first.text;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part) {
          const text = (part as { text?: unknown }).text;
          return typeof text === "string" ? text : "";
        }
        return "";
      })
      .join("");
  }
  return "";
}

function requestBodyForJsonMode(
  params: LlmGenerationParams,
  config: OpenAiCompatibleConfig,
  mode: OpenAiJsonMode,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: config.model,
    messages: [
      { role: "system", content: params.systemInstruction },
      { role: "user", content: params.userPrompt },
    ],
    temperature: config.temperature,
    stream: false,
  };
  if (config.maxTokens) body.max_tokens = config.maxTokens;
  if (mode === "object") {
    body.response_format = { type: "json_object" };
  } else if (mode === "schema") {
    body.response_format = {
      type: "json_schema",
      json_schema: {
        name: "inklab_response",
        strict: false,
        schema: params.jsonSchema,
      },
    };
  }
  return body;
}

/**
 * Calls an OpenAI-compatible chat-completions endpoint. JSON mode degrades
 * schema -> object -> prompt-only when a provider rejects a response_format.
 */
export async function generateOpenAiCompatibleJson(
  params: LlmGenerationParams,
  env: Env = process.env,
): Promise<RawGeneration> {
  const config = resolveOpenAiCompatibleConfig(env);
  const modes: OpenAiJsonMode[] =
    config.jsonMode === "schema"
      ? ["schema", "object", "off"]
      : config.jsonMode === "object"
        ? ["object", "off"]
        : ["off"];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  let lastRejectedDetail = "";

  try {
    for (let index = 0; index < modes.length; index += 1) {
      const mode = modes[index];
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
      if (config.referer) headers["HTTP-Referer"] = config.referer;
      if (config.appTitle) headers["X-Title"] = config.appTitle;

      let response: Response;
      try {
        response = await fetch(buildChatCompletionsUrl(config.baseUrl), {
          method: "POST",
          headers,
          body: JSON.stringify(requestBodyForJsonMode(params, config, mode)),
          signal: controller.signal,
        });
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          throw new Error(`LLM request timed out after ${config.timeoutMs}ms.`);
        }
        throw error;
      }

      if (response.ok) {
        const payload = (await response.json()) as unknown;
        const text = extractOpenAiText(payload).trim();
        if (!text) {
          throw new Error("LLM provider returned an empty response.");
        }
        return { text };
      }

      const detail = await response.text().catch(() => "");
      const canDowngrade =
        index < modes.length - 1 &&
        (response.status === 400 || response.status === 422) &&
        /response_format|json_schema|json_object|json mode|unsupported/i.test(detail);
      if (canDowngrade) {
        lastRejectedDetail = detail;
        continue;
      }
      throw new Error(formatProviderError(response.status, detail));
    }
  } finally {
    clearTimeout(timer);
  }

  throw new Error(formatProviderError(400, lastRejectedDetail));
}

export function normalizePiModel(model: string): string {
  const trimmed = model.trim();
  // Pi treats ":free" as a thinking-level suffix unless another suffix follows.
  return /:free$/i.test(trimmed) ? `${trimmed}:off` : trimmed;
}

export function resolvePiConfig(env: Env = process.env): PiConfig {
  const model = env.PI_MODEL?.trim();
  if (!model) {
    throw new Error(
      "PI_MODEL is not configured. Set it to a Pi model, for example openrouter/openrouter/free:off.",
    );
  }
  return {
    bin: env.PI_BIN?.trim() || "pi",
    model: normalizePiModel(model),
    timeoutMs: parsePositiveInt(env.PI_TIMEOUT_MS, DEFAULT_PI_TIMEOUT_MS),
    thinking: env.PI_THINKING?.trim() || "off",
    allowExtensions: env.PI_ALLOW_EXTENSIONS === "true",
    allowInProduction: env.ALLOW_PI_CLI === "true",
  };
}

export function assertPiCliAllowed(
  config: Pick<PiConfig, "allowInProduction">,
  env: Env = process.env,
): void {
  if (env.NODE_ENV === "production" && !config.allowInProduction) {
    throw new Error(
      "The Pi CLI provider is disabled in production. Set ALLOW_PI_CLI=true only on a trusted local server.",
    );
  }
}

function findOnPath(command: string): string | null {
  const extensions =
    process.platform === "win32" ? [".cmd", ".exe", ".bat", ""] : [""];
  const hasExtension = path.extname(command) !== "";
  const pathValue = process.env.PATH ?? "";
  for (const dir of pathValue.split(path.delimiter)) {
    if (!dir) continue;
    const candidates = hasExtension ? [command] : extensions.map((ext) => command + ext);
    for (const candidate of candidates) {
      const fullPath = path.join(dir, candidate);
      if (fs.existsSync(fullPath)) return fullPath;
    }
  }
  return null;
}

function resolvePiCommand(config: PiConfig): {
  command: string;
  argsPrefix: string[];
} {
  const bin = config.bin;
  if (bin.toLowerCase().endsWith(".js")) {
    return { command: process.execPath, argsPrefix: [bin] };
  }

  if (process.platform === "win32") {
    const resolved = path.isAbsolute(bin) || bin.includes("/") || bin.includes("\\")
      ? bin
      : findOnPath(bin);
    if (resolved?.toLowerCase().endsWith(".cmd")) {
      const launcher = path.join(path.dirname(resolved), "pi-launcher.js");
      if (fs.existsSync(launcher)) {
        return { command: process.execPath, argsPrefix: [launcher] };
      }
      throw new Error(
        `The Pi launcher was not found next to ${resolved}. Set PI_BIN to pi-launcher.js (or a .exe) instead of the .cmd shim.`,
      );
    }
    if (resolved) return { command: resolved, argsPrefix: [] };
  }

  return { command: bin, argsPrefix: [] };
}

export function extractPiAssistantText(event: unknown): string | null {
  if (!event || typeof event !== "object") return null;
  const record = event as {
    type?: unknown;
    messages?: unknown;
    message?: { role?: unknown; content?: unknown };
    assistantMessageEvent?: { type?: unknown; content?: unknown };
  };

  if (record.type === "agent_end" && Array.isArray(record.messages)) {
    for (let index = record.messages.length - 1; index >= 0; index -= 1) {
      const message = record.messages[index] as { role?: unknown; content?: unknown } | null;
      if (message?.role === "assistant") {
        const text = extractTextContent(message.content);
        if (text) return text;
      }
    }
  }

  if (record.type === "message_end" && record.message?.role === "assistant") {
    const text = extractTextContent(record.message.content);
    if (text) return text;
  }

  if (
    record.type === "message_update" &&
    record.assistantMessageEvent?.type === "text_end" &&
    typeof record.assistantMessageEvent.content === "string"
  ) {
    return record.assistantMessageEvent.content;
  }

  return null;
}

function extractTextContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && "text" in part) {
        const text = (part as { text?: unknown }).text;
        return typeof text === "string" ? text : "";
      }
      return "";
    })
    .join("");
}

function stripAnsi(value: string): string {
  return value.replace(/\x1b\[[0-9;]*m/g, "");
}

async function runPi(
  config: PiConfig,
  params: LlmGenerationParams,
  cwd: string,
): Promise<string> {
  const { command, argsPrefix } = resolvePiCommand(config);
  const args = [
    ...argsPrefix,
    "-p",
    "--no-session",
    "--no-tools",
    "--no-mcp",
    "--no-skills",
    "--no-context-files",
    "--no-approve",
    "--mode",
    "json",
    "--system-prompt",
    "You are a precise JSON generator. Return only a single valid JSON object that satisfies the user's schema. Do not use markdown fences.",
    "--model",
    config.model,
    "--thinking",
    config.thinking,
    ...(config.allowExtensions ? [] : ["--no-extensions"]),
  ];

  const prompt = [
    "SYSTEM INSTRUCTIONS:",
    params.systemInstruction,
    "",
    "USER REQUEST:",
    params.userPrompt,
    "",
    "Return ONLY the JSON object. Do not wrap it in markdown fences.",
  ].join("\n");

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    let timedOut = false;
    let finalText = "";
    let streamedText = "";
    let stderr = "";
    let timer: ReturnType<typeof setTimeout> | null = null;

    const child = spawn(command, args, {
      cwd,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });

    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      callback();
    };

    timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, config.timeoutMs);

    child.on("error", (error) => {
      finish(() =>
        reject(new Error(`Failed to start the Pi CLI: ${error.message}`)),
      );
    });

    child.stdin.on("error", () => {
      // The child can exit before consuming the prompt; the close handler
      // reports the useful error.
    });
    child.stdin.end(prompt);

    child.stderr.on("data", (chunk: Buffer | string) => {
      stderr = stripAnsi(`${stderr}${chunk.toString()}`).slice(-4000);
    });

    const lines = readline.createInterface({ input: child.stdout });
    lines.on("line", (line) => {
      if (!line.trim()) return;
      try {
        const event = JSON.parse(line) as unknown;
        const assistantEvent = (event as {
          type?: unknown;
          assistantMessageEvent?: { type?: unknown; delta?: unknown };
        } | null)?.assistantMessageEvent;
        if (
          (event as { type?: unknown } | null)?.type === "message_update" &&
          assistantEvent?.type === "text_delta" &&
          typeof assistantEvent.delta === "string"
        ) {
          streamedText += assistantEvent.delta;
        }
        const text = extractPiAssistantText(event);
        if (text) finalText = text;
      } catch {
        // Pi may print a non-JSON line; ignore it and rely on agent_end.
      }
    });

    child.on("close", (code) => {
      lines.close();
      if (timedOut) {
        finish(() =>
          reject(new Error(`Pi CLI timed out after ${config.timeoutMs}ms.`)),
        );
        return;
      }
      const text = (finalText || streamedText).trim();
      if (text) {
        finish(() => resolve(text));
        return;
      }
      const detail = redactSecrets(stripAnsi(stderr.trim())).slice(-1500);
      finish(() =>
        reject(
          new Error(
            code === 0
              ? `Pi CLI returned no assistant text.${detail ? ` ${detail}` : ""}`
              : `Pi CLI exited with code ${code}.${detail ? ` ${detail}` : ""}`,
          ),
        ),
      );
    });
  });
}

/**
 * Local-only Pi CLI bridge. The prompt is passed on stdin, tools/extensions/
 * MCP/skills/context files are disabled by default, and the child runs in an
 * empty temporary directory. Output is validated by the caller's Zod schema.
 */
export async function generatePiJson(
  params: LlmGenerationParams,
  env: Env = process.env,
): Promise<RawGeneration> {
  const config = resolvePiConfig(env);
  assertPiCliAllowed(config, env);

  const cwd = await mkdtemp(path.join(os.tmpdir(), "inklab-pi-"));
  try {
    const text = await runPi(config, params, cwd);
    return { text };
  } finally {
    await rm(cwd, { recursive: true, force: true }).catch(() => {
      // Windows can briefly hold the directory after the child exits.
    });
  }
}
