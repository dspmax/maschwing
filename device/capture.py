"""Opt-in screen capture from this instrument only. No caller-supplied tool or arguments."""
import base64
import http.client
import json
import re
import time

LIMIT=3*1024*1024

def require(ok, msg):
    if not ok:
        raise ValueError(msg)

def result(response,ident):
    stream=response.getheader("Content-Type","").lower().startswith("text/event-stream")
    def unpack(payload):
        obj=json.loads(payload)
        require(obj.get("jsonrpc")=="2.0","Protocol error")
        if obj.get("id")!=ident:return None
        require("error" not in obj and isinstance(obj.get("result"),dict),"MCP error")
        return obj["result"]
    if not stream:
        data=response.read(LIMIT+1)
        require(len(data)<=LIMIT,"Too large")
        value=unpack(data)
        require(value is not None,"Unexpected ID")
        return value
    left=LIMIT
    end=time.monotonic()+5
    lines=[]
    while left>0 and time.monotonic()<end:
        raw=response.readline(left+1)
        left-=len(raw)
        require(left>=0,"Too large")
        line=raw.rstrip(b"\r\n")
        if not lines and line.lstrip().startswith(b"{"):
            value=unpack(line)
            if value is not None:return value
        if line.startswith(b"data:"):
            lines.append(line[5:].lstrip())
        elif not line and lines:
            value=unpack(b"\n".join(lines))
            if value is not None:return value
            lines=[]
        if not raw:break
    raise ValueError("Incomplete event")

class Capture:
    def __init__(self):
        self.session=None
        self.ready=False
        self.count=0
        self.version="2025-03-26"
    def headers(self):
        h={"Content-Type":"application/json","Accept":"application/json, text/event-stream"}
        if self.session:h["Mcp-Session-Id"]=self.session
        if self.ready:h["MCP-Protocol-Version"]=self.version
        return h
    def close(self):
        if self.session:
            conn=http.client.HTTPConnection("127.0.0.1",3009,timeout=1)
            try:
                conn.request("DELETE","/mcp",headers=self.headers())
                conn.getresponse().close()
            except Exception:pass
            finally:conn.close()
        self.session=None
        self.ready=False
    def rpc(self,method,params=None):
        req={"jsonrpc":"2.0","method":method}
        if params is not None:
            self.count+=1
            req.update(id=self.count,params=params)
        conn=http.client.HTTPConnection("127.0.0.1",3009,timeout=3)
        try:
            conn.request("POST","/mcp",json.dumps(req),self.headers())
            with conn.getresponse() as resp:
                require(200<=resp.status<300,"Unavailable")
                if method=="initialize":
                    sid=resp.getheader("Mcp-Session-Id")
                    require(not sid or re.fullmatch(r"[!-~]{1,256}",sid),"Invalid session")
                    self.session=sid
                if params is not None:return result(resp,self.count)
        finally:conn.close()
    def screenshot(self):
        if not self.ready:
            hello=self.rpc("initialize",{"protocolVersion":"2025-03-26","capabilities":{},
                                        "clientInfo":{"name":"maschwing","version":"0.2.0"}})
            version=hello["protocolVersion"]
            require(re.fullmatch(r"\d{4}-\d{2}-\d{2}",version),"Invalid version")
            self.version=version
            self.ready=True
            self.rpc("notifications/initialized")
        reply=self.rpc("tools/call",{"name":"get_hardware_screenshot","arguments":{}})
        require(not reply.get("isError"),"Command failed")
        item=next((v for v in reply.get("content",[]) if v.get("type")=="image"),None)
        require(item and item.get("mimeType","image/png")=="image/png","Expected PNG")
        png=base64.b64decode(item["data"],validate=True)
        require(png[:24]==bytes.fromhex("89504e470d0a1a0a0000000d49484452000003c000000110")
                and png.endswith(bytes.fromhex("0000000049454e44ae426082")),"Unexpected display")
        return png

    def frame(self):
        # A second tab shares the last frame. Slow calls never trigger a catch-up burst.
        now=time.monotonic()
        if now < getattr(self,"next_capture",0):
            return self.last
        try:
            self.last=self.screenshot()
        except Exception:
            self.close()
            self.last=None
        self.next_capture=time.monotonic()+(0.9 if self.last else 3)
        return self.last
