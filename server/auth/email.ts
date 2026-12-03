// Sends the sign-in code. Uses Resend (https://resend.com) when RESEND_API_KEY is set;
// otherwise prints the code to the API console so local development works without email.

export type Mailer = (to: string, code: string) => Promise<void>

export function createMailer(env = process.env): Mailer {
  const key = env.RESEND_API_KEY
  const from = env.EMAIL_FROM ?? "CoursePlanner <onboarding@resend.dev>"

  if (!key) {
    if (env.NODE_ENV === "production") throw new Error("RESEND_API_KEY must be set in production")
    return async (to, code) => {
      console.log(`\n[auth] (dev) sign-in code for ${to}: ${code}\n`)
    }
  }

  return async (to, code) => {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `${code} is your CoursePlanner code`,
        text: [
          `Your CoursePlanner sign-in code is ${code}.`,
          "",
          "It expires in 10 minutes. If you didn't ask for it, you can ignore this email.",
        ].join("\n"),
      }),
    })
    if (!res.ok) throw new Error(`Resend error ${res.status}: ${await res.text()}`)
  }
}
