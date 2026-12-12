export function createOllamaProvider({ baseUrl, model }) {
  const parsedUrl = new URL(baseUrl)
  const loopbackHosts = new Set(["127.0.0.1", "localhost", "[::1]", "::1"])
  if (parsedUrl.protocol !== "http:" || !loopbackHosts.has(parsedUrl.hostname.toLowerCase()) || parsedUrl.username || parsedUrl.password) {
    throw new Error("Ollama must use an unauthenticated HTTP URL on this device's loopback interface.")
  }
  const endpoint = parsedUrl.toString().replace(/\/$/, "")
  return {
    id: "ollama",
    dataFlow: "local",
    model,
    async isAvailable() {
      const response = await fetch(`${endpoint}/api/tags`, { signal: AbortSignal.timeout(1500) })
      if (!response.ok) return false
      const payload = await response.json()
      return (payload.models || []).some((entry) => entry.name === model || entry.name?.startsWith(`${model}:`))
    },
    async generate({ modelInstructions, input, schema }) {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 40_000)
      try {
        const response = await fetch(`${endpoint}/api/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            model,
            stream: false,
            keep_alive: "30m",
            format: schema,
            messages: [
              { role: "system", content: modelInstructions },
              { role: "user", content: JSON.stringify(input) }
            ],
            options: { temperature: 0.1, num_ctx: 4096, num_predict: 600, num_thread: 8 }
          })
        })
        if (!response.ok) throw new Error(`Ollama returned HTTP ${response.status}.`)
        const payload = await response.json()
        return payload.message?.content || ""
      } finally {
        clearTimeout(timeout)
      }
    }
  }
}
