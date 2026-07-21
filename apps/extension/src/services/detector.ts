import { CONTENT_KEYWORDS, DETECTION_THRESHOLD, URL_KEYWORDS } from "~src/core/constants"
import type { DetectionResult } from "~src/types"

export function detectJobPage(): DetectionResult {
  let confidence = 0

  const reasons: string[] = []

  const url = window.location.href.toLowerCase()

  const pageText = document.body.innerText.toLowerCase()

  URL_KEYWORDS.forEach((keyword) => {
    if (url.includes(keyword)) {
      confidence += 8
      reasons.push(`URL contains "${keyword}"`)
    }
  })

  CONTENT_KEYWORDS.forEach((keyword) => {
    if (pageText.includes(keyword)) {
      confidence += 6
      reasons.push(`Found "${keyword}"`)
    }
  })

  confidence = Math.min(confidence, 100)

  return {
    isJobPage: confidence >= DETECTION_THRESHOLD,
    confidence,
    reasons
  }
}