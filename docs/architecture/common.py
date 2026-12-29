import base64,pathlib
here=pathlib.Path(__file__).parent
o=[]
def rect(x,y,w,h,fill,stroke,r=10,sw=1.5,dash=''):
    o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" {dash}/>')
def text(x,y,s,size=19,fill='#1f2937',w=400,a='middle'):
    o.append(f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" font-weight="{w}" text-anchor="{a}">{s}</text>')
def zone(y,h,label,color,bg):
    rect(20,y,720,h,bg,color,8); rect(20,y,250,32,color,color,8,0); text(32,y+22,label,16,'#fff',700,'start')
icons={
'phone':'<rect x="9" y="2" width="22" height="36" rx="4"/><line x1="16" y1="32" x2="24" y2="32"/>',
'chat':'<path d="M4 6h32v22H18l-9 8v-8H4z"/><path d="M12 14h16M12 20h11"/>',
'pr':'<circle cx="10" cy="8" r="4"/><circle cx="10" cy="32" r="4"/><circle cx="30" cy="32" r="4"/><path d="M10 12v16M30 28V16c0-5-4-8-10-8M24 3l-5 5 5 5"/>',
'db':'<ellipse cx="20" cy="8" rx="15" ry="5"/><path d="M5 8v24c0 3 7 5 15 5s15-2 15-5V8M5 20c0 3 7 5 15 5s15-2 15-5"/>',}
logos={'screen':'github','key':'firebase','server':'cloud-run','cal':'google-calendar','actions':'github-actions','codex':'openai'}
def node(x,y,icon,title,sub,color):
    rect(x,y,270,84,'#fff',color)
    if icon in logos:
        data=base64.b64encode((here/'icons'/f'{logos[icon]}.svg').read_bytes()).decode()
        o.append(f'<image x="{x+14}" y="{y+22}" width="40" height="40" href="data:image/svg+xml;base64,{data}"/>')
    else:
        o.append(f'<g transform="translate({x+14},{y+22})" fill="none" stroke="{color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">{icons[icon]}</g>')
    text(x+66,y+38,title,20,'#111827',700,'start'); text(x+66,y+64,sub,15,'#4b5563',400,'start')
def line(d,dash=False,both=False):
    c='#d97706' if dash else '#1e3a5f'
    m='o' if dash else 'b'
    o.append(f'<path d="{d}" fill="none" stroke="{c}" stroke-width="2.5" {"stroke-dasharray=\"7 5\"" if dash else ""} marker-end="url(#{m})" {f"marker-start=\"url(#{m})\"" if both else ""}/>')
def num(x,y,n,dash=False):
    o.append(f'<circle cx="{x}" cy="{y}" r="14" fill="{"#d97706" if dash else "#1e3a5f"}" stroke="#fff" stroke-width="2"/>'); text(x,y+6,n,16,'#fff',700)

def title(s):
    rect(0,0,760,72,'#1e3a5f','#1e3a5f',0,0); text(24,46,s,28,'#fff',700,'start')
def table(y,heads,rows,dashed):
    cols=(20,72,470,740)
    rect(20,y,720,40,'#1e3a5f','#1e3a5f',0,0)
    for x,s in zip((46,88,486),heads): text(x,y+27,s,17,'#fff',700,'middle' if s=='#' else 'start')
    for i,r in enumerate(rows):
        yy=y+40+i*42
        for j in range(3): rect(cols[j],yy,cols[j+1]-cols[j],42,'#fffbeb' if r[0] in dashed else '#fff','#cbd5e1',0,1)
        text(46,yy+27,r[0],17,'#111827',700); text(88,yy+27,r[1],17,a='start'); text(486,yy+27,r[2],16,'#4b5563',a='start')
def save(name,height,legend):
    text(20,height-18,legend,15,'#4b5563',a='start')
    mk=''.join(f'<marker id="{i}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="{c}"/></marker>' for i,c in (('b','#1e3a5f'),('o','#d97706')))
    open(here/f'{name}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="760" height="{height}" viewBox="0 0 760 {height}" font-family="Noto Sans JP, sans-serif"><defs>{mk}</defs><rect width="760" height="{height}" fill="#fff"/>{"".join(o)}</svg>')
