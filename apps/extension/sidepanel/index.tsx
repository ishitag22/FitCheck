import { useCallback, useEffect, useState } from "react"

import FitAnalysis from "~src/components/FitAnalysis"
import JobOverview from "~src/components/JobOverview"
import ResumeManager from "~src/components/ResumeManager"
import { loadSavedJobs, removeSavedJob, saveJob, type SavedJob } from "~src/services/savedJobs"
import type { ExtensionMessage, JobPageData } from "~src/types"

import "./style.css"

type ViewState = "loading" | "ready" | "empty" | "error"
type AnalyzeResponse = { ok?: boolean; payload?: JobPageData; error?: string }

const wait = (milliseconds: number) =>
  new Promise((resolve) => window.setTimeout(resolve, milliseconds))

async function requestPageAnalysis(
  tab: chrome.tabs.Tab
): Promise<AnalyzeResponse> {
  if (tab.id === undefined) throw new Error("Select a browser tab and try again.")
  if (/^(chrome|chrome-extension|edge|about|devtools):/i.test(tab.url || ""))
    throw new Error(
      "Chrome does not allow extensions to read this browser page. Open the job posting in a regular website tab and try again."
    )

  const sendRequest = (): Promise<AnalyzeResponse> =>
    chrome.tabs.sendMessage(tab.id!, {
      type: "ANALYZE_PAGE"
    } satisfies ExtensionMessage) as Promise<AnalyzeResponse>

  try {
    return await sendRequest()
  } catch {
    // A content script can take a moment to attach its listener after page load.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await wait(180)
      try {
        return await sendRequest()
      } catch {
        // Inject below if the listener is still missing.
      }
    }
  }

  const scripts = (chrome.runtime.getManifest().content_scripts || [])
    .flatMap((entry) => entry.js || [])
  if (!scripts.length)
    throw new Error("FitCheck’s page helper is missing. Reload the extension and try again.")

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: scripts
    })
  } catch {
    throw new Error(
      "FitCheck could not start on this page. Check that the extension has access to this site, then refresh the tab and try again."
    )
  }

  for (let attempt = 0; attempt < 12; attempt += 1) {
    await wait(150)
    try {
      return await sendRequest()
    } catch {
      // Give the injected React content script time to register its listener.
    }
  }
  throw new Error(
    "FitCheck’s page helper did not start. Refresh this tab and try again."
  )
}

function App() {
  const [job, setJob] = useState<JobPageData | null>(null)
  const [view, setView] = useState<ViewState>("loading")
  const [message, setMessage] = useState("")
  const [activeTab, setActiveTab] = useState<"job" | "resume" | "saved">("job")
  const [savedJobs, setSavedJobs] = useState<SavedJob[]>([])
  const [saveError, setSaveError] = useState("")
  const [panelError, setPanelError] = useState("")

  const closePanel = useCallback(async () => {
    try {
      const response = await chrome.runtime.sendMessage({ type: "CLOSE_PANEL" } satisfies ExtensionMessage)
      if (!response?.ok) throw new Error(response?.error || "Close action failed.")
    } catch (error) {
      setPanelError(error instanceof Error ? error.message : "Chrome could not close the FitCheck panel.")
    }
  }, [])

  const analyzeActiveTab = useCallback(async () => {
    setView("loading")
    setMessage("")
    try {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true
      })
      if (!tab?.id) throw new Error("Select a browser tab and try again.")
      const response = await requestPageAnalysis(tab)
      if (!response?.ok || !response.payload)
        throw new Error(
          "FitCheck could not read this page. Refresh it and try again."
        )
      const result = response.payload as JobPageData
      setJob(result)
      setView(result.pageKind === "not-job" ? "empty" : "ready")
    } catch (error) {
      setJob(null)
      setView("error")
      setMessage(
        error instanceof Error ? error.message : "Could not analyze this page."
      )
    }
  }, [])

  useEffect(() => {
    void analyzeActiveTab()
    void loadSavedJobs().then(setSavedJobs).catch(() => setSaveError("Could not load saved jobs."))
    const listener = (raw: unknown) => {
      const incoming = raw as ExtensionMessage
      if (incoming?.type === "JOB_PAGE_UPDATED") {
        setJob(incoming.payload)
        setView(incoming.payload.pageKind === "not-job" ? "empty" : "ready")
      }
    }
    chrome.runtime.onMessage.addListener(listener)
    return () => chrome.runtime.onMessage.removeListener(listener)
  }, [analyzeActiveTab])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target
      const editing =
        target instanceof HTMLElement &&
        (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
      if (event.key === "Escape" && !editing) void closePanel()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [closePanel])

  const isDetail = job?.pageKind === "job-detail"
  const label =
    view === "loading"
      ? "Reading page"
      : view === "error"
        ? "Page unavailable"
        : view === "empty"
          ? "No job detected"
          : isDetail
            ? "Job detail detected"
            : job?.pageKind === "job-listing"
              ? "Career or opportunity page"
              : "Page needs a closer look"

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-mark" aria-hidden="true">
          F
        </div>
        <div className="brand-copy">
          <strong>FitCheck</strong>
          <span>Know your fit before you apply.</span>
        </div>
        <button
          className="icon-button"
          onClick={() => void analyzeActiveTab()}
          aria-label="Analyze current page again"
          title="Analyze again">
          ↻
        </button>
        <button
          className="icon-button"
          onClick={() => void closePanel()}
          aria-label="Close FitCheck panel"
          title="Close panel">
          ×
        </button>
      </header>
      {panelError && <p className="panel-action-error" role="status">{panelError}</p>}

      <nav className="main-tabs" aria-label="FitCheck sections">
        <button
          className={activeTab === "job" ? "active" : ""}
          aria-current={activeTab === "job" ? "page" : undefined}
          onClick={() => setActiveTab("job")}>
          Job details
        </button>
        <button
          className={activeTab === "resume" ? "active" : ""}
          aria-current={activeTab === "resume" ? "page" : undefined}
          onClick={() => setActiveTab("resume")}>
          Your resume
        </button>
        <button
          className={activeTab === "saved" ? "active" : ""}
          aria-current={activeTab === "saved" ? "page" : undefined}
          onClick={() => setActiveTab("saved")}>
          Saved ({savedJobs.length})
        </button>
      </nav>

      {activeTab === "saved" ? (
        <section className="saved-jobs-view">
          <div className="section-title"><h2>Saved jobs</h2><span className="count-pill">{savedJobs.length}</span></div>
          {saveError && <p className="ai-review-error" role="alert">{saveError}</p>}
          {!savedJobs.length ? <div className="fit-empty"><div><strong>Your shortlist is empty</strong><p>Save a job posting to keep its details here on this device.</p></div></div> : savedJobs.map((saved) => <article className="saved-job-item" key={saved.url}>
            <div><strong>{saved.title || "Job posting"}</strong><span>{[saved.company, saved.location].filter(Boolean).join(" · ") || saved.url}</span></div>
            <div className="saved-job-actions"><a href={saved.url} target="_blank" rel="noreferrer">Open posting ↗</a><button className="text-button" onClick={() => void removeSavedJob(saved.url).then(setSavedJobs).catch(() => setSaveError("Could not remove this saved job."))}>Remove</button></div>
          </article>)}
        </section>
      ) : activeTab === "resume" ? (
        <ResumeManager />
      ) : (
        <>
          <section className="page-status" aria-live="polite">
            <span
              className={`status-dot ${view === "loading" ? "is-loading" : view === "error" ? "is-error" : isDetail ? "is-good" : "is-muted"}`}
            />
            <span>{label}</span>
            {view === "loading" && (
              <span className="status-spinner" aria-hidden="true" />
            )}
          </section>

          {view === "loading" && (
            <section className="empty-state">
              <div className="loader-ring" />
              <h1>Taking a look</h1>
              <p>FitCheck is reading the visible job page on your device.</p>
            </section>
          )}

          {view === "error" && (
            <section className="empty-state">
              <div className="empty-icon">↗</div>
              <h1>Couldn’t read this tab</h1>
              <p>{message}</p>
              <p className="muted-copy">
                Some browser pages don’t allow extensions. On a regular website,
                refresh the tab and try again.
              </p>
              <button
                className="primary-button"
                onClick={() => void analyzeActiveTab()}>
                Try again
              </button>
            </section>
          )}

          {view === "empty" && (
            <section className="empty-state">
              <div className="empty-icon">⌕</div>
              <h1>No job details found</h1>
              <p>
                Open an individual job posting and FitCheck will look for its
                title, requirements and other visible details.
              </p>
              <p className="muted-copy">
                You can still use the extension on any page. Detection is a best
                effort and may miss unusual layouts.
              </p>
              <button
                className="primary-button"
                onClick={() => void analyzeActiveTab()}>
                Analyze this page
              </button>
            </section>
          )}

          {job && view !== "loading" && view !== "error" && (
            <>
              <section className="hero">
                <div className="eyebrow">
                  {job.pageKind === "job-listing"
                    ? "CAREERS & OPPORTUNITIES"
                    : "CURRENT OPPORTUNITY"}
                </div>
                <h1>{job.title}</h1>
                <div className="company-line">{job.company}</div>
                <div className="metadata">
                  <span>⌖ {job.location}</span>
                  <span>◷ {job.employmentType}</span>
                </div>
                {job.pageKind === "job-detail" && <button className="secondary-button save-job-button" onClick={() => void saveJob(job).then((jobs) => { setSavedJobs(jobs); setSaveError("") }).catch(() => setSaveError("Could not save this job on this device."))}>{savedJobs.some((saved) => saved.url === job.url) ? "Saved ✓" : "Save job +"}</button>}
                {job.pageKind === "job-detail" && <button className="text-button open-job-button" onClick={() => void chrome.tabs.create({ url: job.url })}>Open posting ↗</button>}
                {saveError && <p className="ai-review-error" role="alert">{saveError}</p>}
              </section>

              <section className="confidence-card">
                <div className="confidence-heading">
                  <span>Page detection</span>
                  <strong>{job.confidence}%</strong>
                </div>
                <div
                  className="progress-track"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={job.confidence}>
                  <span style={{ width: `${job.confidence}%` }} />
                </div>
                <p>
                  {isDetail
                    ? "The page looks like an individual job posting."
                    : job.pageKind === "job-listing"
                      ? "This looks like a careers page, job board, or list of openings. Open a specific role for a detailed resume comparison."
                      : "Some job signals were found, but this may not be a single job post."}
                </p>
              </section>

              {job.pageKind === "job-detail" && <JobOverview job={job} />}

              {job.pageKind === "job-detail" && (
                <FitAnalysis
                  key={job.url}
                  job={job}
                  onAddResume={() => setActiveTab("resume")}
                />
              )}

              <section className="section-block">
                <div className="section-title">
                  <h2>What FitCheck found</h2>
                  <span className="count-pill">{job.sections.length}</span>
                </div>
                {job.sections.length ? (
                  <div className="findings-list">
                    {job.sections.map((section, index) => (
                      <details
                        className="finding"
                        key={`${section.heading}-${index}`}
                        open={index === 0}>
                        <summary>
                          <span className="finding-marker">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <span>{section.heading}</span>
                          <span className="chevron">⌄</span>
                        </summary>
                        <p>{section.text}</p>
                      </details>
                    ))}
                  </div>
                ) : (
                  <div className="notice">
                    <strong>No structured sections found</strong>
                    <span>
                      The page text may use an unusual layout. You can inspect
                      the extracted text below.
                    </span>
                  </div>
                )}
              </section>

              {job.reasons.length > 0 && (
                <section className="section-block evidence-block">
                  <div className="section-title">
                    <h2>Detection signals</h2>
                  </div>
                  <ul>
                    {job.reasons.map((reason) => (
                      <li key={reason}>
                        <span>✓</span>
                        {reason}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <details className="raw-text">
                <summary>View extracted page text</summary>
                <p>
                  {job.extractedText || "No visible page text was available."}
                </p>
              </details>

              <footer className="disclosure">
                <span className="privacy-icon">◈</span>
                <p>
                  <strong>On-device analysis</strong>
                  <br />
                  The evidence estimate runs in your browser. Optional AI review only runs after you click it and sends job text plus resume evidence snippets to your local Ollama service. The original PDF is never sent.
                </p>
              </footer>
            </>
          )}

          <footer className="bottom-actions">
            <button
              className="secondary-button"
              onClick={() => void analyzeActiveTab()}>
              Analyze again <span>↻</span>
            </button>
          </footer>
        </>
      )}
    </main>
  )
}

export default App
