"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { evaluateCasePreflight, requirementLabelForEquipment, type PreflightIssue, type PreflightSummary } from "../lib/preflight";

type Requirement = { id: string; caseId: string; label: string; detail: string; ownerRole: string; complete: boolean; verifiedBy: string | null; verifiedAt: string | null };
type TeamMember = { id: string; initials: string; name: string; role: string; color: string; online: boolean };
type SurgicalCase = { id: string; caseNumber: string; procedure: string; room: string; facility: string; scheduledAt: string; status: string; surgeon: string; roboticSystem: string; estimatedMinutes: number; requirements: Requirement[]; team: TeamMember[]; preflight?: PreflightSummary };
type Equipment = { id: string; name: string; category: string; model: string; serialNumber: string; status: string; location: string; lastServiceAt: string; nextServiceAt: string; assignedCaseId: string | null; recallStatus: string };
type Activity = { id: string; caseId: string | null; actorName: string; action: string; detail: string; createdAt: string };
type AppData = { user: { id: string; email: string; fullName: string; role: string; roleLabel: string; canEdit: boolean }; cases: SurgicalCase[]; equipment: Equipment[]; activity: Activity[] };

const navItems = [
  ["Overview", "⌂"], ["Preflight", "⚑"], ["Cases", "▣"], ["Equipment", "◇"], ["Insights", "↗"],
] as const;

const statusLabels: Record<string, string> = {
  scheduled: "Scheduled", preparation: "In preparation", ready: "Ready", completed: "Completed",
  verification: "Needs verification", service_due: "Service due", out_of_service: "Out of service",
};

const sandboxRequirements = [
  ["Robot system self-test", "System diagnostics and emergency stop verified", "Biomed"],
  ["Vision cart connected", "Signal, insufflation, and backup display verified", "OR Tech"],
  ["Instrument set counted", "Required robotic instruments present and logged", "Circulator"],
  ["Sterile drape kit", "Lot and expiration date verified", "Circulator"],
  ["Energy device available", "Vessel sealer connected and tested", "Device Rep"],
  ["Surgeon preference card", "Current procedure preference card reviewed", "Charge RN"],
] as const;

function initials(name: string) { return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase(); }
function preflight(item: SurgicalCase, equipment: Equipment[]) { return evaluateCasePreflight(item, equipment); }
function formatTime(value: string) { return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(new Date(value)); }
function formatDate(value: string) { return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value)); }
function formatDay(value: string) { return new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" }).format(new Date(value)); }
function relativeTime(value: string) {
  const minutes = Math.max(1, Math.round((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours} hr ago` : formatDate(value);
}

function Brand() {
  return <><a className="brand" href="#" aria-label="LEV home"><span className="brand-mark">L</span><span>LEV</span></a><p className="brand-expansion">Logistics · Equipment<br />Verification</p></>;
}

export default function Home() {
  const [data, setData] = useState<AppData | null>(null);
  const [activeView, setActiveView] = useState("Overview");
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [equipmentFilter, setEquipmentFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [showNewCase, setShowNewCase] = useState(false);
  const [sandboxChanged, setSandboxChanged] = useState(false);
  const [workOwner, setWorkOwner] = useState("All owners");

  useEffect(() => { void loadData(); }, []);

  async function loadData() {
    try {
      const response = await fetch("/api/lev", { cache: "no-store" });
      const payload = await response.json() as AppData & { error?: string };
      if (!response.ok) throw new Error(payload.error || "Unable to load LEV");
      setData(payload);
      setSandboxChanged(false);
      setSelectedCaseId((current) => current ?? payload.cases[0]?.id ?? null);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to load LEV"); }
    finally { setLoading(false); }
  }

  async function mutate(method: "POST" | "PATCH", body: Record<string, unknown>, pendingId: string, success: string) {
    setSaving(pendingId); setError("");
    if (data && !data.user.canEdit) {
      if (body.action === "update_case_status" && body.status === "ready") {
        const target = data.cases.find((item) => item.id === body.id);
        const summary = target ? preflight(target, data.equipment) : null;
        if (summary?.hardStops) {
          setError(`Room release blocked: ${summary.hardStops} hard stop${summary.hardStops === 1 ? "" : "s"} remain. Open Preflight to see the owners and next actions.`);
          setSaving(null);
          return false;
        }
      }
      applySandboxMutation(body);
      setSandboxChanged(true);
      setToast(`${success} · sandbox only`);
      window.setTimeout(() => setToast(""), 2400);
      setSaving(null);
      return true;
    }
    try {
      const response = await fetch("/api/lev", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const payload = await response.json() as AppData & { error?: string };
      if (!response.ok) throw new Error(payload.error || "Unable to save change");
      setData(payload); setToast(success); window.setTimeout(() => setToast(""), 2400);
      return true;
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to save change"); return false; }
    finally { setSaving(null); }
  }

  function applySandboxMutation(body: Record<string, unknown>) {
    const now = new Date().toISOString();
    setData((current) => {
      if (!current) return current;
      if (body.action === "toggle_requirement") {
        let detail = "Checklist updated";
        let caseId: string | null = null;
        const cases = current.cases.map((item) => ({
          ...item,
          requirements: item.requirements.map((requirement) => {
            if (requirement.id !== body.id) return requirement;
            const complete = !requirement.complete;
            detail = `${requirement.label} ${complete ? "verified" : "reopened"}`;
            caseId = item.id;
            return { ...requirement, complete, verifiedBy: complete ? current.user.email : null, verifiedAt: complete ? now : null };
          }),
        }));
        return { ...current, cases, activity: [{ id: `sandbox-${crypto.randomUUID()}`, caseId, actorName: "Portfolio Visitor", action: "verified", detail, createdAt: now }, ...current.activity] };
      }
      if (body.action === "update_case_status") {
        const status = String(body.status);
        const target = current.cases.find((item) => item.id === body.id);
        return { ...current, cases: current.cases.map((item) => item.id === body.id ? { ...item, status } : item), activity: [{ id: `sandbox-${crypto.randomUUID()}`, caseId: String(body.id), actorName: "Portfolio Visitor", action: "status", detail: `${target?.caseNumber ?? "Case"} moved to ${statusLabels[status] ?? status}`, createdAt: now }, ...current.activity] };
      }
      if (body.action === "update_equipment") {
        const status = String(body.status);
        const target = current.equipment.find((item) => item.id === body.id);
        const invalidatedLabel = target && status !== "ready" ? requirementLabelForEquipment(target.category) : null;
        const cases = current.cases.map((item) => {
          if (!target?.assignedCaseId || item.id !== target.assignedCaseId || !invalidatedLabel) return item;
          return {
            ...item,
            status: item.status === "ready" ? "preparation" : item.status,
            requirements: item.requirements.map((requirement) => requirement.label === invalidatedLabel ? { ...requirement, complete: false, verifiedBy: null, verifiedAt: null } : requirement),
          };
        });
        const impact = invalidatedLabel ? [{ id: `sandbox-${crypto.randomUUID()}`, caseId: target?.assignedCaseId ?? null, actorName: "LEV rules engine", action: "change_impact", detail: `${invalidatedLabel} automatically reopened after ${target?.name ?? "equipment"} changed status`, createdAt: now }] : [];
        return { ...current, cases, equipment: current.equipment.map((item) => item.id === body.id ? { ...item, status } : item), activity: [...impact, { id: `sandbox-${crypto.randomUUID()}`, caseId: target?.assignedCaseId ?? null, actorName: "Portfolio Visitor", action: "equipment", detail: `${target?.name ?? "Equipment"} marked ${statusLabels[status] ?? status}`, createdAt: now }, ...current.activity] };
      }
      if (body.action === "simulate_disruption") {
        const caseId = String(body.caseId);
        const robot = current.equipment.find((item) => item.assignedCaseId === caseId && /robot/i.test(item.category));
        if (!robot) return current;
        const cases = current.cases.map((item) => item.id !== caseId ? item : {
          ...item,
          status: item.status === "ready" ? "preparation" : item.status,
          requirements: item.requirements.map((requirement) => requirement.label === "Robot system self-test" ? { ...requirement, complete: false, verifiedBy: null, verifiedAt: null } : requirement),
        });
        return {
          ...current,
          cases,
          equipment: current.equipment.map((item) => item.id === robot.id ? { ...item, status: "out_of_service" } : item),
          activity: [
            { id: `sandbox-${crypto.randomUUID()}`, caseId, actorName: "LEV rules engine", action: "change_impact", detail: `Robot system self-test automatically reopened after ${robot.name} fault`, createdAt: now },
            { id: `sandbox-${crypto.randomUUID()}`, caseId, actorName: "Biomed simulator", action: "equipment", detail: `${robot.name} reported out of service`, createdAt: now },
            ...current.activity,
          ],
        };
      }
      if (body.action === "create_case") {
        const id = `sandbox-case-${crypto.randomUUID()}`;
        const caseNumber = `DEMO-${String(current.cases.length + 1).padStart(3, "0")}`;
        const created: SurgicalCase = {
          id,
          caseNumber,
          procedure: String(body.procedure),
          room: String(body.room),
          facility: String(body.facility),
          scheduledAt: String(body.scheduledAt),
          status: "scheduled",
          surgeon: String(body.surgeon),
          roboticSystem: String(body.roboticSystem),
          estimatedMinutes: Number(body.estimatedMinutes) || 180,
          team: [],
          requirements: sandboxRequirements.map(([label, detail, ownerRole], index) => ({ id: `sandbox-req-${crypto.randomUUID()}`, caseId: id, label, detail, ownerRole, complete: false, verifiedBy: null, verifiedAt: null, sortOrder: index })),
        };
        return { ...current, cases: [...current.cases, created], activity: [{ id: `sandbox-${crypto.randomUUID()}`, caseId: id, actorName: "Portfolio Visitor", action: "created", detail: `${caseNumber} created in sandbox`, createdAt: now }, ...current.activity] };
      }
      return current;
    });
  }

  const selectedCase = data?.cases.find((item) => item.id === selectedCaseId) ?? data?.cases[0] ?? null;
  const todayLabel = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" }).format(new Date());
  const openIssueCount = data?.cases.reduce((sum, item) => sum + preflight(item, data.equipment).issues.length, 0) ?? 0;

  if (loading) return <LoadingShell />;
  if (!data) return <ErrorScreen message={error} retry={loadData} />;

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div>
          <Brand />
          <nav className="side-nav" aria-label="Main navigation">
            {navItems.map(([item, icon]) => <button key={item} className={activeView === item ? "active" : ""} onClick={() => setActiveView(item)}><span className="nav-icon" aria-hidden="true">{icon}</span><span>{item}</span></button>)}
          </nav>
        </div>
        <div className="sidebar-bottom">
          <div className="live-data"><span /> {data.user.canEdit ? "Live database" : "Database-backed demo"}</div>
          <a className="support" href="/research"><span className="nav-icon">✦</span><span>Research survey</span></a>
          <div className="profile"><span className="avatar">{initials(data.user.fullName)}</span><span><strong>{data.user.fullName}</strong><small>{data.user.roleLabel}</small></span><span className="role-lock" title="Role verified on the server">⌾</span></div>
        </div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div><p className="eyebrow">{todayLabel}</p><h1>{activeView === "Overview" ? `Good morning, ${data.user.fullName.split(" ")[0]}.` : activeView}</h1></div>
          <div className="top-actions"><span className="api-status"><i /> {data.user.canEdit ? "Synced" : "Sandbox"}</span>{!data.user.canEdit && <span className="demo-mode">Interactive demo · resets on refresh</span>}{sandboxChanged && <button className="reset-button" onClick={() => void loadData()}>↻ Reset</button>}<button className="icon-button notification-button" aria-label={`${openIssueCount} preflight exceptions`} onClick={() => setActiveView("Preflight")}>⚑{openIssueCount > 0 && <span className="notification-count">{Math.min(openIssueCount, 99)}</span>}</button><button className="primary-button" onClick={() => setShowNewCase(true)}>＋ New case</button></div>
        </header>

        {error && <div className="error-banner" role="alert"><span>!</span>{error}<button onClick={() => setError("")}>×</button></div>}

        {activeView === "Overview" && selectedCase && <Overview data={data} surgicalCase={selectedCase} saving={saving} sandbox={!data.user.canEdit} onToggle={(id) => mutate("PATCH", { action: "toggle_requirement", id }, id, "Verification saved")} onStatus={(status) => mutate("PATCH", { action: "update_case_status", id: selectedCase.id, status }, selectedCase.id, "Case status updated")} onViewCases={() => setActiveView("Cases")} onOpenPreflight={() => setActiveView("Preflight")} onDrill={() => mutate("PATCH", { action: "simulate_disruption", caseId: selectedCase.id }, selectedCase.id, "Equipment fault simulated; dependent work reopened")} />}
        {activeView === "Preflight" && <PreflightBoard data={data} ownerFilter={workOwner} setOwnerFilter={setWorkOwner} onOpen={(id) => { setSelectedCaseId(id); setActiveView("Overview"); }} />}
        {activeView === "Cases" && <CasesView cases={data.cases} equipment={data.equipment} onOpen={(id) => { setSelectedCaseId(id); setActiveView("Overview"); }} onCreate={() => setShowNewCase(true)} saving={saving} onStatus={(id, status) => mutate("PATCH", { action: "update_case_status", id, status }, id, "Case status updated")} />}
        {activeView === "Equipment" && <EquipmentView equipment={data.equipment} cases={data.cases} filter={equipmentFilter} setFilter={setEquipmentFilter} saving={saving} onStatus={(id, status) => mutate("PATCH", { action: "update_equipment", id, status }, id, "Equipment status updated")} />}
        {activeView === "Insights" && <InsightsView data={data} />}
      </section>

      {showNewCase && <NewCaseModal sandbox={!data.user.canEdit} onClose={() => setShowNewCase(false)} onCreate={async (values) => { const success = await mutate("POST", { action: "create_case", ...values }, "new-case", "New case created"); if (success) { setShowNewCase(false); setActiveView("Cases"); } }} saving={saving === "new-case"} />}
      {toast && <div className="toast" role="status">✓ {toast}</div>}
    </main>
  );
}

function LoadingShell() {
  return <main className="app-shell"><aside className="sidebar"><div><Brand /></div></aside><section className="workspace loading-workspace"><div className="loading-line wide" /><div className="loading-line" /><div className="loading-card" /><p>Connecting to LEV’s clinical operations database…</p></section></main>;
}

function ErrorScreen({ message, retry }: { message: string; retry: () => void }) {
  return <main className="center-screen"><div className="error-mark">!</div><h1>LEV couldn’t load</h1><p>{message}</p><button className="primary-button" onClick={retry}>Try again</button></main>;
}

function Overview({ data, surgicalCase, saving, sandbox, onToggle, onStatus, onViewCases, onOpenPreflight, onDrill }: { data: AppData; surgicalCase: SurgicalCase; saving: string | null; sandbox: boolean; onToggle: (id: string) => void; onStatus: (status: string) => void; onViewCases: () => void; onOpenPreflight: () => void; onDrill: () => void }) {
  const summary = preflight(surgicalCase, data.equipment);
  const completeCount = surgicalCase.requirements.filter((item) => item.complete).length;
  const pending = surgicalCase.requirements.length - completeCount;
  const activity = data.activity.filter((item) => !item.caseId || item.caseId === surgicalCase.id).slice(0, 5);
  return <div className="content-grid">
    <section className="primary-column">
      <div className="section-heading"><div><p className="eyebrow">NEXT ROBOTIC CASE</p><h2>Preflight control</h2></div><button className="text-button" onClick={onViewCases}>View all cases →</button></div>
      <article className={`case-card preflight-${summary.state}`}>
        <div className="case-header"><div className="time-block"><strong>{formatTime(surgicalCase.scheduledAt).replace(/\s[AP]M/, "")}</strong><span>{formatTime(surgicalCase.scheduledAt).match(/[AP]M/)?.[0]}</span></div><div className="case-title"><div className="status-row"><span className={`preflight-state ${summary.state}`}>{summary.state === "blocked" ? "Release blocked" : summary.state === "attention" ? "Review warnings" : "Release eligible"}</span><span>Case #{surgicalCase.caseNumber}</span></div><h3>{surgicalCase.procedure}</h3><p>{surgicalCase.room} · {surgicalCase.facility}</p></div><select className="status-select" aria-label="Case status" value={surgicalCase.status} onChange={(event) => onStatus(event.target.value)} disabled={saving === surgicalCase.id}>{["scheduled", "preparation", "ready", "completed"].map((status) => <option key={status} value={status} disabled={status === "ready" && !summary.releaseEligible}>{statusLabels[status]}{status === "ready" && !summary.releaseEligible ? " · blocked" : ""}</option>)}</select></div>
        <div className="case-meta"><div><span className="meta-icon">✚</span><p><small>LEAD SURGEON</small><strong>{surgicalCase.surgeon}</strong></p></div><div><span className="meta-icon">◇</span><p><small>ROBOTIC SYSTEM</small><strong>{surgicalCase.roboticSystem}</strong></p></div><div><span className="meta-icon">◷</span><p><small>EST. DURATION</small><strong>{Math.floor(surgicalCase.estimatedMinutes / 60)} hr {surgicalCase.estimatedMinutes % 60} min</strong></p></div></div>
        <div className="readiness"><div className="readiness-copy"><span>Preflight confidence</span><strong>{summary.score}%</strong></div><div className={`progress-track ${summary.state}`}><span style={{ width: `${summary.score}%` }} /></div><div className="signal-summary"><span><b>{summary.hardStops}</b> hard stops</span><span><b>{summary.warnings}</b> warnings</span><span><b>{summary.verifiedSignals}/{summary.totalSignals}</b> signals verified</span></div><p>Weighted across verifications, assigned equipment, service status and required roles · {sandbox ? "sandbox changes reset on refresh" : "saved to the case record"}</p></div>
      </article>

      {summary.issues.length > 0 && <section className="exception-preview" aria-label="Current preflight exceptions"><div className="exception-preview-heading"><div><p className="eyebrow">OPEN ISSUES</p><h3>Why this case is blocked</h3></div><button className="text-button" onClick={onOpenPreflight}>Open work queue →</button></div>{summary.issues.slice(0, 3).map((issue) => <IssueRow key={issue.id} issue={issue} />)}{summary.issues.length > 3 && <button className="more-issues" onClick={onOpenPreflight}>+ {summary.issues.length - 3} more assigned issues</button>}</section>}

      <div className="checklist-header"><div><h2>Case verifications</h2><span>{pending ? `${pending} checks still need confirmation` : "All checks are current"}</span></div><span className="autosave">● {sandbox ? "Sandbox session" : "Auto-saving"}</span></div>
      <div className="checklist">{surgicalCase.requirements.map((item) => <label className={`check-item ${item.complete ? "checked" : ""} ${saving === item.id ? "saving" : ""}`} key={item.id}><input type="checkbox" checked={item.complete} onChange={() => onToggle(item.id)} disabled={saving === item.id} /><span className="custom-check">✓</span><span className="item-copy"><strong>{item.label}</strong><small>{item.detail}{item.verifiedAt ? ` · verified ${formatDate(item.verifiedAt)}` : " · evidence required"}</small></span><span className="owner">{item.ownerRole}</span></label>)}</div>
    </section>
    <aside className="right-column">
      {summary.hardStops > 0 ? <article className="attention-card critical"><div className="attention-title"><span>!</span><div><p className="eyebrow">HARD STOP</p><h3>{summary.hardStops} release blocker{summary.hardStops === 1 ? "" : "s"}</h3></div></div><p>LEV keeps this case out of Ready until each blocker is resolved. Every item shows who owns the next step.</p><button onClick={onOpenPreflight}>Open preflight work queue</button>{sandbox && <button className="drill-button" onClick={onDrill} disabled={saving === surgicalCase.id}>Run equipment fault drill</button>}</article> : summary.warnings > 0 ? <article className="attention-card"><div className="attention-title"><span>!</span><div><p className="eyebrow">REVIEW</p><h3>{summary.warnings} warning{summary.warnings === 1 ? "" : "s"} remain</h3></div></div><p>No hard stop remains, but the team should review these signals before case day.</p><button onClick={onOpenPreflight}>Review warnings</button></article> : <article className="ready-card"><span>✓</span><div><p className="eyebrow">READY</p><h3>Release criteria satisfied</h3><p>All required checks are current.</p></div></article>}
      <section className="team-section"><div className="side-heading"><h3>Case team</h3><span>{surgicalCase.team.length} assigned</span></div>{surgicalCase.team.length ? surgicalCase.team.map((person) => <div className="team-member" key={person.id}><span className={`avatar ${person.color}`}>{person.initials}</span><p><strong>{person.name}</strong><small>{person.role}</small></p>{person.online && <span className="online" />}</div>) : <p className="empty-copy">Team assignments have not been added yet.</p>}</section>
      <section className="activity-section"><div className="side-heading"><h3>Recent changes</h3><span>Live</span></div>{activity.map((item) => <div className="activity" key={item.id}><span className={`activity-icon ${item.action === "verified" ? "green" : item.action === "change_impact" ? "gold" : "blue"}`}>{item.action === "verified" ? "✓" : item.action === "change_impact" ? "!" : "↻"}</span><p><strong>{item.detail}</strong><small>{item.actorName} · {relativeTime(item.createdAt)}</small></p></div>)}</section>
      <div className="safety-note"><span>✦</span><p><strong>Operational, not diagnostic</strong><small>LEV coordinates readiness using synthetic demo data. It does not recommend care or control surgical devices.</small></p></div>
    </aside>
  </div>;
}

function IssueRow({ issue }: { issue: PreflightIssue }) {
  return <div className={`exception-row ${issue.severity}`}><span className="exception-icon">{issue.severity === "blocker" ? "!" : "△"}</span><div><div className="exception-labels"><span>{issue.category}</span><small>{issue.dueLabel}</small></div><strong>{issue.title}</strong><p>{issue.detail}</p></div><span className="exception-owner">{issue.ownerRole}</span></div>;
}

function PreflightBoard({ data, ownerFilter, setOwnerFilter, onOpen }: { data: AppData; ownerFilter: string; setOwnerFilter: (value: string) => void; onOpen: (id: string) => void }) {
  const records = data.cases.map((surgicalCase) => ({ surgicalCase, summary: preflight(surgicalCase, data.equipment) }));
  const issues = records.flatMap(({ surgicalCase, summary }) => summary.issues.map((issue) => ({ surgicalCase, issue })));
  const ownerOptions = ["All owners", ...Array.from(new Set(issues.map(({ issue }) => issue.ownerRole))).sort()];
  const visible = ownerFilter === "All owners" ? issues : issues.filter(({ issue }) => issue.ownerRole === ownerFilter);
  const hardStops = issues.filter(({ issue }) => issue.severity === "blocker").length;
  const readyCases = records.filter(({ summary }) => summary.releaseEligible).length;
  return <div className="page-content preflight-page">
    <div className="page-intro"><div><p className="eyebrow">LEV PREFLIGHT</p><h2>Open preflight work</h2><p>Blockers and warnings are sorted by release impact and assigned owner.</p></div><span className="report-chip live-chip">● Live rules</span></div>
    <div className="metric-strip preflight-metrics"><div><span>{readyCases}</span><p>Release eligible</p></div><div><span>{records.length - readyCases}</span><p>Blocked cases</p></div><div><span>{hardStops}</span><p>Hard stops</p></div><div><span>{issues.length - hardStops}</span><p>Warnings</p></div></div>
    <div className="owner-filter" aria-label="Filter preflight work by owner">{ownerOptions.map((owner) => <button key={owner} className={ownerFilter === owner ? "active" : ""} onClick={() => setOwnerFilter(owner)}>{owner}</button>)}</div>
    <div className="work-queue">
      <div className="work-queue-heading"><div><h3>{ownerFilter === "All owners" ? "All open work" : `${ownerFilter} work`}</h3><p>Higher-impact items appear first. Related equipment and verification issues are combined.</p></div><span>{visible.length} open</span></div>
      {visible.length ? visible.map(({ surgicalCase, issue }) => <article className={`work-item ${issue.severity}`} key={`${surgicalCase.id}-${issue.id}`}><div className="work-priority"><span>{issue.severity === "blocker" ? "HARD STOP" : "WARNING"}</span><small>{issue.category}</small></div><div className="work-copy"><p className="work-case">{surgicalCase.caseNumber} · {formatDay(surgicalCase.scheduledAt)} · {surgicalCase.room}</p><h4>{issue.title}</h4><p>{issue.detail}</p><div><span>{issue.ownerRole}</span><span>{issue.dueLabel}</span></div></div><button className="row-button" onClick={() => onOpen(surgicalCase.id)}>Open case →</button></article>) : <div className="queue-empty"><span>✓</span><h3>Nothing is assigned to this owner</h3><p>No blockers or warnings are assigned to this role.</p></div>}
    </div>
  </div>;
}

function CasesView({ cases, equipment, onOpen, onCreate, saving, onStatus }: { cases: SurgicalCase[]; equipment: Equipment[]; onOpen: (id: string) => void; onCreate: () => void; saving: string | null; onStatus: (id: string, status: string) => void }) {
  const summaries = cases.map((item) => preflight(item, equipment));
  const hardStops = summaries.reduce((sum, item) => sum + item.hardStops, 0);
  return <div className="page-content"><div className="page-intro"><div><p className="eyebrow">SURGICAL OPERATIONS</p><h2>Robotic case schedule</h2><p>Each case is checked against its verification, staffing, and assigned equipment.</p></div><button className="primary-button" onClick={onCreate}>＋ Schedule a case</button></div><div className="metric-strip"><div><span>{cases.length}</span><p>Scheduled cases</p></div><div><span>{summaries.filter((item) => item.releaseEligible).length}</span><p>Release eligible</p></div><div><span>{hardStops}</span><p>Hard stops</p></div><div><span>{Math.round(summaries.reduce((sum, item) => sum + item.score, 0) / Math.max(1, cases.length))}%</span><p>Average confidence</p></div></div><div className="cases-table"><div className="table-row table-head"><span>Case</span><span>Date & room</span><span>Preflight</span><span>Status</span><span /></div>{cases.map((item) => { const summary = preflight(item, equipment); return <div className="table-row" key={item.id}><div className="case-cell"><span className={`procedure-icon ${summary.state}`}>R</span><p><strong>{item.procedure}</strong><small>{item.caseNumber} · {item.surgeon}</small></p></div><div><strong>{formatDay(item.scheduledAt)}</strong><small>{formatTime(item.scheduledAt)} · {item.room}</small></div><div className={`mini-progress ${summary.state}`}><p><span>{summary.score}%</span><small>{summary.hardStops ? `${summary.hardStops} hard stops` : summary.warnings ? `${summary.warnings} warnings` : "Release eligible"}</small></p><div><span style={{ width: `${summary.score}%` }} /></div></div><select className="status-select" value={item.status} onChange={(event) => onStatus(item.id, event.target.value)} disabled={saving === item.id}>{["scheduled", "preparation", "ready", "completed"].map((status) => <option key={status} value={status} disabled={status === "ready" && !summary.releaseEligible}>{statusLabels[status]}{status === "ready" && !summary.releaseEligible ? " · blocked" : ""}</option>)}</select><button className="row-button" onClick={() => onOpen(item.id)}>Open →</button></div>; })}</div></div>;
}

function EquipmentView({ equipment, cases, filter, setFilter, saving, onStatus }: { equipment: Equipment[]; cases: SurgicalCase[]; filter: string; setFilter: (value: string) => void; saving: string | null; onStatus: (id: string, status: string) => void }) {
  const visible = filter === "all" ? equipment : equipment.filter((item) => item.status === filter);
  return <div className="page-content"><div className="page-intro"><div><p className="eyebrow">ASSET OPERATIONS</p><h2>Equipment readiness</h2><p>Track robotic systems and critical supporting equipment from one inventory.</p></div><div className="segmented" aria-label="Equipment filter">{[["all", "All"], ["ready", "Ready"], ["verification", "Verify"], ["service_due", "Service"]].map(([value, label]) => <button key={value} className={filter === value ? "active" : ""} onClick={() => setFilter(value)}>{label}</button>)}</div></div><div className="metric-strip"><div><span>{equipment.length}</span><p>Tracked assets</p></div><div><span>{equipment.filter((item) => item.status === "ready").length}</span><p>Ready</p></div><div><span>{equipment.filter((item) => item.status === "verification").length}</span><p>Need verification</p></div><div><span>{equipment.filter((item) => item.status === "service_due").length}</span><p>Service due</p></div></div><div className="equipment-table"><div className="equipment-row table-head"><span>Equipment</span><span>Location / assignment</span><span>Service</span><span>Recall</span><span>Status</span></div>{visible.map((item) => { const assigned = cases.find((entry) => entry.id === item.assignedCaseId); return <div className="equipment-row" key={item.id}><div className="equipment-name"><span className="equipment-icon">◇</span><p><strong>{item.name}</strong><small>{item.model} · {item.serialNumber}</small></p></div><div><strong>{item.location}</strong><small>{assigned ? assigned.caseNumber : "Unassigned"}</small></div><div><strong>{formatDate(item.nextServiceAt)}</strong><small>Last: {formatDate(item.lastServiceAt)}</small></div><span className="recall-clear">✓ Clear</span><select className={`equipment-status ${item.status}`} value={item.status} onChange={(event) => onStatus(item.id, event.target.value)} disabled={saving === item.id}>{["ready", "verification", "service_due", "out_of_service"].map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}</select></div>; })}</div></div>;
}

function InsightsView({ data }: { data: AppData }) {
  const summaries = data.cases.map((item) => preflight(item, data.equipment));
  const average = Math.round(summaries.reduce((sum, value) => sum + value.score, 0) / Math.max(1, summaries.length));
  const verified = data.cases.reduce((sum, item) => sum + item.requirements.filter((entry) => entry.complete).length, 0);
  const total = data.cases.reduce((sum, item) => sum + item.requirements.length, 0);
  const hardStops = summaries.reduce((sum, item) => sum + item.hardStops, 0);
  const ownerCounts = useMemo(() => {
    const map = new Map<string, { total: number; complete: number }>();
    data.cases.flatMap((item) => item.requirements).forEach((item) => { const current = map.get(item.ownerRole) ?? { total: 0, complete: 0 }; current.total += 1; if (item.complete) current.complete += 1; map.set(item.ownerRole, current); });
    return [...map.entries()];
  }, [data.cases]);
  return <div className="page-content"><div className="page-intro"><div><p className="eyebrow">OPERATIONS</p><h2>Preflight metrics</h2><p>Track release risk and unresolved ownership across scheduled cases.</p></div><span className="report-chip">Calculated just now</span></div><div className="insight-cards"><article><span className="trend">Weighted</span><p>Average confidence</p><strong>{average}%</strong><small>Across verification, equipment, service and team signals</small></article><article><span className="trend">{verified}/{total}</span><p>Checks confirmed</p><strong>{verified}</strong><small>{total - verified} checklist verifications remain</small></article><article><span className={`trend ${hardStops === 0 ? "positive" : ""}`}>Release risk</span><p>Open hard stops</p><strong>{hardStops}</strong><small>Across {data.cases.length} scheduled robotic cases</small></article></div><div className="insights-grid"><article className="chart-card"><div className="chart-heading"><div><p className="eyebrow">CASES</p><h3>Preflight confidence by procedure</h3></div><span>Live</span></div><div className="bar-chart">{data.cases.map((item) => { const summary = preflight(item, data.equipment); return <div className={`bar-row ${summary.state}`} key={item.id}><p><strong>{item.caseNumber}</strong><small>{item.procedure}</small></p><div><span style={{ width: `${summary.score}%` }} /></div><strong>{summary.score}%</strong></div>; })}</div></article><article className="chart-card"><div className="chart-heading"><div><p className="eyebrow">OWNERSHIP</p><h3>Verification completion</h3></div></div><div className="donut-summary"><div className="donut" style={{ "--value": `${average * 3.6}deg` } as React.CSSProperties}><span>{average}%</span></div><div>{ownerCounts.map(([owner, count]) => <p key={owner}><span>{owner}</span><strong>{count.complete}/{count.total}</strong></p>)}</div></div></article></div><article className="audit-card"><div className="chart-heading"><div><p className="eyebrow">ACTIVITY</p><h3>Recent case activity</h3></div><span>{data.activity.length} events</span></div>{data.activity.slice(0, 6).map((item) => <div className="audit-row" key={item.id}><span className={`audit-dot ${item.action === "change_impact" ? "warning" : ""}`} /><p><strong>{item.detail}</strong><small>{item.actorName}</small></p><time>{relativeTime(item.createdAt)}</time></div>)}</article></div>;
}

function NewCaseModal({ onClose, onCreate, saving, sandbox }: { onClose: () => void; onCreate: (values: Record<string, string>) => void; saving: boolean; sandbox: boolean }) {
  const [values, setValues] = useState({ procedure: "", surgeon: "", room: "OR 7", facility: "East Surgical Pavilion", scheduledAt: "2026-08-15T09:00", roboticSystem: "Da Vinci Xi · 04", estimatedMinutes: "180" });
  function submit(event: FormEvent) { event.preventDefault(); onCreate(values); }
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.currentTarget === event.target) onClose(); }}><form className="modal" onSubmit={submit}><div className="modal-header"><div><p className="eyebrow">NEW SURGICAL CASE</p><h2>Schedule robotic procedure</h2></div><button type="button" onClick={onClose} aria-label="Close">×</button></div><p className="modal-copy">LEV will create a standardized readiness checklist and an auditable case record.{sandbox ? " This sandbox record resets when the page refreshes." : ""}</p><div className="form-grid"><label className="full">Procedure<input required value={values.procedure} onChange={(event) => setValues({ ...values, procedure: event.target.value })} placeholder="e.g. Robotic colectomy" /></label><label>Lead surgeon<input required value={values.surgeon} onChange={(event) => setValues({ ...values, surgeon: event.target.value })} placeholder="Dr. Name" /></label><label>Operating room<input required value={values.room} onChange={(event) => setValues({ ...values, room: event.target.value })} /></label><label className="full">Facility<input required value={values.facility} onChange={(event) => setValues({ ...values, facility: event.target.value })} /></label><label>Scheduled date & time<input required type="datetime-local" value={values.scheduledAt} onChange={(event) => setValues({ ...values, scheduledAt: event.target.value })} /></label><label>Duration (minutes)<input required type="number" min="30" step="15" value={values.estimatedMinutes} onChange={(event) => setValues({ ...values, estimatedMinutes: event.target.value })} /></label><label className="full">Robotic system<select value={values.roboticSystem} onChange={(event) => setValues({ ...values, roboticSystem: event.target.value })}><option>Da Vinci Xi · 04</option><option>Da Vinci Xi · 02</option><option>Da Vinci Xi · 01</option></select></label></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button" disabled={saving}>{saving ? "Creating case…" : "Create case"}</button></div></form></div>;
}
