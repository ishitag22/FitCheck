import {
  CAREER_CTA_RE,
  CAREER_LANGUAGE_RE,
  DETECTION_THRESHOLD,
  JOB_SECTIONS,
  JOB_URL_RE,
  MAX_JOB_TEXT
} from "~src/core/constants"
import type { DetectionResult, JobPageData, PageKind } from "~src/types"

const clean = (value: string) => value.replace(/\s+/g, " ").trim()

function getVisibleText(root: ParentNode): string {
  const clone = (root instanceof HTMLElement ? root : document.body).cloneNode(
    true
  ) as HTMLElement
  clone
    .querySelectorAll(
      "script,style,noscript,svg,nav,[role='navigation'],footer,[role='contentinfo'],[aria-hidden='true'],[hidden]"
    )
    .forEach((node) => node.remove())
  if (root === document.body)
    clone.querySelectorAll("header").forEach((node) => node.remove())
  return (clone.innerText || clone.textContent || "")
    .replace(/[\t ]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

function countJobPostingStructuredData(): number {
  return Array.from(
    document.querySelectorAll('script[type="application/ld+json"]')
  ).reduce((count, script) => {
    try {
      const parsed = JSON.parse(script.textContent || "") as unknown
      const records = Array.isArray(parsed) ? parsed : [parsed]
      return count + records.reduce((recordCount, record) => {
        if (!record || typeof record !== "object") return recordCount
        const values = [
          record,
          ...("@graph" in record && Array.isArray(record["@graph"])
            ? record["@graph"]
            : [])
        ]
        return recordCount + values.filter((value) => {
          if (!value || typeof value !== "object" || !("@type" in value))
            return false
          const type = value["@type"]
          const isJobType = (item: unknown) =>
            typeof item === "string" && /(?:^|[/#])JobPosting$/i.test(item)
          return Array.isArray(type) ? type.some(isJobType) : isJobType(type)
        }).length
      }, 0)
    } catch {
      return count
    }
  }, 0)
}

function countRoleLinks(): number {
  const paths = new Set<string>()
  for (const link of Array.from(document.querySelectorAll<HTMLAnchorElement>("a[href]"))) {
    const label = clean(link.innerText || link.textContent || "")
    if (label.length < 8 || label.length > 120 || !link.getClientRects().length)
      continue
    try {
      const path = new URL(link.href, location.href).pathname
      if (JOB_URL_RE.test(path)) paths.add(path)
    } catch {
      // Ignore malformed links and keep scanning the page.
    }
  }
  return paths.size
}

function getCompanyName(): string {
  for (const script of Array.from(
    document.querySelectorAll('script[type="application/ld+json"]')
  )) {
    try {
      const parsed = JSON.parse(script.textContent || "") as unknown
      const records = Array.isArray(parsed) ? parsed : [parsed]
      for (const record of records) {
        if (!record || typeof record !== "object") continue
        const values = [
          record,
          ...("@graph" in record && Array.isArray(record["@graph"])
            ? record["@graph"]
            : [])
        ]
        for (const value of values) {
          if (!value || typeof value !== "object") continue
          const type = value["@type"]
          const isJob =
            type === "JobPosting" ||
            (Array.isArray(type) && type.includes("JobPosting"))
          const employer = value["hiringOrganization"]
          if (
            isJob &&
            employer &&
            typeof employer === "object" &&
            "name" in employer &&
            typeof employer.name === "string"
          )
            return clean(employer.name)
        }
      }
    } catch {
      // Ignore invalid structured data and keep using visible page content.
    }
  }
  const microdata = document.querySelector<HTMLElement>(
    '[itemprop="hiringOrganization"] [itemprop="name"], [itemprop="hiringOrganization"]'
  )
  return clean(microdata?.textContent || "") || "Not identified"
}

function getSections(root: ParentNode): JobPageData["sections"] {
  const headings = Array.from(
    root.querySelectorAll("h1,h2,h3,h4,[role='heading']")
  )
  const sections: JobPageData["sections"] = []
  for (const heading of headings) {
    const label = clean(heading.textContent || "")
    if (
      !label ||
      !Object.values(JOB_SECTIONS).some((pattern) => pattern.test(label))
    )
      continue
    const chunks: string[] = []
    let node = heading.nextElementSibling
    while (
      node &&
      !node.matches("h1,h2,h3,h4,[role='heading']") &&
      chunks.join(" ").length < 3_500
    ) {
      const text = ((node as HTMLElement).innerText || node.textContent || "")
        .replace(/[\t ]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
      if (text) chunks.push(text)
      node = node.nextElementSibling
    }
    const text = chunks.join("\n").slice(0, 3_500)
    if (text) sections.push({ heading: label, text })
  }
  return sections.slice(0, 8)
}

export function detectJobPage(): DetectionResult {
  const body = document.body
  if (!body)
    return { isJobPage: false, confidence: 0, kind: "unknown", reasons: [] }

  const urlMatch = JOB_URL_RE.test(location.pathname)
  const structuredJobCount = countJobPostingStructuredData()
  const text = getVisibleText(
    document.querySelector("main,[role='main'],article") || body
  ).slice(0, MAX_JOB_TEXT)
  const lower = text.toLowerCase()
  const h1 = document.querySelector("main h1,article h1,[role='main'] h1,h1")
  const headings = Array.from(
    document.querySelectorAll(
      "main h2,main h3,article h2,article h3,[role='main'] h2,[role='main'] h3,h2,h3"
    )
  )
  const sectionHits = headings.filter((node) =>
    Object.values(JOB_SECTIONS).some((pattern) =>
      pattern.test(clean(node.textContent || ""))
    )
  ).length
  const applicationActions = Array.from(
    document.querySelectorAll("a,button,[role='button']")
  ).filter((node) =>
    /\b(apply|submit application|apply now)\b/i.test(node.textContent || "")
  ).length
  const title = clean(h1?.textContent || "")
  const specificRoleTitle =
    title.length >= 8 &&
    !/\b(?:career(?:s)?|job search|search results|open(?:ing)?s?|opportunities|current roles|join our team)\b/i.test(
      title
    ) &&
    /\b(?:engineer(?:ing)?|developer|analyst|designer|scientist|architect|consultant|specialist|manager|director|coordinator|administrator|technician|recruiter|accountant|attorney|nurse|researcher|product owner|project manager|sales representative|account executive|customer success|intern)\b/i.test(
      title
    )
  const jobDescriptionSignal =
    /\b(?:responsibilities|qualifications|requirements|minimum qualifications|preferred qualifications|what you(?:'ll| will) do|what you(?:'ll| will) need|job description|role overview|about the role|must have|years? of experience|bachelor'?s|master'?s|degree|full.?time|part.?time|hybrid|remote)\b/i.test(
      lower
    )
  const pageHeadings = Array.from(
    document.querySelectorAll("main h1,main h2,main h3,article h1,article h2,article h3,[role='main'] h1,[role='main'] h2,[role='main'] h3")
  ).map((node) => clean(node.textContent || ""))
  const pageLabels = `${document.title} ${title} ${pageHeadings.join(" ")}`
  const careerHeadingSignal = CAREER_LANGUAGE_RE.test(pageLabels)
  const careerTextSignal = CAREER_LANGUAGE_RE.test(lower)
  const careerActionCount = Array.from(
    document.querySelectorAll("main a,main button,article a,article button,[role='main'] a,[role='main'] button")
  ).filter((node) => CAREER_CTA_RE.test(clean(node.textContent || ""))).length
  const roleLinkCount = countRoleLinks()
  const careerRelated =
    (urlMatch && (careerHeadingSignal || careerTextSignal || careerActionCount > 0 || roleLinkCount > 0)) ||
    (careerHeadingSignal && (careerActionCount > 0 || roleLinkCount > 0)) ||
    (careerActionCount > 0 && careerTextSignal)
  const reasons: string[] = []
  let score = 0

  if (urlMatch) {
    score += 17
    reasons.push("The page URL looks like a job posting")
  }
  if (structuredJobCount > 0) {
    score += 35
    reasons.push("The page declares structured job posting data")
  }
  if (title && title.length >= 5 && title.length <= 110) {
    score += 12
    reasons.push("The page has a clear job title")
  }
  if (sectionHits >= 1) {
    score += 18
    reasons.push("It contains a job description section")
  }
  if (sectionHits >= 2) {
    score += 14
    reasons.push("It contains multiple role requirement sections")
  }
  if (
    /\b(full.?time|part.?time|contract|internship|on.?site|hybrid|remote)\b/i.test(
      lower
    )
  ) {
    score += 8
    reasons.push("It mentions an employment arrangement")
  }
  if (
    /\b(years? of experience|bachelor'?s|master'?s|degree|years? experience)\b/i.test(
      lower
    )
  ) {
    score += 8
    reasons.push("It mentions experience or education qualifications")
  }
  if (applicationActions === 1) {
    score += 13
    reasons.push("It has an application action")
  }
  if (applicationActions > 1) {
    score -= 12
    reasons.push("Several application actions suggest a job results page")
  }
  if (careerRelated) {
    score += 20
    reasons.push("The page contains career, hiring, or opportunity signals")
  }
  if (careerActionCount > 0) {
    score += 12
    reasons.push("It links to job searches, open roles, or career opportunities")
  }
  if (roleLinkCount >= 2) {
    score += 12
    reasons.push("It links to multiple role or position pages")
  }

  const roleDetailSignal =
    structuredJobCount === 0 &&
    specificRoleTitle &&
    (sectionHits > 0 || (urlMatch && jobDescriptionSignal && applicationActions > 0))
  if (roleDetailSignal) {
    score += 18
    reasons.push("The page has a specific role title and job description details")
  }

  const isDetail =
    structuredJobCount === 1 ||
    roleDetailSignal ||
    (score >= DETECTION_THRESHOLD && (urlMatch || applicationActions === 1))
  const isListing =
    structuredJobCount > 1 ||
    (!isDetail && applicationActions > 2 && sectionHits < 2) ||
    (!isDetail && careerRelated && roleLinkCount >= 2 && applicationActions !== 1) ||
    (!isDetail && careerRelated && careerActionCount > 0 && applicationActions === 0)
  const kind: PageKind = isDetail
    ? "job-detail"
    : isListing
      ? "job-listing"
      : careerRelated
        ? "job-listing"
        : score >= 28
          ? "unknown"
          : "not-job"
  const confidence = Math.max(0, Math.min(96, score))
  return { isJobPage: kind === "job-detail", confidence, kind, reasons }
}

export function extractJobPage(): JobPageData {
  const root =
    document.querySelector("main,[role='main'],article") || document.body
  const detection = detectJobPage()
  const titleElement = document.querySelector(
    "main h1,article h1,[role='main'] h1,h1"
  )
  const title =
    clean(titleElement?.textContent || "") ||
    clean(document.title.replace(/\s*[|–—-].*$/, "")) ||
    "Job posting"
  const content = getVisibleText(root).slice(0, MAX_JOB_TEXT)
  const jobLocation =
    content
      .match(
        /\b(?:location|based in|position location)\s*[:\-–]?\s*([^\n]{2,90})/i
      )?.[1]
      ?.trim() || "Not found on page"
  const employmentType =
    content.match(
      /\b(full.?time|part.?time|contract(?:or)?|internship|temporary)\b/i
    )?.[0] || "Not found on page"

  return {
    url: window.location.href,
    title,
    company: getCompanyName(),
    location: jobLocation,
    employmentType,
    confidence: detection.confidence,
    pageKind: detection.kind,
    reasons: detection.reasons,
    sections: getSections(root),
    extractedText: content,
    updatedAt: Date.now()
  }
}
