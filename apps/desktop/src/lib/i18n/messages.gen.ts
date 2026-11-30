// 생성 파일: ko.yml·en.yml에서 `npm run i18n`(generate.mjs)이 만든다. 손으로 고치지 말고 yml을 고친 뒤 다시 만든다.
// 최신인지는 `npm test`(i18n.test.ts)와 `npm run check`가 확인한다.

/** 문구 키: ko.yml의 영역과 키를 점으로 이은 것 */
export type MessageKey =
  | "common.close"
  | "boot.loading"
  | "language.switchLabel"
  | "language.saveFailed"
  | "shell.serversNav"
  | "shell.home"
  | "shell.serverMenu"
  | "shell.addServer"
  | "shell.onAir"
  | "shell.startBroadcast"
  | "shell.settings"
  | "shell.routeLabel"
  | "errors.versionMismatch"
  | "errors.versionMismatchUnknown"
  | "errors.updateAppTip"
  | "errors.updateServerTip"
  | "errors.connectFailed"
  | "errors.connectFailedWith"
  | "errors.socketRefused"
  | "errors.socketTimeout"
  | "errors.socketUnreachable"
  | "format.justNow"
  | "format.minutes"
  | "format.hours"
  | "format.hoursMinutes"
  | "format.addrMore"
  | "format.viaLocal"
  | "tile.versionMismatch"
  | "tile.locked"
  | "tile.viewers"
  | "tile.viewersWatching"
  | "tile.mine"
  | "tile.passwordSaved"
  | "displayName.chars"
  | "displayName.length"
  | "nameSetup.title"
  | "nameSetup.lead"
  | "nameSetup.label"
  | "nameSetup.hint"
  | "nameSetup.submit"
  | "settings.language";

/** 자리 표시가 있는 문구에 넘길 값 */
export interface MessageParams {
  "shell.serverMenu": { name: string | number; };
  "errors.versionMismatch": { server: string | number; app: string | number; };
  "errors.connectFailedWith": { reason: string | number; };
  "format.minutes": { m: string | number; };
  "format.hours": { h: string | number; };
  "format.hoursMinutes": { h: string | number; m: string | number; };
  "format.addrMore": { first: string | number; more: string | number; };
  "tile.viewers": { count: string | number; };
  "tile.viewersWatching": { count: string | number; };
}

export const ko: Readonly<Record<MessageKey, string>> = {
  "common.close": "닫기",
  "boot.loading": "dongsi 불러오는 중",
  "language.switchLabel": "영어로 보기",
  "language.saveFailed": "언어 설정을 저장하지 못했습니다.",
  "shell.serversNav": "서버",
  "shell.home": "홈",
  "shell.serverMenu": "'{name}' 서버 메뉴",
  "shell.addServer": "서버 추가",
  "shell.onAir": "방송 중",
  "shell.startBroadcast": "방송 시작",
  "shell.settings": "설정",
  "shell.routeLabel": "송출 방식:",
  "errors.versionMismatch": "서버({server})와 앱({app})의 버전이 달라 연결할 수 없습니다.",
  "errors.versionMismatchUnknown": "서버와 앱의 버전이 달라 연결할 수 없습니다.",
  "errors.updateAppTip": "앱을 업데이트해 보아요.",
  "errors.updateServerTip": "서버를 운영하는 사람에게 서버 업데이트를 부탁해 보아요.",
  "errors.connectFailed": "접속하지 못했습니다",
  "errors.connectFailedWith": "접속하지 못했습니다({reason})",
  "errors.socketRefused": "연결 거부",
  "errors.socketTimeout": "시간 초과",
  "errors.socketUnreachable": "주소에 닿을 수 없음",
  "format.justNow": "방금",
  "format.minutes": "{m}분",
  "format.hours": "{h}시간",
  "format.hoursMinutes": "{h}시간 {m}분",
  "format.addrMore": "{first} 외 {more}개",
  "format.viaLocal": "이 PC",
  "tile.versionMismatch": "버전 다름",
  "tile.locked": "비밀번호 필요",
  "tile.viewers": "{count}명",
  "tile.viewersWatching": "{count}명 시청 중",
  "tile.mine": "내 방송",
  "tile.passwordSaved": "비밀번호 기억됨",
  "displayName.chars": "한글·영어·숫자·공백·하이픈(-)·언더바(_)만 쓸 수 있습니다.",
  "displayName.length": "이름은 2자 이상 9자 이하로 적어야 합니다.",
  "nameSetup.title": "닉네임을 정해주세요",
  "nameSetup.lead": "방송 목록과 시청자 목록에서 다른 사람에게 보이는 이름입니다. 나중에 설정에서 바꿀 수 있습니다.",
  "nameSetup.label": "닉네임",
  "nameSetup.hint": "2~9자, 한글·영어·숫자·공백·하이픈(-)·언더바(_)",
  "nameSetup.submit": "확인",
  "settings.language": "언어",
};

export const en: Readonly<Partial<Record<MessageKey, string>>> = {
  "language.switchLabel": "Show in English",
  "language.saveFailed": "Couldn't save the language setting.",
  "displayName.chars": "Only Korean, English letters, numbers, spaces, hyphens (-) and underscores (_) are allowed.",
  "displayName.length": "Names must be 2 to 9 characters long.",
  "nameSetup.title": "Choose a nickname",
  "nameSetup.lead": "Others see this name in the broadcast and viewer lists. You can change it later in Settings.",
  "nameSetup.label": "Nickname",
  "nameSetup.hint": "2–9 characters: Korean, English letters, numbers, spaces, hyphens (-) and underscores (_)",
  "nameSetup.submit": "Continue",
  "settings.language": "Language",
};
