import { Group, Paper, SimpleGrid, Text, ThemeIcon, Title } from '@mantine/core'
import { IconArrowsExchange } from '@tabler/icons-react'
import { Sources, type Source } from './Sources'

/**
 * 本文の〔1〕〜〔12〕に対応する出典。本文を開いて確かめた資料だけ(〔1〕〜〔5〕・〔9〕〜〔12〕は調査 benefit_research.md 7 章の「本文確認」。
 * 順に出典 27・12・28・30・31・6・11・21・22)。〔6〕〜〔8〕は 2026-12-08 に足した(レビューの指摘:「主要なフリマ」と言うには、確かめた会社が 2 つだけだった)。
 * 3 つとも公式ヘルプの本文を開いて読んだ。本文の「◯つのフリマ」の数(FLEA_MARKETS)は、〔1〕〜〔8〕に出てくるサービスの数と合わせる。
 * 検索結果の抜粋しか見ていない資料は載せていない。会社やサービスの名前は、本文ではなくここにだけ書く。
 */
const SOURCES: Source[] = [
  { label: 'メルカリ ヘルプ「値下げ依頼について」(買い手が金額を入れて依頼し、出品者が「売る」か「売らない」を選ぶ)', url: 'https://help.jp.mercari.com/guide/articles/1403/' },
  {
    label: 'メルカリ プレスリリース「価格なし出品」(2024-05-22。買い手が価格を提案し、出品者が承諾する)',
    url: 'https://about.mercari.com/press/news/articles/20240522_nopricelisting/',
  },
  {
    label: 'メルカリ プレスリリース「mercari0」(2026-12-02。売買を任せる AI エージェントは検討段階で、価格交渉の記述は無い)',
    url: 'https://about.mercari.com/press/news/articles/20261202_mercari0/',
  },
  {
    label: 'eBay Seller Center "Offers to Buyers and Best Offer"(自動の承諾・拒否は、売り手が決める金額の設定)',
    url: 'https://www.ebay.com/sellercenter/growth/seller-hub-discounts/offers-to-buyers-best-offer',
  },
  {
    label: 'eBay Innovation "eBay Uses Agentic AI to Supercharge Personalized Ecommerce"(2025-05-06。商品の提案と助言で、価格交渉の記述は無い)',
    url: 'https://innovation.ebayinc.com/stories/ebay-uses-agentic-ai-to-supercharge-personalized-ecommerce/',
  },
  {
    label: 'ラクマ公式ガイド「値引き交渉の方法を教えて」(購入者が商品ページのコメント欄で希望価格を相談し、出品者が応じるなら価格を変更する。値引き専用の機能は無い)',
    url: 'https://faq.fril.jp/hc/ja/articles/47470626636557',
  },
  {
    label:
      'Yahoo!フリマ ガイドライン細則「F. 価格の相談機能」(購入を検討している人が出品者に値下げを依頼し、承諾は出品者の任意。AI の機能は出品の補助だけ)',
    url: 'https://paypayfleamarket.yahoo.co.jp/guide/guideline/detail/',
  },
  {
    label:
      'Poshmark Support "Selling"(Automate Offers は、売り手が決めた最低価格をもとに、オファーの送信・対案・承諾を売り手の代わりに自動で行う。買い手の代わりに交渉する機能の記述は無い)',
    url: 'https://support.poshmark.com/s/topic/0TO1I000000kJqoWAE/selling?language=en_US',
  },
  {
    label:
      'Backus, Blake, Larsen, Tadelis (2020) "Sequential Bargaining in the Field", The Quarterly Journal of Economics 135(3)(米国 eBay の値下げ交渉 約 2,500 万件。合意 45.4%)',
    url: 'https://faculty.haas.berkeley.edu/stadelis/qjaa003.pdf',
  },
  {
    label:
      'Larsen "The Efficiency of Real-World Bargaining: Evidence from Wholesale Used-Auto Auctions", NBER Working Paper 20431 の要旨(米国の中古車の業者間の交渉 約 26.5 万件)',
    url: 'https://www.nber.org/papers/w20431',
  },
  {
    label: 'Anthropic "Project Deal"(2026-04-24。69 人の売り手と買い手を、AI が代理して交渉させた実験)',
    url: 'https://www.anthropic.com/research/project-deal',
  },
  {
    label: 'Zhu, Sun, Nian, South, Pentland, Pei (2025) "The Automated but Risky Game", arXiv:2506.00073',
    url: 'https://arxiv.org/html/2506.00073v4',
  },
]

/** 〔1〕〜〔8〕に出てくるフリマの数(メルカリ・eBay・ラクマ・Yahoo!フリマ・Poshmark)。本文は「主要なフリマ」ではなく、確かめた数で言う */
const FLEA_MARKETS = 5

const POINTS = [
  {
    title: '① 買い手にも AI の代理人が付きます',
    body: '買い手は「出せる上限」を 1 回入力するだけです。値下げのお願いを自分で書いて送る必要がありません。',
    basis: `出典に挙げた国内外の ${FLEA_MARKETS} つのフリマの公式ヘルプ・公式発表では、値下げ交渉は買い手が自分で金額を出す形か、自動でも売り手側の設定で、買い手側の交渉代理は見当たりません(2026-12 時点。本文を確かめた資料は〔1〕〜〔8〕)。`,
  },
  {
    title: '② お互いの限度を見せ合わずに、限度が重なれば必ず合意します',
    // 「相手の画面に出しません」は、不成立のときも成り立つ(2026-12-08 に規則を直した。それまでは、不成立のとき買い手の最後の提示が上限だった)
    body: '売り手の最低価格と買い手の上限は、相手の画面に出しません。買い手の上限が売り手の最低価格以上なら、規則が必ず合意させます。',
    basis:
      '人どうしの値下げ交渉では、合意に至るのは約 45%〔9〕、得があるのに成立しない組が 17〜24%〔10〕という海外の報告があります(Nego の数字と、そのまま比べられるものではありません。限度額がまったく知られないわけでもありません。くわしくは下の成績表)。',
  },
  {
    title: '③ 金額は公開した規則が決め、分け方の公平さを測って公開しています',
    body: 'AI が書くのはせりふだけです。AI の強さや、せりふのうまさで金額が変わらない設計です。分け方は 1 万回のシミュレーションで測り、下の成績表に出しています。',
    basis:
      'AI に金額まで任せた実験では、性能の高い AI を使った側が有利な金額で取引し、不利だった側は気づきませんでした〔11〕。別の研究でも、強い AI どうしの交渉と比べて、性能の低い AI の売り手は平均 9.5% 少なく稼いでいました〔12〕。',
  },
]

/**
 * 「AI のしくみ」ページの「ほかのフリマとの違い」(2026-12-08 追加。作者の指摘「既存サービスと差別化して」)。
 * 言い方の決まり:「ほかに無い」「世界初」とは言わない(AI 同士の交渉の実験や小さなサービスは、すでにある)。
 * 言えるのは「確かめた公式の資料では見当たらない」まで。会社の名前は本文に出さず、小さい字の出典にまとめる。
 */
export function MarketDifference() {
  return (
    <Paper withBorder p="lg" component="section" aria-labelledby="difference-heading">
      <Group gap="sm" wrap="nowrap" align="flex-start">
        <ThemeIcon variant="light" size={40} radius="md" aria-hidden>
          <IconArrowsExchange size={22} stroke={1.6} />
        </ThemeIcon>
        <div>
          <Title order={2} size="h4" id="difference-heading">
            ほかのフリマとの違い
          </Title>
          <Text size="sm" fw={500} mt={4}>
            値下げ交渉を、売り手と買い手の両方の AI に任せられます
          </Text>
        </div>
      </Group>

      <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md" mt="md">
        {POINTS.map((point) => (
          <Paper key={point.title} withBorder p="md" role="group" aria-label={point.title}>
            <Text fw={700} size="sm" lh={1.5}>
              {point.title}
            </Text>
            <Text size="sm" mt="xs">
              {point.body}
            </Text>
            <Text size="xs" c="dimmed" mt="xs">
              {point.basis}
            </Text>
          </Paper>
        ))}
      </SimpleGrid>

      <div style={{ marginTop: 'var(--mantine-spacing-md)' }}>
        <Sources items={SOURCES} checked="2026-12-07〜08" />
      </div>
    </Paper>
  )
}
