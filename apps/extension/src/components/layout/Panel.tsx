import type { ReactNode } from "react"

import { theme } from "~src/core/theme"

type Props = {
  open: boolean

  children: ReactNode
}
const PANEL_WIDTH = Math.min(
    window.innerWidth * 0.35,
    480
)
export default function Panel({
  open,
  children
}: Props) {
  return (
    <div
      style={{
        position: "fixed",

        top: 0,

        right: open ? 0 : -PANEL_WIDTH,

        width: PANEL_WIDTH,

        height: "100vh",

        background: theme.background,

        boxShadow: "-10px 0 40px rgba(0,0,0,.15)",

        transition: ".35s",

        zIndex: 2147483646,

        overflow: "auto"
      }}>
      {children}
    </div>
  )
}