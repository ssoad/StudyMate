package org.armorclub.studymate.ui.components

import android.content.Context
import android.view.MotionEvent
import android.webkit.WebView
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ExpandLess
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.HelpOutline
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.Lightbulb
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import org.armorclub.studymate.ui.theme.AppTheme
import org.armorclub.studymate.ui.theme.Radius

private sealed class PrepSegment {
    data class Markdown(val content: String) : PrepSegment()
    data class Directive(val name: String, val attrs: Map<String, String>, val body: String) : PrepSegment()
}

private sealed class MdBlock {
    data class Heading(val level: Int, val text: String) : MdBlock()
    data class Paragraph(val text: String) : MdBlock()
    data class BulletList(val items: List<String>, val ordered: Boolean) : MdBlock()
    data class Blockquote(val text: String) : MdBlock()
    data class CodeBlock(val lang: String, val code: String) : MdBlock()
    data class SvgDiagram(val svg: String) : MdBlock()
    data class Table(val headers: List<String>, val rows: List<List<String>>) : MdBlock()
    data object Divider : MdBlock()
}

private fun isSvgDiagramCode(lang: String, code: String): Boolean {
    val t = code.trim()
    return (lang.equals("svg", ignoreCase = true) || lang.isEmpty()) &&
        t.startsWith("<svg", ignoreCase = true) &&
        t.contains("</svg>", ignoreCase = true)
}

private fun sanitizeSvgMarkup(raw: String): String {
    var clean = raw.trim()
    val unsafeBlocks = listOf("script", "foreignObject", "iframe", "object", "embed", "style")
    for (tag in unsafeBlocks) {
        clean = clean.replace(Regex("""<$tag\b[^>]*>[\s\S]*?</$tag>""", RegexOption.IGNORE_CASE), "")
        clean = clean.replace(Regex("""<$tag\b[^>]*/?>""", RegexOption.IGNORE_CASE), "")
    }
    clean = clean.replace(Regex("""\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)""", RegexOption.IGNORE_CASE), "")
    clean = clean.replace(Regex("""\s(?:xlink:)?href\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')""", RegexOption.IGNORE_CASE), "")
    return clean
}

private fun parseSvgAspectRatio(svg: String): Float {
    val vbMatch = Regex("""viewBox\s*=\s*["']\s*[-\d.]+\s+[-\d.]+\s+([0-9.]+)\s+([0-9.]+)\s*["']""", RegexOption.IGNORE_CASE)
        .find(svg)
    if (vbMatch != null) {
        val w = vbMatch.groupValues[1].toFloatOrNull() ?: 0f
        val h = vbMatch.groupValues[2].toFloatOrNull() ?: 0f
        if (w > 0f && h > 0f) return (w / h).coerceIn(0.35f, 4.5f)
    }
    val wAttr = Regex("""\bwidth\s*=\s*["']([0-9.]+)""", RegexOption.IGNORE_CASE).find(svg)?.groupValues?.get(1)?.toFloatOrNull()
    val hAttr = Regex("""\bheight\s*=\s*["']([0-9.]+)""", RegexOption.IGNORE_CASE).find(svg)?.groupValues?.get(1)?.toFloatOrNull()
    if (wAttr != null && hAttr != null && hAttr > 0f) {
        return (wAttr / hAttr).coerceIn(0.35f, 4.5f)
    }
    return 16f / 9f
}

private fun Color.toCssHex(): String = String.format("#%06X", toArgb() and 0xFFFFFF)

private fun buildSvgHtml(svg: String, isDark: Boolean, inkHex: String, mutedHex: String): String {
    val netFill = "#4f5bd5"
    val netText = if (isDark) "#818cf8" else "#3b44a3"
    val net2Fill = "#0f766e"
    val net2Text = if (isDark) "#2dd4bf" else "#0f766e"
    val hostFill = if (isDark) "#f59e0b" else "#d97706"
    val hostText = if (isDark) "#fbbf24" else "#b45309"
    val okFill = if (isDark) "#22c55e" else "#16a34a"
    val badFill = if (isDark) "#f87171" else "#dc2626"
    val lineStroke = if (isDark) "#71717a" else "#94a3b8"
    val hostLineStroke = if (isDark) "#fbbf24" else "#d97706"
    val preStroke = if (isDark) "#a1a1aa" else "#64748b"

    return """<!doctype html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
<style>
  html, body { margin: 0; padding: 0; background: transparent; overflow: hidden; }
  svg { display: block; width: 100%; height: auto !important; color: $inkHex; font-family: sans-serif; }
  .f-ink { fill: $inkHex; }
  .f-on { fill: #ffffff; }
  .f-mute { fill: $mutedHex; }
  .f-net { fill: $netFill; }
  text.f-net { fill: $netText; }
  .f-net2 { fill: $net2Fill; }
  text.f-net2 { fill: $net2Text; }
  .f-host { fill: $hostFill; }
  text.f-host { fill: $hostText; }
  .f-ok { fill: $okFill; }
  .f-bad { fill: $badFill; }
  .f-line { fill: none; stroke: $lineStroke; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
  .f-hostline { fill: none; stroke: $hostLineStroke; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .f-pre { fill: none; stroke: $preStroke; }
  .f-mono { font-family: monospace; }
</style>
</head>
<body>$svg</body>
</html>"""
}

private class NonInterceptingSvgWebView(context: Context) : WebView(context) {
    override fun onTouchEvent(event: MotionEvent?): Boolean = false
    override fun onInterceptTouchEvent(ev: MotionEvent?): Boolean = false
}

private fun parseDirectiveAttrs(raw: String): Map<String, String> {
    val map = mutableMapOf<String, String>()
    val regex = Regex("""([a-zA-Z0-9_-]+)=(?:"([^"]*)"|'([^']*)'|([^\s]+))""")
    for (m in regex.findAll(raw)) {
        map[m.groupValues[1]] = m.groupValues[2].ifEmpty { m.groupValues[3].ifEmpty { m.groupValues[4] } }
    }
    return map
}

private fun splitPrepSegments(input: String): List<PrepSegment> {
    val lines = input.replace("\r\n", "\n").split("\n")
    val segments = mutableListOf<PrepSegment>()
    val mdBuf = mutableListOf<String>()
    var inCode = false
    var i = 0

    fun flushMd() {
        val joined = mdBuf.joinToString("\n").trim()
        if (joined.isNotEmpty()) segments += PrepSegment.Markdown(joined)
        mdBuf.clear()
    }

    while (i < lines.size) {
        val line = lines[i]
        if (line.trim().startsWith("```")) {
            inCode = !inCode
            mdBuf += line
            i++
            continue
        }
        if (!inCode) {
            val match = Regex("""^:::([a-zA-Z0-9_-]+)\s*(.*)$""").matchEntire(line.trimStart())
            if (match != null) {
                flushMd()
                val name = match.groupValues[1].lowercase()
                val attrs = parseDirectiveAttrs(match.groupValues[2])
                val bodyLines = mutableListOf<String>()
                i++
                var innerCode = false
                while (i < lines.size) {
                    val inner = lines[i]
                    if (inner.trim().startsWith("```")) {
                        innerCode = !innerCode
                        bodyLines += inner
                        i++
                        continue
                    }
                    if (!innerCode && inner.trim() == ":::") {
                        i++
                        break
                    }
                    bodyLines += inner
                    i++
                }
                segments += PrepSegment.Directive(name, attrs, bodyLines.joinToString("\n").trim())
                continue
            }
        }
        mdBuf += line
        i++
    }
    flushMd()
    return segments
}

private fun parseMdBlocks(md: String): List<MdBlock> {
    val lines = md.split("\n")
    val blocks = mutableListOf<MdBlock>()
    var i = 0

    while (i < lines.size) {
        val trimmed = lines[i].trim()
        if (trimmed.isEmpty()) {
            i++
            continue
        }
        if (trimmed.startsWith("```")) {
            val lang = trimmed.removePrefix("```").trim()
            val codeLines = mutableListOf<String>()
            i++
            while (i < lines.size && !lines[i].trim().startsWith("```")) {
                codeLines += lines[i]
                i++
            }
            if (i < lines.size) i++
            val joined = codeLines.joinToString("\n")
            if (isSvgDiagramCode(lang, joined)) {
                blocks += MdBlock.SvgDiagram(joined.trim())
            } else {
                blocks += MdBlock.CodeBlock(lang, joined)
            }
            continue
        }
        if (trimmed.startsWith("<svg", ignoreCase = true)) {
            val svgLines = mutableListOf(lines[i])
            if (!lines[i].contains("</svg>", ignoreCase = true)) {
                i++
                while (i < lines.size) {
                    svgLines += lines[i]
                    if (lines[i].contains("</svg>", ignoreCase = true)) {
                        i++
                        break
                    }
                    i++
                }
            } else {
                i++
            }
            val joinedSvg = svgLines.joinToString("\n").trim()
            if (joinedSvg.contains("</svg>", ignoreCase = true)) {
                blocks += MdBlock.SvgDiagram(joinedSvg)
            } else {
                blocks += MdBlock.CodeBlock("svg", joinedSvg)
            }
            continue
        }
        if (trimmed.matches(Regex("""^([-*_]){3,}$"""))) {
            blocks += MdBlock.Divider
            i++
            continue
        }
        val headingMatch = Regex("""^(#{1,4})\s+(.+)$""").matchEntire(trimmed)
        if (headingMatch != null) {
            blocks += MdBlock.Heading(headingMatch.groupValues[1].length, headingMatch.groupValues[2])
            i++
            continue
        }
        if (trimmed.contains("|") && i + 1 < lines.size &&
            lines[i + 1].trim().matches(Regex("""^\|?[\s:|-]+\|[\s:|-|]*$"""))
        ) {
            val splitCells = { row: String ->
                row.trim().removePrefix("|").removeSuffix("|").split("|").map { it.trim() }
            }
            val headers = splitCells(trimmed)
            i += 2
            val rows = mutableListOf<List<String>>()
            while (i < lines.size && lines[i].contains("|") && lines[i].isNotBlank()) {
                rows += splitCells(lines[i])
                i++
            }
            blocks += MdBlock.Table(headers, rows)
            continue
        }
        if (trimmed.startsWith(">")) {
            val quoteLines = mutableListOf<String>()
            while (i < lines.size && lines[i].trim().startsWith(">")) {
                quoteLines += lines[i].trim().removePrefix(">").trim()
                i++
            }
            blocks += MdBlock.Blockquote(quoteLines.joinToString("\n"))
            continue
        }
        if (trimmed.matches(Regex("""^([-*+]|\d+\.)\s+.*"""))) {
            val ordered = trimmed.first().isDigit()
            val items = mutableListOf<String>()
            while (i < lines.size && lines[i].trim().matches(Regex("""^([-*+]|\d+\.)\s+.*"""))) {
                items += lines[i].trim().replaceFirst(Regex("""^([-*+]|\d+\.)\s+"""), "")
                i++
            }
            blocks += MdBlock.BulletList(items, ordered)
            continue
        }
        val para = mutableListOf<String>()
        while (i < lines.size) {
            val cur = lines[i].trim()
            if (cur.isEmpty() || cur.startsWith("```") || cur.startsWith("#") ||
                cur.startsWith(">") || cur.startsWith("<svg", ignoreCase = true) ||
                cur.matches(Regex("""^([-*+]|\d+\.)\s+.*"""))
            ) break
            para += cur
            i++
        }
        if (para.isNotEmpty()) blocks += MdBlock.Paragraph(para.joinToString(" "))
    }
    return blocks
}

@Composable
private fun buildInlineFormattedText(raw: String, codeBg: Color, codeFg: Color): AnnotatedString {
    val clean = raw.replace(Regex("""\[([^\]]+)\]\([^)]+\)"""), "$1")
    return buildAnnotatedString {
        val tokenRegex = Regex("""(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)""")
        var cursor = 0
        for (match in tokenRegex.findAll(clean)) {
            if (match.range.first > cursor) {
                append(clean.substring(cursor, match.range.first))
            }
            val token = match.value
            when {
                token.startsWith("**") && token.endsWith("**") -> {
                    withStyle(SpanStyle(fontWeight = FontWeight.Bold)) {
                        append(token.substring(2, token.length - 2))
                    }
                }
                token.startsWith("`") && token.endsWith("`") -> {
                    withStyle(
                        SpanStyle(
                            fontFamily = FontFamily.Monospace,
                            background = codeBg,
                            color = codeFg
                        )
                    ) {
                        append(" ${token.substring(1, token.length - 1)} ")
                    }
                }
                token.startsWith("*") && token.endsWith("*") -> {
                    withStyle(SpanStyle(fontStyle = FontStyle.Italic)) {
                        append(token.substring(1, token.length - 1))
                    }
                }
                else -> append(token)
            }
            cursor = match.range.last + 1
        }
        if (cursor < clean.length) {
            append(clean.substring(cursor))
        }
    }
}

data class PrepOutlineHeading(val level: Int, val text: String)

fun extractPrepHeadings(markdown: String): List<PrepOutlineHeading> {
    val segments = splitPrepSegments(markdown)
    val result = mutableListOf<PrepOutlineHeading>()
    for (seg in segments) {
        if (seg !is PrepSegment.Markdown) continue
        val blocks = parseMdBlocks(seg.content)
        for (b in blocks) {
            if (b is MdBlock.Heading && b.level in 2..3) {
                result += PrepOutlineHeading(b.level, b.text)
            }
        }
    }
    return result
}

@Composable
fun PrepMarkdownView(
    markdown: String,
    modifier: Modifier = Modifier,
    fontScale: Float = 1f
) {
    val segments = remember(markdown) { splitPrepSegments(markdown) }
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        for (seg in segments) {
            when (seg) {
                is PrepSegment.Markdown -> MarkdownChunk(seg.content, fontScale = fontScale)
                is PrepSegment.Directive -> DirectiveCard(seg, fontScale = fontScale)
            }
        }
    }
}

@Composable
private fun MarkdownChunk(
    content: String,
    figureMaxWidthDp: Int? = null,
    fontScale: Float = 1f
) {
    val c = AppTheme.colors
    val blocks = remember(content) { parseMdBlocks(content) }
    val scale = fontScale.coerceIn(0.85f, 1.35f)
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        for (block in blocks) {
            when (block) {
                is MdBlock.Heading -> {
                    val style = when (block.level) {
                        1 -> MaterialTheme.typography.titleLarge.copy(
                            fontWeight = FontWeight.Bold,
                            fontSize = 20.sp * scale,
                            lineHeight = 27.sp * scale
                        )
                        2 -> MaterialTheme.typography.titleMedium.copy(
                            fontWeight = FontWeight.Bold,
                            fontSize = 17.sp * scale,
                            lineHeight = 24.sp * scale
                        )
                        else -> MaterialTheme.typography.titleSmall.copy(
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 15.sp * scale,
                            lineHeight = 21.sp * scale
                        )
                    }
                    Text(
                        text = buildInlineFormattedText(block.text, c.surfaceVariant, c.primary),
                        style = style,
                        color = c.textPrimary,
                        modifier = Modifier.padding(top = 6.dp)
                    )
                }
                is MdBlock.Paragraph -> {
                    Text(
                        text = buildInlineFormattedText(block.text, c.surfaceVariant, c.primary),
                        style = MaterialTheme.typography.bodyMedium.copy(
                            fontSize = 14.5.sp * scale,
                            lineHeight = 23.sp * scale
                        ),
                        color = c.textPrimary
                    )
                }
                is MdBlock.BulletList -> {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        block.items.forEachIndexed { idx, item ->
                            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top) {
                                Text(
                                    text = if (block.ordered) "${idx + 1}." else "•",
                                    color = c.primary,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 14.5.sp * scale,
                                    modifier = Modifier.width(if (block.ordered) 22.dp else 16.dp)
                                )
                                Text(
                                    text = buildInlineFormattedText(item, c.surfaceVariant, c.primary),
                                    style = MaterialTheme.typography.bodyMedium.copy(
                                        fontSize = 14.5.sp * scale,
                                        lineHeight = 22.sp * scale
                                    ),
                                    color = c.textPrimary,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }
                    }
                }
                is MdBlock.Blockquote -> {
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(Radius.control))
                            .background(c.surfaceVariant.copy(alpha = 0.6f))
                            .border(1.dp, c.cardBorder, RoundedCornerShape(Radius.control))
                            .padding(10.dp)
                    ) {
                        Text(
                            text = buildInlineFormattedText(block.text, c.surface, c.primary),
                            style = MaterialTheme.typography.bodySmall.copy(
                                fontSize = 13.sp * scale,
                                lineHeight = 20.sp * scale
                            ),
                            color = c.textSecondary
                        )
                    }
                }
                is MdBlock.SvgDiagram -> {
                    val sanitized = remember(block.svg) { sanitizeSvgMarkup(block.svg) }
                    val ratio = remember(sanitized) { parseSvgAspectRatio(sanitized) }
                    val inkHex = c.textPrimary.toCssHex()
                    val mutedHex = c.textMuted.toCssHex()
                    val html = remember(sanitized, c.isDark, inkHex, mutedHex) {
                        buildSvgHtml(sanitized, c.isDark, inkHex, mutedHex)
                    }
                    val maxW = (figureMaxWidthDp?.takeIf { it > 120 } ?: 520).dp
                    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                        AndroidView(
                            modifier = Modifier
                                .widthIn(max = maxW)
                                .fillMaxWidth()
                                .aspectRatio(ratio),
                            factory = { ctx ->
                                NonInterceptingSvgWebView(ctx).apply {
                                    setBackgroundColor(android.graphics.Color.TRANSPARENT)
                                    isVerticalScrollBarEnabled = false
                                    isHorizontalScrollBarEnabled = false
                                    isClickable = false
                                    isFocusable = false
                                    isLongClickable = false
                                    settings.javaScriptEnabled = false
                                    settings.allowFileAccess = false
                                    settings.allowContentAccess = false
                                    settings.loadWithOverviewMode = false
                                    settings.useWideViewPort = false
                                    tag = ""
                                }
                            },
                            update = { wv ->
                                if (wv.tag != html) {
                                    wv.tag = html
                                    wv.loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
                                }
                            },
                            onRelease = { it.destroy() }
                        )
                    }
                }
                is MdBlock.CodeBlock -> {
                    Column(
                        Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(Radius.control))
                            .background(Color(0xFF101218))
                            .border(1.dp, c.cardBorder, RoundedCornerShape(Radius.control))
                    ) {
                        if (block.lang.isNotEmpty()) {
                            Text(
                                text = block.lang.uppercase(),
                                style = MaterialTheme.typography.labelSmall,
                                color = Color(0xFF94A3B8),
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                            )
                            Hairline()
                        }
                        Box(
                            Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState())
                                .padding(10.dp)
                        ) {
                            Text(
                                text = block.code,
                                fontFamily = FontFamily.Monospace,
                                fontSize = 12.sp,
                                lineHeight = 18.sp,
                                color = Color(0xFFE2E8F0)
                            )
                        }
                    }
                }
                is MdBlock.Table -> {
                    Column(
                        Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(Radius.control))
                            .border(1.dp, c.cardBorder, RoundedCornerShape(Radius.control))
                            .horizontalScroll(rememberScrollState())
                    ) {
                        Row(
                            Modifier
                                .background(c.surfaceVariant)
                                .padding(vertical = 8.dp, horizontal = 10.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            block.headers.forEach { h ->
                                Text(
                                    text = h,
                                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                                    color = c.textPrimary,
                                    modifier = Modifier.width(120.dp)
                                )
                            }
                        }
                        block.rows.forEach { row ->
                            Hairline()
                            Row(
                                Modifier
                                    .background(c.surface)
                                    .padding(vertical = 7.dp, horizontal = 10.dp),
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                block.headers.indices.forEach { idx ->
                                    Text(
                                        text = row.getOrElse(idx) { "" },
                                        style = MaterialTheme.typography.bodySmall,
                                        color = c.textSecondary,
                                        modifier = Modifier.width(120.dp)
                                    )
                                }
                            }
                        }
                    }
                }
                MdBlock.Divider -> Hairline(Modifier.padding(vertical = 4.dp))
            }
        }
    }
}

@Composable
private fun DirectiveCard(block: PrepSegment.Directive, fontScale: Float = 1f) {
    val c = AppTheme.colors
    val name = block.name
    val attrs = block.attrs
    val body = block.body

    if (name == "check") {
        var selected by remember(body) { mutableStateOf<Int?>(null) }
        val lines = remember(body) { body.split("\n").map { it.trim() }.filter { it.isNotEmpty() } }
        val options = remember(lines) {
            lines.filter { it.startsWith("-") || it.startsWith("*") }.map { line ->
                val content = line.removePrefix("-").removePrefix("*").trim()
                val correct = content.contains("(✓)") || content.contains("[✓]")
                content.replace("(✓)", "").replace("[✓]", "").trim() to correct
            }
        }
        val prompt = attrs["q"] ?: lines.firstOrNull { !it.startsWith("-") && !it.startsWith("*") }.orEmpty()

        Column(
            Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(Radius.card))
                .background(c.primaryContainer.copy(alpha = 0.45f))
                .border(1.dp, c.primary.copy(alpha = 0.35f), RoundedCornerShape(Radius.card))
                .padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Icon(Icons.Outlined.HelpOutline, null, tint = c.primary, modifier = Modifier.size(16.dp))
                Text("QUICK CHECK", style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold), color = c.primary)
            }
            if (prompt.isNotEmpty()) {
                Text(prompt, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold), color = c.textPrimary)
            }
            options.forEachIndexed { idx, (label, isRight) ->
                val isPicked = selected == idx
                val bg = when {
                    selected == null -> c.surface
                    isRight -> c.successContainer
                    isPicked -> c.errorContainer
                    else -> c.surface
                }
                val brd = when {
                    selected == null -> c.cardBorder
                    isRight -> c.success
                    isPicked -> c.error
                    else -> c.cardBorder
                }
                Box(
                    Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(Radius.control))
                        .background(bg)
                        .border(1.dp, brd, RoundedCornerShape(Radius.control))
                        .clickable { selected = idx }
                        .padding(10.dp)
                ) {
                    Text(label, style = MaterialTheme.typography.bodySmall, color = c.textPrimary)
                }
            }
        }
        return
    }

    if (name == "reveal") {
        var expanded by remember { mutableStateOf(false) }
        Column(
            Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(Radius.card))
                .background(c.surfaceVariant.copy(alpha = 0.55f))
                .border(1.dp, c.cardBorder, RoundedCornerShape(Radius.card))
                .clickable { expanded = !expanded }
                .padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                Text(attrs["title"] ?: "Tap to Reveal Explanation", style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                Icon(if (expanded) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore, null, tint = c.textMuted)
            }
            if (expanded) MarkdownChunk(body, fontScale = fontScale)
        }
        return
    }

    if (name == "figure" || name == "widget") {
        val maxW = attrs["maxw"]?.toIntOrNull()
        val hasSvg = body.contains("<svg", ignoreCase = true)
        val caption = attrs["caption"]?.takeIf { it.isNotBlank() }
            ?: if (!hasSvg) attrs["alt"]?.takeIf { it.isNotBlank() } else null
        Column(
            Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(Radius.card))
                .background(c.surface)
                .border(1.dp, c.cardBorder, RoundedCornerShape(Radius.card))
                .padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (name == "widget" && !attrs["title"].isNullOrBlank()) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(Icons.Outlined.AutoAwesome, null, tint = c.primary, modifier = Modifier.size(15.dp))
                    Text(
                        attrs["title"].orEmpty(),
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                        color = c.primary
                    )
                }
            }
            if (body.isNotBlank()) {
                MarkdownChunk(body, figureMaxWidthDp = maxW, fontScale = fontScale)
            }
            if (!caption.isNullOrBlank()) {
                Text(
                    text = caption,
                    style = MaterialTheme.typography.bodySmall,
                    color = c.textMuted,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }
        return
    }

    val (bg, brd, fg, icon, defaultLabel) = when (name) {
        "trap" -> Quint(c.warningContainer.copy(alpha = 0.7f), c.warning.copy(alpha = 0.45f), c.warning, Icons.Outlined.WarningAmber, "Exam Trap")
        "mnemonic" -> Quint(c.primaryContainer.copy(alpha = 0.55f), c.primary.copy(alpha = 0.4f), c.primary, Icons.Outlined.Lightbulb, "Memory Aid")
        "shortcut", "steps", "recap" -> Quint(c.successContainer.copy(alpha = 0.65f), c.success.copy(alpha = 0.4f), c.success, Icons.Outlined.CheckCircle, name.uppercase())
        else -> Quint(c.surfaceVariant.copy(alpha = 0.6f), c.cardBorder, c.textSecondary, Icons.Outlined.Info, attrs["title"] ?: name.uppercase())
    }

    Column(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(Radius.card))
            .background(bg)
            .border(1.dp, brd, RoundedCornerShape(Radius.card))
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Icon(icon, null, tint = fg, modifier = Modifier.size(16.dp))
            Text(attrs["title"] ?: defaultLabel, style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold), color = fg)
        }
        MarkdownChunk(body, fontScale = fontScale)
    }
}

private data class Quint<A, B, C, D, E>(val a: A, val b: B, val c: C, val d: D, val e: E)
