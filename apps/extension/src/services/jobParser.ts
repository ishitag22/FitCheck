import type { JobPageData, StructuredJobDescription } from "~src/types"
import { PROFILE_SKILL_TERMS } from "~src/services/resume"

const normalize = (text: string) => text.replace(/\s+/g, " ").trim()
const BENEFITS = /benefit|perks|what we offer/i
const RESPONSIBILITIES = /responsibilit|what you(?:'|’)ll do|your role|day.to.day|duties/i
const PREFERRED = /preferred|nice.to.have|bonus|desired|ideal candidate/i
const REQUIRED = /qualif|requirement|minimum|must.have|what you bring|what you(?:'|’)ll need|what we(?:'|’)re looking for|what we are looking for|basic qualifications/i

function lines(text: string): string[] {
  return text.split(/\n+|(?<=[.;])\s+(?=[A-Z•*-])/)
    .map((line) => normalize(line.replace(/^\s*(?:[•*\-▪◦]+|\d+[.)])\s*/, "")))
    .filter((line) => line.length >= 12 && line.length <= 420)
}

function unique(items: string[], limit = 20): string[] {
  const seen = new Set<string>()
  return items.filter((item) => {
    const key = item.toLowerCase()
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  }).slice(0, limit)
}

export function parseJobDescription(job: JobPageData): StructuredJobDescription {
  const allText = normalize(job.extractedText)
  const requiredSections = job.sections.filter(({ heading }) => REQUIRED.test(heading) && !PREFERRED.test(heading))
  const preferredSections = job.sections.filter(({ heading }) => PREFERRED.test(heading))
  const responsibilitySections = job.sections.filter(({ heading }) => RESPONSIBILITIES.test(heading))
  const benefitSections = job.sections.filter(({ heading }) => BENEFITS.test(heading))
  const qualificationText = requiredSections.map((section) => section.text).join("\n")
  const preferredText = preferredSections.map((section) => section.text).join("\n")
  const findSkills = (text: string) => PROFILE_SKILL_TERMS.filter((skill) => {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, "i").test(text)
  })
  const requiredSkills = findSkills(qualificationText)
  const preferredSkills = unique(findSkills(preferredText).filter((skill) => !requiredSkills.includes(skill)))
  const experience = (qualificationText.match(/\b(?:at least\s+|minimum of\s+)?\d{1,2}\+?\s+years?\s+(?:of\s+)?(?:relevant\s+)?experience\b/i) || allText.match(/\b(?:at least\s+|minimum of\s+)?\d{1,2}\+?\s+years?\s+(?:of\s+)?(?:relevant\s+)?experience\b/i))?.[0] || null
  const education = (qualificationText.match(/\b(?:bachelor(?:'s)?|master(?:'s)?|ph\.?d\.?|doctorate|associate(?:'s)?|diploma|degree)\b[^.;\n]{0,100}/i) || allText.match(/\b(?:bachelor(?:'s)?|master(?:'s)?|ph\.?d\.?|doctorate|associate(?:'s)?|diploma|degree)\b[^.;\n]{0,100}/i))?.[0] || null
  const salary = allText.match(/(?:[$€£₹]\s?\d[\d,.]*(?:\s?[-–to]+\s?[$€£₹]?\s?\d[\d,.]*)?\s?(?:k|K)?(?:\s?(?:\/|per)\s?(?:year|annum|month|hour|hr))?|\b\d[\d,.]*\s?(?:USD|EUR|GBP|INR)\s?(?:[-–]\s?\d[\d,.]*\s?(?:USD|EUR|GBP|INR))?)/i)?.[0] || null
  const eligibility = allText.match(/[^.\n]{0,100}\b(?:work authorization|authorized to work|eligible to work|visa sponsorship|citizenship|security clearance|relocation required|must be located)\b[^.\n]{0,140}/i)
  const otherRequirements = unique([
    ...(eligibility ? [normalize(eligibility[0])] : []),
    ...requiredSections.flatMap(({ text }) => lines(text).filter((line) => /\b(?:must|required|eligible|authorized|license|certification|clearance|relocat|travel)\b/i.test(line)))
  ], 12)
  return {
    title: job.title,
    company: job.company,
    location: job.location && !/not found/i.test(job.location) ? job.location : null,
    employmentType: job.employmentType && !/not found/i.test(job.employmentType) ? job.employmentType : null,
    experience,
    education: education ? normalize(education) : null,
    requiredSkills,
    preferredSkills,
    responsibilities: unique(responsibilitySections.flatMap(({ text }) => lines(text))),
    qualifications: unique(requiredSections.flatMap(({ text }) => lines(text))),
    benefits: unique(benefitSections.flatMap(({ text }) => lines(text))),
    salary,
    otherRequirements
  }
}
