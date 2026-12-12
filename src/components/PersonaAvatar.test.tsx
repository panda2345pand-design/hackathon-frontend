import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { PERSONAS } from '../lib/personas'
import { renderPage } from '../test/helpers'
import type { NegotiationPersona, NegotiationRound } from '../types'
import { NegotiationTranscript } from './NegotiationTranscript'
import { PersonaAvatar } from './PersonaAvatar'
import { PersonaPicker } from './PersonaPicker'

describe('PersonaAvatar(キャラの顔アイコン)', () => {
  it('10 種のキャラそれぞれに、自分の顔を描く', () => {
    renderPage(
      <div>
        {PERSONAS.map((p) => (
          <PersonaAvatar key={p.id} persona={p.id} label={p.label} />
        ))}
      </div>,
    )
    expect(PERSONAS).toHaveLength(10)
    for (const p of PERSONAS) {
      expect(screen.getByRole('img', { name: p.label })).toHaveAttribute('data-persona', p.id)
    }
  })

  it('知らない ID や空のときは標準の顔にする(古い・新しいバックエンドでも落ちない)', () => {
    renderPage(
      <div>
        <PersonaAvatar persona="unknown" label="a" />
        <PersonaAvatar persona={null} label="b" />
        <PersonaAvatar persona="__proto__" label="c" />
      </div>,
    )
    for (const name of ['a', 'b', 'c']) {
      expect(screen.getByRole('img', { name })).toHaveAttribute('data-persona', 'standard')
    }
  })

  it('label が無いときは飾りとして扱い、読み上げない', () => {
    renderPage(<PersonaAvatar persona="osaka" />)
    expect(screen.getByTestId('persona-avatar')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('PersonaPicker(キャラの選び方)', () => {
  function Harness() {
    const [value, setValue] = useState<NegotiationPersona>('standard')
    return (
      <div role="radiogroup" aria-label="キャラ">
        <PersonaPicker value={value} onChange={setValue} />
      </div>
    )
  }

  it('はじめは標準が選ばれていて、小さなカードを押すとそのキャラに変わり、口調の見本が出る', async () => {
    renderPage(<Harness />)
    const group = screen.getByRole('radiogroup', { name: 'キャラ' })
    expect(within(group).getAllByRole('radio')).toHaveLength(10)
    expect(within(group).getByRole('radio', { name: /標準/ })).toBeChecked()

    await userEvent.setup().click(within(group).getByRole('radio', { name: 'のんびり猫' }))
    expect(within(group).getByRole('radio', { name: 'のんびり猫' })).toBeChecked()
    expect(within(group).getByRole('radio', { name: /標準/ })).not.toBeChecked()
    expect(screen.getByText('「にゃあ。もうちょっと安いと、うれしいにゃ」')).toBeInTheDocument()
  })
})

describe('NegotiationTranscript のキャラの顔', () => {
  const rounds: NegotiationRound[] = [
    { round: 1, buyer_offer: 2800, buyer_message: 'ほな', seller_ask: 4000, seller_message: 'いえ' },
  ]

  it('買い手のキャラを渡すと、買い手の吹き出しにその顔を出す(出品者から見ても)', () => {
    const { unmount } = renderPage(<NegotiationTranscript rounds={rounds} viewer="buyer" personas={{ buyer: 'osaka' }} />)
    expect(screen.getAllByTestId('persona-avatar').map((el) => el.getAttribute('data-persona'))).toEqual(['osaka'])
    unmount()

    renderPage(<NegotiationTranscript rounds={rounds} viewer="seller" personas={{ buyer: 'butler' }} />)
    expect(screen.getAllByTestId('persona-avatar').map((el) => el.getAttribute('data-persona'))).toEqual(['butler'])
  })

  it('キャラを渡さないときは、前と同じ AI のマークだけ', () => {
    renderPage(<NegotiationTranscript rounds={rounds} viewer="buyer" />)
    expect(screen.queryByTestId('persona-avatar')).toBeNull()
  })
})
