package com.openbass.app

/**
 * Defines the available Voice Changer and Audio Environment Emulation presets.
 */
enum class VoiceFxMode(
    val id: String,
    val title: String,
    val subtitle: String,
    val icon: String,
    val category: String
) {
    NONE("none", "Off", "Standard audio with bass boost", "✦", "Bypass"),

    // Classic Character Effects
    CHIPMUNK("chipmunk", "Chipmunk", "Helium high-pitch vocal shift", "🐿️", "Character"),
    MONSTER("monster", "Monster", "Deep sub-bass subterranean demon", "👹", "Character"),
    ROBOT("robot", "Cyborg", "Metallic monotone comb-filter", "🤖", "Character"),
    ALIEN("alien", "Alien", "Cosmic multi-layer chorus phase", "👽", "Character"),
    BABY("baby", "Baby", "Light airy upper-octave tone", "👶", "Character"),

    // Environment & Hardware Emulations
    MEGAPHONE("megaphone", "Megaphone", "Loud mid-range horn speaker", "📢", "Hardware"),
    TELEPHONE("telephone", "Telephone", "Tinny AM-radio bandwidth", "📞", "Hardware"),
    CAVE("cave", "Echo Cave", "Massive expansive reverberation", "🏔️", "Environment"),
    RADIO_ANNOUNCER("radio", "Broadcaster", "Proximity studio bass & air", "🎙️", "Hardware"),
    UNDERWATER("underwater", "Underwater", "Submerged low-pass muffled filter", "🌊", "Environment");

    companion object {
        fun fromId(id: String?): VoiceFxMode {
            return entries.firstOrNull { it.id == id } ?: NONE
        }
    }
}
