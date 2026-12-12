import * as pdfjsLib from "pdfjs-dist"

import type { CandidateProfile } from "~src/types/resume"

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "npm:pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString()

export const MAX_RESUME_BYTES = 10 * 1024 * 1024
const MAX_PDF_PAGES = 30
const MAX_EXTRACTED_CHARACTERS = 80_000
export const PROFILE_STORAGE_KEY = "fitcheck.resume.profile"
const DATABASE_NAME = "fitcheck-private"
const DATABASE_VERSION = 1
const RESUME_STORE = "documents"

export const PROFILE_SKILL_TERMS = [
  "JavaScript",
  "TypeScript",
  "Python",
  "Java",
  "C++",
  "C#",
  "Golang",
  "Rust",
  "SQL",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "Redis",
  "React",
  "Angular",
  "Vue",
  "Node.js",
  "Express",
  "NestJS",
  "Next.js",
  "HTML",
  "CSS",
  "Tailwind CSS",
  "AWS",
  "Azure",
  "GCP",
  "Docker",
  "Kubernetes",
  "Terraform",
  "Git",
  "Linux",
  "REST APIs",
  "GraphQL",
  "Excel",
  "Power BI",
  "Tableau",
  "pandas",
  "NumPy",
  "scikit-learn",
  "TensorFlow",
  "PyTorch",
  "Machine Learning",
  "Data Analysis",
  "Data Engineering",
  "Product Management",
  "Figma",
  "UX Research",
  "Agile",
  "Scrum",
  "Jira",
  "CI/CD",
  "Salesforce",
  "Communication",
  "Project Management",
  "Financial Analysis",
  "Accounting",
  "SEO",
  "Content Strategy"
]

const EDUCATION_PATTERN =
  /\b(bachelor|master|ph\.?d|doctorate|b\.?s\.?c?\.?|m\.?s\.?c?\.?|b\.?tech|m\.?tech|mba|university|college|institute|diploma)\b/i
const EXPERIENCE_PATTERN =
  /\b(engineer|developer|designer|analyst|manager|consultant|intern|specialist|lead|director|coordinator|scientist|architect|associate)\b/i
const PROJECT_PATTERN =
  /\b(project|built|developed|designed|implemented|created|launched|github)\b/i

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

function linesFrom(text: string): string[] {
  return text
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length >= 8 && line.length <= 240)
}

function findEvidence(lines: string[], pattern: RegExp, limit = 6): string[] {
  return lines.filter((line) => pattern.test(line)).slice(0, limit)
}

function findSkills(text: string): string[] {
  const normalized = text.toLowerCase()
  return PROFILE_SKILL_TERMS.filter((skill) => {
    if (skill === "Golang") return /\bgolang\b|\bgo programming\b/i.test(text)
    const term = escapeRegex(skill.toLowerCase())
    return new RegExp(`(^|[^a-z0-9])${term}($|[^a-z0-9])`, "i").test(normalized)
  }).slice(0, 40)
}

function openResumeDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(RESUME_STORE))
        request.result.createObjectStore(RESUME_STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () =>
      reject(request.error || new Error("Could not open local resume storage."))
    request.onblocked = () =>
      reject(
        new Error(
          "Resume storage is busy. Close other FitCheck panels and try again."
        )
      )
  })
}

async function saveOriginalPdf(file: File): Promise<void> {
  await writeOriginalPdf(file)
}

async function writeOriginalPdf(file: Blob | null): Promise<void> {
  const database = await openResumeDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(RESUME_STORE, "readwrite")
      const store = transaction.objectStore(RESUME_STORE)
      if (file) store.put(file, "latest")
      else store.delete("latest")
      transaction.oncomplete = () => resolve()
      transaction.onerror = () =>
        reject(
          transaction.error ||
            new Error("Could not update the saved PDF on this device.")
        )
      transaction.onabort = () =>
        reject(transaction.error || new Error("Updating the PDF was cancelled."))
    })
  } finally {
    database.close()
  }
}

async function loadOriginalPdf(): Promise<Blob | null> {
  const database = await openResumeDatabase()
  try {
    return await new Promise<Blob | null>((resolve, reject) => {
      const request = database
        .transaction(RESUME_STORE, "readonly")
        .objectStore(RESUME_STORE)
        .get("latest")
      request.onsuccess = () =>
        resolve(request.result instanceof Blob ? request.result : null)
      request.onerror = () =>
        reject(request.error || new Error("Could not read the saved PDF."))
    })
  } finally {
    database.close()
  }
}

export async function loadCandidateProfile(): Promise<CandidateProfile | null> {
  const stored = await chrome.storage.local.get(PROFILE_STORAGE_KEY)
  return (stored[PROFILE_STORAGE_KEY] as CandidateProfile | undefined) || null
}

export async function deleteCandidateResume(): Promise<void> {
  const previousProfile = await loadCandidateProfile()
  await chrome.storage.local.remove(PROFILE_STORAGE_KEY)
  try {
    await writeOriginalPdf(null)
  } catch (error) {
    try {
      if (previousProfile)
        await chrome.storage.local.set({ [PROFILE_STORAGE_KEY]: previousProfile })
    } catch {
      throw new Error("The resume could not be deleted and its profile could not be restored. Refresh FitCheck and check the saved resume state.")
    }
    throw new Error(
      error instanceof Error
        ? `The resume profile was restored, but the saved PDF could not be deleted: ${error.message}`
        : "The resume profile was restored, but the saved PDF could not be deleted."
    )
  }
}

export async function parseAndSaveResume(
  file: File
): Promise<CandidateProfile> {
  if (!/\.pdf$/i.test(file.name))
    throw new Error("Choose a PDF resume. DOCX files are not supported yet.")
  if (file.size === 0) throw new Error("This file is empty.")
  if (file.size > MAX_RESUME_BYTES)
    throw new Error("The PDF is larger than 10 MB. Choose a smaller file.")

  const bytes = new Uint8Array(await file.arrayBuffer())
  const signature = new TextDecoder().decode(bytes.subarray(0, 5))
  if (signature !== "%PDF-")
    throw new Error("This file does not look like a valid PDF.")

  let loadingTask: ReturnType<typeof pdfjsLib.getDocument> | undefined
  let profile: CandidateProfile
  try {
    loadingTask = pdfjsLib.getDocument({
      data: bytes,
      isEvalSupported: false,
      enableXfa: false
    })
    const pdf = await loadingTask.promise
    if (pdf.numPages > MAX_PDF_PAGES)
      throw new Error(
        `This PDF has ${pdf.numPages} pages. FitCheck currently supports up to ${MAX_PDF_PAGES} pages.`
      )

    const pages: string[] = []
    let characterCount = 0
    for (
      let pageNumber = 1;
      pageNumber <= pdf.numPages && characterCount < MAX_EXTRACTED_CHARACTERS;
      pageNumber += 1
    ) {
      const page = await pdf.getPage(pageNumber)
      const content = await page.getTextContent()
      const pageText = content.items
        .map((item) => {
          if (!("str" in item)) return ""
          return `${item.str}${item.hasEOL ? "\n" : " "}`
        })
        .join("")
      pages.push(pageText)
      characterCount += pageText.length
      page.cleanup()
    }

    const extractedText = pages
      .join("\n")
      .replace(/[\t ]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
      .slice(0, MAX_EXTRACTED_CHARACTERS)
    if (extractedText.length < 40)
      throw new Error(
        "No selectable text was found. Scanned image-only PDFs are not supported yet."
      )

    const lines = linesFrom(extractedText)
    profile = {
      fileName: file.name,
      fileSize: file.size,
      pageCount: pdf.numPages,
      uploadedAt: Date.now(),
      extractedText,
      skills: findSkills(extractedText),
      educationEvidence: findEvidence(lines, EDUCATION_PATTERN),
      experienceEvidence: findEvidence(lines, EXPERIENCE_PATTERN),
      projectEvidence: findEvidence(lines, PROJECT_PATTERN)
    }

  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.startsWith("This PDF has") ||
        error.message.startsWith("No selectable text"))
    )
      throw error
    throw new Error(
      "FitCheck could not read this PDF. It may be damaged, encrypted, or use unsupported features."
    )
  } finally {
    if (loadingTask) await loadingTask.destroy().catch(() => undefined)
  }

  const [previousPdf, previousProfile] = await Promise.all([
    loadOriginalPdf(),
    loadCandidateProfile()
  ])
  await saveOriginalPdf(file)
  try {
    await chrome.storage.local.set({ [PROFILE_STORAGE_KEY]: profile })
  } catch (error) {
    try {
      await writeOriginalPdf(previousPdf)
      if (previousProfile)
        await chrome.storage.local.set({ [PROFILE_STORAGE_KEY]: previousProfile })
      else await chrome.storage.local.remove(PROFILE_STORAGE_KEY)
    } catch {
      throw new Error("The resume could not be replaced, and FitCheck could not restore the previous saved files. Refresh the panel and check the saved resume state.")
    }
    throw new Error(
      error instanceof Error
        ? `The previous resume was restored, but FitCheck could not save the new profile: ${error.message}`
        : "The previous resume was restored, but FitCheck could not save the new profile."
    )
  }
  return profile
}
