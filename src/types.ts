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

/**
 * せりふを書く Gemini に渡す項目(given)と、渡さない項目(withheld)の名前。
 * サーバーがプロンプトを作る所から返す(画面には決め打ちで書かない)。金額は入っていない
 */
export interface NegotiationAiInputs {
  given: string[]
  withheld: string[]
}

/** 規則の試し台(POST /ai/negotiation-preview)の入力。ログインなしで、自分で決めた 3 つの数字で規則を試す */
export interface NegotiationPreviewInput {
  list_price: number
  min_price: number
  max_price: number
  /** 進め方。省略はバランス */
  pace?: NegotiationPace
}

/** 規則の試し台の結果。記録しないので id などは無い。せりふはいつも定型文(source = fallback) */
export interface NegotiationPreview {
  outcome: NegotiationOutcome
  agreed_price: number | null
  list_price: number
  rounds: NegotiationRound[]
  source: AiSource
  rule: string
  /** 本番の交渉で Gemini に渡す項目の名前(試し台そのものは Gemini を使わない)。古いバックエンドの応答には無い */
  ai_inputs?: NegotiationAiInputs | null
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
  /** せりふを書く Gemini に渡す項目・渡さない項目の名前。古いバックエンドの応答には無い */
  ai_inputs?: NegotiationAiInputs | null
  created_at: string
  /** 一覧(GET /items/{id}/negotiations)にだけ付く */
  buyer?: UserRef
  /** 買い手 AI のキャラ(せりふの口調だけに使う。金額の規則には関係しない)。古いバックエンドの応答には無い */
  persona?: string | null
  /** 買い手が選んだ進め方。交渉したその場の応答にだけ入る(一覧ではいつも balanced。古いバックエンドの応答には無い) */
  pace?: string | null
}

/** 進め方。買い手の AI の上げ方と、最後の往復の金額の位置の範囲が変わる(公開した規則の違い。Gemini は金額を決めない) */
export type NegotiationPace = 'quick' | 'balanced'

/** 成績表の、進め方ごとの数字(1 つの仮定の中で) */
export interface NegotiationPaceResult {
  key: string
  label: string
  /** 合意できる組のうち合意した割合 */
  efficiency: number
  /** 合意までの平均の往復の数 */
  rounds_mean: number
  /** 分け合える幅のうち、売り手が取った割合の平均 */
  seller_share_mean: number
  /** 買い手の得:合意額が、上限より平均で何割安いか */
  buyer_saving_mean: number
  /** 合意のあと、買い手が最低価格を 1 回で言い当てられる割合 */
  guess_rate: number
}

/** 買い手 AI のキャラ。口調だけが変わり、金額は公開した規則が決める */
export type NegotiationPersona =
  | 'standard'
  | 'osaka'
  | 'butler'
  | 'direct'
  | 'kyoto'
  | 'edokko'
  | 'samurai'
  | 'gyaru'
  | 'analyst'
  | 'neko'

// ---- AI 専属店員 ----

/** pitch = 売り込みのひとこと(質問は空でよい)/ qa = 買い手の質問に答える */
export type AiClerkMode = 'qa' | 'pitch'

export interface AiClerkInput {
  question?: string
  mode: AiClerkMode
}

/** AI 専属店員の返事。出品者の最低価格は AI に渡していないので、返事にも出ない */
export interface AiClerkReply {
  reply: string
  highlights: string[]
  disclaimer: string
  source: AiSource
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

/** 上限を低めに入れる買い手は得か(交渉の成績表)。割合は 0〜1 */
export interface NegotiationLowball {
  /** 本当の上限から下げた割合(0 = 正直に入れる) */
  cut: number
  /** 合意できたはずなのに、不成立になる割合 */
  no_deal_rate: number
  /** 得((本当の上限 − 合意額)÷ 本当の上限)の平均。不成立は 0 として入れる */
  gain_mean: number
  /** 成立したときだけの、得の平均 */
  gain_when_agreed_mean: number
}

/** 仮定(最低価格と上限の置き方)1 つぶんの、いまの規則の結果。割合は 0〜1 */
/** 円で見た得(出品価格ごと。合意した組の平均) */
export interface NegotiationYenRow {
  list_price: number
  agreed: number
  /** 買い手の得:上限 − 合意額 の平均(円) */
  buyer_gain_yen_mean: number
  /** 売り手の得:合意額 − 最低価格 の平均(円) */
  seller_gain_yen_mean: number
}

export interface NegotiationReportCondition {
  key: string
  /** 利用者向けの短い名前(例「ふつうの出品」) */
  label: string
  /** 利用者向けの、仮定の説明 */
  assumption: string
  runs: number
  /** 合意できる組(上限 ≥ 最低価格)の数 */
  feasible: number
  agreed: number
  /** 最低価格割れ・上限超えなど、安全に反した合意の件数 */
  unsafe: number
  /** 買い手の得:合意額が、上限より平均で何割安いか */
  buyer_saving_mean: number
  /** 合意額が、出品価格より平均で何割安いか */
  discount_mean: number
  /** 売り手の得:合意額が、最低価格より平均で何割高いか */
  seller_gain_mean: number
  /** 分け合える幅(買い手の上限 − 売り手の最低価格)のうち、売り手が取った割合の平均 */
  seller_share_mean: number
  /** 買い手の上限ちょうどの合意(買い手の得が 0 円)の割合 */
  at_max_rate: number
  /** 最低価格ちょうどの合意(売り手の得が 0 円)の割合 */
  at_floor_rate: number
  /** 分け合える幅が 200 円以上ある組のうち、どちらかが幅を全部取った合意の割合 */
  one_sided_rate: number
  lowball: NegotiationLowball[]
  /** 円で見た得(出品価格ごと)。2026-12-08 に増えた項目(古いバックエンドには無い) */
  yen_by_price?: NegotiationYenRow[]
  /** 2 往復目からの提示のうち、前の往復と同じ金額だった割合(限度に達した AI が動けない往復) */
  still_rate: number
  /** 合意のあと、買い手が最低価格を 1 回で言い当てられる割合 */
  guess_rate: number
  /** 合意したとき、出品者が交渉の記録から買い手の上限を読み取れる割合 */
  buyer_max_known_rate: number
  /** わざと不成立にして探る買い手が、最低価格を言い当てる割合 */
  probing: { after_1_no_deal: number; after_5_no_deals: number }
  /** 進め方ごとの数字。2026-12-12 に増えた項目(古いバックエンドには無い) */
  paces?: NegotiationPaceResult[]
}

/** 交渉の規則のシミュレーション(人の交渉のデータではない)。測った数字が無いときは available: false だけ */
export type NegotiationReport =
  | { available: false }
  | {
      available: true
      what: string
      runs_per_condition: number
      secrecy_runs_per_condition: number
      conditions: NegotiationReportCondition[]
    }

/** どの AI が何で動いているか。negotiation は 2026-12-07 に増えた項目(古いバックエンドには無い) */
export interface AiInfo {
  gemini: { connected: boolean; model: string }
  negotiation?: {
    rule: string
    simulation: NegotiationReport
    /** 進め方の一覧(2026-12-12 に増えた項目) */
    paces?: { key: string; label: string; description: string }[]
  }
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
