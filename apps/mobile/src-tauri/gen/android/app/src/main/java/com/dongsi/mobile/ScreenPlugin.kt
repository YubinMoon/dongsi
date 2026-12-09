package com.dongsi.mobile

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.pm.ActivityInfo
import android.hardware.SensorManager
import android.view.OrientationEventListener
import android.view.WindowManager
import android.webkit.WebView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

/**
 * 화면·창 제어: 화면 꺼짐 막기, 시스템 바 숨기기, 화면 방향, 안전 영역, 클립보드.
 * Rust의 `src/screen.rs`가 등록하고 앱 명령(`screen_*`, `clipboard_*`)이 부른다.
 */
@TauriPlugin
class ScreenPlugin(private val activity: Activity) : Plugin(activity) {
  private var webView: WebView? = null
  private var orientationListener: OrientationEventListener? = null
  private var lastInsets = ""

  override fun load(webView: WebView) {
    this.webView = webView
    // 안전 영역이 바뀌면(회전, 시스템 바 숨김) 화면에 바로 알린다. 기본 처리는 그대로 둔다.
    ViewCompat.setOnApplyWindowInsetsListener(webView) { view, insets ->
      pushInsets(insets)
      ViewCompat.onApplyWindowInsets(view, insets)
    }
  }

  private fun insetsOf(insets: WindowInsetsCompat): JSObject {
    val bars = insets.getInsets(
      WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
    )
    // 화면 키보드가 올라오면 아래 안전 영역을 키보드 높이로 넓힌다(창이 줄지 않으므로 화면이 직접 비운다).
    val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
    val density = activity.resources.displayMetrics.density
    val obj = JSObject()
    obj.put("top", bars.top / density)
    obj.put("right", bars.right / density)
    obj.put("bottom", maxOf(bars.bottom, ime.bottom) / density)
    obj.put("left", bars.left / density)
    return obj
  }

  private fun pushInsets(insets: WindowInsetsCompat) {
    val o = insetsOf(insets)
    val args = "${o.getDouble("top")},${o.getDouble("right")},${o.getDouble("bottom")},${o.getDouble("left")}"
    if (args == lastInsets) return
    lastInsets = args
    webView?.post {
      webView?.evaluateJavascript("window.__dongsiInsets && window.__dongsiInsets($args)", null)
    }
  }

  @Command
  fun getInsets(invoke: Invoke) {
    activity.runOnUiThread {
      val view = webView ?: activity.window.decorView
      val insets = ViewCompat.getRootWindowInsets(view)
      if (insets == null) {
        val zero = JSObject()
        zero.put("top", 0); zero.put("right", 0); zero.put("bottom", 0); zero.put("left", 0)
        invoke.resolve(zero)
      } else {
        invoke.resolve(insetsOf(insets))
      }
    }
  }

  @Command
  fun setKeepScreenOn(invoke: Invoke) {
    val on = invoke.getArgs().optBoolean("on", false)
    activity.runOnUiThread {
      if (on) {
        activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      } else {
        activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      }
      invoke.resolve()
    }
  }

  @Command
  fun setImmersive(invoke: Invoke) {
    val on = invoke.getArgs().optBoolean("on", false)
    activity.runOnUiThread {
      val controller = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
      if (on) {
        controller.systemBarsBehavior =
          WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
      } else {
        controller.show(WindowInsetsCompat.Type.systemBars())
      }
      invoke.resolve()
    }
  }

  /**
   * `portrait`: 세로 고정. `auto`: 시스템 자동 회전 설정을 따른다.
   * `landscape`·`portraitOnce`: 그 방향으로 고정했다가, 폰을 실제로 그 방향으로 들면 `auto`로 푼다
   * (전체 화면 단추로 가로가 된 뒤 폰을 세우면 다시 세로가 되게).
   */
  @Command
  fun setOrientation(invoke: Invoke) {
    val mode = invoke.getArgs().optString("mode", "auto")
    activity.runOnUiThread {
      stopListener()
      when (mode) {
        "portrait" -> activity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        "landscape" -> {
          activity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
          releaseWhen { it in 60..120 || it in 240..300 }
        }
        "portraitOnce" -> {
          activity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
          releaseWhen { it <= 30 || it >= 330 }
        }
        else -> activity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_FULL_USER
      }
      invoke.resolve()
    }
  }

  /** 폰의 실제 각도가 `matches`를 만족하는 것을 본 뒤 고정을 푼다. */
  private fun releaseWhen(matches: (Int) -> Boolean) {
    val listener = object : OrientationEventListener(activity, SensorManager.SENSOR_DELAY_NORMAL) {
      private var away = false
      override fun onOrientationChanged(angle: Int) {
        if (angle == ORIENTATION_UNKNOWN) return
        if (!matches(angle)) {
          away = true
          return
        }
        // 고정한 방향과 이미 같은 자세로 들고 있었다면, 한 번 벗어났다가 돌아올 때 푼다.
        if (away) {
          activity.runOnUiThread {
            stopListener()
            activity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_FULL_USER
          }
        }
      }
    }
    if (listener.canDetectOrientation()) {
      orientationListener = listener
      listener.enable()
    }
  }

  private fun stopListener() {
    orientationListener?.disable()
    orientationListener = null
  }

  @Command
  fun readClipboard(invoke: Invoke) {
    activity.runOnUiThread {
      val clipboard = activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
      val clip = clipboard.primaryClip
      val result = JSObject()
      if (clip != null && clip.itemCount > 0) {
        result.put("text", clip.getItemAt(0).coerceToText(activity).toString())
      }
      invoke.resolve(result)
    }
  }

  @Command
  fun writeClipboard(invoke: Invoke) {
    val text = invoke.getArgs().optString("text", "")
    activity.runOnUiThread {
      val clipboard = activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
      clipboard.setPrimaryClip(ClipData.newPlainText("dongsi", text))
      invoke.resolve()
    }
  }
}
