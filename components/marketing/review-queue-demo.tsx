"use client";

import { useState } from "react";
import { Check, Link2, Mail, Globe, Inbox, Pencil, RotateCcw, ShieldCheck, X } from "lucide-react";
import "./stageshow/stage.css";
import { Card } from "./stageshow/parts/Card";
import { Window } from "./stageshow/window";
import { Row } from "./stageshow/parts/Row";
import { Avatar } from "./stageshow/parts/Avatar";
import { Check as Status } from "./stageshow/parts/Check";
import { Button } from "@/components/ui/button";

const examples = [
  {
    name: "Sarah Chen", company: "Northstar", role: "Head of Sales",
    subject: "Onboarding your new reps",
    claim: "Northstar is hiring two account executives",
    source: "northstar.example/careers",
    quote: "We’re hiring two account executives to join our growing sales team in New York.",
    body: "Hi Sarah,\n\nI saw that Northstar is hiring two account executives. How are you planning to get them up to speed on outbound?\n\nWe help new reps review their first emails alongside the research behind them. Worth a quick look?",
  },
  {
    name: "James Park", company: "Forma", role: "VP of Growth",
    subject: "Outreach in London",
    claim: "Forma opened a London office",
    source: "forma.example/news",
    quote: "We opened our London office this month to support our customers across Europe.",
    body: "Hi James,\n\nI read that Forma opened a London office. Are you building a local prospect list?\n\nWe help reps check the sources behind their outreach. Can I share a sample?",
  },
  {
    name: "Maya Patel", company: "Layers", role: "Founder",
    subject: "Reviewing first emails",
    claim: "", source: "", quote: "",
    body: "Hi Maya,\n\nHow do you review cold emails before they go out?\n\nWe put research beside each draft so you can check the opener as you read. Would a short walkthrough help?",
  },
];

export function ReviewQueueDemo() {
  const [index, select] = useState(0);
  const [drafts, setDrafts] = useState(examples);
  const [states, setStates] = useState<Record<number, "Approved" | "Skipped">>({});
  const [edit, setEdit] = useState<string | null>(null);
  const lead = drafts[index];
  const match = lead.claim ? lead.body.indexOf(lead.claim) : -1;
  const count = Object.keys(states).length;

  function decide(status: "Approved" | "Skipped") {
    const updated = { ...states, [index]: status };
    setStates(updated);
    const next = drafts.findIndex((_, i) => !updated[i]);
    if (next >= 0) select(next);
  }

  return (
    <section id="demo" aria-labelledby="demo-heading">
      <div className="wrap">
        <h2 id="demo-heading">What would you send?</h2>
        <p className="summary">Pick a lead and check the opener against its source. Edit, approve or skip the sample draft. Nothing here gets sent.</p>
        <div className="ruled ss-stage queue-preview" data-palette="mono" tabIndex={0}
          aria-label="Interactive sample review queue"  onKeyDown={event => {
      if (event.key === "Escape") setEdit(null);
      if (edit !== null || event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
      switch (event.key.toLowerCase()) {
        case "j": decide("Approved"); break;
        case "k": decide("Skipped"); break;
        case "e": setEdit(lead.body); break;
        default: return;
      }
      event.preventDefault();
    }}>
      <Window
        title="Review queue"
        lead={<span className="sample">Sample campaign</span>}
        toolbar={<>
          <output>{count} of 3 reviewed</output>
          <Button variant="ghost" size="icon-sm" aria-label="Reset demo" title="Reset demo" onClick={() => {
            select(0); setDrafts(examples); setStates({}); setEdit(null);
          }}><RotateCcw size={14}/></Button>
        </>}
      >
        <div className="panes">
          <div className="leads">
            <h4><Inbox/> Leads</h4>
            {drafts.map((item, i) => (
              <button key={item.name} disabled={edit !== null} aria-pressed={index === i}
                aria-label={item.name + ", " + (states[i] || item.company)} onClick={() => select(i)}>
                <Row selected={index === i} pad={10}
                  lead={<Avatar name={item.name} size={32} />}
                  title={item.name} subtitle={item.company}
                  meta={states[i] === "Skipped" ? <X size={14}/> : <Status size={14} on={states[i] === "Approved"}/>}
                />
                <span className="lead-preview">{states[i] || item.subject}</span>
                <span className="compact-name">{item.name.split(" ")[0]}<span>{states[i] || item.company}</span></span>
              </button>
            ))}
          </div>
          <div className="mail" key={lead.name}>
            <h4><Mail/> Email draft <span>Touch 1 of 4</span></h4>
            <strong>{lead.subject}</strong>
            {edit !== null ? <textarea autoFocus aria-label="Edit sample email" value={edit} onChange={e => setEdit(e.target.value)}/> :
              <p>{match < 0 ? lead.body : <>{lead.body.slice(0,match)}<mark>{lead.claim}</mark>{lead.body.slice(match+lead.claim.length)}</>}</p>}
          </div>
          <aside key={lead.company}>
            <h4><ShieldCheck/> Source evidence</h4>
            {lead.source ? <Card className="evidence">
              <strong><Globe size={15}/>{lead.source}</strong>
              <blockquote>“{lead.quote}”</blockquote>
              <span><Link2 size={14}/> {match < 0 || edit !== null ? "Sample source" : "Linked to opener"}</span>
            </Card> : <><strong>No public source found</strong><p>This draft opens with a question and leaves the claim blank.</p></>}
          </aside>
        </div>
      <div className="controls">
        {edit !== null ? <>
          <button className="primary" disabled={!edit.trim()} onClick={() => {
            setDrafts(drafts.map((d,i) => i === index ? {...d, body:edit} : d));
            const updated = {...states};
            delete updated[index];
            setStates(updated);
            setEdit(null);
          }}>Save changes</button>
          <button onClick={() => setEdit(null)}>Cancel</button>
        </> : <>
          <button className="primary" onClick={() => decide("Approved")}><Check/> Approve <kbd>J</kbd></button>
          <button onClick={() => setEdit(lead.body)}><Pencil/> Edit <kbd>E</kbd></button>
          <button onClick={() => decide("Skipped")}><X/> Skip <kbd>K</kbd></button>
        </>}
      </div>
    </Window>
    </div>
      </div>
    </section>
  );
}
