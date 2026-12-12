import type { PlasmoCSConfig } from "plasmo"
import { useCallback, useEffect, useState } from "react"

import { extractJobPage } from "~src/services/detector"
import type { ExtensionMessage, JobPageData } from "~src/types"

export const config: PlasmoCSConfig = { matches: ["<all_urls>"] }

const injectionState = window as Window & { __fitcheckContentScriptLoaded?: boolean }
const isFirstInjection = !injectionState.__fitcheckContentScriptLoaded
if (isFirstInjection) injectionState.__fitcheckContentScriptLoaded = true

export default function FitCheckContent() {
  if (!isFirstInjection) return null
  return <FitCheckContentRoot />
}

function FitCheckContentRoot() {
  const [job, setJob] = useState<JobPageData | null>(null)
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState("")

  const scan = useCallback((announce = true) => {
    const next = extractJobPage()
    setJob(
      next.pageKind === "job-detail" || next.pageKind === "job-listing"
        ? next
        : null
    )
    if (announce) {
      const message: ExtensionMessage = {
        type: "JOB_PAGE_UPDATED",
        payload: next
      }
      void chrome.runtime.sendMessage(message).catch(() => undefined)
    }
    return next
  }, [])

  useEffect(() => {
    const initial = window.setTimeout(() => scan(), 650)
    let lastUrl = location.href
    let mutationTimer = 0
    const observer = new MutationObserver(() => {
      window.clearTimeout(mutationTimer)
      mutationTimer = window.setTimeout(() => scan(), 900)
    })
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true
    })
    const urlTimer = window.setInterval(() => {
      if (location.href !== lastUrl) {
        lastUrl = location.href
        window.setTimeout(() => scan(), 700)
      }
    }, 1200)

    const listener = (
      raw: unknown,
      _sender: chrome.runtime.MessageSender,
      sendResponse: (response?: unknown) => void
    ) => {
      const message = raw as ExtensionMessage
      if (message?.type === "ANALYZE_PAGE") {
        sendResponse({ ok: true, payload: scan(false) })
      }
    }
    chrome.runtime.onMessage.addListener(listener)

    return () => {
      window.clearTimeout(initial)
      window.clearTimeout(mutationTimer)
      window.clearInterval(urlTimer)
      observer.disconnect()
      chrome.runtime.onMessage.removeListener(listener)
    }
  }, [scan])

  const openPanel = async () => {
    if (opening) return
    setOpening(true)
    setError("")
    try {
      const message: ExtensionMessage = { type: "OPEN_PANEL" }
      const response = await chrome.runtime.sendMessage(message)
      if (!response?.ok)
        setError(
          response?.error || "FitCheck could not open. Try the extension icon."
        )
    } catch {
      setError("FitCheck could not open. Try the extension icon.")
    } finally {
      window.setTimeout(() => setOpening(false), 500)
    }
  }

  if (!job) return null

  return (
    <div
      style={{
        position: "fixed",
        right: 20,
        bottom: 20,
        zIndex: 2147483647,
        fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
      }}>
      <button
        type="button"
        onClick={openPanel}
        aria-label={`${job.pageKind === "job-detail" ? "Analyze" : "Explore"} ${job.title} with FitCheck`}
        disabled={opening}
        style={{
          border: 0,
          borderRadius: 999,
          padding: "12px 17px",
          color: "#fff",
          background: "#25243a",
          boxShadow: "0 8px 26px #16152840",
          display: "flex",
          alignItems: "center",
          gap: 9,
          cursor: opening ? "wait" : "pointer",
          fontSize: 13,
          fontWeight: 650,
          letterSpacing: ".01em",
          transition: "transform .18s ease, box-shadow .18s ease",
          outlineOffset: 3
        }}
        onMouseEnter={(event) => {
          event.currentTarget.style.transform = "translateY(-2px)"
          event.currentTarget.style.boxShadow = "0 12px 30px #16152850"
        }}
        onMouseLeave={(event) => {
          event.currentTarget.style.transform = "translateY(0)"
          event.currentTarget.style.boxShadow = "0 8px 26px #16152840"
        }}>
        <span
          aria-hidden="true"
          style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: "#83d2b3",
            boxShadow: "0 0 0 3px #83d2b329"
          }}
        />
        {opening
          ? "Opening FitCheck…"
          : job.pageKind === "job-detail"
            ? "Analyze with FitCheck"
            : "Explore with FitCheck"}
      </button>
      {error && (
        <div
          role="status"
          style={{
            position: "absolute",
            bottom: 56,
            right: 0,
            width: 230,
            padding: 10,
            borderRadius: 10,
            color: "#3c2730",
            background: "#fff",
            boxShadow: "0 5px 22px #16152830",
            fontSize: 12
          }}>
          {error}
        </div>
      )}
    </div>
  )
}
