package com.openbass.app

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.util.AttributeSet
import android.view.View
import android.view.animation.LinearInterpolator
import kotlin.math.sin

/**
 * Micro animated 4-bar audio spectrum indicator.
 * Displays live dancing audio bars when active, and flat resting bars when bypassed.
 */
class AudioWaveformView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : View(context, attrs, defStyleAttr) {

    private var isActive = false
    private var animProgress = 0f
    private var animator: ValueAnimator? = null

    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
    }

    private val colorActive = Color.parseColor("#4FD1E8")
    private val colorInactive = Color.parseColor("#484850")

    private val barRect = RectF()

    init {
        animator = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 1200
            repeatCount = ValueAnimator.INFINITE
            repeatMode = ValueAnimator.RESTART
            interpolator = LinearInterpolator()
            addUpdateListener {
                animProgress = it.animatedFraction
                invalidate()
            }
        }
    }

    fun setActive(active: Boolean) {
        this.isActive = active
        if (active) {
            if (animator?.isRunning != true) animator?.start()
        } else {
            animator?.cancel()
            animProgress = 0f
            invalidate()
        }
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)

        val w = width.toFloat()
        val h = height.toFloat()
        val barCount = 4
        val barWidth = (w * 0.16f).coerceAtLeast(3f)
        val gap = (w - (barCount * barWidth)) / (barCount - 1)

        paint.color = if (isActive) colorActive else colorInactive

        for (i in 0 until barCount) {
            val left = i * (barWidth + gap)
            val right = left + barWidth

            val barHeight = if (isActive) {
                // Multi-phase rhythmic bouncing bars
                val phase = (animProgress * 2 * Math.PI) + (i * 1.3)
                val normalizedHeight = 0.25f + 0.65f * ((sin(phase) + 1f) / 2f).toFloat()
                (h * normalizedHeight).coerceIn(h * 0.2f, h)
            } else {
                h * 0.2f // Resting flat state
            }

            val top = h - barHeight
            val bottom = h

            barRect.set(left, top, right, bottom)
            val radius = barWidth / 2f
            canvas.drawRoundRect(barRect, radius, radius, paint)
        }
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        if (isActive && animator?.isRunning != true) {
            animator?.start()
        }
    }

    override fun onDetachedFromWindow() {
        animator?.cancel()
        super.onDetachedFromWindow()
    }
}
