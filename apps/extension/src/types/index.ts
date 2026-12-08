export type PageKind = "job-detail" | "job-listing" | "not-job" | "unknown"

export interface DetectionResult {
  isJobPage: boolean
  confidence: number
  kind: PageKind
  reasons: string[]
}

export interface JobPageData {
  url: string
  title: string
  company: string
  location: string
  employmentType: string
  confidence: number
  pageKind: PageKind
  reasons: string[]
  sections: Array<{ heading: string; text: string }>
  extractedText: string
  updatedAt: number
}

export interface StructuredJobDescription {
  title: string
  company: string
  location: string | null
  employmentType: string | null
  experience: string | null
  education: string | null
  requiredSkills: string[]
  preferredSkills: string[]
  responsibilities: string[]
  qualifications: string[]
  benefits: string[]
  salary: string | null
  otherRequirements: string[]
}

export type ExtensionMessage =
  | { type: "ANALYZE_PAGE" }
  | { type: "OPEN_PANEL" }
  | { type: "CLOSE_PANEL" }
  | { type: "JOB_PAGE_UPDATED"; payload: JobPageData }
