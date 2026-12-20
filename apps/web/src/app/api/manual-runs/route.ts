import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  manualRunFromRow,
  manualRunReceiptSchema,
  manualRunRequestSchema,
  manualRunDeleteReceiptSchema,
  manualRunDeleteRequestSchema,
  sameManualRun,
} from "@/lib/schemas/manual-run";

function reply(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return reply({ message: "Request origin not allowed." }, 403);
  }
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return reply({ message: "Send your run as JSON." }, 415);
  }

  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return reply({ message: "Sign in before saving your run." }, 401);
    }

    let body: unknown;
    try { body = await request.json(); }
    catch { return reply({ message: "The request must contain valid JSON." }, 400); }

    const input = manualRunRequestSchema.safeParse(body);
    if (!input.success) {
      return reply({ message: "Check the duration, effort, and note." }, 422);
    }

    const { planId, sessionId, expectedRevision, actualMinutes, perceivedEffort, note } = input.data;
    const { data, error } = await supabase.rpc("save_manual_run", {
      p_plan_id: planId,
      p_session_id: sessionId,
      p_expected_revision: expectedRevision,
      p_actual_minutes: actualMinutes,
      p_perceived_effort: perceivedEffort,
      p_note: note,
    });

    if (error) {
      if (error.message.includes("AUTH_REQUIRED")) {
        return reply({ message: "Sign in before saving your run." }, 401);
      }
      if (error.message.includes("SESSION_NOT_FOUND")) {
        return reply({ message: "This rest day is unavailable." }, 404);
      }
      if (error.message.includes("SESSION_NOT_REST")) {
        return reply({ message: "You can add an extra run from a planned rest day." }, 422);
      }
      if (error.message.includes("FUTURE_RUN")) {
        return reply({ message: "You can add a run after the planned date has arrived." }, 422);
      }
      if (error.message.includes("LOG_CONFLICT") || error.message.includes("PLAN_CHANGED")) {
        return reply({ message: "The plan or run changed. Reload before editing again." }, 409);
      }
      if (error.message.includes("INVALID_RUN") || error.code === "23514") {
        return reply({ message: "Check your duration, effort, and note." }, 422);
      }
      return reply({ message: "We couldn’t confirm the save. Your answers are still here; try again." }, 503);
    }

    let run;
    try { run = manualRunFromRow(data); }
    catch { return reply({ message: "We couldn’t verify the save. Reload to check your run." }, 502); }
    if (!sameManualRun(run, input.data)) {
      return reply({ message: "We couldn’t verify the save. Reload to check your run." }, 502);
    }

    try {
      revalidatePath("/plan");
      revalidatePath("/");
    } catch { /* The pages also fetch account data at request time. */ }

    const receipt = manualRunReceiptSchema.parse({ status: "saved", run });
    return reply(receipt);
  } catch {
    return reply({ message: "We couldn’t confirm the save. Your answers are still here; try again." }, 503);
  }
}


export async function DELETE(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return reply({ message: "Request origin not allowed." }, 403);
  }
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return reply({ message: "Send the run reference as JSON." }, 415);
  }

  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return reply({ message: "Sign in before deleting your run." }, 401);
    }

    let body: unknown;
    try { body = await request.json(); }
    catch { return reply({ message: "The request must contain valid JSON." }, 400); }

    const input = manualRunDeleteRequestSchema.safeParse(body);
    if (!input.success) {
      return reply({ message: "Reload the week and try deleting the extra run again." }, 422);
    }

    const { planId, sessionId, expectedRevision } = input.data;
    const { data, error } = await supabase.rpc("delete_manual_run", {
      p_plan_id: planId,
      p_session_id: sessionId,
      p_expected_revision: expectedRevision,
    });

    if (error) {
      if (error.message.includes("AUTH_REQUIRED")) {
        return reply({ message: "Sign in before deleting your run." }, 401);
      }
      if (error.message.includes("RUN_NOT_FOUND")) {
        return reply({ message: "This extra run has already been deleted. Reload your week." }, 404);
      }
      if (error.message.includes("LOG_CONFLICT")) {
        return reply({ message: "This extra run changed. Reload before deleting it." }, 409);
      }
      if (error.message.includes("INVALID_DELETE")) {
        return reply({ message: "Reload the week and try again." }, 422);
      }
      return reply({ message: "We couldn’t confirm the deletion. Your run is still shown here; try again." }, 503);
    }

    const receipt = manualRunDeleteReceiptSchema.safeParse({
      status: "deleted", id: data, planId, sessionId,
    });
    if (!receipt.success) {
      return reply({ message: "We couldn’t verify the deletion. Reload to check your run." }, 502);
    }

    try {
      revalidatePath("/plan");
      revalidatePath("/");
    } catch { /* The pages also fetch account data at request time. */ }

    return reply(receipt.data);
  } catch {
    return reply({ message: "We couldn’t confirm the deletion. Check your connection and try again." }, 503);
  }
}
