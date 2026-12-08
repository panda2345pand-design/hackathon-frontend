import { Accordion, List, Text } from '@mantine/core'
import { IconCheck, IconLock } from '@tabler/icons-react'
import { useId } from 'react'
import type { NegotiationAiInputs as AiInputs } from '../types'

interface NegotiationAiInputsProps {
  /** サーバーが返した項目の名前。古いバックエンドの応答には無いので、無ければ何も出さない */
  inputs?: AiInputs | null
  /** 規則の試し台(Gemini を使わない画面)では、「実際の交渉でも」と範囲を付けて言う */
  preview?: boolean
}

/**
 * 「Gemini に渡すもの・渡さないもの」の小さな折りたたみ(交渉の結果の下に置く)。
 * 金額を決めるのは規則で、上限と最低価格を使うのも規則だけ。せりふを書く Gemini には限度額を「限度額」として渡していない、を項目の一覧で見せる。
 * 「Gemini は限度額を知らない・聞き出されても答えられない」とは書かない(はじめはそう書いていた。2026-12-09 Codex のレビュー)。
 * Gemini は各往復の提示額と「前の往復と同じ。動けない」の印を受け取るので、そこから限度額を推測できる可能性がある。
 * 言えるのは「限度額としては渡していない」まで。推測されることがある、と同じ場所に書く。
 *
 * 項目の名前は、ここに書かない。サーバーがプロンプトを作る所から返した名前(ai_inputs)を、そのまま出す
 * (画面に決め打ちで書くと、プロンプトを変えたときに画面が嘘になる)。金額は入っていないので、買い手にも出品者にも同じものが出る。
 * 見出しは「AI」ではなく「Gemini」と書く。入力の画面で「あなたの AI は上限を知っている」と言っているので、
 * 「AI に限度額を渡していない」と書くと食い違って読める(上限を使うのは規則、渡していない相手はせりふを書く Gemini)。
 */
export function NegotiationAiInputs({ inputs, preview = false }: NegotiationAiInputsProps) {
  // 出品者の画面では、交渉の記録の数だけこの部品が並ぶ。見出しの id が重ならないようにする
  const id = useId()
  if (!inputs || !Array.isArray(inputs.given) || !Array.isArray(inputs.withheld) || inputs.given.length === 0) return null

  return (
    <Accordion variant="default" chevronPosition="left" styles={{ content: { paddingInline: 0, paddingTop: 0 } }}>
      <Accordion.Item value="ai-inputs" style={{ borderBottom: 0 }}>
        <Accordion.Control px={0}>
          <Text size="sm" fw={500}>
            Gemini に渡すもの・渡さないもの
          </Text>
        </Accordion.Control>
        <Accordion.Panel>
          <Text size="xs" c="dimmed" lh={1.6}>
            {preview
              ? 'この試し台は Gemini を使わず、定型文で流します。実際の交渉でも、上限と最低価格を使うのは金額を決める規則だけで、せりふを書く Gemini には「渡すもの」の項目だけを渡します。'
              : '上限と最低価格を使うのは、金額を決める規則だけです。せりふを書く Gemini には、「渡すもの」の項目だけを渡します。'}
          </Text>
          {/* 2 列。右(渡さないもの)は名前が 1 行に収まる幅だけ取り、残りを左(渡すもの。名前が長い)に回す。右は全体の半分まで */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) fit-content(50%)',
              gap: 'var(--mantine-spacing-sm)',
              marginTop: 'var(--mantine-spacing-xs)',
              // 広い画面(出品者の記録・試し台)で、2 つの列が左右の端に離れないようにする
              maxWidth: 480,
            }}
          >
            <div>
              <Text size="xs" fw={600} mb={4} id={`${id}-given`}>
                渡すもの
              </Text>
              <List size="xs" spacing={4} aria-labelledby={`${id}-given`} icon={<IconCheck size={14} aria-hidden />}>
                {inputs.given.map((name) => (
                  <List.Item key={name}>{name}</List.Item>
                ))}
              </List>
            </div>
            <div>
              <Text size="xs" fw={600} mb={4} id={`${id}-withheld`}>
                渡さないもの
              </Text>
              <List size="xs" spacing={4} aria-labelledby={`${id}-withheld`} icon={<IconLock size={14} aria-hidden />}>
                {inputs.withheld.map((name) => (
                  <List.Item key={name}>{name}</List.Item>
                ))}
              </List>
            </div>
          </div>
          {inputs.withheld.length > 0 && (
            <Text size="xs" mt="xs" lh={1.6}>
              上限と最低価格は、「限度額」としては Gemini に渡していません。ただし、提示額や交渉の進み方から推測されることはあります(合意額が、限度額と同じ金額になることもあります)。
            </Text>
          )}
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  )
}
