package com.rodolpho.ad5xstudio

import android.app.Activity
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import java.io.File
import java.util.zip.ZipInputStream
import java.util.zip.ZipFile
import javax.net.ssl.HttpsURLConnection
import android.content.Intent
import android.net.Uri
import android.util.Base64
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.widget.Toast
import org.json.JSONObject
import org.json.JSONArray
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL
import java.util.concurrent.Executors
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import java.security.KeyStore
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties

class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var bridge: Bridge
    private val io = Executors.newCachedThreadPool()
    private val pickModel = 41
    private val pickNewModel = 46
    private val pickGcode = 42
    private val pickPhoto = 43
    private val pickOnnxEncoder = 44
    private val pickOnnxDecoder = 45
    private var pendingGcodeName = "print.gcode"
    private lateinit var assetLoader: WebViewAssetLoader
    private val runtimeDir by lazy { File(filesDir, "openscad").apply { mkdirs() } }
    private val geminiModel = "gemini-3.8-flash"
    private val geminiConnectTimeoutMs = 25000
    private val geminiReadTimeoutMs = 90000

    /** Retry only transient service/network failures; never retry auth, invalid request or exhausted quota. */
    private fun <T> withGeminiTransientRetry(block: () -> T): T {
        var attempt = 0
        while (true) {
            try { return block() } catch (e: Exception) {
                val chain = generateSequence<Throwable>(e) { it.cause }.toList()
                val message = chain.joinToString(" ") { it.message.orEmpty() }
                val transient = chain.any { it is SocketTimeoutException || it is java.net.ConnectException || it is java.net.UnknownHostException } ||
                    Regex("Gemini HTTP (500|502|503|504)\\b").containsMatchIn(message)
                if (!transient || attempt >= 2) throw e
                val delayMs = if (attempt == 0) 1800L else 4200L
                android.util.Log.w("AD5X-Gemini", "Falha transitória; nova tentativa ${attempt + 2}/3 em ${delayMs}ms", e)
                Thread.sleep(delayMs)
                attempt++
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .addPathHandler("/runtime/", WebViewAssetLoader.InternalStoragePathHandler(this, runtimeDir))
            .build()
        web = WebView(this)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.allowFileAccess = true
        web.settings.allowContentAccess = true
        web.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(message: android.webkit.ConsoleMessage): Boolean {
                android.util.Log.e("AD5X-WebView", "${message.message()} -- ${message.sourceId()}:${message.lineNumber()}")
                return true
            }
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: android.webkit.WebResourceRequest): android.webkit.WebResourceResponse? {
                return assetLoader.shouldInterceptRequest(request.url)
            }
        }
        bridge = Bridge()
        web.addJavascriptInterface(bridge, "Android")
        setContentView(web)
        web.loadUrl("https://appassets.androidplatform.net/assets/index.html")
    }

    inner class Bridge {
        // O botão principal adiciona arquivos ao projeto em andamento.
        @JavascriptInterface fun chooseModel() { runOnUiThread { pick(pickModel, "*/*") } }
        // Abrir como novo projeto conserva o comportamento antigo de substituir a cena.
        @JavascriptInterface fun chooseNewProject() { runOnUiThread { pick(pickNewModel, "*/*") } }
        @JavascriptInterface fun chooseGcode() { runOnUiThread { pick(pickGcode, "application/octet-stream") } }
        @JavascriptInterface fun choosePhoto() { runOnUiThread { pick(pickPhoto, "image/*") } }
        @JavascriptInterface fun chooseLocalOnnx(role: String) {
            runOnUiThread { pick(if (role == "decoder") pickOnnxDecoder else pickOnnxEncoder, "*/*") }
        }

        @JavascriptInterface fun saveGeminiApiKey(key: String) {
            try {
                storeSecureKey("gemini_key", "AD5X_GEMINI_AES", key.trim())
                runOnUiThread { web.evaluateJavascript("window.onGeminiApiKeySaved()", null) }
                toast("Chave Gemini salva com criptografia no aparelho.")
            }
            catch (e: Exception) { toast("Não foi possível salvar a chave Gemini: ${e.message}") }
        }
        @JavascriptInterface fun getGeminiApiKey(): String = try { readSecureKey("gemini_key", "AD5X_GEMINI_AES") ?: "" } catch (_: Exception) { "" }
        @JavascriptInterface fun saveSlicerApiToken(token: String) {
            try {
                require(token.trim().length >= 32) { "A chave do backend deve ter pelo menos 32 caracteres." }
                storeSecureKey("slicer_api_token", "AD5X_SLICER_API_AES", token.trim())
                runOnUiThread { web.evaluateJavascript("window.onSlicerApiTokenSaved()", null) }
                toast("Chave do backend salva criptografada no Android Keystore.")
            } catch (e: Exception) { toast("Não foi possível salvar a chave do backend: ${e.message}") }
        }
        @JavascriptInterface fun getSlicerApiToken(): String {
            return try { readSecureKey("slicer_api_token", "AD5X_SLICER_API_AES") ?: "" } catch (_: Exception) { "" }
        }
        @JavascriptInterface fun clearSlicerApiToken() {
            try {
                getSharedPreferences("secure_settings", MODE_PRIVATE).edit().remove("slicer_api_token").apply()
                val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
                if (ks.containsAlias("AD5X_SLICER_API_AES")) ks.deleteEntry("AD5X_SLICER_API_AES")
            } catch (e: Exception) { android.util.Log.w("AD5X-Backend", "Não foi possível limpar a chave", e) }
        }
        @JavascriptInterface fun saveWonder3dConfig(endpoint: String, secret: String) {
            try {
                val url = URL(endpoint.trim())
                require(url.protocol == "https" && url.host == "script.google.com" && url.path.endsWith("/exec")) {
                    "Use a URL HTTPS /exec do Web App Apps Script."
                }
                require(secret.trim().length >= 32) { "A chave AD5X_APP_SECRET parece incompleta." }
                val config = JSONObject().put("url", url.toString()).put("secret", secret.trim())
                storeSecureKey("wonder3d_config", "AD5X_WONDER3D_AES", config.toString())
                runOnUiThread { web.evaluateJavascript("window.onWonder3dConfigSaved(${JSONObject.quote(url.toString())})", null) }
                toast("Conexão Wonder3D salva criptografada no Android Keystore.")
            } catch (e: Exception) { toast("Não foi possível salvar a conexão Wonder3D: ${e.message}") }
        }
        @JavascriptInterface fun getWonder3dEndpoint(): String {
            return try { JSONObject(readSecureKey("wonder3d_config", "AD5X_WONDER3D_AES") ?: "{}").optString("url") } catch (_: Exception) { "" }
        }
        @JavascriptInterface fun getWonder3dConfig(): String {
            return try { readSecureKey("wonder3d_config", "AD5X_WONDER3D_AES") ?: "{}" } catch (_: Exception) { "{}" }
        }
        @JavascriptInterface fun submitWonder3dJob(name: String, mime: String, b64: String, description: String, format: String) {
            io.execute {
                try {
                    val config = wonder3dConfig()
                    require(mime in listOf("image/jpeg", "image/png", "image/webp")) { "Use JPEG, PNG ou WebP." }
                    val bytes = Base64.decode(b64, Base64.DEFAULT)
                    require(bytes.isNotEmpty() && bytes.size <= 15 * 1024 * 1024) { "A imagem deve ter até 15 MB." }
                    val safeName = name.replace(Regex("[^A-Za-z0-9._-]"), "_").take(80).ifBlank { "referencia.jpg" }
                    val total = (bytes.size + 1024 * 1024 - 1) / (1024 * 1024)
                    val started = callWonder3d(config, "start", JSONObject().put("name", safeName).put("folder", "projeto")
                        .put("totalChunks", total).put("mimeType", mime))
                    val uploadId = started.getString("uploadId")
                    try {
                        for (index in 0 until total) {
                            val from = index * 1024 * 1024
                            val part = bytes.copyOfRange(from, minOf(bytes.size, from + 1024 * 1024))
                            callWonder3d(config, "chunk", JSONObject().put("uploadId", uploadId).put("index", index)
                                .put("data", Base64.encodeToString(part, Base64.NO_WRAP)))
                        }
                        val saved = callWonder3d(config, "finish", JSONObject().put("uploadId", uploadId))
                        val queued = callWonder3d(config, "enqueue3d", JSONObject().put("fileId", saved.getString("id"))
                            .put("description", description.take(2000)).put("outputFormat", if (format == "glb") "glb" else "stl"))
                        runOnUiThread { web.evaluateJavascript("window.onWonder3dQueued(${JSONObject.quote(queued.toString())})", null) }
                    } catch (e: Exception) {
                        try { callWonder3d(config, "cancel", JSONObject().put("uploadId", uploadId)) } catch (_: Exception) { }
                        throw e
                    }
                } catch (e: Exception) {
                    runOnUiThread { web.evaluateJavascript("window.onWonder3dError(${JSONObject.quote(e.message ?: "Falha ao enviar imagem")})", null) }
                }
            }
        }
        fun submitLarge3mf(uri: Uri, name: String, importMode: String) {
            io.execute {
                var uploadId: String? = null
                var enqueued = false
                var activeConfig: JSONObject? = null
                try {
                    val config = wonder3dConfig()
                    activeConfig = config
                    val size = contentResolver.openAssetFileDescriptor(uri, "r")?.use { it.length } ?: -1L
                    require(size in 1..(256L * 1024 * 1024)) {
                        "Para processar na nuvem, o 3MF precisa ter tamanho verificável e até 256 MB."
                    }
                    val total = ((size + 1024 * 1024 - 1) / (1024 * 1024)).toInt()
                    require(total in 1..256) { "O arquivo excede 256 blocos de envio." }
                    val safeName = name.replace(Regex("[^A-Za-z0-9._-]"), "_").take(100).ifBlank { "modelo.3mf" }
                    val start = callWonder3d(config, "start", JSONObject().put("name", safeName)
                        .put("folder", "temporarios").put("totalChunks", total)
                        .put("mimeType", "application/vnd.ms-package.3dmanufacturing-3dmodel+zip"))
                    uploadId = start.getString("uploadId")
                    val chunkIds = JSONArray()
                    contentResolver.openInputStream(uri)?.buffered()?.use { input ->
                        var sent = 0L
                        for (index in 0 until total) {
                            val expected = minOf(1024 * 1024L, size - sent).toInt()
                            val chunk = ByteArray(expected)
                            var offset = 0
                            while (offset < expected) {
                                val count = input.read(chunk, offset, expected - offset)
                                if (count < 0) break
                                offset += count
                            }
                            require(offset == expected) { "O arquivo mudou durante o envio do bloco ${index + 1}." }
                            val part = if (offset == chunk.size) chunk else chunk.copyOf(offset)
                            val saved = callWonder3dRetry(config, "chunk", JSONObject()
                                .put("uploadId", uploadId).put("index", index)
                                .put("data", Base64.encodeToString(part, Base64.NO_WRAP)))
                            chunkIds.put(saved.getString("id"))
                            sent += part.size
                            if (index % 4 == 0 || index == total - 1) {
                                val progress = "window.onLarge3mfUploadProgress(${index + 1},$total)"
                                runOnUiThread { web.evaluateJavascript(progress, null) }
                            }
                        }
                        require(sent == size && input.read() == -1) { "O arquivo mudou ou excedeu o tamanho informado durante o envio." }
                    } ?: throw Exception("Não foi possível ler o 3MF selecionado.")
                    val queued = callWonder3d(config, "enqueue3mf", JSONObject()
                        .put("uploadId", uploadId).put("chunkFileIds", chunkIds)
                        .put("totalBytes", size).put("importMode", if (importMode == "add") "add" else "replace"))
                    enqueued = true
                    runOnUiThread { web.evaluateJavascript(
                        "window.onLarge3mfJobQueued(${JSONObject.quote(queued.toString())},${JSONObject.quote(importMode)})", null
                    ) }
                } catch (e: Exception) {
                    if (!enqueued && uploadId != null && activeConfig != null) {
                        try { callWonder3d(activeConfig!!, "cancel", JSONObject().put("uploadId", uploadId)) } catch (_: Exception) { }
                    }
                    val message = e.message ?: "Falha ao enviar o 3MF para conversão na nuvem."
                    runOnUiThread { web.evaluateJavascript("window.onLarge3mfError(${JSONObject.quote(message)})", null) }
                }
            }
        }
        private fun callWonder3dRetry(config: JSONObject, action: String, extra: JSONObject): JSONObject {
            var last: Exception? = null
            for (attempt in 0..2) {
                try { return callWonder3d(config, action, extra) }
                catch (e: Exception) { last = e; if (attempt < 2) Thread.sleep(700L * (attempt + 1)) }
            }
            throw last ?: Exception("Falha temporária no envio ao Apps Script.")
        }
        @JavascriptInterface fun getWonder3dJobStatus(jobId: String) {
            io.execute {
                try {
                    val config = wonder3dConfig()
                    val status = callWonder3d(config, "jobStatus", JSONObject().put("jobId", jobId))
                    runOnUiThread { web.evaluateJavascript("window.onWonder3dJobStatus(${JSONObject.quote(status.toString())})", null) }
                } catch (e: Exception) {
                    runOnUiThread { web.evaluateJavascript("window.onWonder3dError(${JSONObject.quote(e.message ?: "Falha ao consultar tarefa")})", null) }
                }
            }
        }
        @JavascriptInterface fun checkWonder3dWorker() {
            io.execute {
                try {
                    val config = wonder3dConfig()
                    val status = callWonder3d(config, "workerStatus")
                    runOnUiThread { web.evaluateJavascript("window.onWonder3dWorkerStatus(${JSONObject.quote(status.toString())})", null) }
                } catch (e: Exception) {
                    runOnUiThread { web.evaluateJavascript("window.onWonder3dWorkerError(${JSONObject.quote(e.message ?: "Falha ao verificar o worker")})", null) }
                }
            }
        }
        @JavascriptInterface fun downloadWonder3dResult(jobId: String) {
            io.execute {
                try {
                    val config = wonder3dConfig()
                    val status = callWonder3d(config, "jobStatus", JSONObject().put("jobId", jobId))
                    require(status.optString("status") == "completed") { "A tarefa ainda não foi concluída." }
                    val file = callWonder3d(config, "download", JSONObject().put("fileId", status.getString("outputFileId")))
                    val name = status.optString("outputName", "wonder3d_result.stl")
                    val data = file.getString("data")
                    val mode = status.optString("importMode", "replace")
                    runOnUiThread { web.evaluateJavascript("window.onWonder3dResult(${JSONObject.quote(name)},${JSONObject.quote(data)},${JSONObject.quote(mode)})", null) }
                } catch (e: Exception) {
                    runOnUiThread { web.evaluateJavascript("window.onWonder3dError(${JSONObject.quote(e.message ?: "Falha ao baixar resultado")})", null) }
                }
            }
        }
        private fun wonder3dConfig(): JSONObject {
            val config = JSONObject(readSecureKey("wonder3d_config", "AD5X_WONDER3D_AES") ?: throw Exception("Configure e salve a conexão Wonder3D primeiro."))
            require(config.optString("url").startsWith("https://script.google.com/")) { "URL Apps Script inválida." }
            require(config.optString("secret").isNotBlank()) { "Chave AD5X_APP_SECRET ausente." }
            return config
        }
        private fun callWonder3d(config: JSONObject, action: String, extra: JSONObject = JSONObject()): JSONObject {
            val connection = (URL(config.getString("url")).openConnection() as HttpsURLConnection).apply {
                requestMethod = "POST"; doOutput = true; doInput = true; useCaches = false; instanceFollowRedirects = true
                connectTimeout = 30000; readTimeout = 120000
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }
            val body = JSONObject().put("action", action).put("secret", config.getString("secret"))
            val keys = extra.keys(); while (keys.hasNext()) { val key = keys.next(); body.put(key, extra.get(key)) }
            connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = connection.responseCode
            val stream = if (code in 200..399) connection.inputStream else connection.errorStream
            val raw = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            connection.disconnect()
            if (code !in 200..399) throw Exception("Apps Script HTTP $code: ${raw.take(600)}")
            val result = JSONObject(raw)
            if (!result.optBoolean("ok")) throw Exception(result.optString("error", "Falha no Apps Script."))
            return result
        }
        @JavascriptInterface fun copyText(value: String) {
            try {
                val clipboard = getSystemService(CLIPBOARD_SERVICE) as android.content.ClipboardManager
                clipboard.setPrimaryClip(android.content.ClipData.newPlainText("AD5X Studio prompt", value))
                toast("Prompt copiado. Abra o Gemini e cole no Criar imagens.")
            } catch (e: Exception) { toast("Não foi possível copiar o prompt: ${e.message}") }
        }
        @JavascriptInterface fun openNanoBanana() {
            try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://gemini.google.com/app"))) }
            catch (e: Exception) { toast("Não foi possível abrir o Gemini: ${e.message}") }
        }

        @JavascriptInterface fun analyzeWithGemini(dataUrl: String, mode: String) {
            io.execute {
                try {
                    val key = readSecureKey("gemini_key", "AD5X_GEMINI_AES") ?: throw Exception("Salve primeiro sua chave Gemini.")
                    val result = withGeminiTransientRetry { analyzeImageGemini(key, dataUrl, mode) }
                    runOnUiThread { web.evaluateJavascript("window.onGeminiAnalysis(${JSONObject.quote(result)})", null) }
                } catch (e: Exception) {
                    val msg = if (e is SocketTimeoutException) "Tempo esgotado ao aguardar o Gemini. A imagem foi reduzida e o raciocínio está em LOW; verifique internet, cota da chave e tente novamente." else (e.message ?: "Falha na análise Gemini")
                    runOnUiThread { web.evaluateJavascript("window.onGeminiError(${JSONObject.quote(msg)})", null) }
                }
            }
        }

        @JavascriptInterface fun enhancePromptWithGemini(prompt: String, style: String) {
            io.execute {
                try {
                    val key = readSecureKey("gemini_key", "AD5X_GEMINI_AES") ?: throw Exception("Salve primeiro sua chave Gemini.")
                    val result = withGeminiTransientRetry { enhanceTextPromptGemini(key, prompt, style) }
                    runOnUiThread { web.evaluateJavascript("window.onGeminiPromptEnhanced(${JSONObject.quote(result)})", null) }
                } catch (e: Exception) { val msg = if (e is SocketTimeoutException) "Tempo esgotado ao aprimorar a descrição. Verifique internet e cota da chave." else (e.message ?: "Falha ao aprimorar descrição")
                    runOnUiThread { web.evaluateJavascript("window.onGeminiError(${JSONObject.quote(msg)})", null) } }
            }
        }

        private fun storeSecureKey(pref: String, alias: String, value: String) {
            require(value.isNotBlank()) { "Informe uma chave válida." }
            val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
            val key = (ks.getKey(alias, null) as? SecretKey) ?: run {
                val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
                gen.init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setRandomizedEncryptionRequired(true).build())
                gen.generateKey()
            }
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE, key)
            val packed = cipher.iv + cipher.doFinal(value.toByteArray(Charsets.UTF_8))
            getSharedPreferences("secure_settings", MODE_PRIVATE).edit().putString(pref, Base64.encodeToString(packed, Base64.NO_WRAP)).apply()
        }

        private fun readSecureKey(pref: String, alias: String): String? {
            val packedText = getSharedPreferences("secure_settings", MODE_PRIVATE).getString(pref, null) ?: return null
            val bytes = Base64.decode(packedText, Base64.DEFAULT)
            if (bytes.size < 13) return null
            val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
            val key = ks.getKey(alias, null) as? SecretKey ?: return null
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, bytes.copyOfRange(0, 12)))
            return String(cipher.doFinal(bytes.copyOfRange(12, bytes.size)), Charsets.UTF_8)
        }

        private fun analyzeImageGemini(apiKey: String, dataUrl: String, mode: String): String {
            val parts = dataUrl.split(",", limit = 2)
            if (parts.size != 2 || !parts[0].startsWith("data:image/")) throw Exception("Importe uma imagem JPG, PNG ou WebP.")
            val mime = parts[0].substringAfter("data:").substringBefore(";")
            if (mime !in listOf("image/jpeg", "image/png", "image/webp")) throw Exception("Gemini aceita JPEG, PNG ou WebP neste fluxo.")
            val bytes = Base64.decode(parts[1], Base64.DEFAULT)
            if (bytes.isEmpty() || bytes.size > 15 * 1024 * 1024) throw Exception("A imagem deve ter até 15 MB.")
            val prompt = """Analise esta imagem para preparar um projeto 3D imprimível no AD5X Studio.
Responda SOMENTE JSON válido, sem markdown, com as chaves:
subject_type (person|character|object|drawing|other),
short_description (descrição objetiva do que está visível),
visible_features (array de características visíveis; não invente o que está oculto),
recommended_style (funko|doll|real|bust|object),
geometry_notes (array de orientações para reconstrução 3D),
color_palette (array de objetos com part e hex, por exemplo {"part":"hair","hex":"#29232A"}),
printability_warnings (array de avisos de impressão),
image_quality (good|medium|poor),
recommended_views (array de vistas adicionais que melhorariam o resultado).
Contexto selecionado no app: $mode.
Não identifique pessoas reais. Não infira atributos sensíveis. Seja fiel apenas ao que a imagem mostra."""
            val request = JSONObject()
                .put("contents", org.json.JSONArray().put(JSONObject().put("parts",
                    org.json.JSONArray()
                        .put(JSONObject().put("text", prompt))
                        .put(JSONObject().put("inline_data", JSONObject().put("mime_type", mime).put("data", parts[1]))))))
                .put("generationConfig", JSONObject().put("responseMimeType", "application/json").put("thinkingConfig", JSONObject().put("thinkingLevel", "LOW")))
            val conn = (URL("https://generativelanguage.googleapis.com/v1beta/models/$geminiModel:generateContent").openConnection() as HttpsURLConnection).apply {
                requestMethod = "POST"; doOutput = true; doInput = true; useCaches = false; connectTimeout = geminiConnectTimeoutMs; readTimeout = geminiReadTimeoutMs
                setRequestProperty("x-goog-api-key", apiKey)
                setRequestProperty("Content-Type", "application/json")
            }
            var requestStage = "conexão com Google AI Studio"
            try {
                conn.connect()
                requestStage = "envio da imagem ao Gemini"
                conn.outputStream.use { it.write(request.toString().toByteArray(Charsets.UTF_8)) }
                requestStage = "espera da resposta do Gemini"
                val code = conn.responseCode
                val raw = (if (code in 200..299) conn.inputStream else conn.errorStream)?.bufferedReader()?.use { it.readText() } ?: "{}"
                if (code !in 200..299) throw Exception(geminiErrorMessage(code, raw))
                val root = JSONObject(raw)
                val candidates = root.optJSONArray("candidates") ?: throw Exception("Gemini não retornou candidatos. Resposta: ${raw.take(500)}")
                val content = candidates.optJSONObject(0)?.optJSONObject("content")
                val partsArray = content?.optJSONArray("parts")
                val text = if (partsArray == null) "" else (0 until partsArray.length()).mapNotNull { partsArray.optJSONObject(it)?.optString("text") }.joinToString("\n")
                if (text.isBlank()) throw Exception("Gemini retornou análise vazia ou bloqueada. Verifique a cota e os detalhes de segurança da resposta.")
                val cleaned = text.trim().removePrefix("```json").removePrefix("```").removeSuffix("```").trim()
                JSONObject(cleaned)
                return cleaned
            } catch (e: SocketTimeoutException) {
                throw Exception("Timeout durante $requestStage após o limite de espera. A chave foi preservada. Confira a conexão e tente novamente; se persistir, verifique a cota do modelo $geminiModel no AI Studio.", e)
            } finally { conn.disconnect() }
        }

        @JavascriptInterface fun ensureOpenScadRuntime() {
            io.execute {
                val result = try { installOpenScadRuntime(); "OK" } catch (e: Exception) { "ERRO: ${e.message}" }
                runOnUiThread { web.evaluateJavascript("window.onOpenScadRuntimeReady(${JSONObject.quote(result)})", null) }
            }
        }
        @JavascriptInterface fun saveFile(name: String, mime: String, b64: String) {
            try {
                val bytes = Base64.decode(b64, Base64.DEFAULT)
                val values = android.content.ContentValues().apply {
                    put(android.provider.MediaStore.Downloads.DISPLAY_NAME, name)
                    put(android.provider.MediaStore.Downloads.MIME_TYPE, mime)
                    put(android.provider.MediaStore.Downloads.IS_PENDING, 1)
                }
                val uri = contentResolver.insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    ?: throw Exception("Não foi possível criar o arquivo")
                contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
                values.clear(); values.put(android.provider.MediaStore.Downloads.IS_PENDING, 0)
                contentResolver.update(uri, values, null, null)
                toast("Salvo em Downloads: $name")
            } catch (e: Exception) { toast("Falha ao salvar: ${e.message}") }
        }
        @JavascriptInterface fun generateAssemblyPdf(title: String, body: String) {
            io.execute {
                val result = try {
                    val safeTitle = title.replace(Regex("[^A-Za-z0-9._-]"), "_").take(50).ifBlank { "guia_montagem" }
                    val pdf = PdfDocument()
                    val pageWidth = 595
                    val pageHeight = 842
                    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { textSize = 11f; color = android.graphics.Color.rgb(30, 41, 59) }
                    val heading = Paint(Paint.ANTI_ALIAS_FLAG).apply { textSize = 17f; typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD); color = android.graphics.Color.rgb(20, 45, 85) }
                    val lines = body.replace("\\r", "").split("\\n")
                    var pageNo = 1
                    var page = pdf.startPage(PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageNo).create())
                    var y = 52f
                    val x = 42f
                    fun newPage() {
                        pdf.finishPage(page)
                        pageNo++
                        page = pdf.startPage(PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageNo).create())
                        y = 52f
                    }
                    for ((idx, raw) in lines.withIndex()) {
                        val isHeading = idx == 0 || raw in listOf("LISTA DE PECAS", "FERRAMENTAS E MATERIAIS SUGERIDOS", "PASSO A PASSO GERAL", "OBSERVACOES DO USUARIO", "LIMITACAO IMPORTANTE")
                        val p = if (isHeading) heading else paint
                        val maxWidth = 510f
                        val words = raw.split(Regex("\\s+"))
                        var line = ""
                        val wrapped = mutableListOf<String>()
                        for (word in words) {
                            val test = if (line.isEmpty()) word else "$line $word"
                            if (p.measureText(test) > maxWidth && line.isNotEmpty()) { wrapped.add(line); line = word } else line = test
                        }
                        if (line.isNotEmpty() || raw.isEmpty()) wrapped.add(line)
                        for (textLine in wrapped) {
                            val step = if (isHeading) 25f else 18f
                            if (y + step > 790f) newPage()
                            page.canvas.drawText(textLine, x, y, p)
                            y += step
                        }
                        if (raw.isEmpty()) y += 5f
                    }
                    pdf.finishPage(page)
                    val values = android.content.ContentValues().apply {
                        put(android.provider.MediaStore.Downloads.DISPLAY_NAME, "Guia_Montagem_$safeTitle.pdf")
                        put(android.provider.MediaStore.Downloads.MIME_TYPE, "application/pdf")
                        put(android.provider.MediaStore.Downloads.IS_PENDING, 1)
                    }
                    val uri = contentResolver.insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                        ?: throw Exception("Nao foi possivel criar o PDF em Downloads")
                    contentResolver.openOutputStream(uri)?.use { pdf.writeTo(it) } ?: throw Exception("Nao foi possivel gravar o PDF")
                    pdf.close()
                    values.clear(); values.put(android.provider.MediaStore.Downloads.IS_PENDING, 0)
                    contentResolver.update(uri, values, null, null)
                    "PDF salvo em Downloads: Guia_Montagem_$safeTitle.pdf"
                } catch (e: Exception) { "Falha ao gerar PDF: ${e.message}" }
                runOnUiThread { web.evaluateJavascript("window.onPdfSaved(${JSONObject.quote(result)})", null) }
            }
        }
        @JavascriptInterface fun getPrinterConfig(): String {
            return try { readSecureKey("printer_config", "AD5X_PRINTER_AES") ?: "" } catch (_: Exception) { "" }
        }
        @JavascriptInterface fun savePrinterConfig(json: String) {
            try {
                val cfg = JSONObject(json)
                val ip = cfg.optString("ip").trim()
                val serial = cfg.optString("serial").trim()
                val check = cfg.optString("check")
                if (ip.isBlank() && serial.isBlank() && check.isBlank()) return
                storeSecureKey("printer_config", "AD5X_PRINTER_AES", JSONObject().put("ip", ip).put("serial", serial).put("check", check).toString())
            } catch (e: Exception) { android.util.Log.w("AD5X-Printer", "Não foi possível salvar configuração", e) }
        }
        @JavascriptInterface fun clearPrinterConfig() {
            try {
                getSharedPreferences("secure_settings", MODE_PRIVATE).edit().remove("printer_config").apply()
                val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
                if (ks.containsAlias("AD5X_PRINTER_AES")) ks.deleteEntry("AD5X_PRINTER_AES")
            } catch (e: Exception) { android.util.Log.w("AD5X-Printer", "Não foi possível apagar credenciais", e) }
        }
        @JavascriptInterface fun printerStatus(ip: String, serial: String, check: String) {
            io.execute {
                val result = try {
                    requestJson(ip, "/detail", JSONObject().put("serialNumber", serial).put("checkCode", check))
                } catch (e: Exception) {
                    JSONObject().put("code", -1).put("message", when (e) {
                        is java.net.SocketTimeoutException -> "Tempo esgotado ao acessar $ip:8898. Confirme a mesma rede Wi-Fi e LAN Only."
                        is java.net.ConnectException -> "Não foi possível abrir conexão com $ip:8898. Verifique IP, Wi-Fi e isolamento de clientes no roteador."
                        else -> e.message ?: "Falha de comunicação com a impressora."
                    }).toString()
                }
                val js = "window.onPrinterStatus(${JSONObject.quote(result)})"
                runOnUiThread { web.evaluateJavascript(js, null) }
            }
        }
        @JavascriptInterface fun uploadGcode(ip: String, serial: String, check: String, filename: String, b64: String, printNow: Boolean, leveling: Boolean) {
            io.execute {
                val result = try {
                    val bytes = Base64.decode(b64, Base64.DEFAULT)
                    upload(ip, serial, check, filename, bytes, printNow, leveling)
                } catch (e: Exception) { JSONObject().put("code", -1).put("message", e.message ?: "Falha ao enviar G-code.").toString() }
                runOnUiThread { web.evaluateJavascript("window.onUploadResult(${JSONObject.quote(result)})", null) }
            }
        }
    }

    private fun pick(code: Int, type: String) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            // Muitos gerenciadores Android classificam STL como MIME desconhecido
            // e o exibem desabilitado quando EXTRA_MIME_TYPES é restritivo.
            // Use */* para permitir a seleção; a validação é feita pelo nome/extensão
            // e pelo conteúdo após a leitura do arquivo.
            this.type = if (code == pickPhoto) "image/*" else "*/*"
        }
        startActivityForResult(intent, code)
    }

    @Deprecated("Legacy activity result for broad Android compatibility")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (resultCode != RESULT_OK || data?.data == null) return
        val uri: Uri = data.data!!
        val name = queryName(uri) ?: if (requestCode == pickGcode) "print.gcode" else "model.stl"
        if (requestCode == pickOnnxEncoder || requestCode == pickOnnxDecoder) {
            io.execute {
                val role = if (requestCode == pickOnnxDecoder) "decoder" else "encoder"
                try {
                    require(name.lowercase().endsWith(".onnx")) { "Selecione um arquivo .onnx." }
                    val dir = File(filesDir, "local_ai").apply { mkdirs() }
                    val target = File(dir, "local3d_$role.onnx")
                    contentResolver.openInputStream(uri)?.use { input -> target.outputStream().use { output -> input.copyTo(output) } }
                        ?: throw Exception("Não foi possível ler o arquivo selecionado.")
                    val env = OrtEnvironment.getEnvironment()
                    val options = OrtSession.SessionOptions()
                    try {
                        val session = env.createSession(target.absolutePath, options)
                        val inputs = session.inputNames.joinToString(", ")
                        val outputs = session.outputNames.joinToString(", ")
                        session.close()
                        runOnUiThread { web.evaluateJavascript("window.onLocalOnnxLoaded(${JSONObject.quote(role)},${JSONObject.quote(name)},${JSONObject.quote(inputs)},${JSONObject.quote(outputs)},${target.length()})", null) }
                    } finally { options.close() }
                } catch (e: Exception) {
                    runOnUiThread { web.evaluateJavascript("window.onLocalOnnxError(${JSONObject.quote(role)},${JSONObject.quote(e.message ?: "Falha ao validar modelo")})", null) }
                }
            }
            return
        }
        if (requestCode == pickModel || requestCode == pickNewModel) {
            val extension = name.substringAfterLast('.', "").lowercase()
            if (extension !in listOf("stl", "obj", "3mf", "scad")) {
                toast("Formato não reconhecido. Escolha STL, OBJ, 3MF ou SCAD.")
                return
            }
            val importMode = if (requestCode == pickModel) "add" else "replace"
            io.execute {
                try {
                    if (extension == "3mf") {
                        val compressed = contentResolver.openAssetFileDescriptor(uri, "r")?.use { it.length } ?: -1L
                        if (compressed > 16L * 1024 * 1024) {
                            bridge.submitLarge3mf(uri, name, importMode)
                            return@execute
                        }
                    }
                    val bytes = try { readModelWithinLimits(uri, extension) }
                    catch (e: Exception) {
                        val detail = e.message.orEmpty()
                        if (extension == "3mf" && (detail.contains("excede o limite seguro") || detail.contains("precisa descompactar"))) {
                            bridge.submitLarge3mf(uri, name, importMode)
                            return@execute
                        }
                        throw e
                    }
                    val b64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
                    val js = "window.loadModelFile(${JSONObject.quote(name)},${JSONObject.quote(b64)},${JSONObject.quote(importMode)})"
                    runOnUiThread { web.evaluateJavascript(js, null) }
                } catch (e: Exception) {
                    val message = e.message ?: "Falha ao ler o modelo."
                    runOnUiThread {
                        web.evaluateJavascript("window.onModelImportError(${JSONObject.quote(message)})", null)
                        toast(message.take(180))
                    }
                }
            }
            return
        }
        val bytes = contentResolver.openInputStream(uri)?.use { it.readBytes() }
            ?: run { toast("Não foi possível ler o arquivo selecionado."); return }
        if (bytes.isEmpty()) { toast("O arquivo selecionado está vazio."); return }
        if (requestCode == pickPhoto && name.substringAfterLast('.', "").lowercase() !in listOf("jpg","jpeg","png","webp")) {
            toast("Formato de imagem não suportado. Converta HEIC/HEIF para JPG ou PNG e tente novamente.")
            return
        }
        val b64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
        val mime = when (name.substringAfterLast('.', "").lowercase()) { "png" -> "image/png"; "webp" -> "image/webp"; else -> "image/jpeg" }
        val js = when (requestCode) { pickGcode -> "window.loadGcodeFile(${JSONObject.quote(name)},${JSONObject.quote(b64)})"; pickPhoto -> "window.loadPhotoFile(${JSONObject.quote(name)},${JSONObject.quote(b64)},${JSONObject.quote(mime)})"; else -> "window.loadModelFile(${JSONObject.quote(name)},${JSONObject.quote(b64)},\"replace\")" }
        web.evaluateJavascript(js, null)
    }

    /**
     * Bound memory before crossing the Android/WebView bridge. A 3MF is a ZIP package;
     * compressed size alone is insufficient, so inspect its central directory on disk
     * before allowing the WebView to allocate XML/mesh buffers.
     */
    private fun readModelWithinLimits(uri: Uri, extension: String): ByteArray {
        val maxCompressed = if (extension == "3mf") 16L * 1024 * 1024 else 32L * 1024 * 1024
        val reportedSize = contentResolver.openAssetFileDescriptor(uri, "r")?.use { it.length } ?: -1L
        if (reportedSize > maxCompressed) throw IllegalArgumentException(
            if (extension == "3mf") "Este 3MF tem ${(reportedSize / 1048576)} MB compactados. O limite seguro para abrir no celular é 16 MB; use uma cópia simplificada ou exporte as peças separadamente."
            else "O arquivo tem ${(reportedSize / 1048576)} MB. O limite seguro para importar no celular é 32 MB."
        )

        if (extension != "3mf") {
            val output = ByteArrayOutputStream()
            contentResolver.openInputStream(uri)?.use { input ->
                val buffer = ByteArray(64 * 1024)
                var total = 0L
                while (true) {
                    val count = input.read(buffer)
                    if (count < 0) break
                    total += count
                    if (total > maxCompressed) throw IllegalArgumentException("O arquivo excede o limite seguro de 32 MB para importação no celular.")
                    output.write(buffer, 0, count)
                }
            } ?: throw IllegalArgumentException("Não foi possível ler o arquivo selecionado.")
            return output.toByteArray()
        }

        val temp = File.createTempFile("fox3mf_", ".3mf", cacheDir)
        try {
            contentResolver.openInputStream(uri)?.use { input ->
                temp.outputStream().buffered().use { output ->
                    val buffer = ByteArray(64 * 1024)
                    var total = 0L
                    while (true) {
                        val count = input.read(buffer)
                        if (count < 0) break
                        total += count
                        if (total > maxCompressed) throw IllegalArgumentException("Este 3MF excede o limite seguro de 16 MB compactados para abrir no celular.")
                        output.write(buffer, 0, count)
                    }
                }
            } ?: throw IllegalArgumentException("Não foi possível ler o arquivo 3MF selecionado.")

            ZipFile(temp).use { zip ->
                val entries = zip.entries()
                var expandedTotal = 0L
                var entryCount = 0
                var hasModel = false
                while (entries.hasMoreElements()) {
                    val entry = entries.nextElement()
                    entryCount++
                    if (entryCount > 2000) throw IllegalArgumentException("O pacote 3MF tem itens demais para importar com segurança no celular.")
                    if (entry.name == "3D/3dmodel.model") hasModel = true
                    if (entry.size < 0) throw IllegalArgumentException("Não foi possível verificar o tamanho descompactado deste 3MF.")
                    expandedTotal += entry.size
                    if (expandedTotal > 48L * 1024 * 1024) throw IllegalArgumentException(
                        "Este 3MF precisa descompactar mais de 48 MB e excede a memória segura do visualizador Android. O arquivo original não foi alterado; exporte uma versão simplificada ou divida o projeto em partes menores."
                    )
                }
                if (!hasModel) throw IllegalArgumentException("O pacote não contém 3D/3dmodel.model e não é um 3MF válido para o Fox 3D Studio.")
            }
            return temp.readBytes()
        } finally {
            temp.delete()
        }
    }

    private fun queryName(uri: Uri): String? {
        return try { contentResolver.query(uri, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null } } catch (_: Exception) { null }
    }


    private fun readSecureValue(pref: String, alias: String): String? {
        val packedText = getSharedPreferences("secure_settings", MODE_PRIVATE).getString(pref, null) ?: return null
        val bytes = Base64.decode(packedText, Base64.DEFAULT)
        if (bytes.size < 13) return null
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val key = ks.getKey(alias, null) as? SecretKey ?: return null
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, bytes.copyOfRange(0, 12)))
        return String(cipher.doFinal(bytes.copyOfRange(12, bytes.size)), Charsets.UTF_8)
    }





    private fun geminiErrorMessage(code: Int, raw: String): String {
        val detail = try { JSONObject(raw).optJSONObject("error")?.optString("message")?.takeIf { it.isNotBlank() } ?: raw } catch (_: Exception) { raw }
        return when (code) {
            400 -> "Gemini HTTP 400: solicitação inválida. Confira o formato da imagem e os parâmetros. $detail"
            401, 403 -> "Gemini HTTP $code: chave inválida, sem permissão ou cota/billing não habilitados para este projeto. $detail"
            404 -> "Gemini HTTP 404: modelo $geminiModel não encontrado ou indisponível para esta chave/região. Confira os modelos liberados no Google AI Studio. $detail"
            429 -> "Gemini HTTP 429: limite gratuito temporário atingido. Aguarde e tente novamente. $detail"
            in 500..599 -> "Gemini HTTP $code: serviço do Google temporariamente indisponível. Tente novamente. $detail"
            else -> "Gemini HTTP $code: $detail"
        }
    }

    private fun enhanceTextPromptGemini(apiKey: String, prompt: String, style: String): String {
        val clean = prompt.trim()
        if (clean.isBlank() || clean.length > 900) throw Exception("Digite uma descrição de até 900 caracteres.")
        val instruction = "Reescreva a ideia a seguir como um prompt claro para gerar um único modelo 3D imprimível. Estilo desejado: $style. Descreva objeto completo, pose estável, volumes legíveis, detalhes proporcionais e sem cenário, sem texto, sem elementos flutuantes. Não invente marca/personagem protegido se não for necessário. Responda somente com o prompt final em português, até 900 caracteres. Ideia: $clean"
        val request = JSONObject().put("contents", org.json.JSONArray().put(JSONObject().put("parts", org.json.JSONArray().put(JSONObject().put("text", instruction))))).put("generationConfig", JSONObject().put("thinkingConfig", JSONObject().put("thinkingLevel", "LOW")))
            
        val conn = (URL("https://generativelanguage.googleapis.com/v1beta/models/$geminiModel:generateContent").openConnection() as HttpsURLConnection).apply {
            requestMethod = "POST"; doOutput = true; doInput = true; useCaches = false; connectTimeout = geminiConnectTimeoutMs; readTimeout = geminiReadTimeoutMs
            setRequestProperty("x-goog-api-key", apiKey); setRequestProperty("Content-Type", "application/json")
        }
        var requestStage = "conexão com Google AI Studio"
        try {
            conn.connect()
            requestStage = "envio da descrição ao Gemini"
            conn.outputStream.use { it.write(request.toString().toByteArray(Charsets.UTF_8)) }
            requestStage = "espera da resposta do Gemini"
            val code = conn.responseCode
            val raw = (if (code in 200..299) conn.inputStream else conn.errorStream)?.bufferedReader()?.use { it.readText() } ?: "{}"
            if (code !in 200..299) throw Exception(geminiErrorMessage(code, raw))
            val candidates = JSONObject(raw).optJSONArray("candidates") ?: throw Exception("Gemini não retornou descrição.")
            val parts = candidates.optJSONObject(0)?.optJSONObject("content")?.optJSONArray("parts")
            val result = if (parts == null) "" else (0 until parts.length()).mapNotNull { parts.optJSONObject(it)?.optString("text") }.joinToString("\n").trim()
            if (result.isBlank()) throw Exception("Gemini retornou descrição vazia ou bloqueada.")
            return result.take(1024)
        } catch (e: SocketTimeoutException) {
            throw Exception("Timeout durante $requestStage. A chave foi preservada; tente novamente e confira a conexão/cota do modelo $geminiModel.", e)
        } finally { conn.disconnect() }
    }












    private fun installOpenScadRuntime() {
        val js = File(runtimeDir, "openscad.js")
        val wasm = File(runtimeDir, "openscad.wasm")
        if (js.exists() && wasm.exists() && js.length() > 1000 && wasm.length() > 100000) return
        val url = URL("https://files.openscad.org/OpenSCAD-2026.10.15-WebAssembly-web.zip")
        val conn = (url.openConnection() as HttpsURLConnection).apply { connectTimeout = 20000; readTimeout = 90000 }
        val archive = File(cacheDir, "openscad-web.zip")
        conn.inputStream.use { input -> archive.outputStream().use { output -> input.copyTo(output) } }
        if (archive.length() < 500000) throw Exception("Download do runtime incompleto (${archive.length()} bytes)")
        runtimeDir.listFiles()?.forEach { it.deleteRecursively() }
        ZipInputStream(archive.inputStream().buffered()).use { zis ->
            var entry = zis.nextEntry
            while (entry != null) {
                val name = entry.name.replace("\\\\", "/")
                if (name.startsWith("/") || name.split('/').any { it == ".." }) throw Exception("Arquivo inválido no pacote OpenSCAD")
                val target = File(runtimeDir, name)
                if (entry.isDirectory) target.mkdirs() else {
                    target.parentFile?.mkdirs()
                    target.outputStream().use { out -> zis.copyTo(out) }
                }
                zis.closeEntry(); entry = zis.nextEntry
            }
        }
        archive.delete()
        if (!js.exists() || !wasm.exists()) {
            val foundJs = runtimeDir.walkTopDown().firstOrNull { it.isFile && it.name == "openscad.js" }
            if (foundJs != null && foundJs.parentFile != runtimeDir) {
                val folder = foundJs.parentFile!!
                folder.listFiles()?.forEach { it.copyTo(File(runtimeDir, it.name), overwrite = true) }
            }
        }
        if (!js.exists() || !wasm.exists()) throw Exception("Pacote baixado, mas openscad.js/openscad.wasm não foram encontrados")
    }

    private fun normalizePrinterIp(raw: String): String {
        val host = raw.trim().removePrefix("http://").removePrefix("https://").trimEnd('/')
        val octets = host.split('.')
        require(octets.size == 4 && octets.all { part -> part.isNotEmpty() && part.all { ch -> ch in '0'..'9' } }) { "Informe um endereço IPv4 local válido." }
        val n = octets.map { it.toIntOrNull() ?: -1 }
        require(n.all { it in 0..255 }) { "Endereço IPv4 inválido." }
        val privateLan = n[0] == 10 || (n[0] == 192 && n[1] == 168) || (n[0] == 172 && n[1] in 16..31)
        require(privateLan) { "Por segurança, a conexão HTTP só é permitida para IPs privados da rede local (10.x, 172.16–31.x ou 192.168.x)." }
        return host
    }

    private fun requestJson(ip: String, path: String, body: JSONObject): String {
        val host = normalizePrinterIp(ip)
        require(path == "/detail") { "Endpoint LAN não permitido." }
        val conn = (URL("http://$host:8898$path").openConnection() as HttpURLConnection)
        conn.requestMethod = "POST"; conn.connectTimeout = 8000; conn.readTimeout = 10000
        conn.doOutput = true; conn.setRequestProperty("Content-Type", "application/json")
        conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
        val stream = if (conn.responseCode in 200..299) conn.inputStream else conn.errorStream
        return stream.bufferedReader().use { it.readText() }
    }

    private fun upload(ip: String, serial: String, check: String, filename: String, bytes: ByteArray, printNow: Boolean, leveling: Boolean): String {
        val boundary = "----AD5XStudio${System.currentTimeMillis()}"
        val host = normalizePrinterIp(ip)
        val conn = URL("http://$host:8898/uploadGcode").openConnection() as HttpURLConnection
        conn.requestMethod = "POST"; conn.connectTimeout = 15000; conn.readTimeout = 120000; conn.doOutput = true
        conn.setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
        conn.setRequestProperty("serialNumber", serial); conn.setRequestProperty("checkCode", check)
        conn.setRequestProperty("fileSize", bytes.size.toString()); conn.setRequestProperty("printNow", printNow.toString())
        conn.setRequestProperty("levelingBeforePrint", leveling.toString()); conn.setRequestProperty("flowCalibration", "false")
        conn.setRequestProperty("useMatlStation", "false"); conn.setRequestProperty("gcodeToolCnt", "0")
        val safeName = filename.replace("\"", "_").replace("\r", "_").replace("\n", "_")
        conn.outputStream.use { out ->
            out.write("--$boundary\r\nContent-Disposition: form-data; name=\"gcodeFile\"; filename=\"$safeName\"\r\nContent-Type: application/octet-stream\r\n\r\n".toByteArray())
            out.write(bytes); out.write("\r\n--$boundary--\r\n".toByteArray())
        }
        val stream = if (conn.responseCode in 200..299) conn.inputStream else conn.errorStream
        return stream.bufferedReader().use { it.readText() }
    }

    private fun toast(message: String) = runOnUiThread { Toast.makeText(this, message, Toast.LENGTH_LONG).show() }
    override fun onDestroy() { web.destroy(); io.shutdown(); super.onDestroy() }
}
