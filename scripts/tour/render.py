"""Render the animation at a deterministic frame rate, independent of browser speed."""
import argparse
from base64 import b64encode, b64decode
from pathlib import Path
import shutil
import subprocess
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
FPS = 30
parser = argparse.ArgumentParser()
parser.add_argument("captures", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("--stills", type=float, nargs="+", help="Save sample frames at these times in seconds")
args = parser.parse_args()


def data(path):
    mime = "font/woff2" if path.suffix == ".woff2" else "image/" + path.suffix[1:]
    return f"data:{mime};base64," + b64encode(path.read_bytes()).decode()


def assets():
    files = {"logo": data(ROOT / "public/icon-512.png")}
    for part in ["cyrillic", "latin"]:
        files[part] = data(ROOT / f"node_modules/@fontsource-variable/inter/files/inter-{part}-wght-normal.woff2")
    for group, covers in [("tasks", ["evidence", "smer"]),
                          ("tests", ["smol", "gad7"])]:
        for cover in covers:
            files[cover] = data(ROOT / f"src/assets/{group}/covers/{cover}.webp")
    screens = ["tasks", "tasks2", "tests", "search", "score", "q0", "a0", "q1", "a1", "q6", "a6"]
    screens += [f"{state}{i}" for i in range(4) for state in ("d", "w")]
    screens += [f"r{i}" for i in range(2, 8)]
    files.update({name: data(args.captures / (name + ".png")) for name in screens})
    return files


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"), args=["--disable-gpu"])
    page = browser.new_page()
    page.add_script_tag(path=str(Path(__file__).with_name("motion.js")))
    duration = page.evaluate("files => prepare(files)", assets())

    def draw(t):
        return b64decode(page.evaluate("t => frame(t)", t))

    if args.stills:
        args.output.mkdir(parents=True, exist_ok=True)
        for t in args.stills:
            (args.output / f"shot-{t:05.2f}.jpg").write_bytes(draw(t))
    else:
        total = round(FPS * duration)
        command = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "image2pipe",
                   "-framerate", str(FPS), "-c:v", "mjpeg", "-i", "-", "-an", "-c:v", "libx264",
                   "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", "-movflags",
                   "+faststart", str(args.output)]
        with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
            with encoder.stdin:
                for i in range(total):
                    encoder.stdin.write(draw(i / FPS))
                    if i % 90 == 0:
                        print(f"{i}/{total}", flush=True)
            if encoder.wait():
                raise RuntimeError("FFmpeg failed")
    browser.close()
