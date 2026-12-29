# make_solitudesounds.py
import math
import os
import struct
import wave

SAMPLE_RATE = 44100
OUT_DIR = "sounds"


def synth_tone(freq_start, freq_end, duration_sec, volume=0.65, decay=18.0, harm2=0.25):
    total = int(SAMPLE_RATE * duration_sec)
    out = []
    phase = 0.0
    for i in range(total):
        t = i / SAMPLE_RATE
        progress = i / max(1, total - 1)
        freq = freq_start + (freq_end - freq_start) * progress
        phase += 2.0 * math.pi * freq / SAMPLE_RATE
        env = math.exp(-decay * t) * min(1.0, t / 0.004)
        wave_val = math.sin(phase) + harm2 * math.sin(2.0 * phase)
        out.append(volume * env * wave_val)
    return out


def synth_silence(duration_sec):
    return [0.0] * int(SAMPLE_RATE * duration_sec)


def save_sound(filename, samples):
    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.join(OUT_DIR, filename)
    with wave.open(path, "w") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        raw = bytearray()
        for s in samples:
            val = max(-1.0, min(1.0, s))
            raw.extend(struct.pack("<h", int(val * 32767)))
        wf.writeframes(bytes(raw))
    print(f"Erstellt: {path}")


def main():
    # 1. piece-move.mp3: kurzer Holz-Klick beim Ziehen
    s_move = synth_tone(520.0, 290.0, 0.09, volume=0.75, decay=38.0, harm2=0.35)
    save_sound("piece-move.mp3", s_move)

    # 2. tile-remove.mp3: satter Pop-/Klick-Ton beim Entfernen eines Feldes
    s_remove = (
        synth_tone(340.0, 145.0, 0.13, volume=0.85, decay=26.0, harm2=0.30)
        + synth_tone(680.0, 420.0, 0.05, volume=0.35, decay=45.0, harm2=0.10)
    )
    save_sound("tile-remove.mp3", s_remove)

    # 3. player-isolated.mp3: absteigender Zwei-Ton beim Ausscheiden
    s_isolated = (
        synth_tone(440.0, 415.0, 0.18, volume=0.65, decay=9.0, harm2=0.20)
        + synth_silence(0.03)
        + synth_tone(311.13, 277.18, 0.34, volume=0.70, decay=6.5, harm2=0.25)
    )
    save_sound("player-isolated.mp3", s_isolated)

    # 4. player-win.mp3: aufsteigende 4-Ton-Fanfare (C5 - E5 - G5 - C6)
    s_win = (
        synth_tone(523.25, 523.25, 0.12, volume=0.65, decay=8.0, harm2=0.25)
        + synth_silence(0.02)
        + synth_tone(659.25, 659.25, 0.12, volume=0.65, decay=8.0, harm2=0.25)
        + synth_silence(0.02)
        + synth_tone(783.99, 783.99, 0.14, volume=0.65, decay=7.5, harm2=0.25)
        + synth_silence(0.02)
        + synth_tone(1046.50, 1046.50, 0.45, volume=0.75, decay=4.5, harm2=0.30)
    )
    save_sound("player-win.mp3", s_win)


if __name__ == "__main__":
    main()
