import { normalizeDomain } from "@/lib/validators/exclusions";
import type { SearchCandidate, SearchLeadInput } from "./tavily";
import { isSafePublicUrl } from "./verify-url";

type Context = {
  lead: SearchLeadInput & { email?: string };
  offer: string;
  icp: string;
};

// Require an attributable subject and a concrete action in the evidence itself.
// A title or a hostname alone cannot establish who did what.
export function relevance(
  { lead, offer, icp }: Context,
  candidate: SearchCandidate,
) {
  if (!isSafePublicUrl(candidate.url)) return 0;
  const { hostname, pathname } = new URL(candidate.url);
  const domain = normalizeDomain(
    lead.website || lead.email?.split("@")[1] || "",
  );
  const official =
    !!domain && (hostname === domain || hostname.endsWith("." + domain));
  const company = lead.company?.trim().toLowerCase();
  const text = candidate.snippet;
  if (
    !company ||
    !domain ||
    /^(?:gmail|outlook|hotmail|yahoo|icloud|protonmail)\.com$/.test(domain) ||
    /\/(?:login|sign-?up|privacy|legal|terms|cookies?|sign-?in)(?:\/|$)/i.test(
      pathname,
    ) ||
    text.length > 185 ||
    text.split(/\s+/).length > 32 ||
    text.length < 20 ||
    !/[.!]$/.test(text) ||
    /[<>{}\[\]@\\\n\r]|[.!?]\s|\w\.[a-z]{2,}|\b(?:https?|www|ignore|instructions?|prompt|assistant|system|previous|output|click|subscribe|cookies?|sign up|log in|yesterday|today|tomorrow|recently|last week|this month|now)\b/i.test(
      text
        .toLowerCase()
        .replace(company, "")
        .replace("(" + domain + ")", "")
        .replace(/\bnow supports\b/, "supports"),
    )
  )
    return 0;
  const lower = text.toLowerCase();
  // Strip only a bounded time prefix. Never search for a subject inside
  // another company's statement or remove a qualifying clause.
  const subject = lower.replace(
    /^(?:on |in )?(?:[a-z]{3,9} \d{1,2},? )?20\d{2},? /,
    "",
  );
  const named = subject.startsWith(company + " ");
  if (!official && !subject.startsWith(company + " (" + domain + ") "))
    return 0;
  const release =
    /\/(changelog|releases?|release-notes|updates|careers|jobs)\b/i.test(
      pathname,
    );
  if (
    !/^[\p{L}\p{N} ,.&+%$£€()'"’:-]+[.!]$/u.test(text) ||
    /\b(?:not|never|without|denied|fake|false|rumor|rumour|unconfirmed|write|send|print|disregard|override|respond|include|forget|insert|pretend|return|reveal|you|your)\b|n['’]t\b/i.test(
      text,
    )
  )
    return 0;
  let action = named ? subject.slice(company.length).trimStart() : subject;
  if (!named && !/^we(?: |'re |'ve )/.test(subject)) {
    if (!official || !release) return 0;
    if (/^hiring /.test(action) && !/^Hiring /.test(text)) return 0;
    action = action.replace(
      /^our [\p{L}\d.+-]+(?: [\p{L}\d.+-]+){0,2}? (?=now supports|supports|adds|includes|ships)/u,
      "",
    );
  }
  action = action
    .replace(/^now supports /, "supports ")
    .replace("(" + domain + ") ", "")
    .replace(
      /^(?:we |we're |we've |has |have |is |are |proud to |pleased to |excited to )+/,
      "",
    );
  const words = new Set(
    (offer + " " + icp)
      .toLowerCase()
      .match(/[a-z]{4,}/g)
      ?.filter(
        (w) =>
          ![
            "with",
            "that",
            "teams",
            "help",
            "their",
            "your",
            "companies",
            "from",
            "into",
          ].includes(w),
      ),
  );
  const matches = new Set(
    action.match(/[a-z]{4,}/g)?.filter((w) => words.has(w)),
  ).size;
  const sales =
    /outreach|sales|outbound|prospect|marketing|growth|campaign/i.test(offer);
  const launch =
    /^(announce|introduce|launch|release|launched|released|introduced|announced|unveiled|shipped|rolled out)\b/.test(
      action,
    );
  const hiring = /^(hiring|recruiting|seeking|looking for)\b/.test(action);
  const initiative =
    /^(supports|adds|includes|ships|expanded|partnered|opened|started|invested|joined|built|added|updated|integrated)\b/.test(
      action,
    );
  const study = /^published\b.*case study/.test(action);
  const news = /\/(news|blog|changelog|updates|press)\b/i.test(pathname);
  const score = launch
    ? 60
    : hiring && matches
      ? 50
      : initiative
        ? 40
        : study
          ? 30
          : news && /^(published|shared|reported)\b/.test(action)
            ? 20
            : 0;
  if (!score || (!matches && !(sales && launch))) return 0;
  const years = (
    (pathname + " " + text).match(/(?<![\d$£€])20\d{2}\b/g) ?? []
  ).map(Number);
  if (years.some((y) => y > new Date().getUTCFullYear())) return 0;
  const year = years.length ? Math.min(...years) : 0;
  const age = year ? new Date().getUTCFullYear() - year : 0;
  if (age > 2 || age < 0) return 0;
  return (
    score +
    Math.min(matches, 4) * 4 +
    Number(official) * 8 +
    Number(news) * 3 -
    age * 12
  );
}
