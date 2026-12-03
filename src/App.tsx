import { useEffect, useState } from "react"
import { GraduationCap, LogOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SignIn } from "@/screens/SignIn"
import { Profile } from "@/screens/Profile"
import { Plan } from "@/screens/Plan"
import { Feedback } from "@/screens/Feedback"
import { Admin } from "@/screens/Admin"
import { analyticsEnabled, track } from "@/lib/analytics"
import { cn } from "@/lib/utils"

const routes = ["signin", "profile", "plan", "feedback", "admin"] as const
type Route = (typeof routes)[number]

function readRoute(): Route {
  const r = window.location.hash.replace(/^#\/?/, "") as Route
  return routes.includes(r) ? r : "signin"
}

export default function App() {
  const [route, setRoute] = useState<Route>(readRoute)

  useEffect(() => {
    const onHash = () => setRoute(readRoute())
    window.addEventListener("hashchange", onHash)
    return () => window.removeEventListener("hashchange", onHash)
  }, [])

  useEffect(() => {
    track.page(route)
  }, [route])

  const go = (r: Route) => (window.location.hash = `/${r}`)
  const signedIn = route !== "signin"

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 h-16 border-b-2 border-border bg-secondary-background">
        <div className="mx-auto flex h-full max-w-[1500px] items-center gap-6 px-6">
          <button onClick={() => go(signedIn ? "plan" : "signin")} className="flex cursor-pointer items-center gap-2">
            <span className="rounded-base border-2 border-border bg-main p-1.5 shadow-shadow">
              <GraduationCap className="size-5" />
            </span>
            <span className="text-xl font-heading">CoursePlanner</span>
          </button>
          {signedIn && (
            <nav className="flex gap-1">
              {(
                [
                  ["plan", "My plan"],
                  ["profile", "Profile"],
                  ["feedback", "Give feedback"],
                  ["admin", "Admin"],
                ] as const
              ).map(([r, label]) => (
                <button
                  key={r}
                  onClick={() => go(r)}
                  className={cn(
                    "cursor-pointer rounded-base border-2 px-3 py-1.5 text-sm font-heading",
                    route === r ? "border-border bg-main" : "border-transparent hover:border-border",
                  )}
                >
                  {label}
                </button>
              ))}
            </nav>
          )}
          <div className="ml-auto flex items-center gap-3">
            {import.meta.env.DEV && (
              <span className="hidden text-xs md:inline" title="Set VITE_POSTHOG_KEY in .env to enable">
                PostHog: {analyticsEnabled ? "on" : "off"}
              </span>
            )}
            {signedIn && (
              <Button
                variant="neutral"
                size="sm"
                onClick={() => {
                  track.reset()
                  go("signin")
                }}
              >
                <LogOut /> Sign out
              </Button>
            )}
          </div>
        </div>
      </header>

      <main>
        {route === "signin" && (
          <SignIn
            onSignedIn={() => {
              track.identify("student_demo_0001", { class_year: 2029 })
              go("profile")
            }}
          />
        )}
        {route === "profile" && <Profile onDone={() => go("plan")} />}
        {route === "plan" && <Plan />}
        {route === "feedback" && <Feedback />}
        {route === "admin" && <Admin />}
      </main>
    </div>
  )
}
