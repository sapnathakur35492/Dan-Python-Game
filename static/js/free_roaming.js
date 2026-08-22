/**
 * Free Roaming — tutorial ship deck + always-on game set rig.
 * - Procedural corridor (climb / jump / pit) until real ship GLB arrives
 * - GAME SET RIG = RPG locomotion skeleton (Idle/Walk/Run/Sprint)
 * - NFT / avatar GLBs only replace the player if they include skin/joints
 * - Unskinned meshes (XSQUAD / RDX AVA v2) keep the game set rig
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

(function () {
  var canvas = document.getElementById('roam-canvas');
  var statusEl = document.getElementById('roam-status');
  if (!canvas) return;

  // Always prefer the game locomotion skeleton as our set rig
  var GAME_RIG_URL = (document.querySelector('meta[name=roam-character]') || {}).content || '/static/models/animations/rpg_unarmed.glb';
  var CHARACTER_URL = GAME_RIG_URL;
  var ENV_URL = (document.querySelector('meta[name=roam-environment]') || {}).content || '';
  var USE_PROCEDURAL = ((document.querySelector('meta[name=roam-procedural]') || {}).content || '1') === '1';
  var HALLWAY_TEX = (document.querySelector('meta[name=hallway-tex]') || {}).content || '/static/img/hallway_bg.png';
  var RDX_SAMPLE = '/static/models/rdx_ava_female.glb';
  var RIG_TEST_URL = '/static/models/onlyforrigtest.fbx';
  var XSQUAD_RIG_URL = '/static/models/unity_xsquad.fbx';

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
  player.position.set(0, 0, 26);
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
  var floors = []; // walkable {minX,maxX,minZ,maxZ,y}
  var solids = []; // blocking {minX,maxX,minY,maxY,minZ,maxZ,climb}
  var clock = new THREE.Clock();

  // Smooth locomotion + tutorial parkour
  var WALK_SPEED = 2.4;
  var RUN_SPEED = 4.6;
  var SPRINT_SPEED = 7.0;
  var ACCEL = 10.0;
  var DECEL = 12.0;
  var TURN_SMOOTH = 10.0;
  var GRAVITY = 22;
  var JUMP_SPEED = 7.2;
  var STEP_MAX = 0.55;
  var VAULT_MAX = 1.15;
  var PLAYER_R = 0.38;
  var PLAYER_H = 1.7;
  var SPAWN = { x: 0, y: 0, z: 26 };
  var moveSpeed = 0;
  var facingYaw = 0;
  var velY = 0;
  var onGround = true;
  var spaceHeld = false;
  var mixer = null;
  var actions = {};
  var activeLocomotion = '';
  var fadeSec = 0.22;

  // ── Procedural tutorial ship corridor ──────────────────
  function overlapXZ(a, x, z, r) {
    return x + r > a.minX && x - r < a.maxX && z + r > a.minZ && z - r < a.maxZ;
  }

  function addFloorPad(x, y, z, w, d, mat) {
    var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, d), mat);
    mesh.position.set(x, y - 0.09, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
    floors.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, y: y });
    return mesh;
  }

  function addWallBox(x, y, z, w, h, d, mat) {
    var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    scene.add(mesh);
    solids.push({
      minX: x - w / 2 - 0.12,
      maxX: x + w / 2 + 0.12,
      minY: y - h / 2,
      maxY: y + h / 2,
      minZ: z - d / 2 - 0.12,
      maxZ: z + d / 2 + 0.12,
      climb: false
    });
    return mesh;
  }

  function addClimbBox(x, y, z, w, h, d, mat) {
    var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    solids.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minY: y,
      maxY: y + h,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      climb: true
    });
    floors.push({
      minX: x - w / 2 + 0.04,
      maxX: x + w / 2 - 0.04,
      minZ: z - d / 2 + 0.04,
      maxZ: z + d / 2 - 0.04,
      y: y + h
    });
    return mesh;
  }

  function addRamp(z0, z1, y0, y1, w, mat) {
    var steps = 7;
    var i;
    for (i = 0; i < steps; i++) {
      var t0 = i / steps;
      var t1 = (i + 1) / steps;
      var za = z0 + (z1 - z0) * t0;
      var zb = z0 + (z1 - z0) * t1;
      var ya = y0 + (y1 - y0) * t1;
      addFloorPad(0, ya, (za + zb) / 2, w, Math.abs(zb - za) + 0.04, mat);
    }
  }

  function supportY(x, z) {
    var best = -99;
    var found = false;
    var i;
    for (i = 0; i < floors.length; i++) {
      if (!overlapXZ(floors[i], x, z, PLAYER_R * 0.85)) continue;
      if (floors[i].y > best) best = floors[i].y;
      found = true;
    }
    return found ? best : -99;
  }

  function hitSolid(x, y, z) {
    var i;
    for (i = 0; i < solids.length; i++) {
      var s = solids[i];
      if (!overlapXZ(s, x, z, PLAYER_R)) continue;
      if (y + PLAYER_H <= s.minY + 0.02) continue;
      if (y >= s.maxY - 0.04) continue;
      return s;
    }
    return null;
  }

  function buildProceduralShip(tex) {
    setStatus('BUILDING TUTORIAL DECK…');
    floors = [];
    solids = [];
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
      tex.repeat.set(4, 18);
      floorMat.map = tex;
    }
    var pitMat = new THREE.MeshStandardMaterial({
      color: 0x1a2230,
      metalness: 0.45,
      roughness: 0.5,
      emissive: 0x120808,
      emissiveIntensity: 0.35
    });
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
    var warnMat = new THREE.MeshStandardMaterial({
      color: 0xff6a2a,
      emissive: 0xff3a00,
      emissiveIntensity: 1.8,
      metalness: 0.2,
      roughness: 0.35
    });
    var crateMat = new THREE.MeshStandardMaterial({
      color: 0x31485c,
      metalness: 0.5,
      roughness: 0.4,
      emissive: 0x042030,
      emissiveIntensity: 0.45
    });
    var panelMat = new THREE.MeshStandardMaterial({
      color: 0x243040,
      metalness: 0.55,
      roughness: 0.4,
      emissive: 0x003040,
      emissiveIntensity: 0.55
    });

    // Longer tutorial corridor (~76m) with a pit gap
    addFloorPad(0, 0, 18, 8, 40, floorMat);   // z -2 → 38
    addRamp(-2, -6, 0, -2.5, 8, pitMat);     // climb down
    addFloorPad(0, -2.5, -11, 8, 10, pitMat); // pit floor z -16 → -6
    addRamp(-16, -20, -2.5, 0, 8, pitMat);   // climb out
    addFloorPad(0, 0, -30, 8, 20, floorMat);  // z -40 → -20

    var ceiling = new THREE.Mesh(new THREE.BoxGeometry(8, 0.15, 80), panelMat);
    ceiling.position.set(0, 3.6, -1);
    scene.add(ceiling);

    addWallBox(-4.1, 1.8, -1, 0.3, 3.6, 80, wallMat);
    addWallBox(4.1, 1.8, -1, 0.3, 3.6, 80, wallMat);
    addWallBox(0, 1.8, -40.2, 8.4, 3.6, 0.3, wallMat);
    addWallBox(0, 1.8, 38.2, 8.4, 3.6, 0.3, wallMat);

    var i;
    for (i = -36; i <= 36; i += 4) {
      var stripL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 2.2), accentMat);
      stripL.position.set(-3.9, 2.4, i);
      scene.add(stripL);
      var stripR = stripL.clone();
      stripR.position.x = 3.9;
      scene.add(stripR);
      if (i > -16 && i < -6) {
        var hazard = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.03, 0.18), warnMat);
        hazard.position.set(0, -2.38, i);
        scene.add(hazard);
      } else if (i > -2 || i < -20) {
        var floorStrip = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.04, 2.4), accentMat);
        floorStrip.position.set(0, 0.12, i);
        scene.add(floorStrip);
      }
      var bulk = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.2, 0.25), panelMat);
      bulk.position.set(-3.7, 1.6, i + 2);
      scene.add(bulk);
      var bulk2 = bulk.clone();
      bulk2.position.x = 3.7;
      scene.add(bulk2);
      var lamp = new THREE.PointLight(0xffffff, 1.4, 12);
      lamp.position.set(0, 3.2, i);
      scene.add(lamp);
    }

    // Pit lip markers
    var lipA = new THREE.Mesh(new THREE.BoxGeometry(8, 0.06, 0.2), warnMat);
    lipA.position.set(0, 0.04, -2);
    scene.add(lipA);
    var lipB = lipA.clone();
    lipB.position.z = -20;
    scene.add(lipB);

    // Climb-over: low crate (auto-step) then taller crate (jump)
    addClimbBox(0, 0, 12, 2.6, 0.48, 1.15, crateMat);
    addClimbBox(0, 0, 5, 2.8, 0.9, 1.2, crateMat);
    // After pit: vault beam
    addClimbBox(0, 0, -26, 3.4, 0.72, 0.8, crateMat);

    player.position.set(SPAWN.x, SPAWN.y, SPAWN.z);
    setStatus('TUTORIAL DECK — WALK / JUMP / CLIMB / PIT');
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

  function inspectRig(root) {
    var info = { skinned: 0, bones: 0, skinAttrs: 0, skeletons: 0 };
    if (!root || !root.traverse) return info;
    root.traverse(function (o) {
      if (o.isSkinnedMesh) info.skinned += 1;
      if (o.isBone) info.bones += 1;
      if (o.isSkeleton || (o.bones && o.boneInverses)) info.skeletons += 1;
      if (o.isMesh && o.geometry && o.geometry.attributes) {
        if (o.geometry.attributes.skinIndex || o.geometry.attributes.skinWeight) info.skinAttrs += 1;
      }
      // AccuRig / FBX: bind skeleton if present but not yet updated
      if (o.isSkinnedMesh && o.skeleton) {
        try { o.skeleton.update(); } catch (e) { /* ignore */ }
      }
    });
    return info;
  }

  function objectHasSkin(root) {
    var info = inspectRig(root);
    // Skin weights OR skinned meshes = usable AccuRig / Mixamo body
    return info.skinned > 0 || info.skinAttrs > 0;
  }

  function gltfHasSkin(gltf) {
    if (gltf && gltf.parser && gltf.parser.json && gltf.parser.json.skins && gltf.parser.json.skins.length) {
      return true;
    }
    return objectHasSkin(gltf && gltf.scene);
  }

  function isFbxUrl(url) {
    return /\.fbx($|\?)/i.test(url || '');
  }

  function fitModel(model) {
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
  }

  function applyCharacterAsset(url, model, animations, opts, hasSkin) {
    opts = opts || {};
    var rigInfo = inspectRig(model);
    // AccuRig FBX sometimes exposes bones before SkinnedMesh flags settle — accept bone+skinAttr
    if (!hasSkin && (rigInfo.skinAttrs > 0 || rigInfo.skinned > 0)) hasSkin = true;
    if (opts.requireSkin && !hasSkin) {
      setStatus('NO RIG ON MESH — KEEPING GAME SET RIG (AccuRig needed)');
      if (CHARACTER_URL !== GAME_RIG_URL) {
        CHARACTER_URL = GAME_RIG_URL;
        loadCharacter(GAME_RIG_URL, { status: 'RELOADING GAME SET RIG…' });
      } else if (!characterRoot.children.length) {
        loadCharacter(GAME_RIG_URL, {});
      }
      return;
    }

    clearCharacterVisual();
    fitModel(model);
    characterRoot.add(model);
    placeholder.visible = false;
    CHARACTER_URL = url;

    var hasAnim = setupLocomotion({ scene: model, animations: animations || [] });
    var boneBit = rigInfo.bones ? (' · ' + rigInfo.bones + ' BONES') : '';
    if (hasAnim) {
      setStatus(opts.readyStatus || 'GAME SET RIG ONLINE — WALK / JUMP / CLIMB');
    } else if (hasSkin) {
      setStatus((opts.skinnedNoAnimStatus || 'SKINNED AVATAR ONLINE — T-POSE (need walk clips)') + boneBit);
    } else {
      setStatus(opts.importMode
        ? ('IMPORTED MESH IN GAME VIEW — AUTO-RIG NEXT' + boneBit)
        : 'MESH ONLY — NO RIG / ANIMS');
    }
    if (opts.importMode) {
      window.dispatchEvent(new CustomEvent('ava:import-mesh-ready', {
        detail: { root: model, scene: scene, url: url, skinned: hasSkin, bones: rigInfo.bones }
      }));
    }
  }

  function loadCharacter(url, opts) {
    opts = opts || {};
    if (!url) {
      setStatus('NO CHARACTER URL');
      return;
    }
    setStatus(opts.status || 'LOADING CHARACTER…');
    var loadUrl = url + (url.indexOf('?') === -1 ? '?v=7' : '&v=7');
    function onProgress(xhr) {
      if (xhr.total) {
        setStatus('CHARACTER ' + Math.round((xhr.loaded / xhr.total) * 100) + '%');
      } else {
        setStatus(opts.status || 'LOADING CHARACTER…');
      }
    }
    function onError(err) {
      console.warn(err);
      if (url !== GAME_RIG_URL) {
        setStatus('LOAD FAILED — FALLING BACK TO GAME SET RIG');
        loadCharacter(GAME_RIG_URL, {});
        return;
      }
      placeholder.visible = true;
      setStatus('CHARACTER LOAD FAILED — CAPSULE PROXY ACTIVE');
    }
    if (isFbxUrl(url)) {
      new FBXLoader().load(
        loadUrl,
        function (object) {
          applyCharacterAsset(url, object, object.animations || [], opts, objectHasSkin(object));
        },
        onProgress,
        onError
      );
      return;
    }
    new GLTFLoader().load(
      loadUrl,
      function (gltf) {
        applyCharacterAsset(url, gltf.scene, gltf.animations || [], opts, gltfHasSkin(gltf));
      },
      onProgress,
      onError
    );
  }

  // Public hook for wallet / NFT GLB injection later
  window.AVAFreeRoam = {
    setCharacterUrl: function (url, opts) {
      if (!url) return;
      opts = opts || {};
      placeholder.visible = true;
      var requireSkin = opts.requireSkin !== undefined ? !!opts.requireSkin : !opts.importMode;
      loadCharacter(url, {
        requireSkin: requireSkin,
        importMode: !!opts.importMode,
        status: opts.status || (isFbxUrl(url) ? 'LOADING ACCURIG FBX… (large file — wait)' : 'CHECKING NFT / AVATAR RIG…'),
        readyStatus: opts.readyStatus || 'SKINNED AVATAR ONLINE — GAME ANIMS IF PRESENT',
        skinnedNoAnimStatus: opts.skinnedNoAnimStatus || (isFbxUrl(url)
          ? 'ACCURIG FBX ONLINE — RIG OK, T-POSE (retarget walk next)'
          : 'SKINNED AVATAR ONLINE — T-POSE (need walk clips)')
      });
    },
    getGameRigUrl: function () { return GAME_RIG_URL; },
    reloadGameRig: function () {
      CHARACTER_URL = GAME_RIG_URL;
      loadCharacter(GAME_RIG_URL, { readyStatus: 'GAME SET RIG ONLINE — WALK / JUMP / CLIMB' });
    },
    setEnvironmentUrl: function (url) {
      ENV_URL = url || '';
    },
    getCharacterUrl: function () { return CHARACTER_URL; },
    getPlayer: function () { return player; },
    getScene: function () { return scene; },
    getRigInfo: function () {
      var root = characterRoot && characterRoot.children && characterRoot.children[0];
      return root ? inspectRig(root) : null;
    },
    // Test / debug helpers
    getMoveSpeed: function () { return moveSpeed; },
    getLocomotion: function () { return activeLocomotion; },
    setKey: function (code, down) { keys[code] = !!down; },
    isOnGround: function () { return onGround; },
    debugWorld: function () {
      return {
        floors: floors.length,
        solids: solids.length,
        y: player.position.y,
        z: player.position.z,
        velY: velY,
        onGround: onGround,
        ground: supportY(player.position.x, player.position.z),
        keysW: !!keys['KeyW'],
        moveSpeed: moveSpeed,
        characterUrl: CHARACTER_URL,
        gameRig: GAME_RIG_URL
      };
    },
    jump: function () {
      if (onGround) {
        velY = JUMP_SPEED;
        onGround = false;
        keys['Space'] = true;
        setTimeout(function () { keys['Space'] = false; }, 80);
      }
    }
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
    if (!/\.(glb|fbx)($|\?)/i.test(url) && url.indexOf('ipfs') === -1 && url.indexOf('http') !== 0 && url.indexOf('/static/') !== 0) {
      setStatus('URL SHOULD BE A .GLB / .FBX OR IPFS GATEWAY LINK');
      return;
    }
    window.AVAFreeRoam.setCharacterUrl(url);
  });

  document.getElementById('roam-try-rdx')?.addEventListener('click', function () {
    var input = document.getElementById('roam-nft-url');
    if (input) input.value = RDX_SAMPLE;
    window.AVAFreeRoam.setCharacterUrl(RDX_SAMPLE);
  });

  document.getElementById('roam-try-rig')?.addEventListener('click', function () {
    var input = document.getElementById('roam-nft-url');
    if (input) input.value = RIG_TEST_URL;
    window.AVAFreeRoam.setCharacterUrl(RIG_TEST_URL, {
      status: 'LOADING RIG TEST FBX… (~84MB — please wait)',
      skinnedNoAnimStatus: 'RIG TEST FBX ONLINE — SKELETON OK (walk clips next)',
      readyStatus: 'RIG TEST FBX ONLINE — WALK / JUMP'
    });
  });

  document.getElementById('roam-try-xsquad')?.addEventListener('click', function () {
    var input = document.getElementById('roam-nft-url');
    if (input) input.value = XSQUAD_RIG_URL;
    window.AVAFreeRoam.setCharacterUrl(XSQUAD_RIG_URL, {
      status: 'LOADING UNITY XSQUAD FBX… (large file — wait)',
      skinnedNoAnimStatus: 'XSQUAD FBX ONLINE — RIG OK, T-POSE (walk clips next)',
      readyStatus: 'XSQUAD FBX ONLINE — WALK / JUMP'
    });
  });

  // Deep-link: /story/free-roaming/?import=1 (Home → Import Avatar) or ?avatar=rigtest
  try {
    var qs = new URLSearchParams(window.location.search || '');
    var avatarQ = (qs.get('avatar') || '').toLowerCase();
    var importQ = qs.get('import');
    var IMPORT_URL = (document.querySelector('meta[name=roam-import]') || {}).content || '';
    function loadImportedAvatar(url) {
      if (!url) return;
      var input = document.getElementById('roam-nft-url');
      if (input) input.value = url;
      window.AVAFreeRoam.setCharacterUrl(url, {
        importMode: true,
        requireSkin: false,
        status: 'PULLING IMPORTED AVATAR INTO GAME VIEW…',
        readyStatus: 'IMPORTED AVATAR IN GAME — AUTO-RIG NEXT',
        skinnedNoAnimStatus: 'IMPORTED AVATAR IN GAME — AUTO-RIG NEXT'
      });
    }
    if (importQ && IMPORT_URL) {
      setTimeout(function () { loadImportedAvatar(IMPORT_URL); }, 900);
    } else if (avatarQ === 'xsquad' || avatarQ === 'unityxsquad') {
      setTimeout(function () {
        var input = document.getElementById('roam-nft-url');
        if (input) input.value = XSQUAD_RIG_URL;
        window.AVAFreeRoam.setCharacterUrl(XSQUAD_RIG_URL, {
          status: 'AUTO-LOADING UNITY XSQUAD FBX…',
          skinnedNoAnimStatus: 'XSQUAD FBX ONLINE — RIG OK, T-POSE (walk clips next)',
          readyStatus: 'XSQUAD FBX ONLINE — WALK / JUMP'
        });
      }, 900);
    } else if (avatarQ === 'rigtest' || avatarQ === 'fbx' || avatarQ === 'onlyforrigtest') {
      setTimeout(function () {
        var input = document.getElementById('roam-nft-url');
        if (input) input.value = RIG_TEST_URL;
        window.AVAFreeRoam.setCharacterUrl(RIG_TEST_URL, {
          status: 'AUTO-LOADING RIG TEST FBX…',
          skinnedNoAnimStatus: 'RIG TEST FBX ONLINE — SKELETON OK (walk clips next)',
          readyStatus: 'RIG TEST FBX ONLINE — WALK / JUMP'
        });
      }, 900);
    }
  } catch (e) { /* ignore */ }

  document.getElementById('roam-game-rig')?.addEventListener('click', function () {
    window.AVAFreeRoam.reloadGameRig();
  });

  window.addEventListener('ava:nft-model', function (e) {
    var url = e && e.detail && e.detail.url;
    if (url) window.AVAFreeRoam.setCharacterUrl(url);
  });

  // ── Input ──────────────────────────────────────────────
  window.addEventListener('keydown', function (e) {
    keys[e.code] = true;
    if (e.key === 'Shift' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      keys['ShiftLeft'] = true;
    }
    if (e.code === 'Space' || e.key === ' ') {
      keys['Space'] = true;
      e.preventDefault();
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

  var jumpBtn = document.getElementById('roam-jump');
  if (jumpBtn) {
    function tapJump(e) {
      e.preventDefault();
      e.stopPropagation();
      if (onGround) {
        velY = JUMP_SPEED;
        onGround = false;
      }
    }
    jumpBtn.addEventListener('pointerdown', tapJump);
  }

  function collides(x, z) {
    return !!hitSolid(x, player.position.y, z);
  }

  function tryMove(nx, nz) {
    var y = player.position.y;
    var hit = hitSolid(nx, y, nz);
    if (!hit) {
      player.position.x = nx;
      player.position.z = nz;
      return;
    }
    if (hit.climb) {
      var rise = hit.maxY - y;
      var canStep = onGround && rise > 0 && rise <= STEP_MAX;
      var canVault = !onGround && velY > -1.2 && rise > 0 && rise <= VAULT_MAX;
      if (canStep || canVault) {
        player.position.x = nx;
        player.position.z = nz;
        player.position.y = hit.maxY;
        velY = 0;
        onGround = true;
        return;
      }
    }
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
      tryMove(player.position.x + dx, player.position.z);
      tryMove(player.position.x, player.position.z + dz);

      var wishYaw = yaw + Math.atan2(-strafe, forward || 0.0001);
      var dyaw = wishYaw - facingYaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      facingYaw += dyaw * Math.min(1, TURN_SMOOTH * dt);
      player.rotation.y = facingYaw;
    }

    if (onGround && (keys['Space'] || keys['Spacebar']) && !spaceHeld) {
      velY = JUMP_SPEED;
      onGround = false;
    }
    spaceHeld = !!(keys['Space'] || keys['Spacebar']);

    if (floors.length) {
      velY -= GRAVITY * dt;
      player.position.y += velY * dt;
      var ground = supportY(player.position.x, player.position.z);
      if (player.position.y <= ground + 0.02 && velY <= 0 && ground > -50) {
        player.position.y = ground;
        velY = 0;
        onGround = true;
      } else {
        onGround = false;
      }
      if (player.position.y < -8) {
        player.position.set(SPAWN.x, SPAWN.y, SPAWN.z);
        velY = 0;
        onGround = true;
      }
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
