// 테크노파크 식당(본우리집밥): 서울테크노파크 홈페이지 '식단표' 게시판에 주마다 이미지 한 장으로 올라온다.
// 목록 첫 글(가장 최근 주)을 열어 본문 이미지 번호를 찾는다. 이미지는 /api/campus/image 가 받아 캐시해 준다.
import type { WeeklyImage } from "../campus";

const HOST = "https://www.seoultp.or.kr";
const BOARD = `${HOST}/user/nd70791.do`;
const TIMEOUT_MS = 15_000;

/** 첨부 이미지 번호(8자리 숫자)만 받는다. 이미지 주소를 만들 때와 프록시가 검사할 때 같이 쓴다. */
export const isAttachNo = (s: unknown): s is string => typeof s === "string" && /^\d{8}$/.test(s);
export const attachUrl = (no: string) => `${HOST}/common/attachfile/attachfileView.do?attachNo=${no}`;

async function get(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": "dorm-menu" }, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  if (!res.ok) throw new Error(`테크노파크 홈페이지가 HTTP ${res.status}로 응답했습니다`);
  return res.text();
}

/** 목록의 글 하나: goBoardView('/user/nd70791.do','View','00004125') … 제목 </a> … 2026.11.30 */
const ROW = /goBoardView\('[^']*','View','(\d+)'\);">\s*([^<]*?)\s*<\/a>[\s\S]*?(\d{4})\.(\d{2})\.(\d{2})/;
const IMG = /attachfileView\.do\?attachNo=(\d{8})/;

export async function fetchTechnopark(): Promise<WeeklyImage> {
  const row = ROW.exec(await get(BOARD));
  if (!row) throw new Error("테크노파크 식단표 목록 모양이 바뀌었습니다");
  const [, boardNo, title, y, m, d] = row;
  const source = `${BOARD}?View&boardNo=${boardNo}`;
  const img = IMG.exec(await get(source));
  if (!img) throw new Error("테크노파크 식단표 글에 이미지가 없습니다");
  return { kind: "image", title: title.replace(/\s+/g, " "), postedAt: `${y}-${m}-${d}`, image: `/api/campus/image?no=${img[1]}`, source };
}
