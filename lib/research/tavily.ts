import { normalizeDomain } from "@/lib/validators/exclusions";

export interface SearchCandidate {
  url: string;
  title: string;
  snippet: string;
}

export interface SearchLeadInput {
  company: string | null;
  website: string | null;
  firstName: string | null;
  lastName: string | null;
  title: string | null;
}

export interface SearchLeadResult {
  results: SearchCandidate[];
  estimatedCostCents: number;
}

const TAVILY_BASIC_COST_CENTS = 1;
const TAVILY_TIMEOUT_MS = 10_000;

interface TavilyApiResponse {
  results?: Array<{
    url?: string;
    title?: string;
    content?: string;
  }>;
}

export async function searchLeadContext(
  input: SearchLeadInput,
): Promise<SearchLeadResult> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) {
    throw new Error("TAVILY_API_KEY is not configured.");
  }

  const company = input.company?.trim() || "";
  const domain = input.website ? normalizeDomain(input.website) : "";
  const target = company || domain;

  if (!target) {
    return { results: [], estimatedCostCents: 0 };
  }

  const queryParts = [
    `"${target}"`,
    domain && domain !== company ? `site:${domain} OR "${domain}"` : "",
    "hiring OR launch OR changelog OR news OR case study",
  ].filter(Boolean);

  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      api_key: apiKey,
      query: queryParts.join(" ").slice(0, 350),
      search_depth: "basic",
      max_results: 3,
    }),
    signal: AbortSignal.timeout(TAVILY_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Tavily search failed with HTTP ${response.status}.`);
  }

  const payload = (await response.json()) as TavilyApiResponse;
  const results: SearchCandidate[] = [];

  for (const item of payload.results ?? []) {
    const url = item.url?.trim();
    const content = item.content?.trim();
    if (!url || !content) continue;

    results.push({
      url,
      title: item.title?.trim() || url,
      snippet: content.slice(0, 600),
    });
  }

  return {
    results: results.slice(0, 3),
    estimatedCostCents: TAVILY_BASIC_COST_CENTS,
  };
}
