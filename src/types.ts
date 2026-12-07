// バックエンドの API 仕様(hackathon-backend/docs/api.md v1 と docs/api-next.md)に合わせた型。
// 金額はすべて円(整数)、日時は ISO 8601 の文字列。

export type ItemStatus = 'on_sale' | 'sold'
export type OfferStatus = 'pending' | 'accepted' | 'rejected'
export type AiSource = 'gemini' | 'fallback'
export type Acceptance = 'high' | 'mid' | 'low'

export interface User {
  id: string
  name: string
  created_at: string
}

export interface UserRef {
  id: string
  name: string
}

export interface ItemSummary {
  id: string
  title: string
  price: number
  category: string
  condition: string
  image_url: string | null
  status: ItemStatus
  cluster_id: number | null
  like_count: number
  created_at: string
  // ↓ あとから足した項目。古い応答には無いことがあるので、無ければ false として扱う
  /** 出品者が最低価格を設定していて、AI 同士の交渉ができる商品か */
  auto_negotiation?: boolean
  /** 見本データ用に AI が作ったイメージ画像か(実物の写真ではない) */
  image_ai_generated?: boolean
}

export interface ItemDetail extends ItemSummary {
  /** AI 交渉の最低価格。出品者本人が読んだときだけ値が入り、ほかの人には必ず null */
  min_price?: number | null
  description: string
  brand: string | null
  predicted_price: number | null
  cluster_label: string | null
  /** AI ジャンルの日本語名。バックエンドが返さないこともある */
  cluster_label_ja?: string | null
  seller: UserRef
  liked: boolean
}

export interface Order {
  id: string
  item_id: string
  item_title: string
  price: number
  created_at: string
}

export interface Offer {
  id: string
  item_id: string
  item_title: string
  buyer: UserRef
  amount: number
  message: string | null
  ai_comment: string | null
  status: OfferStatus
  created_at: string
}

export interface PriceBasis {
  feature: string
  value: string | number | null
  effect: string | number | null
}

export interface PriceModelInfo {
  name: string | null
  mae: number | null
  r2: number | null
  trained_rows: number | null
}

export interface PriceEstimate {
  predicted_price: number | null
  low: number | null
  high: number | null
  currency: 'JPY'
  basis: PriceBasis[] | null
  model: PriceModelInfo | null
  available: boolean
}

export interface Cluster {
  id: number
  label: string
  /** 日本語の名前。バックエンドが返さないこともあるので、無ければ label を出す */
  label_ja?: string | null
  count: number
}

export interface CategoriesResponse {
  categories: string[]
  conditions: string[]
}

export interface ClustersResponse {
  clusters: Cluster[]
}

export interface ItemListResponse {
  items: ItemSummary[]
  total: number
}

export interface SimilarItemsResponse {
  cluster_id: number | null
  cluster_label: string | null
  cluster_label_ja?: string | null
  items: ItemSummary[]
}

export interface LikeResponse {
  like_count: number
  liked: boolean
}

export interface DescribeResponse {
  description: string
  source: AiSource
}

// ---- AI 同士の価格交渉 ----

export type NegotiationOutcome = 'agreed' | 'no_deal'

/** 1 往復ぶん。買い手の AI の提示と、売り手の AI の提示 */
export interface NegotiationRound {
  round: number
  buyer_offer: number
  buyer_message: string
  seller_ask: number
  seller_message: string
}

/** 規則の試し台(POST /ai/negotiation-preview)の入力。ログインなしで、自分で決めた 3 つの数字で規則を試す */
export interface NegotiationPreviewInput {
  list_price: number
  min_price: number
  max_price: number
}

/** 規則の試し台の結果。記録しないので id などは無い。せりふはいつも定型文(source = fallback) */
export interface NegotiationPreview {
  outcome: NegotiationOutcome
  agreed_price: number | null
  list_price: number
  rounds: NegotiationRound[]
  source: AiSource
  rule: string
}

/** AI 同士の交渉の記録。合意するか・いくらかはサーバーの規則が決め、Gemini はせりふだけを書く */
export interface AutoNegotiation {
  id: string
  item_id: string
  outcome: NegotiationOutcome
  /** 不成立なら null */
  agreed_price: number | null
  list_price: number
  /** 買い手の上限。買い手本人への応答にだけ入る(出品者には null) */
  max_price?: number | null
  rounds: NegotiationRound[]
  /** 合意したときに作られる承諾済みの交渉(offers)の id */
  offer_id: string | null
  source: AiSource
  /** 合意の決め方の説明(日本語 1〜2 文) */
  rule: string
  created_at: string
  /** 一覧(GET /items/{id}/negotiations)にだけ付く */
  buyer?: UserRef
}

// ---- 写真 ----

export interface UploadedImage {
  id: string
  url: string
  content_type: string
}

/** 写真から読み取った出品内容。自信がない項目は null。Gemini が使えないときは全部 null で source が fallback */
export interface DescribeImageResponse {
  title: string | null
  category: string | null
  condition: string | null
  brand: string | null
  description: string | null
  source: AiSource
}

// ---- お知らせ ----

export interface AppNotification {
  id: string
  type: string
  message: string
  item_id: string | null
  read: boolean
  created_at: string
}

export interface NotificationsResponse {
  unread_count: number
  notifications: AppNotification[]
}

export interface NegotiateResponse {
  acceptance: Acceptance
  reply: string
  seller_tip: string
  predicted_price: number | null
  source: AiSource
}

// ---- AI のしくみ(GET /ai/info)----

/** 交渉の成績表の、1 つの規則ぶん(直す前 / 直した後)の数字。割合は 0〜1 */
export interface NegotiationReportSide {
  /** 分け合える幅(買い手の上限 − 売り手の最低価格)のうち、売り手が取った割合の平均 */
  seller_share_mean: number
  /** 買い手の上限ちょうどの合意(買い手の得が 0 円)の割合 */
  at_max_rate: number
  /** 最低価格ちょうどの合意(売り手の得が 0 円)の割合 */
  at_floor_rate: number
  /** 合意のあと、買い手が最低価格を 1 回で言い当てられる割合 */
  guess_rate: number
  /** 合意のあと、買い手に残る有力な最低価格の候補の数(中央値) */
  likely_candidates: number
  /** 合意したとき、出品者が交渉の記録から買い手の上限を読み取れる割合 */
  buyer_max_known_rate: number
  /** 最低価格割れ・上限超えなど、安全に反した合意の件数 */
  unsafe: number
}

/** 仮定(最低価格と上限の置き方)1 つぶんの結果 */
export interface NegotiationReportCondition {
  key: string
  label: string
  assumption: string
  runs: number
  /** 合意できる組(上限 ≥ 最低価格)の数 */
  feasible: number
  agreed: number
  before: NegotiationReportSide
  after: NegotiationReportSide
  /** わざと不成立にして探る買い手が、最低価格を言い当てる割合 */
  probing: { after_1_no_deal: number; after_5_no_deals: number; seed_known: number }
}

/** 交渉の規則のシミュレーション(人の交渉のデータではない)。測った数字が無いときは available: false だけ */
export type NegotiationReport =
  | { available: false }
  | {
      available: true
      what: string
      runs_per_condition: number
      secrecy_runs_per_condition: number
      settle_share: [number, number]
      conditions: NegotiationReportCondition[]
    }

/** どの AI が何で動いているか。negotiation は 2026-12-07 に増えた項目(古いバックエンドには無い) */
export interface AiInfo {
  gemini: { connected: boolean; model: string }
  negotiation?: { rule: string; simulation: NegotiationReport }
}

// ---- 入力 ----

export interface ItemListQuery {
  q?: string
  category?: string
  cluster?: number
  status?: ItemStatus
  limit?: number
  offset?: number
}

export interface CreateItemInput {
  title: string
  description: string
  category: string
  condition: string
  price: number
  brand?: string
  image_url?: string
  /** AI 交渉の最低価格(任意)。1 以上 price 以下 */
  min_price?: number
}

export interface DescribeInput {
  title: string
  category: string
  condition: string
  brand?: string
}

export interface PriceInput {
  title: string
  category: string
  condition: string
  brand?: string
}

export interface CreateOfferInput {
  amount: number
  message?: string
}
