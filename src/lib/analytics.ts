import posthog from "posthog-js"

const key = import.meta.env.VITE_POSTHOG_KEY as string | undefined
const host = (import.meta.env.VITE_POSTHOG_HOST as string | undefined) ?? "https://us.i.posthog.com"

export const analyticsEnabled = Boolean(key)

export function initAnalytics() {
  if (!key) {
    console.info("[analytics] VITE_POSTHOG_KEY not set; PostHog disabled")
    return
  }
  posthog.init(key, {
    api_host: host,
    // Only create person profiles once a student signs in (spec §6.3: keep data minimal).
    person_profiles: "identified_only",
    // Routes are hash-based, so pageviews are sent from track.page() instead.
    capture_pageview: false,
    capture_pageleave: true,
    session_recording: {
      // Profiles, transcripts and comments are private: never record what students type.
      maskAllInputs: true,
      maskTextSelector: "[data-private]",
    },
  })
}

/**
 * Every event the UI sends. Properties are IDs, counts and enums only:
 * never free text the student typed (chat, comments, "change this" requests).
 */
type Events = {
  signin_code_requested: { resend: boolean }
  signin_code_failed: { reason: string }
  signin_completed: { is_new_user: boolean }
  profile_saved: { majors: number; minors: number; courses_completed: number; transcript_uploaded: boolean }
  transcript_upload_started: Record<string, never>
  transcript_parsed: { courses: number; terms: number; programs: number; warnings: number }
  transcript_parse_failed: { reason: string }
  transcript_confirmed: { courses: number; edited: number; removed: number }
  evaluation_upload_started: { files: number }
  evaluation_parsed: { duplicate: boolean; likert_items: number; has_hours: boolean; key_terms: number; warnings: number }
  evaluation_rejected: { reason: string }
  plan_generated: { plan_id: string; quarters: number; courses: number }
  plan_switched: { plan_id: string }
  course_cell_opened: { course_id: string; quarter: string; has_flags: boolean }
  course_lock_toggled: { course_id: string; locked: boolean }
  comments_viewed: { course_id: string; count: number }
  change_requested: { course_id: string; request_length: number }
  suggestion_applied: { from_course_id: string; to_course_id: string; suggestion_rank: number; has_flags: boolean }
  chat_opened: Record<string, never>
  chat_message_sent: { message_length: number }
  requirement_panel_toggled: { open: boolean }
  feedback_form_opened: { course_id?: string }
  feedback_submitted: { course_id: string; difficulty: number; hours: number; work_types: string[]; has_comment: boolean }
  moderation_action: { evaluation_id: string; action: "approve" | "hide" | "delete" }
}

export const track = {
  event<E extends keyof Events>(name: E, props: Events[E]) {
    if (analyticsEnabled) posthog.capture(name, props)
    else if (import.meta.env.DEV) console.debug("[analytics]", name, props)
  },
  page(route: string) {
    if (analyticsEnabled) posthog.capture("$pageview", { $current_url: window.location.href, route })
  },
  identify(studentId: string, props: { class_year?: number }) {
    // Opaque ID only: no email or name goes to PostHog.
    if (analyticsEnabled) posthog.identify(studentId, props)
  },
  reset() {
    if (analyticsEnabled) posthog.reset()
  },
}
