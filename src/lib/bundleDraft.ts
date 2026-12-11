// 写真 1 枚でまとめて査定した品から、「N 点セット」の出品フォームの下書きを作る(純粋な関数)。

/** 下書きに使う品の項目(API の AppraisedItem の一部) */
export interface DraftItem {
  index: number
  title: string
  category: string | null
  condition: string | null
}

/** 出品フォームの商品名の欄と同じ上限(欄の maxLength) */
export const TITLE_LIMIT = 80

export const BUNDLE_NOTE = '写真から読み取った内容です。状態・付属品は実物を確かめて直してください。'

const length = (text: string) => Array.from(text).length

/**
 * 商品名:「まとめ売り3点:A・B・C」。80 字に入らないときは、入りきる品までにして「ほかN点」を付ける
 * (名前の途中で切らない。1 品目も入らないときだけ、1 品目を切る)
 */
export function bundleTitle(items: DraftItem[]): string {
  const prefix = `まとめ売り${items.length}点:`
  const names = items.map((item) => item.title.trim())
  const full = prefix + names.join('・')
  if (length(full) <= TITLE_LIMIT) return full
  for (let n = names.length - 1; n >= 1; n -= 1) {
    const title = `${prefix}${names.slice(0, n).join('・')} ほか${names.length - n}点`
    if (length(title) <= TITLE_LIMIT) return title
  }
  const suffix = names.length > 1 ? ` ほか${names.length - 1}点` : ''
  const room = TITLE_LIMIT - length(prefix) - length(suffix)
  return prefix + Array.from(names[0]).slice(0, Math.max(room, 0)).join('') + suffix
}

/** 説明:品の一覧(「1. 名前(状態:…)」の行)と、実物を確かめてもらう一文 */
export function bundleDescription(items: DraftItem[], conditionName: (condition: string) => string): string {
  const lines = items.map((item, i) => {
    const condition = item.condition ? `(状態:${conditionName(item.condition)})` : ''
    return `${i + 1}. ${item.title.trim()}${condition}`
  })
  return `${lines.join('\n')}\n\n${BUNDLE_NOTE}`
}

/** カテゴリ:いちばん多いもの。同数なら番号の小さい品のもの。どれも null なら null */
export function mostCommonCategory(items: DraftItem[]): string | null {
  const counts = new Map<string, { count: number; first: number }>()
  for (const item of items) {
    if (!item.category) continue
    const entry = counts.get(item.category)
    if (entry) entry.count += 1
    else counts.set(item.category, { count: 1, first: item.index })
  }
  let best: { category: string; count: number; first: number } | null = null
  for (const [category, { count, first }] of counts) {
    if (!best || count > best.count || (count === best.count && first < best.first)) best = { category, count, first }
  }
  return best?.category ?? null
}

/**
 * 状態:いちばん悪いもの。conditions は GET /categories の並び(右ほど悪い)。
 * null や並びに無い値は数えない。数えられる品が無ければ null。
 */
export function worstCondition(items: DraftItem[], conditions: string[]): string | null {
  let worst = -1
  for (const item of items) {
    const rank = item.condition ? conditions.indexOf(item.condition) : -1
    if (rank > worst) worst = rank
  }
  return worst >= 0 ? conditions[worst] : null
}
