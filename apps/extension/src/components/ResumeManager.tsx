import { useEffect, useRef, useState } from "react"

import {
  deleteCandidateResume,
  loadCandidateProfile,
  MAX_RESUME_BYTES,
  PROFILE_STORAGE_KEY,
  parseAndSaveResume
} from "~src/services/resume"
import type { CandidateProfile } from "~src/types/resume"

function formatSize(bytes: number): string {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function EvidenceList({
  title,
  items,
  empty
}: {
  title: string
  items: string[]
  empty: string
}) {
  return (
    <section className="resume-evidence">
      <h3>{title}</h3>
      {items.length ? (
        <ul>
          {items.map((item, index) => (
            <li key={`${title}-${index}`}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="resume-subtle">{empty}</p>
      )}
    </section>
  )
}

export default function ResumeManager() {
  const [profile, setProfile] = useState<CandidateProfile | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [loadError, setLoadError] = useState("")
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let active = true
    let profileChangedWhileLoading = false
    const onStorageChanged = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string
    ) => {
      if (areaName !== "local" || !(PROFILE_STORAGE_KEY in changes)) return
      profileChangedWhileLoading = true
      setProfile(
        (changes[PROFILE_STORAGE_KEY].newValue as CandidateProfile | undefined) ||
          null
      )
      setLoaded(true)
      setLoadError("")
    }
    chrome.storage.onChanged.addListener(onStorageChanged)
    void loadCandidateProfile()
      .then((stored) => {
        if (active && !profileChangedWhileLoading) setProfile(stored)
      })
      .catch(() => {
        if (active && !profileChangedWhileLoading)
          setLoadError(
            "FitCheck could not open local resume storage. Try refreshing the panel."
          )
      })
      .finally(() => {
        if (active && !profileChangedWhileLoading) setLoaded(true)
      })
    return () => {
      active = false
      chrome.storage.onChanged.removeListener(onStorageChanged)
    }
  }, [])

  const onFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ""
    if (!file) return
    setBusy(true)
    setError("")
    try {
      const parsed = await parseAndSaveResume(file)
      setProfile(parsed)
    } catch (parseError) {
      setError(
        parseError instanceof Error
          ? parseError.message
          : "FitCheck could not read this file."
      )
    } finally {
      setBusy(false)
    }
  }

  const removeResume = async () => {
    if (
      !window.confirm(
        "Delete the saved resume and its extracted text from this device?"
      )
    )
      return
    setBusy(true)
    setError("")
    try {
      await deleteCandidateResume()
      setProfile(null)
    } catch (removeError) {
      setError(
        removeError instanceof Error
          ? removeError.message
          : "FitCheck could not delete the saved resume."
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="resume-workspace">
      <div className="eyebrow">YOUR PRIVATE PROFILE</div>
      <h1>Your resume</h1>
      <p className="resume-intro">
        Add a PDF to create a local candidate profile. FitCheck extracts text on
        this device. The original PDF and full extracted text stay local; an
        optional AI review can send selected evidence snippets to local Ollama.
      </p>

      {!loaded && (
        <div className="notice">
          <strong>Checking this device…</strong>
          <span>Looking for a saved resume profile.</span>
        </div>
      )}
      {loadError && (
        <div role="alert" className="resume-error">
          {loadError}
        </div>
      )}

      {loaded && !profile && (
        <div className="resume-empty">
          <div className="resume-empty-icon">↑</div>
          <h2>No resume added</h2>
          <p>
            Upload a text-based PDF resume to identify skills, education,
            experience and project clues.
          </p>
          <button
            className="primary-button"
            disabled={busy || !!loadError}
            onClick={() => inputRef.current?.click()}>
            {busy ? "Reading PDF…" : "Choose a PDF resume"}
          </button>
          <span className="resume-subtle">
            PDF only · up to {formatSize(MAX_RESUME_BYTES)} · 30 pages
          </span>
        </div>
      )}

      {profile && (
        <>
          <div className="resume-file-card">
            <div className="pdf-icon">PDF</div>
            <div className="resume-file-details">
              <strong title={profile.fileName}>{profile.fileName}</strong>
              <span>
                {profile.pageCount} {profile.pageCount === 1 ? "page" : "pages"}{" "}
                · {formatSize(profile.fileSize)}
              </span>
              <span>Saved on this device</span>
            </div>
            <span className="saved-check" aria-label="Saved">
              ✓
            </span>
          </div>

          <div className="resume-actions">
            <button
              className="secondary-button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}>
              {busy ? "Reading PDF…" : "Replace resume"}
            </button>
            <button
              className="text-button"
              disabled={busy}
              onClick={() => void removeResume()}>
              Delete
            </button>
          </div>

          <section className="resume-evidence resume-skills">
            <div className="section-title">
              <h2>Skills spotted</h2>
              <span className="count-pill">{profile.skills.length}</span>
            </div>
            {profile.skills.length ? (
              <div className="skill-chips">
                {profile.skills.map((skill) => (
                  <span className="skill-chip" key={skill}>
                    {skill}
                  </span>
                ))}
              </div>
            ) : (
              <p className="resume-subtle">
                No skills from FitCheck’s starter vocabulary were found. Your
                resume text is still saved locally.
              </p>
            )}
            <p className="resume-caption">
              These are text matches, not verified proficiency claims.
            </p>
          </section>

          <EvidenceList
            title="Education clues"
            items={profile.educationEvidence}
            empty="No common education terms found in the extracted text."
          />
          <EvidenceList
            title="Experience clues"
            items={profile.experienceEvidence}
            empty="No role titles found in the extracted text."
          />
          <EvidenceList
            title="Project clues"
            items={profile.projectEvidence}
            empty="No common project terms found in the extracted text."
          />

          <details className="raw-text resume-raw">
            <summary>View extracted resume text</summary>
            <p>{profile.extractedText}</p>
          </details>
        </>
      )}

      {error && (
        <div role="alert" className="resume-error">
          {error}
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,application/pdf"
        onChange={(event) => void onFileSelected(event)}
        hidden
      />

      <div className="disclosure resume-disclosure">
        <span className="privacy-icon">◈</span>
        <p>
          <strong>Resume stays on this device</strong>
          <br />
          The original PDF and full extracted profile are stored in browser
          storage. Optional AI review sends only selected evidence snippets to
          your local Ollama service after you request it.
        </p>
      </div>
    </section>
  )
}
