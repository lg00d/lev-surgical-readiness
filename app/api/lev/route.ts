import { getD1 } from "../../../db";
import { evaluateCasePreflight, requirementLabelForEquipment, type PreflightCase, type PreflightEquipment } from "../../../lib/preflight";

export const dynamic = "force-dynamic";

type RequestUser = { email: string; name: string; isGuest: boolean };

const defaultRequirements = [
  ["Robot system self-test", "System diagnostics and emergency stop verified", "Biomed"],
  ["Vision cart connected", "Signal, insufflation, and backup display verified", "OR Tech"],
  ["Instrument set counted", "Required robotic instruments present and logged", "Circulator"],
  ["Sterile drape kit", "Lot and expiration date verified", "Circulator"],
  ["Energy device available", "Vessel sealer connected and tested", "Device Rep"],
  ["Surgeon preference card", "Current procedure preference card reviewed", "Charge RN"],
] as const;

function getUser(request: Request): RequestUser | null {
  const email = request.headers.get("oai-authenticated-user-email");
  const encodedName = request.headers.get("oai-authenticated-user-full-name");
  const encoding = request.headers.get("oai-authenticated-user-full-name-encoding");
  if (email) {
    let name = email.split("@")[0];
    if (encodedName && encoding === "percent-encoded-utf-8") {
      try { name = decodeURIComponent(encodedName); } catch { /* use email fallback */ }
    }
    return { email, name, isGuest: false };
  }
  return { email: "portfolio.viewer@lev.demo", name: "Portfolio Visitor", isGuest: true };
}

function roleLabel(role: string) {
  return ({ charge_rn: "Charge RN", admin: "Administrator", device_rep: "Device representative" } as Record<string, string>)[role] ?? "Clinical operations";
}

async function ensureDatabase() {
  const d1 = getD1();
  await d1.batch([
    d1.prepare(`CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, full_name TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'charge_rn', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`),
    d1.prepare(`CREATE TABLE IF NOT EXISTS cases (id TEXT PRIMARY KEY, case_number TEXT NOT NULL UNIQUE, procedure TEXT NOT NULL, room TEXT NOT NULL, facility TEXT NOT NULL, scheduled_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'preparation', surgeon TEXT NOT NULL, robotic_system TEXT NOT NULL, estimated_minutes INTEGER NOT NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`),
    d1.prepare(`CREATE TABLE IF NOT EXISTS case_requirements (id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE, label TEXT NOT NULL, detail TEXT NOT NULL, owner_role TEXT NOT NULL, complete INTEGER NOT NULL DEFAULT 0, sort_order INTEGER NOT NULL, verified_by TEXT, verified_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`),
    d1.prepare(`CREATE TABLE IF NOT EXISTS equipment (id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, model TEXT NOT NULL, serial_number TEXT NOT NULL UNIQUE, status TEXT NOT NULL, location TEXT NOT NULL, last_service_at TEXT NOT NULL, next_service_at TEXT NOT NULL, assigned_case_id TEXT REFERENCES cases(id) ON DELETE SET NULL, recall_status TEXT NOT NULL DEFAULT 'clear', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`),
    d1.prepare(`CREATE TABLE IF NOT EXISTS case_team_members (id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE, initials TEXT NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL, color TEXT NOT NULL DEFAULT 'green', online INTEGER NOT NULL DEFAULT 0)`),
    d1.prepare(`CREATE TABLE IF NOT EXISTS activity (id TEXT PRIMARY KEY, case_id TEXT REFERENCES cases(id) ON DELETE CASCADE, actor_email TEXT NOT NULL, actor_name TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`),
    d1.prepare(`CREATE INDEX IF NOT EXISTS cases_scheduled_at_idx ON cases (scheduled_at)`),
    d1.prepare(`CREATE INDEX IF NOT EXISTS requirements_case_id_idx ON case_requirements (case_id)`),
    d1.prepare(`CREATE INDEX IF NOT EXISTS equipment_status_idx ON equipment (status)`),
    d1.prepare(`CREATE INDEX IF NOT EXISTS team_case_id_idx ON case_team_members (case_id)`),
    d1.prepare(`CREATE INDEX IF NOT EXISTS activity_created_at_idx ON activity (created_at)`),
  ]);

  const existing = await d1.prepare("SELECT COUNT(*) AS count FROM cases").first<{ count: number }>();
  if ((existing?.count ?? 0) > 0) return;

  await d1.batch([
    d1.prepare("INSERT INTO cases (id, case_number, procedure, room, facility, scheduled_at, status, surgeon, robotic_system, estimated_minutes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind("case-2481", "RBT-2481", "Robotic-assisted prostatectomy", "OR 7", "East Surgical Pavilion", "2026-08-13T09:30:00", "preparation", "Dr. Maya Chen", "Da Vinci Xi · 04", 225, "alex.morgan@lev.demo"),
    d1.prepare("INSERT INTO cases (id, case_number, procedure, room, facility, scheduled_at, status, surgeon, robotic_system, estimated_minutes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind("case-2482", "RBT-2482", "Robotic partial nephrectomy", "OR 5", "East Surgical Pavilion", "2026-08-13T13:45:00", "scheduled", "Dr. Noah Williams", "Da Vinci Xi · 02", 180, "alex.morgan@lev.demo"),
    d1.prepare("INSERT INTO cases (id, case_number, procedure, room, facility, scheduled_at, status, surgeon, robotic_system, estimated_minutes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind("case-2483", "RBT-2483", "Robotic hysterectomy", "OR 3", "North Women’s Center", "2026-08-14T08:15:00", "scheduled", "Dr. Leila Brooks", "Da Vinci Xi · 01", 150, "alex.morgan@lev.demo"),
    d1.prepare("INSERT INTO equipment (id, name, category, model, serial_number, status, location, last_service_at, next_service_at, assigned_case_id, recall_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind("eq-robot-04", "Robotic surgical system", "Robotics", "Da Vinci Xi", "DVXI-04-8821", "ready", "OR 7", "2026-07-18", "2026-10-18", "case-2481", "clear"),
    d1.prepare("INSERT INTO equipment (id, name, category, model, serial_number, status, location, last_service_at, next_service_at, assigned_case_id, recall_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind("eq-vision-07", "Vision cart", "Imaging", "Vision Core V3", "VC3-07-1149", "ready", "OR 7", "2026-06-22", "2026-09-22", "case-2481", "clear"),
    d1.prepare("INSERT INTO equipment (id, name, category, model, serial_number, status, location, last_service_at, next_service_at, assigned_case_id, recall_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind("eq-sealer-12", "Vessel sealer", "Energy", "SynchroSeal", "SS-12-0914", "verification", "Core storage", "2026-07-30", "2026-10-30", "case-2481", "clear"),
    d1.prepare("INSERT INTO equipment (id, name, category, model, serial_number, status, location, last_service_at, next_service_at, assigned_case_id, recall_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind("eq-robot-02", "Robotic surgical system", "Robotics", "Da Vinci Xi", "DVXI-02-7740", "ready", "OR 5", "2026-08-01", "2026-11-01", "case-2482", "clear"),
    d1.prepare("INSERT INTO equipment (id, name, category, model, serial_number, status, location, last_service_at, next_service_at, assigned_case_id, recall_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind("eq-scope-08", "30° endoscope", "Imaging", "Xi 8mm", "ENDO-08-6210", "service_due", "Biomed", "2026-05-12", "2026-08-12", null, "clear"),
  ]);

  const requirementStatements = ["case-2481", "case-2482", "case-2483"].flatMap((caseId, caseIndex) =>
    defaultRequirements.map(([label, detail, owner], index) => d1.prepare("INSERT INTO case_requirements (id, case_id, label, detail, owner_role, complete, sort_order, verified_by, verified_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(
      `req-${caseIndex}-${index}`, caseId, label, detail, owner, caseIndex === 0 && index < 4 ? 1 : 0, index,
      caseIndex === 0 && index < 4 ? "alex.morgan@lev.demo" : null,
      caseIndex === 0 && index < 4 ? "2026-08-12T12:00:00" : null,
    )),
  );
  await d1.batch(requirementStatements);
  await d1.batch([
    d1.prepare("INSERT INTO case_team_members (id, case_id, initials, name, role, color, online) VALUES (?, ?, ?, ?, ?, ?, ?)").bind("team-1", "case-2481", "MC", "Dr. Maya Chen", "Lead surgeon", "blue", 1),
    d1.prepare("INSERT INTO case_team_members (id, case_id, initials, name, role, color, online) VALUES (?, ?, ?, ?, ?, ?, ?)").bind("team-2", "case-2481", "AM", "Alex Morgan", "Charge RN", "green", 1),
    d1.prepare("INSERT INTO case_team_members (id, case_id, initials, name, role, color, online) VALUES (?, ?, ?, ?, ?, ?, ?)").bind("team-3", "case-2481", "JL", "Jordan Lee", "Device representative", "gold", 1),
    d1.prepare("INSERT INTO case_team_members (id, case_id, initials, name, role, color, online) VALUES (?, ?, ?, ?, ?, ?, ?)").bind("team-4", "case-2481", "SP", "Sam Patel", "OR technician", "purple", 0),
    d1.prepare("INSERT INTO activity (id, case_id, actor_email, actor_name, action, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind("act-1", "case-2481", "alex.morgan@lev.demo", "Alex Morgan", "verified", "Instrument count verified", "2026-08-12T15:52:00"),
    d1.prepare("INSERT INTO activity (id, case_id, actor_email, actor_name, action, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind("act-2", "case-2481", "sam.patel@lev.demo", "Sam Patel", "tested", "Robot system self-test completed", "2026-08-12T15:39:00"),
    d1.prepare("INSERT INTO activity (id, case_id, actor_email, actor_name, action, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind("act-3", "case-2481", "jordan.lee@lev.demo", "Jordan Lee", "joined", "Joined the surgical case", "2026-08-12T15:25:00"),
  ]);
}

async function upsertUser(user: RequestUser) {
  const d1 = getD1();
  const id = `user-${user.email.toLowerCase()}`;
  // Public visitors and newly seen signed-in users start read-only. Elevated
  // clinical roles must be assigned deliberately in the database.
  const role = "viewer";
  await d1.prepare("INSERT INTO users (id, email, full_name, role) VALUES (?, ?, ?, ?) ON CONFLICT(email) DO UPDATE SET full_name = excluded.full_name, updated_at = CURRENT_TIMESTAMP").bind(id, user.email.toLowerCase(), user.name, role).run();
  return d1.prepare("SELECT id, email, full_name AS fullName, role FROM users WHERE email = ?").bind(user.email.toLowerCase()).first<{ id: string; email: string; fullName: string; role: string }>();
}

async function appData(user: RequestUser) {
  const d1 = getD1();
  const profile = await upsertUser(user);
  const [caseRows, requirementRows, equipmentRows, teamRows, activityRows] = await Promise.all([
    d1.prepare("SELECT id, case_number AS caseNumber, procedure, room, facility, scheduled_at AS scheduledAt, status, surgeon, robotic_system AS roboticSystem, estimated_minutes AS estimatedMinutes, created_by AS createdBy FROM cases ORDER BY scheduled_at").all(),
    d1.prepare("SELECT id, case_id AS caseId, label, detail, owner_role AS ownerRole, complete, sort_order AS sortOrder, verified_by AS verifiedBy, verified_at AS verifiedAt FROM case_requirements ORDER BY sort_order").all(),
    d1.prepare("SELECT id, name, category, model, serial_number AS serialNumber, status, location, last_service_at AS lastServiceAt, next_service_at AS nextServiceAt, assigned_case_id AS assignedCaseId, recall_status AS recallStatus FROM equipment ORDER BY category, name").all(),
    d1.prepare("SELECT id, case_id AS caseId, initials, name, role, color, online FROM case_team_members ORDER BY id").all(),
    d1.prepare("SELECT id, case_id AS caseId, actor_name AS actorName, action, detail, created_at AS createdAt FROM activity ORDER BY created_at DESC LIMIT 30").all(),
  ]);
  const requirements = requirementRows.results as Array<Record<string, unknown>>;
  const team = teamRows.results as Array<Record<string, unknown>>;
  const equipment = equipmentRows.results as Array<Record<string, unknown>>;
  const caseRecords = (caseRows.results as Array<Record<string, unknown>>).map((item) => ({
    ...item,
    id: String(item.id),
    requirements: requirements.filter((entry) => entry.caseId === item.id).map((entry) => ({ ...entry, complete: Boolean(entry.complete) })),
    team: team.filter((entry) => entry.caseId === item.id).map((entry) => ({ ...entry, online: Boolean(entry.online) })),
  }));
  const cases = caseRecords.map((item) => ({
    ...item,
    preflight: evaluateCasePreflight(item as unknown as PreflightCase, equipment as unknown as PreflightEquipment[]),
  }));
  const canEdit = Boolean(profile && ["charge_rn", "admin", "device_rep"].includes(profile.role) && !user.isGuest);
  return { user: { ...profile, roleLabel: user.isGuest ? "Portfolio viewer" : roleLabel(profile?.role ?? "charge_rn"), canEdit }, cases, equipment, activity: activityRows.results };
}

function unauthorized() { return Response.json({ error: "Sign in is required." }, { status: 401 }); }
function forbidden() { return Response.json({ error: "Your role does not allow that action." }, { status: 403 }); }

export async function GET(request: Request) {
  const user = getUser(request);
  if (!user) return unauthorized();
  try {
    await ensureDatabase();
    return Response.json(await appData(user));
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Database unavailable" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = getUser(request);
  if (!user) return unauthorized();
  try {
    await ensureDatabase();
    const profile = await upsertUser(user);
    if (!profile || !["charge_rn", "admin"].includes(profile.role)) return forbidden();
    const body = await request.json() as Record<string, unknown>;
    if (body.action !== "create_case") return Response.json({ error: "Unknown action" }, { status: 400 });
    const required = ["procedure", "room", "scheduledAt", "surgeon", "roboticSystem"];
    if (required.some((key) => typeof body[key] !== "string" || !(body[key] as string).trim())) return Response.json({ error: "Complete every required case field." }, { status: 400 });
    const d1 = getD1();
    const count = await d1.prepare("SELECT COUNT(*) AS count FROM cases").first<{ count: number }>();
    const id = `case-${crypto.randomUUID()}`;
    const caseNumber = `RBT-${2481 + (count?.count ?? 0)}`;
    const statements = [
      d1.prepare("INSERT INTO cases (id, case_number, procedure, room, facility, scheduled_at, status, surgeon, robotic_system, estimated_minutes, created_by) VALUES (?, ?, ?, ?, ?, ?, 'scheduled', ?, ?, ?, ?)").bind(id, caseNumber, body.procedure, body.room, body.facility || "East Surgical Pavilion", body.scheduledAt, body.surgeon, body.roboticSystem, Number(body.estimatedMinutes) || 180, user.email),
      ...defaultRequirements.map(([label, detail, owner], index) => d1.prepare("INSERT INTO case_requirements (id, case_id, label, detail, owner_role, complete, sort_order) VALUES (?, ?, ?, ?, ?, 0, ?)").bind(`req-${crypto.randomUUID()}`, id, label, detail, owner, index)),
      d1.prepare("INSERT INTO activity (id, case_id, actor_email, actor_name, action, detail) VALUES (?, ?, ?, ?, 'created', ?)").bind(`act-${crypto.randomUUID()}`, id, user.email, user.name, `${caseNumber} created`),
    ];
    await d1.batch(statements);
    return Response.json(await appData(user), { status: 201 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Unable to create case" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const user = getUser(request);
  if (!user) return unauthorized();
  try {
    await ensureDatabase();
    const profile = await upsertUser(user);
    if (!profile) return forbidden();
    const body = await request.json() as Record<string, unknown>;
    const d1 = getD1();
    if (body.action === "toggle_requirement") {
      const requirement = await d1.prepare("SELECT id, case_id AS caseId, label, owner_role AS ownerRole, complete FROM case_requirements WHERE id = ?").bind(body.id).first<{ id: string; caseId: string; label: string; ownerRole: string; complete: number }>();
      if (!requirement) return Response.json({ error: "Requirement not found" }, { status: 404 });
      const mayEdit = ["charge_rn", "admin"].includes(profile.role) || (profile.role === "device_rep" && requirement.ownerRole === "Device Rep");
      if (!mayEdit) return forbidden();
      const complete = requirement.complete ? 0 : 1;
      await d1.batch([
        d1.prepare("UPDATE case_requirements SET complete = ?, verified_by = ?, verified_at = CASE WHEN ? = 1 THEN CURRENT_TIMESTAMP ELSE NULL END WHERE id = ?").bind(complete, complete ? user.email : null, complete, requirement.id),
        d1.prepare("INSERT INTO activity (id, case_id, actor_email, actor_name, action, detail) VALUES (?, ?, ?, ?, ?, ?)").bind(`act-${crypto.randomUUID()}`, requirement.caseId, user.email, user.name, complete ? "verified" : "reopened", `${requirement.label} ${complete ? "verified" : "reopened"}`),
      ]);
    } else if (body.action === "update_equipment") {
      if (!["charge_rn", "admin", "device_rep"].includes(profile.role)) return forbidden();
      const allowed = ["ready", "verification", "service_due", "out_of_service"];
      if (!allowed.includes(String(body.status))) return Response.json({ error: "Invalid equipment status" }, { status: 400 });
      const asset = await d1.prepare("SELECT id, name, category, assigned_case_id AS assignedCaseId FROM equipment WHERE id = ?").bind(body.id).first<{ id: string; name: string; category: string; assignedCaseId: string | null }>();
      if (!asset) return Response.json({ error: "Equipment not found" }, { status: 404 });
      const nextStatus = String(body.status);
      const statements = [
        d1.prepare("UPDATE equipment SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").bind(nextStatus, asset.id),
        d1.prepare("INSERT INTO activity (id, case_id, actor_email, actor_name, action, detail) VALUES (?, ?, ?, ?, 'equipment', ?)").bind(`act-${crypto.randomUUID()}`, asset.assignedCaseId, user.email, user.name, `${asset.name} changed to ${nextStatus.replaceAll("_", " ")}`),
      ];
      const invalidatedLabel = nextStatus === "ready" ? null : requirementLabelForEquipment(asset.category);
      if (asset.assignedCaseId && invalidatedLabel) {
        statements.push(
          d1.prepare("UPDATE case_requirements SET complete = 0, verified_by = NULL, verified_at = NULL WHERE case_id = ? AND label = ?").bind(asset.assignedCaseId, invalidatedLabel),
          d1.prepare("UPDATE cases SET status = CASE WHEN status = 'ready' THEN 'preparation' ELSE status END, updated_at = CURRENT_TIMESTAMP WHERE id = ?").bind(asset.assignedCaseId),
          d1.prepare("INSERT INTO activity (id, case_id, actor_email, actor_name, action, detail) VALUES (?, ?, ?, ?, 'change_impact', ?)").bind(`act-${crypto.randomUUID()}`, asset.assignedCaseId, user.email, user.name, `${invalidatedLabel} automatically reopened after ${asset.name} changed status`),
        );
      }
      await d1.batch(statements);
    } else if (body.action === "update_case_status") {
      if (!["charge_rn", "admin"].includes(profile.role)) return forbidden();
      const allowed = ["scheduled", "preparation", "ready", "completed"];
      if (!allowed.includes(String(body.status))) return Response.json({ error: "Invalid case status" }, { status: 400 });
      if (body.status === "ready") {
        const snapshot = await appData(user);
        const target = snapshot.cases.find((item) => item.id === body.id);
        if (!target) return Response.json({ error: "Case not found" }, { status: 404 });
        if (target.preflight.hardStops > 0) {
          return Response.json({ error: `Room release blocked: ${target.preflight.hardStops} hard stop${target.preflight.hardStops === 1 ? "" : "s"} remain.` }, { status: 409 });
        }
      }
      await d1.prepare("UPDATE cases SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").bind(body.status, body.id).run();
      await d1.prepare("INSERT INTO activity (id, case_id, actor_email, actor_name, action, detail) VALUES (?, ?, ?, ?, 'status', ?)").bind(`act-${crypto.randomUUID()}`, body.id, user.email, user.name, `Case moved to ${body.status}`).run();
    } else {
      return Response.json({ error: "Unknown action" }, { status: 400 });
    }
    return Response.json(await appData(user));
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Unable to save changes" }, { status: 500 });
  }
}
