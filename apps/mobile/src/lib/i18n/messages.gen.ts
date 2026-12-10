// 생성 파일: ko.yml·en.yml에서 `npm run i18n`(generate.mjs)이 만든다. 손으로 고치지 말고 yml을 고친 뒤 다시 만든다.
// 최신인지는 `npm test`(i18n.test.ts)와 `npm run check`가 확인한다.

/** 문구 키: ko.yml의 영역과 키를 점으로 이은 것 */
export type MessageKey =
  | "common.back"
  | "common.close"
  | "common.cancel"
  | "common.save"
  | "common.confirm"
  | "common.copied"
  | "common.copyFailed"
  | "common.exit"
  | "common.retry"
  | "common.toList"
  | "common.viewers"
  | "common.quality"
  | "boot.loading"
  | "language.saveFailed"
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
  | "displayName.chars"
  | "displayName.length"
  | "displayName.hint"
  | "displayName.placeholder"
  | "displayName.previewLabel"
  | "displayName.watching"
  | "nameSetup.title"
  | "nameSetup.lead"
  | "nameSetup.label"
  | "nameSetup.submit"
  | "home.settings"
  | "home.serverMenu"
  | "home.count"
  | "home.none"
  | "home.connecting"
  | "home.connectingBox"
  | "home.failedBadge"
  | "home.failedTitle"
  | "home.networkTip"
  | "home.lostBadge"
  | "home.lostTitle"
  | "home.reconnect"
  | "home.mismatchBadge"
  | "home.mismatchTitle"
  | "home.mismatchBody"
  | "home.mismatchStored"
  | "home.mismatchActual"
  | "home.mismatchTip"
  | "home.addServer"
  | "home.emptyTitle"
  | "home.emptyBody"
  | "home.emptyTip"
  | "home.lanTitle"
  | "home.lanBody"
  | "home.lanSoon"
  | "home.locked"
  | "home.capturePaused"
  | "serverMenu.connected"
  | "serverMenu.connecting"
  | "serverMenu.failed"
  | "serverMenu.lost"
  | "serverMenu.mismatch"
  | "serverMenu.fingerprintOk"
  | "serverMenu.rename"
  | "serverMenu.remove"
  | "serverMenu.renameTitle"
  | "serverMenu.renameLabel"
  | "serverMenu.renameNote"
  | "serverMenu.removeTitle"
  | "serverMenu.removeBody"
  | "serverMenu.removeNote"
  | "addServer.title"
  | "addServer.methods"
  | "addServer.tabCode"
  | "addServer.tabAddr"
  | "addServer.codePlaceholder"
  | "addServer.clear"
  | "addServer.paste"
  | "addServer.codeTip"
  | "addServer.damaged"
  | "addServer.notInvite"
  | "addServer.damagedTip"
  | "addServer.looksAddrTip"
  | "addServer.notInviteTip"
  | "addServer.broadcastInvite"
  | "addServer.broadcastInviteNote"
  | "addServer.serverInvite"
  | "addServer.serverInviteNote"
  | "addServer.rowName"
  | "addServer.rowAddrs"
  | "addServer.rowAddr"
  | "addServer.rowFingerprint"
  | "addServer.addWatch"
  | "addServer.add"
  | "addServer.addrPlaceholder"
  | "addServer.addrNote"
  | "addServer.nameLabel"
  | "addServer.namePlaceholder"
  | "addServer.addrTip"
  | "addServer.addrScheme"
  | "addServer.addrSchemeTip"
  | "addServer.addrPort"
  | "addServer.addrPortTip"
  | "addServer.addrHost"
  | "addServer.addrHostTip"
  | "addServer.byAddr"
  | "addServer.beforeFirst"
  | "addServer.fingerprintLater"
  | "addServer.next"
  | "addServer.probing"
  | "addServer.probeFailed"
  | "addServer.invalidVersion"
  | "addServer.invalidVersionTip"
  | "fingerprint.title"
  | "fingerprint.firstBadge"
  | "fingerprint.heading"
  | "fingerprint.body"
  | "fingerprint.cardTitle"
  | "fingerprint.gridLabel"
  | "fingerprint.copy"
  | "fingerprint.tip"
  | "fingerprint.confirm"
  | "watch.connecting"
  | "watch.waiting"
  | "watch.tapUnmute"
  | "watch.mutedStart"
  | "watch.mutedTip"
  | "watch.rotateTip"
  | "watch.statusLine"
  | "watch.volume"
  | "watch.mute"
  | "watch.unmute"
  | "watch.muted"
  | "watch.controls"
  | "watch.stats"
  | "watch.fullscreen"
  | "watch.portrait"
  | "watch.fit"
  | "watch.fill"
  | "watch.fitToggle"
  | "watch.barsToggle"
  | "watch.pausedOverlay"
  | "watch.pausedTitle"
  | "watch.pausedTip"
  | "watch.endedTitle"
  | "watch.endedBody"
  | "watch.lostTitle"
  | "watch.lostBody"
  | "watch.lostTip"
  | "watch.mediaFailed"
  | "watch.mediaFailedBody"
  | "watch.mediaFailedTip"
  | "watch.errorTitle"
  | "watch.passwordTitle"
  | "watch.passwordLabel"
  | "watch.passwordWrong"
  | "watch.passwordChanged"
  | "watch.passwordRemember"
  | "watch.passwordTip"
  | "watchStats.title"
  | "watchStats.close"
  | "watchStats.resolution"
  | "watchStats.fps"
  | "watchStats.bitrate"
  | "watchStats.latency"
  | "watchStats.loss"
  | "watchStats.copy"
  | "watchStats.healthOk"
  | "watchStats.healthFreeze"
  | "watchStats.healthLoss"
  | "settings.title"
  | "settings.profile"
  | "settings.nickname"
  | "settings.saved"
  | "settings.thisApp"
  | "settings.language"
  | "settings.licenses"
  | "settings.version"
  | "settings.checkUpdate"
  | "update.promptTitle"
  | "update.promptVersions"
  | "update.promptVersionsSize"
  | "update.promptBody"
  | "update.changes"
  | "update.update"
  | "update.later"
  | "update.laterNote"
  | "update.downloadingTitle"
  | "update.newVersion"
  | "update.size"
  | "update.progress"
  | "update.downloadingNote"
  | "update.downloadingTip"
  | "update.allowTitle"
  | "update.allowSub"
  | "update.allowBody"
  | "update.allowItemLabel"
  | "update.allowItem"
  | "update.allowItemSub"
  | "update.allowTip"
  | "update.allowTipAfter"
  | "update.openSettings"
  | "update.failedTitle"
  | "update.downloadFailed"
  | "update.downloadFailedTip"
  | "update.verifyFailed"
  | "update.installFailed"
  | "update.manualTip"
  | "update.retry"
  | "update.redownload"
  | "update.openReleasePage"
  | "update.latest"
  | "update.checking"
  | "update.checkingButton"
  | "update.checkFailed"
  | "licenses.title"
  | "licenses.lead"
  | "licenses.appLicense"
  | "licenses.font"
  | "licenses.crates"
  | "licenses.cratesLicense"
  | "licenses.npm"
  | "licenses.npmLicense"
  | "licenses.fullText"
  | "backend.serverNotFound"
  | "backend.broadcasterNotFound"
  | "backend.connectionLost"
  | "backend.badResponse"
  | "backend.noResponse"
  | "backend.serverHungUp"
  | "backend.sdpTooLong"
  | "backend.passwordChanged"
  | "backend.passwordChangedDetail"
  | "backend.saveFailed"
  | "backend.unsupported"
  | "backend.fingerprintMismatch"
  | "backend.fingerprintMismatchDetail"
  | "backend.fingerprintInvalid"
  | "backend.nameChars"
  | "backend.nameLength"
  | "backend.badRequest"
  | "backend.notAllowed"
  | "backend.alreadyPublishing"
  | "backend.notFound"
  | "backend.notFoundDetail"
  | "backend.passwordRequired"
  | "backend.wrongPassword"
  | "backend.rateLimited"
  | "backend.rateLimitedDetail"
  | "backend.serverFull"
  | "backend.serverInternal"
  | "backend.serverClosed"
  | "backend.tlsHandshake"
  | "backend.noAddress"
  | "backend.resolveFailed"
  | "backend.unresolved"
  | "backend.connectFailed"
  | "backend.connectTimeout"
  | "backend.websocketFailed"
  | "backend.addrEmpty"
  | "backend.addrHasScheme"
  | "backend.addrInvalidPort"
  | "backend.addrInvalidHost"
  | "backend.inviteNotInvite"
  | "backend.inviteVersion"
  | "backend.inviteVersionDetail"
  | "backend.inviteMalformed"
  | "backend.inviteMalformedDetail"
  | "backend.serverNameEmpty"
  | "backend.serverNameTooLong"
  | "backend.passwordEmpty"
  | "backend.passwordTooLong";

/** 자리 표시가 있는 문구에 넘길 값 */
export interface MessageParams {
  "common.viewers": { count: string | number; };
  "common.quality": { height: string | number; fps: string | number; };
  "errors.versionMismatch": { server: string | number; app: string | number; };
  "errors.connectFailedWith": { reason: string | number; };
  "format.minutes": { m: string | number; };
  "format.hours": { h: string | number; };
  "format.hoursMinutes": { h: string | number; m: string | number; };
  "home.serverMenu": { name: string | number; };
  "home.count": { count: string | number; };
  "serverMenu.removeBody": { name: string | number; };
  "addServer.addrPort": { port: string | number; };
  "watch.statusLine": { rate: string | number; latency: string | number; };
  "watch.endedBody": { name: string | number; };
  "watch.passwordLabel": { name: string | number; };
  "update.promptVersions": { from: string | number; to: string | number; };
  "update.promptVersionsSize": { from: string | number; to: string | number; size: string | number; };
  "update.promptBody": { version: string | number; };
  "update.newVersion": { version: string | number; };
  "update.size": { mb: string | number; };
  "update.progress": { done: string | number; total: string | number; };
  "backend.saveFailed": { error: string | number; };
  "backend.fingerprintMismatch": { stored: string | number; actual: string | number; };
  "backend.nameLength": { min: string | number; max: string | number; };
  "backend.tlsHandshake": { error: string | number; };
  "backend.resolveFailed": { host: string | number; error: string | number; };
  "backend.unresolved": { addr: string | number; };
  "backend.connectFailed": { addr: string | number; error: string | number; };
  "backend.connectTimeout": { addr: string | number; };
  "backend.websocketFailed": { error: string | number; };
  "backend.addrInvalidPort": { port: string | number; };
  "backend.addrInvalidHost": { addr: string | number; };
  "backend.inviteVersion": { version: string | number; };
  "backend.serverNameTooLong": { max: string | number; };
}

export const ko: Readonly<Record<MessageKey, string>> = {
  "common.back": "뒤로",
  "common.close": "닫기",
  "common.cancel": "취소",
  "common.save": "저장",
  "common.confirm": "확인",
  "common.copied": "복사했습니다.",
  "common.copyFailed": "복사하지 못했습니다.",
  "common.exit": "나가기",
  "common.retry": "다시 시도",
  "common.toList": "목록으로",
  "common.viewers": "{count}명",
  "common.quality": "{height}p · {fps}fps",
  "boot.loading": "dongsi 불러오는 중",
  "language.saveFailed": "언어 설정을 저장하지 못했습니다.",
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
  "displayName.chars": "한글·영어·숫자·공백·하이픈(-)·언더바(_)만 쓸 수 있습니다.",
  "displayName.length": "이름은 2자 이상 9자 이하로 적어야 합니다.",
  "displayName.hint": "2~9자, 한글·영어·숫자·공백·하이픈(-)·언더바(_)",
  "displayName.placeholder": "닉네임",
  "displayName.previewLabel": "다른 사람에게는 이렇게 보입니다",
  "displayName.watching": "시청 중",
  "nameSetup.title": "닉네임을 정해주세요",
  "nameSetup.lead": "시청자 목록에서 다른 사람에게 보이는 이름입니다. 나중에 설정에서 바꿀 수 있습니다.",
  "nameSetup.label": "닉네임",
  "nameSetup.submit": "확인",
  "home.settings": "설정",
  "home.serverMenu": "'{name}' 서버 메뉴",
  "home.count": "방송 {count}",
  "home.none": "방송 없음",
  "home.connecting": "연결하는 중…",
  "home.connectingBox": "서버에 연결하는 중…",
  "home.failedBadge": "연결 실패",
  "home.failedTitle": "서버에 연결하지 못했습니다.",
  "home.networkTip": "Wi-Fi나 모바일 데이터가 켜져 있는지 확인해 보아요.",
  "home.lostBadge": "연결 끊어짐",
  "home.lostTitle": "서버와 연결이 끊어졌습니다.",
  "home.reconnect": "다시 연결",
  "home.mismatchBadge": "지문 다름",
  "home.mismatchTitle": "인증서 지문이 다릅니다.",
  "home.mismatchBody": "서버가 바뀌었거나 다른 서버일 수 있습니다. 확인하기 전에는 접속하지 않습니다.",
  "home.mismatchStored": "저장",
  "home.mismatchActual": "실제",
  "home.mismatchTip": "서버를 다시 설치했다면 목록에서 삭제하고 새 초대 코드로 추가해 보아요.",
  "home.addServer": "서버 추가",
  "home.emptyTitle": "아직 추가한 서버가 없습니다",
  "home.emptyBody": "친구에게 받은 초대 코드를 붙여 넣어 서버를 추가하세요.",
  "home.emptyTip": "방송하는 친구에게 초대 코드를 보내 달라고 해 보아요.",
  "home.lanTitle": "같은 Wi-Fi에서 방송 찾기",
  "home.lanBody": "같은 네트워크의 방송을 찾아 줍니다.",
  "home.lanSoon": "준비 중",
  "home.locked": "비밀번호 필요",
  "home.capturePaused": "화면 멈춤",
  "serverMenu.connected": "연결됨",
  "serverMenu.connecting": "연결하는 중",
  "serverMenu.failed": "연결 실패",
  "serverMenu.lost": "연결 끊어짐",
  "serverMenu.mismatch": "지문 다름",
  "serverMenu.fingerprintOk": "지문 확인됨",
  "serverMenu.rename": "이름 변경",
  "serverMenu.remove": "삭제",
  "serverMenu.renameTitle": "서버 이름 변경",
  "serverMenu.renameLabel": "새 이름",
  "serverMenu.renameNote": "내 목록에서만 바뀝니다. 주소:",
  "serverMenu.removeTitle": "서버 삭제",
  "serverMenu.removeBody": "'{name}' 서버를 목록에서 삭제할까요?",
  "serverMenu.removeNote": "이 서버에서 기억한 방송 비밀번호도 함께 지워집니다.",
  "addServer.title": "서버 추가",
  "addServer.methods": "추가 방법",
  "addServer.tabCode": "초대 코드",
  "addServer.tabAddr": "주소",
  "addServer.codePlaceholder": "dongsi1: 로 시작하는 초대 코드를 붙여 넣으세요",
  "addServer.clear": "지우기",
  "addServer.paste": "붙여넣기",
  "addServer.codeTip": "방송하는 친구가 보낸 초대 코드를 길게 눌러 복사해 보아요.",
  "addServer.damaged": "초대 코드가 손상되었습니다.",
  "addServer.notInvite": "초대 코드가 아닙니다.",
  "addServer.damagedTip": "코드 전체를 다시 복사해서 붙여 넣어 보아요.",
  "addServer.looksAddrTip": "주소라면 위의 주소 탭에 적어 보아요.",
  "addServer.notInviteTip": "dongsi1: 로 시작하는 코드인지 확인해 보아요.",
  "addServer.broadcastInvite": "방송 초대 코드",
  "addServer.broadcastInviteNote": "추가하면 서버가 목록에 들어가고 이 방송을 바로 엽니다.",
  "addServer.serverInvite": "서버 초대 코드",
  "addServer.serverInviteNote": "추가하면 이 서버가 목록에 들어갑니다.",
  "addServer.rowName": "이름",
  "addServer.rowAddrs": "주소 후보",
  "addServer.rowAddr": "주소",
  "addServer.rowFingerprint": "인증서 지문",
  "addServer.addWatch": "추가하고 시청",
  "addServer.add": "추가",
  "addServer.addrPlaceholder": "192.168.0.10 또는 example.com:7884",
  "addServer.addrNote": "포트를 적지 않으면 기본 포트 7884를 씁니다.",
  "addServer.nameLabel": "이름 (선택)",
  "addServer.namePlaceholder": "목록에 보일 이름",
  "addServer.addrTip": "서버를 연 친구에게 주소를 물어 보아요.",
  "addServer.addrScheme": "주소에 http:// 같은 접두어가 있습니다.",
  "addServer.addrSchemeTip": "접두어는 빼고 주소만 적어 보아요.",
  "addServer.addrPort": "포트가 올바르지 않습니다: {port}",
  "addServer.addrPortTip": "포트는 1~65535 사이의 숫자로 적어 보아요.",
  "addServer.addrHost": "주소 형식이 올바르지 않습니다.",
  "addServer.addrHostTip": "192.168.0.10 이나 example.com:7884 처럼 적어 보아요.",
  "addServer.byAddr": "주소로 추가",
  "addServer.beforeFirst": "첫 접속 전",
  "addServer.fingerprintLater": "인증서 지문은 처음 접속할 때 확인하고 기억합니다.",
  "addServer.next": "다음",
  "addServer.probing": "서버에 접속하는 중…",
  "addServer.probeFailed": "서버에 접속하지 못했습니다.",
  "addServer.invalidVersion": "지원하지 않는 초대 코드입니다.",
  "addServer.invalidVersionTip": "앱을 업데이트해 보아요.",
  "fingerprint.title": "인증서 지문 확인",
  "fingerprint.firstBadge": "첫 접속",
  "fingerprint.heading": "이 서버에 처음 접속합니다.",
  "fingerprint.body": "서버가 보낸 인증서 지문입니다. 확인하면 이 지문을 기억하고, 다음부터 지문이 다르면 접속하지 않습니다.",
  "fingerprint.cardTitle": "인증서 지문 · SHA-256",
  "fingerprint.gridLabel": "인증서 지문",
  "fingerprint.copy": "지문 복사",
  "fingerprint.tip": "서버를 연 친구가 알려 준 지문과 같은지 비교해 보아요.",
  "fingerprint.confirm": "확인하고 추가",
  "watch.connecting": "연결하는 중…",
  "watch.waiting": "영상을 기다리는 중",
  "watch.tapUnmute": "탭해서 소리 켜기",
  "watch.mutedStart": "소리가 꺼진 채로 시작했습니다.",
  "watch.mutedTip": "영상을 탭해서 소리를 켜 보아요.",
  "watch.rotateTip": "폰을 가로로 돌려 화면 가득 보아요.",
  "watch.statusLine": "{rate} · 지연 {latency}",
  "watch.volume": "음량",
  "watch.mute": "음소거",
  "watch.unmute": "소리 켜기",
  "watch.muted": "음소거",
  "watch.controls": "시청 조작",
  "watch.stats": "통계",
  "watch.fullscreen": "전체 화면",
  "watch.portrait": "세로로",
  "watch.fit": "맞춤",
  "watch.fill": "채우기",
  "watch.fitToggle": "화면 맞춤 바꾸기",
  "watch.barsToggle": "조작 막대 보이기 또는 숨기기",
  "watch.pausedOverlay": "창이 다시 올라오기를 기다리고 있습니다.",
  "watch.pausedTitle": "방송자의 창이 최소화되어 화면이 멈췄습니다.",
  "watch.pausedTip": "Discord에서 창을 다시 띄워 달라고 말해 보아요.",
  "watch.endedTitle": "방송이 끝났습니다.",
  "watch.endedBody": "{name:이/가} 다시 방송을 시작하면 자동으로 다시 연결합니다.",
  "watch.lostTitle": "서버와 연결이 끊어졌습니다.",
  "watch.lostBody": "1분 동안 다시 연결을 시도했지만 연결하지 못했습니다.",
  "watch.lostTip": "Wi-Fi나 모바일 데이터가 켜져 있는지 확인해 보아요.",
  "watch.mediaFailed": "미디어 연결에 실패했습니다.",
  "watch.mediaFailedBody": "이 네트워크에서 UDP가 막혀 있을 수 있습니다.",
  "watch.mediaFailedTip": "Wi-Fi와 모바일 데이터를 바꿔서 다시 시도해 보아요.",
  "watch.errorTitle": "방송을 열지 못했습니다.",
  "watch.passwordTitle": "비밀번호가 걸린 방송",
  "watch.passwordLabel": "'{name}' 방송의 비밀번호",
  "watch.passwordWrong": "비밀번호가 맞지 않습니다",
  "watch.passwordChanged": "비밀번호가 바뀌었습니다. 다시 입력해 주세요.",
  "watch.passwordRemember": "이 서버에서 비밀번호 기억하기",
  "watch.passwordTip": "방송하는 친구에게 비밀번호를 다시 물어 보아요.",
  "watchStats.title": "통계",
  "watchStats.close": "통계 닫기",
  "watchStats.resolution": "해상도",
  "watchStats.fps": "주사율",
  "watchStats.bitrate": "비트레이트",
  "watchStats.latency": "시청 쪽 지연",
  "watchStats.loss": "손실 · 최근 10초",
  "watchStats.copy": "진단 통계 복사",
  "watchStats.healthOk": "정상",
  "watchStats.healthFreeze": "화면 멈춤",
  "watchStats.healthLoss": "패킷 손실",
  "settings.title": "설정",
  "settings.profile": "프로필",
  "settings.nickname": "닉네임",
  "settings.saved": "닉네임을 저장했습니다.",
  "settings.thisApp": "이 앱",
  "settings.language": "언어",
  "settings.licenses": "오픈소스 고지",
  "settings.version": "버전",
  "settings.checkUpdate": "업데이트 확인",
  "update.promptTitle": "업데이트가 있습니다",
  "update.promptVersions": "{from} → {to}",
  "update.promptVersionsSize": "{from} → {to} · {size}",
  "update.promptBody": "새 버전 {version:(으)로} 업데이트할까요? 내려받은 뒤 바로 설치로 이어집니다.",
  "update.changes": "바뀐 점",
  "update.update": "업데이트",
  "update.later": "나중에",
  "update.laterNote": "'나중에'를 누르면 다음 버전이 나올 때까지 묻지 않습니다.",
  "update.downloadingTitle": "내려받는 중",
  "update.newVersion": "새 버전 {version}",
  "update.size": "{mb} MB",
  "update.progress": "{done} / {total} MB",
  "update.downloadingNote": "내려받기가 끝나면 바로 설치로 이어집니다.",
  "update.downloadingTip": "내려받는 동안에는 앱을 닫지 말고 기다려 보아요.",
  "update.allowTitle": "설치 허용이 필요합니다",
  "update.allowSub": "처음 한 번만 하면 됩니다",
  "update.allowBody": "이 앱은 스토어를 거치지 않고 직접 업데이트합니다. 새 버전을 설치하려면 휴대폰 설정에서 이 앱의 설치를 허용해야 합니다.",
  "update.allowItemLabel": "설정에서 켤 항목",
  "update.allowItem": "dongsi 설치 허용",
  "update.allowItemSub": "출처를 알 수 없는 앱 설치 · 기기마다 이름이 조금 다릅니다",
  "update.allowTip": "설정에서 dongsi의 설치를 허용하고 뒤로 돌아와 보아요.",
  "update.allowTipAfter": "내려받기가 바로 시작됩니다.",
  "update.openSettings": "설정 열기",
  "update.failedTitle": "업데이트 실패",
  "update.downloadFailed": "새 버전을 내려받지 못했습니다.",
  "update.downloadFailedTip": "인터넷 연결을 확인하고 다시 시도해 보아요.",
  "update.verifyFailed": "내려받은 파일의 서명이 맞지 않아 설치하지 않았습니다.",
  "update.installFailed": "새 버전을 설치하지 못했습니다.",
  "update.manualTip": "릴리스 페이지에서 설치 파일을 직접 받아 보아요.",
  "update.retry": "다시 시도",
  "update.redownload": "다시 내려받기",
  "update.openReleasePage": "릴리스 페이지 열기",
  "update.latest": "최신 버전입니다",
  "update.checking": "새 버전을 확인하는 중",
  "update.checkingButton": "확인하는 중",
  "update.checkFailed": "새 버전을 확인하지 못했습니다",
  "licenses.title": "오픈소스 고지",
  "licenses.lead": "dongsi가 사용하는 글꼴과 라이브러리의 라이선스 고지입니다.",
  "licenses.appLicense": "MIT 라이선스로 공개된 프로그램입니다.",
  "licenses.font": "글꼴 · OFL-1.1",
  "licenses.crates": "Rust 크레이트",
  "licenses.cratesLicense": "MIT · Apache-2.0 등",
  "licenses.npm": "화면 라이브러리",
  "licenses.npmLicense": "MIT 등",
  "licenses.fullText": "고지 전문",
  "backend.serverNotFound": "서버를 찾을 수 없습니다",
  "backend.broadcasterNotFound": "방송자를 찾을 수 없습니다",
  "backend.connectionLost": "서버와 연결이 끊어졌습니다",
  "backend.badResponse": "서버 응답이 올바르지 않습니다",
  "backend.noResponse": "서버가 응답하지 않습니다",
  "backend.serverHungUp": "서버가 연결을 끊었습니다",
  "backend.sdpTooLong": "SDP가 너무 깁니다",
  "backend.passwordChanged": "비밀번호가 바뀌었습니다.",
  "backend.passwordChangedDetail": "다시 입력해 주세요.",
  "backend.saveFailed": "앱 상태를 저장하지 못했습니다: {error}",
  "backend.unsupported": "이 기기에서는 쓸 수 없습니다",
  "backend.fingerprintMismatch": "서버 인증서 지문이 저장된 것과 다릅니다(저장 {stored}…, 받은 값 {actual}…).",
  "backend.fingerprintMismatchDetail": "서버를 다시 설치했다면 목록에서 삭제하고 새 초대 코드로 추가해 주세요.",
  "backend.fingerprintInvalid": "인증서 지문 형식이 올바르지 않습니다",
  "backend.nameChars": "한글·영어·숫자·공백·하이픈(-)·언더바(_)만 쓸 수 있습니다.",
  "backend.nameLength": "이름은 {min}자 이상 {max}자 이하로 적어야 합니다.",
  "backend.badRequest": "잘못된 요청입니다",
  "backend.notAllowed": "이 서버에서는 할 수 없는 요청입니다",
  "backend.alreadyPublishing": "이미 이 서버에서 방송 중입니다",
  "backend.notFound": "방송을 찾을 수 없습니다.",
  "backend.notFoundDetail": "이미 끝났을 수 있습니다",
  "backend.passwordRequired": "비밀번호가 필요한 방송입니다",
  "backend.wrongPassword": "비밀번호가 맞지 않습니다",
  "backend.rateLimited": "시도가 너무 많습니다.",
  "backend.rateLimitedDetail": "잠시 뒤에 다시 시도해 주세요",
  "backend.serverFull": "서버가 가득 찼습니다",
  "backend.serverInternal": "서버 내부 오류입니다",
  "backend.serverClosed": "서버가 닫혔습니다.",
  "backend.tlsHandshake": "TLS 오류: TLS 연결에 실패했습니다: {error}",
  "backend.noAddress": "주소가 없습니다",
  "backend.resolveFailed": "{host}의 주소를 찾지 못했습니다: {error}",
  "backend.unresolved": "{addr}의 주소가 없습니다",
  "backend.connectFailed": "{addr}에 접속하지 못했습니다: {error}",
  "backend.connectTimeout": "{addr}에 접속하지 못했습니다(시간 초과)",
  "backend.websocketFailed": "WebSocket 연결 실패: {error}",
  "backend.addrEmpty": "주소를 입력해 주세요",
  "backend.addrHasScheme": "http:// 같은 접두어는 빼고 주소만 입력해 주세요",
  "backend.addrInvalidPort": "포트가 올바르지 않습니다: {port} (1~65535)",
  "backend.addrInvalidHost": "주소 형식이 올바르지 않습니다: {addr}",
  "backend.inviteNotInvite": "초대 코드가 아닙니다",
  "backend.inviteVersion": "지원하지 않는 초대 코드 버전입니다(v{version}).",
  "backend.inviteVersionDetail": "앱을 업데이트해 주세요",
  "backend.inviteMalformed": "초대 코드가 손상되었습니다.",
  "backend.inviteMalformedDetail": "코드 전체를 다시 복사해 주세요",
  "backend.serverNameEmpty": "서버 이름을 입력해 주세요",
  "backend.serverNameTooLong": "서버 이름이 너무 깁니다(최대 {max}자)",
  "backend.passwordEmpty": "비밀번호를 입력해 주세요",
  "backend.passwordTooLong": "비밀번호가 너무 깁니다",
};

export const en: Readonly<Partial<Record<MessageKey, string>>> = {
  "common.back": "Back",
  "common.close": "Close",
  "common.cancel": "Cancel",
  "common.save": "Save",
  "common.confirm": "OK",
  "common.copied": "Copied.",
  "common.copyFailed": "Couldn't copy.",
  "common.exit": "Leave",
  "common.retry": "Try again",
  "common.toList": "Back to list",
  "common.viewers": "{count}",
  "common.quality": "{height}p · {fps}fps",
  "boot.loading": "Loading dongsi",
  "language.saveFailed": "Couldn't save the language setting.",
  "errors.versionMismatch": "The server ({server}) and the app ({app}) versions differ, so they can't connect.",
  "errors.versionMismatchUnknown": "The server and app versions differ, so they can't connect.",
  "errors.updateAppTip": "Try updating the app.",
  "errors.updateServerTip": "Try asking whoever runs the server to update it.",
  "errors.connectFailed": "Couldn't connect",
  "errors.connectFailedWith": "Couldn't connect ({reason})",
  "errors.socketRefused": "refused",
  "errors.socketTimeout": "timed out",
  "errors.socketUnreachable": "unreachable",
  "format.justNow": "just now",
  "format.minutes": "{m}m",
  "format.hours": "{h}h",
  "format.hoursMinutes": "{h}h {m}m",
  "displayName.chars": "Only Korean, English letters, numbers, spaces, hyphens (-) and underscores (_) are allowed.",
  "displayName.length": "Names must be 2 to 9 characters long.",
  "displayName.hint": "2–9 characters; Korean, English, numbers, spaces, - and _",
  "displayName.placeholder": "Nickname",
  "displayName.previewLabel": "Others will see you like this",
  "displayName.watching": "Watching",
  "nameSetup.title": "Choose a nickname",
  "nameSetup.lead": "Others see this name in the viewer list. You can change it later in Settings.",
  "nameSetup.label": "Nickname",
  "nameSetup.submit": "Continue",
  "home.settings": "Settings",
  "home.serverMenu": "Menu for server '{name}'",
  "home.count": "{count} live",
  "home.none": "No broadcasts",
  "home.connecting": "Connecting…",
  "home.connectingBox": "Connecting to the server…",
  "home.failedBadge": "Failed",
  "home.failedTitle": "Couldn't connect to the server.",
  "home.networkTip": "Try checking that Wi-Fi or mobile data is on.",
  "home.lostBadge": "Disconnected",
  "home.lostTitle": "Lost connection to the server.",
  "home.reconnect": "Reconnect",
  "home.mismatchBadge": "Fingerprint differs",
  "home.mismatchTitle": "The certificate fingerprint differs.",
  "home.mismatchBody": "The server may have changed or be a different server. The app won't connect until you check.",
  "home.mismatchStored": "Saved",
  "home.mismatchActual": "Actual",
  "home.mismatchTip": "If the server was reinstalled, try removing it and adding it again with a new invite code.",
  "home.addServer": "Add server",
  "home.emptyTitle": "No servers yet",
  "home.emptyBody": "Paste an invite code from a friend to add a server.",
  "home.emptyTip": "Try asking a friend who broadcasts to send you an invite code.",
  "home.lanTitle": "Find broadcasts on the same Wi-Fi",
  "home.lanBody": "Finds broadcasts on your network.",
  "home.lanSoon": "Coming soon",
  "home.locked": "Password required",
  "home.capturePaused": "Paused",
  "serverMenu.connected": "Connected",
  "serverMenu.connecting": "Connecting",
  "serverMenu.failed": "Failed",
  "serverMenu.lost": "Disconnected",
  "serverMenu.mismatch": "Fingerprint differs",
  "serverMenu.fingerprintOk": "Fingerprint verified",
  "serverMenu.rename": "Rename",
  "serverMenu.remove": "Remove",
  "serverMenu.renameTitle": "Rename server",
  "serverMenu.renameLabel": "New name",
  "serverMenu.renameNote": "Only changes your list. Address:",
  "serverMenu.removeTitle": "Remove server",
  "serverMenu.removeBody": "Remove the server '{name}' from the list?",
  "serverMenu.removeNote": "Saved broadcast passwords for this server are removed too.",
  "addServer.title": "Add server",
  "addServer.methods": "How to add",
  "addServer.tabCode": "Invite code",
  "addServer.tabAddr": "Address",
  "addServer.codePlaceholder": "Paste an invite code starting with dongsi1:",
  "addServer.clear": "Clear",
  "addServer.paste": "Paste",
  "addServer.codeTip": "Try long-pressing the invite code your friend sent to copy it.",
  "addServer.damaged": "The invite code is damaged.",
  "addServer.notInvite": "This is not an invite code.",
  "addServer.damagedTip": "Try copying the whole code again and pasting it.",
  "addServer.looksAddrTip": "If it's an address, try the Address tab above.",
  "addServer.notInviteTip": "Try checking that the code starts with dongsi1:",
  "addServer.broadcastInvite": "Broadcast invite",
  "addServer.broadcastInviteNote": "Adding it puts the server in your list and opens this broadcast right away.",
  "addServer.serverInvite": "Server invite",
  "addServer.serverInviteNote": "Adding it puts this server in your list.",
  "addServer.rowName": "Name",
  "addServer.rowAddrs": "Addresses",
  "addServer.rowAddr": "Address",
  "addServer.rowFingerprint": "Fingerprint",
  "addServer.addWatch": "Add and watch",
  "addServer.add": "Add",
  "addServer.addrPlaceholder": "192.168.0.10 or example.com:7884",
  "addServer.addrNote": "Without a port, the default port 7884 is used.",
  "addServer.nameLabel": "Name (optional)",
  "addServer.namePlaceholder": "Name shown in the list",
  "addServer.addrTip": "Try asking the friend who runs the server for its address.",
  "addServer.addrScheme": "The address has a prefix such as http://.",
  "addServer.addrSchemeTip": "Try entering just the address, without the prefix.",
  "addServer.addrPort": "Invalid port: {port}",
  "addServer.addrPortTip": "Try a port number from 1 to 65535.",
  "addServer.addrHost": "Invalid address.",
  "addServer.addrHostTip": "Try something like 192.168.0.10 or example.com:7884.",
  "addServer.byAddr": "Add by address",
  "addServer.beforeFirst": "Before first connection",
  "addServer.fingerprintLater": "The certificate fingerprint is checked and remembered on first connection.",
  "addServer.next": "Next",
  "addServer.probing": "Connecting to the server…",
  "addServer.probeFailed": "Couldn't connect to the server.",
  "addServer.invalidVersion": "This invite code isn't supported.",
  "addServer.invalidVersionTip": "Try updating the app.",
  "fingerprint.title": "Check fingerprint",
  "fingerprint.firstBadge": "First connection",
  "fingerprint.heading": "First time connecting to this server.",
  "fingerprint.body": "This is the certificate fingerprint the server sent. Once you confirm, the app remembers it and won't connect if it ever differs.",
  "fingerprint.cardTitle": "Certificate fingerprint · SHA-256",
  "fingerprint.gridLabel": "Certificate fingerprint",
  "fingerprint.copy": "Copy fingerprint",
  "fingerprint.tip": "Try comparing it with the fingerprint the server owner gave you.",
  "fingerprint.confirm": "Confirm and add",
  "watch.connecting": "Connecting…",
  "watch.waiting": "Waiting for video",
  "watch.tapUnmute": "Tap to unmute",
  "watch.mutedStart": "Started with sound off.",
  "watch.mutedTip": "Try tapping the video to turn on sound.",
  "watch.rotateTip": "Try turning your phone sideways to fill the screen.",
  "watch.statusLine": "{rate} · latency {latency}",
  "watch.volume": "Volume",
  "watch.mute": "Mute",
  "watch.unmute": "Unmute",
  "watch.muted": "Muted",
  "watch.controls": "Watch controls",
  "watch.stats": "Stats",
  "watch.fullscreen": "Full screen",
  "watch.portrait": "Portrait",
  "watch.fit": "Fit",
  "watch.fill": "Fill",
  "watch.fitToggle": "Change fit",
  "watch.barsToggle": "Show or hide controls",
  "watch.pausedOverlay": "Waiting for the window to come back.",
  "watch.pausedTitle": "The broadcaster's window was minimized, so the picture stopped.",
  "watch.pausedTip": "Try asking on Discord to bring the window back up.",
  "watch.endedTitle": "The broadcast ended.",
  "watch.endedBody": "If {name} starts broadcasting again, you'll reconnect automatically.",
  "watch.lostTitle": "Lost connection to the server.",
  "watch.lostBody": "Tried to reconnect for a minute but couldn't.",
  "watch.lostTip": "Try checking that Wi-Fi or mobile data is on.",
  "watch.mediaFailed": "The media connection failed.",
  "watch.mediaFailedBody": "UDP may be blocked on this network.",
  "watch.mediaFailedTip": "Try switching between Wi-Fi and mobile data and trying again.",
  "watch.errorTitle": "Couldn't open the broadcast.",
  "watch.passwordTitle": "Password-protected broadcast",
  "watch.passwordLabel": "Password for '{name}'",
  "watch.passwordWrong": "Wrong password",
  "watch.passwordChanged": "The password has changed. Enter it again.",
  "watch.passwordRemember": "Remember the password on this server",
  "watch.passwordTip": "Try asking the broadcaster for the password again.",
  "watchStats.title": "Stats",
  "watchStats.close": "Close stats",
  "watchStats.resolution": "Resolution",
  "watchStats.fps": "Frame rate",
  "watchStats.bitrate": "Bitrate",
  "watchStats.latency": "Viewer latency",
  "watchStats.loss": "Loss · last 10 s",
  "watchStats.copy": "Copy diagnostics",
  "watchStats.healthOk": "Good",
  "watchStats.healthFreeze": "Frozen",
  "watchStats.healthLoss": "Packet loss",
  "settings.title": "Settings",
  "settings.profile": "Profile",
  "settings.nickname": "Nickname",
  "settings.saved": "Nickname saved.",
  "settings.thisApp": "This app",
  "settings.language": "Language",
  "settings.licenses": "Open source notices",
  "settings.version": "Version",
  "settings.checkUpdate": "Check for updates",
  "update.promptTitle": "Update available",
  "update.promptVersions": "{from} → {to}",
  "update.promptVersionsSize": "{from} → {to} · {size}",
  "update.promptBody": "Update to the new version {version}? Installation starts right after the download.",
  "update.changes": "What's new",
  "update.update": "Update",
  "update.later": "Later",
  "update.laterNote": "If you choose Later, you won't be asked again until the next version.",
  "update.downloadingTitle": "Downloading",
  "update.newVersion": "New version {version}",
  "update.size": "{mb} MB",
  "update.progress": "{done} / {total} MB",
  "update.downloadingNote": "Installation starts as soon as the download finishes.",
  "update.downloadingTip": "Try keeping the app open until the download finishes.",
  "update.allowTitle": "Permission needed to install",
  "update.allowSub": "You only need to do this once",
  "update.allowBody": "This app updates itself without going through a store. To install the new version, allow this app to install apps in your phone's settings.",
  "update.allowItemLabel": "Turn on in Settings",
  "update.allowItem": "Allow installs for dongsi",
  "update.allowItemSub": "Install unknown apps · the name varies by device",
  "update.allowTip": "Try allowing installs for dongsi in Settings and coming back.",
  "update.allowTipAfter": "The download starts right away.",
  "update.openSettings": "Open Settings",
  "update.failedTitle": "Update failed",
  "update.downloadFailed": "Could not download the new version.",
  "update.downloadFailedTip": "Try checking your internet connection and trying again.",
  "update.verifyFailed": "The downloaded file's signature did not match, so it was not installed.",
  "update.installFailed": "Could not install the new version.",
  "update.manualTip": "Try downloading the APK from the release page yourself.",
  "update.retry": "Try again",
  "update.redownload": "Download again",
  "update.openReleasePage": "Open release page",
  "update.latest": "You're up to date",
  "update.checking": "Checking for a new version",
  "update.checkingButton": "Checking",
  "update.checkFailed": "Couldn't check for a new version",
  "licenses.title": "Open source notices",
  "licenses.lead": "License notices for the fonts and libraries dongsi uses.",
  "licenses.appLicense": "Released under the MIT license.",
  "licenses.font": "Font · OFL-1.1",
  "licenses.crates": "Rust crates",
  "licenses.cratesLicense": "MIT · Apache-2.0 and others",
  "licenses.npm": "UI libraries",
  "licenses.npmLicense": "MIT and others",
  "licenses.fullText": "Full notices",
  "backend.serverNotFound": "Server not found",
  "backend.broadcasterNotFound": "Broadcaster not found",
  "backend.connectionLost": "Lost connection to the server",
  "backend.badResponse": "The server sent an invalid response",
  "backend.noResponse": "The server is not responding",
  "backend.serverHungUp": "The server closed the connection",
  "backend.sdpTooLong": "The SDP is too long",
  "backend.passwordChanged": "The password has changed.",
  "backend.passwordChangedDetail": "Enter it again.",
  "backend.saveFailed": "Couldn't save the app state: {error}",
  "backend.unsupported": "Not available on this device",
  "backend.fingerprintMismatch": "The server certificate fingerprint differs from the saved one (saved {stored}…, received {actual}…).",
  "backend.fingerprintMismatchDetail": "If the server was reinstalled, remove it and add it again with a new invite code.",
  "backend.fingerprintInvalid": "Invalid certificate fingerprint",
  "backend.nameChars": "Only Korean, English letters, numbers, spaces, hyphens (-) and underscores (_) are allowed.",
  "backend.nameLength": "Names must be {min} to {max} characters long.",
  "backend.badRequest": "Bad request",
  "backend.notAllowed": "Not allowed on this server",
  "backend.alreadyPublishing": "Already broadcasting on this server",
  "backend.notFound": "Broadcast not found.",
  "backend.notFoundDetail": "It may have ended",
  "backend.passwordRequired": "This broadcast requires a password",
  "backend.wrongPassword": "Wrong password",
  "backend.rateLimited": "Too many attempts.",
  "backend.rateLimitedDetail": "Try again later",
  "backend.serverFull": "The server is full",
  "backend.serverInternal": "Internal server error",
  "backend.serverClosed": "The server shut down.",
  "backend.tlsHandshake": "TLS error: the TLS connection failed: {error}",
  "backend.noAddress": "No address",
  "backend.resolveFailed": "Could not resolve {host}: {error}",
  "backend.unresolved": "{addr} has no address",
  "backend.connectFailed": "Could not connect to {addr}: {error}",
  "backend.connectTimeout": "Could not connect to {addr} (timed out)",
  "backend.websocketFailed": "WebSocket connection failed: {error}",
  "backend.addrEmpty": "Enter an address",
  "backend.addrHasScheme": "Enter the address without a prefix such as http://",
  "backend.addrInvalidPort": "Invalid port: {port} (1–65535)",
  "backend.addrInvalidHost": "Invalid address: {addr}",
  "backend.inviteNotInvite": "This is not an invite code",
  "backend.inviteVersion": "Unsupported invite code version (v{version}).",
  "backend.inviteVersionDetail": "Update the app",
  "backend.inviteMalformed": "The invite code is damaged.",
  "backend.inviteMalformedDetail": "Copy the whole code again",
  "backend.serverNameEmpty": "Enter a server name",
  "backend.serverNameTooLong": "The server name is too long (at most {max} characters)",
  "backend.passwordEmpty": "Enter a password",
  "backend.passwordTooLong": "The password is too long",
};
