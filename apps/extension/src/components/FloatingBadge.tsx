import { theme } from "src/core/theme"

type Props = {
  onClick: () => void
}

export default function FloatingBadge({
  onClick
}: Props) {
  return (
    <button
      onClick={onClick}
      style={{
        position: "fixed",

        right: 24,

        bottom: 24,

        height: 52,

        padding: "0 18px",

        border: "none",

        borderRadius: 999,

        background: theme.primary,

        color: "#fff",

        display: "flex",

        alignItems: "center",

        gap: 10,

        cursor: "pointer",

        fontWeight: 600,

        fontSize: 15,

        boxShadow: theme.shadow,

        zIndex: 2147483647,

        transition: ".25s"
      }}>
      🎯

      <span>FitCheck</span>
    </button>
  )
}