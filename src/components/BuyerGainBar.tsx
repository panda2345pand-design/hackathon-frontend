import { Progress, Text } from '@mantine/core'
import { formatPrice } from '../lib/format'

interface BuyerGainBarProps {
  /** 合意額 */
  agreed: number
  /** 買い手本人が入れた上限(買い手本人への応答にだけ入る) */
  max: number
  /** 出品価格 */
  list: number
}

/**
 * 買い手の得を、数直線 1 本で見せる:合意額 ── あなたの上限 ── 出品価格。
 * 左の区間(緑)が「あなたの得」(上限 − 合意額。取引しなかった場合と比べた得)。右の区間(灰色)は、上限と出品価格の差。
 * 売り手の最低価格は出さない(買い手には返ってこない値。出すと、得の合計から逆算できる)。
 * 描き方は成績表の数直線(NegotiationReport の GainLine)と同じ:新しい部品は足さず、棒(Progress)1 本を 2 つに分ける。
 *
 * 出すのは「合意額 < 上限 < 出品価格」のときだけ。
 * - 合意額 = 上限(得が 0 円)なら、緑の区間が無い。文で「上限ちょうどの金額です」と出ている
 * - 上限 >= 出品価格なら、交渉せずに出品価格で合意している(印の並びが変わる)。文で「出品価格と同じ金額です」と出ている
 */
export function BuyerGainBar({ agreed, max, list }: BuyerGainBarProps) {
  if (!(agreed < max && max < list)) return null
  const gain = max - agreed
  // 端に寄りすぎると区間が見えないので、10〜90% に収める(GainLine と同じ)。金額は、印の下に数字で出している
  const share = Math.min(90, Math.max(10, (gain / (list - agreed)) * 100))

  return (
    <div
      role="group"
      aria-label={`あなたの得 ${formatPrice(gain)}(あなたの上限 ${formatPrice(max)} − 合意額 ${formatPrice(agreed)})`}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }} aria-hidden>
        <div>
          <Text size="xs" fw={600} lh={1.4}>
            合意額
          </Text>
          <Text size="xs" className="price" lh={1.4}>
            {formatPrice(agreed)}
          </Text>
        </div>
        <div style={{ textAlign: 'right' }}>
          <Text size="xs" c="dimmed" lh={1.4}>
            出品価格
          </Text>
          <Text size="xs" c="dimmed" className="price" lh={1.4}>
            {formatPrice(list)}
          </Text>
        </div>
      </div>
      <Progress.Root size="lg" mt={4}>
        <Progress.Section value={share} aria-label={`あなたの得 ${formatPrice(gain)}`} />
        <Progress.Section value={100 - share} color="gray.5" aria-label={`あなたの上限と出品価格の差 ${formatPrice(list - max)}`} />
      </Progress.Root>
      {/* 上限の印:2 つの区間の境目の下に置く。狭い画面でも枠の外に出ないように、左右の端から 40px より内側に収める */}
      <div aria-hidden>
        <div
          style={{
            marginLeft: `clamp(40px, ${share}%, calc(100% - 40px))`,
            transform: 'translateX(-50%)',
            textAlign: 'center',
            whiteSpace: 'nowrap',
            width: 'max-content',
          }}
        >
          <Text size="xs" lh={1} c="dimmed">
            ▲
          </Text>
          <Text size="xs" lh={1.4}>
            あなたの上限
          </Text>
          <Text size="xs" className="price" lh={1.4}>
            {formatPrice(max)}
          </Text>
        </div>
      </div>
      <div style={{ marginTop: 6 }} aria-hidden>
        <Text size="xs" c="dimmed">
          あなたの得(上限 − 合意額)
        </Text>
        <Text className="price" fw={700} fz={22} lh={1.2} c="nego">
          {formatPrice(gain)}
        </Text>
      </div>
    </div>
  )
}
