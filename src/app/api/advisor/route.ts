import { NextResponse } from "next/server";
import { checkAuth } from "@/actions/auth";
import {
  buildAdvisorSystemInstruction,
  type FinancialSnapshot,
} from "@/lib/advisor-context";
import {
  PRIMARY_ADVISOR_MODEL,
  withModelFallback,
} from "@/lib/gemini-advisor";

export async function GET() {
  const isAuthenticated = await checkAuth();
  if (!isAuthenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({
    configured: Boolean(process.env.GEMINI_API_KEY),
    model: PRIMARY_ADVISOR_MODEL,
  });
}

interface AdvisorRequestBody {
  message?: string;
  previousInteractionId?: string | null;
  snapshot?: FinancialSnapshot;
}

export async function POST(request: Request) {
  const isAuthenticated = await checkAuth();
  if (!isAuthenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY is not configured. Add GEMINI_API_KEY to your .env.local file and restart the dev server.",
        code: "MISSING_API_KEY",
      },
      { status: 503 }
    );
  }

  let body: AdvisorRequestBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const message = body.message?.trim();
  if (!message) {
    return NextResponse.json({ error: "Message is required" }, { status: 400 });
  }

  const systemInstruction = buildAdvisorSystemInstruction(body.snapshot);

  try {
    const { result: stream, model: usedModel } = await withModelFallback(
      apiKey,
      (ai, model) =>
        ai.interactions.create({
          model,
          input: message,
          system_instruction: systemInstruction,
          previous_interaction_id: body.previousInteractionId || undefined,
          stream: true,
        })
    );

    const encoder = new TextEncoder();

    const readable = new ReadableStream({
      async start(controller) {
        const sendEvent = (payload: Record<string, unknown>) => {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)
          );
        };

        sendEvent({ type: "meta", model: usedModel });

        try {
          for await (const event of stream) {
            if (event.event_type === "interaction.created") {
              if (event.interaction?.id) {
                sendEvent({
                  type: "meta",
                  interactionId: event.interaction.id,
                  model: usedModel,
                });
              }
            } else if (event.event_type === "step.delta") {
              if (event.delta?.type === "text" && event.delta.text) {
                sendEvent({
                  type: "delta",
                  text: event.delta.text,
                });
              }
            } else if (event.event_type === "interaction.completed") {
              sendEvent({
                type: "done",
                interactionId: event.interaction?.id,
                model: usedModel,
                usage: event.interaction?.usage ?? null,
              });
            }
          }
        } catch (err) {
          const errorMessage =
            err instanceof Error ? err.message : "Streaming interrupted";
          sendEvent({ type: "error", message: errorMessage });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : "Failed to call Gemini API";
    console.error("Gemini advisor error:", err);
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
