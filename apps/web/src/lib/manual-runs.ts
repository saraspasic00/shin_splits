import "server-only";

import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { manualRunFromRow, type SavedManualRun } from "@/lib/schemas/manual-run";
import { offsetDate } from "./week-calendar";

type Result =
  | { ok: true; runs: SavedManualRun[] }
  | { ok: false; message: string };

export async function getManualRunsForPlan(
  planId: string,
  weekStart: string,
): Promise<Result> {
  await connection();
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return { ok: false, message: "Sign in to see your additional runs." };
    }

    const { data, error } = await supabase.from("manual_runs")
      .select("id,plan_id,session_id,completed_on,actual_minutes,perceived_effort,note,revision,updated_at")
      .eq("user_id", user.id)
      .eq("plan_id", planId)
      .gte("completed_on", weekStart)
      .lte("completed_on", offsetDate(weekStart, 6))
      .order("completed_on");

    if (error || !data) {
      return { ok: false, message: "Your additional runs couldn’t load. Please try again." };
    }
    const rows: unknown[] = data;
    return { ok: true, runs: rows.map(manualRunFromRow) };
  } catch {
    return { ok: false, message: "Your additional runs couldn’t load. Please try again." };
  }
}
