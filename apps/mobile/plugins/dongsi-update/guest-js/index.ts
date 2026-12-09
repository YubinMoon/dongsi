// dongsi 모바일 앱 업데이트 플러그인(tauri-plugin-dongsi-update)의 화면 쪽 바인딩.
// 흐름과 설정은 src/lib.rs 문서를 본다. 데스크톱(Android 밖)에서는 모든 함수가 code "unsupported"로 거절한다.

import { Channel, invoke } from '@tauri-apps/api/core'

/** 새 버전 정보(30 팝업, 28 설정). */
export interface UpdateInfo {
  /** 이 앱의 버전. */
  currentVersion: string
  version: string
  /** 바뀐 점(latest.json의 notes). */
  notes: string | null
  /** latest.json의 pub_date(RFC 3339). */
  pubDate: string | null
  /** APK 크기(바이트). latest.json의 안드로이드 항목에 size가 있을 때만. */
  size: number | null
}

/** 내려받는 동안 약 0.1초마다, 그리고 시작과 끝에 온다. */
export interface DownloadProgress {
  /** 지금까지 받은 바이트. */
  downloaded: number
  /** 전체 크기(바이트). 서버가 알려 주지 않으면 null. */
  total: number | null
}

/** 내려받아 서명을 확인한 APK. */
export interface Downloaded {
  version: string
  /** 받은 파일 크기(바이트). */
  size: number
}

/**
 * 거절 코드. 화면은 이 값으로 문장을 고른다.
 * - verify: 35 파일 검증 실패(서명이 맞지 않아 설치하지 않았다)
 * - network·io·manifest·noUpdate: 34 내려받기 실패
 * - cancelled: 내려받기를 취소했다(cancelDownload)
 * - notAllowed: "출처를 알 수 없는 앱 설치"가 허용되지 않았다(32 안내로)
 * - aborted: 시스템 설치 확인 창(33)에서 취소했다
 * - install: 시스템이 설치를 거절했다(다른 서명 키의 APK 등)
 * - notDownloaded: 검증한 파일 없이 install을 불렀다
 * - config: 플러그인 설정(plugins.dongsi-update)이 없거나 잘못됐다
 * - unsupported: Android가 아니다
 * - native: 그 밖의 Android 오류(브라우저 없음 등)
 */
export type UpdateErrorCode =
  | 'unsupported'
  | 'config'
  | 'manifest'
  | 'network'
  | 'noUpdate'
  | 'verify'
  | 'cancelled'
  | 'io'
  | 'notAllowed'
  | 'aborted'
  | 'install'
  | 'notDownloaded'
  | 'native'

/** 명령이 거절할 때의 값. message는 영어 대체 문구(로그용)다. */
export interface UpdateError {
  code: UpdateErrorCode
  message: string
}

export function isUpdateError(error: unknown): error is UpdateError {
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { code?: unknown }).code === 'string' &&
    typeof (error as { message?: unknown }).message === 'string'
  )
}

const PLUGIN = 'plugin:dongsi-update|'

/** latest.json을 받아 지금보다 새 버전(이 기기용 APK가 있는 것)이 있으면 그 정보를, 없으면 null을 돌려준다. */
export async function check(): Promise<UpdateInfo | null> {
  return await invoke<UpdateInfo | null>(PLUGIN + 'check')
}

/**
 * latest.json을 다시 확인하고 새 APK를 내려받아 서명을 확인한다. 진행 중인 내려받기가 있으면 멈추고 새로 시작한다.
 * 끝나면 install()로 설치한다.
 */
export async function download(onProgress?: (progress: DownloadProgress) => void): Promise<Downloaded> {
  const channel = new Channel<DownloadProgress>()
  if (onProgress) channel.onmessage = onProgress
  return await invoke<Downloaded>(PLUGIN + 'download', { onProgress: channel })
}

/** 진행 중인 내려받기를 멈춘다(그 download()는 code "cancelled"로 거절된다). */
export async function cancelDownload(): Promise<void> {
  await invoke(PLUGIN + 'cancel_download')
}

/** 이 앱의 "출처를 알 수 없는 앱 설치"가 허용됐는가. */
export async function canInstall(): Promise<boolean> {
  return await invoke<boolean>(PLUGIN + 'can_install')
}

/** 이 앱의 "출처를 알 수 없는 앱 설치" 설정 화면을 연다. 사용자가 돌아오면 허용됐는지 돌려준다. */
export async function openInstallSettings(): Promise<boolean> {
  return await invoke<boolean>(PLUGIN + 'open_install_settings')
}

/**
 * 마지막으로 내려받아 서명을 확인한 APK를 시스템 설치 창으로 설치한다. 설치되면 앱이 꺼지므로 보통 끝나지 않는다.
 * 설치 창에서 취소하면 code "aborted"로 거절된다.
 */
export async function install(): Promise<void> {
  await invoke(PLUGIN + 'install')
}

/** GitHub 릴리스 페이지(plugins.dongsi-update.releasePage)를 브라우저로 연다. */
export async function openReleasePage(): Promise<void> {
  await invoke(PLUGIN + 'open_release_page')
}
