import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderPage } from '../test/helpers'
import type { NegotiationRound } from '../types'
import { NegotiationTranscript } from './NegotiationTranscript'

const round = (n: number, buyer: number, seller: number): NegotiationRound => ({
  round: n,
  buyer_offer: buyer,
  buyer_message: `¥${buyer}でいかがでしょうか。`,
  seller_ask: seller,
  seller_message: `¥${seller}でいかがでしょうか。`,
})

const FIRST_THREE = [round(1, 2800, 4000), round(2, 3200, 3800), round(3, 3200, 3600)]
const NOTE = '最後の往復の金額は規則が決めました'

describe('NegotiationTranscript(AI 同士のやりとり)', () => {
  it('最後(4 往復目)で合意した記録には、「規則が決めました」と添える', () => {
    renderPage(<NegotiationTranscript rounds={[...FIRST_THREE, round(4, 3400, 3400)]} viewer="buyer" />)

    expect(screen.getByRole('group', { name: '4 往復目・あなたの AI:¥3,400' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: '4 往復目・出品者の AI:¥3,400' })).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent(NOTE)
  })

  it('出品者から見た記録にも同じ添え書きが出る', () => {
    renderPage(<NegotiationTranscript rounds={[...FIRST_THREE, round(4, 3400, 3400)]} viewer="seller" />)

    expect(screen.getByRole('group', { name: '4 往復目・買い手の AI:¥3,400' })).toBeInTheDocument()
    expect(screen.getByText(NOTE)).toBeInTheDocument()
  })

  it('不成立の記録・3 往復目までに合意した記録には添えない', () => {
    const { unmount } = renderPage(<NegotiationTranscript rounds={[...FIRST_THREE, round(4, 3000, 3500)]} viewer="buyer" />)
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument()
    unmount()

    renderPage(<NegotiationTranscript rounds={[round(1, 2800, 4000), round(2, 3300, 3500), round(3, 3600, 3400)]} viewer="buyer" />)
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument()
  })

  it('吹き出しを 1 個ずつ見せている途中では、売り手の最後の吹き出しが出るまで添えない', () => {
    const rounds = [...FIRST_THREE, round(4, 3400, 3400)]
    const { unmount } = renderPage(<NegotiationTranscript rounds={rounds} viewer="buyer" visibleCount={7} />)
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument()
    unmount()

    renderPage(<NegotiationTranscript rounds={rounds} viewer="buyer" visibleCount={8} />)
    expect(screen.getByText(NOTE)).toBeInTheDocument()
  })
})
