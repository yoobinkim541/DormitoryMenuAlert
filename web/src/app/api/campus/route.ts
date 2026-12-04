import type { CampusData, SourceResult } from "@/lib/campus";
import { fetchBrandMenu } from "@/lib/sources/notion";
import { fetchTechnopark } from "@/lib/sources/technopark";

const HOUR = 3600;

const settle = <T,>(p: Promise<T>): Promise<SourceResult<T>> => p.catch((e: unknown) => ({ error: e instanceof Error ? e.message : String(e) }));

/**
 * GET /api/campus → 학교 식당 메뉴: ST:Table·ST:Dining 메뉴판(가격), 테크노파크 이번 주 식단표 이미지.
 * 출처마다 따로 실패한다. 메뉴판은 잘 안 바뀌어 CDN에 6시간, 하나라도 실패하면 10분만 캐시한다.
 */
export async function GET() {
  const [sttable, stdining, technopark] = await Promise.all([settle(fetchBrandMenu("sttable")), settle(fetchBrandMenu("stdining")), settle(fetchTechnopark())]);
  const data: CampusData = { sttable, stdining, technopark, fetchedAt: new Date().toISOString() };
  const failed = [sttable, stdining, technopark].some((r) => "error" in r);
  const maxAge = failed ? 600 : 6 * HOUR;
  return Response.json(data, { headers: { "Cache-Control": `public, max-age=300, s-maxage=${maxAge}, stale-while-revalidate=${HOUR}` } });
}
