import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { jsonResponse, makeItem, mockFetch, renderPage } from '../test/helpers'
import { MyPage } from './MyPage'

describe('MyPage', () => {
  it('「購入した商品」に、買った商品と実際に払った金額(交渉後の金額)が出る', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({
      'GET /me/items': () => jsonResponse(200, { items: [] }),
      // 出品価格 3,000 円の商品を、交渉が成立した 2,500 円で買った注文
      'GET /me/orders': () =>
        jsonResponse(200, {
          orders: [
            {
              id: 'order1',
              item_id: 'i1',
              item_title: 'Nintendo Switch Case',
              price: 2500,
              created_at: '2026-11-14T02:00:00Z',
            },
          ],
        }),
    })
    renderPage(<MyPage />, '/me')

    await user.click(screen.getByRole('tab', { name: '購入した商品' }))

    const link = await screen.findByRole('link', { name: 'Nintendo Switch Case' })
    expect(link).toHaveAttribute('href', '/items/i1')
    const panel = screen.getByRole('tabpanel')
    expect(within(panel).getByText('¥2,500')).toBeInTheDocument()
    expect(within(panel).getByText(/購入日:2026\/11\/14/)).toBeInTheDocument()
    // タブを開いたときにサーバーから読んでいる(購入の直後でも最新が出る)
    expect(calls.filter((c) => c.key === 'GET /me/orders')).toHaveLength(1)
  })

  it('購入がまだ無いときは、その旨と「商品をさがす」を出す', async () => {
    mockFetch({ 'GET /me/orders': () => jsonResponse(200, { orders: [] }) })
    renderPage(<MyPage />, '/me?tab=orders')

    expect(await screen.findByText('まだ購入した商品はありません')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '商品をさがす' })).toBeInTheDocument()
  })
  it('「出した価格交渉」:承諾された交渉でも、自分が買った商品・売り切れた商品には「この金額で購入に進む」を出さない', async () => {
    const offer = (id: string, itemId: string, title: string) => ({
      id,
      item_id: itemId,
      item_title: title,
      buyer: { id: 'alice', name: 'アリス' },
      amount: 2500,
      message: null,
      ai_comment: null,
      status: 'accepted',
      created_at: '2026-11-14T02:00:00Z',
    })
    mockFetch({
      'GET /me/offers': () =>
        jsonResponse(200, {
          offers: [offer('o1', 'i1', '買った商品'), offer('o2', 'i2', 'ほかの人に売れた商品'), offer('o3', 'i3', 'まだ買える商品')],
        }),
      'GET /me/orders': () =>
        jsonResponse(200, {
          orders: [{ id: 'order1', item_id: 'i1', item_title: '買った商品', price: 2500, created_at: '2026-11-14T03:00:00Z' }],
        }),
      'GET /items/i2': () => jsonResponse(200, makeItem({ id: 'i2', status: 'sold' })),
      'GET /items/i3': () => jsonResponse(200, makeItem({ id: 'i3', status: 'on_sale' })),
    })
    renderPage(<MyPage />, '/me?tab=offers')

    const card = async (title: string) => (await screen.findByRole('link', { name: title })).closest('.mantine-Paper-root') as HTMLElement
    expect(within(await card('買った商品')).getByText('この商品は購入済みです')).toBeInTheDocument()
    expect(within(await card('買った商品')).queryByRole('link', { name: 'この金額で購入に進む' })).not.toBeInTheDocument()
    expect(within(await card('ほかの人に売れた商品')).getByText('この商品は売り切れました')).toBeInTheDocument()
    expect(within(await card('ほかの人に売れた商品')).queryByRole('link', { name: 'この金額で購入に進む' })).not.toBeInTheDocument()
    expect(within(await card('まだ買える商品')).getByRole('link', { name: 'この金額で購入に進む' })).toHaveAttribute('href', '/items/i3')
  })
})
