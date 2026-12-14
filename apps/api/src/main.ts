import "dotenv/config";
import { createApp } from "./app";
import { invitedEmails } from "./invitations";
invitedEmails();
if (
  process.env.NODE_ENV === "production" &&
  (process.env.AUTH_MODE !== "neon" ||
    !process.env.NEON_AUTH_BASE_URL ||
    !process.env.NEON_AUTH_JWKS_URL)
)
  throw Error("Configure managed Neon Auth before deploying.");
createApp().then((app) =>
  app.listen(Number(process.env.PORT || 3000), process.env.HOST || "127.0.0.1"),
);
