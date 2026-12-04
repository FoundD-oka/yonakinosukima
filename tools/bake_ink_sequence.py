"""Pack the reference exposure sheet into independently decodable touch-game pages."""
from pathlib import Path
import subprocess
import sys
import json
from PIL import Image

video, destination = Path(sys.argv[1]), Path(sys.argv[2])
width, height = 1080, 372
columns, rows, count = 3, 4, 241
page_size = columns * rows
movie = subprocess.Popen(
    ['ffmpeg', '-v', 'error', '-i', str(video), '-map', '0:v', '-vf',
     f'scale={width}:{height}:flags=lanczos', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    stdout=subprocess.PIPE,
)
try:
    for frame in range(count):
        cell = frame % page_size
        if cell == 0:
            sheet = Image.new('RGB', (width*columns, height*rows), '#fcfbf7')
        pixels = movie.stdout.read(width*height*3)
        if len(pixels) != width*height*3:
            raise RuntimeError(f'Missing source frame {frame}')
        sheet.paste(Image.frombytes('RGB', (width,height), pixels), (cell%columns*width, cell//columns*height))
        if cell == page_size-1 or frame == count-1:
            if frame == count-1 and cell < page_size-1:
                sheet = sheet.crop((0,0,width*min(columns,cell+1),height*(cell//columns+1)))
            sheet.save(destination / f'page-{frame//page_size:02}.webp', quality=90, method=4)
    if movie.wait():
        raise RuntimeError('Video decoder failed')
finally:
    movie.stdout.close()
