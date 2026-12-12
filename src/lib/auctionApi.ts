/**
 * AI ライブ競りの API(backend の app/routers/auctions.py)。形は共通契約 spec_major_contract.md の第2章どおり。
 * ふつうの API(src/api)と同じく、ベース URL は config の API_URL、ログイン中なら Authorization: Bearer を付ける。
 * それに加えて、ログインなしで参加した人は「参加の合言葉」(guest_token)を X-Auction-Token で送る。
 * 合言葉は端末の localStorage に競りの番号ごとに置く(同じ端末なら、入れ直し・結果の確認ができる)。
 */
import { ApiError, getAuthToken, toApiError } from '../api/client'
import { API_URL } from '../config'
import type { NegotiationPersona } from '../types'

// ---- 型 ----

export type AuctionPersona = NegotiationPersona
export type AuctionMode = 'guest' | 'member'
/** 戦略(攻め・ふつう・控えめ)。せりふの口調と演出だけに使い、金額・勝ち負けには使わない */
export type AuctionStrategy = 'aggressive' | 'normal' | 'cautious'
export type AuctionStatus = 'open' | 'closing' | 'closed'

export interface CreateAuctionInput {
  item_id: string | null
  title: string
  description?: string
  image_url: string | null
  start_price: number
  reserve_price: number
  duration_seconds: number
  mode: AuctionMode
  seed_demo_bots: boolean
}

export interface CreatedAuction {
  id: string
  join_code: string
  title: string
  image_url: string | null
  start_price: number
  ai_market_price: number | null
  sales_pitch: string
  mode: AuctionMode
  status: AuctionStatus
  entry_closes_at: string
  server_now: string
  created_by_me: boolean
}

export interface ActiveAuction {
  join_code: string
  title: string
  image_url: string | null
  start_price: number
  mode: AuctionMode
  status: AuctionStatus
  participant_count: number
  entry_closes_at: string
  server_now: string
}

export interface AuctionParticipant {
  bid_id: string
  nickname: string
  persona: AuctionPersona
  note: string | null
  is_demo_bot: boolean
  joined_at: string
}

export type AuctionEventKind = 'drop' | 'final_duel' | 'sold' | (string & {})

export interface AuctionEvent {
  at_ms: number
  price: number
  kind: AuctionEventKind
  bid_id: string | null
  nickname: string | null
  persona: AuctionPersona | null
  line: string
}

export interface AuctionResult {
  outcome: 'sold' | 'no_sale'
  winner_bid_id: string | null
  winner_nickname: string | null
  winner_persona: AuctionPersona | null
  final_price: number | null
  second_highest_cap: number | null
  start_price: number
  total_bidders: number
  rule_summary: string
  events: AuctionEvent[]
  commentary: string[]
  source: 'gemini' | 'fallback'
}

export interface AuctionRoom {
  id: string
  join_code: string
  item_id: string | null
  title: string
  description: string | null
  image_url: string | null
  start_price: number
  ai_market_price: number | null
  sales_pitch: string | null
  mode: AuctionMode
  status: AuctionStatus
  entry_closes_at: string
  closed_at: string | null
  server_now: string
  created_by_me: boolean
  participants: AuctionParticipant[]
  result: AuctionResult | null
}

export interface PlaceBidInput {
  nickname: string
  cap: number
  persona: AuctionPersona
  strategy: AuctionStrategy
  note: string
  guest_token: string | null
}

export interface PlacedBid {
  bid_id: string
  guest_token: string
  nickname: string
  persona: AuctionPersona
  /** 古い backend は返さない */
  strategy?: AuctionStrategy
  cap: number
  updated: boolean
}

/**
 * 「もし上限を cap にしていたら」の 1 行(本人の /me にだけ来る)。
 * win = 勝ち・pay を払う / lose = 負け・払いなし / tie = 同額(先に入れた人が勝ち)/
 * unknown = 勝った人の上限・最低落札価格(どちらも非公開)しだい。勝てたら pay〜pay_max を払う
 */
export interface WhatIfRow {
  cap: number
  kind: 'win' | 'lose' | 'tie' | 'unknown'
  pay: number | null
  pay_max: number | null
  is_mine: boolean
}

export interface WhatIf {
  my_cap: number
  won: boolean
  sold: boolean
  final_price: number | null
  rows: WhatIfRow[]
}

export interface MyAuctionResult {
  joined: boolean
  bid_id: string | null
  nickname: string | null
  persona: AuctionPersona | null
  /** 古い backend は返さない */
  strategy?: AuctionStrategy | null
  my_cap: number | null
  status: AuctionStatus
  won: boolean | null
  final_price: number | null
  saved_yen: number | null
  dropped_at_price: number | null
  can_purchase: boolean
  item_id: string | null
  /** 締めたあとだけ。古い backend は返さない */
  what_if?: WhatIf | null
}

// ---- キャラ(BE と同じ ID。金額の計算には使わず、せりふの口調だけに使う) ----

export interface PersonaInfo {
  id: AuctionPersona
  label: string
  short: string
}

export const PERSONAS: PersonaInfo[] = [
  { id: 'standard', label: '標準', short: 'おまかせ' },
  { id: 'osaka', label: '大阪のおばちゃん', short: '大阪' },
  { id: 'butler', label: 'ていねいな執事', short: '執事' },
  { id: 'direct', label: '熱血マニア', short: 'マニア' },
  { id: 'kyoto', label: '京都のはんなり女将', short: '京都' },
  { id: 'edokko', label: '江戸っ子の大将', short: '江戸っ子' },
  { id: 'samurai', label: '義理堅い武士', short: '武士' },
  { id: 'gyaru', label: '元気なギャル', short: 'ギャル' },
  { id: 'analyst', label: '冷静なアナリスト', short: 'アナリスト' },
  { id: 'neko', label: 'のんびり猫', short: '猫' },
]

export function personaInfo(id: string | null | undefined): PersonaInfo {
  return PERSONAS.find((p) => p.id === id) ?? PERSONAS[0]
}

// ---- 戦略(BE と同じ ID。キャラとは別の項目で、せりふの演出だけを変える) ----

export interface StrategyInfo {
  id: AuctionStrategy
  label: string
  hint: string
}

export const STRATEGIES: StrategyInfo[] = [
  { id: 'aggressive', label: '攻め', hint: '序盤から強気の実況' },
  { id: 'normal', label: 'ふつう', hint: '自然体' },
  { id: 'cautious', label: '控えめ', hint: '手の内を見せない' },
]

export function strategyInfo(id: string | null | undefined): StrategyInfo {
  return STRATEGIES.find((s) => s.id === id) ?? STRATEGIES[1]
}

// ---- 参加の合言葉(guest_token)の保存 ----

const tokenKey = (code: string) => `nego:auction:token:${code}`

export function loadAuctionToken(code: string): string | null {
  try {
    return window.localStorage.getItem(tokenKey(code))
  } catch {
    return null
  }
}

export function saveAuctionToken(code: string, token: string): void {
  try {
    window.localStorage.setItem(tokenKey(code), token)
  } catch {
    // 保存できない端末(プライベートモードなど)でも入札そのものは通っている
  }
}

// ---- 通信 ----

/**
 * 1 回の問い合わせを待つ長さ。締め(締切後の最初の GET と「今すぐ開始」)はサーバーが Gemini を最大 10 秒待つので、
 * それより長くする。会場の回線で応答が返らないまま固まっても、ここで切れば次の周期で読み直せる。
 */
export const AUCTION_TIMEOUT_MS = 12_000

export const TIMEOUT_MESSAGE = 'サーバーの応答に時間がかかっています。少し待ってから、もう一度お試しください'

interface AuctionRequestOptions {
  method?: 'GET' | 'POST'
  body?: unknown
  auctionToken?: string | null
}

async function auctionRequest<T>(path: string, options: AuctionRequestOptions = {}): Promise<T> {
  const { method = 'GET', body, auctionToken } = options
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const token = await getAuthToken()
  if (token) headers.Authorization = `Bearer ${token}`
  if (auctionToken) headers['X-Auction-Token'] = auctionToken

  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, AUCTION_TIMEOUT_MS)
  let response: Response
  let text: string
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    })
    text = await response.text()
  } catch {
    if (timedOut) throw new ApiError(0, 'timeout', TIMEOUT_MESSAGE)
    throw new ApiError(0, 'network', 'サーバーに接続できませんでした。通信環境を確認して、もう一度お試しください')
  } finally {
    clearTimeout(timer)
  }
  let payload: unknown
  try {
    payload = text ? (JSON.parse(text) as unknown) : undefined
  } catch {
    payload = undefined
  }
  if (!response.ok) throw toAuctionError(response.status, payload)
  return payload as T
}

/** 上限の刻み(backend は 100 円単位の上限だけを受け付け、それ以外は 422) */
export const CAP_STEP = 100
/** 上限の最大(backend の cap の上限と同じ) */
export const CAP_MAX = 9_999_900

/** 100 円単位に切り上げる */
export function ceilToStep(yen: number): number {
  return Math.ceil(yen / CAP_STEP) * CAP_STEP
}

export const CAP_STEP_MESSAGE = '上限金額は 100 円単位(例: 5,000 円)で入力してください'

/**
 * エラー応答を ApiError にする。FastAPI の入力検証(detail が配列)で上限 cap が弾かれたときは、
 * 「入力内容を確認してください」ではなく、何を直せばよいかが分かる日本語にする(code: invalid_cap)。
 */
function toAuctionError(status: number, payload: unknown): ApiError {
  const detail = typeof payload === 'object' && payload !== null ? (payload as { detail?: unknown }).detail : undefined
  if (status === 422 && Array.isArray(detail)) {
    const capError = detail.some(
      (d) => typeof d === 'object' && d !== null && Array.isArray((d as { loc?: unknown }).loc) && (d as { loc: unknown[] }).loc.includes('cap'),
    )
    if (capError) return new ApiError(422, 'invalid_cap', CAP_STEP_MESSAGE)
  }
  return toApiError(status, payload)
}

const room = (code: string) => `/auctions/${encodeURIComponent(code)}`

export const createAuction = (input: CreateAuctionInput) =>
  auctionRequest<CreatedAuction>('/auctions', { method: 'POST', body: input })

export const listActiveAuctions = () => auctionRequest<{ auctions: ActiveAuction[] }>('/auctions/active')

export const getAuction = (code: string) => auctionRequest<AuctionRoom>(room(code))

export const placeAuctionBid = (code: string, input: PlaceBidInput) =>
  auctionRequest<PlacedBid>(`${room(code)}/bids`, { method: 'POST', body: input })

export const getMyAuctionResult = (code: string, auctionToken: string | null) =>
  auctionRequest<MyAuctionResult>(`${room(code)}/me`, { auctionToken })

export const closeAuctionNow = (code: string) =>
  auctionRequest<AuctionRoom>(`${room(code)}/close-now`, { method: 'POST' })

// ---- 時刻と、競りの再生 ----

/** サーバーの日時を ms にする(タイムゾーンの印がなければ UTC として読む)。読めなければ null */
export function parseServerMs(iso: string | null | undefined): number | null {
  if (!iso) return null
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(iso)
  const ms = Date.parse(hasZone ? iso : `${iso}Z`)
  return Number.isNaN(ms) ? null : ms
}

/** 締切のあと、3・2・1 を数える長さ */
export const COUNTDOWN_MS = 3000
/** 木槌が鳴ってから、落札の帯を出すまでの間 */
export const SOLD_HOLD_MS = 600

export type ReplayPhase = 'countdown' | 'running' | 'done'

export interface ReplayFrame {
  phase: ReplayPhase
  /** countdown のときの残り(3, 2, 1) */
  countdown: number
  /** いまの値段(価格クロック) */
  price: number
  /** すでに起きた出来事 */
  happened: AuctionEvent[]
  /** 脱落した代理人の bid_id と、残したせりふ */
  dropped: Map<string, AuctionEvent>
  duel: boolean
  /** 最後に起きた出来事(実況の帯に出す) */
  latest: AuctionEvent | null
}

/**
 * 競りの再生の、ある瞬間の様子。elapsedMs は「締切(closed_at)からの経過」。
 * どの端末も同じサーバー時刻から数えるので、大画面とスマホが同じ場面を映す。
 * 値段は出来事と出来事のあいだを直線でつなぐ(出来事の値段はサーバーの規則が決めたもの。画面は間をつなぐだけ)。
 */
export function replayFrame(result: AuctionResult, elapsedMs: number): ReplayFrame {
  const events = [...result.events].sort((a, b) => a.at_ms - b.at_ms)
  const end = events.length ? events[events.length - 1].at_ms : 0
  const t = elapsedMs - COUNTDOWN_MS
  if (t < 0) {
    return {
      phase: 'countdown',
      countdown: Math.min(3, Math.ceil(-t / 1000)),
      price: result.start_price,
      happened: [],
      dropped: new Map(),
      duel: false,
      latest: null,
    }
  }
  const happened = events.filter((e) => e.at_ms <= t)
  let price = result.start_price
  const prev = happened[happened.length - 1]
  const next = events[happened.length]
  const fromMs = prev ? prev.at_ms : 0
  const fromPrice = prev ? prev.price : result.start_price
  if (next) {
    const span = Math.max(1, next.at_ms - fromMs)
    price = Math.round(fromPrice + ((next.price - fromPrice) * (t - fromMs)) / span)
  } else {
    price = result.final_price ?? fromPrice
  }
  const dropped = new Map<string, AuctionEvent>()
  for (const e of happened) if (e.kind === 'drop' && e.bid_id) dropped.set(e.bid_id, e)
  return {
    phase: t >= end + SOLD_HOLD_MS || events.length === 0 ? 'done' : 'running',
    countdown: 0,
    price,
    happened,
    dropped,
    duel: happened.some((e) => e.kind === 'final_duel'),
    latest: prev ?? null,
  }
}

/** 再生の基準になる締切の時刻(closed_at、無ければ entry_closes_at) */
export function replayStartMs(room: Pick<AuctionRoom, 'closed_at' | 'entry_closes_at'>): number | null {
  return parseServerMs(room.closed_at) ?? parseServerMs(room.entry_closes_at)
}

/**
 * 落札額を何が決めたか。backend の規則(auction_rule.price_for)は
 * 落札額 = min(勝者の上限, 100 円切り上げ(max(最低落札価格, 2番目の上限)))。
 * 2番目の人がいない、または 2番目の上限(100 円切り上げ)より落札額が高いなら、決めたのは最低落札価格。
 */
export function priceBasis(result: Pick<AuctionResult, 'second_highest_cap' | 'final_price'>): 'second' | 'reserve' {
  const second = result.second_highest_cap
  if (second === null) return 'reserve'
  if (result.final_price !== null && result.final_price > ceilToStep(second)) return 'reserve'
  return 'second'
}

/** 落札額の決まり方を、画面に出す一文にする */
export function priceBasisText(result: Pick<AuctionResult, 'second_highest_cap' | 'final_price'>): string {
  if (priceBasis(result) === 'second') return '決めたのは2番目の人の上限。勝者の上限は非公開'
  return result.second_highest_cap === null
    ? '競う相手がいなかったので、出品者が決めた最低落札価格で落札。勝者の上限は非公開'
    : '2番目の上限が最低落札価格に届かなかったので、最低落札価格で落札。勝者の上限は非公開'
}

/** 参加者を「本物の参加者」と「開催者が足した AI の練習相手(is_demo_bot)」に分けて数える */
export function countParticipants(participants: Pick<AuctionParticipant, 'is_demo_bot'>[]): { people: number; bots: number } {
  const bots = participants.filter((p) => p.is_demo_bot).length
  return { people: participants.length - bots, bots }
}

/** 人数の表示(例:「5 人が参加中(ほかに AI の練習相手 3 人)」) */
export function participantsLabel(participants: Pick<AuctionParticipant, 'is_demo_bot'>[]): string {
  const { people, bots } = countParticipants(participants)
  return bots > 0 ? `${people} 人が参加中(ほかに AI の練習相手 ${bots} 人)` : `${people} 人が参加中`
}

/** この人数を超えたら、大画面のカードを小さくする(1280×720 に収める) */
export const DENSE_AGENTS_AFTER = 9

/** 参加用の URL(この画面を開いている場所と同じ origin) */
export function joinUrl(code: string): string {
  return `${window.location.origin}/live/${code}`
}
