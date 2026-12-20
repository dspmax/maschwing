"""Opt-in, single-process pairing. Never expose the local display adapter as a route."""
import hashlib
import hmac
import json
import math
import re
import secrets
import threading
import time

READ = 'read-only'
EDIT = 'read-plus-tile-drift'
GRACE = 30 * 60
AWAY = 150
RESUME = '/maschwing/resume'
COOKIE = 'mw_project_session'
COOKIE_ATTRS = '; Path=' + RESUME + '; HttpOnly; SameSite=Strict'


def unique(items):
    obj = dict(items)
    if len(obj) != len(items):
        raise ValueError
    return obj


def valid(data):
    return (type(data) is dict and set(data) == {'version','scene','motion','speed','lighting'}
            and type(data['version']) is int and data['version'] == 1
            and data['scene'] in ('lake','soccer')
            and data['motion'] in ('classic','trails','dazzle','flow')
            and data['speed'] in ('slow','glide','quick')
            and data['lighting'] in ('rainbow','photo','off'))


def settings(data):
    return (type(data) is dict and set(data) == {'preset','revision'}
            and valid(data['preset']) and isinstance(data['revision'], str)
            and re.fullmatch('[a-f0-9]{16}', data['revision']))


class SessionGate:
    def __init__(self, instrument=None, now=time.monotonic, capacity=1):
        if capacity not in (1, 3) or (capacity > 1 and instrument is not None):
            raise ValueError('Multiple browsers require the read-only panel')
        self.capacity = capacity
        self._lock = threading.RLock()
        self._instrument = instrument
        self._now = now
        self._name = ''
        self._scope = READ
        self._generation = 0
        self.revoke()

    def revoke(self):
        with self._lock:
            self._peers = {}
            self._songs = {}
            self.cancel_code()
            self._generation += 1

    def cancel_code(self):
        with self._lock:
            self._pin = None
            self._until = self._tries = 0

    def invite(self):
        # Invoked only by the physical ADD button. One outstanding code.
        with self._lock:
            self._remaining()
            if self._pin or not 0 < len(self._peers) < self.capacity:
                return False
            self._issue()
            return True

    def _issue(self):
        self._pin = f'{secrets.randbelow(10**6):06d}'
        self._tries = 5
        self._until = self._now() + 120

    def open_pairing(self, device_name, scope=READ):
        with self._lock:
            self.revoke()
            if not isinstance(device_name, str) or not 1 <= len(device_name.strip()) <= 48 or not device_name.isprintable():
                raise ValueError('Invalid nickname')
            if scope not in (READ, EDIT) or (scope == EDIT and self._instrument is None):
                raise ValueError('Unavailable scope')
            self._name, self._scope = device_name.strip(), scope
            self._issue()

    def _remaining(self):
        now = self._now()
        for peer, deadline in tuple(self._peers.items()):
            if deadline <= now:
                del self._peers[peer]
        if self._pin and self._until <= now:
            self.cancel_code()
        deadline = self._until if self._pin else max(self._peers.values(), default=now)
        return math.ceil(deadline - now)

    def counts(self):
        with self._lock:
            self._remaining()
            recent = self._now() + GRACE - AWAY
            return len(self._peers), sum(t > recent for t in self._peers.values())

    def visible_pairing(self):
        with self._lock:
            left = self._remaining()
            if self._pin:
                return dict(code=self._pin, remaining=left, device=self._name, scope=self._scope)

    def _public(self):
        left = self._remaining()
        return dict(device=self._name, scope=self._scope, remaining=left,
                    paired=bool(self._peers), multiple=self.capacity > 1,
                    full=len(self._peers) >= self.capacity,
                    state='ready' if self._pin else 'busy' if self._peers else 'closed')

    def _connected(self, key):
        return dict(device=self._name, scope=self._scope, state='busy',
                    remaining=max(0, math.ceil(self._peers[self._id(key)] - self._now())),
                    multiple=self.capacity > 1)

    @staticmethod
    def _id(key):
        return hashlib.sha256(key.encode()).digest()

    def _exchange(self, data):
        self._remaining()
        if not self._pin or len(self._peers) >= self.capacity:
            return 410, {}
        if type(data) is not dict or set(data) != {'code'}:
            return 400, {}
        code = data['code']
        if not (isinstance(code, str) and re.fullmatch('[0-9]{6}', code)
                and hmac.compare_digest(code, self._pin)):
            self._tries -= 1
            if not self._tries:
                self.cancel_code()
                return 410, {}
            return 403, dict(tries=self._tries)
        key = secrets.token_urlsafe(32)
        self._peers[self._id(key)] = self._now() + GRACE
        self.cancel_code()
        return 200, dict(self._connected(key), key=key)

    def _contact(self, key):
        # Only an authenticated request can renew, never a status lookup
        # or an internal timer. Check expiry before accepting a late return.
        if not self._authorized(key):
            return False
        self._peers[self._id(key)] = self._now() + GRACE
        return True

    def _authorized(self, key):
        self._remaining()
        return self._id(key) in self._peers

    def post(self, request):
        h, path = request.headers, request.path
        public = path in ('/pair', '/pair-status', RESUME)
        request.close_connection = True

        def reply(status, result):
            request.reply(json.dumps(result).encode(), 'application/json', status)

        if (not request.host() or 'Transfer-Encoding' in h
                or any(len(h.get_all(k, [])) != 1 for k in ('Origin','Content-Length','Content-Type'))
                or h['Origin'] != 'http://' + h['Host'] or h['Content-Type'] != 'application/json'
                or len(h.get_all('X-Maschwing', [])) != (0 if public else 1)):
            return reply(403, {})
        limit = 320 if public or path == '/tile-drift' else 16384
        if not re.fullmatch('[1-9][0-9]{0,4}', h['Content-Length']) or int(h['Content-Length']) > limit:
            return reply(400, {})
        size = int(h['Content-Length'])
        try:
            raw = request.rfile.read(size)
            if len(raw) != size:
                return reply(400, {})
            data = json.loads(raw.decode('utf8'), object_pairs_hook=unique)
        except (ValueError, RecursionError, OSError):
            return reply(400, {})

        if path=='/song':
            key=h['X-Maschwing']
            with self._lock:
                if not self._authorized(key):return reply(401,{})
                if self._scope!=READ:return reply(403,{})
                generation=self._generation
            lane=request.server.transfer
            if not lane.acquire(False):return reply(429,{})
            try:
                if type(data)!=dict or set(data)!={'path','size'}:return reply(400,{})
                with request.server.library.master(data['path']) as (_,size,stamp):
                    if data['size']!=size:return reply(409,{})
                    version=stamp()
            except (OSError,ValueError,TypeError):return reply(400,{})
            finally:lane.release()
            with self._lock:
                if generation!=self._generation or not self._authorized(key):return reply(401,{})
                self._songs={k:v for k,v in self._songs.items() if k in self._peers}
                ticket=secrets.token_urlsafe(24)
                self._songs[self._id(key)]=(ticket,self._now()+15,data['path'],version)
                return reply(200,dict(ticket=ticket))

        # Read the bounded JSON body before replying busy. Never queue behind I/O.
        lane=getattr(request.server,{'/list':'scan','/file':'transfer'}.get(path,''),None)
        if lane is not None and not lane.acquire(False):return reply(429,{})
        try:return self._dispatch(request,h,path,data,reply)
        finally:
            if lane is not None:lane.release()

    def download(self,request):
        # Cookie is already scoped to RESUME. URL alone never authorizes a read.
        cookies=request.headers.get_all('Cookie',[])
        keys=[v.strip()[len(COOKIE)+1:] for c in cookies for v in c.split(';') if v.strip().startswith(COOKIE+'=')]
        if len(keys)!=1 or not re.fullmatch('[A-Za-z0-9_-]{43}',keys[0]):return request.reply(code=401)
        key=keys[0]
        with self._lock:
            if not self._authorized(key):return request.reply(code=401)
            peer=self._id(key)
            pending=self._songs.get(peer)
            if not pending or request.path!=RESUME+'/song/'+pending[0] or self._now()>=pending[1]:
                return request.reply(code=403)
            _,_,path,version=self._songs.pop(peer)
            generation=self._generation
        def live():
            with self._lock:return generation==self._generation and self._authorized(key)
        server=request.server
        if not server.transfer.acquire(False):return request.reply(code=429)
        started=False
        try:
            with server.library.master(path) as (f,left,stamp):
                if stamp()!=version or not live():return request.reply(code=409)
                request.song_name=path[-1]
                started=True
                request.headers_for(left,'application/octet-stream')
                while left and live():
                    block=f.read(min(65536,left))
                    if not block or not live():return
                    left-=len(block)
                    if not left and stamp()!=version:return
                    if not request.send_payload(block,live):return
        except (OSError,ValueError):
            if not started:return request.reply(code=400)
        finally:server.transfer.release()

    def _dispatch(self,request,h,path,data,reply):
        with self._lock:
            if path == '/pair-status':
                return reply(200, self._public()) if data == {} else reply(400, {})
            if path == '/pair':
                status,result = self._exchange(data)
                if status == 200:
                    request.pair_cookie = COOKIE + '=' + result['key'] + COOKIE_ATTRS
                return reply(status,result)
            if path == RESUME:
                if data != {} or len(h.get_all('Cookie', [])) != 1:
                    return reply(401,{})
                values = [part.strip()[len(COOKIE)+1:] for part in h['Cookie'].split(';')
                          if part.strip().startswith(COOKIE+'=')]
                if (len(values)!=1 or not re.fullmatch('[A-Za-z0-9_-]{43}',values[0])
                        or not self._contact(values[0])):
                    return reply(401,{})
                return reply(200, dict(self._connected(values[0]), key=values[0]))
            key = h['X-Maschwing']
            if not self._authorized(key):
                return reply(401, {})
            if path == '/end' and data == {'path': [], 'q': ''}:
                del self._peers[self._id(key)]
                request.pair_cookie = COOKIE + '=' + COOKIE_ATTRS + '; Max-Age=0'
                return reply(200, {})
            if path == '/presence' and data == {}:
                if not self._contact(key):return reply(401,{})
                return reply(200,self._connected(key))
            if path == '/tile-drift':
                return reply(403, {})
            if path not in ('/list','/file'):
                return reply(403, {})
            if not self._contact(key):return reply(401,{})
            server = request.server
            if path=='/list' and getattr(server, 'pair_generation', None) != self._generation:
                if hasattr(server, 'inventory'):
                    server.inventory.close()
                    del server.inventory
                server.pair_generation = self._generation
            generation = self._generation
            edit = self._scope == EDIT
            # One paged scan across the whole card. Only the owner may
            # continue/cancel it. Normal directory reads can interleave.
            if path=='/list' and type(data) is dict and set(data)=={'scan','cancel'}:
                owner = getattr(server,'scan_owner',None)
                inventory = getattr(server,'inventory',None)
                if inventory is not None:
                    inventory.expire()
                    if owner not in self._peers:
                        inventory.close()
                    if inventory.steps is not None and owner != self._id(key):
                        return reply(429,{})
                server.scan_owner = self._id(key)

        # Never hold the display lock across a file transfer.
        def live():
            with self._lock:
                return self._generation == generation and self._authorized(key)
        def remaining():
            with self._lock:
                if generation != self._generation or not self._authorized(key):return 0
                return self._connected(key)['remaining']
        request.library_request(data, None, edit, remaining, live)


def enable(server, gate, web):
    """Before serving, with a fresh asset mapping and the three paired assets staged."""
    assets = dict(server.assets)
    index, mime = assets['/index.html']
    if index.count(b'<body>') != 1 or index.count(b'</head>') != 1:
        raise ValueError('Expected a clean device shell')
    panel = (web / 'session.html').read_bytes()
    index = index.replace(b'<body>', b'<body data-session-pairing data-locked>' + panel)
    assets['/index.html'] = (index.replace(b'</head>', b'<link rel="stylesheet" href="session.css"></head>'), mime)
    assets['/session.css'] = ((web / 'session.css').read_bytes(), 'text/css; charset=utf-8')
    app, mime = assets['/app.js']
    assets['/app.js'] = ((web / 'session.js').read_bytes() + b'\n' + app, mime)
    # Only two workers and four open requests on the instrument. A browser
    # normally fans out six requests before even the first script can finish.
    # Build once in memory. Keep strict CSP and the HTML dependency order.
    index, mime = assets['/index.html']
    tag = rb'<script defer src="([a-zA-Z0-9_-]+\.js)"></script>'
    scripts = ['/' + name.decode('ascii') for name in re.findall(tag, index)]
    if (not scripts or scripts[-1] != '/app.js' or len(set(scripts)) != len(scripts)
            or set(scripts) != {name for name in assets if name.endswith('.js')}):
        raise ValueError('Unexpected script order or asset list')
    index = re.sub(tag, b'', index)
    index = index.replace(b'<link rel="stylesheet" href="session.css">', b'')
    index = index.replace(b'</head>', b'<script defer src="app.js"></script></head>')
    server.assets = {
        '/index.html': (index, mime),
        '/style.css': (assets['/style.css'][0] + b'\n' + assets['/session.css'][0], assets['/style.css'][1]),
        '/app.js': (b'\n;\n'.join(assets[name][0] for name in scripts), assets['/app.js'][1])
    }
    server.sessions = gate
