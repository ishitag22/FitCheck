import { useState } from "react"

function Popup() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  const openPanel = async () => {
    if (busy) return
    setBusy(true)
    setError("")
    try {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true
      })
      if (!tab?.id) throw new Error("No active tab was found.")
      await chrome.sidePanel.open({ tabId: tab.id })
    } catch {
      setError(
        "This page may not allow extensions. Try opening a regular job website."
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <main
      style={{
        width: 300,
        padding: 20,
        color: "#222325",
        background: "#fbfaf7",
        fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
      }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div
          style={{
            width: 34,
            height: 34,
            display: "grid",
            placeItems: "center",
            borderRadius: 11,
            color: "white",
            background: "#222325",
            fontWeight: 800,
            fontSize: 18
          }}>
          F
        </div>
        <div>
          <strong style={{ display: "block", fontSize: 14 }}>FitCheck</strong>
          <span style={{ color: "#85847e", fontSize: 10 }}>
            Know your fit before you apply.
          </span>
        </div>
      </div>
      <p
        style={{
          margin: "18px 0 14px",
          color: "#77766f",
          fontSize: 12,
          lineHeight: 1.6
        }}>
        Read a job posting and review its requirements in a side panel beside
        the page.
      </p>
      <button
        type="button"
        onClick={() => void openPanel()}
        disabled={busy}
        style={{
          width: "100%",
          padding: 11,
          border: 0,
          borderRadius: 9,
          color: "white",
          background: "#25243a",
          fontSize: 12,
          fontWeight: 650,
          cursor: busy ? "wait" : "pointer"
        }}>
        {busy ? "Opening…" : "Analyze current page"}
      </button>
      {error && (
        <p
          role="status"
          style={{
            margin: "10px 0 0",
            color: "#a24e44",
            fontSize: 11,
            lineHeight: 1.5
          }}>
          {error}
        </p>
      )}
      <p
        style={{
          margin: "13px 0 0",
          color: "#9a988f",
          fontSize: 10,
          lineHeight: 1.5
        }}>
        On-device resume evidence, saved jobs and optional local AI review.
      </p>
    </main>
  )
}

export default Popup
