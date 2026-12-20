import type { VercelRequest, VercelResponse } from "@vercel/node";
import { Resend } from "resend";
import { z } from "zod";

const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 5;
const rateLimitStore = new Map<string, number[]>();

const DEFAULT_FROM_EMAIL = "Cleardebt Leads <onboarding@resend.dev>";
const DEFAULT_TO_EMAIL = "support@cleardebtsolutions.in";

export function sanitizeIndianPhone(raw: unknown): string {
  if (typeof raw !== "string" && typeof raw !== "number") return "";
  let digits = String(raw).replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  return digits;
}

const optionalDebtAmount = z.preprocess((value) => {
  if (value === undefined || value === null || value === "") return undefined;
  const num = Number(value);
  return Number.isFinite(num) ? Math.round(num) : NaN;
}, z.number().int().min(0).max(100_000_000).optional());

export const leadSchema = z
  .object({
    source: z.enum(["eligibility", "service_modal"]).default("eligibility"),
    fullName: z
      .string()
      .trim()
      .min(2, "Please enter your full name.")
      .max(100, "Name must be 100 characters or fewer."),
    phone: z.preprocess(
      sanitizeIndianPhone,
      z
        .string()
        .regex(
          /^[6-9]\d{9}$/,
          "Please enter a valid 10-digit Indian mobile number."
        )
    ),
    debtBracket: z.string().trim().max(40).optional(),
    loanType: z.string().trim().max(80).optional(),
    harassment: z.enum(["Yes", "No"]).optional(),
    service: z.string().trim().max(120).optional(),
    creditCardDebt: optionalDebtAmount,
    personalLoanDebt: optionalDebtAmount,
    website: z.string().max(200).optional()
  })
  .superRefine((data, ctx) => {
    if (data.source === "eligibility") {
      if (!data.debtBracket) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["debtBracket"],
          message: "Please select your total debt range."
        });
      }
      if (!data.loanType) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["loanType"],
          message: "Please select your primary loan type."
        });
      }
    } else if (!data.service) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["service"],
        message: "Please select a service."
      });
    }
  });

export type LeadPayload = z.infer<typeof leadSchema>;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatINR(amount: number): string {
  return "₹" + Math.round(amount).toLocaleString("en-IN");
}

function formatIST(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata"
  }).format(date);
}

function getClientIp(req: VercelRequest): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.length > 0) {
    return forwarded.split(",")[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0].trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

function isRateLimited(ip: string, now = Date.now()): boolean {
  // Note: In-memory throttling resets on serverless cold starts.
  // Upgrade to Upstash Redis if persistent global limits are needed.
  const cutoff = now - RATE_LIMIT_WINDOW_MS;

  if (rateLimitStore.size > 500) {
    for (const [key, timestamps] of rateLimitStore.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) rateLimitStore.delete(key);
      else rateLimitStore.set(key, fresh);
    }
  }

  const recent = (rateLimitStore.get(ip) || []).filter((ts) => ts > cutoff);
  if (recent.length >= RATE_LIMIT_MAX) {
    rateLimitStore.set(ip, recent);
    return true;
  }

  recent.push(now);
  rateLimitStore.set(ip, recent);
  return false;
}

export function buildLeadEmail(lead: LeadPayload, submittedAt = new Date()) {
  const isPriority = lead.harassment === "Yes";
  const isEligibility = lead.source === "eligibility";
  const timestamp = formatIST(submittedAt);
  const fullPhone = `+91 ${lead.phone}`;
  const waHref = `https://wa.me/91${lead.phone}?text=${encodeURIComponent(
    `Hi ${lead.fullName}, this is Cleardebt Solutions following up on your debt relief enquiry.`
  )}`;

  const hasCalcValues =
    typeof lead.creditCardDebt === "number" ||
    typeof lead.personalLoanDebt === "number";
  const ccDebt = lead.creditCardDebt ?? 0;
  const plDebt = lead.personalLoanDebt ?? 0;
  const combinedDebt = ccDebt + plDebt;

  const subjectPrefix = isPriority ? "[PRIORITY] " : "";
  const subjectLabel = isEligibility
    ? `${lead.debtBracket || "Debt Enquiry"} - ${lead.loanType || "Eligibility"}`
    : lead.service || "Service Callback";
  const subject = `${subjectPrefix}New Lead: ${lead.fullName} (${subjectLabel})`;

  const rows: Array<[string, string]> = [
    ["Form Source", isEligibility ? "Hero Eligibility Form" : "Service Callback Modal"],
    ["Full Name", lead.fullName],
    ["Mobile Number", fullPhone],
    ["Submitted At (IST)", timestamp]
  ];

  if (isEligibility) {
    if (lead.debtBracket) rows.push(["Total Unsecured Debt", lead.debtBracket]);
    if (lead.loanType) rows.push(["Primary Loan Type", lead.loanType]);
    if (lead.harassment) {
      rows.push([
        "Facing Harassment?",
        isPriority ? "YES - Priority Anti-Harassment" : "No"
      ]);
    }
  } else if (lead.service) {
    rows.push(["Requested Service", lead.service]);
  }

  if (hasCalcValues && combinedDebt > 0) {
    rows.push(["Calculator - Credit Card", formatINR(ccDebt)]);
    rows.push(["Calculator - Personal Loan", formatINR(plDebt)]);
    rows.push(["Calculator - Combined Total", formatINR(combinedDebt)]);
  }

  const text = [
    "New Lead - Cleardebt Solutions",
    "================================",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    "",
    `Call: tel:+91${lead.phone}`,
    `Reply on WhatsApp: ${waHref}`
  ].join("\n");

  const tableRowsHtml = rows
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#526277;font-size:14px;width:42%;">${escapeHtml(label)}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#0b1f3a;font-size:14px;font-weight:600;">${escapeHtml(value)}</td>
        </tr>`
    )
    .join("");

  const badgeHtml = isPriority
    ? `<span style="display:inline-block;background:#dc2626;color:#ffffff;font-size:11px;font-weight:700;letter-spacing:0.5px;padding:4px 10px;border-radius:999px;margin-bottom:10px;">PRIORITY: HARASSMENT REPORTED</span>`
    : `<span style="display:inline-block;background:rgba(16,185,129,0.2);color:#6ee7b7;font-size:11px;font-weight:700;letter-spacing:0.5px;padding:4px 10px;border-radius:999px;margin-bottom:10px;">NEW WEBSITE ENQUIRY</span>`;

  const html = `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f4f7fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1e293b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #dce4ee;border-radius:10px;overflow:hidden;">
      <tr>
        <td style="background:#0b1f3a;padding:22px 24px;color:#ffffff;">
          ${badgeHtml}
          <h1 style="margin:0;font-size:20px;line-height:1.3;">${escapeHtml(lead.fullName)}</h1>
          <p style="margin:6px 0 0;color:#cbd5e1;font-size:14px;">${escapeHtml(subjectLabel)} &bull; ${escapeHtml(timestamp)} IST</p>
        </td>
      </tr>
      <tr>
        <td style="padding:20px 24px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
            ${tableRowsHtml}
          </table>
          <div style="margin-top:22px;text-align:left;">
            <a href="tel:+91${lead.phone}" style="display:inline-block;background:#0b1f3a;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:10px 18px;border-radius:8px;margin-right:10px;">Call ${escapeHtml(fullPhone)}</a>
            <a href="${escapeHtml(waHref)}" style="display:inline-block;background:#16a34a;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:10px 18px;border-radius:8px;">Reply on WhatsApp</a>
          </div>
        </td>
      </tr>
      <tr>
        <td style="background:#f8fafc;padding:14px 24px;border-top:1px solid #e2e8f0;color:#64748b;font-size:12px;">
          Sent automatically from the Cleardebt Solutions website lead form.
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}

function parseBody(req: VercelRequest): unknown {
  if (typeof req.body === "string") {
    return JSON.parse(req.body);
  }
  return req.body;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }

  let rawBody: unknown;
  try {
    rawBody = parseBody(req);
  } catch {
    return res.status(400).json({ ok: false, error: "Invalid JSON payload." });
  }

  const parsed = leadSchema.safeParse(rawBody);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] || "form");
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    const firstMessage =
      parsed.error.issues[0]?.message || "Please check your details and try again.";
    return res.status(400).json({ ok: false, error: firstMessage, fieldErrors });
  }

  const lead = parsed.data;

  // Silently accept honeypot bot submissions
  if (lead.website && lead.website.trim().length > 0) {
    return res.status(200).json({ ok: true });
  }

  const clientIp = getClientIp(req);
  if (isRateLimited(clientIp)) {
    return res.status(429).json({
      ok: false,
      error: "Too many requests. Please wait a few minutes or call/WhatsApp us directly."
    });
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("Missing RESEND_API_KEY environment variable.");
    return res.status(503).json({
      ok: false,
      error:
        "Email service is not configured yet. Please call or WhatsApp us at +91 87439 34408."
    });
  }

  const fromEmail = process.env.LEAD_FROM_EMAIL || DEFAULT_FROM_EMAIL;
  const toEmails = (process.env.LEAD_TO_EMAIL || DEFAULT_TO_EMAIL)
    .split(",")
    .map((addr) => addr.trim())
    .filter(Boolean);

  if (toEmails.length === 0) {
    console.error("LEAD_TO_EMAIL is empty.");
    return res.status(503).json({
      ok: false,
      error:
        "Email service is not configured yet. Please call or WhatsApp us at +91 87439 34408."
    });
  }

  const { subject, text, html } = buildLeadEmail(lead);
  const resend = new Resend(apiKey);

  try {
    const { error } = await resend.emails.send({
      from: fromEmail,
      to: toEmails,
      subject,
      text,
      html
    });

    if (error) {
      console.error("Resend delivery error:", error);
      return res.status(502).json({
        ok: false,
        error:
          "Could not send your enquiry right now. Please try again or WhatsApp us at +91 87439 34408."
      });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Unexpected Resend failure:", err);
    return res.status(502).json({
      ok: false,
      error:
        "Could not send your enquiry right now. Please try again or WhatsApp us at +91 87439 34408."
    });
  }
}
