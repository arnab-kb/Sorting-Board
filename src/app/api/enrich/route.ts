import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const MONID_BASE_URL = "https://api.monid.ai";

interface DiscoverCandidate {
  provider: string;
  endpoint: string;
  description?: string;
}

async function monidPost<T>(
  path: string,
  apiKey: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch(`${MONID_BASE_URL}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal,
  });

  const text = await res.text();
  let json: unknown;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }

  if (!res.ok) {
    const msg =
      (json as { error?: { message?: string } | string; message?: string })?.message ||
      (typeof (json as { error?: unknown })?.error === "string"
        ? (json as { error: string }).error
        : (json as { error?: { message?: string } })?.error?.message) ||
      `Monid ${path} failed with status ${res.status}`;
    throw new Error(msg);
  }

  return json as T;
}

async function monidGet<T>(
  path: string,
  apiKey: string,
  signal?: AbortSignal,
): Promise<T> {
  const url = path.startsWith("http") ? path : `${MONID_BASE_URL}${path}`;
  const res = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    signal,
  });

  const text = await res.text();
  let json: unknown;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }

  if (!res.ok) {
    throw new Error(`Monid GET ${path} failed with status ${res.status}`);
  }

  return json as T;
}

const PENDING_RUN_STATUSES = new Set([
  "RUNNING",
  "PENDING",
  "QUEUED",
  "IN_PROGRESS",
  "STARTING",
]);

async function pollRunIfNeeded(
  initialData: unknown,
  apiKey: string,
  signal?: AbortSignal,
): Promise<unknown> {
  let current = initialData as Record<string, unknown> | null;
  if (!current || typeof current !== "object") return initialData;

  const runId = typeof current.runId === "string" ? current.runId : null;
  const status = typeof current.status === "string" ? current.status.toUpperCase() : null;

  if (!runId || !status || !PENDING_RUN_STATUSES.has(status)) {
    return current.result ?? current.output ?? current.data ?? initialData;
  }

  for (let attempt = 0; attempt < 20; attempt++) {
    if (signal?.aborted) {
      throw new Error("Request aborted");
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));

    const pollJson = await monidGet<Record<string, unknown>>(
      `/v1/runs/${runId}`,
      apiKey,
      signal,
    );
    const nextStatus =
      typeof pollJson.status === "string" ? pollJson.status.toUpperCase() : "";

    if (!PENDING_RUN_STATUSES.has(nextStatus)) {
      if (nextStatus === "FAILED" || nextStatus === "ERROR" || nextStatus === "CANCELLED") {
        const errMsg =
          typeof pollJson.error === "string"
            ? pollJson.error
            : `Monid run ${runId} ${nextStatus.toLowerCase()}`;
        throw new Error(errMsg);
      }
      const providerResp = pollJson.providerResponse as Record<string, unknown> | undefined;
      if (
        providerResp &&
        typeof providerResp.statusCode === "number" &&
        providerResp.statusCode >= 400
      ) {
        throw new Error(
          typeof providerResp.error === "string"
            ? providerResp.error
            : `Provider returned HTTP ${providerResp.statusCode}`,
        );
      }
      const payload = pollJson.result ?? pollJson.output ?? pollJson.data;
      if (payload === undefined) {
        throw new Error("Monid run completed with empty output");
      }
      if (payload && typeof payload === "object" && !Array.isArray(payload)) {
        const rec = payload as Record<string, unknown>;
        if (
          rec.error ||
          rec.status === "failed" ||
          (typeof rec.statusCode === "number" && rec.statusCode >= 400)
        ) {
          const msg =
            typeof rec.error === "string"
              ? rec.error
              : typeof rec.message === "string"
                ? rec.message
                : `Monid endpoint returned status ${rec.statusCode ?? "error"}`;
          throw new Error(msg);
        }
      }
      return payload;
    }
    current = pollJson;
  }

  return current.result ?? current.output ?? current.data ?? current;
}

function isCandidateRelevant(candidate: DiscoverCandidate, query: string): boolean {
  const q = query.toLowerCase();
  const ep = `${candidate.provider} ${candidate.endpoint} ${candidate.description ?? ""}`.toLowerCase();

  // Never send SMS or unrelated messaging endpoints for fact-checking
  if (ep.includes("send-messages") || ep.includes("saperly")) return false;

  // Skip crypto/DeFi endpoints unless the query is actually about crypto/DeFi
  const isCryptoQuery = /\b(crypto|eth|ethereum|bitcoin|btc|token|defi|staking|tvl|coin|blockchain|solana)\b/.test(q);
  if (!isCryptoQuery && (candidate.provider === "defillama" || /\b(staking|lst|token prices)\b/.test(ep))) {
    return false;
  }

  // Skip GitHub-specific endpoints unless the query mentions github/repo/issues/pr
  const isGithubQuery = /\b(github|repo|repository|issues?|pull request|pr)\b/.test(q);
  if (!isGithubQuery && ep.includes("github")) {
    return false;
  }

  return true;
}

function pickDiscoverCandidates(data: unknown, query: string, limit = 4): DiscoverCandidate[] {
  const obj = data as Record<string, unknown> | null;
  const list = Array.isArray(data)
    ? data
    : Array.isArray(obj?.results)
      ? obj.results
      : Array.isArray(obj?.endpoints)
        ? obj.endpoints
        : Array.isArray(obj?.data)
          ? obj.data
          : [];

  const candidates: DiscoverCandidate[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const provider = typeof rec.provider === "string" ? rec.provider : undefined;
    const endpoint = typeof rec.endpoint === "string" ? rec.endpoint : undefined;
    if (provider && endpoint) {
      const candidate: DiscoverCandidate = {
        provider,
        endpoint,
        description: typeof rec.description === "string" ? rec.description : undefined,
      };
      if (isCandidateRelevant(candidate, query)) {
        candidates.push(candidate);
        if (candidates.length >= limit) break;
      }
    }
  }
  return candidates;
}

function buildInputFromInspect(inspectData: unknown, query: string): Record<string, unknown> {
  const obj = (inspectData && typeof inspectData === "object" ? inspectData : {}) as Record<
    string,
    unknown
  >;
  const schema = (obj.inputSchema ??
    obj.schema ??
    obj.parameters ??
    (obj.endpoint as Record<string, unknown> | undefined)?.inputSchema) as
    | Record<string, unknown>
    | undefined;

  const properties = (schema?.properties ?? {}) as Record<
    string,
    { type?: string; items?: { type?: string } }
  >;
  const keys = Object.keys(properties);

  const input: Record<string, unknown> = {};
  const preferredQueryKeys = [
    "query",
    "q",
    "searchQuery",
    "search",
    "keyword",
    "keywords",
    "topic",
    "prompt",
    "text",
  ];

  const matchedKey = preferredQueryKeys.find((k) => k in properties);
  if (matchedKey) {
    input[matchedKey] =
      properties[matchedKey]?.type === "array" ? [query] : query;
  } else if ("searchTerms" in properties) {
    input.searchTerms = [query];
  } else if ("queries" in properties) {
    input.queries = [query];
  } else if (keys.length > 0) {
    const firstStringKey =
      keys.find((k) => properties[k]?.type === "string") ?? keys[0];
    input[firstStringKey] =
      properties[firstStringKey]?.type === "array" ? [query] : query;
  } else {
    input.query = query;
  }

  if ("limit" in properties) input.limit = 5;
  if ("maxItems" in properties) input.maxItems = 5;
  if ("numResults" in properties) input.numResults = 5;

  return input;
}

function compactSchemaForLLM(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  if (Array.isArray(raw)) return raw.slice(0, 8).map(compactSchemaForLLM);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (k === "x-anyapi-routing" || k === "route" || k === "examples") continue;
    if (k === "description" && typeof v === "string" && v.length > 100) {
      out[k] = v.slice(0, 100) + "...";
    } else if (v && typeof v === "object") {
      out[k] = compactSchemaForLLM(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

async function buildInputWithLLM(
  inspectData: unknown,
  candidate: DiscoverCandidate,
  query: string,
  signal?: AbortSignal,
): Promise<Record<string, unknown>> {
  const apiKey = process.env.THESYS_API_KEY;
  if (!apiKey) {
    return buildInputFromInspect(inspectData, query);
  }

  const obj = (inspectData && typeof inspectData === "object" ? inspectData : {}) as Record<
    string,
    unknown
  >;
  const rawInput = obj.input as Record<string, unknown> | undefined;
  // Many Monid endpoints expose { input: { body: <JSONSchema> } } or { input: { queryParams: <JSONSchema> } }
  const schema =
    (rawInput?.body && !rawInput.queryParams && !rawInput.pathParams
      ? rawInput.body
      : rawInput) ??
    obj.inputSchema ??
    obj.schema ??
    obj.parameters ??
    (obj.endpoint as Record<string, unknown> | undefined)?.inputSchema;

  if (!schema || typeof schema !== "object") {
    return buildInputFromInspect(inspectData, query);
  }

  try {
    const schemaStr = JSON.stringify(compactSchemaForLLM(schema)).slice(0, 4500);
    const res = await fetch("https://api.thesys.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-4-hydrogen-free",
        temperature: 0,
        max_tokens: 1000,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You construct valid JSON input objects for API endpoints. Given an endpoint, its JSON schema, and a user query, return ONLY a JSON object that satisfies the required fields in the schema. If the schema has top-level queryParams or pathParams keys, preserve that nesting. Infer well-known identifiers or URLs when obvious (e.g., https://github.com/emilkowalski/sonner for Sonner, owner/repo for GitHub). Keep limits small (e.g., 5). Omit optional fields like 'route' unless needed.",
          },
          {
            role: "user",
            content: `Endpoint: ${candidate.provider} ${candidate.endpoint}\nDescription: ${candidate.description ?? ""}\nQuery: ${query}\n\nschema:\n${schemaStr}`,
          },
        ],
      }),
      signal,
    });

    if (!res.ok) {
      return buildInputFromInspect(inspectData, query);
    }

    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = json.choices?.[0]?.message?.content?.trim();
    if (!raw) {
      return buildInputFromInspect(inspectData, query);
    }

    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Fall back to heuristic input builder
  }

  return buildInputFromInspect(inspectData, query);
}

function extractSourceUrl(runData: unknown): string | undefined {
  const str = JSON.stringify(runData);
  const match = str.match(/https?:\/\/[^\s"\\]+/);
  return match?.[0];
}

function fallbackSummarizeRun(runData: unknown, query: string): string {
  if (typeof runData === "string") {
    return runData.slice(0, 220);
  }
  const serialized = JSON.stringify(runData);
  if (!serialized || serialized === "{}" || serialized === "[]") {
    return `No live results returned for "${query}".`;
  }
  const obj = runData as Record<string, unknown>;
  const candidates =
    (Array.isArray(obj?.data) ? obj.data : null) ??
    (Array.isArray(obj?.results) ? obj.results : null) ??
    (Array.isArray(obj?.items) ? obj.items : null) ??
    (Array.isArray(obj?.rows) ? obj.rows : null) ??
    (Array.isArray(obj?.issues) ? obj.issues : null) ??
    (Array.isArray(runData) ? runData : null);

  if (candidates && candidates.length > 0) {
    const first = candidates[0] as Record<string, unknown>;
    const snippet =
      first?.snippet ??
      first?.summary ??
      first?.description ??
      first?.title ??
      first?.body ??
      first?.text ??
      first?.name;
    if (typeof snippet === "string" && snippet.trim()) {
      return snippet.replace(/\s+/g, " ").trim().slice(0, 240);
    }
  }

  return serialized.slice(0, 220);
}

async function summarizeWithGateway(
  query: string,
  runData: unknown,
  signal?: AbortSignal,
): Promise<{ relevant: boolean; fact: string }> {
  const apiKey = process.env.THESYS_API_KEY;
  if (!apiKey) return { relevant: true, fact: fallbackSummarizeRun(runData, query) };

  try {
    const snippet = JSON.stringify(runData).slice(0, 4500);
    const res = await fetch("https://api.thesys.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-4-hydrogen-free",
        temperature: 0.1,
        max_tokens: 600,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              'You evaluate live API data against a fact-checking query. Return ONLY JSON: {"relevant": boolean, "fact": string}. Set relevant=false if the data is completely unrelated to the query (e.g., crypto prices for a Stripe question). If relevant=true, write 1-2 crisp, factual sentences in "fact" with concrete numbers, prices, or statuses. No markdown headings.',
          },
          {
            role: "user",
            content: `Query: ${query}\n\nRaw Monid output:\n${snippet}`,
          },
        ],
      }),
      signal,
    });

    if (!res.ok) return { relevant: true, fact: fallbackSummarizeRun(runData, query) };
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = json.choices?.[0]?.message?.content?.trim();
    if (!content) return { relevant: true, fact: fallbackSummarizeRun(runData, query) };
    const parsed = JSON.parse(content) as { relevant?: boolean; fact?: string };
    return {
      relevant: parsed.relevant !== false,
      fact: (parsed.fact ?? "").trim() || fallbackSummarizeRun(runData, query),
    };
  } catch {
    return { relevant: true, fact: fallbackSummarizeRun(runData, query) };
  }
}

export async function POST(request: Request) {
  let body: { query?: unknown };
  try {
    body = (await request.json()) as { query?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const query = typeof body.query === "string" ? body.query.trim() : "";
  if (!query) {
    return NextResponse.json({ error: "query is required" }, { status: 400 });
  }

  const monidKey = process.env.MONID_API_KEY;
  if (!monidKey) {
    return NextResponse.json(
      { error: "MONID_API_KEY is not configured in .env" },
      { status: 503 },
    );
  }

  try {
    // 1. Discover domain-specific + general web search fallback candidates
    const [discoverData, webDiscoverData] = await Promise.all([
      monidPost<unknown>("/v1/discover", monidKey, { query }, request.signal),
      monidPost<unknown>(
        "/v1/discover",
        monidKey,
        { query: "search the live web" },
        request.signal,
      ).catch(() => null),
    ]);

    const primaryCandidates = pickDiscoverCandidates(discoverData, query, 3);
    const webCandidates = webDiscoverData
      ? pickDiscoverCandidates(webDiscoverData, query, 3)
      : [];

    const seen = new Set<string>();
    const candidates: DiscoverCandidate[] = [];
    for (const c of [...primaryCandidates, ...webCandidates]) {
      const key = `${c.provider}:${c.endpoint}`;
      if (!seen.has(key)) {
        seen.add(key);
        candidates.push(c);
      }
    }

    if (candidates.length === 0) {
      return NextResponse.json(
        { error: `No Monid endpoint discovered for "${query}"` },
        { status: 404 },
      );
    }

    let lastError: string | null = null;
    for (const candidate of candidates.slice(0, 5)) {
      try {
        // 2. Inspect
        const inspectData = await monidPost<unknown>(
          "/v1/inspect",
          monidKey,
          { provider: candidate.provider, endpoint: candidate.endpoint },
          request.signal,
        );
        const input = await buildInputWithLLM(
          inspectData,
          candidate,
          query,
          request.signal,
        );

        // 3. Run (and poll if async)
        const rawRunData = await monidPost<unknown>(
          "/v1/run",
          monidKey,
          {
            provider: candidate.provider,
            endpoint: candidate.endpoint,
            input,
          },
          request.signal,
        );
        const runData = await pollRunIfNeeded(rawRunData, monidKey, request.signal);

        const summary = await summarizeWithGateway(query, runData, request.signal);
        if (!summary.relevant) {
          lastError = `Endpoint ${candidate.provider} ${candidate.endpoint} returned unrelated data`;
          continue;
        }

        const sourceUrl = extractSourceUrl(runData);

        return NextResponse.json({
          fact: summary.fact,
          provider: candidate.provider,
          endpoint: candidate.endpoint,
          sourceUrl,
          fetchedAt: new Date().toISOString(),
        });
      } catch (err) {
        lastError = err instanceof Error ? err.message : "Monid enrichment failed";
      }
    }

    return NextResponse.json(
      { error: lastError ?? "Monid enrichment failed" },
      { status: 502 },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Monid enrichment failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
