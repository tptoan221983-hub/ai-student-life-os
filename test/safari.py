# Chạy app trên nhân của Safari (WebKitGTK) với nền giả lập: các luồng chính và chiều cao mọi hộp thoại.
# Cần: apt install webkit2gtk-driver xvfb ; pip install selenium. Dùng: python3 test/safari.py [chiều rộng, tối thiểu 447]
import sys, os, json, time, subprocess, threading, functools, http.server, base64, uuid
from urllib.parse import unquote
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.environ.get("APP", os.path.join(os.path.dirname(HERE), "app")); MAU = os.path.join(HERE, "mau")
MOCK = open(os.path.join(HERE, "mock.js")).read() + "\n" + open(os.path.join(HERE, "ai.js")).read()
HOOK = r"""window.__err=[];addEventListener('error',e=>__err.push('ERR '+(e.message||e.target?.src||'?')+' @'+(e.filename||'').split('/').pop()+':'+e.lineno),true);addEventListener('unhandledrejection',e=>__err.push('REJ '+(e.reason?.stack||JSON.stringify(e.reason)||e.reason)));
window.__up=(b,t)=>fetch('/__up',{method:'POST',body:JSON.stringify([b,t])}).then(r=>r.text());window.__rm=async()=>true;window.__usage=async()=>({files:0,bytes:0,maxFiles:1000,maxBytes:2**30});window.__saved={};window.__dl=async(n,b)=>{__saved[n]=b};
window.T={sl:(ms)=>new Promise(r=>setTimeout(r,ms)),vis:(e)=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden'},
find:(t,sel='button,a,summary,label,[role=tab]')=>{const a=[...document.querySelectorAll(sel)].filter(e=>T.vis(e)&&((e.innerText||'').trim()===t||e.getAttribute('aria-label')===t));return a.at(-1)||[...document.querySelectorAll(sel)].filter(e=>T.vis(e)&&(e.innerText||'').includes(t)).at(-1)},
click:async(t,sel)=>{for(let i=0;i<40;i++){const e=T.find(t,sel);if(e){e.click();await T.sl(250);return}await T.sl(100)}throw Error('không thấy nút: '+t)},
set:(e,v)=>{const p=e instanceof HTMLTextAreaElement?HTMLTextAreaElement:e instanceof HTMLSelectElement?HTMLSelectElement:HTMLInputElement;Object.getOwnPropertyDescriptor(p.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))},
fill:async(l,v)=>{const lb=[...document.querySelectorAll('label')].filter(e=>T.vis(e)&&(e.innerText||'').trim().startsWith(l)).at(-1),e=lb?.control;if(!e)throw Error('không thấy ô: '+l);T.set(e,v);await T.sl(120)},
go:async(h,ms=450)=>{location.hash=h;await T.sl(ms)},until:async(f,ms=15000)=>{const t=Date.now();while(Date.now()-t<ms){const v=await f();if(v)return v;await T.sl(120)}throw Error('chờ quá lâu: '+f)},dlg:()=>[...document.querySelectorAll('dialog')].at(-1)?.innerText||'',
rows:(n)=>Object.entries(JSON.parse(localStorage.getItem('mockdb')||'{}')).filter(([k])=>k.split('/').at(-2)===n).map(([k,v])=>({id:k.split('/').pop(),...v})),
up:async(f)=>{const b=await(await fetch('/__mau/'+encodeURIComponent(f))).blob(),dt=new DataTransfer();dt.items.add(new File([b],f,{type:f.endsWith('.pdf')?'application/pdf':''}));const e=[...document.querySelectorAll('input[type=file]')].at(-1);e.files=dt.files;e.dispatchEvent(new Event('change',{bubbles:true}))}};"""
BLOB = {}
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".woff2": "font/woff2", ".wasm": "application/wasm"}
    def log_message(s, *a): pass
    def end_headers(s): s.send_header("Cache-Control", "no-store"); super().end_headers()
    def out(s, b, t): s.send_response(200); s.send_header("Content-Type", t); s.send_header("Content-Length", str(len(b))); s.end_headers(); s.wfile.write(b)
    def do_POST(s): b, t = json.loads(s.rfile.read(int(s.headers["Content-Length"]))); i = uuid.uuid4().hex; BLOB[i] = (base64.b64decode(b), t); s.out(i.encode(), "text/plain")
    def do_GET(s):
        p = s.path.split("?")[0]
        if p in ("/", "/index.html"): return s.out(open(os.path.join(ROOT, "index.html")).read().replace("<head>", f'<head><script>{HOOK}</script><script src="/__mock.js"></script>', 1).encode(), "text/html; charset=utf-8")
        if p == "/__mock.js": return s.out(MOCK.encode(), "text/javascript; charset=utf-8")
        if p.startswith("/_blob/"): return s.out(*BLOB[p[7:]])
        if p.startswith("/__mau/"): return s.out(open(os.path.join(MAU, unquote(p[7:])), "rb").read(), "application/octet-stream")
        return super().do_GET()
class WK:
    def __init__(s, w, h, port=8769):
        from selenium import webdriver; from selenium.webdriver.webkitgtk.options import Options; from selenium.webdriver.webkitgtk.service import Service
        s.x = subprocess.Popen(["Xvfb", ":79", "-screen", "0", "1600x1100x24"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); os.environ.update(DISPLAY=":79", TZ="Asia/Ho_Chi_Minh", WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS="1", LIBGL_ALWAYS_SOFTWARE="1", WEBKIT_DISABLE_COMPOSITING_MODE="1"); time.sleep(1)
        s.srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(H, directory=ROOT)); threading.Thread(target=s.srv.serve_forever, daemon=True).start(); s.url = f"http://127.0.0.1:{port}/"
        o = Options(); o.binary_location = os.environ.get("MINIBROWSER", "/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser"); o.add_argument("--automation")
        s.d = webdriver.WebKitGTK(options=o, service=Service(os.environ.get("WEBKITDRIVER", "/usr/bin/WebKitWebDriver"))); s.d.set_script_timeout(200); s.d.set_window_size(w, h); a = s.d.execute_script("return [innerWidth,innerHeight]"); s.d.set_window_size(2 * w - a[0], 2 * h - a[1]); s.d.get(s.url); time.sleep(2)
    def run(s, code):
        r = s.d.execute_async_script("const done=arguments[arguments.length-1];(async()=>{" + code + "})().then(v=>done({v:v===undefined?null:v}),e=>done({e:String(e?.message||e)}))")
        if r.get("e"): raise RuntimeError(r["e"])
        return r["v"]
    def err(s): return s.d.execute_script("const e=__err;window.__err=[];return e")
    def close(s):
        try: s.d.quit()
        except Exception: pass
        s.srv.shutdown(); s.srv.server_close(); s.x.terminate()
W = int(sys.argv[1]) if len(sys.argv) > 1 else 447; k = WK(W, 844 if W < 700 else 860); ok = 0; bad = []
def t(n, c, i=""):
    global ok
    if c: ok += 1
    else: bad.append(n); print("  SAI:", n, str(i)[:400])
def step(n, js, want):
    try: r = k.run(js)
    except Exception as e: return t(n, False, e)
    t(n, want(r), r); e = k.err(); t(n + ", không lỗi", not e, e); return r

step("khai báo ban đầu", "await T.click('Bắt đầu với dữ liệu của tôi');await T.fill('Bạn muốn được gọi là gì?','An');await T.fill('Trường','ĐH Thử');await T.click('Bắt đầu','dialog button');await T.sl(700);return [T.rows('profile')[0]?.name,T.rows('semesters').length]", lambda r: r == ["An", 1])
step("thêm môn", "await T.go('courses');await T.click('Thêm môn');await T.fill('Tên môn','Đại số tuyến tính');await T.fill('Số tín chỉ','3');await T.click('Lưu','dialog button');await T.sl(500);return T.rows('courses').map(c=>[c.name,c.credits])", lambda r: r == [["Đại số tuyến tính", 3]])
# Gõ phím thật vào ô ngày, ô giờ; lưu bằng Enter ngay khi con trỏ còn trong ô; chọn ngày bằng bảng lịch.
def keys(khung, nhan, chu):
    from selenium.webdriver.common.keys import Keys
    e = k.d.execute_script("const [a,b]=arguments;const f=[...document.querySelectorAll('dialog fieldset')].filter(x=>x.querySelector('legend')?.innerText.trim()===a).at(-1);return [...f.querySelectorAll('label')].find(l=>l.innerText.trim()===b).control", khung, nhan); e.click(); e.send_keys(chu.replace("\n", Keys.ENTER)); time.sleep(.15)
k.run("await T.go('courses');await T.click('Thêm môn');await T.fill('Tên môn','Cơ học đất')"); keys("Thi giữa kỳ", "Ngày thi", "05012027"); keys("Thi giữa kỳ", "Giờ thi", "13h30"); keys("Thi cuối kỳ", "Giờ thi", "0700"); keys("Thi cuối kỳ", "Ngày thi", "25/1/27\n")
step("gõ ngày giờ bằng phím thật, Enter để lưu", "await T.sl(700);const c=T.rows('courses').find(x=>x.name==='Cơ học đất'),e=T.rows('timetables').find(x=>x.courseId===c?.id);return [c?.examDate,c?.examTime,e?.date,e?.start,e?.end,!!document.querySelector('dialog[open]')]", lambda r: r == ["2027-01-25", "07:00", "2027-01-05", "13:30", "14:30", False])
step("bảng chọn ngày, chọn giờ", "await T.go('courses');await T.click('Thêm môn');await T.sl(200);const f=[...document.querySelectorAll('dialog fieldset')].at(-1),b=f.querySelectorAll('.when .ib');b[0].click();await T.sl(200);const p=document.querySelector('.pick'),q=p.getBoundingClientRect(),trong=q.top>=0&&q.bottom<=innerHeight&&q.left>=0&&q.right<=innerWidth;[...p.querySelectorAll('.cal button')].find(x=>x.innerText.trim()==='15'&&!x.classList.contains('out')).click();await T.sl(200);b[1].click();await T.sl(200);T.find('13 giờ','.pick button').click();await T.sl(100);T.find('30 phút','.pick button').click();await T.sl(200);const v=[...f.querySelectorAll('.when input')].map(x=>x.value);[...document.querySelectorAll('dialog')].at(-1).querySelector('header .ib').click();await T.sl(200);return [trong,/^15\\/\\d\\d\\/\\d{4}$/.test(v[0]),v[1],!!document.querySelector('.pick')]", lambda r: r == [True, True, "13:30", False])
step("tải PDF và đọc chữ", "await T.go('documents');await T.up('De cuong Co hoc ket cau.pdf');await T.until(()=>T.dlg().includes('AI đọc tài liệu'));return T.rows('documents')[0]?.pages", lambda r: r == 5)
step("AI đọc và duyệt", "await T.click('Bắt đầu đọc','dialog button');await T.until(()=>T.dlg().includes('Duyệt và lưu'),20000);await T.click('Duyệt và lưu','dialog button');await T.until(()=>T.dlg().includes('Lập kế hoạch'),20000);await T.click('Mở môn học','dialog button');await T.sl(600);return T.rows('course_topics').length", lambda r: r > 0)
for f in ("jbig2.pdf", "jpx.pdf"): step("bản quét " + f, f"await T.go('documents');await T.up('{f}');await T.until(()=>T.dlg().includes('AI đọc tài liệu'));document.querySelector('dialog .ib').click();await T.sl(300);await T.go('doc-'+T.rows('documents').find(x=>x.name==='{f}').id+'-1',2500);const c=document.querySelector('.dv canvas'),x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<x.length;i+=4)if(x[i]<128&&x[i+3])n++;return n", lambda r: r > 1000)
step("lập kế hoạch", "await T.go('plan');await T.click('Lập kế hoạch');await T.click('Tiếp tục','dialog button');await T.click('Xem kế hoạch','dialog button');await T.sl(500);await T.click('Xác nhận kế hoạch','dialog button');await T.until(()=>T.rows('study_sessions').length);await T.sl(600);return T.rows('study_sessions').flatMap(w=>Object.values(w.items)).length", lambda r: r > 2)
sid = step("mở buổi học", "const s=T.rows('study_sessions').flatMap(w=>Object.values(w.items)).filter(s=>s.kind==='learn').sort((a,b)=>a.date+a.start<b.date+b.start?-1:1)[0];await T.go('session-'+s.id,700);return s.id", bool)
step("đồng hồ chạy và tạm dừng", "await T.click('Bắt đầu 25 phút');await T.sl(1500);const a=document.querySelector('.clock').textContent;await T.click('Tạm dừng');return a", lambda r: r.startswith("24:"))
step("hỏi Tutor", "await T.click('Hỏi Tutor');await T.sl(300);T.set(document.querySelector('.ask textarea'),'Phản lực là gì?');await T.sl(100);[...document.querySelectorAll('.ask button')].at(-1).click();await T.until(()=>T.rows('chats').length);await T.sl(200);return T.rows('chats')[0].turns.map(t=>t.role)", lambda r: r == ["user", "assistant"])
step("kết thúc buổi học", f"await T.click('Kết thúc buổi học');await T.sl(900);const s=T.rows('study_sessions').flatMap(w=>Object.values(w.items)).find(s=>s.id==={json.dumps(sid)});return [s.status,location.hash]", lambda r: r == ["done", "#home"])
step("báo bận và dời lịch", "await T.go('timetable');await T.click('Tôi bận');T.set([...document.querySelectorAll('dialog textarea')].at(-1),'Ngày mai tôi bận từ 18h đến 22h');await T.sl(100);await T.click('Xem lịch mới','dialog button');await T.sl(500);const x=T.dlg();[...document.querySelectorAll('dialog footer .btn.pri')].at(-1).click();await T.sl(700);return [x.includes('App hiểu là bạn bận'),T.rows('timetables').filter(t=>t.kind==='busy').length]", lambda r: r == [True, 1])
step("thêm việc có hạn", "await T.go('tasks');await T.click('Thêm việc đầu tiên').catch(()=>T.click('Thêm việc'));await T.fill('Tên việc','Bài tập chương 1');await T.fill('Hạn nộp','2027-01-05');await T.click('Lưu','dialog button');await T.sl(500);return T.rows('tasks').map(t=>[t.title,t.due])", lambda r: ["Bài tập chương 1", "2027-01-05"] in r)
step("bảng điểm: gõ, tính, dính đầu bảng khi cuộn", """await T.go('grades',700);if([...document.querySelectorAll('button')].some(e=>e.innerText.trim()==='Chọn quy chế')){await T.click('Chọn quy chế');await T.click('ĐH Bách khoa','dialog button');await T.click('Lưu','dialog button');await T.sl(400)}
const at=(i,k)=>[...document.querySelectorAll('tr[data-id]')].filter(r=>!r.querySelector('.menu'))[i].querySelector('[data-k="'+k+'"]'),n0=T.rows('courses').length;for(const [k,v] of [['name','Sức bền vật liệu và cơ học kết cấu công trình'],['cr','3'],['s','8,5']]){const e=at(0,k);e.focus();T.set(e,v);await T.sl(80)}at(1,'name').focus();await T.sl(500);document.activeElement.blur();
const c=T.rows('courses').find(x=>x.name.startsWith('Sức bền vật liệu và')),ta=[...document.querySelectorAll('.gb textarea')].find(e=>e.value.startsWith('Sức bền vật liệu và')),slim=innerWidth<700;for(let i=0;i<6;i++){await T.click('Kỳ sau','.gbw button');await T.sl(200)}document.activeElement.blur();scrollTo(0,700);await T.sl(300);const h=document.querySelector('.gb thead').getBoundingClientRect(),v=(s)=>[...document.querySelectorAll(s)].filter(T.vis).length;
return {them:T.rows('courses').length-n0,mon:[c.credits,c.final],dinh:Math.round(h.top),cat:ta.scrollHeight>ta.clientHeight+1,tran:document.documentElement.scrollWidth-innerWidth,dai:v('.gb tr.band'),cot:v('.gb th.ky'),slim}""", lambda r: r["them"] == 1 and r["mon"] == [3, 8.5] and 45 <= r["dinh"] <= 70 and not r["cat"] and r["tran"] <= 0 and (r["dai"] >= 7 and not r["cot"] if r["slim"] else r["cot"] >= 7 and not r["dai"]))
step("mục Cải thiện: nhận xét, chọn môn, đổi mức điểm", """await T.go('grades',500);await T.click('Bảng điểm','[role=tab]');scrollTo(0,0);const at=(k)=>[...document.querySelectorAll('tr[data-id]')].filter(r=>!r.querySelector('.menu'))[0].querySelector('[data-k="'+k+'"]');for(const [k,v] of [['name','Toán cải thiện'],['cr','4'],['s','5,2']]){const e=at(k);e.focus();T.set(e,v);await T.sl(80)}document.activeElement.closest('tr').nextElementSibling?.querySelector('[data-k]')?.focus();await T.sl(500);document.activeElement.blur();
await T.click('Cải thiện','[role=tab]');await T.sl(300);const kq=()=>[...document.querySelectorAll('main [role=status]')].map(e=>e.innerText).find(x=>/toàn khóa|Đánh dấu/.test(x))||'',o=()=>[...document.querySelectorAll('.rt tbody tr')].find(r=>r.innerText.includes('Toán cải thiện')).querySelector('input'),nx=document.querySelector('main').innerText,a=kq(),da=o().checked;if(!da)o().click();await T.sl(200);const b=kq();await T.click('A (8,5)','.seg button');await T.sl(200);const c=kq();o().click();await T.sl(200);
return {nx:/học cải thiện/.test(nx),b,c,d:kq(),tran:document.documentElement.scrollWidth-innerWidth}""", lambda r: r["nx"] and "GPA toàn khóa từ" in r["b"] and "GPA toàn khóa từ" in r["c"] and r["b"] != r["c"] and "Đánh dấu môn" in r["d"] and r["tran"] <= 0)
step("sao lưu", "await T.go('prefs');await T.click('Xuất toàn bộ');await T.until(()=>Object.keys(__saved).length,8000);return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(Object.values(__saved)[0]),c=>c.charCodeAt(0)))).app", lambda r: r == "ai-student-life-os")
# Safari từng tính chiều cao thân hộp thoại bằng 0, chỉ còn tiêu đề. Mở lần lượt mọi hộp thoại trên dữ liệu mẫu và đo.
k.run("await T.go('prefs');await T.click('Xem dữ liệu mẫu');await T.sl(700)"); n = 0
for h in ("home", "timetable", "plan", "courses", "course-dstt", "course-dstt-cards", "course-dstt-notes", "course-dstt-docs", "course-dstt-info", "practice", "tasks", "grades", "documents", "life", "stats", "prefs"):
    r = k.run("const shut=async()=>{for(const d of [...document.querySelectorAll('dialog[open]')].reverse()){d.close();await T.sl(50)}};const at=async()=>{await shut();location.hash='notices';await T.sl(60);location.hash='" + h + "';await T.sl(350)};const L=()=>[...document.querySelectorAll('button')].filter(e=>T.vis(e)&&!e.disabled&&!e.closest('.tabbar,.side,.toasts,.banner,dialog'));const nm=e=>(e.getAttribute('aria-label')||e.innerText).trim();await at();const out=[],seen=new Set();for(const n of L().map(nm)){const q=n.replace(/\\d+/g,'#');if(!n||seen.has(q))continue;seen.add(q);await at();const b=L().find(e=>nm(e)===n);if(!b)continue;b.click();await T.sl(200);const d=[...document.querySelectorAll('dialog[open]')].at(-1);if(!d)continue;const m=d.querySelector('.mid'),f=d.querySelector('footer'),q2=d.getBoundingClientRect(),need=Math.min(m.scrollHeight,innerHeight*.5);out.push([n.slice(0,40),m.clientHeight>=need-2&&(!f||f.getBoundingClientRect().bottom<=q2.bottom+1)&&q2.bottom<=innerHeight+1,Math.round(m.clientHeight),m.scrollHeight])}await shut();return out")
    n += len(r); t(f"hộp thoại ở {h} đủ cao", all(x[1] for x in r), [x for x in r if not x[1]])
t("mở được nhiều hộp thoại", n > 30, n); e = k.err(); t("không lỗi khi mở hộp thoại", not e, e)
print(f"ĐẠT {ok}, SAI {len(bad)}", bad, f"({n} hộp thoại)"); k.close()
