import { NextResponse } from "next/server";
import { checkAuth } from "@/actions/auth";
import {
  buildAdvisorSystemInstruction,
  type FinancialSnapshot,
  type HealthAuditResult,
} from "@/lib/advisor-context";
import { withModelFallback } from "@/lib/gemini-advisor";

const AUDIT_SCHEMA = {
  type: "object",
  properties: {
    healthScore: {
      type: "number",
      description:
        "Overall financial health score from 0 to 100 based on savings rate, debt load, passive income coverage, and diversification.",
    },
    grade: {
      type: "string",
      enum: ["Excellent", "Good", "Fair", "Needs Attention"],
      description: "Qualitative rating matching the healthScore.",
    },
    headline: {
      type: "string",
      description: "One crisp executive sentence summarizing the financial position.",
    },
    strengths: {
      type: "array",
      items: { type: "string" },
      description: "2 to 3 specific, data-backed financial strengths.",
    },
    risks: {
      type: "array",
      items: { type: "string" },
      description: "2 to 3 specific, data-backed risks, vulnerabilities, or blind spots.",
    },
    recommendations: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short action title." },
          impact: { type: "string", enum: ["High", "Medium", "Low"] },
          category: {
            type: "string",
            description: "Domain such as Cash Flow, Debt, Investments, Tax, or Wealth.",
          },
          detail: {
            type: "string",
            description: "Concrete 1-2 sentence recommendation referencing the user's numbers.",
          },
        },
        required: ["title", "impact", "category", "detail"],
      },
      description: "3 prioritized, actionable recommendations.",
    },
  },
  required: [
    "healthScore",
    "grade",
    "headline",
    "strengths",
    "risks",
    "recommendations",
  ],
};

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

  let snapshot: FinancialSnapshot | undefined;
  try {
    const body = await request.json();
    snapshot = body.snapshot;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!snapshot) {
    return NextResponse.json(
      { error: "Financial snapshot is required" },
      { status: 400 }
    );
  }

  try {
    const { result: interaction, model: usedModel } = await withModelFallback(
      apiKey,
      (ai, model) =>
        ai.interactions.create({
          model,
          system_instruction: buildAdvisorSystemInstruction(snapshot),
          input: `Perform a concise, data-driven executive financial health audit for ${snapshot.scope.user} in FY ${snapshot.scope.financialYear}. Ground every point in the actual numbers from the live snapshot. Return valid JSON matching the requested schema.`,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: AUDIT_SCHEMA,
          },
          store: false,
        })
    );

    const rawText = interaction.output_text;
    if (!rawText) {
      return NextResponse.json(
        { error: "Gemini returned an empty audit response." },
        { status: 502 }
      );
    }

    const audit = JSON.parse(rawText) as HealthAuditResult;
    return NextResponse.json({ audit, model: usedModel });
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : "Failed to generate financial audit";
    console.error("Gemini audit error:", err);
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
