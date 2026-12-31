"""Speaks the narration with Kokoro, a free model (Apache 2.0) that runs on this computer.

pip install kokoro-onnx soundfile, and the two model files from
https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
Usage: python video/narrate.py lines.json <model dir> <output dir>
"""
import json, pathlib, sys
import soundfile as sf
from kokoro_onnx import Kokoro

lines, models, out = json.load(open(sys.argv[1])), pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3])
out.mkdir(parents=True, exist_ok=True)
# Written one way, said another.
SAY = {"College+": "College Plus", "Miskolc": "Mishkolts", "FET": "Fett", "UniTime": "Uni Time", "OneRoster": "One Roster", "CSV": "C S V"}
voice = Kokoro(str(models / "kokoro-v1.0.onnx"), str(models / "voices-v1.0.bin"))
seconds = []
for i, line in enumerate(lines):
    for a, b in SAY.items():
        line = line.replace(a, b)
    audio, rate = voice.create(line, voice="af_heart", speed=0.95, lang="en-us")
    sf.write(out / f"{i}.wav", audio, rate)
    seconds.append(round(len(audio) / rate, 3))
json.dump(seconds, open(out / "seconds.json", "w"))
print(len(lines), "sentences,", round(sum(seconds), 1), "seconds")
