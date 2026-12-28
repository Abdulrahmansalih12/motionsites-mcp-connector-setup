#!/usr/bin/env python3
"""Baut vorschau.html: die ganze Seite mit allen Medien in einer Datei (läuft per Doppelklick)."""
import base64, pathlib, re
R = pathlib.Path(__file__).resolve().parent.parent
b64 = lambda p: base64.b64encode((R / p).read_bytes()).decode()
mime = {'.webp': 'image/webp', '.woff2': 'font/woff2'}
uri = lambda p: f"data:{mime[pathlib.Path(p).suffix]};base64,{b64(p)}"
html = (R / 'index.html').read_text()
css = re.sub(r'url\(\.\./([^)]+)\)', lambda m: f"url({uri(m[1])})", (R / 'css/style.css').read_text())
html = re.sub(r'<link rel="preload"[^>]*>\n', '', html)
html = html.replace('<link rel="stylesheet" href="css/style.css">', '<style>' + css + '</style>')
html = re.sub(r'src="(assets/[^"]+\.webp)"', lambda m: f'src="{uri(m[1])}"', html)
vids = ['walk', 'walk-seek', 'idle', 'razor']
media = '<script>window.MEDIA={};' + ''.join(
    f"(function(s){{var b=atob(s),n=b.length,u=new Uint8Array(n);while(n--)u[n]=b.charCodeAt(n);MEDIA['assets/{v}.mp4']=URL.createObjectURL(new Blob([u],{{type:'video/mp4'}}))}})('{b64(f'assets/{v}.mp4')}');" for v in vids) + '</script>'
def inline(m): return '<script>' + (R / m[1]).read_text().replace('</script', '<\\/script') + '</script>'
html = re.sub(r'<script src="([^"]+)"></script>', inline, html)
i = html.rindex('<script>', 0, html.index("Scroll walk-in"))
html = html[:i] + media + html[i:]
out = R.parent / 'barbershop-vorschau.html'
out.write_text(html); print(out, round(out.stat().st_size / 1e6, 1), 'MB')
