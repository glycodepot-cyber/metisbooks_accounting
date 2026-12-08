import { env } from "../config/env.js";

export interface OpenAiMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface OpenAiCompletionOptions {
  model?: string;
  temperature?: number;
  max_tokens?: number;
  response_format?: { type: "json_object" | "text" };
  stream?: boolean;
}

export class OpenAiClient {
  private apiKey: string;
  private defaultModel: string;

  constructor() {
    this.apiKey = env.OPENAI_API_KEY || process.env.OPENAI_API_KEY || "";
    this.defaultModel = env.OPENAI_MODEL || "gpt-4o";
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey && this.apiKey.startsWith("sk-"));
  }

  async chatCompletion(messages: OpenAiMessage[], options: OpenAiCompletionOptions = {}) {
    if (!this.isConfigured()) {
      throw new Error("OPENAI_API_KEY is not configured");
    }

    const model = options.model || this.defaultModel;
    const body: Record<string, unknown> = {
      model,
      messages,
      temperature: options.temperature ?? 0.7,
      max_tokens: options.max_tokens ?? 2000,
    };

    if (options.response_format) {
      body.response_format = options.response_format;
    }

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`OpenAI API error (${response.status}): ${errText}`);
    }

    const data = await response.json();
    return {
      content: data.choices?.[0]?.message?.content || "",
      model: data.model || model,
      usage: data.usage || { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
    };
  }

  async streamChatCompletion(
    messages: OpenAiMessage[],
    onChunk: (chunkText: string) => void,
    options: OpenAiCompletionOptions = {}
  ): Promise<{ fullContent: string; model: string }> {
    if (!this.isConfigured()) {
      throw new Error("OPENAI_API_KEY is not configured");
    }

    const model = options.model || this.defaultModel;
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: options.temperature ?? 0.7,
        stream: true,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`OpenAI Stream error (${response.status}): ${errText}`);
    }

    if (!response.body) {
      throw new Error("No response body available for OpenAI streaming");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let fullContent = "";
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith("data:")) continue;
        const dataStr = trimmed.slice(5).trim();
        if (dataStr === "[DONE]") continue;

        try {
          const parsed = JSON.parse(dataStr);
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) {
            fullContent += delta;
            onChunk(delta);
          }
        } catch (_e) {
          // Ignore partial JSON chunks
        }
      }
    }

    return { fullContent, model };
  }
}

export const openAiClient = new OpenAiClient();
