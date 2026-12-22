"""Regenerate the original toolbar mark. Only needed when modifying icons."""
from pathlib import Path
from PIL import Image, ImageDraw

DEST = Path(__file__).resolve().parents[1] / 'extension' / 'icons'
DEST.mkdir(exist_ok=True)
for size in (16, 32, 48, 128):
    scale = 8
    image = Image.new('RGBA', (size*scale, size*scale))
    unit = size*scale/32
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((0,0,size*scale-1,size*scale-1), radius=round(10*unit), fill='#118fdb')
    width = 3.5 if size==16 else 2.9
    for coords in (((7.6,12), (24,12), (19.8,7.8)), ((24.4,20), (8,20), (12.2,24.2))):
        points = [(round(x*unit), round(y*unit)) for x,y in coords]
        draw.line(points, fill='white', width=round(width*unit), joint='curve')
        for x,y in points:
            r = round(width*unit/2)
            draw.ellipse((x-r,y-r,x+r,y+r), fill='white')
    image.resize((size,size), Image.Resampling.LANCZOS).save(DEST/f'{size}.png', optimize=True)
