import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  fullName: text("full_name").notNull(),
  role: text("role").notNull().default("charge_rn"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const cases = sqliteTable("cases", {
  id: text("id").primaryKey(),
  caseNumber: text("case_number").notNull().unique(),
  procedure: text("procedure").notNull(),
  room: text("room").notNull(),
  facility: text("facility").notNull(),
  scheduledAt: text("scheduled_at").notNull(),
  status: text("status").notNull().default("preparation"),
  surgeon: text("surgeon").notNull(),
  roboticSystem: text("robotic_system").notNull(),
  estimatedMinutes: integer("estimated_minutes").notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [index("cases_scheduled_at_idx").on(table.scheduledAt)]);

export const requirements = sqliteTable("case_requirements", {
  id: text("id").primaryKey(),
  caseId: text("case_id").notNull().references(() => cases.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  detail: text("detail").notNull(),
  ownerRole: text("owner_role").notNull(),
  complete: integer("complete", { mode: "boolean" }).notNull().default(false),
  sortOrder: integer("sort_order").notNull(),
  verifiedBy: text("verified_by"),
  verifiedAt: text("verified_at"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [index("requirements_case_id_idx").on(table.caseId)]);

export const equipment = sqliteTable("equipment", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  model: text("model").notNull(),
  serialNumber: text("serial_number").notNull().unique(),
  status: text("status").notNull(),
  location: text("location").notNull(),
  lastServiceAt: text("last_service_at").notNull(),
  nextServiceAt: text("next_service_at").notNull(),
  assignedCaseId: text("assigned_case_id").references(() => cases.id, { onDelete: "set null" }),
  recallStatus: text("recall_status").notNull().default("clear"),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [index("equipment_status_idx").on(table.status)]);

export const teamMembers = sqliteTable("case_team_members", {
  id: text("id").primaryKey(),
  caseId: text("case_id").notNull().references(() => cases.id, { onDelete: "cascade" }),
  initials: text("initials").notNull(),
  name: text("name").notNull(),
  role: text("role").notNull(),
  color: text("color").notNull().default("green"),
  online: integer("online", { mode: "boolean" }).notNull().default(false),
}, (table) => [index("team_case_id_idx").on(table.caseId)]);

export const activity = sqliteTable("activity", {
  id: text("id").primaryKey(),
  caseId: text("case_id").references(() => cases.id, { onDelete: "cascade" }),
  actorEmail: text("actor_email").notNull(),
  actorName: text("actor_name").notNull(),
  action: text("action").notNull(),
  detail: text("detail").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [index("activity_created_at_idx").on(table.createdAt)]);

export const researchResponses = sqliteTable("research_responses", {
  id: text("id").primaryKey(),
  role: text("role").notNull(),
  experienceRange: text("experience_range").notNull(),
  workSetting: text("work_setting").notNull(),
  readinessConfidence: integer("readiness_confidence").notNull(),
  blockers: text("blockers").notNull(),
  currentTools: text("current_tools").notNull(),
  valuableFeatures: text("valuable_features").notNull(),
  workflowFriction: text("workflow_friction"),
  testerInterest: text("tester_interest").notNull(),
  contactEmail: text("contact_email"),
  consent: integer("consent", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  index("research_responses_interest_idx").on(table.testerInterest),
  index("research_responses_created_at_idx").on(table.createdAt),
]);
