import type { PlasmoCSConfig } from "plasmo"

import { useState } from "react"

import FloatingBadge from "~src/components/FloatingBadge"

import Panel from "src/components/layout/Panel"

import Header from "~src/components/layout/Header"

export const config: PlasmoCSConfig = {
  matches: ["<all_urls>"]
}

export default function FitCheck() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <FloatingBadge
        onClick={() => setOpen(true)}
      />

      <Panel open={open}>

        <Header
          onClose={() => setOpen(false)}
        />

        <div
          style={{
            padding: 24
          }}>
          Coming Soon...
        </div>

      </Panel>
    </>
  )
}