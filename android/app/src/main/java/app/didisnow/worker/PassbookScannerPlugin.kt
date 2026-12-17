package app.didisnow.worker

import android.app.Activity
import android.content.ClipData
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import android.media.ExifInterface
import android.net.Uri
import android.provider.MediaStore
import android.os.SystemClock
import android.util.Log
import android.webkit.WebView
import androidx.activity.result.ActivityResult
import androidx.core.content.FileProvider
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.google.android.gms.tasks.Tasks
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.TextRecognizer
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/** Bundled on-device recognition: no network, uploads or saved bank data; metadata-only local logs. */
@CapacitorPlugin(name = "PassbookScanner")
class PassbookScannerPlugin : Plugin() {
    private val executor = Executors.newSingleThreadExecutor()
    private var photo: File? = null
    private var photoUri: Uri? = null
    private var busy = false
    private var scanDeadline = 0L
    private data class Reading(val text: String, val lines: JSArray)

    override fun load() {
        // Remove a cache photo left by process death. Never touch gallery originals.
        File(context.cacheDir, "passbook-scan").listFiles()?.forEach { it.delete() }
    }

    private fun cleanup() {
        photoUri?.let { context.revokeUriPermission(it, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION) }
        photo?.delete(); photo = null; photoUri = null; busy = false
    }

    @PluginMethod
    fun scan(call: PluginCall) {
        if (busy) { call.reject("busy"); return }
        val source = call.getString("source")
        if (source != "camera" && source != "gallery") { call.reject("invalid_source"); return }
        busy = true
        try {
            val intent = if (source == "camera") {
                val dir = File(context.cacheDir, "passbook-scan").apply { mkdirs() }
                val file = File.createTempFile("scan-", ".jpg", dir)
                photo = file
                val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
                photoUri = uri
                Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                    putExtra(MediaStore.EXTRA_OUTPUT, uri)
                    clipData = ClipData.newRawUri("passbook", uri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                }
            } else Intent(Intent.ACTION_GET_CONTENT).apply {
                type = "image/*"; addCategory(Intent.CATEGORY_OPENABLE)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            startActivityForResult(call, intent, "imageSelected")
        } catch (_: Exception) { cleanup(); call.reject("unavailable") }
    }

    @ActivityCallback
    private fun imageSelected(call: PluginCall?, result: ActivityResult) {
        if (call == null) { cleanup(); return }
        if (result.resultCode != Activity.RESULT_OK) { cleanup(); call.reject("cancelled"); return }
        val uri = photoUri ?: result.data?.data
        if (uri == null) { cleanup(); call.reject("invalid_image"); return }
        executor.execute {
            val owned = ArrayList<Bitmap>()
            var recognizer: TextRecognizer? = null
            val started = SystemClock.elapsedRealtime()
            scanDeadline = started + 90000L
            // Fixed metadata only. Never include URI, filename, text, image or exception messages.
            val diagnostic = JSObject().apply {
                put("scanner_revision", 2); put("source", call.getString("source"))
                put("version", BuildConfig.VERSION_NAME); put("build", BuildConfig.VERSION_CODE)
                put("platform", "android")
                put("webview", if (android.os.Build.VERSION.SDK_INT >= 26) WebView.getCurrentWebViewPackage()?.versionName ?: "unknown" else "unknown")
                put("conversion", false); put("initialized", false)
            }
            try {
                val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
                if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw IllegalArgumentException()
                diagnostic.put("width", bounds.outWidth); diagnostic.put("height", bounds.outHeight)
                diagnostic.put("format", bounds.outMimeType?.takeIf { it in listOf("image/jpeg", "image/png", "image/webp", "image/heif", "image/heic") } ?: "other")
                diagnostic.put("bytes", runCatching { context.contentResolver.openAssetFileDescriptor(uri, "r")?.use { it.length } ?: -1 }.getOrDefault(-1))
                var sample = 1
                // Avoid discarding half the pixels of a 2401–3200px gallery photo before resizing.
                while (maxOf(bounds.outWidth, bounds.outHeight) / sample > 3200) sample *= 2
                val options = BitmapFactory.Options().apply { inSampleSize = sample }
                val decoded = context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) }
                    ?: throw IllegalArgumentException()
                owned.add(decoded)
                val orientation = runCatching { context.contentResolver.openInputStream(uri)?.use {
                    ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
                } ?: ExifInterface.ORIENTATION_NORMAL }.getOrDefault(ExifInterface.ORIENTATION_NORMAL)
                val exifTurn = when (orientation) {
                    ExifInterface.ORIENTATION_ROTATE_90 -> 90
                    ExifInterface.ORIENTATION_ROTATE_180 -> 180
                    ExifInterface.ORIENTATION_ROTATE_270 -> 270
                    else -> 0
                }
                val scale = PassbookOcrRules.targetScale(decoded.width, decoded.height)
                val mirrored = if (orientation in listOf(ExifInterface.ORIENTATION_FLIP_HORIZONTAL, ExifInterface.ORIENTATION_FLIP_VERTICAL,
                        ExifInterface.ORIENTATION_TRANSPOSE, ExifInterface.ORIENTATION_TRANSVERSE)) {
                    val matrix = Matrix().apply { preScale(-1f, 1f) }
                    Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true).also { owned.add(it) }
                } else decoded
                val correctedTurn = when (orientation) {
                    ExifInterface.ORIENTATION_FLIP_VERTICAL -> 180
                    ExifInterface.ORIENTATION_TRANSPOSE -> 270
                    ExifInterface.ORIENTATION_TRANSVERSE -> 90
                    else -> exifTurn
                }
                val upright = transform(mirrored, correctedTurn, scale)
                diagnostic.put("conversion", true)
                if (upright !== decoded) { if (!owned.contains(upright)) owned.add(upright); decoded.recycle() }
                val reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS).also { recognizer = it }
                diagnostic.put("initialized", true)
                // A portrait photo may be a sideways cheque: keep the orientation that reads best.
                var bestTurn = 0
                var bestText = ""
                var bestReading = Reading("", JSArray())
                for (turn in PassbookOcrRules.turnsToTry(upright.width, upright.height)) {
                    val image = if (turn == 0) upright else transform(upright, turn, 1f).also { owned.add(it) }
                    val observed = read(reader, image)
                    val text = observed.text
                    if (bestText.isEmpty() || PassbookOcrRules.readableScore(text) > PassbookOcrRules.readableScore(bestText)) {
                        bestTurn = turn; bestText = text; bestReading = observed
                    }
                    if (image !== upright) { image.recycle(); owned.remove(image) }
                    if (PassbookOcrRules.hasAccountSection(bestText)) break
                }
                // Second reading: grey, high-contrast copy that fades blue/green security patterns.
                val turned = if (bestTurn == 0) upright else transform(upright, bestTurn, 1f).also { owned.add(it) }
                val enhanced = enhance(turned).also { owned.add(it) }
                // A gentler contrast pass preserves faded print that the strong pass may clip.
                val gentle = enhance(turned, 1.2f).also { owned.add(it) }
                val readings = arrayListOf(bestReading, read(reader, enhanced), read(reader, gentle))
                enhanced.recycle(); owned.remove(enhanced)
                gentle.recycle(); owned.remove(gentle)
                // Re-read the neutral account paper without the colourful cover dominating layout.
                val band = paperBand(turned)
                if (band != null) {
                    owned.add(band)
                    readings.add(read(reader, band))
                    val cleanBand = enhance(band, 1.2f).also { owned.add(it) }
                    readings.add(read(reader, cleanBand))
                }
                val result = JSObject()
                result.put("text", bestText)
                result.put("texts", JSArray().apply { readings.forEach { put(it.text) } })
                result.put("readings", JSArray().apply { readings.forEach { put(JSObject().apply { put("text", it.text); put("lines", it.lines) }) } })
                diagnostic.put("duration_ms", SystemClock.elapsedRealtime() - started)
                diagnostic.put("code", "ok"); result.put("diagnostic", diagnostic)
                // Release native busy before resolving, so an immediate explicit retry is safe.
                cleanup()
                Log.d("PassbookScan", diagnostic.toString())
                call.resolve(result)
            } catch (_: Exception) { diagnostic.put("code", "scan_failed"); cleanup(); call.reject("scan_failed") }
            catch (_: OutOfMemoryError) { diagnostic.put("code", "image_memory"); cleanup(); call.reject("scan_failed") }
            finally {
                diagnostic.put("duration_ms", SystemClock.elapsedRealtime() - started)
                if (diagnostic.getString("code") != "ok") Log.d("PassbookScan", diagnostic.toString())
                recognizer?.close()
                owned.forEach { if (!it.isRecycled) it.recycle() }
            }
        }
    }

    private fun read(reader: TextRecognizer, bitmap: Bitmap): Reading {
        val remaining = scanDeadline - SystemClock.elapsedRealtime()
        if (remaining <= 0) throw java.util.concurrent.TimeoutException()
        return linesOf(Tasks.await(reader.process(InputImage.fromBitmap(bitmap, 0)), minOf(30000L, remaining), TimeUnit.MILLISECONDS))
    }

    private fun linesOf(text: Text): Reading {
        val out = ArrayList<String>()
        val evidence = JSArray()
        // ML Kit block order is not reading order: values may sit in a separate block.
        val lines = text.textBlocks.flatMap { it.lines }.sortedWith(compareBy({ it.boundingBox?.top ?: 0 }, { it.boundingBox?.left ?: 0 }))
        val rows = ArrayList<MutableList<Text.Line>>()
        for (line in lines) {
            val box = line.boundingBox
            val row = rows.lastOrNull()
            val previous = row?.firstOrNull()?.boundingBox
            val overlap = if (box != null && previous != null) minOf(box.bottom, previous.bottom) - maxOf(box.top, previous.top) else 0
            if (box != null && previous != null && overlap >= minOf(box.height(), previous.height()) * .5f) row!!.add(line)
            else rows.add(mutableListOf(line))
        }
        for (row in rows) {
            val words = row.flatMap { it.elements }.map { element ->
                val box = element.boundingBox
                PassbookOcrRules.Word(element.text, box?.left ?: 0, box?.right ?: 0)
            }
            val segments = PassbookOcrRules.splitWideGaps(words, row.maxOfOrNull { it.boundingBox?.height() ?: 0 } ?: 0)
            // Weakest word is conservative; repeated passes never increase confidence.
            val confidence = row.flatMap { it.elements }.minOfOrNull { it.confidence } ?: 0f
            out.addAll(segments)
            segments.forEach { segment -> evidence.put(JSObject().apply {
                put("text", segment); put("confidence", if (confidence.isFinite() && confidence in 0f..1f) confidence * 100 else 0f)
            }) }
        }
        return Reading(out.joinToString("\n"), evidence)
    }

    private fun paperBand(src: Bitmap): Bitmap? {
        val rows = (0 until src.height step 24).map { y ->
            var neutral = 0; var count = 0
            for (yy in y until minOf(y + 24, src.height) step 4) for (x in 0 until src.width step 4) {
                val pixel = src.getPixel(x, yy)
                val r = android.graphics.Color.red(pixel); val g = android.graphics.Color.green(pixel); val b = android.graphics.Color.blue(pixel)
                if (minOf(r, g, b) > 170 && maxOf(r, g, b) - minOf(r, g, b) < 35) neutral++
                count++
            }
            neutral.toFloat() / maxOf(count, 1)
        }
        var start = rows.size - 1
        while (start >= 0 && rows[start] > .65f) start--
        start++
        if (start < 2 || start >= rows.size || rows.size - start < rows.size * .3f || rows.take(start).average() > .35) return null
        val y = maxOf(0, start * 24 - 24)
        return Bitmap.createBitmap(src, 0, y, src.width, src.height - y)
    }

    private fun transform(src: Bitmap, turn: Int, scale: Float): Bitmap {
        if (turn == 0 && scale == 1f) return src
        val matrix = Matrix().apply { postScale(scale, scale); postRotate(turn.toFloat()) }
        return Bitmap.createBitmap(src, 0, 0, src.width, src.height, matrix, true)
    }

    private fun enhance(src: Bitmap, c: Float = 1.6f): Bitmap {
        val out = Bitmap.createBitmap(src.width, src.height, Bitmap.Config.ARGB_8888)
        val t = (-0.5f * c + 0.5f) * 255f
        val r = 0.6f * c; val g = 0.3f * c; val b = 0.1f * c
        val matrix = ColorMatrix(floatArrayOf(r, g, b, 0f, t, r, g, b, 0f, t, r, g, b, 0f, t, 0f, 0f, 0f, 1f, 0f))
        Canvas(out).drawBitmap(src, 0f, 0f, Paint().apply { colorFilter = ColorMatrixColorFilter(matrix) })
        return out
    }

    override fun handleOnDestroy() { cleanup(); executor.shutdown(); super.handleOnDestroy() }
}