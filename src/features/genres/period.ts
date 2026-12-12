import { categoryLabel } from '../../lib/labels'
import type { GenreReason, LimitedFeature } from './api'

/** 終わりまでの日数(日本時間。今日が最終日なら 0) */
export function daysLeft(endsOn: string, today = new Date()): number {
  const end = new Date(`${endsOn}T23:59:59+09:00`)
  return Math.max(0, Math.floor((end.getTime() - today.getTime()) / 86_400_000))
}

/** 「12/1〜12/31(あと 19 日)」の形 */
export function periodText(f: Pick<LimitedFeature, 'starts_on' | 'ends_on'>, today = new Date()): string {
  const md = (s: string) => `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}`
  const left = daysLeft(f.ends_on, today)
  return `${md(f.starts_on)}〜${md(f.ends_on)}(${left === 0 ? '今日まで' : `あと ${left} 日`})`
}

/** 根拠を短い日本語にする(カードの下に小さく出す) */
export function reasonText(r: GenreReason): string {
  switch (r.source) {
    case 'title':
      return `商品名に「${r.word}」`
    case 'description':
      return `説明に「${r.word}」`
    case 'category':
      return `カテゴリ「${categoryLabel(r.word)}」`
    case 'feature':
      return `商品名か説明に「${r.word}」`
  }
}

/** 画面に出す説明の文。流行の特集で出典が 1 つも無いときは、事実の言い切りになるので出さない(バックエンドでも消しているが、念のため画面でも止める) */
export function shownLead(f: Pick<LimitedFeature, 'kind' | 'lead' | 'sources'>): string {
  return f.kind === 'trend' && f.sources.length === 0 ? '' : f.lead
}
