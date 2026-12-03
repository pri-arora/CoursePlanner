// Key-term tagging for evaluation comments (spec §8.1, §10.4–10.5).
//
// A rule-based tagger: each key term has surface patterns, and a match is checked
// for negation in the words just before it ("not very difficult", "far from an
// easy A"). A negated match either becomes the opposite term or is dropped.
// Each comment counts at most once per term.
//
// Deliberately NOT tagged: anything that praises or criticises the instructor
// as a person ("great professor", "take him"). The spec forbids ranking
// instructors or steering students toward or away from one (§10.5).

import type { KeyTerm, KeyTermCategory } from "./types"

type Rule = {
  term: string
  category: KeyTermCategory
  patterns: RegExp[]
  /** Term to record instead when the match is negated; null = drop it. Default: drop. */
  negated?: string | null
}

// Patterns run on the original text (case matters for "A" in "easy A") and use
// \b on word edges. Keep them specific: these counts are shown to students.
export const RULES: Rule[] = [
  // ── grading ────────────────────────────────────────────────────────────────
  { term: "free A", category: "grading", patterns: [/\bfree (?:A|an A)(?![a-z])/, /\bfree grade\b/i] },
  { term: "easy A", category: "grading", patterns: [/\b(?:easy|ez)[- ]A(?![a-z])/, /\beasy grade\b/i, /\bgpa (?:booster|boost)\b/i], negated: null },
  { term: "lenient grading", category: "grading", patterns: [/\blenient\b/i, /\bgenerous(?:ly)? (?:grad|curve)/i, /\bgrad(?:ing|ed|er)\b[^.]{0,25}\bgenerous\b/i] },
  { term: "harsh grading", category: "grading", patterns: [/\bharsh(?:ly)? grad/i, /\b(?:tough|strict|harsh) grader\b/i, /\bgrad(?:ing|ed)\b[^.]{0,20}\b(?:harsh|strict|brutal)\b/i, /\bgrade deflation\b/i, /\bdeflat(?:ed|ion)\b/i] },
  { term: "curved", category: "grading", patterns: [/(?<!learning )\bcurved?\b(?! ball)/i, /\bcurves\b/i], negated: "not curved" },

  // ── assessment ─────────────────────────────────────────────────────────────
  { term: "fair exams", category: "assessment", patterns: [/\b(?:exams?|tests?|midterms?|finals?)\b[^.]{0,25}\b(?:is|are|was|were)\b[^.]{0,20}\bfair\b/i, /\bfair (?:exams?|tests?)\b/i], negated: "unfair exams" },
  { term: "exams mirror psets", category: "assessment", patterns: [/\bexams?\b[^.]{0,60}\b(?:similar|same|reworded|replicat\w*|directly from|draw\w* directly)\b[^.]{0,40}\b(?:psets?|problem sets?|homework|hw|in[- ]class)\b/i] },
  { term: "problem sets", category: "assessment", patterns: [/\bp-?sets?\b/i, /\bproblem sets?\b/i, /\bhomeworks?\b/i, /\bhw\b/i] },
  { term: "papers", category: "assessment", patterns: [/\bpapers?\b/i, /\bessays?\b/i] },
  { term: "projects", category: "assessment", patterns: [/\b(?:final )?projects?\b/i] },
  { term: "exams", category: "assessment", patterns: [/\bexams?\b/i, /\bmidterms?\b/i, /\bfinals?\b(?! (?:project|paper))/i] },
  { term: "quizzes", category: "assessment", patterns: [/\bquiz(?:zes)?\b/i] },
  { term: "coding", category: "assessment", patterns: [/\bcoding\b/i, /\bprogramming\b/i, /\bpython\b/i, /\bR code\b/, /\bmatlab\b/i] },

  // ── workload ───────────────────────────────────────────────────────────────
  { term: "light workload", category: "workload", patterns: [/\blight (?:work)?load\b/i, /\blow[- ]effort\b/i, /\bnot (?:a lot|much) (?:of )?work\b/i, /\b(?:psets?|problem sets?|homework)\b[^.]{0,15}\b(?:do ?n[o']?t|dont|never) take (?:too |very |that )?long\b/i], negated: "heavy workload" },
  { term: "heavy workload", category: "workload", patterns: [/\bheavy (?:work)?load\b/i, /\ba (?:lot|ton) of work\b/i, /\btime[- ]consuming\b/i, /\bwork ?load (?:is|was) (?:heavy|intense|a lot)\b/i, /\btake(?:s)? forever\b/i], negated: "light workload" },

  // ── difficulty ─────────────────────────────────────────────────────────────
  { term: "difficult", category: "difficulty", patterns: [/\b(?:very |really |extremely |quite )?(?:difficult|challenging)\b/i, /\bhard class\b/i], negated: "manageable" },
  { term: "manageable", category: "difficulty", patterns: [/\bmanag(?:e)?able\b/i, /\bstraight ?forward\b/i, /\b(?:pretty|fairly|very|relatively) easy\b/i, /\b(?:is|are|was|were) (?:all |also )?easy\b/i, /\beasier than\b/i], negated: "difficult" },
  { term: "proof-based", category: "difficulty", patterns: [/\bproof[- –]?based\b/i, /\b(?:lots of|many|all) (?:the )?proofs\b/i, /\bproofs?\b[^.]{0,20}\bcomplicated\b/i, /\brigorous\b/i] },
  { term: "prerequisites matter", category: "difficulty", patterns: [/\bpre[- –]?req(?:uisite)?s?\b[^.]{0,40}\bfor a reason\b/i, /\b(?:need|should have|recommend having)\b[^.]{0,40}\b(?:background|grasp|pre[- –]?req)/i, /\bhard time following\b/i] },
  { term: "prerequisites not needed", category: "difficulty", patterns: [/\b(?:did not|didn't|without)\b[^.]{0,20}\bpre[- –]?req(?:uisite)?s?\b[^.]{0,40}\b(?:do well|fine|manageable|still)\b/i, /\bno background\b/i] },

  // ── pace and structure ─────────────────────────────────────────────────────
  { term: "slow pace", category: "pace", patterns: [/\b(?:too |very |a bit |kind of )slow\b/i, /\bslow[- ]paced\b/i], negated: null },
  { term: "fast pace", category: "pace", patterns: [/\bfast[- ]paced\b/i, /\bmoves? (?:too |very )?(?:fast|quickly)\b/i, /\brushed\b/i], negated: null },
  { term: "repetitive", category: "pace", patterns: [/\brepetitive\b/i, /\brepeated (?:the same )?lectures?\b/i, /\bsame lecture\b/i] },
  { term: "no posted notes", category: "logistics", patterns: [/\b(?:doesn't|does not|don't|didn't|no|never) (?:post|upload|share)?\s*(?:lecture )?(?:notes|slides)\b/i] },
  { term: "office hours", category: "logistics", patterns: [/\boffice hours\b/i, /\bOH\b/] },
  { term: "rarely offered", category: "logistics", patterns: [/\bonly offered every \w+ years?\b/i, /\brarely offered\b/i, /\bnot offered often\b/i] },
]

const NEGATORS = /\b(?:not|never|no|isn't|wasn't|aren't|weren't|don't|doesn't|didn't|hardly|barely|nothing|far from|n't)\b|n't\b/i

/** Words just before the match in the same clause, e.g. "the class is not very " */
function isNegated(text: string, index: number): boolean {
  const before = text.slice(Math.max(0, index - 30), index)
  const clause = before.split(/[.;!?,]|\bbut\b|\bhowever\b/i).at(-1) ?? ""
  // only the last three words count ("not very difficult", but not "not … and difficult")
  const lastWords = clause.trim().split(/\s+/).slice(-3).join(" ")
  return NEGATORS.test(lastWords)
}

export type TagMatch = { term: string; category: KeyTermCategory; comment: number; snippet: string }

/** Every match with a short snippet. For local debugging only; snippets are comment text. */
export function tagCommentsVerbose(comments: string[]): TagMatch[] {
  const out: TagMatch[] = []
  comments.forEach((text, ci) => {
    const seen = new Set<string>()
    for (const rule of RULES) {
      for (const re of rule.patterns) {
        const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g")
        for (const m of text.matchAll(g)) {
          const neg = isNegated(text, m.index!)
          const term = neg ? (rule.negated === undefined ? null : rule.negated) : rule.term
          if (!term || seen.has(term)) continue
          seen.add(term)
          out.push({
            term,
            category: (RULES.find((r) => r.term === term)?.category ?? rule.category) as KeyTermCategory,
            comment: ci,
            snippet: text.slice(Math.max(0, m.index! - 30), m.index! + m[0].length + 30),
          })
        }
      }
    }
  })
  return out
}

/** Key terms with how many comments mention each, most frequent first. */
export function tagComments(comments: string[]): KeyTerm[] {
  const counts = new Map<string, KeyTerm>()
  for (const m of tagCommentsVerbose(comments)) {
    const k = counts.get(m.term) ?? { term: m.term, category: m.category, count: 0 }
    k.count++
    counts.set(m.term, k)
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.term.localeCompare(b.term))
}

/** Add up key terms from several evaluations of the same course. */
export function mergeKeyTerms(lists: KeyTerm[][]): KeyTerm[] {
  const m = new Map<string, KeyTerm>()
  for (const k of lists.flat()) {
    const e = m.get(k.term)
    if (e) e.count += k.count
    else m.set(k.term, { ...k })
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.term.localeCompare(b.term))
}
