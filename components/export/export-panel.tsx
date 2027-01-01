"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  approvedPreview,
  queueDrafts,
} from "@/app/(app)/campaigns/[id]/export/actions";
import { subjectSchema } from "@/lib/validators/mailbox";
type Data = Extract<Awaited<ReturnType<typeof approvedPreview>>, { ok: true }>;
const labels: Record<string, string> = {
  queued: "Waiting for worker. Recheck in two minutes if stalled.",
  writing: "Saving…",
  limited: "Rate limited. Retry after one minute.",
  revoked: "Reconnect and review again.",
  failed: "Failed. Check access and retry.",
  unconfirmed: "Unconfirmed. Check Drafts and contact support before retrying.",
};
export function Destinations({
  campaignId,
  advanced,
}: {
  campaignId: string;
  advanced: boolean;
}) {
  const [touch, setTouch] = useState(1),
    [mailbox, setMailbox] = useState<string | null>(null),
    [subject, setSubject] = useState("");
  const [data, setData] = useState<Data>(),
    [selected, select] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [messages, setMessages] = useState<Record<string, string>>({}),
    [tick, check] = useState(0);
  const box = data?.options.find((b) => b.id === mailbox);
  const brand = box?.provider === "gmail" ? "Gmail" : "Outlook";
  useEffect(() => {
    let alive = true,
      timer: ReturnType<typeof setTimeout>,
      checks = 0;
    async function load() {
      const result = await approvedPreview({
        campaignId,
        mailbox,
        touch,
      }).catch(() => null);
      if (!alive) return;
      if (!result?.ok) {
        setNotice("Could not load approved copy.");
        return;
      }
      setData(result);
      if (!mailbox && result.options.length) setMailbox(result.options[0].id);
      if (
        ++checks < 32 &&
        result.rows.some((r) => ["queued", "writing"].includes(r.status ?? ""))
      )
        timer = setTimeout(load, 4000);
    }
    void load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [campaignId, mailbox, touch, tick]);
  function reset() {
    select([]);
    setMessages({});
    setData(undefined);
    setNotice("");
  }
  const chosen =
    data?.rows.filter((r) => selected.includes(r.id + r.version)) ?? [];
  async function save() {
    if (!box || busy || !chosen.length) return;
    setBusy(true);
    try {
      const result = await queueDrafts({
        campaignId,
        mailbox,
        touch,
        subject,
        items: chosen.map(({ id, version }) => ({ id, version })),
      });
      if (result.ok) {
        setMessages(result.results);
        select([]);
        setNotice(
          "Check each result below. You can leave this page while drafts are saved.",
        );
      } else setNotice(result.error);
    } catch {
      setNotice("Request unconfirmed. Check progress before retrying.");
    } finally {
      setBusy(false);
      check((n) => n + 1);
    }
  }
  const input = "rounded-md border bg-background px-2 py-2 max-w-full text-sm";
  return (
    <div className="space-y-4 text-sm [overflow-wrap:anywhere]">
      <section className="space-y-3 rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Export</h2>
        <div className="flex flex-wrap gap-4">
          <a
            className="underline"
            href={"/api/campaigns/" + campaignId + "/export"}
          >
            Download full CSV
          </a>
          <a
            className="underline"
            href={"/api/campaigns/" + campaignId + "/export?approved=1"}
          >
            Approved CSV
          </a>
        </div>
        <p>
          Copy an approved email below. Downloads and copies use no extra
          approvals.{" "}
          <Link
            className="underline"
            href={"/campaigns/" + campaignId + "/review"}
          >
            Edit and reapprove a body in Review
          </Link>
        </p>
      </section>
      <section className="space-y-3 rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Save to drafts</h2>
        <p>
          Select up to 25 approved recipients and one touch at a time. You send
          manually from your own mailbox. Follow-ups are manual too.
        </p>
        <div className="flex flex-wrap gap-2">
          <select
            className={input}
            disabled={busy}
            aria-label="Touch"
            value={touch}
            onChange={(e) => {
              reset();
              setTouch(Number(e.target.value));
            }}
          >
            {[1, 2, 3, 4].map((i) => (
              <option key={i} value={i}>
                Touch {i}
              </option>
            ))}
          </select>
          {box ? (
            <>
              <select
                className={input}
                disabled={busy}
                aria-label="Mailbox"
                value={box.id}
                onChange={(e) => {
                  reset();
                  setMailbox(e.target.value);
                }}
              >
                {data?.options.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.provider === "gmail" ? "Gmail" : "Outlook"} · {b.email}
                  </option>
                ))}
              </select>
              <a
                className="underline self-center"
                target="_blank"
                rel="noreferrer"
                href={
                  brand === "Gmail"
                    ? "https://mail.google.com/mail/#drafts"
                    : "https://outlook.office.com/mail/drafts"
                }
              >
                Open Drafts
              </a>
            </>
          ) : (
            <Link
              href="/settings/integrations"
              className="underline self-center"
            >
              Check mailbox setup
            </Link>
          )}
        </div>
        <input
          className={input + " w-full"}
          aria-label="Subject"
          disabled={busy}
          maxLength={120}
          placeholder="Subject for selected drafts"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        />
        {subject && !subjectSchema.safeParse(subject).success && (
          <p>Use a plain subject without a reply or forward prefix.</p>
        )}
        <p role="status">{notice}</p>
        {data && !data.rows.length && (
          <p>
            No eligible approved recipients. Review drafts and check exclusions.
          </p>
        )}
        <div className="max-h-[50vh] overflow-auto">
          {data?.rows.map((r) => {
            const key = r.id + r.version;
            return (
              <article className="space-y-2 border-t py-4" key={key}>
                <label className="flex items-center gap-2">
                  {box && (
                    <input
                      type="checkbox"
                      disabled={
                        busy ||
                        ["saved", "writing", "unconfirmed"].includes(
                          r.status ?? "",
                        ) ||
                        (!selected.includes(key) && selected.length >= 25)
                      }
                      checked={selected.includes(key)}
                      onChange={(e) =>
                        select(
                          e.target.checked
                            ? [...selected, key]
                            : selected.filter((k) => k !== key),
                        )
                      }
                    />
                  )}
                  {r.email}
                </label>
                <p className="whitespace-pre-wrap">{r.body}</p>
                {r.claim && (
                  <aside className="rounded-md bg-muted p-2">
                    Proof · {r.claim}{" "}
                    {r.url && /^https?:\/\//.test(r.url) && (
                      <a
                        href={r.url}
                        target="_blank"
                        rel="noreferrer"
                        className="underline"
                      >
                        Source
                      </a>
                    )}
                  </aside>
                )}
                <Button
                  variant="outline"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(r.body);
                      setNotice("Email copied.");
                    } catch {
                      setNotice("Select the text and copy it manually.");
                    }
                  }}
                >
                  Copy email
                </Button>
                {box && (
                  <p role="status">
                    {r.status === "saved"
                      ? "Saved to " + brand + " Drafts"
                      : (labels[r.status ?? ""] ?? messages[r.id])}
                  </p>
                )}
              </article>
            );
          })}
        </div>
        {box && (
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={
                busy ||
                !chosen.length ||
                !subjectSchema.safeParse(subject).success
              }
              onClick={save}
            >
              Confirm {chosen.length} {brand} draft
              {chosen.length === 1 ? "" : "s"}
            </Button>
            <Button variant="outline" onClick={() => check((n) => n + 1)}>
              Check progress
            </Button>
          </div>
        )}
      </section>
      <section className="rounded-xl border p-4">
        <h2 className="font-semibold">Integrations</h2>
        {advanced
          ? "Smartlead and Instantly · Import the approved CSV manually into an inactive list. Direct enrollment is disabled because a campaign could start sending. Third-party fees may apply."
          : "Use CSV or copy to move approved drafts to your own tools."}
      </section>
    </div>
  );
}
