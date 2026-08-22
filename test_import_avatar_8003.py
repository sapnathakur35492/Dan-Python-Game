#!/usr/bin/env python3
"""Live tests for Import Avatar on :8003 + Django client API checks."""
import io
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import http.cookiejar

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
import django
django.setup()

from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client
from training.models import RobotProfile

BASE = 'http://127.0.0.1:8003'
USER = 'import_qa_8003'
PASS = 'ImportTest123!'
ROOT = os.path.dirname(os.path.abspath(__file__))
fails = []
ok = []


def check(name, cond, detail=''):
    if cond:
        ok.append(name)
        print(f'[PASS] {name}')
    else:
        fails.append(name)
        extra = f' — {detail}' if detail else ''
        print(f'[FAIL] {name}{extra}')


def tiny_glb():
    return b'glTF' + b'\x02\x00\x00\x00' + b'\x00' * 20


def ensure_user():
    user, _ = User.objects.get_or_create(username=USER)
    user.set_password(PASS)
    user.save()
    profile, _ = RobotProfile.objects.get_or_create(user=user)
    profile.is_initialized = True
    profile.unit_name = 'IMPORT-QA'
    profile.avatar_url = '/static/models/xsquad_male.glb'
    profile.save()
    return user


class Live:
    def __init__(self):
        self.cj = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.cj))

    def open(self, path, data=None, headers=None, method=None):
        req = urllib.request.Request(BASE + path, data=data, method=method, headers=headers or {})
        try:
            with self.opener.open(req, timeout=30) as r:
                return r.status, r.read(), dict(r.headers)
        except urllib.error.HTTPError as e:
            return e.code, e.read(), dict(e.headers)

    def get(self, path):
        return self.open(path)

    def post_form(self, path, fields):
        body = urllib.parse.urlencode(fields).encode()
        return self.open(path, data=body, method='POST', headers={
            'Content-Type': 'application/x-www-form-urlencoded',
        })

    def post_multipart(self, path, fields, files=None):
        boundary = '----AVATestBoundary'
        buf = io.BytesIO()
        for k, v in (fields or {}).items():
            buf.write(f'--{boundary}\r\n'.encode())
            buf.write(f'Content-Disposition: form-data; name="{k}"\r\n\r\n'.encode())
            buf.write(str(v).encode() + b'\r\n')
        for name, (filename, content, ctype) in (files or {}).items():
            buf.write(f'--{boundary}\r\n'.encode())
            buf.write(
                f'Content-Disposition: form-data; name="{name}"; filename="{filename}"\r\n'.encode()
            )
            buf.write(f'Content-Type: {ctype}\r\n\r\n'.encode())
            buf.write(content)
            buf.write(b'\r\n')
        buf.write(f'--{boundary}--\r\n'.encode())
        return self.open(path, data=buf.getvalue(), method='POST', headers={
            'Content-Type': f'multipart/form-data; boundary={boundary}',
        })


def csrf_from(html):
    m = re.search(r'name=["\']csrfmiddlewaretoken["\'] value=["\']([^"\']+)', html)
    return m.group(1) if m else ''


def main():
    user = ensure_user()
    client = Client()
    check('django client login', client.login(username=USER, password=PASS))

    home = client.get('/home/')
    html = home.content.decode('utf-8', 'replace')
    check('GET /home/ 200', home.status_code == 200, str(home.status_code))
    check('home has IMPORT AVATAR', 'IMPORT AVATAR' in html)
    check('home links /character/import/', '/character/import/' in html)
    check('home still has AVATAR CREATE', 'AVATAR CREATE' in html)

    imp = client.get('/character/import/')
    ihtml = imp.content.decode('utf-8', 'replace')
    check('GET /character/import/ 200', imp.status_code == 200, str(imp.status_code))
    check('import has ADD FILE', 'ADD FILE' in ihtml)
    check('import has ADD NFT', 'ADD NFT' in ihtml)
    check('file input accept glb/fbx', 'accept=".glb,.fbx' in ihtml)
    check('wallet button present', 'CONNECT XAMAN' in ihtml)
    check('Xaman copy on import page', 'XAMAN' in ihtml and 'XRPL' in ihtml)
    check('xaman signin meta', 'xaman-signin' in ihtml)
    check('xrpl nfts meta', 'xrpl-nfts' in ihtml)
    check('import JS loaded', 'character_import.js' in ihtml)
    check('import CSS loaded', 'character_import.css' in ihtml)
    check('free roam url meta', 'free-roam-url' in ihtml)
    check('import api meta', 'import-api' in ihtml)

    with open(os.path.join(ROOT, 'static/js/character_import.js'), encoding='utf-8') as f:
        jst = f.read()
    check('JS rejects non glb/fbx', 'GLB OR FBX ONLY' in jst)
    check('JS requires Xaman for NFT', 'CONNECT XAMAN FIRST' in jst)
    check('JS has no MetaMask', 'ethereum' not in jst and 'MetaMask' not in jst)
    check('JS Xaman connect', 'connectXaman' in jst or 'CONNECTING XAMAN' in jst)
    check('JS sends to game view', 'sendToGame' in jst)

    with open(os.path.join(ROOT, 'static/js/free_roaming.js'), encoding='utf-8') as f:
        rjs = f.read()
    check('game importMode requireSkin false', 'importMode: true' in rjs and 'requireSkin: false' in rjs)
    check('imported mesh stays in game without file rig', 'AUTO-RIG NEXT' in rjs)

    r = client.post('/api/import-avatar/', {})
    check('empty import 400', r.status_code == 400, str(r.status_code))

    bad = SimpleUploadedFile('hero.obj', b'xxx', content_type='application/octet-stream')
    r = client.post('/api/import-avatar/', data={'source': 'file', 'file': bad})
    check('reject .obj', r.status_code == 400, r.content[:200])

    gltf = SimpleUploadedFile('hero.gltf', b'{}', content_type='model/gltf+json')
    r = client.post('/api/import-avatar/', data={'source': 'file', 'file': gltf})
    check('reject .gltf', r.status_code == 400, r.content[:200])

    glb = SimpleUploadedFile('hero.glb', tiny_glb(), content_type='model/gltf-binary')
    r = client.post('/api/import-avatar/', data={'source': 'file', 'file': glb})
    check('accept .glb 200', r.status_code == 200, r.content[:300])
    payload = r.json() if r.status_code == 200 else {}
    check('glb returns game_url', payload.get('status') == 'success' and 'free-roaming' in (payload.get('game_url') or ''))
    glb_url = payload.get('url') or ''
    check('glb url is media', '/media/imports/' in glb_url, glb_url)

    fbx = SimpleUploadedFile('hero.fbx', b'Kaydara FBX Binary  \x00', content_type='application/octet-stream')
    r = client.post('/api/import-avatar/', data={'source': 'file', 'file': fbx})
    check('accept .fbx 200', r.status_code == 200, r.content[:300])

    r = client.post('/api/import-avatar/', data={
        'source': 'nft',
        'nft_url': 'https://ipfs.io/ipfs/fake/avatar.glb',
    })
    check('nft without wallet 400', r.status_code == 400, r.content[:200])

    r = client.post('/api/import-avatar/', data={
        'source': 'nft',
        'wallet': '0x1111111111111111111111111111111111111111',
        'nft_url': 'https://ipfs.io/ipfs/QmTest/avatar.glb',
    })
    check('nft ethereum wallet 400', r.status_code == 400, r.content[:200])

    r = client.post('/api/import-avatar/', data={
        'source': 'nft',
        'wallet': '0xabc',
        'nft_url': 'https://example.com/pic.png',
    })
    check('nft png url 400', r.status_code == 400, r.content[:200])

    XRPL_TEST = 'rN7n7otQDd6FczFgLdqtyMVrn3LMVpNYv'
    r = client.post('/api/import-avatar/', data={
        'source': 'nft',
        'wallet': XRPL_TEST,
        'nft_url': 'https://ipfs.io/ipfs/QmTest/avatar.glb',
    })
    check('nft glb + Xaman r-address 200', r.status_code == 200, r.content[:300])
    nft_payload = r.json() if r.status_code == 200 else {}
    check(
        'nft game_url',
        'free-roaming' in (nft_payload.get('game_url') or '') and 'import=1' in (nft_payload.get('game_url') or ''),
    )

    profile = RobotProfile.objects.get(user=user)
    imported = (profile.appearance_data or {}).get('imported_avatar') or {}
    check('profile stores imported_avatar', bool(imported.get('url')), str(imported))

    roam = client.get('/story/free-roaming/?import=1')
    rhtml = roam.content.decode('utf-8', 'replace')
    check('GET free-roaming import 200', roam.status_code == 200, str(roam.status_code))
    check('roam-import meta present', 'name="roam-import"' in rhtml)
    check('imported url in roam meta', imported.get('url', '') in rhtml, imported.get('url'))
    check('free roam js present', 'free_roaming.js' in rhtml)

    from training.views import _hex_uri_to_text, _ipfs_to_http, _xrpl_address_ok
    check('hex URI decodes ipfs', _hex_uri_to_text('697066733a2f2f516d54657374').startswith('ipfs://'))
    check('ipfs to http', _ipfs_to_http('ipfs://QmTest') == 'https://ipfs.io/ipfs/QmTest')
    check('xrpl address ok', _xrpl_address_ok(XRPL_TEST))
    check('eth address not xrpl', not _xrpl_address_ok('0x1111111111111111111111111111111111111111'))

    r = client.post('/api/xaman/signin/')
    check('xaman signin without secret 501', r.status_code == 501, str(r.status_code) + ' ' + r.content[:160].decode('utf-8', 'replace'))

    r = client.get('/api/xrpl-nfts/')
    check('xrpl nfts missing account 400', r.status_code == 400)

    r = client.get('/api/xrpl-nfts/?account=0xabc')
    check('xrpl nfts eth account 400', r.status_code == 400)

    from django.test import override_settings
    with override_settings(XAMAN_TEST_NFTS=[{
        'id': 'TEST1',
        'name': 'Dan test NFT',
        'model_url': 'https://ipfs.io/ipfs/QmDan/avatar.glb',
    }]):
        r = client.get('/api/xrpl-nfts/?account=' + XRPL_TEST)
        check('xrpl nfts 200', r.status_code == 200, str(r.status_code) + ' ' + r.content[:180].decode('utf-8', 'replace'))
        data = r.json() if r.status_code == 200 else {}
        names = [n.get('name') for n in data.get('nfts') or []]
        check('dan test NFT in list', 'Dan test NFT' in names, names)

    # Live HTTP :8003
    live = Live()
    code, body, _ = live.get('/login/')
    check('live GET /login/ 200', code == 200)
    token = csrf_from(body.decode('utf-8', 'replace'))
    check('live csrf token', bool(token))
    code, body, _ = live.post_form('/login/', {
        'username': USER,
        'password': PASS,
        'csrfmiddlewaretoken': token,
    })
    check('live login ok', code in (200, 302), str(code))
    code, body, _ = live.get('/home/')
    html = body.decode('utf-8', 'replace')
    check('live /home/ 200', code == 200, str(code))
    check('live home IMPORT AVATAR', 'IMPORT AVATAR' in html)
    code, body, _ = live.get('/character/import/')
    html = body.decode('utf-8', 'replace')
    check('live import page 200', code == 200)
    check('live ADD FILE + ADD NFT', 'ADD FILE' in html and 'ADD NFT' in html)
    check('live CONNECT XAMAN', 'CONNECT XAMAN' in html)
    code, _, hdrs = live.get('/static/js/character_import.js')
    check('live import js 200', code == 200)
    code, _, _ = live.get('/static/css/character_import.css')
    check('live import css 200', code == 200)
    if glb_url:
        code, _, _ = live.get(glb_url)
        check('live media glb 200', code == 200, f'{code} {glb_url}')
    code, body, _ = live.get('/story/free-roaming/?import=1')
    html = body.decode('utf-8', 'replace')
    check('live free-roaming 200', code == 200, str(code))
    check('live roam-import meta', 'name="roam-import"' in html)
    check('live imported url in game view page', imported.get('url', '') in html, imported.get('url'))

    # live reject obj via API
    code, body, _ = live.post_multipart(
        '/api/import-avatar/',
        {'source': 'file'},
        {'file': ('bad.obj', b'nope', 'application/octet-stream')},
    )
    check('live reject obj 400', code == 400, f'{code} {body[:120]}')

    print('\n========================================')
    print(f'PASSED {len(ok)}  FAILED {len(fails)}')
    if fails:
        print('FAILED:', ', '.join(fails))
        sys.exit(1)
    print('ALL IMPORT AVATAR CHECKS PASSED')
    sys.exit(0)


if __name__ == '__main__':
    main()
