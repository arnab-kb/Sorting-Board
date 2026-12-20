import librarySpec from "@/generated/spec.json";
import { requiredEnv } from "@/lib/env";
import { DEFAULT_MODEL } from "@/lib/models";
import { promptOptions } from "@/lib/prompt-options";
import { generateSystemPrompt, type LibrarySpec } from "@openuidev/lang-core";

export const runtime = "nodejs";

const { promptOptions: _specPromptOptions, ...library } = librarySpec;

const systemPrompt = generateSystemPrompt({
  cloud: true,
  library: library as unknown as LibrarySpec,
  promptOptions,
});

const MIN_TRANSCRIPT_CHARS = 20;
const MAX_TRANSCRIPT_CHARS = 50_000;

export async function POST(request: Request) {
  let body: { transcript?: unknown };
  try {
    body = (await request.json()) as { transcript?: unknown };
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const transcript = typeof body.transcript === "string" ? body.transcript.trim() : "";
  if (!transcript) {
    return Response.json({ error: "Transcript is required." }, { status: 400 });
  }
  if (transcript.length < MIN_TRANSCRIPT_CHARS) {
    return Response.json(
      { error: `Transcript is too short (minimum ${MIN_TRANSCRIPT_CHARS} characters).` },
      { status: 400 },
    );
  }
  if (transcript.length > MAX_TRANSCRIPT_CHARS) {
    return Response.json(
      {
        error: `Transcript exceeds ${MAX_TRANSCRIPT_CHARS.toLocaleString()} characters. Please shorten it and try again.`,
      },
      { status: 400 },
    );
  }

  let apiKey: string;
  try {
    apiKey = requiredEnv("THESYS_API_KEY");
  } catch {
    return Response.json(
      { error: "Triage service is not configured (missing THESYS_API_KEY)." },
      { status: 503 },
    );
  }

  let upstream: Response;
  try {
    upstream = await fetch("https://api.thesys.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: DEFAULT_MODEL,
        stream: true,
        temperature: 0.2,
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: `Triage the following raw meeting transcript into a single SortingBoard OpenUI Lang program:\n\n${transcript}`,
          },
        ],
      }),
      signal: request.signal,
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") {
      return new Response(null, { status: 499 });
    }
    return Response.json(
      { error: "Could not reach the triage service. Check your connection and retry." },
      { status: 502 },
    );
  }

  if (!upstream.ok || !upstream.body) {
    const status = upstream.status || 502;
    let friendly = `Triage service returned an error (${status}). Please try again.`;
    if (status === 401 || status === 403) {
      friendly = "Triage API key was rejected. Check your THESYS_API_KEY configuration.";
    } else if (status === 429) {
      friendly = "Rate limit reached. Wait a moment and click Retry.";
    } else if (status >= 500) {
      friendly = "Triage service is temporarily unavailable. Please retry in a moment.";
    }
    return Response.json({ error: friendly }, { status });
  }

  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = upstream.body!.getReader();
      let buffer = "";

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed || !trimmed.startsWith("data:")) continue;
            const payload = trimmed.slice(5).trim();
            if (payload === "[DONE]") continue;

            try {
              const parsed = JSON.parse(payload) as {
                choices?: Array<{ delta?: { content?: string } }>;
                error?: { message?: string };
              };
              if (parsed.error?.message) {
                controller.error(new Error(parsed.error.message));
                return;
              }
              const delta = parsed.choices?.[0]?.delta?.content;
              if (delta) {
                controller.enqueue(encoder.encode(delta));
              }
            } catch {
              // Ignore malformed SSE keepalive frames.
            }
          }
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      } finally {
        reader.releaseLock();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
