"use client";

// 학교 식당(생활관 밖): '지금 열린 식당' 카드, 휴대폰 시트, 데스크톱 섹션이 같이 쓰는 목록·메뉴판.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  BREAKFAST_1000,
  CAMPUS,
  CAMPUS_MENU_PAGE,
  TECHNOPARK_PHONE,
  campusState,
  isSourceError,
  placesNow,
  spansOn,
  spansText,
  type Brand,
  type BrandMenu,
  type CampusData,
  type CampusId,
  type OpenState,
  type PlaceNow,
  type SourceResult,
  type WeeklyImage,
} from "@/lib/campus";
import { addDays, kstToday, shortDate, type Ymd } from "@/lib/menu";
import { trackCampus } from "@/lib/track";
import type { IconName } from "./icons";
import { Ico, Icon } from "./kit";
import { useMobile } from "./app";
import { useNow } from "./desktop/shared";

export const PLACE_ICON: Record<PlaceNow["key"], IconName> = { sttable: "tray", stdining: "bowl", technopark: "office", breakfast: "coin", dorm: "house" };

/** "19:00까지", "11:20 점심 열어요", "내일 08:00 열어요" */
export function stateText(s: OpenState, today: Ymd): string {
  if (s.state === "open") return s.until ? `${s.label ? s.label + " " : ""}${s.until}까지` : "품절 시까지";
  if (s.state === "later") return `${s.at}${s.label ? " " + s.label : ""} 열어요`;
  if (!s.next) return "당분간 쉬어요";
  return `${s.next.date === addDays(today, 1) ? "내일" : shortDate(s.next.date)} ${s.next.at} 열어요`;
}

const BADGE: Record<OpenState["state"], string> = { open: "영업 중", later: "곧 열어요", closed: "닫혔어요" };

function StateBadge({ s }: { s: OpenState }) {
  return <span className={`cps-st ${s.state}`}>{BADGE[s.state]}</span>;
}

// ---------- 메뉴 받아 오기 ----------

const STORE = "ssaltech_campus_v1";
let cache: CampusData | null = null;
let inflight: Promise<CampusData> | null = null;

function load(): Promise<CampusData> {
  inflight ??= fetch("/api/campus")
    .then((r) => (r.ok ? (r.json() as Promise<CampusData>) : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((d) => {
      cache = d;
      try {
        localStorage.setItem(STORE, JSON.stringify(d));
      } catch {}
      return d;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

function stored(): CampusData | null {
  try {
    const raw = localStorage.getItem(STORE);
    return raw ? (JSON.parse(raw) as CampusData) : null;
  } catch {
    return null;
  }
}

/** 학교 식당 메뉴. 세션마다 한 번 받고, 받는 동안·실패하면 마지막으로 받은 것을 보여 준다. */
export function useCampus(): { data: CampusData | null; error: string | null } {
  const [st, set] = useState<{ data: CampusData | null; error: string | null }>({ data: cache, error: null });
  useEffect(() => {
    if (cache) return;
    let live = true;
    const old = stored();
    if (old) set({ data: old, error: null });
    load().then(
      (d) => live && set({ data: d, error: null }),
      (e: unknown) => live && set({ data: old, error: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      live = false;
    };
  }, []);
  return st;
}

// ---------- 목록 한 줄 ----------

function NowRow({ p, today, onClick }: { p: PlaceNow; today: Ymd; onClick: () => void }) {
  return (
    <button type="button" className="cps-row press" onClick={onClick}>
      <span className="cps-ic">
        <Ico k={PLACE_ICON[p.key]} size={30} />
      </span>
      <p>
        {p.name}
        <small>{p.state.state === "closed" ? p.today : stateText(p.state, today)}</small>
      </p>
      <StateBadge s={p.state} />
    </button>
  );
}

/** 휴대폰 홈 카드: 지금 열린 곳과 곧 여는 곳을 먼저, 최대 4곳 */
export function NowCard() {
  const { sheet, go } = useMobile();
  const now = useNow() || Date.now();
  const today = kstToday(now);
  const list = placesNow(now);
  const shown = list.slice(0, 4);
  const openN = list.filter((p) => p.state.state === "open").length;
  const open = (focus?: CampusId) => sheet(<CampusSheet focus={focus} from="home" />);
  return (
    <div className="lc st cps-card">
      <div className="ch">
        <h3>지금 열린 식당</h3>
        <button type="button" className="pbtn press" onClick={() => open()}>
          전체 보기
        </button>
      </div>
      <p className="sub">{openN ? `${openN}곳이 열려 있어요` : "지금은 모두 닫혔어요"} · 학교 식당과 생활관 식당</p>
      {shown.map((p) => (
        <NowRow key={p.key} p={p} today={today} onClick={() => (p.key === "dorm" ? go("menu") : open(p.key))} />
      ))}
    </div>
  );
}

// ---------- 식당 하나 ----------

const fromPrice = (b: Brand) => {
  const p = b.items.map((x) => x.price).filter((x) => x > 0);
  return p.length ? ` · ${Math.min(...p).toLocaleString()}원부터` : "";
};

function Brands({ r }: { r: SourceResult<BrandMenu> | undefined }) {
  if (!r) return <p className="cps-note">메뉴판을 불러오는 중이에요…</p>;
  if (isSourceError(r)) return <p className="cps-note">메뉴판을 못 불러왔어요 · {r.error}</p>;
  return (
    <>
      {r.brands.map((b) => (
        <details key={b.name} className="cps-brand">
          <summary>
            {b.name}
            <small>
              {b.items.length}개{fromPrice(b)}
            </small>
            <Icon k="chev" />
          </summary>
          <ul>
            {b.items.map((x) => (
              <li key={x.name}>
                <span>{x.name}</span>
                {x.price > 0 && <b>{x.price.toLocaleString()}원</b>}
              </li>
            ))}
          </ul>
        </details>
      ))}
      <p className="cps-note">
        학교 메뉴판 기준이에요. 업체 사정에 따라 메뉴와 가격이 바뀔 수 있어요
        {r.editedAt ? ` · ${shortDate(kstToday(Date.parse(r.editedAt)))} 수정` : ""}
      </p>
    </>
  );
}

function Weekly({ r }: { r: SourceResult<WeeklyImage> | undefined }) {
  if (!r) return <p className="cps-note">식단표를 불러오는 중이에요…</p>;
  if (isSourceError(r)) return <p className="cps-note">식단표를 못 불러왔어요 · {r.error}</p>;
  return (
    <>
      <a className="cps-img" href={r.image} target="_blank" rel="noreferrer">
        <img src={r.image} alt={`테크노파크 식당 ${r.title}`} loading="lazy" />
      </a>
      <p className="cps-note">
        {r.title} · {shortDate(r.postedAt)} 올림 · 점심 한식·일품·멀티바, 저녁, 테이크아웃 샐러드 ·{" "}
        <a href={r.source} target="_blank" rel="noreferrer">
          원본
        </a>{" "}
        · {TECHNOPARK_PHONE}
      </p>
    </>
  );
}

function Breakfast({ today }: { today: Ymd }) {
  const b = BREAKFAST_1000;
  const year = b.from.slice(0, 4);
  const season =
    today < b.from ? `${year}년 ${shortDate(b.from)}부터 해요` : today > b.to ? `${year}년 운영은 ${shortDate(b.to)}에 끝났어요 · 다음 운영은 학교 공지를 확인해 주세요` : `${shortDate(b.to)}까지 학기 중 평일`;
  return (
    <ul className="cps-info">
      <li>
        <b>{b.price.toLocaleString()}원</b> · {b.menu} · 하루 {b.limit}식
      </li>
      <li>
        식권 {b.ticket} · {b.how} · 취소는 {b.cancelBy}까지
      </li>
      <li>
        {season} ·{" "}
        <a href={b.source} target="_blank" rel="noreferrer">
          공지
        </a>
      </li>
    </ul>
  );
}

export function PlaceBlock({ id, data, now }: { id: CampusId; data: CampusData | null; now: number }) {
  const c = CAMPUS.find((x) => x.id === id) ?? CAMPUS[0];
  const today = kstToday(now);
  const s = campusState(id, now);
  return (
    <section className="cps-place" id={`cps-${id}`}>
      <div className="cps-ph">
        <span className="cps-ic">
          <Ico k={PLACE_ICON[id]} size={34} />
        </span>
        <p>
          {c.name}
          <small>{c.building}</small>
        </p>
        <StateBadge s={s} />
      </div>
      <p className="cps-hours">
        오늘 {spansText(spansOn(id, today))}
        {s.state !== "closed" || s.next ? ` · ${stateText(s, today)}` : ""}
      </p>
      {id === "breakfast" ? <Breakfast today={today} /> : id === "technopark" ? <Weekly r={data?.technopark} /> : <Brands r={data?.[id]} />}
    </section>
  );
}

/** 학교 식당 넷의 시간·메뉴. focus 가 있으면 그 식당으로 스크롤한다. */
export function CampusList({ focus, now }: { focus?: CampusId; now: number }) {
  const { data, error } = useCampus();
  const ready = !!data || !!error;
  const scrolled = useRef(false);
  // 메뉴판이 들어와 높이가 정해진 뒤 한 번, 시트 안에서만 그 식당으로 내린다.
  // scrollIntoView 는 overflow:hidden 인 휴대폰 틀까지 밀어 올려 쓰지 않는다.
  useEffect(() => {
    if (!focus || !ready || scrolled.current) return;
    scrolled.current = true;
    const el = document.getElementById(`cps-${focus}`);
    const box = el?.closest<HTMLElement>(".sheet");
    if (el && box) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;
  }, [focus, ready]);
  return (
    <div className="cps">
      {error && !data && <p className="cps-note">학교 식당 메뉴를 못 불러왔어요 · {error}</p>}
      {CAMPUS.map((c) => (
        <PlaceBlock key={c.id} id={c.id} data={data} now={now} />
      ))}
      <p className="cps-note">
        운영 시간은 학교 홈페이지 편의시설 안내 기준이에요. 방학은 생활관 방학 기간으로 셈해요 ·{" "}
        <a href={CAMPUS_MENU_PAGE} target="_blank" rel="noreferrer">
          학교 식단 안내
        </a>
      </p>
    </div>
  );
}

export function CampusSheet({ focus, from }: { focus?: CampusId; from: "home" | "sheet" }) {
  const now = useNow() || Date.now();
  useEffect(() => trackCampus(from), [from]);
  return (
    <>
      <h3>학교 식당</h3>
      <p className="sd">ST:Table · ST:Dining · 테크노파크 식당 · 천원의 아침밥</p>
      <CampusList focus={focus} now={now} />
    </>
  );
}

/** 데스크톱 오늘 탭: 지금 상태 목록, 누르면 그 식당 시간·메뉴가 아래에 펼쳐진다. */
export function CampusSection({ className, style }: { className?: string; style?: CSSProperties }) {
  const now = useNow() || Date.now();
  const today = kstToday(now);
  const [sel, setSel] = useState<CampusId | null>(null);
  const { data } = useCampus();
  const list = placesNow(now).filter((p): p is PlaceNow & { key: CampusId } => p.key !== "dorm");
  const openN = list.filter((p) => p.state.state === "open").length;
  return (
    <section className={`sec cps-sec ${className ?? ""}`} style={style}>
      <div className="sh">
        <h2>지금 열린 학교 식당</h2>
        <span className="cps-count">{openN ? `${openN}곳 영업 중` : "모두 닫혔어요"}</span>
      </div>
      <div className="cps-grid">
        {list.map((p) => (
          <button
            type="button"
            key={p.key}
            className={`cps-row press${sel === p.key ? " on" : ""}`}
            aria-expanded={sel === p.key}
            onClick={() => {
              trackCampus("desktop");
              setSel(sel === p.key ? null : p.key);
            }}
          >
            <span className="cps-ic">
              <Ico k={PLACE_ICON[p.key]} size={30} />
            </span>
            <p>
              {p.name}
              <small>{p.state.state === "closed" ? p.today : stateText(p.state, today)}</small>
            </p>
            <StateBadge s={p.state} />
          </button>
        ))}
      </div>
      {sel && (
        <div className="cps cps-open">
          <PlaceBlock id={sel} data={data} now={now} />
        </div>
      )}
    </section>
  );
}
