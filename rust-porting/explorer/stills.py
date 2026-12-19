"""Take a still of every graphic page, cropped to its content.

Usage: python3 explorer/stills.py <output folder>
Needs Google Chrome and Pillow. Each still is the page's default settings opened with #still.
"""
import subprocess, sys
from pathlib import Path
from PIL import Image, ImageChops

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
ROOT = Path(__file__).resolve().parent.parent


def shot(url, out, w=680, h=900, extra=()):
    subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--force-device-scale-factor=2",
                    f"--window-size={w},{h}", "--virtual-time-budget=8000", *extra,
                    f"--screenshot={out}", url], check=True, capture_output=True)


if __name__ == "__main__":
    out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
    for js in sorted((ROOT / "pages").glob("*.js")):
        png = out / f"{js.stem}.png"
        shot(f"{(ROOT / js.stem / 'index.html').as_uri()}#still", png)
        im = Image.open(png).convert("RGB")
        box = ImageChops.difference(im, Image.new("RGB", im.size, im.getpixel((0, 0)))).getbbox()
        im.crop((0, 0, im.width, min(box[3] + 40, im.height))).save(png, optimize=True)
        print(png.name, Image.open(png).size)
