/**
 * Free Roaming — ship deck movement test.
 * - Procedural ship corridor (replaceable later via FREE_ROAM_ENVIRONMENT GLB)
 * - XSQUAD character GLB (kept in place; condensed version can swap later)
 * - WASD / arrows + mobile joystick
 * - window.AVAFreeRoam.setCharacterUrl(url) for future wallet/NFT GLB injection
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

(function () {
  var canvas = document.getElementById('roam-canvas');
  var statusEl = document.getElementById('roam-status');
  if (!canvas) return;

  var CHARACTER_URL = (document.querySelector('meta[name=roam-character]') || {}).content || '/static/models/xsquad_male.glb';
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
  scene.background = new THREE.Color(0x05080f);
  scene.fog = new THREE.Fog(0x05080f, 12, 55);

  var camera = new THREE.PerspectiveCamera(60, canvas.clientWidth / Math.max(canvas.clientHeight, 1), 0.1, 120);
  camera.position.set(0, 1.6, 6);

  // Key lighting (armour needs real lights)
  var hemi = new THREE.HemisphereLight(0x9adfff, 0x1a2030, 0.55);
  scene.add(hemi);
  var key = new THREE.SpotLight(0xffffff, 2.4, 40, Math.PI / 5, 0.35, 1);
  key.position.set(2, 6, 4);
  key.castShadow = true;
  scene.add(key);
  var fill = new THREE.DirectionalLight(0x66e0ff, 0.85);
  fill.position.set(-4, 3, -2);
  scene.add(fill);
  var rim = new THREE.PointLight(0x00f3ff, 1.2, 20);
  rim.position.set(0, 2.5, -3);
  scene.add(rim);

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
  var SPEED = 4.2;
  var clock = new THREE.Clock();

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
      color: 0x121820,
      metalness: 0.7,
      roughness: 0.45,
      map: tex || null
    });
    if (tex) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(4, 12);
      floorMat.map = tex;
    }
    var wallMat = new THREE.MeshStandardMaterial({
      color: 0x0c121c,
      metalness: 0.55,
      roughness: 0.5,
      map: tex || null
    });
    var accentMat = new THREE.MeshStandardMaterial({
      color: 0x00f3ff,
      emissive: 0x00f3ff,
      emissiveIntensity: 1.8,
      metalness: 0.2,
      roughness: 0.3
    });
    var panelMat = new THREE.MeshStandardMaterial({
      color: 0x152030,
      metalness: 0.8,
      roughness: 0.35,
      emissive: 0x001a22,
      emissiveIntensity: 0.4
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

    // Emissive light strips + bulkheads
    for (var i = -20; i <= 20; i += 4) {
      var stripL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 2.2), accentMat);
      stripL.position.set(-3.9, 2.4, i);
      scene.add(stripL);
      var stripR = stripL.clone();
      stripR.position.x = 3.9;
      scene.add(stripR);

      var bulk = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.2, 0.25), panelMat);
      bulk.position.set(-3.7, 1.6, i + 2);
      scene.add(bulk);
      var bulk2 = bulk.clone();
      bulk2.position.x = 3.7;
      scene.add(bulk2);

      var lamp = new THREE.PointLight(0x00f3ff, 0.55, 8);
      lamp.position.set(0, 3.2, i);
      scene.add(lamp);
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
  }

  function loadCharacter(url) {
    if (!url) {
      setStatus('NO CHARACTER URL');
      return;
    }
    setStatus('LOADING XSQUAD…');
    var gltfLoader = new GLTFLoader();
    gltfLoader.load(
      url,
      function (gltf) {
        clearCharacterVisual();
        var model = gltf.scene;
        // Fit character to ~1.8m
        var box = new THREE.Box3().setFromObject(model);
        var size = new THREE.Vector3();
        box.getSize(size);
        var maxDim = Math.max(size.x, size.y, size.z) || 1;
        var scale = 1.8 / maxDim;
        model.scale.setScalar(scale);
        box.setFromObject(model);
        model.position.y = -box.min.y;
        model.rotation.y = Math.PI; // face forward -Z initially; we rotate player group
        model.traverse(function (o) {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
            if (o.material) {
              o.material.metalness = Math.min(o.material.metalness || 0.5, 0.85);
              o.material.roughness = Math.max(o.material.roughness || 0.4, 0.25);
              o.material.envMapIntensity = 1.2;
            }
          }
        });
        characterRoot.add(model);
        placeholder.visible = false;
        setStatus('XSQUAD READY — MOVE TO EXPLORE');
      },
      function (xhr) {
        if (xhr.total) {
          setStatus('XSQUAD ' + Math.round((xhr.loaded / xhr.total) * 100) + '%');
        } else {
          setStatus('LOADING XSQUAD…');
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
    getScene: function () { return scene; }
  };

  // ── Input ──────────────────────────────────────────────
  window.addEventListener('keydown', function (e) {
    keys[e.code] = true;
  });
  window.addEventListener('keyup', function (e) {
    keys[e.code] = false;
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
      forward += -joy.y;
      strafe += joy.x;
    }

    var len = Math.hypot(forward, strafe);
    if (len > 1) { forward /= len; strafe /= len; }

    if (forward || strafe) {
      var sin = Math.sin(yaw);
      var cos = Math.cos(yaw);
      var dx = (forward * sin + strafe * cos) * SPEED * dt;
      var dz = (forward * -cos + strafe * sin) * SPEED * dt;
      var nx = player.position.x + dx;
      var nz = player.position.z + dz;
      if (!collides(nx, player.position.z)) player.position.x = nx;
      if (!collides(player.position.x, nz)) player.position.z = nz;
      player.rotation.y = yaw;
    }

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
