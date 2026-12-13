"""Builds the design options. Run: python3 build.py"""
BASE="""
*{box-sizing:border-box}body{margin:0;font-family:var(--font-sans,system-ui);color:var(--foreground,#222)}
.scroll{overflow-x:auto;border-radius:10px}.desk{width:712px;height:440px;border-radius:10px;overflow:hidden;position:relative}
.row{display:grid;grid-template-columns:300px 1fr;gap:28px;margin-top:20px;align-items:start}
.phone{width:300px;height:590px;border-radius:32px;overflow:hidden;position:relative;border:1px solid var(--border,#ccc)}
.notes h2{font-size:20px;margin:6px 0 8px}.notes p{margin:0 0 14px;line-height:1.5;font-size:15px}.notes b{display:block;font-size:14px}
.sw{display:flex;gap:6px;margin:0 0 16px}.sw i{width:34px;height:34px;border-radius:8px;border:1px solid var(--border,#ccc)}
.desk ul,.phone ul{list-style:none;margin:0;padding:0}.desk button,.phone button{font:inherit;cursor:pointer}
button:focus-visible,input:focus-visible{outline:2px solid currentColor;outline-offset:2px}
label.t{display:flex;gap:10px;align-items:flex-start;cursor:pointer}label.t input{appearance:none;flex:none;width:18px;height:18px;margin:1px 0 0;color:inherit;border:1.5px solid currentColor;border-radius:var(--tick,50%);cursor:pointer}
label.t input:checked{background:currentColor}label.t input:checked+span{text-decoration:line-through;opacity:.55}
label.t small{display:block;font-size:12.5px;opacity:.78;margin-top:1px}
@media(max-width:640px){.row{grid-template-columns:1fr}.phone{margin:auto}.notes{order:-1}}
"""
def t(x,p=''): return f'<li><label class="t"><input type="checkbox"><span>{x}{f"<small>{p}</small>" if p else ""}</span></label></li>'
PL=("Ring the plumber about the kitchen leak","Kitchen repair");ME=("Ask Meera for the venue quote","Anniversary dinner")
AG=("Draft the agenda for Thursday’s review","Q1 planning, due today");IN=("Compare three travel insurance quotes","Japan trip")
PA=("Drop the passport forms at the post office","Japan trip");SH=("Measure the study wall for shelves","Study refit")
def page(fn,font,css,desk,phone,name,what,suits,cost,sw,js=''):
    f=f'<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family={font}&display=swap">'
    open(fn,'w').write(f'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>{name}</title>{f}<style>{BASE}{css}</style><body><div class="scroll"><div class="desk m">{desk}</div></div><div class="row"><div class="phone m">{phone}</div><div class="notes"><h2>{name}</h2><p>{what}</p><div class="sw">{"".join(f"<i style=background:{c}></i>" for c in sw)}</div><b>Suits</b><p>{suits}</p><b>What it costs us</b><p>{cost}</p></div></div>{js}</body></html>')

# A: folders
tabs=[("Unsorted 5","#F08F78"),("Ready","#F6D06F"),("Projects","#93C6A5"),("With others 3","#9ABBE0"),("Later","#C2AFDA")]
css="""
.m{font-family:'Barlow',sans-serif;color:#1B2938;background:#5C7480;--tick:3px}
.tab{font-family:'Barlow Semi Condensed';font-weight:600;font-size:16px;border:0;color:#1B2938;border-radius:9px 9px 0 0}
.desk .tabs{display:flex;padding:18px 22px 0;gap:4px}.desk .tab{flex:1;padding:9px 0 12px;margin-top:8px}.desk .tab.on{padding-bottom:20px;margin-top:0}
.desk .folder{position:absolute;left:14px;right:14px;top:62px;bottom:62px;background:#F6D06F;border-radius:8px;padding:14px}
.sheet{background:#fff;border-radius:4px;height:100%;padding:16px 20px;font-size:16px}
.desk .sheet{display:grid;grid-template-columns:1fr 1fr;column-gap:34px;align-content:start}.grp{break-inside:avoid;margin-bottom:16px}.grp h3{font:600 17px 'Barlow Semi Condensed';margin:0 0 8px;padding-bottom:4px;border-bottom:2px solid #F6D06F}.grp li{margin-bottom:9px}
.tick{position:absolute;left:14px;right:14px;bottom:0;height:54px;display:flex;gap:3px;align-items:flex-end}.tick i{flex:1;background:#DCE4E3;border-radius:4px 4px 0 0;height:38px;font:600 13px/24px 'Barlow Semi Condensed';text-align:center;font-style:normal}.tick i.h{background:#fff;height:50px}.tick i.d{background:#F08F78;height:50px}
.phone .tab{display:block;position:absolute;left:8px;right:8px;height:80px;text-align:left;padding:0 18px 42px;border-radius:12px 12px 0 0}
.phone .folder{position:absolute;left:8px;right:8px;top:222px;bottom:0;background:#F6D06F;border-radius:12px 12px 0 0;padding:44px 10px 0}.phone .folder>strong{position:absolute;top:12px;left:18px;font:600 18px 'Barlow Semi Condensed'}
.phone .sheet{padding:14px}.phone .cap{position:absolute;top:18px;left:14px;right:14px;background:#fff;border-radius:6px;padding:11px 12px;font-size:15px;color:#4A5966}
"""
g=lambda h,*a:f'<div class="grp"><h3>{h}</h3><ul>{"".join(t(*x) for x in a)}</ul></div>'
d='<div class="tabs">'+''.join(f'<button class="tab{" on" if n=="Ready" else ""}" style="background:{c}">{n}</button>' for n,c in tabs)+'</div><div class="folder"><div class="sheet">'+g("Calls",PL,ME)+g("Computer",AG,IN)+g("Home",SH)+g("Errands",PA)+'</div></div><div class="tick">'+''.join(f'<i class="{"d" if n==13 else "h" if n in(17,22,28) else ""}">{n}</i>' for n in range(13,32))+'</div>'
order=[tabs[4],tabs[3],tabs[2],tabs[0]]
p='<div class="cap">Put something in</div>'+''.join(f'<button class="tab" style="background:{c};top:{74+i*37}px">{n}</button>' for i,(n,c) in enumerate(order))+'<div class="folder"><strong>Ready</strong><div class="sheet">'+g("Calls",PL,ME)+g("Computer",AG,IN)+'</div></div>'
page('a-folders.html','Barlow:wght@400;500;600&family=Barlow+Semi+Condensed:wght@600',css,d,p,'A. Folders','Your system is a drawer of coloured folders. Each list has its own colour, so you always know which one is open. Days run along the bottom: put something in the 17th and it comes back on the 17th.','People who like things tangible and tidy, and miss paper.','The folder idea has to stretch to new features, and five strong colours leave less room for a brand colour.',["#F08F78","#F6D06F","#93C6A5","#9ABBE0","#C2AFDA"])

# B: waterline
css="""
.m{font-family:'Instrument Sans',sans-serif;color:#0F3440;background:#F4F9FA;--lvl:35%}
.water{position:absolute;left:0;right:0;bottom:0;height:var(--lvl);background:#C6E0E8;transition:height .9s cubic-bezier(.3,.8,.3,1)}.water svg{position:absolute;bottom:100%;left:0;width:100%;height:14px;margin-bottom:-1px;display:block}
.c{position:relative;height:100%;display:flex;flex-direction:column}.big{font-weight:500;letter-spacing:-.02em;line-height:1.12;margin:0;text-wrap:balance}
.b1{background:#0B5A6E;color:#fff;border:0;border-radius:99px;padding:11px 24px;font-weight:600!important}.b2{background:none;border:0;color:#0B5A6E;padding:11px 12px;font-weight:600!important}
.desk .c{padding:30px 38px}.desk .big{font-size:40px;max-width:470px;margin-top:34px}.q{font-size:15px;margin:10px 0 18px}
.foot{margin-top:auto;display:flex;justify-content:space-between;align-items:end;font-size:15px}.nav{display:flex;gap:20px;font-weight:500;font-size:15px}
.after li{margin-top:7px;font-size:15px}.phone .c{padding:34px 24px 24px}.phone .big{font-size:33px;margin-top:40px}
.lv{font-weight:600}@media(prefers-reduced-motion:reduce){.water{transition:none}}
"""
w='<div class="water"><svg viewBox="0 0 400 14" preserveAspectRatio="none"><path d="M0 8C60 0 120 0 200 7S340 14 400 6V14H0Z" fill="#C6E0E8"/></svg></div>'
d=w+f'<div class="c"><div class="nav"><span>At the computer, 2 ready</span><span style="margin-left:auto">Lists</span><span>Weekly reset</span><span>Add</span></div><h1 class="big">{AG[0]}</h1><p class="q">{AG[1]}</p><div><button class="b1">Done</button><button class="b2">Not now</button></div><div class="foot"><div class="after">After this<ul><li>{IN[0]}</li></ul></div><div style="text-align:right"><div class="lv">5 loose ends</div><button class="b2 drop" style="padding-right:0">Sort one</button></div></div></div>'
p=w+f'<div class="c"><div class="nav"><span>At the computer</span><span style="margin-left:auto">Lists</span></div><h1 class="big">{AG[0]}</h1><p class="q">{AG[1]}</p><div><button class="b1">Done</button><button class="b2">Not now</button></div><div style="margin-top:auto"><div class="lv">5 loose ends</div><button class="b2 drop" style="padding-left:0">Sort one</button></div><button class="b1" style="width:100%;background:#fff;color:#0B5A6E">Add a thought</button></div>'
js="""<script>document.querySelectorAll('.m').forEach(m=>{let n=5;const b=m.querySelector('.drop'),l=m.querySelector('.lv');b.onclick=()=>{n=n?n-1:5;m.style.setProperty('--lvl',n*7+'%');l.textContent=n?n+(n>1?' loose ends':' loose end'):'Nothing left to sort';b.textContent=n?'Sort one':'Start again'}})</script>"""
page('b-waterline.html','Instrument+Sans:wght@400;500;600',css,d,p,'B. Waterline','One task at a time, and nothing else competing. The water rises as loose ends pile up, and drains as you sort them. Press “Sort one” to see it.','People who feel overwhelmed by lists. It’s the most memorable of the four and the easiest to explain in an advert.','Showing one thing means the app must choose which. Power users will want the full list one tap away.',["#F4F9FA","#C6E0E8","#0B5A6E","#0F3440"],js)

# C: signs
css="""
.m{font-family:'Overpass',sans-serif;background:#fff;color:#111;--tick:4px}
.band h3{font-weight:800;letter-spacing:-.03em;margin:0;line-height:1}.band li{margin-top:14px}.band{font-size:15.5px;line-height:1.3}
.bl{background:#0A4DA0;color:#fff}.gr{background:#00693E;color:#fff}.ye{background:#FFCB05;color:#1A1A1A}.br{background:#6E3F22;color:#fff}
.top{display:flex;align-items:center;gap:18px;font-weight:700;font-size:15.5px;padding:0 20px;height:58px}.top .cap{flex:1;border:2px solid #111;border-radius:6px;padding:7px 12px 5px;font-weight:400}
.desk .bands{display:grid;grid-template-columns:1.25fr 1.25fr 1fr 1fr;height:382px}.desk .band{padding:22px 16px}.desk .band h3{font-size:29px;margin-bottom:22px}
.phone{display:flex;flex-direction:column}.phone .top{height:auto;padding:26px 16px 12px;flex-wrap:wrap}.phone .top .cap{flex-basis:100%}.phone .band{padding:17px 18px;display:flex;flex-direction:column;justify-content:center;flex:1}.phone .band h3{font-size:31px;display:flex;justify-content:space-between}.phone .open{flex:2.7}
"""
b=lambda k,h,o,n,*a:f'<section class="band {k}{" open" if o else ""}"><h3>{h}{f"<span>{n}</span>" if n else ""}</h3>{"<ul>"+"".join(t(*x) for x in a)+"</ul>" if a else ""}</section>'
d='<div class="top"><div class="cap">What’s on your mind?</div><span>Unsorted 5</span><span>Projects</span><span>With others 3</span></div><div class="bands">'+b('bl','Computer',0,'',AG,IN)+b('gr','Calls',0,'',PL,ME)+b('ye','Errands',0,'',PA)+b('br','Home',0,'',SH)+'</div>'
p='<div class="top"><span>Unsorted 5</span><span>Projects</span><span>With others 3</span><div class="cap">What’s on your mind?</div></div>'+b('bl','Computer',1,2,AG,IN)+b('gr','Calls',0,2)+b('ye','Errands',0,1)+b('br','Home',0,1)
page('c-signs.html','Overpass:wght@400;700;800',css,d,p,'C. Signs','Where are you right now? Pick a place and see only what you can do there. Places are big, bold signs you can read at arm’s length, in road-sign colours and lettering.','People on the move, and phone use most of all. It’s quick and confident.','It’s loud for all-day desktop use, and gets crowded past six or so places.',["#0A4DA0","#00693E","#FFCB05","#6E3F22"])

# D: night desk
css="""
.m{font-family:'Commissioner',sans-serif;background:#2A1E34;color:#F3EAF6;--tick:5px;font-size:14px}
.desk .g{display:grid;grid-template-columns:150px 1fr 218px;height:404px}.g>div{padding:18px 14px}.g>div+div{border-left:1px solid #4C3A5A}
.nav li{display:flex;justify-content:space-between;padding:7px 10px;border-radius:6px;color:#D3C3DC}.nav .on{background:#F3B27C;color:#2A1E34;font-weight:600}
.acts li{padding:7px 8px;border-radius:6px}.acts .sel{background:#3D2D4A}.acts h3{font-size:13.5px;font-weight:600;color:#F3B27C;margin:10px 8px 2px}.acts h3:first-child{margin-top:0}.acts small{display:none!important}
.det h2{font-size:18px;line-height:1.25;margin:0 0 14px;font-weight:600}.det dl{margin:0;display:grid;grid-template-columns:64px 1fr;gap:8px 6px}.det dt{color:#BFADCB}.det dd{margin:0}
.keys{height:36px;border-top:1px solid #4C3A5A;display:flex;gap:20px;align-items:center;padding:0 18px;font-size:13px;color:#D3C3DC}kbd{font:600 12px 'Commissioner';background:#4C3A5A;color:#fff;border-radius:4px;padding:2px 7px;margin-right:6px}
.phone{font-size:15.5px}.phone .hd{display:flex;justify-content:space-between;padding:30px 18px 10px;font-weight:600;font-size:21px}.phone .acts{padding:0 10px}.phone .acts li{padding:9px 8px}.phone .acts h3{font-size:14.5px}
.phone .bot{position:absolute;left:0;right:0;bottom:0;background:#382944;padding:12px 14px 20px}.phone .bot .cap{background:#2A1E34;border-radius:8px;padding:11px 12px;color:#D3C3DC}.phone .bot ul{display:flex;justify-content:space-between;margin-top:13px;font-size:14px;color:#D3C3DC}
"""
def acts(sel):
    r=''
    for h,xs in(("Computer",(AG,IN)),("Calls",(PL,ME)),("Errands",(PA,)),("Home",(SH,))):
        r+=f'<h3>{h}</h3><ul>'+''.join(t(*x).replace('<li>','<li class="sel">') if sel and x is AG else t(*x) for x in xs)+'</ul>'
    return f'<div class="acts">{r}</div>'
d='<div class="g"><div><ul class="nav"><li>Unsorted<span>5</span></li><li class="on">Ready<span>6</span></li><li>Projects<span>4</span></li><li>With others<span>3</span></li><li>Later<span>11</span></li><li>Weekly reset</li></ul></div>'+acts(1)+f'<div class="det"><h2>{AG[0]}</h2><dl><dt>Project</dt><dd>Q1 planning</dd><dt>Place</dt><dd>Computer</dd><dt>Due</dt><dd>Today</dd><dt>Time</dt><dd>30 minutes</dd><dt>Note</dt><dd>Use last quarter’s agenda as the starting point</dd></dl></div></div><div class="keys"><span><kbd>N</kbd>Add</span><span><kbd>S</kbd>Sort</span><span><kbd>D</kbd>Done</span><span><kbd>/</kbd>Find</span><span><kbd>W</kbd>Weekly reset</span></div>'
p='<div class="hd"><span>Ready</span><span style="color:#F3B27C">6</span></div>'+acts(0)+'<div class="bot"><div class="cap">Add a thought</div><div hidden></div><ul><li>Unsorted 5</li><li style="color:#F3B27C;font-weight:600">Ready</li><li>Projects</li><li>More</li></ul></div>'
page('d-night-desk.html','Commissioner:wght@400;600',css,d,p,'D. Night desk','Everything in view: lists, tasks and details side by side, all driven from the keyboard. Plum and apricot rather than the usual black. It would have a light version too.','People who live in their task app all day and pay for speed.','It’s the closest to what already exists, so it’s the hardest to stand out with. It also asks the most of beginners.',["#2A1E34","#3D2D4A","#F3B27C","#F3EAF6"])

# Elements
E="""
*{box-sizing:border-box}body{margin:0;font-family:var(--font-sans,system-ui);color:var(--foreground,#222);font-size:14.5px;line-height:1.4}
section{margin-bottom:34px}h2{font-size:18px;margin:0 0 12px}.o{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.o>div{display:flex;flex-direction:column}
.f{border:1px solid var(--border,#ccc);border-radius:10px;padding:14px;flex:1;min-height:var(--h,190px);display:flex;flex-direction:column;gap:9px}.o h3{font-size:15px;margin:10px 0 2px}.o p{margin:0;color:var(--muted-foreground,#666)}
.btn{border:1px solid var(--border,#bbb);border-radius:7px;padding:7px 10px;text-align:center}.pri{background:var(--primary,#235);color:var(--primary-foreground,#fff);border-color:transparent}.s{display:flex;gap:8px}.s>*{flex:1}.q{font-weight:600}
.fd{display:flex;justify-content:space-between;border-bottom:1px solid var(--border,#ccc);padding-bottom:6px}.mu{color:var(--muted-foreground,#666)}.r{display:flex;gap:9px}.r i{flex:none;width:16px;height:16px;border:1.5px solid currentColor;border-radius:50%;margin-top:2px}.on i{background:currentColor}
.pick{font-weight:600;color:var(--primary,#235)}@media(max-width:560px){.o{grid-template-columns:1fr}.f{min-height:0}}
"""
def o(code,title,body,txt,pick=0): return f'<div><div class="f">{body}</div><h3>{code}. {title}</h3><p>{txt}{" <span class=pick>My pick.</span>" if pick else ""}</p></div>'
r=lambda a,b='',on='':f'<div class="r {on}"><i></i><span>{a}{f"<br><span class=mu>{b}</span>" if b else ""}</span></div>'
els='<section><h2>1. Sorting a loose end</h2><div class="o">'+o('1A','One question at a time','<span class="mu">Anniversary dinner</span><span class="q">Can you do something about it?</span><span class="btn pri">Yes</span><span class="btn">No, keep for later</span><span class="btn">No, delete it</span>','Teaches the habit as you go. Slower once you know it.',1)+o('1B','Everything on one card','<span class="q">Anniversary dinner</span><span class="fd"><span>First step</span><span class="mu">Ask Meera…</span></span><span class="fd"><span>Project</span><span class="mu">New</span></span><span class="fd"><span>Place</span><span class="mu">Calls</span></span><span class="btn pri">File it</span>','Fast for experts. Beginners face a form.')+o('1C','Sort into piles','<div class="s"><span class="btn">Later</span><span class="btn">Delete</span></div><span class="q" style="margin:auto;text-align:center">Anniversary dinner</span><div class="s"><span class="btn pri">Mine</span><span class="btn">With others</span></div>','Swipe on phone, arrow keys on desktop. Fun, but it skips deciding the first step.')+'</div></section>'
els+='<section style="--h:120px"><h2>2. How much each task shows</h2><div class="o">'+o('2A','Just the words',r(PL[0])+r(ME[0]),'Calmest. Project and time are one tap away.')+o('2B','Words and project',r(*PL)+r(*ME),'You see why each task matters.',1)+o('2C','Full detail',r(PL[0],'Kitchen repair, 5 min, low energy')+r(ME[0],'Anniversary dinner, 10 min, low energy'),'Good for choosing by time and energy. Busy.')+'</div></section>'
els+='<section style="--h:190px"><h2>3. Weekly reset</h2><div class="o">'+o('3A','Guided steps',r('Sort every loose end','','on')+r('Check last week and next week','','on')+r('Give every project a first step','2 projects are stuck')+r('Chase what’s with others')+r('Look through later'),'Hard to skip a step, and easy to resume.',1)+o('3B','What needs attention','<span class="fd"><span>Projects with no next step</span><b>2</b></span><span class="fd"><span>With others over a week</span><b>1</b></span><span class="fd"><span>Untouched for 30 days</span><b>4</b></span><span class="fd"><span>Loose ends</span><b>5</b></span>','Quickest for experts. You decide when you’re done.')+o('3C','One project at a time','<span class="mu">Project 3 of 4</span><span class="q">Study refit</span><span>Next: measure the study wall for shelves</span><span class="btn pri">Still right</span><div class="s"><span class="btn">Change</span><span class="btn">Later</span></div>','Thorough and calm. Slow with 40 projects.')+'</div></section>'
open('elements.html','w').write(f'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Elements</title><style>{E}</style><body>{els}</body></html>')
