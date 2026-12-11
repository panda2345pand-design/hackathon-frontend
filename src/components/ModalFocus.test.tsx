import { Button } from '@mantine/core'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, mockFetch, renderPage } from '../test/helpers'
import { BundleAppraisal } from './BundleAppraisal'
import { StoryInterview } from './StoryInterview'

// ブラウザでは、窓を開いた直後のフォーカス探し(setTimeout)が、開く動きの次の描画(requestAnimationFrame)より先に走る。
// jsdom の描画の間隔ではその順番にならないことがあるので、描画を 100ms 遅らせて、ブラウザと同じ順番にする
beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => window.setTimeout(() => cb(performance.now()), 100))
})

/** 窓の後ろに「開く」ボタンと価格の欄を置き、ボタンで窓を開く */
function Harness({ children }: { children: (opened: boolean, close: () => void) => ReactNode }) {
  const [opened, setOpened] = useState(false)
  return (
    <>
      <Button onClick={() => setOpened(true)}>開く</Button>
      <input aria-label="後ろの価格の欄" />
      {children(opened, () => setOpened(false))}
    </>
  )
}

/** 窓を開くと、キーボードの位置が窓の中に入り、Tab を何回押しても窓の外(後ろの欄)に出ない */
async function expectFocusTrapped(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: '開く' }))
  const dialog = await screen.findByRole('dialog')
  await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true))
  for (let i = 0; i < 10; i += 1) {
    await user.tab()
    expect(dialog.contains(document.activeElement)).toBe(true)
  }
  await user.keyboard('123')
  expect(screen.getByLabelText('後ろの価格の欄')).toHaveValue('')
}

describe('窓を開いたときのキーボードの位置', () => {
  it('AI インタビュー:1 回目も開き直しも、窓の中に入り、Tab で外に出ない', async () => {
    const user = userEvent.setup()
    mockFetch({})
    renderPage(
      <Harness>
        {(opened, close) => (
          <StoryInterview
            opened={opened}
            onClose={close}
            item={{ title: 'カメラ', category: '', condition: '', brand: '' }}
            description=""
            onApply={vi.fn()}
          />
        )}
      </Harness>,
    )

    await expectFocusTrapped(user)
    await user.click(screen.getByRole('button', { name: 'キャンセル' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await expectFocusTrapped(user)
  })

  it('写真でまとめて査定:窓の中に入り、Tab で外に出ない', async () => {
    const user = userEvent.setup()
    mockFetch({
      'POST /ai/appraise-photo': () =>
        jsonResponse(200, {
          available: false,
          source: 'fallback',
          reason: 'no_gemini',
          items: [],
          excluded_count: 0,
          bundle: null,
          bundle_note: null,
          data_note: '',
        }),
    })
    renderPage(
      <Harness>
        {(opened, close) => (
          <BundleAppraisal
            opened={opened}
            onClose={close}
            photo={{ id: 'img1', url: 'https://api.example/images/img1', content_type: 'image/jpeg' }}
            conditions={[]}
            onApplyBundle={vi.fn()}
            onApplyItem={vi.fn()}
          />
        )}
      </Harness>,
    )

    await expectFocusTrapped(user)
  })
})
