import type { PlasmoMessaging } from "@plasmohq/messaging"

const fetchWithTimeout = async (
  url: string,
  options: RequestInit,
  timeout = 10000
) => {
  const controller = new AbortController()
  const id = setTimeout(() => controller.abort(), timeout)

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal
    })
    return response
  } finally {
    clearTimeout(id)
  }
}

const handler: PlasmoMessaging.MessageHandler = async (req, res) => {
  try {
    if (!navigator.onLine) {
      return res.send({
        success: false,
        error: "No internet connection"
      })
    }
    const { textToSummarize, bulletPoints } = req.body

    const response = await fetchWithTimeout(
      "https://extension-proxy-kappa.vercel.app/api/summarize",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          text: textToSummarize,
          bulletPoints
        })
      }
    )

    // ❗ Handle non-OK responses
    if (!response.ok) {
      return res.send({
        success: false,
        error: `Can not fetch Summary now, check your internet and try again later`
      })
    }

    // ❗ Handle JSON parsing safely
    let data
    try {
      data = await response.json()
    } catch {
      return res.send({
        success: false,
        error: "Can not fetch Summary now, check your internet and try again later"
      })
    }

    return res.send({
      success: true,
      data
    })
  } catch (error) {
    if (error.name === "AbortError") {
      return res.send({
        success: false,
        error: "Request timed out (check your internet)"
      })
    }

    return res.send({
      success: false,
      error: "Network error — are you offline?"
    })
  }
}

export default handler
