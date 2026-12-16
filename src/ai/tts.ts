import { GoogleGenAI } from "@google/genai";

let audioClient: GoogleGenAI | null = null;

/**
 * Lazily creates the Gemini v1beta client (needed for TTS/transcription) so a
 * keyless free/local text provider can still start the server. Voice falls
 * back to the browser's speech synthesis when this client is unavailable.
 */
export function getAudioAi(): GoogleGenAI {
  if (!audioClient) {
    // Audio transcription and TTS require v1beta.
    audioClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return audioClient;
}

function getConfiguredTtsModel(): string {
  return process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-lite-tts";
}

function getConfiguredTranscribeModel(): string {
  return (
    process.env.GEMINI_TRANSCRIBE_MODEL ||
    process.env.GEMINI_STT_MODEL ||
    "gemini-3.5-transcribe"
  );
}

export interface SynthesizedSpeech {
  audioBase64?: string;
  audioMimeType?: string;
}

export async function synthesizeBeatSpeech(speech: string): Promise<SynthesizedSpeech> {
  if (!process.env.GEMINI_API_KEY || !speech.trim()) {
    return {};
  }

  try {
    const interaction = await getAudioAi().interactions.create({
      model: getConfiguredTtsModel(),
      input: [
        {
          type: "text",
          text: speech,
          annotations: [
            {
              type: "speech_metadata",
              style: "Warm, clear, encouraging STEM tutor",
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [
          {
            language: "en-US",
            voice: "Kore",
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (audio?.data) {
      return {
        audioBase64: audio.data,
        audioMimeType: audio.mime_type || "audio/wav",
      };
    }
    return {};
  } catch (err) {
    console.warn("TTS synthesis skipped for beat:", err instanceof Error ? err.message : err);
    return {};
  }
}

export async function transcribeAudioClip(
  audioBase64: string,
  mimeType: string,
): Promise<string> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  const interaction = await getAudioAi().interactions.create({
    model: getConfiguredTranscribeModel(),
    input: [
      {
        type: "audio",
        data: audioBase64,
        mime_type: mimeType,
      },
      {
        type: "text",
        text: "Transcribe the learner's question accurately in English.",
      },
    ],
    store: false,
  });

  return interaction.output_text?.trim() ?? "";
}
