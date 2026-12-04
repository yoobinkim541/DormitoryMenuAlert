import { attachUrl, isAttachNo } from "@/lib/sources/technopark";

const MAX_BYTES = 5 * 1024 * 1024;

/** GET /api/campus/image?no=00007469 → 테크노파크 식단표 이미지. 첨부 번호는 바뀌지 않아 CDN에 일주일 둔다. */
export async function GET(req: Request) {
  const no = new URL(req.url).searchParams.get("no");
  if (!isAttachNo(no)) return Response.json({ error: "no는 8자리 숫자입니다" }, { status: 400 });
  try {
    const res = await fetch(attachUrl(no), { headers: { "User-Agent": "dorm-menu" }, signal: AbortSignal.timeout(15_000), cache: "no-store" });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok) return Response.json({ error: `테크노파크 홈페이지가 HTTP ${res.status}로 응답했습니다` }, { status: 502 });
    // 게시판 첨부 중 이미지만 넘긴다 (다른 첨부 파일을 우리 주소로 내려주지 않게).
    if (!type.startsWith("image/")) return Response.json({ error: "이미지가 아닙니다" }, { status: 415 });
    const body = await res.arrayBuffer();
    if (!body.byteLength) return Response.json({ error: "이미지가 없습니다" }, { status: 404 });
    if (body.byteLength > MAX_BYTES) return Response.json({ error: "이미지가 너무 큽니다" }, { status: 413 });
    return new Response(body, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=86400, s-maxage=604800, immutable" } });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
