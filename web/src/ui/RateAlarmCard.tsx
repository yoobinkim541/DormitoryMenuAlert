"use client";

// 밥 먹은 뒤 별점 알림 카드 (휴대폰·PC 알림 탭). 켜고 끼니를 고르면 그 밥 퇴장 시각에 "어땠어요?"가 온다.
// 실제 규칙은 store.deliveredAlarms가 kind "rate"로 만들어 Android 앱·웹 푸시 서버에 넘긴다.
import { MEALS, MEAL_NAME, exitTime, ruleKind, type Meal } from "@/lib/menu";
import { rateAlarmsSupported } from "./native";
import { RATE_ALARM_DEFAULT, type AppState } from "./store";

export function RateAlarmCard({
  s,
  update,
  toast,
  variant,
  className = "",
}: {
  s: AppState;
  update: (fn: (x: AppState) => void) => void;
  toast: (m: string) => void;
  variant: "mobile" | "desktop";
  className?: string;
}) {
  const r = s.rateAlarm ?? RATE_ALARM_DEFAULT;
  const supported = rateAlarmsSupported();
  const picked = MEALS.filter((m) => r.meals.includes(m));
  const when = picked.map((m) => `${MEAL_NAME[m]} ${exitTime(ruleKind("weekday"), m)}`).join(" · ");
  const toggle = () => {
    update((x) => void (x.rateAlarm = { ...r, on: !r.on }));
    toast(r.on ? "별점 알림을 껐어요" : `밥 먹고 나면 별점을 물어볼게요 · ${when}`);
  };
  const pick = (m: Meal) => {
    const meals = r.meals.includes(m) ? r.meals.filter((x) => x !== m) : [...r.meals, m];
    if (!meals.length) return toast("한 끼는 골라 주세요");
    update((x) => void (x.rateAlarm = { on: true, meals }));
  };
  const sub = !supported ? "앱을 1.2.7로 업데이트하면 받을 수 있어요" : r.on ? `평일 ${when} (퇴장 시각)` : "메뉴 별점이 모일수록 맛있는 날을 먼저 알려 드릴 수 있어요";
  const chips = r.on && (
    <div className={variant === "mobile" ? "seg3" : "presets"} style={variant === "mobile" ? { margin: "4px 0 10px" } : { marginTop: 12 }}>
      {MEALS.map((m) => (
        <button key={m} className={r.meals.includes(m) ? "on" : ""} aria-pressed={r.meals.includes(m)} onClick={() => pick(m)}>
          {MEAL_NAME[m]}
        </button>
      ))}
    </div>
  );

  if (variant === "mobile")
    return (
      <div className={`lc ${className}`}>
        <h3>밥 먹고 별점 알림</h3>
        <div className="lr">
          <span className="sq favi" aria-hidden="true">
            ★
          </span>
          <p style={{ flex: 1, opacity: r.on ? 1 : 0.6 }}>
            먹은 메뉴 어땠는지 물어봐요
            <small>{sub}</small>
          </p>
          <button className={`tg ${r.on ? "on" : ""}`} role="switch" aria-checked={r.on} aria-label="밥 먹고 별점 알림" disabled={!supported} onClick={toggle} />
        </div>
        {chips}
      </div>
    );

  return (
    <section className={`sec ${className}`}>
      <div className="sh">
        <h2>밥 먹고 별점 알림</h2>
        <span>{r.on ? `${picked.length}끼` : "꺼짐"}</span>
      </div>
      <ul className="rules">
        <li className={r.on ? "" : "off"}>
          <span className="favi" aria-hidden="true">
            ★
          </span>
          <span className="rt">
            <b>먹은 메뉴 어땠는지 물어봐요</b>
            <small>{sub}</small>
          </span>
          <button className={`sw${r.on ? " on" : ""}`} role="switch" aria-checked={r.on} aria-label="밥 먹고 별점 알림" disabled={!supported} onClick={toggle}>
            <i />
          </button>
        </li>
      </ul>
      {chips}
    </section>
  );
}
