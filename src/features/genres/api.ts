// ジャンル特集と期間限定の特集の API(バックエンド app/routers/genres.py、docs/api.md の「ジャンル特集」)。
// ほかの作業と同時に直している共通の types.ts・api/index.ts には足さず、この機能の中に置く。
import { request } from '../../api/client'
import type { ItemSummary } from '../../types'

/** 商品がそのジャンル・特集に入った根拠。source は、言葉が見つかった場所 */
export interface GenreReason {
  source: 'title' | 'description' | 'category' | 'feature'
  word: string
}

export type GenreItem = ItemSummary & { genre_reason: GenreReason }

export interface LimitedFeature {
  id: string
  kind: 'season' | 'trend'
  title: string
  lead: string
  /** YYYY-MM-DD(この日から) */
  starts_on: string
  /** YYYY-MM-DD(この日まで。過ぎると一覧から消える) */
  ends_on: string
  words: string[]
  /** どうやって選んだか(例「AI(Gemini)が Google 検索で調べた流行」) */
  basis: string
  /** 流行の特集で、Gemini が参照したページ */
  sources: { title: string; uri: string }[]
  /** 流行の特集で、Gemini が実際に Google で検索した言葉 */
  queries?: string[]
  /** Google 検索の根拠づけで返る「検索の候補」の HTML(Google の決まりで回答と一緒に出す) */
  search_entry_html?: string | null
  /** 流行を調べた日時(季節の特集は null) */
  researched_at: string | null
  count?: number
}

export interface GenresResponse {
  genres: { slug: string; count: number }[]
  limited: LimitedFeature[]
  /** 流行の特集の状態。pending = いま裏で調べている(少しあとで読み直すと出る) */
  trend_status: 'ready' | 'pending' | 'unavailable'
}

export interface GenreItemsResponse {
  items: GenreItem[]
  total: number
}

export interface FeatureItemsResponse extends GenreItemsResponse {
  feature: LimitedFeature
}

export const getGenres = () => request<GenresResponse>('/genres')
export const getGenreItems = (slug: string, limit = 48, offset = 0) =>
  request<GenreItemsResponse>(`/genres/${encodeURIComponent(slug)}/items`, { query: { limit, offset } })
export const getFeatureItems = (id: string, limit = 48, offset = 0) =>
  request<FeatureItemsResponse>(`/features/${encodeURIComponent(id)}/items`, { query: { limit, offset } })
