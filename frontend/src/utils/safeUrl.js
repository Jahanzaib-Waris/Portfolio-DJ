// Stored or scraped links become href values; only http(s) may be opened. Bare domains get https://.
export const safeUrl = (value) => {
  const text = String(value ?? '').trim()
  if (!text) return ''
  const full = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`
  try {
    const { protocol } = new URL(full)
    return protocol === 'http:' || protocol === 'https:' ? full : ''
  } catch {
    return ''
  }
}
