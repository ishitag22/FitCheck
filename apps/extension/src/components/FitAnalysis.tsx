import { useEffect, useMemo, useState } from "react"

import { getAiStatus, requestAiReview, type AiReview, type AiStatus } from "~src/services/ai"
import { analyzeFit } from "~src/services/matcher"
import { loadCandidateProfile } from "~src/services/resume"
import type { JobPageData } from "~src/types"
import type { CandidateProfile } from "~src/types/resume"

type Props = { job: JobPageData; onAddResume: () => void }

export default function FitAnalysis({ job, onAddResume }: Props) {
  const [profile, setProfile] = useState<CandidateProfile | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [storageError, setStorageError] = useState("")
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null)
  const [aiError, setAiError] = useState("")
  const [aiReview, setAiReview] = useState<AiReview | null>(null)
  const [aiBusy, setAiBusy] = useState(false)

  useEffect(() => {
    let active = true
    void loadCandidateProfile()
      .then((stored) => {
        if (active) setProfile(stored)
      })
      .catch(() => {
        if (active)
          setStorageError("FitCheck could not read the saved resume profile.")
      })
      .finally(() => {
        if (active) setLoaded(true)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    void getAiStatus().then((status) => {
      if (active) setAiStatus(status)
    }).catch(() => {
      if (active) setAiStatus(null)
    })
    return () => { active = false }
  }, [])

  async function runAiReview() {
    if (!profile) return
    setAiBusy(true)
    setAiError("")
    try {
      setAiReview(await requestAiReview(job, profile))
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "AI review failed.")
    } finally {
      setAiBusy(false)
    }
  }

  const analysis = useMemo(
    () => (profile ? analyzeFit(job, profile) : null),
    [job, profile]
  )
  const skillGroups = [
    { priority: "required" as const, label: "Required skills" },
    { priority: "preferred" as const, label: "Preferred skills" },
    { priority: "other" as const, label: "Other skills mentioned" }
  ].map((group) => ({
    ...group,
    skills: analysis?.skills.filter((skill) => skill.priority === group.priority) || []
  })).filter((group) => group.skills.length > 0)

  return (
    <section className="fit-analysis">
      <div className="section-title">
        <h2>Resume evidence</h2>
        <span className="local-tag">ON DEVICE</span>
      </div>
      {storageError && (
        <div role="alert" className="resume-error">
          {storageError}
        </div>
      )}
      {!loaded && (
        <div className="notice">
          <strong>Checking saved resume</strong>
          <span>FitCheck is reading local profile data.</span>
        </div>
      )}
      {loaded && !profile && !storageError && (
        <div className="fit-empty">
          <div>
            <strong>See how your resume lines up</strong>
            <p>
              Add a PDF resume to compare its text with this posting’s
              requirements.
            </p>
          </div>
          <button className="secondary-button" onClick={onAddResume}>
            Add resume <span>↗</span>
          </button>
        </div>
      )}

      {analysis && (
        <>
          <div className="fit-score-card">
            <div className="fit-score-number">
              {analysis.score === null ? "—" : analysis.score}
              <span>{analysis.score === null ? "" : "/100"}</span>
            </div>
            <div className="fit-score-copy">
              <strong>{analysis.verdict}</strong>
              <p>{analysis.summary}</p>
            </div>
          </div>
          <p className="fit-score-note">
            This is text evidence coverage, not an ATS score or a prediction of
            hiring success.
          </p>

          <div className="ai-review-block">
            <div className="ai-review-heading">
              <div>
                <strong>AI review</strong>
                <span>Optional · local with Ollama</span>
              </div>
              <button className="secondary-button" onClick={() => void runAiReview()} disabled={aiBusy || !aiStatus?.available}>
                {aiBusy ? "Reviewing…" : aiReview ? "Run again" : "Review evidence"}
              </button>
            </div>
            <p className="ai-review-privacy">
              Sends job text and resume evidence snippets to the local Ollama service. Your original PDF and full extracted resume are not sent. Review its output before acting.
            </p>
            {!aiStatus?.available && <p className="ai-review-hint">Start Ollama and pull the configured model to enable this optional review. On-device analysis works without it.</p>}
            {aiError && <p className="ai-review-error" role="alert">{aiError}</p>}
            {aiReview && <div className="ai-review-result" aria-live="polite">
              <div className="ai-recommendation"><span>AI suggestion</span><strong>{aiReview.recommendation === "consider_applying" ? "Consider applying" : aiReview.recommendation === "apply_with_caveats" ? "Apply with caveats" : "More information needed"}</strong></div>
              <p>{aiReview.overview}</p>
              {([ ["Evidence found", aiReview.strengths], ["Gaps to check", aiReview.gaps], ["Questions to verify", aiReview.questions], ["Possible improvements", aiReview.suggestions], ["Posting red flags", aiReview.redFlags] ] as const).filter(([, items]) => items.length > 0).map(([heading, items]) => <div key={heading}><strong>{heading}</strong><ul>{items.map((item, index) => <li key={`${heading}-${index}`}>{item}</li>)}</ul></div>)}
            </div>}
          </div>

          {analysis.skills.length > 0 && (
            <div className="fit-group">
              <h3>Skills mentioned in the posting</h3>
              <p className="skill-evidence-note">
                “Found” means the term appears in your resume text; a missing term does not prove you lack that skill.
              </p>
              {skillGroups.map((group) => {
                const found = group.skills.filter((item) => item.status === "found").length
                return (
                  <div className="skill-priority-group" key={group.priority}>
                    <h4>{group.label}<span>{found}/{group.skills.length} found in resume</span></h4>
                    <div className="skill-chips">
                      {group.skills.map((item) => (
                        <span className={item.status === "found" ? "skill-chip" : "missing-chip"} key={item.skill}>
                          {item.skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {analysis.checks.length > 0 && (
            <div className="fit-group">
              <h3>Requirements to review</h3>
              <ul className="fit-check-list">
                {analysis.checks.map((check, index) => (
                  <li key={`${check.title}-${index}`}>
                    <span className={`check-state state-${check.status}`}>
                      {check.status === "evidenced"
                        ? "✓"
                        : check.status === "not-found"
                          ? "!"
                          : "?"}
                    </span>
                    <div>
                      <strong>{check.title}</strong>
                      <p>{check.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {analysis.concerns.length > 0 && (
            <div className="fit-concerns">
              <h3>Potential concerns</h3>
              <ul>
                {analysis.concerns.map((concern) => (
                  <li key={concern}>{concern}</li>
                ))}
              </ul>
            </div>
          )}
          {analysis.suggestions.length > 0 && (
            <div className="fit-suggestions">
              <h3>Resume ideas</h3>
              <ul>
                {analysis.suggestions.map((suggestion) => (
                  <li key={suggestion}>{suggestion}</li>
                ))}
              </ul>
              <button className="text-button improve-resume-button" onClick={onAddResume}>Review resume ↗</button>
            </div>
          )}
          <p className="fit-source-note">
            Based on {profile.fileName}. Missing text is not proof that you lack
            a skill or qualification.
          </p>
        </>
      )}
    </section>
  )
}
