import { act, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { jsonResponse, makeItem, mockFetch, renderPage } from '../test/helpers'
import type { Offer } from '../types'
import { OffersPanel } from './OffersPanel'

const PENDING: Offer = {
  id: 'o1',
  item_id: 'i1',
  item_title: 'Nintendo Switch Case',
  buyer: { id: 'carol', name: 'キャロル' },
  amount: 2600,
  message: null,
  ai_comment: null,
  status: 'pending',
  created_at: '2026-11-15T01:00:00Z',
}

describe('OffersPanel', () => {
  it('承諾を同じ瞬間に 2 回押しても、POST は 1 回だけ(2 回目でエラーを出さない)', async () => {
    const { calls } = mockFetch({
      'GET /items/i1/offers': () => jsonResponse(200, { offers: [PENDING] }),
      'POST /offers/o1/accept': () => jsonResponse(200, { ...PENDING, status: 'accepted' }),
    })
    renderPage(<OffersPanel item={makeItem({ seller: { id: 'alice', name: 'アリス' } })} onChanged={() => {}} />)

    const button = await screen.findByRole('button', { name: 'キャロル さんの ¥2,600 を承諾する' })
    // 再描画(ボタンが押せなくなる)より前に、2 回目のクリックが届く。
    // fireEvent は act の中で再描画まで済ませてしまうので、ブラウザと同じく素の click() を続けて呼ぶ
    act(() => {
      button.click()
      button.click()
    })

    // 承諾が通ると一覧を読み直す
    await waitFor(() => expect(calls.filter((c) => c.key === 'GET /items/i1/offers').length).toBeGreaterThanOrEqual(2))
    expect(calls.filter((c) => c.key === 'POST /offers/o1/accept')).toHaveLength(1)
  })
})
