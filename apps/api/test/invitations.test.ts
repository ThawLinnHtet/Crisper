import { test } from "node:test";
import assert from "node:assert/strict";
import { ForbiddenException } from "@nestjs/common";
import { invitedEmails, hasAccess } from "../src/invitations";
import { Auth } from "../src/auth";

test("private access rejects uninvited logins and signups before contacting Neon", async () => {
  const previous = process.env.CRISPER_INVITED_EMAILS;
  try {
    delete process.env.CRISPER_INVITED_EMAILS;
    assert.equal(hasAccess("one@example.org"), true);
    process.env.CRISPER_INVITED_EMAILS = " One@Example.org, two@example.org ";
    assert.equal(hasAccess("one@example.org"), true);
    assert.equal(hasAccess("one+alias@example.org"), false);
    const auth = new Auth();
    const body = { email: "three@example.org", password: "test-only" };
    await assert.rejects(auth.register(body), ForbiddenException);
    await assert.rejects(auth.login(body), ForbiddenException);
    assert.throws(() => invitedEmails("*"), /Invalid/);
    process.env.CRISPER_INVITED_EMAILS = "  ";
    assert.equal(hasAccess("one@example.org"), false);
  } finally {
    if (previous === undefined) delete process.env.CRISPER_INVITED_EMAILS;
    else process.env.CRISPER_INVITED_EMAILS = previous;
  }
});
