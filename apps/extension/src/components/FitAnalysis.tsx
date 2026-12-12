import { useCallback, useEffect, useMemo, useState } from "react"

import { getAiStatus, requestAiReview, type AiReview, type AiStatus } from "~src/services/ai"
import { analyzeFit } from "~src/services/matcher"
import { loadCandidateProfile, PROFILE_STORAGE_KEY } from "~src/services/resume"
import type { JobPageData } from "~src/types"
import type { CandidateProfile } from "~src/types/resume"

type Props = { job: JobPageData; onAddResume: () => void }

const AI_ACTION_LABELS: Record<AiReview["recommendation"]["action"], string> = {
  apply: "Strong match · apply",
  apply_with_improvements: "Moderate match · improve and apply",
  consider_carefully: "Low match · consider carefully",
  not_eligible: "Possible mandatory eligibility gap",
  need_more_information: "More information needed"
}

const AI_DIMENSIONS: Array<[keyof AiReview["breakdown"], string]> = [
  ["technicalSkills", "Technical skills · 35%"],
  ["experience", "Relevant experience · 30%"],
  ["responsibilities", "Responsibilities · 20%"],
  ["education", "Education · 10%"],
  ["preferredSkills", "Preferred skills · 5%"]
]

export default function FitAnalysis({ job, onAddResume }: Props) {
  const [profile, setProfile] = useState<CandidateProfile | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [storageError, setStorageError] = useState("")
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null)
  const [aiStatusChecking, setAiStatusChecking] = useState(true)
  const [aiStatusError, setAiStatusError] = useState("")
  const [aiError, setAiError] = useState("")
  const [aiReview, setAiReview] = useState<AiReview | null>(null)
  const [aiBusy, setAiBusy] = useState(false)

  useEffect(() => {
    let active = true
    let profileChangedWhileLoading = false
    const onStorageChanged = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string
    ) => {
      if (areaName !== "local" || !(PROFILE_STORAGE_KEY in changes)) return
      profileChangedWhileLoading = true
      const updated = changes[PROFILE_STORAGE_KEY].newValue as
        | CandidateProfile
        | undefined
      setProfile(updated || null)
      setLoaded(true)
      setStorageError("")
      setAiReview(null)
      setAiError("")
    }
    chrome.storage.onChanged.addListener(onStorageChanged)
    void loadCandidateProfile()
      .then((stored) => {
        if (active && !profileChangedWhileLoading) setProfile(stored)
      })
      .catch(() => {
        if (active && !profileChangedWhileLoading)
          setStorageError("FitCheck could not read the saved resume profile.")
      })
      .finally(() => {
        if (active && !profileChangedWhileLoading) setLoaded(true)
      })
    return () => {
      active = false
      chrome.storage.onChanged.removeListener(onStorageChanged)
    }
  }, [])

  const checkAiStatus = useCallback(async () => {
    setAiStatusChecking(true)
    try {
      setAiStatus(await getAiStatus())
      setAiStatusError("")
    } catch (error) {
      setAiStatus(null)
      setAiStatusError(error instanceof Error ? error.message : "Connection failed.")
    } finally {
      setAiStatusChecking(false)
    }
  }, [])

  useEffect(() => {
    void checkAiStatus()
    const timer = window.setInterval(() => void checkAiStatus(), 8_000)
    return () => window.clearInterval(timer)
  }, [checkAiStatus])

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
            {!aiStatus?.available && <div className="ai-status-hint">
              <p className="ai-review-hint">{aiStatusChecking ? "Checking the local AI service…" : aiStatusError ? `Cannot reach FitCheck’s local API: ${aiStatusError}` : `FitCheck API is reachable, but ${aiStatus?.model || "the configured Ollama model"} is unavailable.`}</p>
              {!aiStatusChecking && <button className="text-button" onClick={() => void checkAiStatus()}>Check again ↻</button>}
            </div>}
            {aiError && <p className="ai-review-error" role="alert">{aiError}</p>}
            {aiReview && <div className="ai-review-result" aria-live="polite">
              <div className="ai-score-heading">
                <div><span>AI fit score</span><strong>{aiReview.fitScore}<small>/100</small></strong></div>
                <div><span>Recommendation</span><strong>{AI_ACTION_LABELS[aiReview.recommendation.action]}</strong></div>
              </div>
              <p>{aiReview.summary}</p>
              <div className="ai-breakdown" aria-label="Fit score breakdown">
                {AI_DIMENSIONS.map(([key, label]) => <div className="ai-breakdown-row" key={key}>
                  <div><span>{label}</span><strong>{aiReview.breakdown[key]}%</strong></div>
                  <div className="ai-breakdown-track"><span style={{ width: `${aiReview.breakdown[key]}%` }} /></div>
                </div>)}
              </div>
              {aiReview.matchedSkills.length > 0 && <div className="ai-detail-group"><strong>Skills with resume evidence</strong><ul>{aiReview.matchedSkills.map((item) => <li key={item.skill}><b>{item.skill}</b> · {item.matchType} match — “{item.evidence}”</li>)}</ul></div>}
              {aiReview.missingSkills.length > 0 && <div className="ai-detail-group"><strong>Skills not found in resume evidence</strong><ul>{aiReview.missingSkills.map((item) => <li key={item.skill}><b>{item.skill}</b> · {item.importance}</li>)}</ul></div>}
              <div className="ai-detail-group"><strong>Experience comparison</strong><p>Role asks: {aiReview.experienceAnalysis.required} · Resume states: {aiReview.experienceAnalysis.candidate} · {aiReview.experienceAnalysis.assessment.replaceAll("_", " ")}</p>{aiReview.experienceAnalysis.evidence && <blockquote>“{aiReview.experienceAnalysis.evidence}”</blockquote>}</div>
              {aiReview.matchedRequirements.length > 0 && <div className="ai-detail-group"><strong>Matched requirements</strong><ul>{aiReview.matchedRequirements.map((item, index) => <li key={`${item.requirement}-${index}`}>{item.requirement} — evidence: “{item.evidence}”</li>)}</ul></div>}
              {aiReview.unmatchedRequirements.length > 0 && <div className="ai-detail-group"><strong>Requirements to check</strong><ul>{aiReview.unmatchedRequirements.map((item, index) => <li key={`${item.requirement}-${index}`}>{item.requirement} · {item.importance} · {item.status}</li>)}</ul></div>}
              {aiReview.eligibilityConcerns.length > 0 && <div className="ai-detail-group ai-warning-group"><strong>Eligibility conditions</strong><ul>{aiReview.eligibilityConcerns.map((item, index) => <li key={`${item.requirement}-${index}`}>{item.requirement} · {item.assessment}: {item.reason}{item.candidateEvidence ? ` Resume evidence: “${item.candidateEvidence}”` : " No confirming resume evidence was found."}</li>)}</ul></div>}
              {aiReview.redFlags.length > 0 && <div className="ai-detail-group ai-warning-group"><strong>Posting red flags</strong><ul>{aiReview.redFlags.map((item, index) => <li key={`${item.claim}-${index}`}>{item.claim} · Job text: “{item.evidence}”</li>)}</ul></div>}
              {aiReview.resumeSuggestions.length > 0 && <div className="ai-detail-group"><strong>Resume improvements</strong><ul>{aiReview.resumeSuggestions.map((item, index) => <li key={`${item.section}-${index}`}><b>{item.section}:</b> {item.suggestion} <span>{item.reason}</span></li>)}</ul><button className="text-button improve-resume-button" onClick={onAddResume}>Review resume ↗</button></div>}
              <div className="ai-detail-group"><strong>Why this score</strong><ul>{aiReview.reasoning.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul></div>
              <p className="ai-verdict-note">{aiReview.verdict.replaceAll("_", " ")} · The score is a model-assisted estimate, not an ATS score or hiring prediction. Verify the cited evidence and requirements.</p>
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
