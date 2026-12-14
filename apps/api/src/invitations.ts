import { ForbiddenException } from "@nestjs/common";
import { z } from "zod";

// Unset means standard access. An explicitly empty list admits nobody.
export function invitedEmails(value = process.env.CRISPER_INVITED_EMAILS) {
  if (value === undefined) return null;
  const entries = value
    .split(/[,\n]/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (!entries.every((s) => z.email().safeParse(s).success))
    throw new Error("Invalid CRISPER_INVITED_EMAILS configuration.");
  return new Set(entries);
}

export function hasAccess(email: string) {
  return invitedEmails()?.has(email.toLowerCase()) ?? true;
}

export function requireInvitation(email: string) {
  if (!hasAccess(email))
    throw new ForbiddenException(
      "This preview is limited to invited email addresses.",
    );
}
