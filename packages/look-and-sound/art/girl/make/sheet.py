import sys
from PIL import Image
out, *names = sys.argv[1:]
pics = [Image.open(n).convert("RGB") for n in names]
sheet = Image.new("RGB", (sum(p.width for p in pics) + 6 * (len(pics) - 1), max(p.height for p in pics)), "white")
x = 0
for p in pics:
    sheet.paste(p, (x, 0))
    x += p.width + 6
sheet.save(out)
