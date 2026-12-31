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
      "Start with 50 leads free. Upload a CSV, review drafts alongside their sources and download your results. You only need a Smartlead account if you want to push approved leads directly.",
  },
  {
    value: "auto-send",
    question: "Does Unscrib send emails automatically?",
    answer:
      "Never. Nothing leaves Unscrib without a human clicking Approve. Once approved, you push only those rows to your own Smartlead (or export CSV for Instantly) mailboxes, which handle sending.",
  },
  {
    value: "no-source",
    question: "What happens if no public source is found for a lead?",
    answer:
      "Unscrib sets the factual claim to blank and writes a clean, plain relevance-based opener—never fake compliments, made-up podcast mentions, or hallucinated funding news.",
  },
  {
    value: "rejected-quota",
    question: "Do rejected drafts count toward my 1,000-lead quota?",
    answer:
      "No. You only pay for drafts that pass your team’s review. Skipped or rejected drafts do not count against your monthly 1,000-lead quota.",
  },
  {
    value: "cancel-data",
    question: "What happens to my data if I pause or cancel?",
    answer:
      "Nothing is deleted. Your workspace, campaigns, leads, drafts, and verified source URLs stay intact. CSV export stays unlocked forever, even after you cancel.",
  },
];

export function FaqAccordion() {
  return (
    <Accordion defaultValue={["free-trial"]}>
      {faqs.map((item) => (
        <AccordionItem key={item.value} value={item.value} className="border-border">
          <AccordionTrigger className="py-5 text-left text-base font-medium text-foreground hover:no-underline">
            {item.question}
          </AccordionTrigger>
          <AccordionContent className="pb-5 text-sm leading-relaxed text-muted-foreground">
            {item.answer}
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}


