import { getD1 } from "../../../db";
import {
  blockerOptions,
  experienceRanges,
  featureOptions,
  researchRoles,
  testerInterestOptions,
  toolOptions,
  workSettings,
} from "../../../lib/research";

export const dynamic = "force-dynamic";

function isAllowed<T extends readonly string[]>(value: unknown, allowed: T): value is T[number] {
  return typeof value === "string" && allowed.includes(value as T[number]);
}

function selections<T extends readonly string[]>(value: unknown, allowed: T, maximum: number) {
  if (!Array.isArray(value) || value.length > maximum) return null;
  const unique = [...new Set(value)];
  return unique.every((item) => isAllowed(item, allowed)) ? unique as T[number][] : null;
}

function cleanOptionalText(value: unknown, maximum: number) {
  if (typeof value !== "string") return null;
  const cleaned = value.trim();
  return cleaned ? cleaned.slice(0, maximum) : null;
}

function validEmail(value: string | null) {
  return value === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

async function ensureResearchDatabase() {
  const d1 = getD1();
  await d1.batch([
    d1.prepare(`CREATE TABLE IF NOT EXISTS research_responses (id TEXT PRIMARY KEY, role TEXT NOT NULL, experience_range TEXT NOT NULL, work_setting TEXT NOT NULL, readiness_confidence INTEGER NOT NULL, blockers TEXT NOT NULL, current_tools TEXT NOT NULL, valuable_features TEXT NOT NULL, workflow_friction TEXT, tester_interest TEXT NOT NULL, contact_email TEXT, consent INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`),
    d1.prepare(`CREATE INDEX IF NOT EXISTS research_responses_interest_idx ON research_responses (tester_interest)`),
    d1.prepare(`CREATE INDEX IF NOT EXISTS research_responses_created_at_idx ON research_responses (created_at)`),
  ]);
}

export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.includes("application/json")) {
      return Response.json({ error: "Submit the survey as JSON." }, { status: 415 });
    }
    const contentLength = Number(request.headers.get("content-length") ?? 0);
    if (Number.isFinite(contentLength) && contentLength > 20_000) {
      return Response.json({ error: "The survey response is too large." }, { status: 413 });
    }

    const body = await request.json() as Record<string, unknown>;
    // The hidden field gives simple bots a successful-looking response without
    // polluting product research data or collecting additional visitor data.
    if (typeof body.website === "string" && body.website.trim()) {
      return Response.json({ ok: true }, { status: 201 });
    }

    const blockers = selections(body.blockers, blockerOptions, 3);
    const currentTools = selections(body.currentTools, toolOptions, 8);
    const valuableFeatures = selections(body.valuableFeatures, featureOptions, 3);
    const confidence = Number(body.readinessConfidence);
    const requestedEmail = cleanOptionalText(body.contactEmail, 180)?.toLowerCase() ?? null;
    const contactEmail = body.testerInterest === "yes" || body.testerInterest === "maybe" ? requestedEmail : null;

    if (!isAllowed(body.role, researchRoles) || !isAllowed(body.experienceRange, experienceRanges) || !isAllowed(body.workSetting, workSettings)) {
      return Response.json({ error: "Select a role, experience range, and work setting." }, { status: 400 });
    }
    if (!Number.isInteger(confidence) || confidence < 1 || confidence > 5 || !blockers?.length || !currentTools) {
      return Response.json({ error: "Select at least one blocker and a confidence rating." }, { status: 400 });
    }
    if (!valuableFeatures?.length || !isAllowed(body.testerInterest, testerInterestOptions)) {
      return Response.json({ error: "Select at least one feature and a testing preference." }, { status: 400 });
    }
    if ((body.testerInterest === "yes" || body.testerInterest === "maybe") && !contactEmail) {
      return Response.json({ error: "Add an email so LEV can send a testing invitation." }, { status: 400 });
    }
    if (!validEmail(contactEmail)) return Response.json({ error: "Enter a valid email address." }, { status: 400 });
    if (body.consent !== true) return Response.json({ error: "Consent is required to save this response." }, { status: 400 });

    await ensureResearchDatabase();
    const d1 = getD1();
    await d1.prepare(`INSERT INTO research_responses (id, role, experience_range, work_setting, readiness_confidence, blockers, current_tools, valuable_features, workflow_friction, tester_interest, contact_email, consent) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`).bind(
      `research-${crypto.randomUUID()}`,
      body.role,
      body.experienceRange,
      body.workSetting,
      confidence,
      JSON.stringify(blockers),
      JSON.stringify(currentTools),
      JSON.stringify(valuableFeatures),
      cleanOptionalText(body.workflowFriction, 800),
      body.testerInterest,
      contactEmail,
    ).run();

    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error("LEV research response failed", error);
    return Response.json({ error: "Unable to save the response right now. Please try again." }, { status: 500 });
  }
}
