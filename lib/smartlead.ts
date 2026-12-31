const SMARTLEAD_BASE_URL = "https://server.smartlead.ai/api/v1";
const SMARTLEAD_TIMEOUT_MS = 10_000;
const SMARTLEAD_BATCH_SIZE = 100;

export interface SmartleadCampaign {
  id: number;
  name: string;
  status: string;
}

export interface SmartleadLeadPayload {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  company: string | null;
  website: string | null;
  title: string | null;
  claim: string | null;
  sourceUrl: string | null;
  touch1: string;
  touch2: string;
  touch3: string;
  touch4: string;
}

export interface PushLeadsResult {
  pushedCount: number;
  skippedCount: number;
  failedBatches: number;
  pushedLeadIds: string[];
}

export async function listSmartleadCampaigns(
  apiKey: string
): Promise<SmartleadCampaign[]> {
  const url = `${SMARTLEAD_BASE_URL}/campaigns?api_key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(url, {
    method: "GET",
    signal: AbortSignal.timeout(SMARTLEAD_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(
      response.status === 401 || response.status === 403
        ? "Smartlead rejected the API key. Check your key and try again."
        : `Smartlead API returned HTTP ${response.status}.`
    );
  }

  const data = (await response.json()) as unknown;
  if (!Array.isArray(data)) {
    throw new Error("Unexpected response format from Smartlead.");
  }

  return data
    .filter(
      (item): item is { id: number; name?: string; status?: string } =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as { id?: unknown }).id === "number"
    )
    .map((item) => ({
      id: item.id,
      name: item.name?.trim() || `Campaign #${item.id}`,
      status: item.status?.trim() || "UNKNOWN",
    }));
}

interface SmartleadUploadResponse {
  upload_count?: number;
  duplicate_count?: number;
  invalid_emails?: unknown[];
}

export async function pushLeadsToSmartleadCampaign(
  apiKey: string,
  smartleadCampaignId: string,
  leads: SmartleadLeadPayload[]
): Promise<PushLeadsResult> {
  const url = `${SMARTLEAD_BASE_URL}/campaigns/${encodeURIComponent(
    smartleadCampaignId
  )}/leads?api_key=${encodeURIComponent(apiKey)}`;

  let pushedCount = 0;
  let skippedCount = 0;
  let failedBatches = 0;
  const pushedLeadIds: string[] = [];

  for (let i = 0; i < leads.length; i += SMARTLEAD_BATCH_SIZE) {
    const batch = leads.slice(i, i + SMARTLEAD_BATCH_SIZE);

    const leadList = batch.map((lead) => ({
      email: lead.email,
      first_name: lead.firstName ?? "",
      last_name: lead.lastName ?? "",
      company_name: lead.company ?? "",
      website: lead.website ?? "",
      custom_fields: {
        title: lead.title ?? "",
        claim: lead.claim ?? "",
        source_url: lead.sourceUrl ?? "",
        touch_1: lead.touch1,
        touch_2: lead.touch2,
        touch_3: lead.touch3,
        touch_4: lead.touch4,
      },
    }));

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          lead_list: leadList,
          settings: {
            ignore_global_block_list: false,
            ignore_unsubscribe_list: false,
            ignore_community_bounce_list: false,
            ignore_duplicate_leads_in_other_campaign: false,
          },
        }),
        signal: AbortSignal.timeout(SMARTLEAD_TIMEOUT_MS),
      });

      if (!response.ok) {
        failedBatches += 1;
        continue;
      }

      const payload = (await response.json().catch(() => ({}))) as SmartleadUploadResponse;
      const batchDuplicates =
        typeof payload.duplicate_count === "number"
          ? payload.duplicate_count
          : 0;
      const batchInvalid = Array.isArray(payload.invalid_emails)
        ? payload.invalid_emails.length
        : 0;
      const batchSkipped = batchDuplicates + batchInvalid;
      const batchUploaded =
        typeof payload.upload_count === "number"
          ? payload.upload_count
          : Math.max(0, batch.length - batchSkipped);

      pushedCount += batchUploaded;
      skippedCount += batchSkipped;
      for (const lead of batch) {
        pushedLeadIds.push(lead.id);
      }
    } catch {
      failedBatches += 1;
    }
  }

  return {
    pushedCount,
    skippedCount,
    failedBatches,
    pushedLeadIds,
  };
}
