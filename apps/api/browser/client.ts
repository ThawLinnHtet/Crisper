import { createAuthClient } from "@neon/auth";
async function main() {
  const { url } = await (await fetch("./config")).json();
  const auth = createAuthClient(url);
  const challenge = new URLSearchParams(location.search).get("challenge");
  const form = document.querySelector("form")!;
  const status = document.querySelector("p")!;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const [email, password] = Array.from(
      form.querySelectorAll("input"),
      (i) => i.value,
    );
    status.textContent = "Signing in…";
    try {
      const result =
        (e.submitter as HTMLButtonElement).value === "register"
          ? await auth.signUp.email({
              email,
              password,
              name: email.split("@")[0],
            })
          : await auth.signIn.email({ email, password });
      if (result.error) throw Error(result.error.message);
      const session = await auth.token();
      if (!session.data?.token)
        throw Error("Verify your email, then sign in again.");
      const response = await fetch("./handoff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challenge, token: session.data.token }),
      });
      if (!response.ok)
        throw Error("Could not open Crisper. Try signing in again.");
      const { code } = await response.json();
      await auth.signOut();
      form.remove();
      const link = document.createElement("a");
      link.href = "crisper://auth?code=" + encodeURIComponent(code);
      link.textContent = "Return to Crisper";
      status.replaceChildren(link);
      location.assign(link.href);
    } catch (err) {
      status.textContent = err instanceof Error ? err.message : "Try again.";
    }
  };
}
main().catch(
  () =>
    (document.querySelector("p")!.textContent =
      "Sign-in unavailable. Try again later."),
);
