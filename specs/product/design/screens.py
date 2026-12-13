"""Builds the main screens in the chosen look: C's layout, A's colours. Run: python3 screens.py"""
C=dict(co="#9ABBE0",ca="#93C6A5",er="#F6D06F",ho="#F08F78",an="#C2AFDA")
CSS="""
*{box-sizing:border-box}body{margin:0;font-family:var(--font-sans,system-ui);color:var(--foreground,#222)}
h2.cap{font-size:17px;margin:0 0 10px}h2.cap+.ph,.scroll+h2{margin-top:0}
.scroll{overflow-x:auto;border-radius:10px;margin-bottom:22px}
.m{font-family:'Overpass',sans-serif;background:#fff;color:#1B2938;font-size:15.5px;line-height:1.3}
.desk{width:712px;height:440px;border-radius:10px;overflow:hidden;border:1px solid var(--border,#ccc);display:flex;flex-direction:column}
.pair{display:flex;gap:40px;justify-content:center;flex-wrap:wrap}figure{margin:0}figcaption{font-size:14px;margin:0 0 8px;text-align:center;font-weight:600}
.phone{width:300px;height:590px;border-radius:32px;overflow:hidden;border:1px solid var(--border,#ccc);display:flex;flex-direction:column;position:relative}
.m ul{list-style:none;margin:0;padding:0}.m button{font:inherit;cursor:pointer;color:inherit}
.m button:focus-visible,.m input:focus-visible{outline:3px solid #1B2938;outline-offset:2px}
.top{display:flex;align-items:center;gap:18px;font-weight:700;padding:0 20px;height:58px;flex:none}.top .in{flex:1}
.in{border:2px solid #1B2938;border-radius:6px;padding:8px 12px 5px;font-weight:400;background:#fff}
.top span.on{border-bottom:3px solid #1B2938}.phone .top{height:auto;padding:26px 18px 12px;flex-wrap:wrap;justify-content:space-between;gap:12px}.phone .top .in{flex-basis:100%}
.bands{flex:1;display:flex}.desk .band{flex:1;padding:22px 16px}.desk .band.w{flex:1.25}.phone .bands{flex-direction:column}
.band h3{font-weight:800;letter-spacing:-.03em;line-height:1;margin:0;font-size:29px;display:flex;justify-content:space-between}.band li{margin-top:14px}.phone .band{flex:1;padding:10px 18px;display:flex;flex-direction:column;justify-content:center}.phone .band.open{flex:3}
.co{background:#9ABBE0}.ca{background:#93C6A5}.er{background:#F6D06F}.ho{background:#F08F78}.an{background:#C2AFDA}
label.t{display:flex;gap:10px;cursor:pointer}label.t input{appearance:none;flex:none;width:19px;height:19px;margin:0;border:2px solid #1B2938;border-radius:4px;cursor:pointer}label.t input:checked{background:#1B2938}label.t input:checked+span{text-decoration:line-through}
small{display:block;font-size:13px;margin-top:1px}
.body{flex:1;padding:24px 28px;display:flex;flex-direction:column}.phone .body{padding:24px 20px}
h1{font-weight:800;letter-spacing:-.03em;line-height:1.05;font-size:34px;margin:0 0 16px;text-wrap:balance}.phone h1{font-size:30px}
.btn{background:#1B2938;color:#fff!important;border:0;border-radius:6px;padding:13px 20px 10px;font-weight:700!important;text-align:center}.alt{background:#fff;border:2px solid #1B2938;border-radius:6px;padding:11px 18px 8px;font-weight:700!important}.lnk{background:none;border:0;padding:10px 0;text-decoration:underline;text-underline-offset:4px}
.stack{display:grid;gap:10px}.pl{display:flex;gap:10px;flex-wrap:wrap}.pl button{border:0;border-radius:6px;padding:14px 18px 11px;font-weight:800!important;font-size:18px}.phone .pl button{width:100%;text-align:left}
.said{margin:0 0 14px;font-size:16px}.split{flex:1;display:grid;grid-template-columns:250px 1fr}.side{border-right:2px solid #1B2938;padding:18px 0}.side li{padding:8px 20px}.side li.on{background:#F6D06F}.side b,.lst b{display:block}
.lst li{padding:12px 0;border-bottom:1px solid #B9C3C9}.stuck{font-weight:700;font-size:14px}.stuck:before{content:'';display:inline-block;width:10px;height:10px;border-radius:50%;background:#F08F78;border:2px solid #1B2938;margin-right:6px}
.fld{margin-bottom:14px}.fld>b{display:block;margin-bottom:5px;font-size:15px}.seg{display:flex;border:2px solid #1B2938;border-radius:6px;overflow:hidden}.seg button{flex:1;border:0;background:#fff;padding:9px 6px 6px}.seg .on{background:#1B2938;color:#fff;font-weight:700}
.pl button.sel{outline:3px solid #1B2938;outline-offset:2px}.sortd .pl button,.sortp .pl button{font-size:15.5px;padding:11px 12px 8px;width:auto}.cols{display:grid;grid-template-columns:1fr 1fr;gap:30px}.act{margin-top:auto;display:flex;gap:18px;align-items:center}.phone .sortp{padding:14px 18px 10px}.tr{display:flex;justify-content:space-between}.sortp .fld{margin-bottom:11px}.outs{display:flex;justify-content:space-between}.sortd .said b,.sortp .said b{font-size:22px;font-weight:800;letter-spacing:-.02em}
.steps li{display:flex;gap:12px;padding:8px 0}.steps i{flex:none;width:20px;height:20px;border-radius:50%;border:2px solid #1B2938}.steps .d i{background:#93C6A5}.steps .n{font-weight:700}.steps .n i{background:#F6D06F}
"""
t=lambda a,b='':f'<li><label class="t"><input type="checkbox"><span>{a}{f"<small>{b}</small>" if b else ""}</span></label></li>'
AG=("Draft the agenda for Thursday’s review","Q1 planning, due today");IN=("Compare three travel insurance quotes","Japan trip");PL=("Ring the plumber about the kitchen leak","Kitchen repair");ME=("Ask Meera for the venue quote","Anniversary dinner");PA=("Drop the passport forms at the post office","Japan trip");SH=("Measure the study wall for shelves","Study refit")
def band(k,h,xs=(),n='',c=''): return f'<section class="band {k} {c}"><h3>{h}{f"<span>{n}</span>" if n else ""}</h3>{"<ul>"+"".join(t(*x) for x in xs)+"</ul>" if xs else ""}</section>'
def top(on,n=5):
    return '<div class="top"><div class="in">What’s on your mind?</div>'+''.join(f'<span class="{"on" if x.startswith(on) else ""}">{x}</span>' for x in("Ready",f"Unsorted {n}" if n else "Unsorted","Projects","More"))+'</div>'
def ptop(on,n=5):
    return '<div class="top">'+''.join(f'<span class="{"on" if x.startswith(on) else ""}">{x}</span>' for x in("Ready",f"Unsorted {n}" if n else "Unsorted","Projects","More"))+'<div class="in">What’s on your mind?</div></div>'
def page(fn,title,parts):
    h=''
    for cap,desk,phones in parts:
        h+=f'<h2 class="cap">{cap}</h2><div class="scroll"><div class="desk m">{desk}</div></div><div class="pair" style="margin-bottom:34px">'+''.join(f'<figure><figcaption>{c}</figcaption><div class="phone m">{p}</div></figure>' for c,p in phones)+'</div>'
    open(fn,'w').write(f'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>{title}</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Overpass:wght@400;700;800&display=swap"><style>{CSS}</style><body>{h}</body></html>')
ready=top('Ready')+'<div class="bands">'+band('co','Computer',(AG,IN),c='w')+band('ca','Calls',(PL,ME),c='w')+band('er','Errands',(PA,))+band('ho','Home',(SH,))+'</div>'
pready=ptop('Ready')+'<div class="bands">'+band('co','Computer',(AG,IN),2,'open')+band('ca','Calls',(),2)+band('er','Errands',(),1)+band('ho','Home',(),1)+'</div>'
empty=ptop('Ready',0)+'<div class="body er" style="justify-content:center"><h1>Nothing is ready</h1><p class="said">Garden fence has no next step. Give it one, or enjoy the quiet.</p><button class="btn">Open Garden fence</button></div>'
seg=lambda on:'<div class="seg">'+''.join(f'<button class="{"on" if x==on else ""}">{x}</button>' for x in("Me","Someone else"))+'</div>'
def places(on=''): return '<div class="pl">'+''.join(f'<button class="{k}{" sel" if n==on else ""}">{n}</button>' for k,n in(("co","Computer"),("ca","Calls"),("er","Errands"),("ho","Home"),("an","Anywhere")))+'</div>'
fld=lambda l,b:f'<div class="fld"><b>{l}</b>{b}</div>'
FIRST='<div class="in">Ring the restaurant about Saturday</div>'
PJ='<div class="in" style="display:flex;justify-content:space-between"><span>Dad’s birthday, new</span><span>Change</span></div>'
outs='<button class="lnk">Keep for later</button><button class="lnk">Already done</button><button class="lnk">Delete</button>'
sort=top('Unsorted')+f'<div class="body sortd"><p class="said"><b>Dad’s birthday</b><small>Added yesterday, 4 more after this</small></p><div class="cols"><div>{fld("First step",FIRST)}{fld("Who",seg("Me"))}</div><div>{fld("Place",places("Calls"))}{fld("Project",PJ)}</div></div><div class="act"><button class="btn">File it</button>{outs}<button class="lnk" style="margin-left:auto">Add a date</button><button class="lnk">Skip</button></div></div>'
def sphone(who,mid,pj,lab="First step",w=FIRST): return f'<div class="body sortp"><div class="tr"><button class="lnk">Stop</button><button class="lnk">Skip</button></div><p class="said"><b>Dad’s birthday</b><small>Added yesterday, 4 more after this</small></p>{fld(lab,w)}{fld("Who",seg(who))}{mid}{fld("Project",pj)}<button class="lnk" style="text-align:left;padding:2px 0">Add a date</button><button class="btn" style="margin-top:auto">File it</button><div class="outs">{outs}</div></div>'
s1=sphone("Me",fld("Place",places("Calls")),PJ)
s2=sphone("Someone else",fld("Who has it",'<div class="in">Sana</div>'),PJ,"What you’re waiting for",'<div class="in">Guest list from Sana</div>')
projs=[("Japan trip","2 ready",0),("Q1 planning","1 ready",0),("Garden fence","No next step",1),("Kitchen repair","1 ready",0),("Study refit","1 ready",0),("Anniversary dinner","1 ready",0)]
pl=lambda on='':''.join(f'<li class="{"on" if n==on else ""}"><b>{n}</b><span class="{"stuck" if s else ""}">{d}</span></li>' for n,d,s in projs)
proj=top('Projects')+f'<div class="split"><ul class="side">{pl("Japan trip")}</ul><div class="body"><h1>Japan trip</h1><p class="said">Done when: flights, passports and insurance are sorted</p><ul class="lst">{t("Compare three travel insurance quotes","Computer")}{t("Drop the passport forms at the post office","Errands")}<li>Check visa rules<small>With Arun since 4 Dec</small></li></ul><button class="lnk" style="text-align:left">Add a step</button></div></div>'
pproj=ptop('Projects')+f'<div class="body" style="padding-top:8px"><ul class="lst">{pl()}</ul><button class="lnk" style="text-align:left">Add a project</button></div>'
oth=ptop('More')+'<div class="body" style="padding-top:8px"><h1>With others</h1><ul class="lst">'+t("Check visa rules","Arun, since 4 Dec")+t("Send the fence estimate","Dev, since 9 Dec")+t("Return the drill","Sana, since 11 Dec")+'</ul></div>'
st=[("Sort every loose end","","d"),("Look at last week and next week","","d"),("Give every project a next step","1 project is stuck","n"),("Chase what’s with others","",""),("Look through Later","","")]
steps='<ul class="steps">'+''.join(f'<li class="{c}"><i></i><span>{a}{f"<small>{b}</small>" if b else ""}</span></li>' for a,b,c in st)+'</ul>'
rs=top('More',0)+f'<div class="split" style="grid-template-columns:290px 1fr"><div class="side" style="padding:22px 20px">{steps}</div><div class="body"><h1>Garden fence has no next step</h1><p class="said">Done when: the back fence is replaced</p><div class="in" style="font-size:17px">What would move this along?</div><div style="display:flex;gap:12px;margin-top:18px"><button class="btn">Save and continue</button><button class="alt">Move to Later</button></div></div></div>'
prs='<div class="body" style="padding-top:44px"><h1>Weekly reset</h1><p class="said">Step 3 of 5. Your place is saved if you stop.</p>'+steps+'<button class="btn" style="margin-top:auto">Continue</button></div>'
fin='<div class="body ca" style="justify-content:center"><h1>You’re reset</h1><p class="said">Everything is sorted and all six projects have a next step. Next reset is Sunday 20 December.</p><button class="btn">See what’s ready</button></div>'
page('screen-1-ready.html','Ready',[('Ready',ready,[('Ready',pready),('When nothing is ready',empty)])])
page('screen-2-sort.html','Sorting',[('Sorting loose ends',sort,[('Yours to do',s1),('Someone else has it',s2)])])
page('screen-3-projects.html','Projects',[('Projects',proj,[('Projects',pproj),('With others',oth)])])
page('screen-4-reset.html','Weekly reset',[('Weekly reset',rs,[('Part way through',prs),('Finished',fin)])])
