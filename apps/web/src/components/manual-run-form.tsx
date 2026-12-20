"use client";

import { useRef, useState, type SubmitEvent } from "react";
import {
  manualRunReceiptSchema,
  manualRunRequestSchema,
  sameManualRun,
  type SavedManualRun,
} from "@/lib/schemas/manual-run";
import { formatRunDate } from "@/lib/run-log-dates";
import { weekHref, mondayOf } from "@/lib/week-calendar";
import styles from "./run-log.module.css";

type Props = {
  planId: string;
  sessionId: string;
  date: string;
  today: string;
  initialRun: SavedManualRun | null;
};

export default function ManualRunForm({ planId, sessionId, date, today, initialRun }: Props) {
  const [saved, setSaved] = useState(initialRun);
  const [editing, setEditing] = useState(false);
  const [minutes, setMinutes] = useState(String(initialRun?.actualMinutes ?? ""));
  const [effort, setEffort] = useState(String(initialRun?.perceivedEffort ?? ""));
  const [note, setNote] = useState(initialRun?.note ?? "");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const dateIsFuture = date > today;

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;

    const input = manualRunRequestSchema.safeParse({
      planId,
      sessionId,
      expectedRevision: saved?.revision ?? 0,
      actualMinutes: minutes.trim() === "" ? null : Number(minutes),
      perceivedEffort: effort === "" ? null : Number(effort),
      note,
    });
    if (!input.success) {
      setError("Enter a duration in whole minutes. Effort must be between 1 and 10.");
      return;
    }

    inFlight.current = true;
    setPending(true);
    setError(null);
    setMessage("");

    try {
      const response = await fetch("/api/manual-runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input.data),
        signal: AbortSignal.timeout(10000),
      });
      const body: unknown = await response.json();
      if (!response.ok) {
        const serverMessage = typeof body === "object" && body !== null
          && "message" in body && typeof body.message === "string" ? body.message : null;
        setError(serverMessage ?? "We couldn’t confirm the save. Your answers are still here.");
        return;
      }

      const receipt = manualRunReceiptSchema.safeParse(body);
      if (!receipt.success || !sameManualRun(receipt.data.run, input.data)) {
        setError("We couldn’t verify the save. Reload to check your run.");
        return;
      }

      setSaved(receipt.data.run);
      setMessage("Saved. Refreshing your week…");
      window.location.assign(weekHref(mondayOf(date)));
    } catch {
      setError("We couldn’t confirm the save. Check your connection and try again.");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <div className={styles.manualRun}>
      {saved ? (
        <dl className="workout-facts">
          <div><dt>Extra run</dt><dd>{saved.actualMinutes} minutes</dd></div>
          {saved.perceivedEffort !== null && (
            <div><dt>Felt like</dt><dd>{saved.perceivedEffort}/10</dd></div>
          )}
          {saved.note && <div><dt>Note</dt><dd>{saved.note}</dd></div>}
        </dl>
      ) : (
        <p className={styles.hint}>No run was planned, but you can still record one here.</p>
      )}

      {dateIsFuture ? (
        <p className={styles.hint}>You can add a run after {formatRunDate(date)}.</p>
      ) : (
        <>
          <button type="button" className={styles.manualRunToggle}
            onClick={() => { setEditing(value => !value); setError(null); }}>
            {editing ? "Cancel" : saved ? "Edit extra run" : "Add a run"}
          </button>
          {editing && (
            <form className={styles.form} onSubmit={handleSubmit} aria-busy={pending}>
              <fieldset disabled={pending} className={styles.fields}>
                <legend className={styles.srOnly}>Additional run details</legend>
                <label>
                  Actual minutes
                  <input type="number" value={minutes} min={1} max={1440} step={1} required
                    inputMode="numeric" onChange={event => setMinutes(event.target.value)} />
                </label>
                <label>
                  How hard did it feel? <span className={styles.optional}>(optional)</span>
                  <select value={effort} onChange={event => setEffort(event.target.value)}>
                    <option value="">Choose an effort</option>
                    {Array.from({ length: 10 }, (_, index) => index + 1).map(value => (
                      <option key={value} value={value}>
                        {value}{value === 1 ? " — very easy" : value === 10 ? " — maximum effort" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Anything to add? <span className={styles.optional}>(optional)</span>
                  <textarea rows={3} maxLength={1000} value={note}
                    onChange={event => setNote(event.target.value)} />
                </label>
              </fieldset>
              <div className={styles.actions}>
                <button type="submit" disabled={pending}>
                  {pending ? "Saving…" : saved ? "Update extra run" : "Save extra run"}
                </button>
              </div>
              {message && <p className={styles.status} role="status">{message}</p>}
              {error && <p className={styles.error} role="alert">{error}</p>}
            </form>
          )}
        </>
      )}
    </div>
  );
}
