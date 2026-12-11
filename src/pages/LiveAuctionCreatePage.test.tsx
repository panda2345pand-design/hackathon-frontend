import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { makeRoom } from '../test/auctionFixtures'
import { jsonResponse, mockFetch, renderPage } from '../test/helpers'

const ACTIVE = {
  auctions: [
    {
      join_code: '123456',
      title: 'ワイヤレスイヤホン',
      image_url: null,
      start_price: 3000,
      mode: 'guest',
      status: 'open',
      participant_count: 5,
      entry_closes_at: '2026-12-12T06:00:00Z',
      server_now: '2026-12-12T05:59:10Z',
    },
  ],
}

afterEach(() => vi.unstubAllEnvs())

describe('LiveAuctionCreatePage(ライブ競りの入口)', () => {
  it('ログインなしでも開催中の一覧が見え、参加と大画面へのリンクがある。開催はログインを求める', async () => {
    mockFetch({ 'GET /auctions/active': () => jsonResponse(200, ACTIVE) })
    renderPage(<App />, '/live/new', { status: 'signedOut', user: null })

    expect(await screen.findByTestId('lobby-card')).toHaveTextContent('5 人参加')
    expect(screen.getByRole('link', { name: 'スマホで参加' })).toHaveAttribute('href', '/live/123456')
    expect(screen.getByRole('link', { name: '大画面で見る' })).toHaveAttribute('href', '/live/123456/screen')
    expect(screen.getByRole('link', { name: 'ログインして開催する' })).toBeInTheDocument()
  })

  it('見本を 1 クリックで入れて開催すると、作った競りの大画面へ進む', async () => {
    const { calls } = mockFetch({
      'GET /auctions/active': () => jsonResponse(200, { auctions: [] }),
      'POST /auctions': () => jsonResponse(201, { ...makeRoom({ join_code: '654321' }), created_by_me: true }),
      'GET /auctions/654321': () => jsonResponse(200, makeRoom({ join_code: '654321', created_by_me: true })),
    })
    renderPage(<App />, '/live/new')

    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /ワイヤレスイヤホン ¥6,500/ }))
    await user.click(screen.getByRole('button', { name: 'ライブ競りを開始して大画面を開く' }))

    expect(await screen.findByTestId('join-code')).toHaveTextContent('654321')
    expect(calls.find((c) => c.key === 'POST /auctions')?.body).toEqual({
      item_id: null,
      title: 'ワイヤレスイヤホン',
      description: 'ノイズキャンセリング付き。ケース・充電ケーブルあり。使用 3 か月。',
      image_url: null,
      start_price: 3300,
      reserve_price: 5200,
      duration_seconds: 90,
      mode: 'guest',
      seed_demo_bots: true,
    })
  })

  it('最低落札価格はふだん伏せ字(大画面に映しても見えない)で、目のボタンで表示を切り替えられる', async () => {
    mockFetch({ 'GET /auctions/active': () => jsonResponse(200, { auctions: [] }) })
    renderPage(<App />, '/live/new')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /ワイヤレスイヤホン ¥6,500/ }))

    const reserve = screen.getByLabelText('最低落札価格(円)')
    expect(reserve).toHaveAttribute('type', 'password')
    expect(reserve).toHaveValue('5200')
    await user.click(screen.getByRole('button', { name: '最低落札価格の表示を切り替える' }))
    expect(reserve).toHaveAttribute('type', 'text')
  })

  it('ふだん(VITE_AUCTION_MEMBER_MODE なし)は本番購入モードを出さず、商品ページから来ても体験モードで開く(商品とはつながない)', async () => {
    const { calls } = mockFetch({
      'GET /auctions/active': () => jsonResponse(200, { auctions: [] }),
      'POST /auctions': () => jsonResponse(201, { ...makeRoom({ join_code: '654321' }), created_by_me: true }),
      'GET /auctions/654321': () => jsonResponse(200, makeRoom({ join_code: '654321', created_by_me: true })),
    })
    renderPage(<App />, '/live/new?item_id=i1&title=%E3%82%A4%E3%83%A4%E3%83%9B%E3%83%B3&price=6500&image_url=https%3A%2F%2Fapi.example%2Fimages%2Fp1')
    const user = userEvent.setup()

    expect(await screen.findByLabelText('商品名')).toHaveValue('イヤホン')
    expect(screen.queryByRole('radio', { name: '本番購入モード' })).not.toBeInTheDocument()
    expect(screen.queryByText(/出品中の商品とつないで開催します/)).not.toBeInTheDocument()
    expect(screen.getByText('体験モード: ログインなしで会場の全員が参加できます。お金は動きません')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: /AI の練習相手 3 人を入れる/ })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'ライブ競りを開始して大画面を開く' }))

    expect(await screen.findByTestId('join-code')).toHaveTextContent('654321')
    expect(calls.find((c) => c.key === 'POST /auctions')?.body).toMatchObject({
      item_id: null,
      title: 'イヤホン',
      image_url: 'https://api.example/images/p1',
      mode: 'guest',
      seed_demo_bots: true,
    })
  })

  it('VITE_AUCTION_MEMBER_MODE=true のときだけ本番購入モードを選べ、選ぶと AI の練習相手を入れない(seed_demo_bots: false)', async () => {
    vi.stubEnv('VITE_AUCTION_MEMBER_MODE', 'true')
    const { calls } = mockFetch({
      'GET /auctions/active': () => jsonResponse(200, { auctions: [] }),
      'POST /auctions': () => jsonResponse(201, { ...makeRoom({ join_code: '654321', mode: 'member' }), created_by_me: true }),
      'GET /auctions/654321': () => jsonResponse(200, makeRoom({ join_code: '654321', mode: 'member', created_by_me: true })),
    })
    renderPage(<App />, '/live/new?item_id=i1&title=%E3%82%A4%E3%83%A4%E3%83%9B%E3%83%B3&price=6500')
    const user = userEvent.setup()

    expect(await screen.findByRole('switch', { name: /AI の練習相手 3 人を入れる/ })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: '本番購入モード' }))
    expect(screen.queryByRole('switch', { name: /AI の練習相手/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ライブ競りを開始して大画面を開く' }))

    expect(await screen.findByTestId('join-code')).toHaveTextContent('654321')
    expect(calls.find((c) => c.key === 'POST /auctions')?.body).toMatchObject({ item_id: 'i1', mode: 'member', seed_demo_bots: false })
  })

  it('6桁でない番号は先へ進めない', async () => {
    mockFetch({ 'GET /auctions/active': () => jsonResponse(200, { auctions: [] }) })
    renderPage(<App />, '/live/new')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('参加番号(6桁)'), '123')
    await user.click(screen.getByRole('button', { name: '番号で参加する' }))
    expect(screen.getByText('6桁の番号を入力してください')).toBeInTheDocument()
  })
})
