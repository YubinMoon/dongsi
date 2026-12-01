// 생성 파일: ko.yml·en.yml에서 `npm run i18n`(generate.mjs)이 만든다. 손으로 고치지 말고 yml을 고친 뒤 다시 만든다.
// 최신인지는 `npm test`(i18n.test.ts)와 `npm run check`가 확인한다.

/** 문구 키: ko.yml의 영역과 키를 점으로 이은 것 */
export type MessageKey =
  | "common.close"
  | "common.cancel"
  | "common.save"
  | "common.copy"
  | "common.optional"
  | "common.loading"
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
  | "server.missingDetail"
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
  | "source.monitorNamed"
  | "source.monitorIndex"
  | "source.testPattern"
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
  | "live.capturePaused"
  | "live.capturePausedTip"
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
  | "watch.defaultName"
  | "watch.video"
  | "watch.viewers"
  | "watch.connecting"
  | "watch.connectFailed"
  | "watch.mediaFailed"
  | "watch.mediaFailedDetail"
  | "watch.ended"
  | "watch.endedDescription"
  | "watch.broadcasterFallback"
  | "watch.ownTitle"
  | "watch.ownDetail"
  | "watch.closeWindow"
  | "watch.backToList"
  | "watch.toBroadcast"
  | "watch.retry"
  | "watch.leave"
  | "watch.passwordTitle"
  | "watch.passwordLabel"
  | "watch.passwordRequired"
  | "watch.checking"
  | "watch.confirm"
  | "watch.rememberPassword"
  | "watch.unmute"
  | "watch.unmuteKey"
  | "watch.muteKey"
  | "watch.volume"
  | "watch.stats"
  | "watch.popout"
  | "watch.fullscreen"
  | "watch.statsCopied"
  | "watch.statsCopyFailed"
  | "watch.capturePaused"
  | "watchStats.measuring"
  | "watchStats.summary"
  | "watchStats.detailed"
  | "watchStats.copyDiagnostics"
  | "watchStats.copyDiagnosticsTitle"
  | "watchStats.report"
  | "watchStats.close"
  | "watchStats.loading"
  | "watchStats.sectionVideo"
  | "watchStats.sectionNetwork"
  | "watchStats.sectionAudio"
  | "watchStats.sectionDev"
  | "watchStats.resolution"
  | "watchStats.codec"
  | "watchStats.bitrate"
  | "watchStats.bitrateTrend"
  | "watchStats.rttTrend"
  | "watchStats.latency"
  | "watchStats.latencyHint"
  | "watchStats.latencySub"
  | "watchStats.buffer"
  | "watchStats.bufferValue"
  | "watchStats.recent10s"
  | "watchStats.lossShort"
  | "watchStats.freezeShort"
  | "watchStats.concealShort"
  | "watchStats.recentValue"
  | "watchStats.frames"
  | "watchStats.framesValue"
  | "watchStats.decode"
  | "watchStats.decodeValue"
  | "watchStats.avOffset"
  | "watchStats.jitterBuffer"
  | "watchStats.bufferTarget"
  | "watchStats.expanding"
  | "watchStats.loss"
  | "watchStats.lossValue"
  | "watchStats.recovery"
  | "watchStats.recoveryValue"
  | "watchStats.audioStall"
  | "watchStats.concealCount"
  | "watchStats.discarded"
  | "watchStats.seconds"
  | "watchStats.route"
  | "watchStats.netJitter"
  | "watchStats.netJitterValue"
  | "watchStats.assembly"
  | "watchStats.perFrame"
  | "watchStats.pauses"
  | "watchStats.pausesValue"
  | "watchStats.audioSpeed"
  | "watchStats.audioSpeedValue"
  | "watchStats.framesReceived"
  | "watchStats.audioCodec"
  | "watchStats.targetDelay"
  | "watchStats.streams"
  | "watchStats.healthFreeze"
  | "watchStats.healthAudioGap"
  | "watchStats.healthLoss"
  | "watchStats.healthBuffer"
  | "watchStats.healthDecode"
  | "watchStats.healthRecovery"
  | "watchStats.healthAv"
  | "watchStats.healthOk"
  | "report.button"
  | "report.title"
  | "report.collecting"
  | "report.prepareFailed"
  | "report.descLabel"
  | "report.descPlaceholder"
  | "report.previewSend"
  | "report.previewSave"
  | "report.previewLabel"
  | "report.masked"
  | "report.cannotSendTip"
  | "report.sent"
  | "report.id"
  | "report.idCopied"
  | "report.idCopyFailed"
  | "report.idTip"
  | "report.sendFailed"
  | "report.savedInstead"
  | "report.saved"
  | "report.openFolder"
  | "report.handOverTip"
  | "report.save"
  | "report.saving"
  | "report.send"
  | "report.sending"
  | "report.retry"
  | "report.sendAgain"
  | "report.noEndpoint"
  | "report.offline"
  | "report.offlineTip"
  | "report.rateLimited"
  | "report.laterTip"
  | "report.tooLarge"
  | "report.rejected"
  | "report.unavailable"
  | "update.label"
  | "update.iconTitleInstall"
  | "update.iconTitlePage"
  | "update.downloading"
  | "update.downloadingPercent"
  | "update.iconDownloading"
  | "update.iconDownloadingTitle"
  | "update.restart"
  | "update.iconInstalling"
  | "update.iconInstallingTitle"
  | "update.failed"
  | "update.iconFailedTitle"
  | "update.failedTitle"
  | "update.titleInstall"
  | "update.titlePage"
  | "update.newVersion"
  | "update.downloaded"
  | "update.installing"
  | "update.openPage"
  | "update.openPageTitle"
  | "update.confirmTitle"
  | "update.confirm"
  | "update.restartBreaksBroadcast"
  | "update.restartBreaksWatch"
  | "update.retry"
  | "update.downloadFailed"
  | "update.downloadFailedTip"
  | "update.verifyFailed"
  | "update.installFailed"
  | "update.manualInstallTip"
  | "licenses.title"
  | "licenses.lead"
  | "licenses.fullText"
  | "licenses.loadFailed"
  | "displayName.chars"
  | "displayName.length"
  | "nameSetup.title"
  | "nameSetup.lead"
  | "nameSetup.label"
  | "nameSetup.hint"
  | "nameSetup.submit"
  | "settings.title"
  | "settings.addressCopied"
  | "settings.copyFailed"
  | "settings.nameSaved"
  | "settings.profile"
  | "settings.nameLabel"
  | "settings.nameHint"
  | "settings.previewCaption"
  | "settings.thisApp"
  | "settings.language"
  | "settings.installId"
  | "settings.installIdDesc"
  | "settings.version"
  | "settings.report"
  | "settings.reportDesc"
  | "settings.license"
  | "settings.licenseDesc"
  | "settings.ffmpegLead"
  | "settings.ffmpegSource"
  | "settings.notices"
  | "settings.noticesDesc"
  | "settings.view"
  | "backend.serverNotFound"
  | "backend.broadcasterNotFound"
  | "backend.devOnly"
  | "backend.broadcastingNoDisconnect"
  | "backend.broadcastingNoDisconnectDetail"
  | "backend.broadcastingNoRemove"
  | "backend.broadcastingNoRemoveDetail"
  | "backend.alreadyBroadcasting"
  | "backend.notBroadcasting"
  | "backend.passwordTooLong"
  | "backend.sourceNotFound"
  | "backend.sourceGone"
  | "backend.sourceGoneDetail"
  | "backend.cannotSwitchSource"
  | "backend.noServerChosen"
  | "backend.captureStopped"
  | "backend.connectionLost"
  | "backend.disconnected"
  | "backend.serverRemoved"
  | "backend.broadcastEnded"
  | "backend.badResponse"
  | "backend.noResponse"
  | "backend.serverHungUp"
  | "backend.ownBroadcast"
  | "backend.ownBroadcastDetail"
  | "backend.sdpTooLong"
  | "backend.passwordChanged"
  | "backend.passwordChangedDetail"
  | "backend.embeddedPort"
  | "backend.embeddedServer"
  | "backend.upnpNoLan"
  | "backend.upnpFailed"
  | "backend.upnpFailedDetail"
  | "backend.inviteCreate"
  | "backend.noMainWindow"
  | "backend.windowOpen"
  | "backend.saveFailed"
  | "backend.releasePage"
  | "backend.fingerprintMismatch"
  | "backend.fingerprintMismatchDetail"
  | "backend.nameChars"
  | "backend.nameLength"
  | "backend.reportBusy"
  | "backend.reportCooldown"
  | "backend.reportCooldownDetail"
  | "backend.reportExpired"
  | "backend.reportExpiredDetail"
  | "backend.reportNoFolder"
  | "backend.reportSaveFailed"
  | "backend.reportFileMissing"
  | "backend.reportOpenFolder"
  | "backend.publishStopped"
  | "backend.publishError"
  | "backend.publishDead"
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
  | "backend.ioError"
  | "backend.tlsError"
  | "backend.tlsHandshake"
  | "backend.noCertificate"
  | "backend.noAddress"
  | "backend.resolveFailed"
  | "backend.unresolved"
  | "backend.connectFailed"
  | "backend.connectTimeout"
  | "backend.websocketFailed"
  | "backend.connectAttempt"
  | "backend.connectionClosed"
  | "backend.webrtcError"
  | "backend.upnpDiscover"
  | "backend.upnpExternalIp"
  | "backend.upnpAddPort"
  | "backend.upnpRenew"
  | "backend.addrEmpty"
  | "backend.addrHasScheme"
  | "backend.addrInvalidPort"
  | "backend.addrInvalidHost"
  | "backend.inviteNotInvite"
  | "backend.inviteVersion"
  | "backend.inviteVersionDetail"
  | "backend.inviteMalformed"
  | "backend.inviteMalformedDetail"
  | "backend.inviteTooLong"
  | "backend.inviteNoAddress"
  | "backend.inviteTooManyAddrs"
  | "backend.inviteNameTooLong"
  | "backend.invitePasswordWithoutBroadcaster"
  | "backend.serverNameEmpty"
  | "backend.serverNameTooLong"
  | "backend.passwordEmpty"
  | "backend.fingerprintInvalid"
  | "backend.idInvalid"
  | "backend.mediaCaptureUnsupported"
  | "backend.mediaSourceNotFound"
  | "backend.mediaInvalidSourceId"
  | "backend.mediaCapture"
  | "backend.mediaSourceClosed"
  | "backend.mediaGraphics"
  | "backend.mediaDeviceLost"
  | "backend.mediaDeviceLostDetail"
  | "backend.mediaNoEncoder"
  | "backend.mediaNoGpuConvert"
  | "backend.mediaGpuConvert"
  | "backend.mediaEncoder"
  | "backend.mediaAudio"
  | "backend.mediaAudioEncoder"
  | "backend.mediaDisplayAffinity"
  | "backend.mediaThread";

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
  "source.monitorNamed": { index: string | number; name: string | number; };
  "source.monitorIndex": { index: string | number; };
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
  "watch.viewers": { count: string | number; };
  "watch.endedDescription": { who: string | number; };
  "watch.passwordLabel": { name: string | number; };
  "watchStats.latencySub": { rtt: string | number; buffer: string | number; decode: string | number; };
  "watchStats.bufferValue": { video: string | number; audio: string | number; target: string | number; };
  "watchStats.lossShort": { value: string | number; };
  "watchStats.freezeShort": { count: string | number; };
  "watchStats.concealShort": { ms: string | number; };
  "watchStats.recentValue": { value: string | number; };
  "watchStats.framesValue": { dropped: string | number; freezes: string | number; duration: string | number; };
  "watchStats.decodeValue": { ms: string | number; keys: string | number; };
  "watchStats.lossValue": { video: string | number; audio: string | number; };
  "watchStats.recoveryValue": { nack: string | number; rtx: string | number; pli: string | number; };
  "watchStats.concealCount": { count: string | number; };
  "watchStats.discarded": { count: string | number; };
  "watchStats.seconds": { s: string | number; };
  "watchStats.netJitterValue": { video: string | number; audio: string | number; };
  "watchStats.perFrame": { ms: string | number; };
  "watchStats.pausesValue": { count: string | number; duration: string | number; };
  "watchStats.audioSpeedValue": { inserted: string | number; removed: string | number; };
  "report.savedInstead": { message: string | number; };
  "update.label": { version: string | number; };
  "update.iconTitleInstall": { version: string | number; };
  "update.iconTitlePage": { version: string | number; };
  "update.downloadingPercent": { percent: string | number; };
  "update.iconDownloading": { progress: string | number; };
  "update.iconDownloadingTitle": { version: string | number; progress: string | number; };
  "update.iconInstallingTitle": { version: string | number; };
  "update.newVersion": { version: string | number; };
  "update.downloaded": { version: string | number; };
  "backend.passwordTooLong": { max: string | number; };
  "backend.embeddedPort": { port: string | number; error: string | number; };
  "backend.embeddedServer": { cause: string | number; };
  "backend.upnpFailed": { cause: string | number; };
  "backend.upnpFailedDetail": { port: string | number; lan: string | number; };
  "backend.inviteCreate": { cause: string | number; };
  "backend.windowOpen": { cause: string | number; };
  "backend.saveFailed": { cause: string | number; };
  "backend.fingerprintMismatch": { stored: string | number; actual: string | number; };
  "backend.nameLength": { min: string | number; max: string | number; };
  "backend.reportNoFolder": { cause: string | number; };
  "backend.reportSaveFailed": { cause: string | number; };
  "backend.publishError": { error: string | number; };
  "backend.ioError": { error: string | number; };
  "backend.tlsError": { error: string | number; };
  "backend.tlsHandshake": { error: string | number; };
  "backend.resolveFailed": { host: string | number; error: string | number; };
  "backend.unresolved": { addr: string | number; };
  "backend.connectFailed": { addr: string | number; error: string | number; };
  "backend.connectTimeout": { addr: string | number; };
  "backend.websocketFailed": { error: string | number; };
  "backend.connectAttempt": { error: string | number; };
  "backend.webrtcError": { error: string | number; };
  "backend.upnpDiscover": { error: string | number; };
  "backend.upnpExternalIp": { error: string | number; };
  "backend.upnpAddPort": { error: string | number; };
  "backend.upnpRenew": { error: string | number; };
  "backend.addrInvalidPort": { port: string | number; };
  "backend.addrInvalidHost": { addr: string | number; };
  "backend.inviteVersion": { version: string | number; };
  "backend.inviteTooManyAddrs": { max: string | number; };
  "backend.inviteNameTooLong": { max: string | number; };
  "backend.serverNameTooLong": { max: string | number; };
  "backend.mediaSourceNotFound": { detail: string | number; };
  "backend.mediaInvalidSourceId": { detail: string | number; };
  "backend.mediaCapture": { detail: string | number; };
  "backend.mediaGraphics": { detail: string | number; };
  "backend.mediaDeviceLost": { detail: string | number; };
  "backend.mediaNoGpuConvert": { detail: string | number; };
  "backend.mediaGpuConvert": { detail: string | number; };
  "backend.mediaEncoder": { encoder: string | number; detail: string | number; };
  "backend.mediaAudio": { detail: string | number; };
  "backend.mediaAudioEncoder": { detail: string | number; };
  "backend.mediaDisplayAffinity": { detail: string | number; };
  "backend.mediaThread": { detail: string | number; };
}

export const ko: Readonly<Record<MessageKey, string>> = {
  "common.close": "닫기",
  "common.cancel": "취소",
  "common.save": "저장",
  "common.copy": "복사",
  "common.optional": "(선택)",
  "common.loading": "불러오는 중…",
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
  "server.missing": "서버를 찾을 수 없습니다.",
  "server.missingDetail": "목록에서 삭제되었을 수 있습니다.",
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
  "source.monitorNamed": "화면 {index} ({name})",
  "source.monitorIndex": "화면 {index}",
  "source.testPattern": "테스트 패턴",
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
  "live.capturePaused": "방송 중인 창이 최소화되어 시청자 화면이 멈췄습니다.",
  "live.capturePausedTip": "창을 다시 띄워 보아요.",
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
  "watch.defaultName": "방송",
  "watch.video": "방송 영상",
  "watch.viewers": "시청자 {count}명",
  "watch.connecting": "연결하는 중…",
  "watch.connectFailed": "서버에 연결하지 못했습니다.",
  "watch.mediaFailed": "미디어 연결에 실패했습니다.",
  "watch.mediaFailedDetail": "방화벽에서 UDP가 막혀 있는지 확인해 주세요.",
  "watch.ended": "방송이 끝났습니다.",
  "watch.endedDescription": "{who:이/가} 다시 방송을 시작하면 자동으로 다시 연결합니다.",
  "watch.broadcasterFallback": "방송자",
  "watch.ownTitle": "내 방송은 이 PC에서 시청할 수 없습니다.",
  "watch.ownDetail": "방송 소리가 이 PC에서 다시 재생되면 그 소리가 방송에 또 들어가 에코가 겹칩니다. 송출 중인 화면은 방송 화면에서 미리 볼 수 있습니다.",
  "watch.closeWindow": "창 닫기",
  "watch.backToList": "목록으로",
  "watch.toBroadcast": "방송 화면으로",
  "watch.retry": "다시 시도",
  "watch.leave": "나가기",
  "watch.passwordTitle": "비밀번호가 걸린 방송",
  "watch.passwordLabel": "'{name}' 방송의 비밀번호",
  "watch.passwordRequired": "비밀번호를 입력해 주세요",
  "watch.checking": "확인 중",
  "watch.confirm": "확인",
  "watch.rememberPassword": "이 서버에서 비밀번호 기억하기",
  "watch.unmute": "소리 켜기",
  "watch.unmuteKey": "소리 켜기 (M)",
  "watch.muteKey": "음소거 (M)",
  "watch.volume": "음량",
  "watch.stats": "통계",
  "watch.popout": "새 창으로 보기",
  "watch.fullscreen": "전체 화면",
  "watch.statsCopied": "진단 통계를 복사했습니다",
  "watch.statsCopyFailed": "통계를 복사하지 못했습니다",
  "watch.capturePaused": "창이 다시 올라오기를 기다리고 있습니다.",
  "watchStats.measuring": "측정 중",
  "watchStats.summary": "요약",
  "watchStats.detailed": "상세",
  "watchStats.copyDiagnostics": "진단 통계 복사",
  "watchStats.copyDiagnosticsTitle": "AI 진단용 텍스트 복사",
  "watchStats.report": "문제 알리기",
  "watchStats.close": "통계 닫기",
  "watchStats.loading": "통계를 불러오는 중…",
  "watchStats.sectionVideo": "영상",
  "watchStats.sectionNetwork": "네트워크 · 지연",
  "watchStats.sectionAudio": "소리",
  "watchStats.sectionDev": "개발용",
  "watchStats.resolution": "해상도",
  "watchStats.codec": "코덱",
  "watchStats.bitrate": "비트레이트",
  "watchStats.bitrateTrend": "비디오 비트레이트 추이",
  "watchStats.rttTrend": "RTT 추이",
  "watchStats.latency": "시청 쪽 지연",
  "watchStats.latencyHint": "서버에서 화면에 나오기까지. 방송자 쪽 캡처·인코딩과 서버까지의 전송은 빠진다.",
  "watchStats.latencySub": "RTT/2 {rtt} · 버퍼 {buffer} · 디코딩 {decode}",
  "watchStats.buffer": "버퍼",
  "watchStats.bufferValue": "{video}/{audio} · 목표 {target} ms",
  "watchStats.recent10s": "최근 10초",
  "watchStats.lossShort": "손실 {value}",
  "watchStats.freezeShort": "멈춤 {count}",
  "watchStats.concealShort": "은닉 {ms}ms",
  "watchStats.recentValue": "최근 {value}",
  "watchStats.frames": "프레임",
  "watchStats.framesValue": "버림 {dropped} · 멈춤 {freezes}회 {duration}",
  "watchStats.decode": "디코딩",
  "watchStats.decodeValue": "{ms} ms/프레임 · 키 {keys}",
  "watchStats.avOffset": "A/V 차이",
  "watchStats.jitterBuffer": "지터 버퍼",
  "watchStats.bufferTarget": "버퍼 목표",
  "watchStats.expanding": "확장 중",
  "watchStats.loss": "손실",
  "watchStats.lossValue": "영상 {video} · 소리 {audio}",
  "watchStats.recovery": "복구",
  "watchStats.recoveryValue": "NACK {nack} · 재전송 {rtx} · PLI {pli}",
  "watchStats.audioStall": "소리 끊김",
  "watchStats.concealCount": "은닉 {count}회",
  "watchStats.discarded": "버림 {count}",
  "watchStats.seconds": "{s}초",
  "watchStats.route": "연결 경로",
  "watchStats.netJitter": "망 지터",
  "watchStats.netJitterValue": "영상 {video} / 소리 {audio} ms",
  "watchStats.assembly": "조립",
  "watchStats.perFrame": "{ms} ms/프레임",
  "watchStats.pauses": "일시정지",
  "watchStats.pausesValue": "{count}회 {duration}",
  "watchStats.audioSpeed": "소리 속도",
  "watchStats.audioSpeedValue": "늘림 {inserted} · 줄임 {removed}",
  "watchStats.framesReceived": "수신 프레임",
  "watchStats.audioCodec": "오디오 코덱",
  "watchStats.targetDelay": "목표 지연",
  "watchStats.streams": "스트림",
  "watchStats.healthFreeze": "화면 멈춤",
  "watchStats.healthAudioGap": "소리 끊김",
  "watchStats.healthLoss": "패킷 손실",
  "watchStats.healthBuffer": "버퍼 확장 중",
  "watchStats.healthDecode": "디코딩 부담",
  "watchStats.healthRecovery": "패킷 복구 중",
  "watchStats.healthAv": "A/V 어긋남",
  "watchStats.healthOk": "정상",
  "report.button": "문제 알리기",
  "report.title": "문제 알리기",
  "report.collecting": "진단 내용을 모으는 중…",
  "report.prepareFailed": "진단 내용을 만들지 못했습니다.",
  "report.descLabel": "무슨 일이 있었나요?",
  "report.descPlaceholder": "예: 시청하다가 화면이 멈추고 소리만 나왔어요.",
  "report.previewSend": "설명과 아래 진단 내용이 함께 전송됩니다.",
  "report.previewSave": "설명과 아래 진단 내용을 파일로 저장합니다.",
  "report.previewLabel": "보낼 진단 내용",
  "report.masked": "IP·서버 주소·창 제목·다른 사람 닉네임·사용자 폴더는 가렸습니다.",
  "report.cannotSendTip": "이 빌드는 제보를 바로 보낼 수 없어요. 파일로 저장해 개발자에게 직접 전해 보아요.",
  "report.sent": "제보했습니다.",
  "report.id": "제보 번호",
  "report.idCopied": "제보 번호를 복사했습니다",
  "report.idCopyFailed": "제보 번호를 복사하지 못했습니다",
  "report.idTip": "개발자에게 이야기할 때 이 번호를 함께 알려 보아요.",
  "report.sendFailed": "제보를 보내지 못했습니다.",
  "report.savedInstead": "{message} 진단 파일을 대신 저장했습니다.",
  "report.saved": "진단 파일을 저장했습니다.",
  "report.openFolder": "폴더 열기",
  "report.handOverTip": "저장한 파일을 개발자에게 직접 전해 보아요.",
  "report.save": "파일로 저장",
  "report.saving": "저장하는 중…",
  "report.send": "보내기",
  "report.sending": "보내는 중…",
  "report.retry": "다시 시도",
  "report.sendAgain": "다시 보내기",
  "report.noEndpoint": "이 빌드에는 제보를 받을 곳이 정해져 있지 않습니다.",
  "report.offline": "제보 서버에 연결하지 못했습니다.",
  "report.offlineTip": "인터넷 연결을 확인하고 다시 보내 보아요.",
  "report.rateLimited": "제보가 잠시 많이 몰려 받지 못했습니다.",
  "report.laterTip": "잠시 뒤 다시 보내 보아요.",
  "report.tooLarge": "진단 내용이 너무 커서 보내지 못했습니다.",
  "report.rejected": "제보 서버가 이 제보를 받지 않았습니다.",
  "report.unavailable": "제보 서버가 지금 제보를 받지 못합니다.",
  "update.label": "업데이트 {version}",
  "update.iconTitleInstall": "업데이트 {version}: 설치하고 앱을 다시 시작합니다",
  "update.iconTitlePage": "업데이트 {version}: 릴리스 페이지를 엽니다",
  "update.downloading": "내려받는 중",
  "update.downloadingPercent": "내려받는 중 {percent}%",
  "update.iconDownloading": "업데이트 {progress}",
  "update.iconDownloadingTitle": "업데이트 {version} {progress}",
  "update.restart": "설치하고 다시 시작",
  "update.iconInstalling": "업데이트 설치하는 중",
  "update.iconInstallingTitle": "업데이트 {version} 설치하는 중",
  "update.failed": "업데이트 실패",
  "update.iconFailedTitle": "업데이트 실패: 눌러서 이유를 봅니다",
  "update.failedTitle": "눌러서 이유를 봅니다",
  "update.titleInstall": "새 버전을 설치하고 앱을 다시 시작합니다",
  "update.titlePage": "새 버전의 릴리스 페이지를 엽니다",
  "update.newVersion": "새 버전 {version}",
  "update.downloaded": "새 버전 {version}을 내려받았습니다",
  "update.installing": "설치하는 중",
  "update.openPage": "릴리스 페이지 열기",
  "update.openPageTitle": "릴리스 페이지에서 새 버전을 확인합니다",
  "update.confirmTitle": "업데이트하고 다시 시작",
  "update.confirm": "업데이트",
  "update.restartBreaksBroadcast": "앱이 다시 시작되어 방송이 끊깁니다.",
  "update.restartBreaksWatch": "앱이 다시 시작되어 시청이 끊깁니다.",
  "update.retry": "다시 시도",
  "update.downloadFailed": "새 버전을 내려받지 못했습니다.",
  "update.downloadFailedTip": "인터넷 연결을 확인하고 다시 시도해 보아요.",
  "update.verifyFailed": "내려받은 파일의 서명이 맞지 않아 설치하지 않았습니다.",
  "update.installFailed": "설치 프로그램을 실행하지 못했습니다.",
  "update.manualInstallTip": "릴리스 페이지에서 설치 파일을 직접 받아 보아요.",
  "licenses.title": "제3자 고지",
  "licenses.lead": "dongsi가 사용하는 FFmpeg, 글꼴, 라이브러리의 라이선스 고지입니다. 같은 내용이 포터블 폴더의 THIRD_PARTY_NOTICES.md에도 있습니다.",
  "licenses.fullText": "제3자 고지 전문",
  "licenses.loadFailed": "제3자 고지를 불러오지 못했습니다.",
  "displayName.chars": "한글·영어·숫자·공백·하이픈(-)·언더바(_)만 쓸 수 있습니다.",
  "displayName.length": "이름은 2자 이상 9자 이하로 적어야 합니다.",
  "nameSetup.title": "닉네임을 정해주세요",
  "nameSetup.lead": "방송 목록과 시청자 목록에서 다른 사람에게 보이는 이름입니다. 나중에 설정에서 바꿀 수 있습니다.",
  "nameSetup.label": "닉네임",
  "nameSetup.hint": "2~9자, 한글·영어·숫자·공백·하이픈(-)·언더바(_)",
  "nameSetup.submit": "확인",
  "settings.title": "설정",
  "settings.addressCopied": "주소를 복사했습니다",
  "settings.copyFailed": "복사하지 못했습니다",
  "settings.nameSaved": "닉네임을 저장했습니다",
  "settings.profile": "프로필",
  "settings.nameLabel": "닉네임",
  "settings.nameHint": "방송 목록에서 다른 사람에게 보이는 이름입니다. 2~9자, 한글·영어·숫자·공백·하이픈(-)·언더바(_)",
  "settings.previewCaption": "다른 사람에게는 이렇게 보입니다",
  "settings.thisApp": "이 앱",
  "settings.language": "언어",
  "settings.installId": "설치 ID",
  "settings.installIdDesc": "이 PC의 앱을 구분하는 ID입니다. 방송 초대 코드에 들어가서, 어느 방송자의 비밀번호인지 구분하는 데 쓰입니다.",
  "settings.version": "버전",
  "settings.report": "문제 알리기",
  "settings.reportDesc": "앱이 이상하게 동작하면 진단 내용과 함께 개발자에게 알릴 수 있습니다. 보내기 전에 보낼 내용을 모두 보여 줍니다.",
  "settings.license": "라이선스",
  "settings.licenseDesc": "dongsi는 MIT 라이선스로 공개된 프로그램입니다. 저장소의 LICENSE 파일에 전문이 있습니다.",
  "settings.ffmpegLead": "이 프로그램은 LGPL 2.1 이상으로 배포되는 FFmpeg를 사용합니다.",
  "settings.ffmpegSource": "FFmpeg 소스 묶음은 아래 주소의 릴리스 첨부 파일에서 받을 수 있습니다. 앱 폴더의 FFmpeg DLL은 호환되는 다른 빌드로 바꿀 수 있습니다.",
  "settings.notices": "제3자 고지",
  "settings.noticesDesc": "FFmpeg와 그 안의 라이브러리, 글꼴, 화면·Rust 라이브러리의 라이선스 고지입니다.",
  "settings.view": "보기",
  "backend.serverNotFound": "서버를 찾을 수 없습니다",
  "backend.broadcasterNotFound": "방송자를 찾을 수 없습니다",
  "backend.devOnly": "개발 빌드에서만 쓸 수 있습니다",
  "backend.broadcastingNoDisconnect": "방송 중인 서버는 연결을 끊을 수 없습니다.",
  "backend.broadcastingNoDisconnectDetail": "방송을 먼저 끝내 주세요.",
  "backend.broadcastingNoRemove": "방송 중인 서버는 삭제할 수 없습니다.",
  "backend.broadcastingNoRemoveDetail": "방송을 먼저 끝내 주세요.",
  "backend.alreadyBroadcasting": "이미 방송 중입니다",
  "backend.notBroadcasting": "방송 중이 아닙니다",
  "backend.passwordTooLong": "비밀번호가 너무 깁니다(최대 {max}자)",
  "backend.sourceNotFound": "캡처 대상을 찾을 수 없습니다",
  "backend.sourceGone": "캡처 대상을 찾을 수 없습니다.",
  "backend.sourceGoneDetail": "목록을 새로 고쳐 주세요.",
  "backend.cannotSwitchSource": "이 대상으로는 바꿀 수 없습니다",
  "backend.noServerChosen": "방송할 서버를 골라 주세요",
  "backend.captureStopped": "캡처가 멈췄습니다",
  "backend.connectionLost": "서버와 연결이 끊어졌습니다",
  "backend.disconnected": "연결을 끊었습니다",
  "backend.serverRemoved": "서버를 삭제했습니다",
  "backend.broadcastEnded": "방송을 끝냈습니다",
  "backend.badResponse": "서버 응답이 올바르지 않습니다",
  "backend.noResponse": "서버가 응답하지 않습니다",
  "backend.serverHungUp": "서버가 연결을 끊었습니다",
  "backend.ownBroadcast": "내 방송은 이 PC에서 시청할 수 없습니다.",
  "backend.ownBroadcastDetail": "방송 소리가 이 PC에서 다시 재생되면 그 소리가 방송에 또 들어가 에코가 겹칩니다.",
  "backend.sdpTooLong": "SDP가 너무 깁니다",
  "backend.passwordChanged": "비밀번호가 바뀌었습니다.",
  "backend.passwordChangedDetail": "다시 입력해 주세요.",
  "backend.embeddedPort": "내장 서버를 열지 못했습니다: 포트 {port}을 열지 못했습니다: {error}",
  "backend.embeddedServer": "내장 서버를 열지 못했습니다: {cause}",
  "backend.upnpNoLan": "LAN 주소를 찾지 못했습니다",
  "backend.upnpFailed": "{cause}.",
  "backend.upnpFailedDetail": "공유기에서 TCP·UDP {port} 포트를 이 PC({lan})로 직접 열어 주세요.",
  "backend.inviteCreate": "초대 코드를 만들지 못했습니다: {cause}",
  "backend.noMainWindow": "메인 창이 없습니다",
  "backend.windowOpen": "창을 열지 못했습니다: {cause}",
  "backend.saveFailed": "설정을 저장하지 못했습니다: {cause}",
  "backend.releasePage": "릴리스 페이지를 열지 못했습니다.",
  "backend.fingerprintMismatch": "서버 인증서 지문이 저장된 것과 다릅니다(저장 {stored}…, 받은 값 {actual}…).",
  "backend.fingerprintMismatchDetail": "서버를 다시 설치했다면 목록에서 삭제하고 새 초대 코드로 추가해 주세요.",
  "backend.nameChars": "한글·영어·숫자·공백·하이픈(-)·언더바(_)만 쓸 수 있습니다.",
  "backend.nameLength": "이름은 {min}자 이상 {max}자 이하로 적어야 합니다.",
  "backend.reportBusy": "제보를 보내는 중입니다.",
  "backend.reportCooldown": "방금 제보를 보냈습니다.",
  "backend.reportCooldownDetail": "잠시 뒤 다시 보내 주세요.",
  "backend.reportExpired": "제보 내용이 사라졌습니다.",
  "backend.reportExpiredDetail": "창을 닫고 다시 열어 주세요.",
  "backend.reportNoFolder": "저장할 폴더를 찾지 못했습니다: {cause}",
  "backend.reportSaveFailed": "진단 파일을 저장하지 못했습니다: {cause}",
  "backend.reportFileMissing": "저장한 진단 파일을 찾지 못했습니다.",
  "backend.reportOpenFolder": "폴더를 열지 못했습니다.",
  "backend.publishStopped": "송출을 끝냈습니다",
  "backend.publishError": "연결 오류: {error}",
  "backend.publishDead": "연결이 끊어졌습니다",
  "backend.badRequest": "잘못된 요청입니다",
  "backend.notAllowed": "이 서버에서는 방송할 수 없습니다",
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
  "backend.ioError": "입출력 오류: {error}",
  "backend.tlsError": "TLS 오류: {error}",
  "backend.tlsHandshake": "TLS 오류: TLS 연결에 실패했습니다: {error}",
  "backend.noCertificate": "TLS 오류: 서버 인증서를 받지 못했습니다",
  "backend.noAddress": "주소가 없습니다",
  "backend.resolveFailed": "{host}의 주소를 찾지 못했습니다: {error}",
  "backend.unresolved": "{addr}의 주소가 없습니다",
  "backend.connectFailed": "{addr}에 접속하지 못했습니다: {error}",
  "backend.connectTimeout": "{addr}에 접속하지 못했습니다(시간 초과)",
  "backend.websocketFailed": "WebSocket 연결 실패: {error}",
  "backend.connectAttempt": "접속하지 못했습니다: {error}",
  "backend.connectionClosed": "연결이 닫혔습니다",
  "backend.webrtcError": "WebRTC 오류: {error}",
  "backend.upnpDiscover": "UPnP 공유기를 찾지 못했습니다: {error}",
  "backend.upnpExternalIp": "외부 IP를 확인하지 못했습니다: {error}",
  "backend.upnpAddPort": "포트를 열지 못했습니다: {error}",
  "backend.upnpRenew": "포트 임대를 갱신하지 못했습니다: {error}",
  "backend.addrEmpty": "주소를 입력해 주세요",
  "backend.addrHasScheme": "http:// 같은 접두어는 빼고 주소만 입력해 주세요",
  "backend.addrInvalidPort": "포트가 올바르지 않습니다: {port} (1~65535)",
  "backend.addrInvalidHost": "주소 형식이 올바르지 않습니다: {addr}",
  "backend.inviteNotInvite": "초대 코드가 아닙니다",
  "backend.inviteVersion": "지원하지 않는 초대 코드 버전입니다(v{version}).",
  "backend.inviteVersionDetail": "앱을 업데이트해 주세요",
  "backend.inviteMalformed": "초대 코드가 손상되었습니다.",
  "backend.inviteMalformedDetail": "코드 전체를 다시 복사해 주세요",
  "backend.inviteTooLong": "초대 코드가 너무 깁니다",
  "backend.inviteNoAddress": "초대 코드에 접속 주소가 없습니다",
  "backend.inviteTooManyAddrs": "접속 주소가 너무 많습니다(최대 {max}개)",
  "backend.inviteNameTooLong": "이름이 너무 깁니다(최대 {max}자)",
  "backend.invitePasswordWithoutBroadcaster": "비밀번호는 방송 초대 코드에만 넣을 수 있습니다",
  "backend.serverNameEmpty": "서버 이름을 입력해 주세요",
  "backend.serverNameTooLong": "서버 이름이 너무 깁니다(최대 {max}자)",
  "backend.passwordEmpty": "비밀번호를 입력해 주세요",
  "backend.fingerprintInvalid": "인증서 지문 형식이 올바르지 않습니다",
  "backend.idInvalid": "ID 형식이 올바르지 않습니다",
  "backend.mediaCaptureUnsupported": "이 PC에서는 화면 캡처(Windows.Graphics.Capture)를 쓸 수 없습니다",
  "backend.mediaSourceNotFound": "캡처할 대상을 찾을 수 없습니다: {detail}",
  "backend.mediaInvalidSourceId": "잘못된 캡처 대상 ID입니다: {detail}",
  "backend.mediaCapture": "화면 캡처를 시작하지 못했습니다: {detail}",
  "backend.mediaSourceClosed": "캡처 대상이 닫혔습니다",
  "backend.mediaGraphics": "그래픽 장치(Direct3D 11) 오류: {detail}",
  "backend.mediaDeviceLost": "그래픽 장치가 초기화되어 방송을 멈췄습니다({detail}).",
  "backend.mediaDeviceLostDetail": "방송을 다시 시작해 주세요",
  "backend.mediaNoEncoder": "하드웨어 H.264 인코더(NVIDIA·AMD·Intel)를 찾지 못해 방송할 수 없습니다",
  "backend.mediaNoGpuConvert": "GPU 영상 변환(Direct3D 11 Video Processor)을 쓸 수 없어 방송할 수 없습니다: {detail}",
  "backend.mediaGpuConvert": "GPU 영상 변환(Direct3D 11 Video Processor)이 실패해 방송을 멈췄습니다: {detail}",
  "backend.mediaEncoder": "인코더 오류({encoder}): {detail}",
  "backend.mediaAudio": "오디오 캡처 오류: {detail}",
  "backend.mediaAudioEncoder": "오디오 인코더(Opus) 오류: {detail}",
  "backend.mediaDisplayAffinity": "창 캡처 제외 설정에 실패했습니다: {detail}",
  "backend.mediaThread": "내부 스레드를 시작하지 못했습니다: {detail}",
};

export const en: Readonly<Partial<Record<MessageKey, string>>> = {
  "common.close": "Close",
  "common.cancel": "Cancel",
  "common.save": "Save",
  "common.copy": "Copy",
  "common.optional": "(optional)",
  "common.loading": "Loading…",
  "boot.loading": "Loading dongsi",
  "language.switchLabel": "Show in English",
  "language.saveFailed": "Couldn't save the language setting.",
  "shell.serversNav": "Servers",
  "shell.home": "Home",
  "shell.serverMenu": "Menu for server '{name}'",
  "shell.addServer": "Add server",
  "shell.onAir": "Live",
  "shell.startBroadcast": "Start broadcast",
  "shell.settings": "Settings",
  "shell.routeLabel": "Hosting:",
  "errors.versionMismatch": "Can't connect because the server ({server}) and the app ({app}) are different versions.",
  "errors.versionMismatchUnknown": "Can't connect because the server and the app are different versions.",
  "errors.updateAppTip": "Try updating the app.",
  "errors.updateServerTip": "Try asking whoever runs the server to update it.",
  "errors.connectFailed": "Could not connect",
  "errors.connectFailedWith": "Could not connect ({reason})",
  "errors.socketRefused": "connection refused",
  "errors.socketTimeout": "timed out",
  "errors.socketUnreachable": "address unreachable",
  "format.justNow": "Just now",
  "format.minutes": "{m} min",
  "format.hours": "{h} h",
  "format.hoursMinutes": "{h} h {m} min",
  "format.addrMore": "{first} + {more} more",
  "format.viaLocal": "This PC",
  "tile.versionMismatch": "Version differs",
  "tile.locked": "Password required",
  "tile.viewers": "{count}",
  "tile.viewersWatching": "Viewers: {count}",
  "tile.mine": "My broadcast",
  "tile.passwordSaved": "Password saved",
  "home.loadFailed": "Could not read the server list. {error}",
  "home.reload": "Reload",
  "home.firstRunTitle": "No servers added yet",
  "home.firstRunBody": "Enter a server address, or paste an invite code from a friend.",
  "home.firstRunAdd": "Add server",
  "home.firstRunBroadcast": "Broadcast from my PC without a server",
  "home.onAirTitle": "Live now",
  "home.onAirSub": "Broadcasts on your servers and the same network (LAN, Tailscale)",
  "home.refresh": "Refresh",
  "home.searching": "Searching…",
  "home.emptyPlaceholder": "Broadcasts on your servers or the same LAN or Tailscale appear here as soon as they start.",
  "tabs.connectingTooltip": "Connecting…",
  "tabs.fingerprintTooltip": "The certificate fingerprint differs. Click to check.",
  "tabs.closedTooltip": "Lost connection to the server.",
  "tabs.closedTooltipReason": "Lost connection to the server: {reason}",
  "tabs.pausedTooltip": "Disconnected. You can reconnect from the menu.",
  "tabs.statusConnecting": "Connecting",
  "tabs.statusFingerprint": "Certificate fingerprint differs",
  "tabs.statusVersion": "Version differs",
  "tabs.statusFailed": "Connection failed",
  "tabs.statusClosed": "Connection lost",
  "tabs.statusOffline": "Not connected",
  "tabs.statusPaused": "Disconnected",
  "tabs.statusIdle": "Not connected yet",
  "tabs.menuDisconnect": "Disconnect",
  "tabs.menuReconnect": "Reconnect",
  "tabs.menuRename": "Rename",
  "tabs.menuRemove": "Remove",
  "server.missing": "Server not found.",
  "server.missingDetail": "It may have been removed from the list.",
  "server.goHome": "Go home",
  "server.fpDifferent": "Fingerprint differs",
  "server.fpVerified": "Fingerprint verified",
  "server.fpNotYet": "Never connected",
  "server.publishHere": "Broadcast on this server",
  "server.liveTitle": "Live now",
  "server.broadcastCount": "{count}",
  "server.connecting": "Connecting to the server…",
  "server.emptyTitle": "No one is broadcasting right now.",
  "server.emptyDescription": "Broadcasts appear here as soon as someone starts one.",
  "server.fpMismatchTitle": "The certificate fingerprint differs",
  "server.fpMismatchDescription": "The server may have changed, or this may be a different server. The app won't connect until you check.",
  "server.fpStored": "Saved",
  "server.fpActual": "Received",
  "server.reconnect": "Reconnect",
  "server.closed": "Lost connection to the server.",
  "server.connectFailed": "Could not connect to the server.",
  "server.paused": "Disconnected.",
  "server.pausedDetail": "The app won't connect automatically until you restart it.",
  "addServer.title": "Add server",
  "addServer.added": "Added server '{name}'",
  "addServer.updated": "Updated server '{name}'",
  "addServer.alreadySaved": "This server is already saved as '{name}'",
  "addServer.add": "Add",
  "addServer.update": "Update",
  "addServer.inputLabel": "Address or invite code",
  "addServer.inputPlaceholder": "Paste an address such as 192.168.0.10 or example.com:7884,\nor an invite code starting with dongsi1:",
  "addServer.devSample": "Insert sample invite code (dev)",
  "addServer.byAddress": "Add by address",
  "addServer.byAddressHint": "The certificate fingerprint is checked and remembered on the first connection.",
  "addServer.address": "Address",
  "addServer.existingAddress": "This address is already saved as '{name}'.",
  "addServer.nameOptional": "Name (optional)",
  "addServer.broadcastInvite": "Broadcast invite code",
  "addServer.broadcastInviteHint": "Adding it puts this broadcast's server in your list",
  "addServer.serverInvite": "Server invite code",
  "addServer.serverInviteHint": "Adding it puts this server in your list",
  "addServer.name": "Name",
  "addServer.noName": "(none)",
  "addServer.addressCandidates": "Addresses",
  "addServer.fingerprint": "Fingerprint",
  "addServer.password": "Password",
  "addServer.passwordIncluded": "Password included",
  "addServer.existingInvite": "Updates the addresses of the saved server '{name}'.",
  "renameServer.title": "Rename server",
  "renameServer.newName": "New name",
  "renameServer.hint": "Changes only your list. Address:",
  "removeServer.title": "Remove server",
  "removeServer.confirm": "Remove server '{name}' from the list?",
  "removeServer.passwordsToo": "Broadcast passwords saved for this server are removed too.",
  "removeServer.remove": "Remove",
  "removeServer.removed": "Removed server '{name}'",
  "hosting.lan": "LAN",
  "hosting.direct": "Direct hosting",
  "hosting.server": "Added server",
  "hosting.lanHint": "This PC becomes the server. Friends on the same LAN or Tailscale can watch.",
  "hosting.directHint": "Opens a router port with UPnP so people can also watch over the internet.",
  "hosting.serverHint": "Broadcast on a dedicated server. Several people can broadcast at once.",
  "hosting.noServers": "No servers added.",
  "hosting.directShort": "Direct",
  "hosting.withPort": "{label} · port {port}",
  "source.title": "Capture target",
  "source.refresh": "Refresh",
  "source.empty": "Nothing to capture.",
  "source.minimized": "Minimized",
  "source.groupMonitor": "Displays",
  "source.groupWindow": "Windows",
  "source.groupTest": "Test",
  "source.primaryMonitor": "Main display",
  "source.monitor": "Display",
  "source.test": "Dev",
  "source.window": "Window",
  "source.monitorNamed": "Display {index} ({name})",
  "source.monitorIndex": "Display {index}",
  "source.testPattern": "Test pattern",
  "source.followLol": "League of Legends window: switches to the game screen when a game starts and back to the client when it ends.",
  "source.followLolWithAudio": "League of Legends window: switches to the game screen and sound when a game starts and back to the client when it ends.",
  "audioMode.systemExceptDiscord": "System audio (without Discord)",
  "audioMode.app": "Captured app's audio only",
  "audioMode.testTone": "Test tone (A/V sync check)",
  "quality.resolution": "Resolution",
  "quality.fps": "Frame rate",
  "quality.fpsCapped": "This display runs at {hz} Hz, so you get at most {hz} fps even if you choose {fps} fps.",
  "quality.encoderChecking": "Checking the encoder…",
  "quality.encoderMissing": "No hardware H.264 encoder",
  "quality.noEncoder": "No hardware H.264 encoder (NVIDIA, AMD, Intel) was found, so you cannot broadcast",
  "quality.output": "Output {width}×{height}",
  "quality.outputScaled": "Output {width}×{height} (source {sourceWidth}×{sourceHeight})",
  "quality.bitrate": "Bitrate",
  "quality.bitrateSlider": "Bitrate slider",
  "quality.bitrateEmpty": "Empty",
  "quality.bitrateValue": "{mbps} Mbps, {zone}",
  "quality.bitrateOkRange": "Good {low}–{high} Mbps",
  "quality.zoneLow": "Low",
  "quality.zoneOk": "Good",
  "quality.zoneHigh": "High",
  "quality.zoneLowWarning": "At this low bitrate, fast motion may look blocky and small text may blur.",
  "quality.hostedWarning": "This PC is the server, so it uploads {m} Mbps × the number of viewers. Playback may stutter if your connection can't keep up, and each viewer also has to download {m} Mbps.",
  "quality.hostedWarningNow": "This PC is the server, so it uploads {m} Mbps × the number of viewers ({total} Mbps with viewers: {viewers}). Playback may stutter if your connection can't keep up, and each viewer also has to download {m} Mbps.",
  "quality.serverWarning": "Each viewer has to keep downloading {m} Mbps. Viewers on slow connections may see stuttering, and the server has to send it to every viewer.",
  "quality.otherWarning": "Each viewer has to keep downloading {m} Mbps. Playback may stutter on slow connections.",
  "quality.audioBoost": "Audio boost",
  "quality.audioBoostHint": "Makes the sound sent to viewers louder. Peaks that are too loud are automatically limited to avoid distortion.",
  "setup.loading": "Loading…",
  "setup.title": "Start broadcast",
  "setup.intro": "Pick a screen or window to share, then choose where and how to send it.",
  "setup.settingsLabel": "Broadcast settings",
  "setup.hosting": "Hosting",
  "setup.server": "Server",
  "setup.password": "Password",
  "setup.optional": "(optional)",
  "setup.passwordPlaceholder": "Leave empty to let anyone watch",
  "setup.noSource": "No capture target",
  "setup.devTestStart": "Dev: start with the test pattern",
  "setup.start": "Start broadcast",
  "setup.starting": "Starting…",
  "setup.started": "Broadcast started",
  "setup.noTestPattern": "There is no test pattern",
  "setup.pickSource": "Choose a screen or window to capture",
  "setup.pickServer": "Choose a server to broadcast on",
  "live.ended": "The broadcast ended: {reason}",
  "live.title": "Broadcasting",
  "live.viewers": "Viewers: {count}",
  "live.locked": "Password protected",
  "live.copyShare": "Copy share code",
  "live.shareCopied": "Share code copied",
  "live.shareCopiedLocked": "Share code copied (includes the password)",
  "live.shareCopyFailed": "Could not copy the share code",
  "live.stop": "End broadcast",
  "live.stopped": "Broadcast ended",
  "live.noViewers": "No viewers yet.",
  "live.noViewersTip": "Try copying the share code and sending it to a friend.",
  "live.viewerList": "Viewer list",
  "live.preview": "Screen being sent",
  "live.portFallback": "Another program (such as a dedicated server on this PC) is using port {requested}, so port {port} was opened instead. This broadcast won't appear in automatic detection on your LAN or Tailscale, so tell people with the share code.",
  "live.upnpOpen": "UPnP port open: ",
  "live.doubleNat": "The external IP is in a private range (double NAT or CGNAT). People may not be able to connect over the internet.",
  "live.qualityTitle": "Change quality",
  "live.applying": "Applying…",
  "live.applied": "Applied",
  "live.qualityTip": "If viewers' video often stutters, try lowering the bitrate a bit. Changes apply right away without interrupting the broadcast.",
  "live.networkLimited": "The network is busy, so it's sending at {target} for now (set to {max}). It goes back up automatically when the connection improves.",
  "live.settingsFailed": "Could not change the broadcast settings: {error}",
  "live.audioBoostFailed": "Could not change the audio boost: {error}",
  "live.switchSource": "Switch target",
  "live.switch": "Switch",
  "live.switching": "Switching…",
  "live.switched": "Switched to {name}",
  "live.switchAudioApp": "Only this app's sound is sent.",
  "live.switchAudioSystem": "The sound changes to system audio (without Discord).",
  "live.capturePaused": "The window you're broadcasting is minimized, so viewers see a frozen picture.",
  "live.capturePausedTip": "Try bringing the window back up.",
  "stats.title": "Status",
  "stats.connected": "Connected",
  "stats.connecting": "Connecting",
  "stats.colVideo": "Video",
  "stats.colSend": "Sending",
  "stats.colAudio": "Audio",
  "stats.videoError": "Video error: ",
  "stats.mode": "Mode",
  "stats.none": "None",
  "stats.error": "Error",
  "stats.level": "Level",
  "stats.capture": "Capture",
  "stats.captureWaiting": "{name} · waiting for the next window",
  "stats.output": "Output",
  "stats.encoder": "Encoder",
  "stats.frames": "Frames",
  "stats.framesValue": "Capture {capture} / encode {encode} fps · dropped {dropped}",
  "stats.encoding": "Encoding",
  "stats.encodingValue": "Avg {encode} ms · conv. {convert} ms",
  "stats.latency": "Capture to output",
  "stats.target": "Target",
  "stats.targetLimited": "{target} · lowered for the network",
  "stats.video": "Video",
  "stats.estimate": "Estimated bandwidth",
  "stats.audio": "Audio",
  "stats.withRed": "{kbps} · incl. RED",
  "stats.loss": "Loss",
  "stats.keyframeRequests": "Keyframe requests",
  "stats.discordExcluding": "Removing Discord sound",
  "stats.discordNotRunning": "Discord isn't running (removed automatically once it starts)",
  "watch.defaultName": "Broadcast",
  "watch.video": "Broadcast video",
  "watch.viewers": "Viewers: {count}",
  "watch.connecting": "Connecting…",
  "watch.connectFailed": "Could not connect to the server.",
  "watch.mediaFailed": "The media connection failed.",
  "watch.mediaFailedDetail": "Check whether your firewall blocks UDP.",
  "watch.ended": "The broadcast ended.",
  "watch.endedDescription": "Reconnects automatically when {who} starts broadcasting again.",
  "watch.broadcasterFallback": "the broadcaster",
  "watch.ownTitle": "You can't watch your own broadcast on this PC.",
  "watch.ownDetail": "Its sound would play here and go back into the broadcast, stacking echoes. You can preview what you're sending on the broadcast screen.",
  "watch.closeWindow": "Close window",
  "watch.backToList": "Back to list",
  "watch.toBroadcast": "Go to my broadcast",
  "watch.retry": "Try again",
  "watch.leave": "Leave",
  "watch.passwordTitle": "Password-protected broadcast",
  "watch.passwordLabel": "Password for {name}'s broadcast",
  "watch.passwordRequired": "Enter the password",
  "watch.checking": "Checking",
  "watch.confirm": "OK",
  "watch.rememberPassword": "Remember the password for this server",
  "watch.unmute": "Unmute",
  "watch.unmuteKey": "Unmute (M)",
  "watch.muteKey": "Mute (M)",
  "watch.volume": "Volume",
  "watch.stats": "Stats",
  "watch.popout": "Open in new window",
  "watch.fullscreen": "Full screen",
  "watch.statsCopied": "Diagnostic stats copied",
  "watch.statsCopyFailed": "Could not copy the stats",
  "watch.capturePaused": "Waiting for the window to come back.",
  "watchStats.measuring": "Measuring",
  "watchStats.summary": "Summary",
  "watchStats.detailed": "Details",
  "watchStats.copyDiagnostics": "Copy diagnostic stats",
  "watchStats.copyDiagnosticsTitle": "Copy text for AI diagnosis",
  "watchStats.report": "Report a problem",
  "watchStats.close": "Close stats",
  "watchStats.loading": "Loading stats…",
  "watchStats.sectionVideo": "Video",
  "watchStats.sectionNetwork": "Network · latency",
  "watchStats.sectionAudio": "Audio",
  "watchStats.sectionDev": "Dev",
  "watchStats.resolution": "Resolution",
  "watchStats.codec": "Codec",
  "watchStats.bitrate": "Bitrate",
  "watchStats.bitrateTrend": "Video bitrate trend",
  "watchStats.rttTrend": "RTT trend",
  "watchStats.latency": "Viewer latency",
  "watchStats.latencyHint": "From the server to your screen. Excludes the broadcaster's capture and encoding and the transfer to the server.",
  "watchStats.latencySub": "RTT/2 {rtt} · buffer {buffer} · decode {decode}",
  "watchStats.buffer": "Buffer",
  "watchStats.bufferValue": "{video}/{audio} · target {target} ms",
  "watchStats.recent10s": "Last 10 s",
  "watchStats.lossShort": "loss {value}",
  "watchStats.freezeShort": "freezes {count}",
  "watchStats.concealShort": "concealed {ms}ms",
  "watchStats.recentValue": "recent {value}",
  "watchStats.frames": "Frames",
  "watchStats.framesValue": "Dropped {dropped} · freezes {freezes} ({duration})",
  "watchStats.decode": "Decoding",
  "watchStats.decodeValue": "{ms} ms/frame · keyframes {keys}",
  "watchStats.avOffset": "A/V offset",
  "watchStats.jitterBuffer": "Jitter buffer",
  "watchStats.bufferTarget": "Buffer target",
  "watchStats.expanding": "growing",
  "watchStats.loss": "Loss",
  "watchStats.lossValue": "video {video} · audio {audio}",
  "watchStats.recovery": "Recovery",
  "watchStats.recoveryValue": "NACK {nack} · resent {rtx} · PLI {pli}",
  "watchStats.audioStall": "Dropouts",
  "watchStats.concealCount": "concealed {count}",
  "watchStats.discarded": "dropped {count}",
  "watchStats.seconds": "{s} s",
  "watchStats.route": "Route",
  "watchStats.netJitter": "Network jitter",
  "watchStats.netJitterValue": "video {video} / audio {audio} ms",
  "watchStats.assembly": "Assembly",
  "watchStats.perFrame": "{ms} ms/frame",
  "watchStats.pauses": "Pauses",
  "watchStats.pausesValue": "{count}× {duration}",
  "watchStats.audioSpeed": "Audio speed",
  "watchStats.audioSpeedValue": "stretched {inserted} · shortened {removed}",
  "watchStats.framesReceived": "Frames received",
  "watchStats.audioCodec": "Audio codec",
  "watchStats.targetDelay": "Target delay",
  "watchStats.streams": "Streams",
  "watchStats.healthFreeze": "Video frozen",
  "watchStats.healthAudioGap": "Audio dropouts",
  "watchStats.healthLoss": "Packet loss",
  "watchStats.healthBuffer": "Buffer growing",
  "watchStats.healthDecode": "Heavy decoding",
  "watchStats.healthRecovery": "Recovering packets",
  "watchStats.healthAv": "A/V out of sync",
  "watchStats.healthOk": "Normal",
  "report.button": "Report a problem",
  "report.title": "Report a problem",
  "report.collecting": "Collecting diagnostics…",
  "report.prepareFailed": "Could not create the diagnostics.",
  "report.descLabel": "What happened?",
  "report.descPlaceholder": "Example: while watching, the picture froze and only the sound played.",
  "report.previewSend": "Your description and the diagnostics below are sent together.",
  "report.previewSave": "Your description and the diagnostics below are saved to a file.",
  "report.previewLabel": "Diagnostics to send",
  "report.masked": "IP addresses, server addresses, window titles, other people's nicknames and user folders are hidden.",
  "report.cannotSendTip": "This build can't send reports directly. Try saving it as a file and giving it to the developer.",
  "report.sent": "Report sent.",
  "report.id": "Report ID",
  "report.idCopied": "Report ID copied",
  "report.idCopyFailed": "Could not copy the report ID",
  "report.idTip": "Try including this ID when you talk to the developer.",
  "report.sendFailed": "The report could not be sent.",
  "report.savedInstead": "{message} A diagnostics file was saved instead.",
  "report.saved": "Diagnostics file saved.",
  "report.openFolder": "Open folder",
  "report.handOverTip": "Try giving the saved file to the developer.",
  "report.save": "Save to file",
  "report.saving": "Saving…",
  "report.send": "Send",
  "report.sending": "Sending…",
  "report.retry": "Try again",
  "report.sendAgain": "Send again",
  "report.noEndpoint": "This build has nowhere set to send reports.",
  "report.offline": "Could not connect to the report server.",
  "report.offlineTip": "Try checking your internet connection and sending again.",
  "report.rateLimited": "Too many reports are coming in right now, so yours wasn't accepted.",
  "report.laterTip": "Try sending again in a moment.",
  "report.tooLarge": "The diagnostics are too large to send.",
  "report.rejected": "The report server did not accept this report.",
  "report.unavailable": "The report server can't accept reports right now.",
  "update.label": "Update {version}",
  "update.iconTitleInstall": "Update {version}: installs it and restarts the app",
  "update.iconTitlePage": "Update {version}: opens the release page",
  "update.downloading": "Downloading",
  "update.downloadingPercent": "Downloading {percent}%",
  "update.iconDownloading": "Update: {progress}",
  "update.iconDownloadingTitle": "Update {version}: {progress}",
  "update.restart": "Install and restart",
  "update.iconInstalling": "Installing update",
  "update.iconInstallingTitle": "Installing update {version}",
  "update.failed": "Update failed",
  "update.iconFailedTitle": "Update failed: click to see why",
  "update.failedTitle": "Click to see why",
  "update.titleInstall": "Installs the new version and restarts the app",
  "update.titlePage": "Opens the new version's release page",
  "update.newVersion": "New version {version}",
  "update.downloaded": "Downloaded new version {version}",
  "update.installing": "Installing",
  "update.openPage": "Open release page",
  "update.openPageTitle": "Check the new version on the release page",
  "update.confirmTitle": "Update and restart",
  "update.confirm": "Update",
  "update.restartBreaksBroadcast": "The app will restart and your broadcast will be cut off.",
  "update.restartBreaksWatch": "The app will restart and you will stop watching.",
  "update.retry": "Try again",
  "update.downloadFailed": "Could not download the new version.",
  "update.downloadFailedTip": "Try checking your internet connection and trying again.",
  "update.verifyFailed": "The downloaded file's signature did not match, so it was not installed.",
  "update.installFailed": "Could not run the installer.",
  "update.manualInstallTip": "Try downloading the installer from the release page yourself.",
  "licenses.title": "Third-party notices",
  "licenses.lead": "License notices for FFmpeg, the fonts and the libraries dongsi uses. The same text is in THIRD_PARTY_NOTICES.md in the portable folder.",
  "licenses.fullText": "Full third-party notices",
  "licenses.loadFailed": "Could not load the third-party notices.",
  "displayName.chars": "Only Korean, English letters, numbers, spaces, hyphens (-) and underscores (_) are allowed.",
  "displayName.length": "Names must be 2 to 9 characters long.",
  "nameSetup.title": "Choose a nickname",
  "nameSetup.lead": "Others see this name in the broadcast and viewer lists. You can change it later in Settings.",
  "nameSetup.label": "Nickname",
  "nameSetup.hint": "2–9 characters: Korean, English letters, numbers, spaces, hyphens (-) and underscores (_)",
  "nameSetup.submit": "Continue",
  "settings.title": "Settings",
  "settings.addressCopied": "Address copied",
  "settings.copyFailed": "Could not copy",
  "settings.nameSaved": "Nickname saved",
  "settings.profile": "Profile",
  "settings.nameLabel": "Nickname",
  "settings.nameHint": "Others see this name in the broadcast list. 2–9 characters: Korean, English letters, numbers, spaces, hyphens (-) and underscores (_)",
  "settings.previewCaption": "This is how others see you",
  "settings.thisApp": "This app",
  "settings.language": "Language",
  "settings.installId": "Install ID",
  "settings.installIdDesc": "Identifies the app on this PC. It is included in broadcast invite codes to tell which broadcaster a password belongs to.",
  "settings.version": "Version",
  "settings.report": "Report a problem",
  "settings.reportDesc": "If the app misbehaves, you can tell the developer and include diagnostics. Everything to be sent is shown before sending.",
  "settings.license": "License",
  "settings.licenseDesc": "dongsi is released under the MIT License. The full text is in the LICENSE file in the repository.",
  "settings.ffmpegLead": "This program uses FFmpeg, distributed under the LGPL 2.1 or later.",
  "settings.ffmpegSource": "The FFmpeg source bundle is attached to the release at the address below. You can replace the FFmpeg DLLs in the app folder with another compatible build.",
  "settings.notices": "Third-party notices",
  "settings.noticesDesc": "License notices for FFmpeg and its libraries, the fonts, and the UI and Rust libraries.",
  "settings.view": "View",
  "backend.serverNotFound": "Server not found",
  "backend.broadcasterNotFound": "Broadcaster not found",
  "backend.devOnly": "Only available in development builds",
  "backend.broadcastingNoDisconnect": "You cannot disconnect from the server you are broadcasting on.",
  "backend.broadcastingNoDisconnectDetail": "End the broadcast first.",
  "backend.broadcastingNoRemove": "You cannot remove the server you are broadcasting on.",
  "backend.broadcastingNoRemoveDetail": "End the broadcast first.",
  "backend.alreadyBroadcasting": "Already broadcasting",
  "backend.notBroadcasting": "Not broadcasting",
  "backend.passwordTooLong": "The password is too long (at most {max} characters)",
  "backend.sourceNotFound": "Capture target not found",
  "backend.sourceGone": "Capture target not found.",
  "backend.sourceGoneDetail": "Refresh the list.",
  "backend.cannotSwitchSource": "You cannot switch to this target",
  "backend.noServerChosen": "Choose a server to broadcast on",
  "backend.captureStopped": "Capture stopped",
  "backend.connectionLost": "Lost connection to the server",
  "backend.disconnected": "Disconnected",
  "backend.serverRemoved": "Server removed",
  "backend.broadcastEnded": "Broadcast ended",
  "backend.badResponse": "The server sent an invalid response",
  "backend.noResponse": "The server is not responding",
  "backend.serverHungUp": "The server closed the connection",
  "backend.ownBroadcast": "You can't watch your own broadcast on this PC.",
  "backend.ownBroadcastDetail": "Its sound would play here and go back into the broadcast, stacking echoes.",
  "backend.sdpTooLong": "The SDP is too long",
  "backend.passwordChanged": "The password has changed.",
  "backend.passwordChangedDetail": "Enter it again.",
  "backend.embeddedPort": "Could not open the built-in server: could not open port {port}: {error}",
  "backend.embeddedServer": "Could not open the built-in server: {cause}",
  "backend.upnpNoLan": "Could not find the LAN address",
  "backend.upnpFailed": "{cause}.",
  "backend.upnpFailedDetail": "Open TCP and UDP port {port} on your router to this PC ({lan}).",
  "backend.inviteCreate": "Could not create the invite code: {cause}",
  "backend.noMainWindow": "The main window is missing",
  "backend.windowOpen": "Could not open the window: {cause}",
  "backend.saveFailed": "Could not save the settings: {cause}",
  "backend.releasePage": "Could not open the release page.",
  "backend.fingerprintMismatch": "The server certificate fingerprint differs from the saved one (saved {stored}…, received {actual}…).",
  "backend.fingerprintMismatchDetail": "If the server was reinstalled, remove it from the list and add it again with a new invite code.",
  "backend.nameChars": "Only Korean, English letters, numbers, spaces, hyphens (-) and underscores (_) are allowed.",
  "backend.nameLength": "Names must be {min} to {max} characters long.",
  "backend.reportBusy": "A report is already being sent.",
  "backend.reportCooldown": "A report was just sent.",
  "backend.reportCooldownDetail": "Try again in a moment.",
  "backend.reportExpired": "The report contents are gone.",
  "backend.reportExpiredDetail": "Close the window and open it again.",
  "backend.reportNoFolder": "Could not find a folder to save to: {cause}",
  "backend.reportSaveFailed": "Could not save the diagnostics file: {cause}",
  "backend.reportFileMissing": "Could not find the saved diagnostics file.",
  "backend.reportOpenFolder": "Could not open the folder.",
  "backend.publishStopped": "Stopped sending",
  "backend.publishError": "Connection error: {error}",
  "backend.publishDead": "Connection lost",
  "backend.badRequest": "Bad request",
  "backend.notAllowed": "Broadcasting is not allowed on this server",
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
  "backend.ioError": "I/O error: {error}",
  "backend.tlsError": "TLS error: {error}",
  "backend.tlsHandshake": "TLS error: the TLS connection failed: {error}",
  "backend.noCertificate": "TLS error: no server certificate was received",
  "backend.noAddress": "No address",
  "backend.resolveFailed": "Could not resolve {host}: {error}",
  "backend.unresolved": "{addr} has no address",
  "backend.connectFailed": "Could not connect to {addr}: {error}",
  "backend.connectTimeout": "Could not connect to {addr} (timed out)",
  "backend.websocketFailed": "WebSocket connection failed: {error}",
  "backend.connectAttempt": "Could not connect: {error}",
  "backend.connectionClosed": "The connection was closed",
  "backend.webrtcError": "WebRTC error: {error}",
  "backend.upnpDiscover": "Could not find a UPnP router: {error}",
  "backend.upnpExternalIp": "Could not get the external IP: {error}",
  "backend.upnpAddPort": "Could not open the port: {error}",
  "backend.upnpRenew": "Could not renew the port lease: {error}",
  "backend.addrEmpty": "Enter an address",
  "backend.addrHasScheme": "Enter the address without a prefix such as http://",
  "backend.addrInvalidPort": "Invalid port: {port} (1–65535)",
  "backend.addrInvalidHost": "Invalid address: {addr}",
  "backend.inviteNotInvite": "This is not an invite code",
  "backend.inviteVersion": "Unsupported invite code version (v{version}).",
  "backend.inviteVersionDetail": "Update the app",
  "backend.inviteMalformed": "The invite code is damaged.",
  "backend.inviteMalformedDetail": "Copy the whole code again",
  "backend.inviteTooLong": "The invite code is too long",
  "backend.inviteNoAddress": "The invite code has no address",
  "backend.inviteTooManyAddrs": "Too many addresses (at most {max})",
  "backend.inviteNameTooLong": "The name is too long (at most {max} characters)",
  "backend.invitePasswordWithoutBroadcaster": "Only a broadcast invite code can carry a password",
  "backend.serverNameEmpty": "Enter a server name",
  "backend.serverNameTooLong": "The server name is too long (at most {max} characters)",
  "backend.passwordEmpty": "Enter a password",
  "backend.fingerprintInvalid": "Invalid certificate fingerprint",
  "backend.idInvalid": "Invalid ID",
  "backend.mediaCaptureUnsupported": "Screen capture (Windows.Graphics.Capture) is not available on this PC",
  "backend.mediaSourceNotFound": "Capture target not found: {detail}",
  "backend.mediaInvalidSourceId": "Invalid capture target ID: {detail}",
  "backend.mediaCapture": "Could not start screen capture: {detail}",
  "backend.mediaSourceClosed": "The capture target was closed",
  "backend.mediaGraphics": "Graphics device (Direct3D 11) error: {detail}",
  "backend.mediaDeviceLost": "The graphics device was reset and the broadcast stopped ({detail}).",
  "backend.mediaDeviceLostDetail": "Start the broadcast again",
  "backend.mediaNoEncoder": "No hardware H.264 encoder (NVIDIA, AMD, Intel) was found, so you cannot broadcast",
  "backend.mediaNoGpuConvert": "GPU video conversion (Direct3D 11 Video Processor) is not available, so you cannot broadcast: {detail}",
  "backend.mediaGpuConvert": "GPU video conversion (Direct3D 11 Video Processor) failed and the broadcast stopped: {detail}",
  "backend.mediaEncoder": "Encoder error ({encoder}): {detail}",
  "backend.mediaAudio": "Audio capture error: {detail}",
  "backend.mediaAudioEncoder": "Audio encoder (Opus) error: {detail}",
  "backend.mediaDisplayAffinity": "Could not exclude the window from capture: {detail}",
  "backend.mediaThread": "Could not start an internal thread: {detail}",
};
