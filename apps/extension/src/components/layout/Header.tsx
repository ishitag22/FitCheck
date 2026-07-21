import { theme } from "~src/core/theme"

type Props = {
  onClose: () => void
}

export default function Header({
  onClose
}: Props) {
  return (
    <div
      style={{
        padding: 24,

        display: "flex",

        justifyContent: "space-between",

        alignItems: "center",

        borderBottom:
          `1px solid ${theme.border}`
      }}>
      <div>

        <h2
          style={{
            margin: 0
          }}>
          🎯 FitCheck
        </h2>

        <small
          style={{
            color:
              theme.textSecondary
          }}>
          AI Job Copilot
        </small>

      </div>

      <button
        onClick={onClose}>
        ✕
      </button>
    </div>
  )
}