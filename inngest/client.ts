import { eventType, Inngest } from "inngest";
import {
  campaignResearchEventDataSchema,
  leadResearchEventDataSchema,
} from "@/lib/validators/research";

export const campaignResearchStarted = eventType("campaign/research.started", {
  schema: campaignResearchEventDataSchema,
});

export const leadResearchRequested = eventType("lead/research.requested", {
  schema: leadResearchEventDataSchema,
});

export const inngest = new Inngest({ id: "unscrib" });
