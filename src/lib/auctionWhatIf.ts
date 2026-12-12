import type { WhatIf, WhatIfRow } from './auctionApi'
import { formatPrice } from './format'

/** 1 行の結果の文。金額はどれも本人がもう知っている額(自分の上限・落札額)から backend が作ったもの */
export function whatIfOutcome(row: WhatIfRow, whatIf: Pick<WhatIf, 'won' | 'sold'>): { label: string; tone: 'win' | 'lose' | 'maybe' } {
  if (row.kind === 'win') {
    return { label: `勝ち・${formatPrice(row.pay)} を払う${whatIf.won ? '(今と同じ)' : ''}`, tone: 'win' }
  }
  if (row.kind === 'lose') return { label: whatIf.sold ? '負け・支払いなし' : '不成立・支払いなし', tone: 'lose' }
  if (row.kind === 'tie') {
    return { label: `同額の勝負(先に入れた人の勝ち)。勝てば ${formatPrice(row.pay)}`, tone: 'maybe' }
  }
  if (!whatIf.sold) return { label: '成立したかは、最低落札価格(非公開)しだい', tone: 'maybe' }
  const pay =
    row.pay !== null && row.pay_max !== null && row.pay_max > row.pay
      ? `${formatPrice(row.pay)}〜${formatPrice(row.pay_max)}`
      : formatPrice(row.pay)
  return { label: `勝った人の上限(非公開)しだい。勝てても払うのは ${pay}`, tone: 'maybe' }
}

/** いちばん伝えたいこと:払う額は自分の上限では決まらない。上限が変えるのは勝つか負けるかだけ */
export function whatIfLesson(whatIf: WhatIf): string {
  if (whatIf.won) {
    return `上限を上げても下げても、勝っているかぎり払うのは ${formatPrice(whatIf.final_price)} のまま。上限で変わるのは、勝つか負けるかだけです`
  }
  if (whatIf.sold) {
    return '上限を下げても結果は同じ負け。上げて勝てたとしても、払う額はほかの人の上限で決まり、自分の上限では安くなりません'
  }
  return '最低落札価格(非公開)に届かず不成立でした。上限で変わるのは、成立する(勝つ)かどうかだけです'
}
