// 생성 파일: ko.yml·en.yml에서 `npm run i18n`(generate.mjs)이 만든다. 손으로 고치지 말고 yml을 고친 뒤 다시 만든다.
// 최신인지는 `npm test`(i18n.test.ts)와 `npm run check`가 확인한다.

/** 문구 키: ko.yml의 영역과 키를 점으로 이은 것 */
export type MessageKey =
  | "common.close"
  | "common.cancel"
  | "common.save"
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
  | "home.loadFailed"
  | "home.reload"
  | "home.firstRunTitle"
  | "home.firstRunBody"
  | "home.firstRunAdd"
  | "home.firstRunBroadcast"
  | "home.onAirTitle"
  | "home.onAirSub"
  | "home.refresh"
  | "home.searching"
  | "home.emptyPlaceholder"
  | "tabs.connectingTooltip"
  | "tabs.fingerprintTooltip"
  | "tabs.closedTooltip"
  | "tabs.closedTooltipReason"
  | "tabs.pausedTooltip"
  | "tabs.statusConnecting"
  | "tabs.statusFingerprint"
  | "tabs.statusVersion"
  | "tabs.statusFailed"
  | "tabs.statusClosed"
  | "tabs.statusOffline"
  | "tabs.statusPaused"
  | "tabs.statusIdle"
  | "tabs.menuDisconnect"
  | "tabs.menuReconnect"
  | "tabs.menuRename"
  | "tabs.menuRemove"
  | "server.missing"
  | "server.goHome"
  | "server.fpDifferent"
  | "server.fpVerified"
  | "server.fpNotYet"
  | "server.publishHere"
  | "server.liveTitle"
  | "server.broadcastCount"
  | "server.connecting"
  | "server.emptyTitle"
  | "server.emptyDescription"
  | "server.fpMismatchTitle"
  | "server.fpMismatchDescription"
  | "server.fpStored"
  | "server.fpActual"
  | "server.reconnect"
  | "server.closed"
  | "server.connectFailed"
  | "server.paused"
  | "server.pausedDetail"
  | "addServer.title"
  | "addServer.added"
  | "addServer.updated"
  | "addServer.alreadySaved"
  | "addServer.add"
  | "addServer.update"
  | "addServer.inputLabel"
  | "addServer.inputPlaceholder"
  | "addServer.devSample"
  | "addServer.byAddress"
  | "addServer.byAddressHint"
  | "addServer.address"
  | "addServer.existingAddress"
  | "addServer.nameOptional"
  | "addServer.broadcastInvite"
  | "addServer.broadcastInviteHint"
  | "addServer.serverInvite"
  | "addServer.serverInviteHint"
  | "addServer.name"
  | "addServer.noName"
  | "addServer.addressCandidates"
  | "addServer.fingerprint"
  | "addServer.password"
  | "addServer.passwordIncluded"
  | "addServer.existingInvite"
  | "renameServer.title"
  | "renameServer.newName"
  | "renameServer.hint"
  | "removeServer.title"
  | "removeServer.confirm"
  | "removeServer.passwordsToo"
  | "removeServer.remove"
  | "removeServer.removed"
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
  "home.loadFailed": { error: string | number; };
  "tabs.closedTooltipReason": { reason: string | number; };
  "server.broadcastCount": { count: string | number; };
  "addServer.added": { name: string | number; };
  "addServer.updated": { name: string | number; };
  "addServer.alreadySaved": { name: string | number; };
  "addServer.existingAddress": { name: string | number; };
  "addServer.existingInvite": { name: string | number; };
  "removeServer.confirm": { name: string | number; };
  "removeServer.removed": { name: string | number; };
}

export const ko: Readonly<Record<MessageKey, string>> = {
  "common.close": "닫기",
  "common.cancel": "취소",
  "common.save": "저장",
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
  "home.loadFailed": "서버 목록을 읽지 못했습니다. {error}",
  "home.reload": "다시 불러오기",
  "home.firstRunTitle": "아직 추가한 서버가 없습니다",
  "home.firstRunBody": "서버 주소를 입력하거나, 친구에게 받은 초대 코드를 붙여 넣어 추가하세요.",
  "home.firstRunAdd": "서버 추가",
  "home.firstRunBroadcast": "서버 없이 내 PC에서 방송하기",
  "home.onAirTitle": "방송 중",
  "home.onAirSub": "내 서버와 같은 네트워크(LAN·Tailscale)의 방송",
  "home.refresh": "새로 고침",
  "home.searching": "찾는 중…",
  "home.emptyPlaceholder": "내 서버나 같은 LAN·Tailscale에서 방송이 시작되면 여기에 바로 나타납니다.",
  "tabs.connectingTooltip": "연결하는 중…",
  "tabs.fingerprintTooltip": "인증서 지문이 다릅니다. 눌러서 확인하세요.",
  "tabs.closedTooltip": "서버와 연결이 끊어졌습니다.",
  "tabs.closedTooltipReason": "서버와 연결이 끊어졌습니다: {reason}",
  "tabs.pausedTooltip": "연결을 끊었습니다. 메뉴에서 다시 연결할 수 있습니다.",
  "tabs.statusConnecting": "연결하는 중",
  "tabs.statusFingerprint": "인증서 지문이 다름",
  "tabs.statusVersion": "버전 다름",
  "tabs.statusFailed": "연결 실패",
  "tabs.statusClosed": "연결 끊어짐",
  "tabs.statusOffline": "연결 안 됨",
  "tabs.statusPaused": "연결 끊음",
  "tabs.statusIdle": "연결 전",
  "tabs.menuDisconnect": "연결 끊기",
  "tabs.menuReconnect": "다시 연결",
  "tabs.menuRename": "이름 변경",
  "tabs.menuRemove": "삭제",
  "server.missing": "서버를 찾을 수 없습니다. 목록에서 삭제되었을 수 있습니다.",
  "server.goHome": "홈으로",
  "server.fpDifferent": "지문 다름",
  "server.fpVerified": "지문 확인됨",
  "server.fpNotYet": "첫 접속 전",
  "server.publishHere": "이 서버에서 방송",
  "server.liveTitle": "지금 방송 중",
  "server.broadcastCount": "{count}명",
  "server.connecting": "서버에 연결하는 중…",
  "server.emptyTitle": "지금 진행 중인 방송이 없습니다.",
  "server.emptyDescription": "누군가 방송을 시작하면 여기에 바로 나타납니다.",
  "server.fpMismatchTitle": "인증서 지문이 다릅니다",
  "server.fpMismatchDescription": "서버가 바뀌었거나 다른 서버일 수 있습니다. 확인하기 전에는 접속하지 않습니다.",
  "server.fpStored": "저장",
  "server.fpActual": "실제",
  "server.reconnect": "다시 연결",
  "server.closed": "서버와 연결이 끊어졌습니다.",
  "server.connectFailed": "서버에 연결하지 못했습니다.",
  "server.paused": "연결을 끊었습니다.",
  "server.pausedDetail": "이번 실행 동안 자동으로 연결하지 않습니다.",
  "addServer.title": "서버 추가",
  "addServer.added": "'{name}' 서버를 추가했습니다",
  "addServer.updated": "'{name}' 서버의 정보를 갱신했습니다",
  "addServer.alreadySaved": "{name:'(으)로} 이미 저장된 서버입니다",
  "addServer.add": "추가",
  "addServer.update": "갱신",
  "addServer.inputLabel": "주소 또는 초대 코드",
  "addServer.inputPlaceholder": "192.168.0.10, example.com:7884 같은 주소나\ndongsi1: 로 시작하는 초대 코드를 붙여 넣으세요",
  "addServer.devSample": "예시 초대 코드 넣기 (개발용)",
  "addServer.byAddress": "주소로 추가",
  "addServer.byAddressHint": "인증서 지문은 처음 접속할 때 확인하고 기억합니다.",
  "addServer.address": "주소",
  "addServer.existingAddress": "이미 {name:'(으)로} 저장된 주소입니다.",
  "addServer.nameOptional": "이름 (선택)",
  "addServer.broadcastInvite": "방송 초대 코드",
  "addServer.broadcastInviteHint": "추가하면 이 방송이 있는 서버가 목록에 들어갑니다",
  "addServer.serverInvite": "서버 초대 코드",
  "addServer.serverInviteHint": "추가하면 이 서버가 목록에 들어갑니다",
  "addServer.name": "이름",
  "addServer.noName": "(없음)",
  "addServer.addressCandidates": "주소 후보",
  "addServer.fingerprint": "인증서 지문",
  "addServer.password": "비밀번호",
  "addServer.passwordIncluded": "비밀번호 포함",
  "addServer.existingInvite": "이미 저장된 서버 '{name}'의 주소를 갱신합니다.",
  "renameServer.title": "서버 이름 변경",
  "renameServer.newName": "새 이름",
  "renameServer.hint": "내 목록에서만 바뀝니다. 주소:",
  "removeServer.title": "서버 삭제",
  "removeServer.confirm": "'{name}' 서버를 목록에서 삭제할까요?",
  "removeServer.passwordsToo": "이 서버에서 기억한 방송 비밀번호도 함께 지워집니다.",
  "removeServer.remove": "삭제",
  "removeServer.removed": "'{name}' 서버를 삭제했습니다",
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
