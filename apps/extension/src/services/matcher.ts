import { PROFILE_SKILL_TERMS } from "~src/services/resume"
import { parseJobDescription } from "~src/services/jobParser"
import type { JobPageData } from "~src/types"
import type { CandidateProfile } from "~src/types/resume"

export interface SkillEvidence {
  skill: string
  priority: "required" | "preferred" | "other"
  status: "found" | "not-found"
}

export interface ReviewCheck {
  title: string
  status: "evidenced" | "not-found" | "review"
  detail: string
}

export interface FitAnalysis {
  score: number | null
  verdict: string
  summary: string
  measuredDimensions: string[]
  skills: SkillEvidence[]
  checks: ReviewCheck[]
  concerns: string[]
  suggestions: string[]
}

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const hasTerm = (text: string, term: string) =>
  new RegExp(`(^|[^a-z0-9])${escapeRegex(term)}($|[^a-z0-9])`, "i").test(text)

function degreeLevel(text: string): number | null {
  if (/\b(ph\.?d|doctorate)\b/i.test(text)) return 4
  if (/\b(master'?s|mba|m\.?s\.?c?\.?)\b/i.test(text)) return 3
  if (/\b(bachelor'?s|b\.?s\.?c?\.?|b\.?tech|undergraduate)\b/i.test(text))
    return 2
  if (/\b(associate'?s|diploma)\b/i.test(text)) return 1
  return null
}

function formatDegree(level: number): string {
  return (
    ["", "associate or diploma", "bachelor’s", "master’s", "doctoral"][level] ||
    "degree"
  )
}

function requiredExperience(text: string): number | null {
  const match = text.match(
    /(?:at least|minimum of|required(?:ly)?\s*)?\s*(\d{1,2})\s*\+?\s*years?\s+(?:of\s+)?(?:relevant\s+)?experience/i
  )
  return match ? Number(match[1]) : null
}

function candidateExperience(text: string): number | null {
  const match = text.match(
    /(\d{1,2})\s*\+?\s*years?\s+(?:of\s+)?(?:relevant\s+)?experience/i
  )
  return match ? Number(match[1]) : null
}

function getSkills(
  job: JobPageData,
  candidate: CandidateProfile
): SkillEvidence[] {
  const structured = parseJobDescription(job)
  const candidateSkills = new Set(
    candidate.skills.map((skill) => skill.toLowerCase())
  )
  const detected = PROFILE_SKILL_TERMS.filter((skill) =>
    hasTerm(job.extractedText, skill)
  )
  return detected.map((skill) => {
    const priority = structured.requiredSkills.some((item) => item.toLowerCase() === skill.toLowerCase())
      ? "required"
      : structured.preferredSkills.some((item) => item.toLowerCase() === skill.toLowerCase())
        ? "preferred"
        : "other"
    return {
      skill,
      priority,
      status: candidateSkills.has(skill.toLowerCase()) ? "found" : "not-found"
    }
  })
}

export function analyzeFit(
  job: JobPageData,
  candidate: CandidateProfile
): FitAnalysis {
  const structured = parseJobDescription(job)
  const skills = getSkills(job, candidate)
  const candidateText = candidate.extractedText
  const checks: ReviewCheck[] = []
  const concerns: string[] = []
  const suggestions: string[] = []
  const explicitEligibilityGaps: string[] = []
  const dimensionScores: Array<{
    name: string
    weight: number
    score: number
  }> = []

  if (skills.length) {
    const weights = skills.map((skill) =>
      skill.priority === "required" ? 3 : skill.priority === "preferred" ? 1 : 1
    )
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0)
    const foundWeight = skills.reduce(
      (sum, skill, index) =>
        sum + (skill.status === "found" ? weights[index] : 0),
      0
    )
    dimensionScores.push({
      name: "skills",
      weight: 0.5,
      score: Math.round((foundWeight / totalWeight) * 100)
    })
    const foundSkills = skills
      .filter((skill) => skill.status === "found")
      .map((skill) => skill.skill)
    const missingSkills = skills
      .filter((skill) => skill.status === "not-found")
      .map((skill) => skill.skill)
    checks.push({
      title: "Job skills",
      status:
        missingSkills.length === 0
          ? "evidenced"
          : foundSkills.length
            ? "review"
            : "not-found",
      detail: `${foundSkills.length} of ${skills.length} listed skills appear in the resume text.`
    })
    if (missingSkills.length)
      suggestions.push(
        `Check whether you have used ${missingSkills.slice(0, 5).join(", ")}. If so, make that evidence easier to find in your resume.`
      )
  }

  const requiredYears = requiredExperience(structured.experience || job.extractedText)
  const candidateYears = candidateExperience(candidateText)
  if (requiredYears !== null) {
    if (candidateYears !== null) {
      const experienceScore = Math.min(
        100,
        Math.round((candidateYears / Math.max(requiredYears, 1)) * 100)
      )
      dimensionScores.push({
        name: "explicit years of experience",
        weight: 0.3,
        score: experienceScore
      })
      checks.push({
        title: "Experience duration",
        status: candidateYears >= requiredYears ? "evidenced" : "not-found",
        detail: `The posting asks for ${requiredYears}+ years; the resume text states ${candidateYears} years.`
      })
      if (candidateYears < requiredYears) {
        const concern = `The resume text states ${candidateYears} years, below the ${requiredYears}+ years requested. Verify the dates and relevant experience before deciding.`
        concerns.push(concern)
        explicitEligibilityGaps.push("experience duration")
      }
    } else {
      checks.push({
        title: "Experience duration",
        status: "review",
        detail: `The posting asks for ${requiredYears}+ years. FitCheck could not verify a total from the resume text.`
      })
    }
  }

  const requiredDegree = degreeLevel(structured.education || job.extractedText)
  const candidateDegree = degreeLevel(candidateText)
  if (requiredDegree !== null) {
    if (candidateDegree !== null) {
      const degreeMet = candidateDegree >= requiredDegree
      dimensionScores.push({
        name: "education level",
        weight: 0.2,
        score: degreeMet ? 100 : 0
      })
      checks.push({
        title: "Education",
        status: degreeMet ? "evidenced" : "not-found",
        detail: `The posting mentions ${formatDegree(requiredDegree)} education; the resume text mentions ${formatDegree(candidateDegree)} education.`
      })
      if (!degreeMet) {
        concerns.push(
          "The education level found in the resume is below the level mentioned in the posting. Check whether equivalent experience is accepted."
        )
        explicitEligibilityGaps.push("education level")
      }
    } else {
      checks.push({
        title: "Education",
        status: "review",
        detail: `The posting mentions ${formatDegree(requiredDegree)} education. FitCheck did not find a degree level in the resume text.`
      })
    }
  }

  for (const requirement of structured.otherRequirements.slice(0, 5))
    checks.push({
      title: "Requirement to verify",
      status: "review",
      detail: `Review this posting condition: “${requirement}”. FitCheck cannot confirm it from resume text.`
    })

  if (structured.location)
    checks.push({
      title: "Location fit",
      status: "review",
      detail: `The posting lists ${structured.location}. FitCheck does not know your location or relocation preferences.`
    })
  if (structured.employmentType)
    checks.push({
      title: "Employment type",
      status: "review",
      detail: `The role is listed as ${structured.employmentType}. Confirm that it matches your preferences.`
    })

  if (
    /\b(entry[- ]level|junior)\b/i.test(job.extractedText) &&
    /\b(?:5|6|7|8|9|10)\+?\s+years?\b/i.test(job.extractedText)
  ) {
    concerns.push(
      "The posting describes an entry-level or junior role and also mentions 5+ years of experience. Confirm how these requirements apply."
    )
  }
  if (
    /\b(application fee|pay to apply|purchase (?:your )?equipment|buy gift cards|send (?:a )?bank transfer)\b/i.test(
      job.extractedText
    )
  ) {
    concerns.push(
      "The posting text appears to request money or an unusual purchase. Verify the employer and application process before sharing information."
    )
  }

  const score = dimensionScores.length
    ? Math.round(
        dimensionScores.reduce(
          (sum, item) => sum + item.score * item.weight,
          0
        ) / dimensionScores.reduce((sum, item) => sum + item.weight, 0)
      )
    : null
  const verdict =
    score === null
      ? "More evidence needed"
      : explicitEligibilityGaps.length > 0
        ? "Possible eligibility gap"
        : score >= 80
          ? "Strong resume evidence"
          : score >= 50
            ? "Some alignment found"
            : "Limited evidence found"
  const unknownCount = checks.filter(
    (check) => check.status === "review"
  ).length
  const summary =
    score === null
      ? "FitCheck could not find enough comparable requirements in both documents to estimate evidence coverage."
      : explicitEligibilityGaps.length > 0
        ? `The resume text appears below a stated ${explicitEligibilityGaps.join(" and ")} threshold. The score shows text evidence coverage and does not decide eligibility; check the concern below. ${unknownCount ? `${unknownCount} other condition${unknownCount === 1 ? " needs" : "s need"} your review.` : "Verify the requirement before deciding."}`
        : `${dimensionScores.length} requirement group${dimensionScores.length === 1 ? " was" : "s were"} measurable from text. ${unknownCount ? `${unknownCount} other condition${unknownCount === 1 ? " needs" : "s need"} your review.` : "Review the evidence below before deciding."}`

  return {
    score,
    verdict,
    summary,
    measuredDimensions: dimensionScores.map((dimension) => dimension.name),
    skills,
    checks,
    concerns,
    suggestions
  }
}
