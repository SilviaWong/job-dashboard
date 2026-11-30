/**
 * Safe HTML escaping & lightweight Markdown formatting helpers.
 * Escapes raw HTML characters BEFORE inserting controlled markup tags to prevent XSS in v-html.
 */

export function escapeHtml(raw: unknown): string {
  if (raw === null || raw === undefined) return ''
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function formatSafeChatMarkdown(content: unknown): string {
  if (!content) return ''
  return escapeHtml(content)
    .replace(/\n\n/g, '<br/><br/>')
    .replace(/\n/g, '<br/>')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>')
}

export function formatSafeAiMarkdown(text: unknown, emptyFallback = '暂无分析结果'): string {
  if (!text) return emptyFallback
  let formatted = escapeHtml(text)

  formatted = formatted.replace(/^---$/gm, '\n\n<hr class="ai-hr" />\n\n')
  formatted = formatted.replace(/^### (.*?)$/gm, '\n\n<h3>$1</h3>\n\n')
  formatted = formatted.replace(/^## (.*?)$/gm, '\n\n<h2>$1</h2>\n\n')
  formatted = formatted.replace(/^# (.*?)$/gm, '\n\n<h1>$1</h1>\n\n')
  formatted = formatted.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>')
  formatted = formatted.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')

  formatted = formatted.replace(/^\s*[-*]\s+(.*?)$/gm, '<li>$1</li>')
  formatted = formatted.replace(
    /(<li>.*?<\/li>(?:\s*<li>.*?<\/li>)*)/g,
    (_, p1) => `\n\n<ul>${p1.replace(/\n/g, '')}</ul>\n\n`
  )

  formatted = formatted.replace(/^\s*(\d+)[.、)]\s*(.*?)$/gm, '<li class="num" value="$1">$2</li>')
  formatted = formatted.replace(
    /(<li class="num"[^>]*>.*?<\/li>(?:\s*<li class="num"[^>]*>.*?<\/li>)*)/g,
    (_, p1) => `\n\n<ol>${p1.replace(/\n/g, '')}</ol>\n\n`
  )

  formatted = formatted
    .split(/\n\s*\n/)
    .map((block) => {
      const trimmed = block.trim()
      if (!trimmed) return ''
      if (
        trimmed.startsWith('<h') ||
        trimmed.startsWith('<ul') ||
        trimmed.startsWith('<ol') ||
        trimmed.startsWith('<hr')
      ) {
        return block
      }
      return `<p>${block.replace(/\n/g, '<br>')}</p>`
    })
    .join('')

  return formatted
}
