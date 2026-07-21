function Popup() {
  return (
    <div
      style={{
        width: 320,
        padding: 20,
        fontFamily: "Inter, sans-serif"
      }}>
      <h2>🎯 FitCheck</h2>

      <p>AI Job Application Copilot</p>

      <button
        style={{
          width: "100%",
          marginTop: 20,
          padding: 12,
          borderRadius: 8,
          cursor: "pointer"
        }}>
        Analyze Current Page
      </button>
    </div>
  )
}

export default Popup

// import { useState } from "react"

// function IndexPopup() {
//   const [data, setData] = useState("")

//   return (
//     <div
//       style={{
//         padding: 16
//       }}>
//       <h2>
//         Welcome to your{" "}
//         <a href="https://www.plasmo.com" target="_blank">
//           Plasmo
//         </a>{" "}
//         Extension!
//       </h2>
//       <input onChange={(e) => setData(e.target.value)} value={data} />
//       <a href="https://docs.plasmo.com" target="_blank">
//         View Docs
//       </a>
//     </div>
//   )
// }

// export default IndexPopup
