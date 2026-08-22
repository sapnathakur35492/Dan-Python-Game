/**
 * Import Avatar — file (GLB/FBX) or NFT (wallet first) into game view.
 * Auto-rig is a later slot: window.AVAImport + ava:import-mesh-ready
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

(function () {
  var canvas = document.getElementById('import-canvas');
  var statusEl = document.getElementById('import-status');
  if (!canvas) return;

  var FILE_OK = /\.(glb|fbx)($|\?)/i;
  var XRPL_OK = /^r[1-9A-HJ-NP-Za-km-z]{24,34}$/;
  var IMPORT_API = (document.querySelector('meta[name=import-api]') || {}).content || '/api/import-avatar/';
  var GAME_URL = (document.querySelector('meta[name=free-roam-url]') || {}).content || '/story/free-roaming/';
  var CSRF = (document.querySelector('meta[name=csrf]') || {}).content || '';
  var XAMAN_KEY = ((document.querySelector('meta[name=xaman-api-key]') || {}).content || '').trim();
  var XAMAN_SIGNIN = (document.querySelector('meta[name=xaman-signin]') || {}).content || '/api/xaman/signin/';
  var NFTS_API = (document.querySelector('meta[name=xrpl-nfts]') || {}).content || '/api/xrpl-nfts/';
  var currentRoot = null;
  var currentUrl = '';
  var currentSource = 'file';
  var currentFile = null;
  var walletAddress = '';
  var objectUrl = '';
  var sending = false;

  function setStatus(msg) {
    if (statusEl) statusEl.textContent = msg;
  }

  function isFbx(url) {
    return /\.fbx($|\?)/i.test(url || '');
  }

  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070b12);

  var camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  camera.position.set(0, 1.2, 3.4);

  var controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.target.set(0, 0.9, 0);

  scene.add(new THREE.HemisphereLight(0xc8e8ff, 0x1a1a22, 1.1));
  var key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(2.5, 6, 4);
  scene.add(key);
  var fill = new THREE.DirectionalLight(0x88ddff, 0.7);
  fill.position.set(-3, 2, -2);
  scene.add(fill);

  var grid = new THREE.GridHelper(6, 12, 0x0a3a44, 0x0a2230);
  grid.position.y = 0;
  scene.add(grid);

  var holder = new THREE.Group();
  scene.add(holder);

  function resize() {
    var w = canvas.clientWidth || canvas.parentElement.clientWidth;
    var h = canvas.clientHeight || 460;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  function inspect(root) {
    var info = { skinned: 0, bones: 0 };
    root.traverse(function (o) {
      if (o.isSkinnedMesh) info.skinned += 1;
      if (o.isBone) info.bones += 1;
    });
    return info;
  }

  function fit(root) {
    var box = new THREE.Box3().setFromObject(root);
    var size = box.getSize(new THREE.Vector3());
    var center = box.getCenter(new THREE.Vector3());
    var maxDim = Math.max(size.x, size.y, size.z) || 1;
    var scale = 1.8 / maxDim;
    root.position.sub(center.multiplyScalar(scale));
    root.scale.setScalar(scale);
    root.position.y += 0.05;
  }

  function clearMesh() {
    while (holder.children.length) {
      holder.remove(holder.children[0]);
    }
    currentRoot = null;
  }

  function onMeshInView(root, url, source) {
    currentRoot = root;
    currentUrl = url;
    currentSource = source;
    var info = inspect(root);
    var boneBit = info.bones ? (' · ' + info.bones + ' BONES') : '';
    var skinBit = info.skinned ? 'SKIN PRESENT' : 'MESH ONLY — NO SKIN';
    setStatus('MESH IN GAME VIEW — ' + skinBit + boneBit + ' · AUTO-RIG SLOT READY');
    var detail = {
      root: root,
      scene: scene,
      url: url,
      source: source,
      file: currentFile,
      wallet: walletAddress || '',
      skinned: info.skinned,
      bones: info.bones
    };
    window.dispatchEvent(new CustomEvent('ava:import-mesh-ready', { detail: detail }));
    if (typeof window.AVAImport.onMeshReady === 'function') {
      window.AVAImport.onMeshReady(detail);
    }
  }

  function applyRoot(root, url, source) {
    clearMesh();
    fit(root);
    holder.add(root);
    onMeshInView(root, url, source);
  }

  function loadFromUrl(url, source) {
    if (!url) {
      setStatus('NO FILE URL');
      return;
    }
    if (!FILE_OK.test(url) && url.indexOf('blob:') !== 0 && url.indexOf('ipfs') === -1) {
      setStatus('GLB OR FBX ONLY');
      return;
    }
    setStatus('LOADING INTO GAME VIEW…');
    function fail(err) {
      console.warn(err);
      setStatus('LOAD FAILED — CHECK FILE / URL');
    }
    if (isFbx(url) || (currentFile && /\.fbx$/i.test(currentFile.name || ''))) {
      new FBXLoader().load(url, function (obj) {
        applyRoot(obj, url, source);
      }, function (xhr) {
        if (xhr.total) setStatus('LOADING ' + Math.round((xhr.loaded / xhr.total) * 100) + '%');
      }, fail);
      return;
    }
    new GLTFLoader().load(url, function (gltf) {
      applyRoot(gltf.scene, url, source);
    }, function (xhr) {
      if (xhr.total) setStatus('LOADING ' + Math.round((xhr.loaded / xhr.total) * 100) + '%');
    }, fail);
  }

  function goToGame() {
    window.location.href = GAME_URL + (GAME_URL.indexOf('?') === -1 ? '?import=1' : '&import=1');
  }

  function sendToGame(fields, file) {
    if (sending) return;
    sending = true;
    setStatus('SENDING TO GAME VIEW…');
    var body = new FormData();
    Object.keys(fields || {}).forEach(function (k) {
      if (fields[k]) body.append(k, fields[k]);
    });
    if (file) body.append('file', file, file.name);
    fetch(IMPORT_API, {
      method: 'POST',
      headers: CSRF ? { 'X-CSRFToken': CSRF } : {},
      body: body,
      credentials: 'same-origin'
    }).then(function (res) { return res.json().then(function (j) { return { ok: res.ok, j: j }; }); })
      .then(function (out) {
        if (!out.ok || !out.j || out.j.status !== 'success') {
          sending = false;
          setStatus((out.j && out.j.message) || 'SAVE FAILED');
          return;
        }
        setStatus('OPENING GAME VIEW…');
        window.location.href = out.j.game_url || (GAME_URL + '?import=1');
      })
      .catch(function () {
        sending = false;
        setStatus('SAVE FAILED — TRY AGAIN');
      });
  }

  function acceptFile(file) {
    if (!file) return;
    var name = file.name || '';
    if (!/\.(glb|fbx)$/i.test(name)) {
      setStatus('REJECTED — GLB OR FBX ONLY');
      return;
    }
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    currentFile = file;
    objectUrl = URL.createObjectURL(file);
    if (file.size > 15 * 1024 * 1024) {
      setStatus('LARGE FILE — SENDING TO GAME VIEW…');
    }
    loadFromUrl(objectUrl, 'file');
    sendToGame({ source: 'file', wallet: walletAddress }, file);
  }

  function tick() {
    requestAnimationFrame(tick);
    controls.update();
    renderer.render(scene, camera);
  }
  tick();

  // Source tabs
  var btnFile = document.getElementById('btn-source-file');
  var btnNft = document.getElementById('btn-source-nft');
  var panelFile = document.getElementById('panel-file');
  var panelNft = document.getElementById('panel-nft');

  function setSource(which) {
    currentSource = which;
    btnFile.classList.toggle('is-on', which === 'file');
    btnNft.classList.toggle('is-on', which === 'nft');
    if (panelFile) panelFile.hidden = which !== 'file';
    if (panelNft) panelNft.hidden = which !== 'nft';
  }
  btnFile?.addEventListener('click', function () { setSource('file'); });
  btnNft?.addEventListener('click', function () { setSource('nft'); });

  // File
  var fileInput = document.getElementById('file-input');
  var drop = document.getElementById('file-drop');
  fileInput?.addEventListener('change', function () {
    acceptFile(fileInput.files && fileInput.files[0]);
  });
  ['dragenter', 'dragover'].forEach(function (ev) {
    drop?.addEventListener(ev, function (e) {
      e.preventDefault();
      drop.classList.add('is-drag');
    });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    drop?.addEventListener(ev, function (e) {
      e.preventDefault();
      drop.classList.remove('is-drag');
    });
  });
  drop?.addEventListener('drop', function (e) {
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    acceptFile(f);
  });

  // Wallet / NFT
  var btnWallet = document.getElementById('btn-wallet');
  var walletMeta = document.getElementById('wallet-meta');
  var nftRow = document.getElementById('nft-url-row');
  var nftUrl = document.getElementById('nft-url');
  var btnNftLoad = document.getElementById('btn-nft-load');
  var qrBox = document.getElementById('xaman-qr');
  var qrImg = document.getElementById('xaman-qr-img');
  var qrOpen = document.getElementById('xaman-open');
  var nftList = document.getElementById('nft-list');
  var payloadTimer = null;

  function shortAddr(address) {
    if (!address) return '';
    if (address.length < 12) return address;
    return address.slice(0, 6) + '…' + address.slice(-4);
  }

  function unlockNft(address) {
    walletAddress = address;
    if (btnWallet) {
      btnWallet.textContent = 'XAMAN CONNECTED';
      btnWallet.classList.add('is-on');
    }
    if (walletMeta) walletMeta.textContent = shortAddr(address);
    if (nftRow) nftRow.hidden = false;
    if (nftUrl) nftUrl.disabled = false;
    if (btnNftLoad) btnNftLoad.disabled = false;
    if (qrBox) qrBox.hidden = true;
    window.dispatchEvent(new CustomEvent('ava:wallet-connected', {
      detail: { address: address, wallet: 'xaman', context: 'import-avatar' }
    }));
    loadXrplNfts(address);
  }

  function loadXummSdk() {
    return new Promise(function (resolve, reject) {
      if (window.Xumm) return resolve(window.Xumm);
      var s = document.createElement('script');
      s.src = 'https://xaman.app/assets/cdn/xumm.min.js?v=ava1';
      s.onload = function () { resolve(window.Xumm); };
      s.onerror = function () { reject(new Error('Xaman SDK failed to load')); };
      document.head.appendChild(s);
    });
  }

  function connectXamanPkce() {
    if (!XAMAN_KEY) return Promise.reject(new Error('no_key'));
    return loadXummSdk().then(function (Xumm) {
      var sdk = new Xumm(XAMAN_KEY);
      return Promise.resolve(sdk.authorize()).then(function () {
        if (sdk.user && sdk.user.account) return sdk.user.account;
        if (typeof sdk.user === 'object' && sdk.user.then) return sdk.user.then(function (u) { return u && u.account; });
        return sdk.user;
      });
    }).then(function (account) {
      if (account && typeof account === 'object' && account.account) return account.account;
      return account;
    });
  }

  function pollPayload(uuid, tries) {
    tries = tries || 0;
    if (tries > 40) {
      setStatus('XAMAN SIGN-IN TIMED OUT — TAP CONNECT AGAIN');
      return;
    }
    fetch('/api/xaman/payload/' + encodeURIComponent(uuid) + '/', { credentials: 'same-origin' })
      .then(function (res) { return res.json(); })
      .then(function (j) {
        if (j && j.signed && XRPL_OK.test(j.account || '')) {
          unlockNft(j.account);
          setStatus('XAMAN CONNECTED — PICK A TEST NFT OR PASTE GLB/FBX');
          return;
        }
        if (j && j.cancelled) {
          setStatus('XAMAN SIGN-IN CANCELLED');
          if (qrBox) qrBox.hidden = true;
          return;
        }
        payloadTimer = setTimeout(function () { pollPayload(uuid, tries + 1); }, 2500);
      })
      .catch(function () {
        payloadTimer = setTimeout(function () { pollPayload(uuid, tries + 1); }, 2500);
      });
  }

  function connectXamanQr() {
    return fetch(XAMAN_SIGNIN, { method: 'POST', credentials: 'same-origin', headers: CSRF ? { 'X-CSRFToken': CSRF } : {} })
      .then(function (res) { return res.json().then(function (j) { return { ok: res.ok, j: j }; }); })
      .then(function (out) {
        if (!out.ok || !out.j || out.j.status !== 'success' || !out.j.uuid) {
          throw out.j || { message: 'Xaman QR unavailable' };
        }
        if (qrBox && qrImg && out.j.qr_png) {
          qrImg.src = out.j.qr_png;
          qrBox.hidden = false;
        }
        if (qrOpen && out.j.deeplink) qrOpen.href = out.j.deeplink;
        setStatus('SCAN QR IN XAMAN — OR OPEN IN APP');
        pollPayload(out.j.uuid, 0);
        return null;
      });
  }

  function renderNfts(items) {
    if (!nftList) return;
    nftList.innerHTML = '';
    if (!items || !items.length) {
      nftList.hidden = false;
      nftList.innerHTML = '<div class="import-wallet-meta orbitron">NO NFTS YET — PASTE A GLB/FBX URI OR WAIT FOR DAN TEST NFTS</div>';
      return;
    }
    nftList.hidden = false;
    items.forEach(function (nft) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nft-item';
      var label = (nft.test ? 'TEST · ' : '') + (nft.name || nft.id || 'NFT');
      var canLoad = !!(nft.model_url && (FILE_OK.test(nft.model_url) || (nft.model_url || '').indexOf('ipfs') !== -1));
      btn.innerHTML = '<strong>' + label + '</strong><div>' + (canLoad ? 'LOAD 3D INTO GAME' : 'NO GLB/FBX URI YET') + '</div>';
      btn.disabled = !canLoad;
      if (canLoad) {
        btn.addEventListener('click', function () {
          currentFile = null;
          loadFromUrl(nft.model_url, 'nft');
          sendToGame({ source: 'nft', nft_url: nft.model_url, wallet: walletAddress }, null);
        });
      }
      nftList.appendChild(btn);
    });
  }

  function loadXrplNfts(address) {
    setStatus('LOADING XRPL NFTS…');
    fetch(NFTS_API + '?account=' + encodeURIComponent(address), { credentials: 'same-origin' })
      .then(function (res) { return res.json(); })
      .then(function (j) {
        if (!j || j.status !== 'success') {
          setStatus((j && j.message) || 'NFT LOOKUP FAILED');
          renderNfts([]);
          return;
        }
        renderNfts(j.nfts || []);
        setStatus('XAMAN CONNECTED — SELECT AN NFT OR PASTE GLB/FBX');
      })
      .catch(function () {
        setStatus('NFT LOOKUP FAILED');
        renderNfts([]);
      });
  }

  async function connectWallet() {
    if (payloadTimer) clearTimeout(payloadTimer);
    setStatus('CONNECTING XAMAN…');
    if (walletMeta) walletMeta.textContent = 'OPEN XAMAN TO APPROVE SIGN-IN';
    try {
      if (XAMAN_KEY) {
        var account = await connectXamanPkce();
        if (XRPL_OK.test(account || '')) {
          unlockNft(account);
          setStatus('XAMAN CONNECTED — PICK A TEST NFT OR PASTE GLB/FBX');
          return;
        }
      }
    } catch (err) {
      console.warn('Xaman PKCE', err);
    }
    try {
      await connectXamanQr();
    } catch (err) {
      console.warn('Xaman QR', err);
      var msg = (err && err.message) || 'Xaman API key needed';
      setStatus('XAMAN KEY NEEDED — SET XAMAN_API_KEY (PKCE) OR KEY+SECRET (QR)');
      if (walletMeta) walletMeta.textContent = msg;
      window.dispatchEvent(new CustomEvent('ava:wallet-connect-request', {
        detail: { context: 'import-avatar', wallet: 'xaman' }
      }));
    }
  }

  btnWallet?.addEventListener('click', function () {
    connectWallet();
  });

  btnNftLoad?.addEventListener('click', function () {
    if (!walletAddress) {
      setStatus('CONNECT XAMAN FIRST');
      return;
    }
    if (!XRPL_OK.test(walletAddress)) {
      setStatus('XAMAN XRPL ADDRESS REQUIRED');
      return;
    }
    var url = (nftUrl && nftUrl.value || '').trim();
    if (!url) {
      setStatus('PASTE NFT .GLB / .FBX / IPFS URL');
      return;
    }
    if (!FILE_OK.test(url) && url.indexOf('ipfs') === -1) {
      setStatus('NFT MUST BE GLB OR FBX');
      return;
    }
    currentFile = null;
    loadFromUrl(url, 'nft');
    sendToGame({ source: 'nft', nft_url: url, wallet: walletAddress }, null);
  });

  window.addEventListener('ava:nft-model', function (e) {
    var url = e && e.detail && e.detail.url;
    if (!url) return;
    if (!walletAddress) {
      setStatus('CONNECT XAMAN BEFORE LOADING NFT');
      setSource('nft');
      return;
    }
    currentFile = null;
    setSource('nft');
    loadFromUrl(url, 'nft');
    sendToGame({ source: 'nft', nft_url: url, wallet: walletAddress }, null);
  });

  window.AVAImport = {
    getScene: function () { return scene; },
    getRoot: function () { return currentRoot; },
    getUrl: function () { return currentUrl; },
    getSource: function () { return currentSource; },
    getFile: function () { return currentFile; },
    getWallet: function () { return walletAddress; },
    connectXaman: connectWallet,
    loadUrl: function (url, source) { loadFromUrl(url, source || 'file'); },
    onMeshReady: null,
    applyAutoRig: function (fn) {
      if (typeof fn === 'function' && currentRoot) {
        return fn(currentRoot, scene);
      }
    },
    sendToGame: goToGame
  };
})();
