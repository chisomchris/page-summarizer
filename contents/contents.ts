import { Readability } from "@mozilla/readability"
import type { PlasmoCSConfig } from "plasmo"

export const config: PlasmoCSConfig = {
  matches: ["<all_urls>"],
  all_frames: true
}

export const getCleanContent = () => {
  const documentClone = document.cloneNode(true) as Document
  const reader = new Readability(documentClone)
  const article = reader.parse()

  return {
    title: article?.title,
    textContent: article?.textContent
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 20000),
    excerpt: article?.excerpt
  }
}

// Listen for the popup asking for content
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "get-context") {
    const { title, textContent } = getCleanContent()
    sendResponse({
      text: textContent,
      title
    })
  }
  return true
})
