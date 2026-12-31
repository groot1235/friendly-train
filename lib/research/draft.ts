import OpenAI from "openai";
import { z } from "zod";
import type { SearchCandidate } from "@/lib/research/tavily";

const draftJsonSchema = z.object({
  claim: z.string().trim().min(1).nullable().optional(),
  touch1: z.string().trim().min(1),
  touch2: z.string().trim().default(""),
  touch3: z.string().trim().default(""),
  touch4: z.string().trim().default(""),
});

export interface DraftSequenceInput {
  offer: string;
  icp: string;
  toneNotes: string | null;
  lead: {
    firstName: string | null;
    lastName: string | null;
    company: string | null;
    title: string | null;
    website: string | null;
    email: string;
  };
  verifiedSource: SearchCandidate | null;
}

export interface DraftSequenceOutput {
  claim: string | null;
  sourceUrl: string | null;
  sourceSnippet: string | null;
  touch1: string;
  touch2: string;
  touch3: string;
  touch4: string;
  estimatedCostCents: number;
}

function estimateGpt4oMiniCostCents(
  promptTokens: number,
  completionTokens: number
): number {
  const totalTokens = promptTokens + completionTokens;
  if (totalTokens <= 0) return 0;

  // gpt-4o-mini approximate pricing: $0.15 / 1M input, $0.60 / 1M output
  // => 0.015 cents per 1K input tokens, 0.06 cents per 1K output tokens.
  const exactCents = (promptTokens * 0.015 + completionTokens * 0.06) / 1000;
  return Math.max(1, Math.ceil(exactCents));
}

export async function draftSequenceForLead(
  input: DraftSequenceInput
): Promise<DraftSequenceOutput> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured.");
  }

  const openai = new OpenAI({ apiKey });

  const systemPrompt = [
    "You write concise, plain-text B2B cold email sequences in strict JSON.",
    "Output ONLY valid JSON with keys: claim (string or null), touch1 (string), touch2 (string), touch3 (string), touch4 (string).",
    "Rules for touch1:",
    "- Under 70 words, plain text, no markdown, no exclamation hype, zero fake compliments.",
    "- End with exactly 1 low-friction question.",
    "Rules for factual claims:",
    input.verifiedSource
      ? "- Reference ONLY the provided verified source snippet in claim and touch1. Never invent any other fact, post, podcast, or metric."
      : "- NO verified source is available. Strictly set claim to null and write a plain relevance-based opener with zero invented facts, recent news, or compliments.",
    "Rules for touch2, touch3, touch4:",
    "- Short, direct follow-up emails (25-55 words each), plain text, zero hype, no invented facts.",
  ].join("\n");

  const userPayload = {
    campaign: {
      offer: input.offer,
      icp: input.icp,
      toneNotes: input.toneNotes || "Concise, plain-spoken, zero hype.",
    },
    lead: {
      firstName: input.lead.firstName,
      lastName: input.lead.lastName,
      company: input.lead.company,
      title: input.lead.title,
      website: input.lead.website,
    },
    verifiedSource: input.verifiedSource
      ? {
          url: input.verifiedSource.url,
          title: input.verifiedSource.title,
          snippet: input.verifiedSource.snippet,
        }
      : null,
  };

  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0.3,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: JSON.stringify(userPayload) },
    ],
  });

  const rawContent = completion.choices[0]?.message?.content;
  if (!rawContent) {
    throw new Error("OpenAI returned an empty draft response.");
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawContent);
  } catch {
    throw new Error("OpenAI returned invalid JSON for draft.");
  }

  const parsed = draftJsonSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new Error("OpenAI draft JSON failed schema validation.");
  }

  const estimatedCostCents = estimateGpt4oMiniCostCents(
    completion.usage?.prompt_tokens ?? 0,
    completion.usage?.completion_tokens ?? 0
  );

  // Code-level invariant: never trust the LLM alone with claim/sourceUrl/sourceSnippet.
  if (!input.verifiedSource) {
    return {
      claim: null,
      sourceUrl: null,
      sourceSnippet: null,
      touch1: parsed.data.touch1,
      touch2: parsed.data.touch2,
      touch3: parsed.data.touch3,
      touch4: parsed.data.touch4,
      estimatedCostCents,
    };
  }

  return {
    claim: parsed.data.claim ?? input.verifiedSource.title,
    sourceUrl: input.verifiedSource.url,
    sourceSnippet: input.verifiedSource.snippet,
    touch1: parsed.data.touch1,
    touch2: parsed.data.touch2,
    touch3: parsed.data.touch3,
    touch4: parsed.data.touch4,
    estimatedCostCents,
  };
}
