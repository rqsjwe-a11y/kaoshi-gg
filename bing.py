import urllib.request, gzip, re, sys, socket, urllib.parse, html
socket.setdefaulttimeout(20)
H={"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
"Accept":"text/html,application/xhtml+xml,*/*;q=0.8","Accept-Language":"zh-CN,zh;q=0.9",
"Accept-Encoding":"gzip, deflate","Connection":"close"}
def get(u):
    r=urllib.request.Request(u, headers=H)
    d=urllib.request.urlopen(r).read()
    if d[:2]==b'\x1f\x8b': d=gzip.decompress(d)
    return d.decode('utf-8','ignore')
def clean(s):
    s=re.sub(r'<script.*?</script>','',s,flags=re.S)
    s=re.sub(r'<[^>]+>','',s)
    return re.sub(r'\s+',' ',html.unescape(s)).strip()
def search(q, pages=1):
    out=[]
    for p in range(pages):
        u="https://www.bing.com/search?q="+urllib.parse.quote(q)+"&count=20&first=%d&setlang=zh-CN&mkt=zh-CN"%(p*10+1)
        try: h=get(u)
        except Exception as e:
            print("ERR",e); break
        chunks=h.split('class="b_algo"')[1:]
        for c in chunks:
            c=c[:6000]
            a=re.search(r'<h2[^>]*>.*?<a[^>]*href="([^"]+)"[^>]*>(.*?)</a>', c, re.S)
            if not a: continue
            url=html.unescape(a.group(1)); title=clean(a.group(2))
            p2=re.search(r'<p class="b_lineclamp[^"]*"[^>]*>(.*?)</p>', c, re.S) or re.search(r'<p[^>]*>(.*?)</p>', c, re.S)
            snip=clean(p2.group(1)) if p2 else ''
            if title and url.startswith('http'):
                out.append({"t":title,"u":url,"s":snip})
    return out
if __name__=="__main__":
    q=" ".join(sys.argv[1:])
    res=search(q)
    print("###",q,len(res))
    for r in res: print("-",r["t"],"\n  ",r["u"],"\n   ",r["s"][:200])
