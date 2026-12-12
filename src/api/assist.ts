// 出品の手伝い(AI インタビュー・写真 1 枚でまとめて査定)の API。
// src/api/index.ts と src/types.ts には足さず、ここにまとめる(ほかの作業と同じファイルを触らないため)。
import type { AiSource, PriceEstimate } from '../types'
import { request } from './client'

export type StoryQuestionId = 'why' | 'use' | 'weak' | 'pass' | 'extra' | 'extra2'

/** AI インタビューの決まった 4 問(backend の app/services/ai_story.py の QUESTIONS と同じ id・同じ文字列) */
export const STORY_QUESTIONS = [
  { id: 'why', label: '入手のきっかけ', question: 'どこで・なぜ手に入れましたか?' },
  { id: 'use', label: '使い方・よかった点', question: 'どんなふうに使いましたか? よかったところは?' },
  { id: 'weak', label: '気になる点', question: '使ってわかった気になる点・弱点はありますか?' },
  { id: 'pass', label: '手放す理由', question: '手放す理由と、次に使う人へひとことお願いします。' },
] as const satisfies readonly { id: StoryQuestionId; label: string; question: string }[]

/** 深掘りの質問(前の返事の follow_ups をそのまま使う)の短い名前 */
export const EXTRA_LABEL = '深掘り1'
export const EXTRA2_LABEL = '深掘り2'

/** 答えの id → 画面の短い名前 */
export function storyLabel(id: StoryQuestionId): string {
  if (id === 'extra2') return EXTRA2_LABEL
  return STORY_QUESTIONS.find((q) => q.id === id)?.label ?? EXTRA_LABEL
}

export interface StoryAnswer {
  id: StoryQuestionId
  text: string
}

/** POST /ai/story の body。最低価格・上限などの金額の項目は持たない(送ると 422) */
export interface StoryRequest {
  title: string
  category: string | null
  condition: string | null
  brand: string | null
  answers: StoryAnswer[]
  extra_question: string | null
  /** answers に extra2 があるときだけ(前の返事の follow_ups[1].text) */
  extra_question2?: string | null
}

export interface StorySentence {
  text: string
  /** 根拠にした答えの id(1 つ以上) */
  from: StoryQuestionId[]
}

export interface StoryFollowUp {
  text: string
  source: 'gemini' | 'template'
}

export interface StoryResponse {
  sentences: StorySentence[]
  story: string
  /** follow_ups の最初の 1 つ(古い形。新しい画面は follow_ups を使う) */
  follow_up: { text: string } | null
  /** 深掘りの質問(0〜2 個)。gemini = 答えから AI が作った / template = 品の種類ごとの決まった質問 */
  follow_ups?: StoryFollowUp[]
  dropped: number
  excluded_money: boolean
  excluded_contact: boolean
  source: AiSource
}

export function aiStory(body: StoryRequest, signal?: AbortSignal): Promise<StoryResponse> {
  return request<StoryResponse>('/ai/story', { method: 'POST', body, signal })
}

export interface AppraisedItem {
  index: number
  title: string
  title_en: string | null
  category: string | null
  condition: string | null
  brand: string | null
  /** [ymin, xmin, ymax, xmax]。写真の高さ・幅を 1000 としたときの値。検査に通らなければ null */
  box: [number, number, number, number] | null
  estimate: PriceEstimate
}

export interface BundlePrice {
  count: number
  sum: number
  discount_rate: number
  price: number | null
  discount: number | null
  rule_text: string
  mixed_warning: boolean
  mixed_note: string | null
}

export interface AppraisePhotoResponse {
  available: boolean
  source: AiSource
  reason: 'no_gemini' | 'no_answer' | 'no_items' | null
  items: AppraisedItem[]
  excluded_count: number
  bundle: BundlePrice | null
  bundle_note: string | null
  data_note: string
}

export function aiAppraisePhoto(imageId: string): Promise<AppraisePhotoResponse> {
  return request<AppraisePhotoResponse>('/ai/appraise-photo', { method: 'POST', body: { image_id: imageId } })
}

/** セット価格は backend の公開の規則が決める(画面に規則を二重に書かない) */
export function aiBundlePrice(prices: number[]): Promise<BundlePrice> {
  return request<BundlePrice>('/ai/bundle-price', { method: 'POST', body: { prices } })
}

/**
 * 「写真 1 枚でまとめて査定」の入口を出すか。VITE_BUNDLE_APPRAISAL=true のときだけ出す(既定は出さない)。
 * 本物の写真での確認が通るまで、デモの画面には出さないため。
 */
export function bundleAppraisalEnabled(): boolean {
  return import.meta.env.VITE_BUNDLE_APPRAISAL === 'true'
}
