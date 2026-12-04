"use client";

// 아이폰 홈 화면 추가 안내. 아이폰 웹 푸시는 홈 화면에 추가한 웹 앱(iOS 16.4+)에서만 된다.
// 에브리타임·카카오톡 같은 앱 안 브라우저에서는 "홈 화면에 추가"가 없어 Safari로 먼저 옮겨야 한다.
import { iosInAppBrowser } from "./webpush";

const APP_URL = "https://dorm.ybkim.pe.kr/";

export function IosGuide({ toast }: { toast: (m: string) => void }) {
  const inApp = iosInAppBrowser();
  const steps: readonly (readonly [string, string])[] = [
    ...(inApp
      ? ([["Safari로 열기", "지금은 앱 안 브라우저라 홈 화면에 추가할 수 없어요. 오른쪽 위나 아래의 ⋯ 에서 'Safari로 열기'(또는 '다른 브라우저로 열기')를 눌러 주세요."]] as const)
      : []),
    ["공유 버튼 누르기", "Safari 아래쪽 공유 버튼(네모에 위 화살표)을 눌러요. 안 보이면 ⋯ 를 먼저 눌러요."],
    ["홈 화면에 추가", "목록을 내려 '홈 화면에 추가'를 누르고 오른쪽 위 '추가'를 눌러요."],
    ["홈 화면에서 열고 알림 받기", "홈 화면의 SsalTech 아이콘으로 열고 알림 탭에서 '알림 받기'를 눌러요. iOS 16.4 이상이 필요해요."],
  ];
  const copy = () =>
    navigator.clipboard.writeText(APP_URL).then(
      () => toast("주소를 복사했어요. Safari 주소창에 붙여 넣어 주세요."),
      () => toast(APP_URL),
    );
  return (
    <div className="iosg">
      <ol>
        {steps.map(([t, d], i) => (
          <li key={t}>
            <b>{i + 1}</b>
            <p>
              {t}
              <small>{d}</small>
            </p>
          </li>
        ))}
      </ol>
      {inApp && (
        <button type="button" className="pbtn press" onClick={copy}>
          Safari에 붙여 넣을 주소 복사
        </button>
      )}
    </div>
  );
}
