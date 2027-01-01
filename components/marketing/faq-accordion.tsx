"use client";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const faqs = [
  {
    value: "free-trial",
    question: "Can I try Unscrib with my own list?",
    answer:
      "Each workspace gets 50 lifetime free approvals. Upload a CSV, review drafts alongside their sources and download your results. Copy an approved email to your existing mailbox and send it yourself. No Smartlead subscription is required.",
  },
  {
    value: "auto-send",
    question: "Does Unscrib send emails automatically?",
    answer:
      "Unscrib does not send email. Follow-ups are manual. Your CSV export includes all rows and their review status.",
  },
  {
    value: "no-source",
    question: "What happens if no public source is found for a lead?",
    answer:
      "Unscrib sets the factual claim to blank and writes a clean, plain relevance-based opener—never fake compliments, made-up podcast mentions, or hallucinated funding news.",
  },
  {
    value: "rejected-quota",
    question: "How do paid approvals work?",
    answer:
      "Rejected and skipped drafts do not consume approvals. Reversing an approval does not refund a credit.",
  },
  {
    value: "cancel-data",
    question: "What happens to my data if I pause or cancel?",
    answer:
      "Nothing is deleted. Your workspace, campaigns, leads, drafts, and verified source URLs stay intact. CSV export stays unlocked forever, even after you cancel.",
  },
];

export function FaqAccordion({pricing}:{pricing:string}) {
  return (
    <Accordion defaultValue={["free-trial"]}>
      {faqs.map((item) => (
        <AccordionItem key={item.value} value={item.value} className="border-border">
          <AccordionTrigger className="py-5 text-left text-base font-medium text-foreground hover:no-underline">
            {item.question}
          </AccordionTrigger>
          <AccordionContent className="pb-5 text-sm leading-relaxed text-muted-foreground">
            {item.value==="rejected-quota"&&pricing+" "}{item.answer}
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}


