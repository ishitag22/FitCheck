export type BadgeStatus =
  | "idle"
  | "loading"
  | "strong"
  | "moderate"
  | "weak"

export interface DetectionResult {
  isJobPage: boolean
  confidence: number
  reasons: string[]
}

export interface JobInfo {
  title: string
  company: string
  location: string

  requiredSkills: string[]
  preferredSkills: string[]

  experience: string

  responsibilities: string[]

  qualifications: string[]
}