import { MEALS, MEAL_NAME, addDays, dayEndsAt, dormOf, hoursOf, isDorm, isMeal, isYmd, kstToday, mealEndsAt, menuItems, mondayOf, rateDishes, shortDate, weekday, type Dorm, type Meal, type Ymd } from "@/lib/menu";
import { fetchWeek, rangeOf } from "@/lib/site";

const FAV_MAX = 50;
const CACHE_S = 600;
const norm = (s: string) => s.replace(/\s+/g, "");

/**
 * GET /api/notify?dorm=kb&date=2026-11-27&meal=breakfast → { title, body, until }
 * GET /api/notify?dorm=kb&date=2026-11-27&fav=제육볶음&fav=떡갈비 → 그날 아직 안 끝난 끼니에 즐겨찾기 메뉴가 있으면
 *   { title, body, meal, until }, 없으면 { skip: true }.
 * GET /api/notify?dorm=kb&date=2026-11-27&meal=lunch&before=30 → 입장 마감 30분 전 알림. 그날 그 밥이 없으면 skip: true 도 붙인다.
 * GET /api/notify?dorm=kb&date=2026-11-27&meal=lunch&kind=rate → 밥 먹은 뒤 별점 알림. 그날이 끝날 때까지 유효하고,
 *   식단이 없거나 그 밥이 없었으면(또는 못 불러오면) skip: true.
 * Android 앱과 웹 푸시 서버가 알림 시각에 불러 그대로 띄운다(알림 내용을 예약 시점이 아니라 울리는 시점에 정한다).
 *
 * 이미 끝난 밥(퇴장 시각, 마감 알림은 입장 마감이 지남)은 { skip: true } 다. 기기 절전으로 늦게 울린 알람이나
 * 허브가 늦게 따라잡은 규칙이 지난 점심 메뉴를 저녁에 띄우지 않게 한다. 시험 알림은 &test=1 로 이 검사를 건너뛴다.
 * until 은 그 알림이 의미 있는 마지막 순간(epoch ms)이라 웹 푸시 TTL 을 여기에 맞춘다.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const dorm = q.get("dorm");
  const date = q.get("date");
  const meal = q.get("meal");
  const favs = q.getAll("fav").slice(0, FAV_MAX).map((f) => f.slice(0, 80)).filter((f) => norm(f));
  if (!isDorm(dorm) || !isYmd(date) || (!favs.length && !isMeal(meal))) {
    return Response.json({ error: "dorm, date(YYYY-MM-DD)와 meal(breakfast|lunch|dinner) 또는 fav가 필요합니다" }, { status: 400 });
  }
  const rate = !favs.length && q.get("kind") === "rate";
  const b = Number(q.get("before"));
  const before = !favs.length && !rate && Number.isInteger(b) && b >= 1 && b <= 180 ? b : 0;
  const now = Date.now();
  const test = q.get("test") === "1";
  if (rate) return rateNote(dorm, date, meal as Meal, now, test);
  const meals = test ? MEALS : MEALS.filter((m) => mealEndsAt(date, m, before > 0) > now);
  const open = favs.length ? meals : meals.filter((m) => m === meal);
  if (!open.length) return Response.json({ skip: true }, { headers: { "Cache-Control": `public, max-age=60, s-maxage=${CACHE_S}` } });
  // 응답은 첫 끼니가 끝나면 바뀌므로 CDN 캐시도 그때까지만 둔다.
  const until = mealEndsAt(date, open[0], before > 0);
  const ttl = Math.max(0, Math.min(CACHE_S, Math.floor((until - now) / 1000)));
  const headers = { "Cache-Control": `public, max-age=${Math.min(60, ttl)}, s-maxage=${ttl}` };
  const title = favs.length
    ? "즐겨찾기 메뉴"
    : before
      ? `${MEAL_NAME[meal as Meal]} 입장 마감 ${before}분 전 (${hoursOf(date, meal as Meal).slice(6)}까지)`
      : `${shortDate(date)} ${MEAL_NAME[meal as Meal]} · ${dormOf(dorm).label}`;
  const monday = mondayOf(date);
  if (rangeOf(monday) === "far") {
    return Response.json(favs.length ? { skip: true } : { title, body: "아직 식단이 올라오지 않았어요", registered: false, until });
  }

  try {
    const day = (await fetchWeek(dorm, monday)).days[(weekday(date) + 6) % 7];
    if (favs.length) {
      if (!day.registered) return Response.json({ skip: true }, { headers });
      const want = new Set(favs.map(norm));
      const found = open.map((m) => ({ meal: m, dishes: menuItems(day.meals[m]).filter((d) => want.has(norm(d))) })).filter((x) => x.dishes.length);
      if (!found.length) return Response.json({ skip: true }, { headers });
      const today = kstToday(now);
      const when = date === today ? "오늘" : date === addDays(today, 1) ? "내일" : shortDate(date);
      const first = found[0];
      return Response.json(
        {
          title: `♥ ${when} ${MEAL_NAME[first.meal]}에 ${first.dishes[0]} 나와요`,
          body: `${dormOf(dorm).label} ${shortDate(date)} · ${found.map((x) => `${MEAL_NAME[x.meal]} ${x.dishes.join(", ")}`).join(" · ")}`,
          meal: first.meal,
          until: mealEndsAt(date, first.meal),
        },
        { headers },
      );
    }
    const menu = day.meals[meal as Meal];
    if (before) {
      const body = `${dormOf(dorm).label} · ${!day.registered ? "식단이 아직 안 올라왔어요" : menu || "이때는 밥이 안 나와요"}`;
      // 식단이 올라왔는데 그 밥이 없으면 마감 알림은 보낼 까닭이 없다. 옛 앱은 skip 을 모르고 그대로 띄운다.
      return Response.json({ title, body, registered: day.registered, until, ...(day.registered && !menu ? { skip: true } : {}) }, { headers });
    }
    const body = !day.registered ? "아직 식단이 올라오지 않았어요 (미등록)" : menu || "이때는 밥이 안 나와요";
    return Response.json({ title, body, registered: day.registered, until }, { headers });
  } catch {
    return Response.json(
      favs.length ? { skip: true, error: "fetch" } : { title, body: "식단을 가져오지 못했어요. 눌러서 확인해 주세요", registered: false, until },
      { status: 502 },
    );
  }
}

/** 별점 알림: "점심 어땠어요?" + 그 밥 메뉴. 밥이 끝난 뒤에 울리므로 끝난 밥 검사 대신 그날 자정까지만 유효하다. */
async function rateNote(dorm: Dorm, date: Ymd, meal: Meal, now: number, test: boolean) {
  const until = dayEndsAt(date);
  const skip = (s: number) => Response.json({ skip: true }, { headers: { "Cache-Control": `public, max-age=60, s-maxage=${s}` } });
  if ((!test && until <= now) || rangeOf(mondayOf(date)) === "far") return skip(CACHE_S);
  try {
    const day = (await fetchWeek(dorm, mondayOf(date))).days[(weekday(date) + 6) % 7];
    const items = day.registered ? rateDishes(day.meals[meal]) : [];
    if (!items.length) return skip(CACHE_S);
    const ttl = Math.max(0, Math.min(CACHE_S, Math.floor((until - now) / 1000)));
    return Response.json(
      { title: `${MEAL_NAME[meal]} 어땠어요? 별점 남기기`, body: `${dormOf(dorm).label} · ${items.slice(0, 3).join(", ")}${items.length > 3 ? " …" : ""}`, meal, until },
      { headers: { "Cache-Control": `public, max-age=${Math.min(60, ttl)}, s-maxage=${ttl}` } },
    );
  } catch {
    return Response.json({ skip: true, error: "fetch" }, { status: 502 });
  }
}
