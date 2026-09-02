# LEV: Surgical Readiness

**Logistics · Equipment · Verification**

LEV is a full-stack surgical operations platform for coordinating robotic-case readiness. It brings case scheduling, equipment status, checklist verification, team assignments, and audit history into one workflow built around the needs of operating-room teams.

[Explore the live interactive demo](https://lev-surgical-readiness.lg00d.workers.dev/)

![LEV surgical readiness platform](public/og.png)

## Why I built it

The project started after a conversation with an ICU nurse who moved into robotic medical-device sales. I became interested in the handoffs among clinical staff, specialized equipment, and the people responsible for coordinating both.

LEV is intentionally focused on operational readiness rather than diagnosis, treatment recommendations, or robot control.

## Product capabilities

- Calculate weighted readiness across verification, equipment, service, recall, and staffing signals
- Block room release when a safety-critical dependency is unresolved
- Collapse related alerts into one exception with a clear owner and next action
- Reopen dependent verifications automatically when assigned equipment changes state
- Route an exception-only work queue by clinical or technical owner
- Demonstrate change impact safely with an interactive equipment-fault drill
- Collect anonymous workflow feedback and optional prototype-testing interest through a public three-step survey
- Coordinate scheduled robotic procedures and room assignments
- Track readiness across standardized, role-owned verification steps
- Monitor robotic systems and supporting equipment through their service lifecycle
- Assign surgical team members and device representatives to cases
- Record auditable activity for checklist, equipment, and case-status changes
- Analyze readiness, verification ownership, and equipment availability
- Enforce role-aware write permissions in the server API
- Provide recruiters with a safe interactive sandbox that resets on refresh

## Architecture

```text
React interface
      │
      ├── Public sandbox mutations → isolated in-memory demo state
      │
      └── Authenticated mutations → validated server API
                                      │
                                      ├── role authorization
                                      ├── audit events
                                      └── Cloudflare D1
```

The public site loads realistic synthetic records from D1. Anonymous visitors can interact with a browser-session sandbox, but direct anonymous writes to the database are rejected. This keeps the demo useful without allowing visitors to modify shared records.

## Technology

- React 19 and TypeScript
- Vinext and Vite
- Cloudflare Workers and D1
- Drizzle ORM and generated SQL migrations
- Responsive CSS with accessible native controls
- Cloudflare Workers deployment

## Data model

LEV models six related domains:

- `users`: identity and operational role
- `cases`: scheduled procedures and readiness state
- `case_requirements`: ordered verification steps and attribution
- `equipment`: device status, service dates, location, and assignment
- `case_team_members`: clinical and technical case participants
- `activity`: immutable workflow events for the audit trail
- `research_responses`: structured workflow feedback and optional tester contact permission

The schema is defined in [`db/schema.ts`](db/schema.ts), with generated migrations under [`drizzle/`](drizzle/).

## API behavior

`GET /api/lev` assembles the application view from relational records and evaluates every case with LEV's preflight rules engine. `POST` and `PATCH` actions validate their input and enforce server-side roles before changing cases, checklist requirements, or equipment. The API rejects a move to `ready` while hard stops remain and invalidates dependent evidence when an assigned asset becomes unavailable.

New users receive viewer access by default. Elevated clinical roles must be assigned deliberately. The public sandbox never uses the write endpoints.

`POST /api/research` accepts validated public product-discovery responses. The survey does not request patient, facility, employer, or case-identifying information; an email is stored only when a respondent asks to hear about future prototype testing.

## Run locally

Requirements:

- Node.js 22.13 or newer
- pnpm

```bash
pnpm install
pnpm dev
```

Then open `http://localhost:3000`.

Useful checks:

```bash
pnpm typecheck
pnpm build
pnpm db:generate
pnpm db:migrate
pnpm deploy
```

## Safety and scope

All names, procedures, cases, equipment, and facilities in the demo are synthetic. LEV is a portfolio project and is not intended for clinical decision-making, patient care, or control of surgical devices.
