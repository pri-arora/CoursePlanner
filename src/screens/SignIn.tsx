import { useState } from "react"
import { ArrowRight, CalendarRange, MessageSquareText, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input, Label } from "@/components/ui/form"
import { track } from "@/lib/analytics"

export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [email, setEmail] = useState("")
  const [sent, setSent] = useState(false)
  const valid = /^[^@\s]+@uchicago\.edu$/i.test(email.trim())

  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-6 py-14 lg:grid-cols-[1.2fr_1fr] lg:items-center">
      <div className="space-y-6">
        <span className="inline-block -rotate-2 rounded-base border-2 border-border bg-warn px-3 py-1 text-sm font-heading shadow-shadow">
          For UChicago College students
        </span>
        <h1 className="text-5xl leading-[1.05] font-heading md:text-6xl">
          Plan every quarter.
          <br />
          <span className="bg-main px-2">Check every prereq.</span>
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

      <Card className="bg-secondary-background">
        <CardHeader>
          <CardTitle className="text-2xl">Sign in</CardTitle>
          <CardDescription>We'll email you a sign-in link. Only @uchicago.edu addresses can sign in.</CardDescription>
        </CardHeader>
        <CardContent>
          {sent ? (
            <div className="space-y-4">
              <div className="rounded-base border-2 border-border bg-ok p-4 font-heading">Check your inbox for a link.</div>
              <Button className="w-full" onClick={onSignedIn}>
                Continue (demo) <ArrowRight />
              </Button>
            </div>
          ) : (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault()
                if (!valid) return
                track.event("signin_started", { method: "uchicago_email" })
                setSent(true)
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="email">UChicago email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="cnetid@uchicago.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  data-private
                />
                {email && !valid && <p className="text-sm text-bad font-heading">Use your @uchicago.edu address.</p>}
              </div>
              <Button type="submit" className="w-full" disabled={!valid}>
                Email me a link <ArrowRight />
              </Button>
              <p className="text-xs">
                Not an official degree audit. Your profile and plans are never shown to other students or shared with the
                College.
              </p>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
