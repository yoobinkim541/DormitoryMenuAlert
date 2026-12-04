// ST:Table·ST:Dining 메뉴판: 학교 홈페이지가 링크하는 공개 Notion 페이지의 데이터베이스 두 개.
// 공개 페이지가 쓰는 queryCollection API로 (이름, 브랜드, 가격)을 받는다. 속성 id 는 데이터베이스마다 달라
// 스키마에서 이름("브랜드", "가격")으로 찾는다.
import type { Brand, BrandMenu } from "../campus";

const HOST = "https://fern-magic-bde.notion.site";
const SPACE = "5a939ea0-b332-4365-96e0-413703544878";
export const NOTION_PAGE = `${HOST}/21e45244ac0a80fdb02ad064ce75d674`;
const TIMEOUT_MS = 15_000;

const BOOKS = {
  sttable: { collection: "22345244-ac0a-8062-86bd-000b564de5f4", view: "22345244-ac0a-807c-ad39-000c423759b5" },
  stdining: { collection: "22345244-ac0a-801b-8ee1-000b50d50c14", view: "22345244-ac0a-8001-8c7e-000c2da02c00" },
} as const;

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : undefined);

/** recordMap 항목은 { value: { value: 레코드 } } 또는 { value: 레코드 } 모양으로 온다. */
function record(map: unknown, id: string): Json | undefined {
  const outer = obj(obj(obj(map)?.[id])?.value);
  return obj(outer?.value) ?? outer;
}

/** Notion 글자 속성 [["글자", …], …] → 글자 */
function text(prop: unknown): string {
  if (!Array.isArray(prop)) return "";
  return prop.map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : "")).join("").trim();
}

/** "매운찜닭매운찜닭"처럼 두 번 붙여 쓴 이름은 하나로 */
function cleanName(s: string): string {
  const t = s.replace(/\s+/g, " ").trim();
  const h = t.length / 2;
  return Number.isInteger(h) && h > 0 && t.slice(0, h) === t.slice(h) ? t.slice(0, h) : t;
}

export async function fetchBrandMenu(id: keyof typeof BOOKS): Promise<BrandMenu> {
  const book = BOOKS[id];
  const res = await fetch(`${HOST}/api/v3/queryCollection?src=initial_load`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "dorm-menu" },
    body: JSON.stringify({
      source: { type: "collection", id: book.collection, spaceId: SPACE },
      collectionView: { id: book.view, spaceId: SPACE },
      loader: { type: "reducer", reducers: { results: { type: "results", limit: 500 } }, searchQuery: "", userTimeZone: "Asia/Seoul" },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Notion 메뉴판이 HTTP ${res.status}로 응답했습니다`);
  const body = obj(await res.json());
  const map = obj(body?.recordMap);
  const ids = obj(obj(obj(body?.result)?.reducerResults)?.results)?.blockIds;
  const schema = obj(record(map?.collection, book.collection)?.schema);
  if (!Array.isArray(ids) || !schema) throw new Error("Notion 메뉴판 모양이 바뀌었습니다");

  const propOf = (name: string) => Object.entries(schema).find(([, v]) => obj(v)?.name === name);
  const brandProp = propOf("브랜드");
  const priceProp = propOf("가격");
  if (!brandProp || !priceProp) throw new Error("Notion 메뉴판에 브랜드·가격 칸이 없습니다");
  // 브랜드 순서는 선택지 순서(메뉴판에 보이는 순서)를 따른다.
  const options = obj(brandProp[1])?.options;
  const order = Array.isArray(options) ? options.map((o) => String(obj(o)?.value ?? "")) : [];

  const brands = new Map<string, Brand>(order.map((n) => [n, { name: n, items: [] }]));
  let edited = 0;
  for (const bid of ids) {
    if (typeof bid !== "string") continue;
    const b = record(map?.block, bid);
    if (!b || b.alive === false || b.type !== "page") continue;
    const props = obj(b.properties);
    const name = cleanName(text(props?.title));
    const brand = text(props?.[brandProp[0]]);
    if (!name || !brand) continue;
    const price = Number(text(props?.[priceProp[0]]).replace(/[^\d]/g, "")) || 0;
    if (!brands.has(brand)) brands.set(brand, { name: brand, items: [] });
    brands.get(brand)!.items.push({ name, price });
    if (typeof b.last_edited_time === "number") edited = Math.max(edited, b.last_edited_time);
  }
  const list = [...brands.values()].filter((x) => x.items.length);
  if (!list.length) throw new Error("Notion 메뉴판에 메뉴가 없습니다");
  return { kind: "brands", brands: list, editedAt: edited ? new Date(edited).toISOString() : null, source: NOTION_PAGE };
}
