import type { JobPageData } from "~src/types"
import type { CandidateProfile } from "~src/types/resume"
import { parseJobDescription } from "~src/services/jobParser"
import { analyzeFit } from "~src/services/matcher"

const API = "http://127.0.0.1:4174"

export type AiVerdict =
  | "strong_match"
  | "moderate_match"
  | "low_match"
  | "not_eligible"
  | "insufficient_information"

export type AiReview = {
  fitScore: number
  verdict: AiVerdict
  breakdown: {
    technicalSkills: number
    experience: number
    responsibilities: number
    education: number
    preferredSkills: number
  }
  matchedSkills: Array<{
    skill: string
    evidence: string
    matchType: "strong" | "partial"
  }>
  missingSkills: Array<{
    skill: string
    importance: "required" | "preferred" | "unspecified"
  }>
  experienceAnalysis: {
    required: string
    candidate: string
    assessment: "match" | "partial_match" | "gap" | "unknown"
    evidence: string
  }
  matchedRequirements: Array<{ requirement: string; evidence: string }>
  unmatchedRequirements: Array<{
    requirement: string
    importance: "required" | "preferred" | "unknown"
    status: "gap" | "unknown"
  }>
  eligibilityConcerns: Array<{
    requirement: string
    candidateEvidence: string
    assessment: "possible_mismatch" | "unknown"
    reason: string
  }>
  redFlags: Array<{ claim: string; evidence: string }>
  resumeSuggestions: Array<{
    section: string
    suggestion: string
    reason: string
  }>
  recommendation: {
    action:
      | "apply"
      | "apply_with_improvements"
      | "consider_carefully"
      | "not_eligible"
      | "need_more_information"
    reason: string
  }
  summary: string
  reasoning: string[]
}

export type AiStatus = {
  provider: string
  available: boolean
  model: string
  dataFlow: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isText(value: unknown, maxLength = 1000): value is string {
  return typeof value === "string" && value.length <= maxLength
}

function isTextArray(value: unknown, maxItems: number): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= maxItems &&
    value.every((item) => isText(item, 500))
  )
}

function isRecordArray(
  value: unknown,
  maxItems: number,
  keys: Record<string, (item: unknown) => boolean>
): boolean {
  return (
    Array.isArray(value) &&
    value.length <= maxItems &&
    value.every(
      (item) =>
        isRecord(item) &&
        Object.entries(keys).every(([key, validate]) => validate(item[key]))
    )
  )
}

function isScore(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 100
}

function parseAiReview(value: unknown): AiReview {
  const verdicts: AiVerdict[] = [
    "strong_match",
    "moderate_match",
    "low_match",
    "not_eligible",
    "insufficient_information"
  ]
  const actions = [
    "apply",
    "apply_with_improvements",
    "consider_carefully",
    "not_eligible",
    "need_more_information"
  ]
  const breakdownKeys = [
    "technicalSkills",
    "experience",
    "responsibilities",
    "education",
    "preferredSkills"
  ]
  if (
    !isRecord(value) ||
    !isScore(value.fitScore) ||
    !verdicts.includes(value.verdict as AiVerdict) ||
    !isRecord(value.breakdown) ||
    !breakdownKeys.every((key) => isScore(value.breakdown[key])) ||
    !isRecordArray(value.matchedSkills, 5, {
      skill: (item) => isText(item, 100),
      evidence: (item) => isText(item, 700),
      matchType: (item) => item === "strong" || item === "partial"
    }) ||
    !isRecordArray(value.missingSkills, 5, {
      skill: (item) => isText(item, 100),
      importance: (item) =>
        ["required", "preferred", "unspecified"].includes(String(item))
    }) ||
    !isRecord(value.experienceAnalysis) ||
    !isText(value.experienceAnalysis.required, 200) ||
    !isText(value.experienceAnalysis.candidate, 200) ||
    !["match", "partial_match", "gap", "unknown"].includes(
      String(value.experienceAnalysis.assessment)
    ) ||
    !isText(value.experienceAnalysis.evidence, 700) ||
    !isRecordArray(value.matchedRequirements, 3, {
      requirement: (item) => isText(item, 500),
      evidence: (item) => isText(item, 700)
    }) ||
    !isRecordArray(value.unmatchedRequirements, 3, {
      requirement: (item) => isText(item, 500),
      importance: (item) => ["required", "preferred", "unknown"].includes(String(item)),
      status: (item) => item === "gap" || item === "unknown"
    }) ||
    !isRecordArray(value.eligibilityConcerns, 2, {
      requirement: (item) => isText(item, 500),
      candidateEvidence: (item) => isText(item, 700),
      assessment: (item) => item === "possible_mismatch" || item === "unknown",
      reason: (item) => isText(item, 500)
    }) ||
    !isRecordArray(value.redFlags, 2, {
      claim: (item) => isText(item, 500),
      evidence: (item) => isText(item, 700)
    }) ||
    !isRecordArray(value.resumeSuggestions, 3, {
      section: (item) => isText(item, 100),
      suggestion: (item) => isText(item, 500),
      reason: (item) => isText(item, 500)
    }) ||
    !isRecord(value.recommendation) ||
    !actions.includes(String(value.recommendation.action)) ||
    !isText(value.recommendation.reason, 700) ||
    !isText(value.summary, 1000) ||
    !isTextArray(value.reasoning, 3)
  ) {
    throw new Error("The local AI service returned an invalid analysis. Try again.")
  }
  return value as unknown as AiReview
}

export async function getAiStatus(): Promise<AiStatus> {
  const response = await fetch(`${API}/api/config`, {
    signal: AbortSignal.timeout(2500)
  })
  if (!response.ok) {
    let detail = ""
    try {
      const payload: unknown = await response.json()
      if (isRecord(payload) && typeof payload.error === "string") detail = ` ${payload.error}`
    } catch {}
    throw new Error(`Local AI API returned HTTP ${response.status}.${detail}`)
  }
  const status: unknown = await response.json()
  if (
    !isRecord(status) ||
    typeof status.available !== "boolean" ||
    typeof status.provider !== "string" ||
    typeof status.model !== "string" ||
    typeof status.dataFlow !== "string"
  ) {
    throw new Error("The local AI service returned an invalid status.")
  }
  return status as AiStatus
}

function buildJobEvidence(job: JobPageData): string {
  const structured = parseJobDescription(job)
  return JSON.stringify({
    title: structured.title,
    experience: structured.experience,
    education: structured.education,
    requiredSkills: structured.requiredSkills.slice(0, 12),
    preferredSkills: structured.preferredSkills.slice(0, 12),
    responsibilities: structured.responsibilities.slice(0, 3),
    qualifications: structured.qualifications.slice(0, 3),
    otherRequirements: structured.otherRequirements.slice(0, 6),
    visibleJobText: job.extractedText.slice(0, 3200)
  })
}

function buildResumeEvidence(profile: CandidateProfile): string {
  return JSON.stringify({
    skills: profile.skills.slice(0, 25),
    educationEvidence: profile.educationEvidence.slice(0, 3),
    experienceEvidence: profile.experienceEvidence.slice(0, 3),
    projectEvidence: profile.projectEvidence.slice(0, 3)
  }).slice(0, 5000)
}

function buildLocalAssessment(job: JobPageData, profile: CandidateProfile) {
  const analysis = analyzeFit(job, profile)
  const structured = parseJobDescription(job)
  const educationCheck = analysis.checks.find((check) => check.title === "Education")
  const educationStatus = !educationCheck
    ? "not_required"
    : educationCheck.status === "evidenced"
      ? "met"
      : educationCheck.status === "not-found"
        ? "gap"
        : "unknown"
  const educationContext = job.sections
    .filter(({ heading }) => /qualif|requirement|education/i.test(heading))
    .map(({ text }) => text)
    .join(" ")
  return {
    skills: analysis.skills,
    educationStatus,
    educationRequirement: structured.education || "",
    educationDetail: educationCheck?.detail || "",
    educationEvidence: profile.educationEvidence.find((item) => item.trim()) || "",
    educationMandatory: /\b(required|must|minimum|mandatory)\b/i.test(educationContext),
    suggestions: analysis.suggestions.slice(0, 3)
  }
}

export async function requestAiReview(
  job: JobPageData,
  profile: CandidateProfile
): Promise<AiReview> {
  const response = await fetch(`${API}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(45_000),
    body: JSON.stringify({
      job: buildJobEvidence(job),
      resume: buildResumeEvidence(profile),
      localAssessment: buildLocalAssessment(job, profile)
    })
  })
  const payload: unknown = await response.json()
  if (!response.ok) {
    const error = isRecord(payload) && typeof payload.error === "string"
      ? payload.error
      : "AI review failed."
    throw new Error(error)
  }
  if (!isRecord(payload) || !("result" in payload))
    throw new Error("The local AI service returned an invalid analysis. Try again.")
  return parseAiReview(payload.result)
}
