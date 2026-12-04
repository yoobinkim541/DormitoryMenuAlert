import { kstToday } from "./menu";

// 허브 트래커(t.js)가 오기 전에 쌓아 두는 이벤트. 계약의 ybkq 큐.
export function track(name: string, props?: Record<string, string | number>) {
  if (typeof window === "undefined") return;
  const ybk = window.ybk;
  if (ybk) ybk.track(name, props);
  else (window.ybkq = window.ybkq || []).push(props ? [name, props] : [name]);
}

/** 별점 하나를 허브로 보낸다. 허브는 (방문자, 날짜, 메뉴)마다 마지막 점수만 남긴다. */
export function trackRate(r: { dorm: string; date: string; meal: string; dish: string; n: number }) {
  track("rate", { dorm: r.dorm, date: r.date, meal: r.meal, dish: r.dish, n: r.n });
}

/** 하루 한 번만 보내는 이벤트: 같은 key 를 오늘 이미 보냈으면 건너뛴다. */
function trackDaily(store: string, key: string, name: string, props: Record<string, string>) {
  if (typeof window === "undefined") return;
  const mark = `${kstToday()}|${key}`;
  try {
    if (localStorage.getItem(store) === mark) return;
    localStorage.setItem(store, mark);
  } catch {
    return;
  }
  track(name, props);
}

/** 생활관생인지 하루 한 번 알린다 (허브의 '기숙사생이 아닌 사용자 비율'). */
export function reportWho(resident: boolean) {
  const res = resident ? "dorm" : "campus";
  trackDaily("ssaltech_who", res, "who", { res });
}

/** 학교 식당 목록을 연 것을 날마다·여는 곳마다 한 번 알린다. */
export function trackCampus(from: "home" | "sheet" | "desktop") {
  trackDaily(`ssaltech_campus_${from}`, from, "campus", { from });
}

declare global {
  interface Window {
    ybk?: { track: (name: string, props?: Record<string, string | number>) => void };
    ybkq?: Array<[string, Record<string, string | number>?]>;
  }
}
