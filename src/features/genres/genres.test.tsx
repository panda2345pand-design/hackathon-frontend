import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { jsonResponse, mockFetch, renderPage } from '../../test/helpers'
import { FeaturePage, GenrePage } from './GenrePages'
import { GenreShelf } from './GenreShelf'
import { GENRES } from './genreThemes'
import { daysLeft, periodText, reasonText } from './period'

const ITEM = {
  id: 'i1',
  title: 'Pink ribbon bag',
  price: 1800,
  category: 'Women',
  condition: 'Good',
  image_url: null,
  status: 'on_sale',
  cluster_id: null,
  like_count: 0,
  created_at: '2026-12-01T00:00:00Z',
  genre_reason: { source: 'title', word: 'pink' },
}

const TREND = {
  id: 'trend-20261212-0',
  kind: 'trend',
  title: 'フィルムカメラ',
  lead: '若い人のあいだで話題',
  starts_on: '2026-12-12',
  ends_on: '2026-12-19',
  words: ['film camera', 'フィルムカメラ'],
  basis: 'AI(Gemini)が Google 検索で調べた流行',
  sources: [{ title: '例のページ', uri: 'https://example.com/a' }],
  queries: ['フィルムカメラ 流行'],
  researched_at: '2026-12-12T14:33+09:00',
  count: 0,
}

describe('ジャンル特集', () => {
  it('常設は 10 ジャンル', () => {
    expect(GENRES).toHaveLength(10)
    expect(new Set(GENRES.map((g) => g.slug)).size).toBe(10)
  })

  it('期間と残りの日数を日本時間で出す', () => {
    const today = new Date('2026-12-12T10:00:00+09:00')
    expect(daysLeft('2026-12-19', today)).toBe(7)
    expect(daysLeft('2026-12-12', today)).toBe(0)
    expect(periodText({ starts_on: '2026-12-01', ends_on: '2026-12-31' }, today)).toBe('12/1〜12/31(あと 19 日)')
    expect(periodText({ starts_on: '2026-12-01', ends_on: '2026-12-12' }, today)).toBe('12/1〜12/12(今日まで)')
  })

  it('分けた根拠を日本語にする(カテゴリは日本語の名前で)', () => {
    expect(reasonText({ source: 'title', word: 'pink' })).toBe('商品名に「pink」')
    expect(reasonText({ source: 'description', word: '昭和' })).toBe('説明に「昭和」')
    expect(reasonText({ source: 'category', word: 'Electronics' })).toBe('カテゴリ「家電・ゲーム」')
  })

  it('ホームの入口:期間限定の札と 10 ジャンルの入口を出す', async () => {
    mockFetch({
      'GET /genres': () =>
        jsonResponse(200, { genres: [{ slug: 'kawaii', count: 12 }], limited: [TREND], trend_status: 'ready' }),
    })
    renderPage(<GenreShelf />)
    expect(await screen.findByText('フィルムカメラ')).toBeInTheDocument()
    expect(screen.getByText('期間限定')).toBeInTheDocument()
    expect(screen.getByText('AI が調べた流行')).toBeInTheDocument()
    expect(screen.getByText('まだ出品がありません')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /かわいいもの/ })).toHaveAttribute('href', '/genres/kawaii')
    expect(screen.getByText('12 件')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /./ }).filter((a) => a.getAttribute('href')?.startsWith('/genres/'))).toHaveLength(10)
  })

  it('特集ページ:ジャンルの見た目の範囲(data-genre)の中に、商品と分けた根拠を出す', async () => {
    mockFetch({ 'GET /genres/kawaii/items': () => jsonResponse(200, { items: [ITEM], total: 1 }) })
    const { container } = renderPage(
      <Routes>
        <Route path="/genres/:slug" element={<GenrePage />} />
      </Routes>,
      '/genres/kawaii',
    )
    expect(await screen.findByText('分けた根拠:商品名に「pink」')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'かわいいもの' })).toBeInTheDocument()
    expect(container.querySelector('.genre-page')).toHaveAttribute('data-genre', 'kawaii')
  })

  it('流行の特集:期間・出典・AI が検索した言葉を出す。終わった特集は「終了しました」', async () => {
    mockFetch({ 'GET /features/trend-20261212-0/items': () => jsonResponse(200, { items: [], total: 0, feature: TREND }) })
    renderPage(
      <Routes>
        <Route path="/features/:id" element={<FeaturePage />} />
      </Routes>,
      '/features/trend-20261212-0',
    )
    expect(await screen.findByRole('heading', { level: 1, name: 'フィルムカメラ' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '出典:例のページ' })).toHaveAttribute('href', 'https://example.com/a')
    expect(screen.getByRole('link', { name: 'フィルムカメラ 流行' })).toBeInTheDocument()
    expect(screen.getByText(/調べた日時 2026-12-12 14:33/)).toBeInTheDocument()
    expect(screen.getByText(/下の出典の記事をもとに/)).toBeInTheDocument()
    expect(screen.getByText('まだこの特集に合う出品がありません')).toBeInTheDocument()
  })

  it('流行の特集:出典が取れなかった回は、説明の文を出さずに「出典が取れませんでした」と書く', async () => {
    // バックエンドが説明を消し忘れても(lead が残っていても)、出典が無ければ画面に出さない
    const unsourced = { ...TREND, sources: [], search_entry_html: '<div>候補</div>' }
    mockFetch({ 'GET /features/trend-20261212-0/items': () => jsonResponse(200, { items: [], total: 0, feature: unsourced }) })
    renderPage(
      <Routes>
        <Route path="/features/:id" element={<FeaturePage />} />
      </Routes>,
      '/features/trend-20261212-0',
    )
    expect(await screen.findByText(/出典\(記事の URL\)が取れませんでした/)).toBeInTheDocument()
    expect(screen.queryByText('若い人のあいだで話題')).not.toBeInTheDocument()
    expect(screen.queryByText(/下の出典の記事をもとに/)).not.toBeInTheDocument()
    // Google 検索の候補は、スクリプトを動かさない枠に入れて出す
    const frame = screen.getByTitle('Google 検索の候補')
    expect(frame).toHaveAttribute('sandbox', 'allow-popups allow-popups-to-escape-sandbox')
  })

  it('期間が終わった特集を開くと「終了しました」', async () => {
    mockFetch({})
    renderPage(
      <Routes>
        <Route path="/features/:id" element={<FeaturePage />} />
      </Routes>,
      '/features/trend-old',
    )
    expect(await screen.findByText('この特集は終了しました')).toBeInTheDocument()
  })

  it('サーバーの失敗は「終了しました」にせず、やり直せる表示にする', async () => {
    mockFetch({ 'GET /features/season-osouji/items': () => jsonResponse(500, { detail: { code: 'internal', message: '失敗' } }) })
    renderPage(
      <Routes>
        <Route path="/features/:id" element={<FeaturePage />} />
      </Routes>,
      '/features/season-osouji',
    )
    expect(await screen.findByRole('button', { name: /再読み込み|もう一度/ })).toBeInTheDocument()
    expect(screen.queryByText('この特集は終了しました')).not.toBeInTheDocument()
  })

  it('全件に届くまで「もっと見る」で続きを読む', async () => {
    const { calls } = mockFetch({
      'GET /genres/kawaii/items': () => {
        const second = calls.filter((c) => c.key === 'GET /genres/kawaii/items').length > 1
        return jsonResponse(200, { items: [{ ...ITEM, id: second ? 'i2' : 'i1' }], total: 2 })
      },
    })
    renderPage(
      <Routes>
        <Route path="/genres/:slug" element={<GenrePage />} />
      </Routes>,
      '/genres/kawaii',
    )
    await userEvent.click(await screen.findByRole('button', { name: 'もっと見る' }))
    expect(await screen.findByText('2 件中 2 件を表示')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'もっと見る' })).not.toBeInTheDocument()
  })
})
