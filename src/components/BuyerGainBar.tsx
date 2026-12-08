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
 * 緑の区間の幅と上限の印(▲)の位置は、本当の比率で描く(得 ÷ 出品価格と合意額の差)。見やすさのために丸めない。
 * はじめは 10〜90% に収めていたので、合意額 ¥9,900・上限 ¥10,000・出品価格 ¥100,000 のとき、本当は約 0.1% の得が 10% に見えた
 * (2026-12-09 Codex のレビュー)。枠の中に収めるのは、印の下の文字(「あなたの上限 ¥◯◯」)の置き場所だけ。
 * 緑の区間が細くて見えないときも、得の金額は下に数字で出ている。細いときは、そのことを 1 行で断る。
 *
 * 出すのは「合意額 < 上限 < 出品価格」のときだけ。
 * - 合意額 = 上限(得が 0 円)なら、緑の区間が無い。文で「上限ちょうどの金額です」と出ている
 * - 上限 >= 出品価格なら、交渉せずに出品価格で合意している(印の並びが変わる)。文で「出品価格と同じ金額です」と出ている
 */
/** 緑の区間がこの割合(%)より細いと、スマホの幅では 1 文字分にも満たない。そのときは、細くなっていることを文で断る */
const THIN_PERCENT = 3

export function BuyerGainBar({ agreed, max, list }: BuyerGainBarProps) {
  if (!(agreed < max && max < list)) return null
  const gain = max - agreed
  // 緑の区間の幅 = 上限の印の位置(%)。本当の比率のまま使う(0 より大きく 100 より小さい)
  const share = (gain / (list - agreed)) * 100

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
      <div aria-hidden>
        {/* 上限の印(▲):2 つの区間の境目の真下。位置は本当の比率のまま */}
        <div style={{ position: 'relative', height: 12 }}>
          <Text
            size="xs"
            lh={1}
            c="dimmed"
            data-mark="max"
            style={{ position: 'absolute', left: `${share}%`, transform: 'translateX(-50%)' }}
          >
            ▲
          </Text>
        </div>
        {/* 印の下の文字:狭い画面でも枠の外に出ないように、置き場所だけ左右の端から 40px より内側に収める(▲ と棒は動かさない) */}
        <div
          style={{
            marginLeft: `clamp(40px, ${share}%, calc(100% - 40px))`,
            transform: 'translateX(-50%)',
            textAlign: 'center',
            whiteSpace: 'nowrap',
            width: 'max-content',
          }}
        >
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
        {share < THIN_PERCENT && (
          <Text size="xs" c="dimmed" mt={2}>
            出品価格との差に比べて小さいので、棒の緑の区間は細くなっています。
          </Text>
        )}
      </div>
    </div>
  )
}
