import type { AnyPgColumn } from "drizzle-orm/pg-core";
import {
  pgTable, uuid, text, timestamp, integer, jsonb, primaryKey, index, boolean, bigint, date,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name"),
  passwordHash: text("password_hash").notNull(),
  locale: text("locale").notNull().default("en"),
  plan: text("plan").notNull().default("free"), // free | pro | business
  planStatus: text("plan_status").notNull().default("active"), // active | past_due | canceled
  planInterval: text("plan_interval"), // month | year
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  stripeCustomerId: text("stripe_customer_id").unique(),
  stripeSubscriptionId: text("stripe_subscription_id"),
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  teamId: uuid("team_id").references((): AnyPgColumn => teams.id, { onDelete: "set null" }),
  teamRole: text("team_role"), // owner | admin | member
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("users_team_idx").on(t.teamId)]);

// A Business workspace. The owner's subscription pays for everyone in it.
export const teams = pgTable("teams", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  ownerId: uuid("owner_id").notNull().references((): AnyPgColumn => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const folders = pgTable("folders", {
  id: uuid("id").primaryKey().defaultRandom(),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("folders_team_idx").on(t.teamId)]);

export const teamInvites = pgTable("team_invites", {
  id: text("id").primaryKey(), // sha256 of token
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: text("role").notNull().default("member"),
  invitedBy: uuid("invited_by").references(() => users.id, { onDelete: "set null" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("team_invites_team_idx").on(t.teamId)]);

export const emailVerifications = pgTable("email_verifications", {
  id: text("id").primaryKey(), // sha256 of token
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

// Server and browser errors, grouped by fingerprint, for alerts and the admin page.
export const appErrors = pgTable("app_errors", {
  fingerprint: text("fingerprint").primaryKey(),
  source: text("source").notNull(), // server | client
  message: text("message").notNull(),
  path: text("path"),
  detail: text("detail"),
  count: integer("count").notNull().default(1),
  firstSeen: timestamp("first_seen", { withTimezone: true }).notNull().defaultNow(),
  lastSeen: timestamp("last_seen", { withTimezone: true }).notNull().defaultNow(),
  lastAlertAt: timestamp("last_alert_at", { withTimezone: true }),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(), // sha256 of the cookie token
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("sessions_user_idx").on(t.userId)]);

export const passwordResets = pgTable("password_resets", {
  id: text("id").primaryKey(), // sha256 of token
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

export const documents = pgTable("documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  filename: text("filename").notNull(),
  byteSize: integer("byte_size").notNull(),
  pageCount: integer("page_count").notNull(),
  charCount: integer("char_count").notNull(),
  pagesWithText: integer("pages_with_text").notNull(),
  status: text("status").notNull().default("queued"), // queued | summarizing | ready | failed
  errorCode: text("error_code"),
  outputLanguage: text("output_language").notNull().default("en"),
  detectedLanguage: text("detected_language"),
  idempotencyKey: text("idempotency_key"),
  sourceType: text("source_type").notNull().default("pdf"), // pdf | docx | image
  teamId: uuid("team_id").references(() => teams.id, { onDelete: "set null" }),
  folderId: uuid("folder_id").references(() => folders.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("documents_user_created_idx").on(t.userId, t.createdAt),
  index("documents_user_idem_idx").on(t.userId, t.idempotencyKey),
  index("documents_folder_idx").on(t.folderId, t.createdAt),
]);

export const documentPages = pgTable("document_pages", {
  documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
  pageNumber: integer("page_number").notNull(),
  text: text("text").notNull(),
}, (t) => [primaryKey({ columns: [t.documentId, t.pageNumber] })]);

export const summaries = pgTable("summaries", {
  id: uuid("id").primaryKey().defaultRandom(),
  documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
  outputLanguage: text("output_language").notNull(),
  result: jsonb("result").notNull(),
  model: text("model").notNull(),
  promptVersion: text("prompt_version").notNull(),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  costMicros: bigint("cost_micros", { mode: "number" }).notNull().default(0),
  latencyMs: integer("latency_ms").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("summaries_doc_idx").on(t.documentId)]);

export const questions = pgTable("questions", {
  id: uuid("id").primaryKey().defaultRandom(),
  documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
  question: text("question").notNull(),
  answer: jsonb("answer"),
  status: text("status").notNull().default("ready"),
  costMicros: bigint("cost_micros", { mode: "number" }).notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("questions_doc_idx").on(t.documentId, t.createdAt)]);

// Monthly usage counters, server-only. period = "YYYY-MM" (UTC).
export const usage = pgTable("usage", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  period: text("period").notNull(),
  documents: integer("documents").notNull().default(0),
  questions: integer("questions").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.userId, t.period] })]);

// Global AI spend per UTC day, for the kill switch.
export const aiSpend = pgTable("ai_spend", {
  day: date("day").primaryKey(),
  costMicros: bigint("cost_micros", { mode: "number" }).notNull().default(0),
  requests: integer("requests").notNull().default(0),
});

export const billingEvents = pgTable("billing_events", {
  id: text("id").primaryKey(), // Stripe event id
  type: text("type").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
});

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  count: integer("count").notNull().default(0),
});

export const leads = pgTable("leads", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  company: text("company"),
  teamSize: text("team_size"),
  message: text("message"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const feedback = pgTable("feedback", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  documentId: uuid("document_id"),
  rating: integer("rating").notNull(), // 1 = helpful, -1 = not helpful
  comment: text("comment"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
