/** 2026-12-12 に確認した見本商品の ID と、同梱した AI 画像の対応。実出品や他の見本には適用しない。 */
const SAMPLE_ITEM_IMAGE_PATHS: Readonly<Record<string, string>> = {
  '6787b3db-3693-4a76-8f41-249e39215025': '/sample-item-images/6787b3db-3693-4a76-8f41-249e39215025.webp',
  '3d3f309e-e508-431a-8610-4fc1304a52b0': '/sample-item-images/3d3f309e-e508-431a-8610-4fc1304a52b0.webp',
  '824c4edc-f9c5-48cd-814c-67076f181629': '/sample-item-images/824c4edc-f9c5-48cd-814c-67076f181629.webp',
  'b50cd12b-3c99-41dd-9c1d-e84c1d2da6ce': '/sample-item-images/b50cd12b-3c99-41dd-9c1d-e84c1d2da6ce.webp',
  '9a89cdbd-ebcb-4af2-a098-239359a5a0f0': '/sample-item-images/9a89cdbd-ebcb-4af2-a098-239359a5a0f0.webp',
  '9953e36f-0563-4673-8a6e-84c9e310aa5e': '/sample-item-images/9953e36f-0563-4673-8a6e-84c9e310aa5e.webp',
  'da60a8ee-1ae4-423f-b96e-48af762f6ff5': '/sample-item-images/da60a8ee-1ae4-423f-b96e-48af762f6ff5.webp',
  'aef51191-20d3-4ffd-86b1-b251b153f929': '/sample-item-images/aef51191-20d3-4ffd-86b1-b251b153f929.webp',
}

export interface ResolvedItemImage {
  url: string | null
  aiGenerated: boolean
}

/**
 * 商品の表示画像と AI 画像フラグを決める。
 * API に画像 URL があれば常に優先し(その場合 AI 判定も API の値に従う)、
 * 画像 URL が空の確認済み見本 8 件だけ同梱の AI 画像で補う。
 */
export function resolveItemImage(
  itemId: string,
  imageUrl: string | null | undefined,
  imageAiGenerated?: boolean,
): ResolvedItemImage {
  const apiUrl = imageUrl?.trim() || null
  if (apiUrl) {
    return { url: apiUrl, aiGenerated: imageAiGenerated === true }
  }
  if (Object.hasOwn(SAMPLE_ITEM_IMAGE_PATHS, itemId)) {
    return { url: SAMPLE_ITEM_IMAGE_PATHS[itemId], aiGenerated: true }
  }
  return { url: null, aiGenerated: false }
}

/** 確認済み見本 8 件の ID 一覧(テスト用) */
export const SAMPLE_ITEM_IMAGE_IDS: readonly string[] = Object.keys(SAMPLE_ITEM_IMAGE_PATHS)
