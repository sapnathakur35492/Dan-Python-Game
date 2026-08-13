/**
 * Free Roaming — ship deck movement test.
 * - Procedural ship corridor (replaceable later via FREE_ROAM_ENVIRONMENT GLB)
 * - Animated locomotion (Dan RPG Idle/Run/Sprint pack) until skinned XSQUAD arrives
 * - WASD / arrows + Shift sprint + mobile joystick
 * - window.AVAFreeRoam.setCharacterUrl(url) for future wallet/NFT GLB injection
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

(function () {
  var canvas = document.getElementById('roam-canvas');
  var statusEl = document.getElementById('roam-status');
  if (!canvas) return;

  var CHARACTER_URL = (document.querySelector('meta[name=roam-character]') || {}).content || '/static/models/animations/rpg_unarmed.glb';
  var ENV_URL = (document.querySelector('meta[name=roam-environment]') || {}).content || '';
  var USE_PROCEDURAL = ((document.querySelector('meta[name=roam-procedural]') || {}).content || '1') === '1';
  var HALLWAY_TEX = (document.querySelector('meta[name=hallway-tex]') || {}).content || '/static/img/hallway_bg.png';

  function setStatus(msg) {
    if (statusEl) statusEl.textContent = msg;
  }

  // ── Scene ──────────────────────────────────────────────
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;

  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1524);
  scene.fog = new THREE.Fog(0x0b1524, 22, 70);

  var camera = new THREE.PerspectiveCamera(60, canvas.clientWidth / Math.max(canvas.clientHeight, 1), 0.1, 120);
  camera.position.set(0, 1.6, 6);

  // Key lighting (bright ship deck for movement test + dark armour)
  var ambient = new THREE.AmbientLight(0xffffff, 0.55);
  scene.add(ambient);
  var hemi = new THREE.HemisphereLight(0xd7f7ff, 0x3a4558, 1.15);
  scene.add(hemi);
  var key = new THREE.SpotLight(0xffffff, 6.5, 60, Math.PI / 3.2, 0.25, 1);
  key.position.set(2.5, 7, 5);
  key.target.position.set(0, 1, 0);
  key.castShadow = true;
  scene.add(key);
  scene.add(key.target);
  var fill = new THREE.DirectionalLight(0xffffff, 1.8);
  fill.position.set(-5, 5, -2);
  scene.add(fill);
  var rim = new THREE.PointLight(0x66f0ff, 3.2, 35);
  rim.position.set(0, 2.8, -3);
  scene.add(rim);
  var top = new THREE.SpotLight(0xffffff, 3.5, 45, Math.PI / 4, 0.45, 1);
  top.position.set(0, 9, 0);
  top.target.position.set(0, 0, 0);
  scene.add(top);
  scene.add(top.target);

  // Player root (capsule collider + optional GLB visual)
  var player = new THREE.Group();
  player.position.set(0, 0, 8);
  scene.add(player);

  var placeholderGeo = new THREE.CapsuleGeometry(0.35, 0.9, 4, 8);
  var placeholderMat = new THREE.MeshStandardMaterial({ color: 0x1a2a33, metalness: 0.6, roughness: 0.35, emissive: 0x003344, emissiveIntensity: 0.25 });
  var placeholder = new THREE.Mesh(placeholderGeo, placeholderMat);
  placeholder.position.y = 0.95;
  placeholder.castShadow = true;
  player.add(placeholder);

  var characterRoot = new THREE.Group();
  player.add(characterRoot);

  var yaw = 0;
  var pitch = 0.15;
  var keys = Object.create(null);
  var joy = { x: 0, y: 0, active: false };
  var walls = []; // {minX,maxX,minZ,maxZ}
  var clock = new THREE.Clock();

  // Smooth locomotion
  var WALK_SPEED = 2.4;
  var RUN_SPEED = 4.6;
  var SPRINT_SPEED = 7.0;
  var ACCEL = 10.0;
  var DECEL = 12.0;
  var TURN_SMOOTH = 10.0;
  var moveSpeed = 0;
  var facingYaw = 0;
  var mixer = null;
  var actions = {};
  var activeLocomotion = '';
  var fadeSec = 0.22;

  // ── Procedural ship corridor ───────────────────────────
  function addWallBox(x, y, z, w, h, d, mat) {
    var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    scene.add(mesh);
    // floor-plane collision footprint
    walls.push({
      minX: x - w / 2 - 0.2,
      maxX: x + w / 2 + 0.2,
      minZ: z - d / 2 - 0.2,
      maxZ: z + d / 2 + 0.2,
      solid: h > 1.2 // only tall walls block
    });
    return mesh;
  }

  function buildProceduralShip(tex) {
    setStatus('BUILDING SHIP DECK…');
    var floorMat = new THREE.MeshStandardMaterial({
      color: 0x3a4a5c,
      metalness: 0.35,
      roughness: 0.55,
      map: tex || null,
      emissive: 0x0a1520,
      emissiveIntensity: 0.25
    });
    if (tex) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(4, 12);
      floorMat.map = tex;
    }
    var wallMat = new THREE.MeshStandardMaterial({
      color: 0x2a3848,
      metalness: 0.4,
      roughness: 0.55,
      map: tex || null,
      emissive: 0x081018,
      emissiveIntensity: 0.2
    });
    var accentMat = new THREE.MeshStandardMaterial({
      color: 0x00f3ff,
      emissive: 0x00f3ff,
      emissiveIntensity: 2.6,
      metalness: 0.2,
      roughness: 0.3
    });
    var panelMat = new THREE.MeshStandardMaterial({
      color: 0x243040,
      metalness: 0.55,
      roughness: 0.4,
      emissive: 0x003040,
      emissiveIntensity: 0.55
    });

    // Floor + ceiling
    var floor = new THREE.Mesh(new THREE.BoxGeometry(8, 0.2, 48), floorMat);
    floor.position.set(0, 0, 0);
    floor.receiveShadow = true;
    scene.add(floor);

    var ceiling = new THREE.Mesh(new THREE.BoxGeometry(8, 0.15, 48), panelMat);
    ceiling.position.set(0, 3.6, 0);
    scene.add(ceiling);

    // Side walls (long corridor)
    addWallBox(-4.1, 1.8, 0, 0.3, 3.6, 48, wallMat);
    addWallBox(4.1, 1.8, 0, 0.3, 3.6, 48, wallMat);
    // End caps
    addWallBox(0, 1.8, -24.1, 8.4, 3.6, 0.3, wallMat);
    addWallBox(0, 1.8, 24.1, 8.4, 3.6, 0.3, wallMat);

    // Remove floor/ceiling from solid collision — only walls with solid flag
    walls = walls.filter(function (w) { return w.solid; });

    // Emissive light strips + bulkheads + ceiling lamps
    for (var i = -20; i <= 20; i += 4) {
      var stripL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 2.2), accentMat);
      stripL.position.set(-3.9, 2.4, i);
      scene.add(stripL);
      var stripR = stripL.clone();
      stripR.position.x = 3.9;
      scene.add(stripR);

      var floorStrip = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.04, 2.4), accentMat);
      floorStrip.position.set(0, 0.12, i);
      scene.add(floorStrip);

      var bulk = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.2, 0.25), panelMat);
      bulk.position.set(-3.7, 1.6, i + 2);
      scene.add(bulk);
      var bulk2 = bulk.clone();
      bulk2.position.x = 3.7;
      scene.add(bulk2);

      var lamp = new THREE.PointLight(0xffffff, 1.4, 12);
      lamp.position.set(0, 3.2, i);
      scene.add(lamp);
      var sideLamp = new THREE.PointLight(0x66e8ff, 0.9, 10);
      sideLamp.position.set(-3.2, 2.2, i);
      scene.add(sideLamp);
    }

    // Center console props
    var consoleMesh = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 1.2), panelMat);
    consoleMesh.position.set(0, 0.55, -6);
    consoleMesh.castShadow = true;
    scene.add(consoleMesh);
    walls.push({ minX: -1.0, maxX: 1.0, minZ: -6.8, maxZ: -5.2, solid: true });

    setStatus('SHIP DECK ONLINE');
  }

  function loadEnvironmentThenCharacter() {
    var loader = new THREE.TextureLoader();
    loader.load(
      HALLWAY_TEX,
      function (tex) {
        tex.colorSpace = THREE.SRGBColorSpace;
        if (ENV_URL) {
          loadEnvGlb(ENV_URL, function () {
            // still add soft procedural floor if env has no collision
            loadCharacter(CHARACTER_URL);
          }, function () {
            buildProceduralShip(tex);
            loadCharacter(CHARACTER_URL);
          });
        } else if (USE_PROCEDURAL) {
          buildProceduralShip(tex);
          loadCharacter(CHARACTER_URL);
        } else {
          buildProceduralShip(tex);
          loadCharacter(CHARACTER_URL);
        }
      },
      undefined,
      function () {
        buildProceduralShip(null);
        loadCharacter(CHARACTER_URL);
      }
    );
  }

  function loadEnvGlb(url, onOk, onFail) {
    setStatus('LOADING SHIP ENVIRONMENT…');
    var gltfLoader = new GLTFLoader();
    gltfLoader.load(
      url,
      function (gltf) {
        var root = gltf.scene;
        root.traverse(function (o) {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        scene.add(root);
        setStatus('SHIP ENVIRONMENT LOADED');
        onOk && onOk();
      },
      function (xhr) {
        if (xhr.total) {
          setStatus('ENV ' + Math.round((xhr.loaded / xhr.total) * 100) + '%');
        }
      },
      function () {
        setStatus('ENV MISSING — USING TEST DECK');
        onFail && onFail();
      }
    );
  }

  function clearCharacterVisual() {
    while (characterRoot.children.length) {
      var c = characterRoot.children.pop();
      characterRoot.remove(c);
    }
    if (mixer) {
      mixer.stopAllAction();
      mixer = null;
    }
    actions = {};
    activeLocomotion = '';
  }

  function findClip(gltf, names) {
    var list = gltf.animations || [];
    for (var i = 0; i < names.length; i++) {
      var want = names[i].toLowerCase();
      for (var j = 0; j < list.length; j++) {
        var n = (list[j].name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        var w = want.replace(/[^a-z0-9]/g, '');
        if (n === w || n.indexOf(w) >= 0) return list[j];
      }
    }
    return null;
  }

  function setupLocomotion(gltf) {
    mixer = null;
    actions = {};
    activeLocomotion = '';
    if (!gltf.animations || !gltf.animations.length) return false;

    mixer = new THREE.AnimationMixer(gltf.scene);
    var idleClip = findClip(gltf, ['UnarmedIdle', 'Idle']);
    var runClip = findClip(gltf, ['UnarmedRunForward', 'RunForward', 'Run']);
    var sprintClip = findClip(gltf, ['UnarmedSprint', 'Sprint']);
    var walkClip = findClip(gltf, ['UnarmedWalkInjured', 'Walk']);

    if (idleClip) actions.idle = mixer.clipAction(idleClip);
    if (walkClip) actions.walk = mixer.clipAction(walkClip);
    if (runClip) actions.run = mixer.clipAction(runClip);
    if (sprintClip) actions.sprint = mixer.clipAction(sprintClip);

    Object.keys(actions).forEach(function (k) {
      actions[k].enabled = true;
      actions[k].setEffectiveTimeScale(1);
      actions[k].setEffectiveWeight(1);
      actions[k].clampWhenFinished = false;
      if (k === 'idle' || k === 'walk' || k === 'run' || k === 'sprint') {
        actions[k].setLoop(THREE.LoopRepeat, Infinity);
      }
    });

    if (actions.idle) {
      actions.idle.play();
      activeLocomotion = 'idle';
    } else if (actions.run) {
      actions.run.play();
      activeLocomotion = 'run';
    }
    return !!(actions.idle || actions.run || actions.sprint);
  }

  function playLocomotion(name) {
    if (!mixer || !actions[name] || activeLocomotion === name) return;
    var next = actions[name];
    var prev = actions[activeLocomotion];
    next.reset();
    next.setEffectiveWeight(1);
    next.play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, fadeSec, false);
    }
    activeLocomotion = name;
  }

  function updateLocomotionAnim(inputMag, sprinting) {
    if (!mixer) return;
    if (inputMag < 0.08) {
      playLocomotion(actions.idle ? 'idle' : (actions.run ? 'run' : ''));
      if (actions.idle) actions.idle.setEffectiveTimeScale(1);
      return;
    }
    if (sprinting && actions.sprint) {
      playLocomotion('sprint');
      actions.sprint.setEffectiveTimeScale(1);
      return;
    }
    if (inputMag < 0.45 && actions.walk) {
      playLocomotion('walk');
      actions.walk.setEffectiveTimeScale(0.95 + inputMag * 0.4);
      return;
    }
    if (actions.run) {
      playLocomotion('run');
      // Stick magnitude scales run pace for smoother feel
      actions.run.setEffectiveTimeScale(0.85 + inputMag * 0.35);
      return;
    }
    if (actions.walk) playLocomotion('walk');
  }

  function loadCharacter(url) {
    if (!url) {
      setStatus('NO CHARACTER URL');
      return;
    }
    setStatus('LOADING CHARACTER…');
    var gltfLoader = new GLTFLoader();
    var loadUrl = url + (url.indexOf('?') === -1 ? '?v=6' : '&v=6');
    gltfLoader.load(
      loadUrl,
      function (gltf) {
        clearCharacterVisual();
        var model = gltf.scene;
        // Fit character to ~1.8m tall (prefer height axis for humanoids)
        var box = new THREE.Box3().setFromObject(model);
        var size = new THREE.Vector3();
        box.getSize(size);
        var height = size.y || Math.max(size.x, size.z) || 1;
        var scale = 1.8 / height;
        model.scale.setScalar(scale);
        box.setFromObject(model);
        var center = new THREE.Vector3();
        box.getCenter(center);
        model.position.x -= center.x;
        model.position.z -= center.z;
        model.position.y = -box.min.y;
        // RPG / Blender glTF already faces movement -Z; do not add Math.PI or the
        // avatar moonwalks / faces opposite the D-pad while running "forward".
        model.rotation.y = 0;
        model.traverse(function (o) {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
            if (o.material) {
              var mats = Array.isArray(o.material) ? o.material : [o.material];
              mats.forEach(function (mat) {
                if (!mat) return;
                if ('metalness' in mat) mat.metalness = Math.min(mat.metalness == null ? 0.5 : mat.metalness, 0.7);
                if ('roughness' in mat) mat.roughness = Math.max(mat.roughness == null ? 0.45 : mat.roughness, 0.3);
                if ('envMapIntensity' in mat) mat.envMapIntensity = 1.4;
                if (mat.color && mat.color.r < 0.08 && mat.color.g < 0.08 && mat.color.b < 0.08) {
                  mat.color.setHex(0x2a3340);
                }
                mat.needsUpdate = true;
              });
            }
          }
        });
        characterRoot.add(model);
        placeholder.visible = false;

        var hasAnim = setupLocomotion(gltf);
        if (hasAnim) {
          setStatus('LOCOMOTION READY — MOVE TO WALK / RUN');
        } else {
          setStatus('CHARACTER READY — (NO SKELETON ANIMS ON THIS GLB)');
        }
      },
      function (xhr) {
        if (xhr.total) {
          setStatus('CHARACTER ' + Math.round((xhr.loaded / xhr.total) * 100) + '%');
        } else {
          setStatus('LOADING CHARACTER…');
        }
      },
      function (err) {
        console.warn(err);
        placeholder.visible = true;
        setStatus('CHARACTER LOAD FAILED — CAPSULE PROXY ACTIVE');
      }
    );
  }

  // Public hook for wallet / NFT GLB injection later
  window.AVAFreeRoam = {
    setCharacterUrl: function (url) {
      if (!url) return;
      CHARACTER_URL = url;
      placeholder.visible = true;
      loadCharacter(url);
    },
    setEnvironmentUrl: function (url) {
      ENV_URL = url || '';
    },
    getCharacterUrl: function () { return CHARACTER_URL; },
    getPlayer: function () { return player; },
    getScene: function () { return scene; },
    // Test / debug helpers
    getMoveSpeed: function () { return moveSpeed; },
    getLocomotion: function () { return activeLocomotion; },
    setKey: function (code, down) { keys[code] = !!down; }
  };

  // Wallet / NFT UI — paste GLB URL or wire Web3 to fire ava:nft-model
  document.getElementById('roam-wallet')?.addEventListener('click', function () {
    var btn = document.getElementById('roam-wallet');
    if (btn) {
      btn.textContent = 'AWAITING NFT GLB…';
      setTimeout(function () { btn.textContent = 'CONNECT WALLET / NFT'; }, 2200);
    }
    window.dispatchEvent(new CustomEvent('ava:wallet-connect-request', {
      detail: { context: 'free-roaming', currentUrl: CHARACTER_URL },
    }));
    setStatus('WALLET HOOK READY — PASTE NFT .GLB OR CALL AVAFreeRoam.setCharacterUrl');
  });

  document.getElementById('roam-nft-load')?.addEventListener('click', function () {
    var input = document.getElementById('roam-nft-url');
    var url = (input && input.value || '').trim();
    if (!url) {
      setStatus('PASTE AN NFT / IPFS .GLB URL FIRST');
      return;
    }
    if (!/\.glb($|\?)/i.test(url) && url.indexOf('ipfs') === -1 && url.indexOf('http') !== 0) {
      setStatus('URL SHOULD BE A .GLB OR IPFS GATEWAY LINK');
      return;
    }
    window.AVAFreeRoam.setCharacterUrl(url);
    setStatus('LOADING NFT MODEL…');
  });

  window.addEventListener('ava:nft-model', function (e) {
    var url = e && e.detail && e.detail.url;
    if (url) window.AVAFreeRoam.setCharacterUrl(url);
  });

  // ── Input ──────────────────────────────────────────────
  window.addEventListener('keydown', function (e) {
    keys[e.code] = true;
    // Some browsers / synthetic events only set key for Shift
    if (e.key === 'Shift' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      keys['ShiftLeft'] = true;
    }
  });
  window.addEventListener('keyup', function (e) {
    keys[e.code] = false;
    if (e.key === 'Shift' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      keys['ShiftLeft'] = false;
      keys['ShiftRight'] = false;
    }
  });
  // Blur / tab switch: clear stuck keys
  window.addEventListener('blur', function () {
    Object.keys(keys).forEach(function (k) { keys[k] = false; });
  });

  var dragging = false;
  var lastX = 0;
  var lastY = 0;
  canvas.addEventListener('pointerdown', function (e) {
    if (e.target.closest && e.target.closest('.roam-joystick')) return;
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var dx = e.clientX - lastX;
    var dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    yaw -= dx * 0.005;
    pitch = Math.max(-0.4, Math.min(0.75, pitch + dy * 0.004));
  });
  canvas.addEventListener('pointerup', function () { dragging = false; });
  canvas.addEventListener('pointercancel', function () { dragging = false; });

  // Mobile joystick
  var joyEl = document.getElementById('roam-joystick');
  var knob = document.getElementById('roam-joy-knob');
  if (joyEl && knob) {
    var base = joyEl.querySelector('.roam-joy-base');
    var joyId = null;
    function setKnob(x, y) {
      knob.style.transform = 'translate(calc(-50% + ' + x + 'px), calc(-50% + ' + y + 'px))';
    }
    function onJoy(e, start) {
      var rect = base.getBoundingClientRect();
      var cx = rect.left + rect.width / 2;
      var cy = rect.top + rect.height / 2;
      var dx = e.clientX - cx;
      var dy = e.clientY - cy;
      var max = rect.width * 0.35;
      var len = Math.hypot(dx, dy) || 1;
      if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
      setKnob(dx, dy);
      joy.x = dx / max;
      joy.y = dy / max;
      joy.active = true;
    }
    base.addEventListener('pointerdown', function (e) {
      joyId = e.pointerId;
      base.setPointerCapture(e.pointerId);
      onJoy(e, true);
      e.preventDefault();
    });
    base.addEventListener('pointermove', function (e) {
      if (joyId !== e.pointerId) return;
      onJoy(e, false);
    });
    function endJoy(e) {
      if (joyId !== null && e.pointerId !== joyId) return;
      joyId = null;
      joy.x = 0; joy.y = 0; joy.active = false;
      setKnob(0, 0);
    }
    base.addEventListener('pointerup', endJoy);
    base.addEventListener('pointercancel', endJoy);
  }

  function collides(x, z) {
    var r = 0.4;
    for (var i = 0; i < walls.length; i++) {
      var w = walls[i];
      if (!w.solid) continue;
      if (x + r > w.minX && x - r < w.maxX && z + r > w.minZ && z - r < w.maxZ) return true;
    }
    return false;
  }

  function resize() {
    var w = canvas.clientWidth;
    var h = Math.max(canvas.clientHeight, 1);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  // ── Animate ────────────────────────────────────────────
  function animate() {
    requestAnimationFrame(animate);
    var dt = Math.min(clock.getDelta(), 0.05);

    var forward = 0;
    var strafe = 0;
    if (keys['KeyW'] || keys['ArrowUp']) forward += 1;
    if (keys['KeyS'] || keys['ArrowDown']) forward -= 1;
    if (keys['KeyA'] || keys['ArrowLeft']) strafe -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) strafe += 1;
    if (joy.active) {
      // joy.y is negative when stick is pushed up — negate so up matches W / forward (-Z)
      forward += -joy.y;
      strafe += joy.x;
    }

    var len = Math.hypot(forward, strafe);
    if (len > 1) { forward /= len; strafe /= len; len = 1; }

    var sprinting = !!(keys['ShiftLeft'] || keys['ShiftRight']) && len > 0.15;
    var target = 0;
    if (len > 0.08) {
      if (sprinting) target = SPRINT_SPEED;
      else if (len < 0.45) target = WALK_SPEED * (0.55 + len);
      else target = RUN_SPEED * (0.75 + len * 0.25);
    }

    // Smooth accel / decel (no slidey start/stop)
    var rate = target > moveSpeed ? ACCEL : DECEL;
    if (moveSpeed < target) moveSpeed = Math.min(target, moveSpeed + rate * dt);
    else moveSpeed = Math.max(target, moveSpeed - rate * dt);

    if (len > 0.08 && moveSpeed > 0.05) {
      var sin = Math.sin(yaw);
      var cos = Math.cos(yaw);
      var dx = (forward * sin + strafe * cos) * moveSpeed * dt;
      var dz = (forward * -cos + strafe * sin) * moveSpeed * dt;
      var nx = player.position.x + dx;
      var nz = player.position.z + dz;
      if (!collides(nx, player.position.z)) player.position.x = nx;
      if (!collides(player.position.x, nz)) player.position.z = nz;

      // Face wish direction (model forward = -Z at yaw 0). Negate strafe in atan2
      // so diagonals match the D-pad (left stick → face left, not mirrored right).
      var wishYaw = yaw + Math.atan2(-strafe, forward || 0.0001);
      var dyaw = wishYaw - facingYaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      facingYaw += dyaw * Math.min(1, TURN_SMOOTH * dt);
      player.rotation.y = facingYaw;
    }

    updateLocomotionAnim(len, sprinting);
    if (mixer) mixer.update(dt);

    // Third-person camera
    var camDist = 4.2;
    var camHeight = 1.7;
    var cx = player.position.x - Math.sin(yaw) * camDist * Math.cos(pitch);
    var cz = player.position.z + Math.cos(yaw) * camDist * Math.cos(pitch);
    var cy = player.position.y + camHeight + Math.sin(pitch) * 2.2;
    camera.position.lerp(new THREE.Vector3(cx, cy, cz), 1 - Math.pow(0.001, dt));
    camera.lookAt(player.position.x, player.position.y + 1.2, player.position.z);

    key.position.set(player.position.x + 2, 5.5, player.position.z + 3);
    key.target.position.copy(player.position);
    key.target.updateMatrixWorld();

    renderer.render(scene, camera);
  }

  loadEnvironmentThenCharacter();
  animate();
})();
