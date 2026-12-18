import io
import sys
from pathlib import Path
from faster_whisper import WhisperModel

model = WhisperModel("base", device="cpu", compute_type="int8",
                     download_root=str(Path(__file__).parent / "runtime" / "stt"))
if "--setup" not in sys.argv:
    segments, _ = model.transcribe(io.BytesIO(sys.stdin.buffer.read()),
                                   language="ja", vad_filter=True, beam_size=3)
    print("".join(s.text for s in segments).strip())
