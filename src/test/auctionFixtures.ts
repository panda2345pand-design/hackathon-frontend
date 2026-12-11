import type { AuctionResult, AuctionRoom } from '../lib/auctionApi'

/** テスト用のライブ競りの部屋。必要な項目だけ上書きして使う */
export function makeRoom(overrides: Partial<AuctionRoom> = {}): AuctionRoom {
  const now = Date.now()
  return {
    id: 'a1',
    join_code: '123456',
    item_id: null,
    title: 'ワイヤレスイヤホン',
    description: null,
    image_url: null,
    start_price: 3000,
    ai_market_price: 5200,
    sales_pitch: 'ノイキャン付きでこの値段、今日だけの出会いです！',
    mode: 'guest',
    status: 'open',
    entry_closes_at: new Date(now + 60_000).toISOString(),
    closed_at: null,
    server_now: new Date(now).toISOString(),
    created_by_me: false,
    participants: [
      { bid_id: 'b1', nickname: 'たかし', persona: 'direct', note: 'ずっと探してた！', is_demo_bot: true, joined_at: '2026-12-12T05:59:00Z' },
      { bid_id: 'b2', nickname: 'みさき', persona: 'osaka', note: null, is_demo_bot: true, joined_at: '2026-12-12T05:59:01Z' },
      { bid_id: 'b3', nickname: 'ふうた', persona: 'butler', note: '娘のクリスマスに', is_demo_bot: false, joined_at: '2026-12-12T05:59:02Z' },
    ],
    result: null,
    ...overrides,
  }
}

export const SOLD_RESULT: AuctionResult = {
  outcome: 'sold',
  winner_bid_id: 'b3',
  winner_nickname: 'ふうた',
  winner_persona: 'butler',
  final_price: 6300,
  // backend の規則どおり、落札額 = 2番目の上限を 100 円単位に切り上げた額
  second_highest_cap: 6250,
  start_price: 3000,
  total_bidders: 3,
  rule_summary: '2番目に高い上限をもとに決めるヴィックリー規則',
  events: [
    { at_ms: 2000, price: 3800, kind: 'drop', bid_id: 'b1', nickname: 'たかし', persona: 'direct', line: '悔しいけどここまで！' },
    { at_ms: 6000, price: 6200, kind: 'final_duel', bid_id: null, nickname: null, persona: null, line: '残り2人の一騎打ち！' },
    { at_ms: 8000, price: 6250, kind: 'drop', bid_id: 'b2', nickname: 'みさき', persona: 'osaka', line: 'あかん高すぎるわ〜' },
    { at_ms: 9000, price: 6300, kind: 'sold', bid_id: 'b3', nickname: 'ふうた', persona: 'butler', line: '落札！決めたのは2番目の人の上限です。' },
  ],
  commentary: ['執事の粘り勝ち！'],
  source: 'fallback',
}

/** 締切から elapsedMs たった、決着ずみの部屋 */
export function closedRoom(elapsedMs: number, overrides: Partial<AuctionRoom> = {}): AuctionRoom {
  const now = Date.now()
  const closedAt = new Date(now - elapsedMs).toISOString()
  return makeRoom({
    status: 'closed',
    entry_closes_at: closedAt,
    closed_at: closedAt,
    server_now: new Date(now).toISOString(),
    result: SOLD_RESULT,
    ...overrides,
  })
}
