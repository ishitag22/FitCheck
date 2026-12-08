import type { JobPageData } from "~src/types"

export interface SavedJob {
  url: string
  title: string
  company: string
  location: string
  employmentType: string
  savedAt: number
}

const STORAGE_KEY = "fitcheck.saved.jobs"
const MAX_SAVED_JOBS = 100

export async function loadSavedJobs(): Promise<SavedJob[]> {
  const stored = await chrome.storage.local.get(STORAGE_KEY)
  const jobs = stored[STORAGE_KEY]
  return Array.isArray(jobs) ? jobs as SavedJob[] : []
}

export async function saveJob(job: JobPageData): Promise<SavedJob[]> {
  const jobs = await loadSavedJobs()
  const saved: SavedJob = {
    url: job.url,
    title: job.title,
    company: job.company,
    location: job.location,
    employmentType: job.employmentType,
    savedAt: Date.now()
  }
  const next = [saved, ...jobs.filter((item) => item.url !== job.url)].slice(0, MAX_SAVED_JOBS)
  await chrome.storage.local.set({ [STORAGE_KEY]: next })
  return next
}

export async function removeSavedJob(url: string): Promise<SavedJob[]> {
  const next = (await loadSavedJobs()).filter((item) => item.url !== url)
  await chrome.storage.local.set({ [STORAGE_KEY]: next })
  return next
}
