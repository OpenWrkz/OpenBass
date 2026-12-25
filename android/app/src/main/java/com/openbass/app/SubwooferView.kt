package com.openbass.app

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.*
import android.util.AttributeSet
import android.view.View
import android.view.animation.AccelerateDecelerateInterpolator
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/**
 * High-End Apple-styled Subwoofer Visualizer.
 *
 * Renders a physical multi-layered audio driver:
 * 1. Radiating acoustic shockwave rings (expanding sound pressure field)
 * 2. Machined aluminum bezel with subtle accent notches
 * 3. 3D rubber roll surround edge with depth shadows
 * 4. Concentric ribbed carbon-fiber cone
 * 5. Inverted/convex dome dust cap with specular highlights
 * 6. Dynamic spring excursion physics driven by active bass level
 * 7. Specialized "Earbreak" Red Jitter / Static Mode when pushed to 15/10
 */
class SubwooferView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : View(context, attrs, defStyleAttr) {

    private var isBoostEnabled = false
    private var bassLevel = 600 // 0 - 1500
    private var isEarbreak = false

    // Animation state
    private var excursionProgress = 0f
    private var pulseAnimator: ValueAnimator? = null
    private val waveRings = FloatArray(4) { 0f } // 4 staggered acoustic wavefronts

    // Paints
    private val paintBezel = Paint(Paint.ANTI_ALIAS_FLAG)
    private val paintSurround = Paint(Paint.ANTI_ALIAS_FLAG)
    private val paintCone = Paint(Paint.ANTI_ALIAS_FLAG)
    private val paintConeRibs = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 1.5f
    }
    private val paintDustCap = Paint(Paint.ANTI_ALIAS_FLAG)
    private val paintSpecular = Paint(Paint.ANTI_ALIAS_FLAG)
    private val paintGlow = Paint(Paint.ANTI_ALIAS_FLAG)
    private val paintWaveRing = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
    }

    private val colorCyan = Color.parseColor("#4FD1E8")
    private val colorCrimson = Color.parseColor("#F87171")
    private val colorCrimsonGlow = Color.parseColor("#F87171")

    init {
        setupAnimator()
    }

    private fun setupAnimator() {
        pulseAnimator = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = if (isEarbreak) 480 else 850 // Violent fast pulse in Earbreak mode
            repeatCount = ValueAnimator.INFINITE
            repeatMode = ValueAnimator.RESTART
            interpolator = AccelerateDecelerateInterpolator()
            addUpdateListener { animator ->
                val fraction = animator.animatedFraction
                // Subwoofer punch wave: fast forward kick, slow resonant return with sub harmonic
                excursionProgress = if (fraction < 0.35f) {
                    sin(fraction / 0.35f * (Math.PI / 2)).toFloat()
                } else {
                    val returnFrac = (fraction - 0.35f) / 0.65f
                    (1f - returnFrac) * (0.85f + 0.15f * sin(returnFrac * Math.PI * 4).toFloat())
                }

                // Advance shockwave ripples
                waveRings[0] = fraction
                waveRings[1] = (fraction + 0.25f) % 1f
                waveRings[2] = (fraction + 0.50f) % 1f
                waveRings[3] = (fraction + 0.75f) % 1f

                invalidate()
            }
        }
    }

    fun setBoostState(enabled: Boolean, level: Int) {
        this.isBoostEnabled = enabled
        this.bassLevel = level
        val newEarbreak = enabled && (level >= 1500)

        if (this.isEarbreak != newEarbreak) {
            this.isEarbreak = newEarbreak
            pulseAnimator?.duration = if (newEarbreak) 480 else 850
        }

        if (enabled && (pulseAnimator?.isRunning != true)) {
            pulseAnimator?.start()
        } else if (!enabled && (pulseAnimator?.isRunning == true)) {
            pulseAnimator?.cancel()
            excursionProgress = 0f
            invalidate()
        } else {
            invalidate()
        }
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)

        val rawCx = width / 2f
        val rawCy = height / 2f

        // High-Energy Static Jitter in Earbreak Mode
        val jitterX = if (isEarbreak && isBoostEnabled) {
            ((Math.random().toFloat() - 0.5f) * 12f * (0.4f + excursionProgress * 0.6f))
        } else 0f
        val jitterY = if (isEarbreak && isBoostEnabled) {
            ((Math.random().toFloat() - 0.5f) * 12f * (0.4f + excursionProgress * 0.6f))
        } else 0f

        val cx = rawCx + jitterX
        val cy = rawCy + jitterY

        val maxRadius = min(rawCx, rawCy) * 0.92f
        val ratio = (bassLevel / 1000f).coerceIn(0f, 1.5f)
        
        // Massive physical driver displacement in Earbreak
        val maxExcursionScale = if (isBoostEnabled) {
            if (isEarbreak) {
                1.0f + (0.24f * excursionProgress)
            } else {
                1.0f + ((ratio.coerceAtMost(1f)) * 0.14f * excursionProgress)
            }
        } else {
            1.0f
        }

        val speakerRadius = maxRadius * 0.72f
        val activeColor = if (isEarbreak) colorCrimson else colorCyan

        // 1. Draw Acoustic Shockwave Wavefronts (Behind speaker)
        if (isBoostEnabled && ratio > 0) {
            for (ringFraction in waveRings) {
                val ringRadius = speakerRadius + (maxRadius - speakerRadius) * ringFraction
                val maxAlpha = if (isEarbreak) 240 else 160
                val alpha = ((1f - ringFraction) * maxAlpha * (ratio.coerceAtMost(1f))).toInt().coerceIn(0, 255)
                
                paintWaveRing.color = activeColor
                paintWaveRing.alpha = alpha
                paintWaveRing.strokeWidth = if (isEarbreak) {
                    4.0f * (1f - ringFraction * 0.4f)
                } else {
                    2.5f * (1f - ringFraction * 0.5f)
                }

                // Random jagged static crackle on rings during Earbreak
                if (isEarbreak) {
                    val staticOffset = (Math.random().toFloat() - 0.5f) * 6f
                    canvas.drawCircle(cx, cy, (ringRadius + staticOffset).coerceAtLeast(0f), paintWaveRing)
                } else {
                    canvas.drawCircle(cx, cy, ringRadius, paintWaveRing)
                }
            }
        }

        // 2. Ambient Driver Glow / Backlight Plasma Halo
        if (isBoostEnabled) {
            val glowRadius = speakerRadius * (if (isEarbreak) 1.25f else 1.12f)
            if (isEarbreak) {
                paintGlow.shader = RadialGradient(
                    cx, cy, glowRadius,
                    intArrayOf(Color.argb(140, 248, 113, 113), Color.argb(45, 248, 113, 113), Color.TRANSPARENT),
                    floatArrayOf(0.4f, 0.85f, 1.0f),
                    Shader.TileMode.CLAMP
                )
            } else {
                paintGlow.shader = RadialGradient(
                    cx, cy, glowRadius,
                    intArrayOf(Color.argb(80, 79, 209, 232), Color.argb(20, 79, 209, 232), Color.TRANSPARENT),
                    floatArrayOf(0.5f, 0.85f, 1.0f),
                    Shader.TileMode.CLAMP
                )
            }
            canvas.drawCircle(cx, cy, glowRadius, paintGlow)
        }

        // 3. Outer Aluminum Machined Chassis Bezel
        val bezelRadius = speakerRadius * 1.04f
        paintBezel.shader = RadialGradient(
            cx, cy, bezelRadius,
            intArrayOf(Color.parseColor("#1C1C24"), Color.parseColor("#14141A"), Color.parseColor("#0C0C10")),
            floatArrayOf(0.7f, 0.92f, 1.0f),
            Shader.TileMode.CLAMP
        )
        canvas.drawCircle(cx, cy, bezelRadius, paintBezel)

        // Bezel accent rim stroke
        val paintBezelStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 1.5f
            color = when {
                !isBoostEnabled -> Color.parseColor("#282834")
                isEarbreak -> Color.argb(200, 248, 113, 113)
                else -> Color.argb(120, 79, 209, 232)
            }
        }
        canvas.drawCircle(cx, cy, bezelRadius, paintBezelStroke)

        // 4. Outer Mounting Bolt Notches (Apple precision hardware look)
        val boltPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#2C2C38")
        }
        for (i in 0 until 8) {
            val angle = i * (Math.PI / 4)
            val boltDistance = speakerRadius * 1.00f
            val bx = cx + (boltDistance * cos(angle)).toFloat()
            val by = cy + (boltDistance * sin(angle)).toFloat()
            canvas.drawCircle(bx, by, 3f, boltPaint)
        }

        // 5. Rubber Roll Surround (Excursion Flex Edge)
        val surroundOuter = speakerRadius * 0.96f
        val surroundInner = speakerRadius * 0.82f * maxExcursionScale
        paintSurround.shader = RadialGradient(
            cx, cy, surroundOuter,
            intArrayOf(Color.parseColor("#0F0F14"), Color.parseColor("#242430"), Color.parseColor("#0A0A0E")),
            floatArrayOf(0.0f, 0.85f, 1.0f),
            Shader.TileMode.CLAMP
        )
        canvas.drawCircle(cx, cy, surroundOuter, paintSurround)

        // 6. Textured Composite Woofer Cone (Diaphragm)
        val coneRadius = surroundInner
        val coneDark = Color.parseColor("#08080C")
        val coneMid = when {
            !isBoostEnabled -> Color.parseColor("#111116")
            isEarbreak -> Color.parseColor("#250E12")
            else -> Color.parseColor("#131720")
        }
        val coneLight = when {
            !isBoostEnabled -> Color.parseColor("#181820")
            isEarbreak -> Color.parseColor("#38141B")
            else -> Color.parseColor("#1A2030")
        }

        paintCone.shader = RadialGradient(
            cx - coneRadius * 0.25f, cy - coneRadius * 0.25f, coneRadius * 1.3f,
            intArrayOf(coneLight, coneMid, coneDark),
            floatArrayOf(0f, 0.6f, 1f),
            Shader.TileMode.CLAMP
        )
        canvas.drawCircle(cx, cy, coneRadius, paintCone)

        // Concentric acoustic ribs on cone
        paintConeRibs.color = when {
            !isBoostEnabled -> Color.argb(25, 255, 255, 255)
            isEarbreak -> Color.argb(90, 248, 113, 113)
            else -> Color.argb(45, 79, 209, 232)
        }
        canvas.drawCircle(cx, cy, coneRadius * 0.78f, paintConeRibs)
        canvas.drawCircle(cx, cy, coneRadius * 0.58f, paintConeRibs)
        canvas.drawCircle(cx, cy, coneRadius * 0.40f, paintConeRibs)

        // 7. Center Inverted Dust Cap (Core Sub Dome)
        val capRadius = coneRadius * 0.38f * maxExcursionScale
        val capCore = if (isEarbreak) Color.parseColor("#1E080C") else Color.parseColor("#0E0E14")

        paintDustCap.shader = RadialGradient(
            cx - capRadius * 0.3f, cy - capRadius * 0.3f, capRadius * 1.2f,
            intArrayOf(Color.parseColor("#22222E"), capCore, Color.parseColor("#050508")),
            floatArrayOf(0f, 0.7f, 1f),
            Shader.TileMode.CLAMP
        )
        canvas.drawCircle(cx, cy, capRadius, paintDustCap)

        // Dust cap inner halo ring
        val capRingPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 2f
            color = when {
                !isBoostEnabled -> Color.argb(40, 255, 255, 255)
                isEarbreak -> Color.argb(230, 248, 113, 113)
                else -> Color.argb(180, 79, 209, 232)
            }
        }
        canvas.drawCircle(cx, cy, capRadius, capRingPaint)

        // 8. Specular Light Arc Reflection (Apple Glass/Machined sheen)
        paintSpecular.shader = LinearGradient(
            cx - capRadius * 0.6f, cy - capRadius * 0.8f,
            cx + capRadius * 0.6f, cy + capRadius * 0.8f,
            intArrayOf(Color.argb(80, 255, 255, 255), Color.TRANSPARENT),
            floatArrayOf(0f, 0.6f),
            Shader.TileMode.CLAMP
        )
        val rectF = RectF(cx - capRadius * 0.7f, cy - capRadius * 0.7f, cx + capRadius * 0.7f, cy - capRadius * 0.2f)
        canvas.drawOval(rectF, paintSpecular)
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        if (isBoostEnabled && (pulseAnimator?.isRunning != true)) {
            pulseAnimator?.start()
        }
    }

    override fun onDetachedFromWindow() {
        pulseAnimator?.cancel()
        super.onDetachedFromWindow()
    }
}
