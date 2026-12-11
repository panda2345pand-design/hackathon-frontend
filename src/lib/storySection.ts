import type { AiSource } from '../types'

/** 説明欄に入る文の見出し */
export const STORY_HEADING = '【出品者に聞きました】'

/** 商品の説明の上限(backend の POST /items と同じ) */
export const DESCRIPTION_LIMIT = 3000

/**
 * 出品者が残した文から、説明欄に足すかたまりを作る。
 * gemini の文は改行なしでつなぎ、fallback(答えをそのまま並べたもの)は「・」付きの行にする。
 */
export function buildStorySection(sentences: string[], source: AiSource): string {
  const body = source === 'gemini' ? sentences.join('') : sentences.map((text) => `・${text}`).join('\n')
  return `${STORY_HEADING}\n${body}`
}

/**
 * 今の説明の末尾にかたまりを足した結果。説明が空でなければ前に空行を 1 つ入れる。
 * 3000 字を超えるときは null(足さない)。
 */
export function appendStorySection(description: string, section: string): string | null {
  const base = description.replace(/\s+$/, '')
  const next = base ? `${base}\n\n${section}` : section
  return next.length > DESCRIPTION_LIMIT ? null : next
}
