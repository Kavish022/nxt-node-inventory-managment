import { env } from "../config/env";
export async function sendPasswordReset(email: string, token: string) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return;
  const url = new URL("/reset-password", env.APP_BASE_URL);
  url.searchParams.set("token", token);
  const result = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [email],
      subject: "Reset your FlowStock password",
      text: `A password reset was requested for your FlowStock account. Open ${url} within one hour. If you did not request this, ignore this email.`,
    }),
  });
  if (!result.ok) throw new Error("Password reset email delivery failed");
}
