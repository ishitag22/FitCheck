import { ReactNode } from "react"

import { theme } from "~src/core/theme"

type Props = {
  open: boolean

  children: ReactNode
}

export default function Panel({
  open,
  children
}: Props) {
  return (
    <div
      style={{
        position: "fixed",

        top: 0,

        right: open ? 0 : -430,

        width: 420,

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