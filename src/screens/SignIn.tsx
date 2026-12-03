import { useEffect, useRef, useState } from "react"
import { ArrowLeft, ArrowRight, CalendarRange, Loader2, MailCheck, MessageSquareText, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input, Label } from "@/components/ui/form"
import { api, ApiError, type ApiUser } from "@/lib/api"
import { track } from "@/lib/analytics"
import { cn } from "@/lib/utils"

const UCHICAGO = /^[^@\s]+@uchicago\.edu$/i
const CODE_LEN = 6

export function SignIn({ onSignedIn }: { onSignedIn: (user: ApiUser, isNew: boolean) => void }) {
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-6 py-14 lg:grid-cols-[1.2fr_1fr] lg:items-center">
      <div className="space-y-6">
        <span className="inline-block -rotate-2 rounded-base border-2 border-border bg-warn px-3 py-1 text-sm font-heading shadow-shadow">
          Student-built · not an official University tool
        </span>
        <h1 className="text-5xl leading-[1.05] font-heading md:text-6xl">
          The course planner for UChicago students,
          <br />
          <span className="bg-main px-2 [box-decoration-break:clone]">built by UChicago students.</span>
        </h1>
        <p className="max-w-xl text-lg">
          CoursePlanner builds a multi-quarter course of study from the College Catalog for your entering year, flags
          problems early, and shows what other students say about each course.
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { icon: CalendarRange, title: "Plan grid", text: "Every quarter, every requirement" },
            { icon: ShieldCheck, title: "Flags, not fixes", text: "Prereqs, offerings, workload" },
            { icon: MessageSquareText, title: "Student feedback", text: "Hours and key terms, never rankings" },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-base border-2 border-border bg-secondary-background p-4 shadow-shadow">
              <Icon className="mb-2 size-6" />
              <div className="font-heading">{title}</div>
              <div className="text-sm">{text}</div>
            </div>
          ))}
        </div>
      </div>
      <SignInCard onSignedIn={onSignedIn} />
    </div>
  )
}

function SignInCard({ onSignedIn }: { onSignedIn: (user: ApiUser, isNew: boolean) => void }) {
  const [step, setStep] = useState<"email" | "code">("email")
  const [email, setEmail] = useState("")
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const [devAnyCode, setDevAnyCode] = useState(false)
  const codeRef = useRef<HTMLInputElement>(null)
  const valid = UCHICAGO.test(email.trim())

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown(cooldown - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  const sendCode = async (resend: boolean) => {
    setBusy(true)
    setError(null)
    try {
      const res = await api.requestCode(email.trim())
      setDevAnyCode(Boolean(res.devAnyCode))
      track.event("signin_code_requested", { resend })
      setStep("code")
      setCode("")
      setCooldown(60)
      setTimeout(() => codeRef.current?.focus(), 0)
    } catch (e) {
      const err = e as ApiError
      if (err.code === "too_soon") {
        setStep("code")
        setCooldown(Number(err.data.retryAfter) || 60)
      } else {
        setError(
          err.code === "invalid_email"
            ? "Use your @uchicago.edu email address."
            : err.code === "too_many_requests"
              ? "Too many codes requested. Try again in an hour."
              : "Couldn't send the code. Try again.",
        )
      }
      track.event("signin_code_failed", { reason: err.code ?? "network" })
    } finally {
      setBusy(false)
    }
  }

  const verify = async (value: string) => {
    setBusy(true)
    setError(null)
    try {
      const { user, isNew } = await api.verifyCode(email.trim(), value)
      track.event("signin_completed", { is_new_user: isNew })
      onSignedIn(user, isNew)
    } catch (e) {
      const err = e as ApiError
      track.event("signin_code_failed", { reason: err.code ?? "network" })
      setCode("")
      setError(
        err.code === "wrong_code"
          ? `That code isn't right. ${err.data.attemptsLeft} ${err.data.attemptsLeft === 1 ? "try" : "tries"} left.`
          : (err.message ?? "Something went wrong."),
      )
      codeRef.current?.focus()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      {step === "email" ? (
        <>
          <CardHeader>
            <CardTitle className="text-2xl">Sign in</CardTitle>
            <CardDescription>We'll email you a 6-digit code. Only @uchicago.edu addresses can sign in.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault()
                if (valid && !busy) sendCode(false)
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="email">UChicago email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="cnetid@uchicago.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  data-private
                />
                {email && !valid && <p className="text-sm font-heading">Use your @uchicago.edu address.</p>}
                {error && <ErrorBox>{error}</ErrorBox>}
              </div>
              <Button type="submit" className="w-full" disabled={!valid || busy}>
                {busy ? <Loader2 className="animate-spin" /> : null} Email me a code <ArrowRight />
              </Button>
              <p className="text-xs">
                Not an official degree audit. Your profile and plans are never shown to other students or shared with the
                College.
              </p>
            </form>
          </CardContent>
        </>
      ) : (
        <>
          <CardHeader>
            <div className="mb-1 flex size-11 items-center justify-center rounded-base border-2 border-border bg-ok">
              <MailCheck className="size-6" />
            </div>
            <CardTitle className="text-2xl">Check your email</CardTitle>
            <CardDescription>
              We sent a code to <span className="font-heading" data-private>{email.trim().toLowerCase()}</span>. It
              expires in 10 minutes.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault()
                if (code.length === CODE_LEN && !busy) verify(code)
              }}
            >
              {devAnyCode && (
                <p className="rounded-base border-2 border-dashed border-border bg-warn px-3 py-2 text-sm font-heading">
                  Dev mode: email isn't set up yet, so any 6-digit code signs you in.
                </p>
              )}
              <Label htmlFor="code">6-digit code</Label>
              <CodeInput
                inputRef={codeRef}
                value={code}
                disabled={busy}
                onChange={(v) => {
                  setCode(v)
                  if (v.length === CODE_LEN) verify(v)
                }}
              />
              {error && <ErrorBox>{error}</ErrorBox>}
              <Button type="submit" className="w-full" disabled={code.length !== CODE_LEN || busy}>
                {busy ? <Loader2 className="animate-spin" /> : null} Verify and sign in
              </Button>
              <div className="flex items-center justify-between text-sm">
                <button
                  type="button"
                  className="flex cursor-pointer items-center gap-1 font-heading underline-offset-4 hover:underline"
                  onClick={() => {
                    setStep("email")
                    setError(null)
                  }}
                >
                  <ArrowLeft className="size-4" /> Use a different email
                </button>
                <button
                  type="button"
                  disabled={cooldown > 0 || busy}
                  className="cursor-pointer font-heading underline-offset-4 hover:underline disabled:cursor-default disabled:opacity-50 disabled:no-underline"
                  onClick={() => sendCode(true)}
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
                </button>
              </div>
            </form>
          </CardContent>
        </>
      )}
    </Card>
  )
}

/** One real input (so paste and iOS/Android one-time-code autofill work) drawn as six boxes. */
function CodeInput({
  value,
  onChange,
  disabled,
  inputRef,
}: {
  value: string
  onChange: (v: string) => void
  disabled?: boolean
  inputRef: React.RefObject<HTMLInputElement | null>
}) {
  const [focused, setFocused] = useState(false)
  return (
    <div className="relative" onClick={() => inputRef.current?.focus()}>
      <input
        ref={inputRef}
        id="code"
        value={value}
        disabled={disabled}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={CODE_LEN}
        aria-label="6-digit code"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, CODE_LEN))}
        className="absolute inset-0 h-full w-full opacity-0"
      />
      <div className="grid grid-cols-6 gap-2" aria-hidden>
        {Array.from({ length: CODE_LEN }, (_, i) => {
          const active = focused && (i === value.length || (i === CODE_LEN - 1 && value.length === CODE_LEN))
          return (
            <div
              key={i}
              className={cn(
                "flex h-14 items-center justify-center rounded-base border-2 border-border bg-secondary-background text-2xl font-heading transition-all",
                value[i] ? "bg-main shadow-shadow" : "",
                active && "ring-2 ring-black ring-offset-2",
              )}
            >
              {value[i] ?? ""}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function ErrorBox({ children }: { children: React.ReactNode }) {
  return <p className="rounded-base border-2 border-border bg-bad/40 px-3 py-2 text-sm font-heading">{children}</p>
}
