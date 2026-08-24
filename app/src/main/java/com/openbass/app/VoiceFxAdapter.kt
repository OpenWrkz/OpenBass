package com.openbass.app

import android.view.LayoutInflater
import android.view.ViewGroup
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.RecyclerView
import com.openbass.app.databinding.ItemVoiceFxBinding

class VoiceFxAdapter(
    private val onSelect: (VoiceFxMode) -> Unit
) : RecyclerView.Adapter<VoiceFxAdapter.ViewHolder>() {

    private val items = VoiceFxMode.entries.toList()
    private var selectedMode = VoiceFxMode.NONE

    fun setSelected(mode: VoiceFxMode) {
        val oldIndex = items.indexOf(selectedMode)
        val newIndex = items.indexOf(mode)
        selectedMode = mode
        if (oldIndex != -1) notifyItemChanged(oldIndex)
        if (newIndex != -1) notifyItemChanged(newIndex)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): ViewHolder {
        val binding = ItemVoiceFxBinding.inflate(LayoutInflater.from(parent.context), parent, false)
        return ViewHolder(binding)
    }

    override fun onBindViewHolder(holder: ViewHolder, position: Int) {
        holder.bind(items[position])
    }

    override fun getItemCount(): Int = items.size

    inner class ViewHolder(private val binding: ItemVoiceFxBinding) : RecyclerView.ViewHolder(binding.root) {

        fun bind(mode: VoiceFxMode) {
            val context = binding.root.context
            val isSelected = mode == selectedMode

            binding.textFxIcon.text = mode.icon
            binding.textFxTitle.text = mode.title

            if (isSelected) {
                binding.cardFx.setCardBackgroundColor(ContextCompat.getColor(context, R.color.surface_selected))
                binding.cardFx.strokeColor = ContextCompat.getColor(context, R.color.primary)
                binding.cardFx.strokeWidth = 2
                binding.textFxTitle.setTextColor(ContextCompat.getColor(context, R.color.primary))
                binding.textFxIcon.scaleX = 1.12f
                binding.textFxIcon.scaleY = 1.12f
            } else {
                binding.cardFx.setCardBackgroundColor(ContextCompat.getColor(context, R.color.surface_glass))
                binding.cardFx.strokeColor = ContextCompat.getColor(context, R.color.surface_variant)
                binding.cardFx.strokeWidth = 1
                binding.textFxTitle.setTextColor(ContextCompat.getColor(context, R.color.text_secondary))
                binding.textFxIcon.scaleX = 1.0f
                binding.textFxIcon.scaleY = 1.0f
            }

            binding.cardFx.setOnClickListener {
                binding.textFxIcon.animate().scaleX(0.88f).scaleY(0.88f).setDuration(60).withEndAction {
                    binding.textFxIcon.animate().scaleX(1.12f).scaleY(1.12f).setDuration(120).start()
                }.start()
                setSelected(mode)
                onSelect(mode)
            }
        }
    }
}
