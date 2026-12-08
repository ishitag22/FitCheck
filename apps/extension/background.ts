import type { ExtensionMessage } from "~src/types"

chrome.runtime.onInstalled.addListener(() => {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false })
})

chrome.runtime.onMessage.addListener(
  (message: ExtensionMessage, sender, sendResponse) => {
    if (message.type === "CLOSE_PANEL") {
      const sidePanel = chrome.sidePanel as typeof chrome.sidePanel & {
        close?: (options: { tabId?: number }) => Promise<void>
      }
      if (!sidePanel.close) {
        sendResponse({ ok: false, error: "This Chrome version cannot close the panel programmatically." })
        return
      }
      chrome.tabs
        .query({ active: true, lastFocusedWindow: true })
        .then(([tab]) => {
          if (tab?.id === undefined) throw new Error("No active tab was found.")
          return sidePanel.close!({ tabId: tab.id })
        })
        .then(() => sendResponse({ ok: true }))
        .catch((error: unknown) =>
          sendResponse({
            ok: false,
            error: error instanceof Error ? error.message : "Could not close the side panel."
          })
        )
      return true
    }
    if (message.type !== "OPEN_PANEL") return

    const tabId = sender.tab?.id
    const windowId = sender.tab?.windowId
    const context =
      tabId !== undefined
        ? { tabId }
        : windowId !== undefined
          ? { windowId }
          : undefined
    if (!context) {
      sendResponse({ ok: false, error: "Open FitCheck from a browser tab." })
      return
    }

    chrome.sidePanel.open(context).then(
      () => sendResponse({ ok: true }),
      (error: unknown) =>
        sendResponse({
          ok: false,
          error:
            error instanceof Error
              ? error.message
              : "Could not open the side panel."
        })
    )
    return true
  }
)
