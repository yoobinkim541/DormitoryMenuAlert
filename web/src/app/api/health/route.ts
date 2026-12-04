import type { SourceHealth } from "@/lib/campus";
import { DORMS, kstToday, mondayOf } from "@/lib/menu";
import { fetchWeek } from "@/lib/site";
import { fetchBrandMenu } from "@/lib/sources/notion";
import { fetchTechnopark } from "@/lib/sources/technopark";

/** 출처 하나를 받아 보고 읽은 항목 수를 센다. 던지면 실패. */
async function check(id: string, run: () => Promise<number>): Promise<SourceHealth> {
  const t0 = Date.now();
  try {
    const count = await run();
    return { id, ok: count > 0, count, ...(count > 0 ? {} : { error: "읽은 항목이 없습니다" }), ms: Date.now() - t0 };
  } catch (e) {
    return { id, ok: false, count: 0, error: e instanceof Error ? e.message : String(e), ms: Date.now() - t0 };
  }
}

/**
 * GET /api/health → 식단 출처마다 지금 받아 읽히는지. hub 가 한 시간마다 보고, 사이트 구조가 바뀌면 관리 화면에 알린다.
 * 생활관은 이번 주 7일이 파싱되면(미등록이어도) 성공으로 본다. 사이트 부담을 줄이려고 CDN에 5분 둔다.
 */
export async function GET() {
  const monday = mondayOf(kstToday());
  const sources = await Promise.all([
    ...DORMS.map((d) => check(`dorm:${d.id}`, async () => (await fetchWeek(d.id, monday)).days.length)),
    check("sttable", async () => (await fetchBrandMenu("sttable")).brands.reduce((n, b) => n + b.items.length, 0)),
    check("stdining", async () => (await fetchBrandMenu("stdining")).brands.reduce((n, b) => n + b.items.length, 0)),
    check("technopark", async () => (await fetchTechnopark()) && 1),
  ]);
  return Response.json({ checkedAt: new Date().toISOString(), sources }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=300" } });
}
