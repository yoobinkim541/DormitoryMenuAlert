// 과기대 학교 식당(생활관 밖) 모델: ST:Table, ST:Dining, 테크노파크 식당, 천원의 아침밥.
// 운영 시간은 학교 홈페이지 편의시설정보(seoultech.ac.kr/life/student/welfare/info)와
// 학생지원과 '천원의 아침밥' 공지(2026-02-25)를 옮겼다. 메뉴는 식당마다 출처가 달라 lib/sources/* 가 받는다.
// 서버(라우트)와 브라우저가 함께 쓴다.

import { DORMS, HOURS, MEALS, MEAL_NAME, addDays, dayKind, isHoliday, isVacation, kstMinute, kstToday, minOf, weekday, type Ymd } from "./menu";

export const CAMPUS = [
  { id: "sttable", name: "ST:Table", building: "제1학생회관 1층 (37번 건물)", menu: "brands" },
  { id: "stdining", name: "ST:Dining", building: "제2학생회관 1층 (52번 건물)", menu: "brands" },
  { id: "technopark", name: "테크노파크 식당", building: "테크노파크 2층 (7번 건물)", menu: "image" },
  { id: "breakfast", name: "천원의 아침밥", building: "제1학생회관 ST:Table", menu: "info" },
] as const;

export type CampusId = (typeof CAMPUS)[number]["id"];
export const isCampusId = (s: unknown): s is CampusId => CAMPUS.some((c) => c.id === s);
export const campusOf = (id: CampusId) => CAMPUS.find((c) => c.id === id) ?? CAMPUS[0];

/** 메뉴를 받아 오는 식당 (천원의 아침밥은 고정 안내라 받지 않는다) */
export const FETCHED = ["sttable", "stdining", "technopark"] as const;
export type FetchedId = (typeof FETCHED)[number];

/** 천원의 아침밥 (2026년, 학생지원과 공지) */
export const BREAKFAST_1000 = {
  from: "2026-03-03",
  to: "2026-12-18",
  price: 1000,
  ticket: "07:50~09:30",
  cancelBy: "09:20",
  limit: 130,
  menu: "찌개류·덮밥류·포케 중 하나",
  how: "페이코 앱에서 학생 인증 후 선착순 식권 구매",
  source: "https://www.seoultech.ac.kr/service/info/notice?bidx=887065&bnum=4691&do=commonview",
} as const;

export const TECHNOPARK_PHONE = "02-944-6991";
/** 학교 홈페이지 식단 안내(ST:Table·ST:Dining 메뉴판과 테크노파크 식단 링크가 있는 곳) */
export const CAMPUS_MENU_PAGE = "https://www.seoultech.ac.kr/life/student/welfare/menu";

// ---------- 운영 시간 ----------

/** 운영 구간. close 가 null 이면 "품절 시까지"(SOLD_OUT_CAP 까지 연 것으로 본다). */
export interface Span {
  open: string;
  close: string | null;
  label?: string;
}

/** 토요일 "품절 시까지"를 열린 것으로 보는 끝 시각. 평일 마감(19:00)을 넘지 않는다. */
export const SOLD_OUT_CAP = "19:00";

/**
 * 그날 학교 식당 시간표 종류. 일요일·공휴일은 off.
 * 방학은 생활관 방학 기간(menu.ts VACATIONS)을 그대로 쓴다. 학교 종강과 며칠 다를 수 있다.
 */
export type CampusDay = "weekday" | "saturday" | "vacation" | "vacation-saturday" | "off";
export function campusDay(d: Ymd): CampusDay {
  const wd = weekday(d);
  if (wd === 0 || isHoliday(d)) return "off";
  const vac = isVacation(d);
  if (wd === 6) return vac ? "vacation-saturday" : "saturday";
  return vac ? "vacation" : "weekday";
}

const SPANS: Record<CampusId, Record<CampusDay, Span[]>> = {
  sttable: {
    weekday: [{ open: "08:00", close: "19:00" }],
    saturday: [{ open: "09:00", close: null }],
    vacation: [{ open: "11:00", close: "15:00" }],
    "vacation-saturday": [],
    off: [],
  },
  stdining: {
    weekday: [{ open: "10:00", close: "19:00" }],
    saturday: [{ open: "11:00", close: "17:00" }],
    vacation: [{ open: "11:00", close: "15:00" }],
    "vacation-saturday": [],
    off: [],
  },
  // 홈페이지에 방학 시간이 따로 없어 학기와 같게 둔다.
  technopark: {
    weekday: [{ open: "11:20", close: "13:30", label: "점심" }, { open: "17:00", close: "18:30", label: "저녁" }],
    saturday: [],
    vacation: [{ open: "11:20", close: "13:30", label: "점심" }, { open: "17:00", close: "18:30", label: "저녁" }],
    "vacation-saturday": [],
    off: [],
  },
  breakfast: {
    weekday: [{ open: "08:00", close: "10:00" }],
    saturday: [],
    vacation: [],
    "vacation-saturday": [],
    off: [],
  },
};

/** 그날 운영 구간 (없으면 쉬는 날) */
export function spansOn(id: CampusId, d: Ymd): Span[] {
  if (id === "breakfast" && (d < BREAKFAST_1000.from || d > BREAKFAST_1000.to)) return [];
  return SPANS[id][campusDay(d)];
}

/** "08:00~19:00", "09:00~품절 시", "점심 11:20~13:30 · 저녁 17:00~18:30", 쉬면 "쉬어요" */
export function spansText(spans: readonly Span[]): string {
  if (!spans.length) return "쉬어요";
  return spans.map((s) => `${s.label ? s.label + " " : ""}${s.open}~${s.close ?? "품절 시"}`).join(" · ");
}

/** 생활관 식당도 같은 모양으로: 그날 입장 시간 세 구간 */
export function dormSpansOn(d: Ymd): Span[] {
  const h = HOURS[dayKind(d)];
  return MEALS.map((m) => ({ open: h[m].slice(0, 5), close: h[m].slice(6), label: MEAL_NAME[m] }));
}

export type OpenState =
  /** 지금 열려 있음. until 은 닫는 시각(품절 시까지면 null) */
  | { state: "open"; until: string | null; label?: string }
  /** 오늘 나중에 연다 */
  | { state: "later"; at: string; label?: string }
  /** 오늘은 끝났거나 쉼. next 는 다음에 여는 날·시각(7일 안에 없으면 null) */
  | { state: "closed"; next: { date: Ymd; at: string } | null };

/** spans 를 보고 지금(min, 자정부터 분) 상태를 낸다. nextDay 는 다음 날들의 구간을 준다. */
function stateOf(spans: readonly Span[], min: number, nextDay: (n: number) => { date: Ymd; spans: readonly Span[] }): OpenState {
  for (const s of spans) {
    const end = minOf(s.close ?? SOLD_OUT_CAP);
    if (min < minOf(s.open)) return { state: "later", at: s.open, label: s.label };
    if (min < end) return { state: "open", until: s.close, label: s.label };
  }
  for (let n = 1; n <= 7; n++) {
    const { date, spans: next } = nextDay(n);
    if (next.length) return { state: "closed", next: { date, at: next[0].open } };
  }
  return { state: "closed", next: null };
}

/** 학교 식당의 지금 상태 */
export function campusState(id: CampusId, now = Date.now()): OpenState {
  const d = kstToday(now);
  return stateOf(spansOn(id, d), kstMinute(now), (n) => ({ date: addDays(d, n), spans: spansOn(id, addDays(d, n)) }));
}

/** 생활관 식당의 지금 상태 (세 식당 시간이 같다) */
export function dormState(now = Date.now()): OpenState {
  const d = kstToday(now);
  return stateOf(dormSpansOn(d), kstMinute(now), (n) => ({ date: addDays(d, n), spans: dormSpansOn(addDays(d, n)) }));
}

/** "지금 열린 식당" 목록 한 줄 */
export interface PlaceNow {
  key: CampusId | "dorm";
  name: string;
  where: string;
  state: OpenState;
  /** 오늘 운영 시간 글자 */
  today: string;
}

/** 학교 식당 넷 + 생활관 식당(세 곳 시간이 같아 한 줄)의 지금 상태. 열린 곳 → 곧 여는 곳(이른 순) → 닫힌 곳. */
export function placesNow(now = Date.now()): PlaceNow[] {
  const d = kstToday(now);
  const list: PlaceNow[] = [
    ...CAMPUS.map((c) => ({ key: c.id, name: c.name, where: c.building, state: campusState(c.id, now), today: spansText(spansOn(c.id, d)) })),
    { key: "dorm", name: "생활관 식당", where: DORMS.map((x) => x.name).join("·"), state: dormState(now), today: spansText(dormSpansOn(d)) },
  ];
  const rank = (s: OpenState) => (s.state === "open" ? 0 : s.state === "later" ? 1 + minOf(s.at) / 1440 : 3);
  return list.sort((a, b) => rank(a.state) - rank(b.state));
}

// ---------- 받아 온 메뉴 (GET /api/campus) ----------

export interface Brand {
  name: string;
  items: { name: string; price: number }[];
}

/** ST:Table·ST:Dining: 브랜드(코너)별 고정 메뉴판과 가격 (학교가 올리는 Notion 메뉴판) */
export interface BrandMenu {
  kind: "brands";
  brands: Brand[];
  /** 메뉴판을 마지막으로 고친 때 (ISO), 모르면 null */
  editedAt: string | null;
  /** 원본 페이지 */
  source: string;
}

/** 테크노파크 식당: 주마다 올라오는 식단표 이미지 한 장 */
export interface WeeklyImage {
  kind: "image";
  /** "12월 1주 식단표" */
  title: string;
  /** 올린 날 */
  postedAt: Ymd;
  /** 이미지 주소: /api/campus/image?no=00007469 (우리 서버가 받아 캐시해 준다) */
  image: string;
  /** 원본 게시글 */
  source: string;
}

export type SourceResult<T> = T | { error: string };
export const isSourceError = <T extends object>(r: SourceResult<T>): r is { error: string } => "error" in r && typeof r.error === "string";

export interface CampusData {
  sttable: SourceResult<BrandMenu>;
  stdining: SourceResult<BrandMenu>;
  technopark: SourceResult<WeeklyImage>;
  fetchedAt: string;
}

/** GET /api/health 의 출처 하나 (hub 가 한 시간마다 본다) */
export interface SourceHealth {
  /** "dorm:kb" | "dorm:sunglim" | "dorm:surim" | "sttable" | "stdining" | "technopark" */
  id: string;
  ok: boolean;
  /** 읽은 항목 수 (식단 일수, 메뉴 수, 이미지 1) */
  count: number;
  error?: string;
  /** 걸린 시간 ms */
  ms: number;
}
