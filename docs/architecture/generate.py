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
'db':'<ellipse cx="20" cy="8" rx="15" ry="5"/><path d="M5 8v24c0 3 7 5 15 5s15-2 15-5V8M5 20c0 3 7 5 15 5s15-2 15-5"/>',}
logos={'screen':'github','key':'firebase','server':'cloud-run','cal':'google-calendar'}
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

rect(0,0,760,72,'#1e3a5f','#1e3a5f',0,0); text(24,46,'ポータル システム構成図',28,'#fff',700,'start')
zone(90,148,'利用者','#475569','#f8fafc')
zone(266,148,'画面とログイン','#2563eb','#eff6ff')
zone(442,148,'サーバー（Google Cloud）','#0f766e','#f0fdfa')
zone(618,148,'データ（非公開）','#7c3aed','#f5f3ff')
node(55,136,'phone','本人','スマートフォン','#475569')
node(425,136,'chat','AIとの会話','追加・変更の窓口','#475569')
node(55,312,'screen','ポータル画面','GitHub Pages・表示のみ','#2563eb')
node(425,312,'key','ログイン確認','Firebase（Google）','#2563eb')
node(55,488,'server','受付サーバー','Cloud Run','#0f766e')
node(55,664,'cal','予定表','Googleカレンダー','#7c3aed')
node(425,664,'db','記録帳 life','欲しいもの・読書など','#7c3aed')
line('M298 222V309'); num(298,252,1)
line('M328 354H422',both=True); num(375,354,2)
line('M298 398V485'); num(298,428,3)
line('M298 574V661'); num(298,604,4)
line('M328 530H520V661'); num(520,604,4)
line('M328 178H422',True); num(375,178,5,True)
line('M697 178H722V706H698',True); num(722,530,6,True)

rows=[('1','スマホで画面を開く','GitHub Pages'),('2','Googleで本人がログイン','Firebase 認証'),('3','画面がサーバーにデータを頼む','Cloud Run'),('4','本人を確かめて、読むだけ','life・カレンダー'),('5','追加や変更は会話で頼む','AIとの会話'),('6','AIが記録帳を書き換える','life')]
y=792; cols=(20,72,470,740)
rect(20,y,720,40,'#1e3a5f','#1e3a5f',0,0)
for x,s in zip((46,88,486),('#','何をするか','使うもの')): text(x,y+27,s,17,'#fff',700,'middle' if s=='#' else 'start')
for i,r in enumerate(rows):
    yy=y+40+i*42
    for j in range(3): rect(cols[j],yy,cols[j+1]-cols[j],42,'#fff' if i<4 else '#fffbeb','#cbd5e1',0,1)
    text(46,yy+27,r[0],17,'#111827',700); text(88,yy+27,r[1],17,a='start'); text(486,yy+27,r[2],16,'#4b5563',a='start')
text(20,1112,'実線：画面で見るとき　／　点線（橙）：追加・変更するとき',15,'#4b5563',a='start')
mk=''.join(f'<marker id="{i}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="{c}"/></marker>' for i,c in (('b','#1e3a5f'),('o','#d97706')))
open(here/'portal.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="760" height="1130" viewBox="0 0 760 1130" font-family="Noto Sans JP, sans-serif"><defs>{mk}</defs><rect width="760" height="1130" fill="#fff"/>{"".join(o)}</svg>')
