import type { WhatIf } from '../lib/auctionApi'
import { formatPrice } from '../lib/format'
import { whatIfLesson, whatIfOutcome } from '../lib/auctionWhatIf'

/**
 * 結果のあとの「もし上限を別の額にしていたら」(本人の画面にだけ出す)。
 * 2 番目の上限で決まる規則なので、本当に出してもいい額をそのまま入れるのがいちばん得、を自分の数字で見せる。
 * ほかの人の上限・最低落札価格しだいの行は「〜しだい」とだけ言い、境目の額は出さない(出すと勝った人の上限が分かる)
 */
export function AuctionWhatIf({ whatIf }: { whatIf: WhatIf }) {
  return (
    <section className="la-card la-whatif" aria-labelledby="la-whatif-title">
      <h2 id="la-whatif-title" className="la-whatif-title">
        もし上限を別の額にしていたら?
      </h2>
      <p className="la-whatif-lesson">{whatIfLesson(whatIf)}</p>
      <ul className="la-whatif-rows">
        {whatIf.rows.map((row) => {
          const out = whatIfOutcome(row, whatIf)
          return (
            <li key={row.cap} className="la-whatif-row" data-tone={out.tone} data-mine={row.is_mine || undefined}>
              <span className="la-whatif-cap la-num">
                上限 {formatPrice(row.cap)}
                {row.is_mine ? <span className="la-whatif-mine">(あなたの上限)</span> : null}
              </span>
              <span className="la-whatif-out">{out.label}</span>
            </li>
          )
        })}
      </ul>
      <p className="la-whatif-foot">
        だから、本当に出してもいい額をそのまま入れるのがいちばん得。この表はあなたの画面にだけ出ています
      </p>
    </section>
  )
}
