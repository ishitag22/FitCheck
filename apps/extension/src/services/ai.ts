import type { JobPageData } from "~src/types"
import type { CandidateProfile } from "~src/types/resume"
import { parseJobDescription } from "~src/services/jobParser"

const API = "http://127.0.0.1:4174"

export type AiReview = {
  recommendation: "consider_applying" | "apply_with_caveats" | "need_more_information"
  overview: string
  strengths: string[]
  gaps: string[]
  questions: string[]
  suggestions: string[]
  redFlags: string[]
}

export type AiStatus = {
  provider: string
  available: boolean
  model: string
  dataFlow: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function isStringArray(value: unknown, maxItems: number): value is string[] {
  return Array.isArray(value) && value.length <= maxItems && value.every((item) => typeof item === "string" && item.length <= 500)
}

function parseAiReview(value: unknown): AiReview {
  const recommendations = ["consider_applying", "apply_with_caveats", "need_more_information"]
  if (!isRecord(value) || !recommendations.includes(String(value.recommendation)) || typeof value.overview !== "string" || value.overview.length > 900 ||
    !isStringArray(value.strengths, 6) || !isStringArray(value.gaps, 6) || !isStringArray(value.questions, 5) ||
    !isStringArray(value.suggestions, 5) || !isStringArray(value.redFlags, 5)) {
    throw new Error("The local AI service returned an invalid review. Try again.")
  }
  return value as AiReview
}

export async function getAiStatus(): Promise<AiStatus> {
  const response = await fetch(`${API}/api/config`, { signal: AbortSignal.timeout(2500) })
  if (!response.ok) throw new Error("Could not read local AI service status.")
  const status: unknown = await response.json()
  if (!isRecord(status) || typeof status.available !== "boolean" || typeof status.provider !== "string" || typeof status.model !== "string" || typeof status.dataFlow !== "string") {
    throw new Error("The local AI service returned an invalid status.")
  }
  return status as AiStatus
}

export async function requestAiReview(job: JobPageData, profile: CandidateProfile): Promise<AiReview> {
  const jobEvidence = JSON.stringify(parseJobDescription(job), null, 2)
  const resumeEvidence = [
    `Skills: ${profile.skills.join(", ") || "Not detected"}`,
    ...profile.educationEvidence.map((item) => `Education: ${item}`),
    ...profile.experienceEvidence.map((item) => `Experience: ${item}`),
    ...profile.projectEvidence.map((item) => `Project: ${item}`)
  ].join("\n").slice(0, 12_000)
  const response = await fetch(`${API}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(95_000),
    body: JSON.stringify({ job: jobEvidence.slice(0, 12_000), resume: resumeEvidence })
  })
  const payload = await response.json()
  if (!response.ok) throw new Error(payload.error || "AI review failed.")
  return parseAiReview(payload.result)
}
