import { useEffect, useState } from "react"
import snarkdown from "snarkdown"

import { sendToBackground } from "@plasmohq/messaging"
import { Storage } from "@plasmohq/storage"

import * as styles from "./popup.module.css"

const storage = new Storage()

export default function IndexPopup() {
  const EXPIRATION_MS = 24 * 60 * 60 * 1000
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [summary, setSummary] = useState<string | null>(null)
  const [pageTitle, setPageTitle] = useState("AI Page Summarizer")
  const [threeBullet, setThreeBullet] = useState<boolean>(false)
  const [hasCache, setHasCache] = useState(false)
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    if (!summary) return

    try {
      await navigator.clipboard.writeText(summary)
      setCopied(true)

      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error("Failed to copy!", err)
    }
  }
  const getCacheKey = (url: string, points: string | number) => {
    const pointsKey = points ? points : "auto"
    return `${url}|${pointsKey}`
  }

  const handleClearCache = async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (tab?.url) {
      const key = getCacheKey(tab.url, threeBullet ? 3 : null)
      await storage.remove(key)
      setSummary("")
      setHasCache(false)
    }
  }

  const handleSummarize = async () => {
    setLoading(true)
    setError(null)
    try {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true
      })
      if (!tab?.id || !tab.url) return

      const pointsKey = threeBullet ? "3" : "auto"
      const cacheKey = `${tab.url}|${pointsKey}`

      const cachedEntry = (await storage.get(cacheKey)) as {
        summary: string
        timestamp: number
      } | null

      if (cachedEntry) {
        const isExpired = Date.now() - cachedEntry.timestamp > EXPIRATION_MS
        if (!isExpired) {
          setSummary(cachedEntry.summary)
          setLoading(false)
          return
        }
        await storage.remove(cacheKey)
      }

      const context = await chrome.tabs.sendMessage(tab.id, {
        action: "get-context"
      })

      const resp = await sendToBackground({
        name: "summarize",
        body: {
          textToSummarize: context.text,
          bulletPoints: threeBullet ? 3 : null
        }
      })

      if (!resp.success) {
        setError(resp.error)
      }

      setSummary(resp.data.summary)
      // 4. Store using the composite key
      await storage.set(cacheKey, {
        summary: resp.data.summary,
        timestamp: Date.now()
      })
    } catch (err) {
      setError("An unexpected error occurred. please try again later")
    } finally {
      setLoading(false)
    }
  }

  const handleClear = async () => {
    setSummary(null)
    setError(null)
  }

  const handleClose = () => {
    window.close()
  }

  useEffect(() => {
    async function init() {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true
      })
      if (tab?.title) {
        setPageTitle(tab.title)
      }
    }
    init()
  }, [])

  useEffect(() => {
    const checkCache = async () => {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true
      })
      if (tab?.url) {
        const key = getCacheKey(tab.url, threeBullet ? 3 : null)
        const cached = await storage.get(key)
        setHasCache(!!cached)
        if (cached && !summary) {
          setSummary((cached as any).summary)
        }
      }
    }
    checkCache()
  }, [])

  return (
    <div className={styles["container"]}>
      <header className={styles["header"]}>
        <h1 className={styles["title"]}>✨ AI Page Summarizer</h1>
        <p style={{ fontSize: "0.95rem", color: "#4b5563" }}>{pageTitle}</p>
        <button
          className={styles.closeButton}
          onClick={handleClose}
          aria-label="Close popup">
          &times;
        </button>
      </header>

      <div className={styles.outputArea}>
        {loading && (
          <div className={styles.spinnerContainer}>
            <div className={styles.spinner}></div>
            <p>Summarizing page...</p>
          </div>
        )}
        {error && <div style={{ color: "red" }}>{error}</div>}

        {summary && (
          <div>
            <div
              style={{
                display: "flex",
                flexDirection: "row-reverse",
                paddingBottom: "1rem"
              }}>
              <button
                className={styles.copyButton}
                onClick={handleCopy}
                disabled={loading}>
                {copied ? "✓ Copied!" : "Copy Summary"}
              </button>
            </div>
            <div
              className={styles.summaryBox}
              dangerouslySetInnerHTML={{ __html: snarkdown(summary) }}
            />
          </div>
        )}
      </div>

      <footer className={styles.footer}>
        {!summary ? (
          <label className={styles.checkbox}>
            <span> Summarize in 3 Bullet points</span>
            <input
              type="checkbox"
              checked={threeBullet}
              onChange={(e) => setThreeBullet(e.target.checked)}
            />
          </label>
        ) : null}

        <div className={styles.controls}>
          {!summary && (
            <button
              onClick={handleSummarize}
              disabled={loading}
              className={styles.buttonPrimary}>
              {loading ? "Processing..." : "Summarize Page"}
            </button>
          )}

          {(summary || error) && (
            <button onClick={handleClear} className={styles.buttonPrimary}>
              Clear
            </button>
          )}

          {summary && hasCache && (
            <button
              className={styles.buttonSecondary}
              onClick={handleClearCache}>
              Clear Cached Summary
            </button>
          )}
        </div>
      </footer>
    </div>
  )
}
