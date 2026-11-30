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
  | "hosting.lan"
  | "hosting.direct"
  | "hosting.server"
  | "hosting.lanHint"
  | "hosting.directHint"
  | "hosting.serverHint"
  | "hosting.noServers"
  | "hosting.directShort"
  | "hosting.withPort"
  | "source.title"
  | "source.refresh"
  | "source.empty"
  | "source.minimized"
  | "source.groupMonitor"
  | "source.groupWindow"
  | "source.groupTest"
  | "source.primaryMonitor"
  | "source.monitor"
  | "source.test"
  | "source.window"
  | "source.followLol"
  | "source.followLolWithAudio"
  | "audioMode.systemExceptDiscord"
  | "audioMode.app"
  | "audioMode.testTone"
  | "quality.resolution"
  | "quality.fps"
  | "quality.fpsCapped"
  | "quality.encoderChecking"
  | "quality.encoderMissing"
  | "quality.noEncoder"
  | "quality.output"
  | "quality.outputScaled"
  | "quality.bitrate"
  | "quality.bitrateSlider"
  | "quality.bitrateEmpty"
  | "quality.bitrateValue"
  | "quality.bitrateOkRange"
  | "quality.zoneLow"
  | "quality.zoneOk"
  | "quality.zoneHigh"
  | "quality.zoneLowWarning"
  | "quality.hostedWarning"
  | "quality.hostedWarningNow"
  | "quality.serverWarning"
  | "quality.otherWarning"
  | "quality.audioBoost"
  | "quality.audioBoostHint"
  | "setup.loading"
  | "setup.title"
  | "setup.intro"
  | "setup.settingsLabel"
  | "setup.hosting"
  | "setup.server"
  | "setup.password"
  | "setup.optional"
  | "setup.passwordPlaceholder"
  | "setup.noSource"
  | "setup.devTestStart"
  | "setup.start"
  | "setup.starting"
  | "setup.started"
  | "setup.noTestPattern"
  | "setup.pickSource"
  | "setup.pickServer"
  | "live.ended"
  | "live.title"
  | "live.viewers"
  | "live.locked"
  | "live.copyShare"
  | "live.shareCopied"
  | "live.shareCopiedLocked"
  | "live.shareCopyFailed"
  | "live.stop"
  | "live.stopped"
  | "live.noViewers"
  | "live.noViewersTip"
  | "live.viewerList"
  | "live.preview"
  | "live.portFallback"
  | "live.upnpOpen"
  | "live.doubleNat"
  | "live.qualityTitle"
  | "live.applying"
  | "live.applied"
  | "live.qualityTip"
  | "live.networkLimited"
  | "live.settingsFailed"
  | "live.audioBoostFailed"
  | "live.switchSource"
  | "live.switch"
  | "live.switching"
  | "live.switched"
  | "live.switchAudioApp"
  | "live.switchAudioSystem"
  | "stats.title"
  | "stats.connected"
  | "stats.connecting"
  | "stats.colVideo"
  | "stats.colSend"
  | "stats.colAudio"
  | "stats.videoError"
  | "stats.mode"
  | "stats.none"
  | "stats.error"
  | "stats.level"
  | "stats.capture"
  | "stats.captureWaiting"
  | "stats.output"
  | "stats.encoder"
  | "stats.frames"
  | "stats.framesValue"
  | "stats.encoding"
  | "stats.encodingValue"
  | "stats.latency"
  | "stats.target"
  | "stats.targetLimited"
  | "stats.video"
  | "stats.estimate"
  | "stats.audio"
  | "stats.withRed"
  | "stats.loss"
  | "stats.keyframeRequests"
  | "stats.discordExcluding"
  | "stats.discordNotRunning"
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
  "hosting.withPort": { label: string | number; port: string | number; };
  "quality.fpsCapped": { hz: string | number; fps: string | number; };
  "quality.output": { width: string | number; height: string | number; };
  "quality.outputScaled": { width: string | number; height: string | number; sourceWidth: string | number; sourceHeight: string | number; };
  "quality.bitrateValue": { mbps: string | number; zone: string | number; };
  "quality.bitrateOkRange": { low: string | number; high: string | number; };
  "quality.hostedWarning": { m: string | number; };
  "quality.hostedWarningNow": { m: string | number; viewers: string | number; total: string | number; };
  "quality.serverWarning": { m: string | number; };
  "quality.otherWarning": { m: string | number; };
  "live.ended": { reason: string | number; };
  "live.viewers": { count: string | number; };
  "live.portFallback": { requested: string | number; port: string | number; };
  "live.networkLimited": { target: string | number; max: string | number; };
  "live.settingsFailed": { error: string | number; };
  "live.audioBoostFailed": { error: string | number; };
  "live.switched": { name: string | number; };
  "stats.captureWaiting": { name: string | number; };
  "stats.framesValue": { capture: string | number; encode: string | number; dropped: string | number; };
  "stats.encodingValue": { encode: string | number; convert: string | number; };
  "stats.targetLimited": { target: string | number; };
  "stats.withRed": { kbps: string | number; };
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
  "hosting.lan": "로컬 랜",
  "hosting.direct": "PC 직접 호스팅",
  "hosting.server": "추가한 서버",
  "hosting.lanHint": "이 PC가 서버가 됩니다. 같은 LAN·Tailscale의 친구가 볼 수 있습니다.",
  "hosting.directHint": "UPnP로 공유기 포트를 열어 인터넷에서도 볼 수 있게 합니다.",
  "hosting.serverHint": "전용 서버에서 방송합니다. 여러 명이 동시에 방송할 수 있습니다.",
  "hosting.noServers": "추가한 서버가 없습니다.",
  "hosting.directShort": "직접 호스팅",
  "hosting.withPort": "{label} · 포트 {port}",
  "source.title": "캡처 대상",
  "source.refresh": "새로 고침",
  "source.empty": "캡처할 수 있는 대상이 없습니다.",
  "source.minimized": "최소화됨",
  "source.groupMonitor": "화면",
  "source.groupWindow": "창",
  "source.groupTest": "테스트",
  "source.primaryMonitor": "주 화면",
  "source.monitor": "화면",
  "source.test": "개발용",
  "source.window": "창",
  "source.followLol": "롤 창: 게임이 시작되면 게임 화면으로 넘어가고, 게임이 끝나면 클라이언트로 돌아옵니다.",
  "source.followLolWithAudio": "롤 창: 게임이 시작되면 게임 화면과 소리로 넘어가고, 게임이 끝나면 클라이언트로 돌아옵니다.",
  "audioMode.systemExceptDiscord": "시스템 소리 (Discord 제외)",
  "audioMode.app": "캡처하는 앱의 소리만",
  "audioMode.testTone": "테스트 톤 (A/V 동기 측정)",
  "quality.resolution": "해상도",
  "quality.fps": "주사율",
  "quality.fpsCapped": "이 화면은 {hz}Hz라 {fps}fps를 골라도 {hz}fps까지만 나옵니다.",
  "quality.encoderChecking": "인코더를 확인하는 중…",
  "quality.encoderMissing": "하드웨어 H.264 인코더 없음",
  "quality.noEncoder": "하드웨어 H.264 인코더(NVIDIA·AMD·Intel)를 찾지 못해 방송할 수 없습니다",
  "quality.output": "출력 {width}×{height}",
  "quality.outputScaled": "출력 {width}×{height} (원본 {sourceWidth}×{sourceHeight})",
  "quality.bitrate": "비트레이트",
  "quality.bitrateSlider": "비트레이트 조절 막대",
  "quality.bitrateEmpty": "비어 있음",
  "quality.bitrateValue": "{mbps} Mbps, {zone}",
  "quality.bitrateOkRange": "적당 {low}~{high} Mbps",
  "quality.zoneLow": "부족",
  "quality.zoneOk": "적당",
  "quality.zoneHigh": "충분",
  "quality.zoneLowWarning": "비트레이트가 낮아 움직임이 많은 화면은 뭉개지고 작은 글자는 흐려질 수 있습니다.",
  "quality.hostedWarning": "이 PC가 서버라 업로드가 {m} Mbps × 시청자 수가 됩니다. 회선이 감당하지 못하면 끊길 수 있고, 시청자도 각자 {m} Mbps를 내려받아야 합니다.",
  "quality.hostedWarningNow": "이 PC가 서버라 업로드가 {m} Mbps × 시청자 수(지금 {viewers}명이면 {total} Mbps)가 됩니다. 회선이 감당하지 못하면 끊길 수 있고, 시청자도 각자 {m} Mbps를 내려받아야 합니다.",
  "quality.serverWarning": "시청자마다 {m} Mbps를 계속 내려받아야 합니다. 회선이 느린 시청자는 끊길 수 있고, 서버도 시청자 수만큼 보내야 합니다.",
  "quality.otherWarning": "시청자마다 {m} Mbps를 계속 내려받아야 합니다. 회선이 느리면 끊길 수 있습니다.",
  "quality.audioBoost": "소리 증폭",
  "quality.audioBoostHint": "시청자에게 보내는 소리를 키웁니다. 넘치는 큰 소리는 자동으로 눌러 깨지지 않게 합니다.",
  "setup.loading": "불러오는 중…",
  "setup.title": "방송 시작",
  "setup.intro": "공유할 화면이나 창을 고르고, 어디서 어떻게 보낼지 정합니다.",
  "setup.settingsLabel": "방송 설정",
  "setup.hosting": "호스팅 방식",
  "setup.server": "서버",
  "setup.password": "비밀번호",
  "setup.optional": "(선택)",
  "setup.passwordPlaceholder": "비워 두면 누구나 시청",
  "setup.noSource": "캡처 대상 없음",
  "setup.devTestStart": "개발용: 테스트 패턴으로 바로 시작",
  "setup.start": "방송 시작",
  "setup.starting": "시작하는 중…",
  "setup.started": "방송을 시작했습니다",
  "setup.noTestPattern": "테스트 패턴이 없습니다",
  "setup.pickSource": "캡처할 화면이나 창을 골라 주세요",
  "setup.pickServer": "방송할 서버를 골라 주세요",
  "live.ended": "방송이 끝났습니다: {reason}",
  "live.title": "방송 중",
  "live.viewers": "시청자 {count}명",
  "live.locked": "비밀번호 걸림",
  "live.copyShare": "공유 코드 복사",
  "live.shareCopied": "공유 코드를 복사했습니다",
  "live.shareCopiedLocked": "공유 코드를 복사했습니다 (비밀번호 포함)",
  "live.shareCopyFailed": "공유 코드를 복사하지 못했습니다",
  "live.stop": "방송 끝내기",
  "live.stopped": "방송을 끝냈습니다",
  "live.noViewers": "아직 시청자가 없습니다.",
  "live.noViewersTip": "공유 코드를 복사해 친구에게 보내 보아요.",
  "live.viewerList": "시청자 목록",
  "live.preview": "송출 중인 화면",
  "live.portFallback": "{requested}번 포트를 다른 프로그램(같은 PC의 전용 서버 등)이 쓰고 있어 {port}번으로 열었습니다. 이 방송은 같은 LAN·Tailscale의 자동 감지 목록에 나타나지 않으니 공유 코드로 알려 주세요.",
  "live.upnpOpen": "UPnP 포트 열림: ",
  "live.doubleNat": "외부 IP가 사설 대역입니다(이중 NAT 또는 CGNAT). 인터넷에서는 접속하지 못할 수 있습니다.",
  "live.qualityTitle": "화질 변경",
  "live.applying": "적용하는 중…",
  "live.applied": "적용됨",
  "live.qualityTip": "시청자 화면이 자주 끊긴다면 비트레이트를 조금 내려 보아요. 바꾼 값은 방송을 끊지 않고 바로 적용돼요.",
  "live.networkLimited": "네트워크가 붐벼서 지금은 {target}로 보내고 있습니다(설정 {max}). 회선이 나아지면 자동으로 올립니다.",
  "live.settingsFailed": "방송 설정을 바꾸지 못했습니다: {error}",
  "live.audioBoostFailed": "소리 증폭을 바꾸지 못했습니다: {error}",
  "live.switchSource": "화면 전환",
  "live.switch": "바꾸기",
  "live.switching": "바꾸는 중…",
  "live.switched": "{name:(으)로} 바꿨습니다",
  "live.switchAudioApp": "소리는 이 앱의 소리만 보냅니다.",
  "live.switchAudioSystem": "소리는 시스템 소리(Discord 제외)로 바뀝니다.",
  "stats.title": "상태",
  "stats.connected": "연결됨",
  "stats.connecting": "연결 중",
  "stats.colVideo": "영상",
  "stats.colSend": "송출",
  "stats.colAudio": "소리",
  "stats.videoError": "영상 오류: ",
  "stats.mode": "방식",
  "stats.none": "없음",
  "stats.error": "오류",
  "stats.level": "음량",
  "stats.capture": "캡처",
  "stats.captureWaiting": "{name} · 다음 창을 기다리는 중",
  "stats.output": "출력",
  "stats.encoder": "인코더",
  "stats.frames": "프레임",
  "stats.framesValue": "캡처 {capture} / 인코딩 {encode} fps · 버림 {dropped}",
  "stats.encoding": "인코딩",
  "stats.encodingValue": "평균 {encode} ms · 변환 {convert} ms",
  "stats.latency": "캡처→출력",
  "stats.target": "목표",
  "stats.targetLimited": "{target} · 네트워크에 맞춰 낮춤",
  "stats.video": "비디오",
  "stats.estimate": "추정 대역폭",
  "stats.audio": "오디오",
  "stats.withRed": "{kbps} · RED 포함",
  "stats.loss": "손실",
  "stats.keyframeRequests": "키프레임 요청",
  "stats.discordExcluding": "Discord 소리 빼는 중",
  "stats.discordNotRunning": "Discord가 실행 중이 아님(켜지면 자동으로 뺌)",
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
