package com.dongsi.update

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.IntentSender
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import android.webkit.WebView
import androidx.activity.result.ActivityResult
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Channel
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

// Rust(src/android.rs)가 부르는 명령. 화면은 Rust 명령(src/commands.rs)을 부르고, 이 명령들을 직접 부르지 않는다.
// 거절 코드(reject의 code)는 Rust의 Error::from_native가 오류 종류로 바꾼다.

@InvokeArg
class UrlArgs {
    lateinit var url: String
}

@InvokeArg
class DownloadArgs {
    lateinit var url: String
    lateinit var fileName: String
    var onProgress: Channel? = null
}

@InvokeArg
class PathArgs {
    lateinit var path: String
}

/** 진행 중인 내려받기. cancel()은 다른 스레드에서 연결을 끊어 막힌 read를 깨운다. */
private class DownloadJob {
    @Volatile var cancelled = false
    @Volatile var connection: HttpURLConnection? = null

    fun cancel() {
        cancelled = true
        connection?.disconnect()
    }
}

/** 파일을 쓰다 난 오류(저장 공간 등). 네트워크 오류와 나눠 알린다. */
private class WriteException(cause: IOException) : IOException(cause)

private class PendingInstall(val sessionId: Int, val invoke: Invoke)

@TauriPlugin
class UpdatePlugin(private val activity: Activity) : Plugin(activity) {
    private val lock = Any()
    private var currentDownload: DownloadJob? = null
    private var pendingInstall: PendingInstall? = null
    private var receiverRegistered = false

    // 아래 둘은 메인 스레드에서만 쓴다(수명 주기 콜백과 BroadcastReceiver).
    private var resumed = true
    private var pendingConfirm: Intent? = null

    private val downloadDir: File get() = File(activity.cacheDir, "dongsi-update")
    private val statusAction: String get() = activity.packageName + ".DONGSI_UPDATE_INSTALL_STATUS"

    private val statusReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            onInstallStatus(intent)
        }
    }

    override fun load(webView: WebView) {
        super.load(webView)
        // 지난 실행에서 받은 APK(설치한 것 포함)를 지운다. 설치는 이번 실행에서 검증한 파일만 한다.
        thread(name = "dongsi-update-cleanup") {
            synchronized(lock) {
                if (currentDownload == null) clearDownloads()
            }
        }
    }

    // ---------- 네트워크 ----------

    @Command
    fun fetch(invoke: Invoke) {
        val args = invoke.parseArgs(UrlArgs::class.java)
        thread(name = "dongsi-update-fetch") {
            var connection: HttpURLConnection? = null
            try {
                connection = open(args.url)
                connection.setRequestProperty("Accept", "application/json")
                val status = connection.responseCode
                if (status !in 200..299) throw IOException("HTTP $status")
                val body = connection.inputStream.use { readLimited(it, MAX_MANIFEST_BYTES) }
                val result = JSObject()
                result.put("body", String(body, Charsets.UTF_8))
                invoke.resolve(result)
            } catch (e: Exception) {
                invoke.reject(describe(e), "network")
            } finally {
                connection?.disconnect()
            }
        }
    }

    @Command
    fun download(invoke: Invoke) {
        val args = invoke.parseArgs(DownloadArgs::class.java)
        val job = DownloadJob()
        synchronized(lock) {
            currentDownload?.cancel()
            currentDownload = job
        }
        thread(name = "dongsi-update-download") {
            // 이름만 쓴다(폴더 밖으로 나가지 않게).
            val file = File(downloadDir, File(args.fileName).name)
            try {
                synchronized(lock) {
                    clearDownloads()
                    if (!downloadDir.isDirectory && !downloadDir.mkdirs()) {
                        throw WriteException(IOException("cannot create $downloadDir"))
                    }
                }
                val size = save(args.url, file, job, args.onProgress)
                val result = JSObject()
                result.put("path", file.absolutePath)
                result.put("size", size)
                invoke.resolve(result)
            } catch (e: Exception) {
                file.delete()
                when {
                    job.cancelled -> invoke.reject("download cancelled", "cancelled")
                    e is WriteException -> invoke.reject(describe(e.cause ?: e), "io")
                    else -> invoke.reject(describe(e), "network")
                }
            } finally {
                synchronized(lock) {
                    if (currentDownload === job) currentDownload = null
                }
            }
        }
    }

    @Command
    fun cancelDownload(invoke: Invoke) {
        synchronized(lock) { currentDownload?.cancel() }
        invoke.resolve()
    }

    /** url을 file로 받는다. 받은 바이트 수를 돌려준다. */
    private fun save(url: String, file: File, job: DownloadJob, progress: Channel?): Long {
        val connection = open(url)
        job.connection = connection
        try {
            if (job.cancelled) throw IOException("cancelled")
            val status = connection.responseCode
            if (status !in 200..299) throw IOException("HTTP $status")
            val total = connection.contentLengthLong.takeIf { it >= 0 }
            var received = 0L
            var lastReport = SystemClock.elapsedRealtime()
            report(progress, 0, total)
            connection.inputStream.use { input ->
                val output = try {
                    FileOutputStream(file)
                } catch (e: IOException) {
                    throw WriteException(e)
                }
                output.use { out ->
                    val buffer = ByteArray(64 * 1024)
                    while (true) {
                        val n = input.read(buffer)
                        if (n < 0) break
                        if (job.cancelled) throw IOException("cancelled")
                        try {
                            out.write(buffer, 0, n)
                        } catch (e: IOException) {
                            throw WriteException(e)
                        }
                        received += n
                        val now = SystemClock.elapsedRealtime()
                        if (now - lastReport >= PROGRESS_INTERVAL_MS) {
                            lastReport = now
                            report(progress, received, total)
                        }
                    }
                    try {
                        out.fd.sync()
                    } catch (e: IOException) {
                        throw WriteException(e)
                    }
                }
            }
            if (job.cancelled) throw IOException("cancelled")
            if (total != null && received != total) {
                throw IOException("incomplete download: $received of $total bytes")
            }
            report(progress, received, total)
            return received
        } finally {
            connection.disconnect()
        }
    }

    private fun report(channel: Channel?, received: Long, total: Long?) {
        if (channel == null) return
        val event = JSObject()
        event.put("downloaded", received)
        event.put("total", total ?: JSONObject.NULL)
        try {
            channel.send(event)
        } catch (_: Exception) {
        }
    }

    private fun open(url: String): HttpURLConnection {
        val connection = URL(url).openConnection() as HttpURLConnection
        connection.connectTimeout = CONNECT_TIMEOUT_MS
        connection.readTimeout = READ_TIMEOUT_MS
        connection.instanceFollowRedirects = true
        connection.useCaches = false
        connection.setRequestProperty("User-Agent", "dongsi-update")
        // 크기(Content-Length)가 실제 받는 바이트와 같게 압축을 끈다.
        connection.setRequestProperty("Accept-Encoding", "identity")
        return connection
    }

    private fun clearDownloads() {
        downloadDir.listFiles()?.forEach { it.delete() }
    }

    // ---------- 설치 허용 ----------

    @Command
    fun canInstall(invoke: Invoke) {
        invoke.resolve(allowed())
    }

    @Command
    fun openInstallSettings(invoke: Invoke) {
        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + activity.packageName)
            )
        } else {
            Intent(Settings.ACTION_SECURITY_SETTINGS)
        }
        try {
            startActivityForResult(invoke, intent, "installSettingsResult")
        } catch (e: Exception) {
            invoke.reject(describe(e), "native")
        }
    }

    /** 사용자가 설정 화면에서 돌아왔다. 설정 화면은 결과 코드를 주지 않으므로 허용 여부를 다시 본다. */
    @ActivityCallback
    fun installSettingsResult(invoke: Invoke, @Suppress("UNUSED_PARAMETER") result: ActivityResult) {
        invoke.resolve(allowed())
    }

    private fun allowed(): JSObject {
        val result = JSObject()
        result.put("allowed", installAllowed())
        return result
    }

    private fun installAllowed(): Boolean =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            activity.packageManager.canRequestPackageInstalls()
        } else {
            @Suppress("DEPRECATION")
            Settings.Secure.getInt(activity.contentResolver, Settings.Secure.INSTALL_NON_MARKET_APPS, 0) == 1
        }

    // ---------- 설치 ----------

    /**
     * PackageInstaller 세션으로 설치한다. 시스템이 사용자 확인을 요구하면 확인 창을 띄우고, 끝난 결과(성공·취소·실패)로
     * 응답한다. 이 앱이 업데이트되면 프로세스가 끝나서 응답하지 못한다.
     */
    @Command
    fun install(invoke: Invoke) {
        val args = invoke.parseArgs(PathArgs::class.java)
        if (!installAllowed()) {
            invoke.reject("installing apps from this source is not allowed", "notAllowed")
            return
        }
        val file = File(args.path)
        if (!file.isFile) {
            invoke.reject("no such file: " + args.path, "install")
            return
        }
        registerStatusReceiver()
        thread(name = "dongsi-update-install") {
            val installer = activity.packageManager.packageInstaller
            var sessionId = -1
            try {
                // 지난 시도에서 남은 세션을 버린다.
                for (old in installer.mySessions) {
                    try {
                        installer.abandonSession(old.sessionId)
                    } catch (_: Exception) {
                    }
                }
                val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
                // 다른 패키지의 APK면 설치하지 않는다.
                params.setAppPackageName(activity.packageName)
                params.setSize(file.length())
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    params.setInstallReason(PackageManager.INSTALL_REASON_USER)
                }
                sessionId = installer.createSession(params)
                installer.openSession(sessionId).use { session ->
                    FileInputStream(file).use { input ->
                        session.openWrite("base.apk", 0, file.length()).use { output ->
                            input.copyTo(output, 64 * 1024)
                            session.fsync(output)
                        }
                    }
                    val replaced = synchronized(lock) {
                        val previous = pendingInstall
                        pendingInstall = PendingInstall(sessionId, invoke)
                        previous
                    }
                    replaced?.invoke?.reject("superseded by a new installation", "aborted")
                    session.commit(statusSender(sessionId))
                }
            } catch (e: Exception) {
                if (sessionId >= 0) {
                    try {
                        installer.abandonSession(sessionId)
                    } catch (_: Exception) {
                    }
                }
                synchronized(lock) {
                    if (pendingInstall?.sessionId == sessionId) pendingInstall = null
                }
                invoke.reject(describe(e), "install")
            }
        }
    }

    private fun statusSender(sessionId: Int): IntentSender {
        val intent = Intent(statusAction).setPackage(activity.packageName)
        var flags = PendingIntent.FLAG_UPDATE_CURRENT
        // 시스템이 결과(EXTRA_STATUS 등)를 채워 넣으므로 바꿀 수 있어야 한다.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) flags = flags or PendingIntent.FLAG_MUTABLE
        return PendingIntent.getBroadcast(activity, sessionId, intent, flags).intentSender
    }

    private fun registerStatusReceiver() {
        synchronized(lock) {
            if (receiverRegistered) return
            // 내보내지 않는 수신기: 이 앱이 만든 PendingIntent만 들어온다(다른 앱이 확인 창 Intent를 넣지 못한다).
            ContextCompat.registerReceiver(
                activity,
                statusReceiver,
                IntentFilter(statusAction),
                ContextCompat.RECEIVER_NOT_EXPORTED
            )
            receiverRegistered = true
        }
    }

    private fun onInstallStatus(intent: Intent) {
        val sessionId = intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1)
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        val pending = synchronized(lock) { pendingInstall?.takeIf { it.sessionId == sessionId } } ?: return
        when (status) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                val confirm = confirmIntent(intent)
                if (confirm == null) {
                    finish(pending) { it.reject("the system did not provide a confirmation screen", "install") }
                } else if (resumed) {
                    startConfirm(pending, confirm)
                } else {
                    // 앱이 뒤에 있으면 돌아왔을 때 띄운다(뒤에서는 화면을 띄울 수 없다).
                    pendingConfirm = confirm
                }
            }
            PackageInstaller.STATUS_SUCCESS -> finish(pending) { it.resolve() }
            PackageInstaller.STATUS_FAILURE_ABORTED -> finish(pending) { it.reject("installation cancelled", "aborted") }
            else -> {
                val message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: "status $status"
                val data = JSObject()
                data.put("status", status)
                finish(pending) { it.reject(message, "install", data) }
            }
        }
    }

    private fun startConfirm(pending: PendingInstall, confirm: Intent) {
        try {
            activity.startActivity(confirm)
        } catch (e: Exception) {
            finish(pending) { it.reject(describe(e), "install") }
        }
    }

    private fun finish(pending: PendingInstall, respond: (Invoke) -> Unit) {
        synchronized(lock) {
            if (pendingInstall !== pending) return
            pendingInstall = null
        }
        respond(pending.invoke)
    }

    @Suppress("DEPRECATION")
    private fun confirmIntent(intent: Intent): Intent? =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
        } else {
            intent.getParcelableExtra(Intent.EXTRA_INTENT)
        }

    override fun onResume(activity: AppCompatActivity) {
        resumed = true
        val confirm = pendingConfirm ?: return
        pendingConfirm = null
        val pending = synchronized(lock) { pendingInstall } ?: return
        startConfirm(pending, confirm)
    }

    override fun onPause(activity: AppCompatActivity) {
        resumed = false
    }

    override fun onDestroy(activity: AppCompatActivity) {
        synchronized(lock) {
            if (!receiverRegistered) return
            try {
                this.activity.unregisterReceiver(statusReceiver)
            } catch (_: Exception) {
            }
            receiverRegistered = false
        }
    }

    // ---------- 그 밖 ----------

    @Command
    fun openUrl(invoke: Invoke) {
        val args = invoke.parseArgs(UrlArgs::class.java)
        try {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(args.url))
            intent.addCategory(Intent.CATEGORY_BROWSABLE)
            activity.startActivity(intent)
            invoke.resolve()
        } catch (e: Exception) {
            invoke.reject(describe(e), "native")
        }
    }

    private fun describe(e: Throwable): String =
        e.message?.takeIf { it.isNotBlank() } ?: e.javaClass.simpleName

    private fun readLimited(input: InputStream, limit: Int): ByteArray {
        val out = ByteArrayOutputStream()
        val buffer = ByteArray(16 * 1024)
        while (true) {
            val n = input.read(buffer)
            if (n < 0) break
            if (out.size() + n > limit) throw IOException("response is larger than $limit bytes")
            out.write(buffer, 0, n)
        }
        return out.toByteArray()
    }

    private companion object {
        const val CONNECT_TIMEOUT_MS = 20_000
        const val READ_TIMEOUT_MS = 30_000
        const val PROGRESS_INTERVAL_MS = 100L
        const val MAX_MANIFEST_BYTES = 1024 * 1024
    }
}
