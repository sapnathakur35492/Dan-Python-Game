/**
 * Brighter lighting for <model-viewer> (XSQUAD armour reads nearly black under "neutral").
 * Uses a lit studio HDR + higher exposure, and injects a key spotlight when Three.js scene is reachable.
 */
(function () {
  var HDR =
    'https://modelviewer.dev/shared-assets/environments/aircraft_workshop_01_1k.hdr';

  function findScene(mv) {
    try {
      var keys = Reflect.ownKeys(mv);
      for (var i = 0; i < keys.length; i++) {
        var val = mv[keys[i]];
        if (!val || typeof val !== 'object') continue;
        if (val.isScene) return val;
        if (val.scene && val.scene.isScene) return val.scene;
        if (val.threeScene && val.threeScene.isScene) return val.threeScene;
      }
    } catch (e) {}
    return null;
  }

  function findTHREE(scene) {
    // Reuse constructors already present on scene objects (THREE is not global with model-viewer CDN)
    try {
      var stack = scene.children ? scene.children.slice() : [];
      while (stack.length) {
        var obj = stack.pop();
        if (!obj) continue;
        if (obj.isLight && obj.constructor && obj.constructor.prototype) {
          // Prefer any Light class; SpotLight shares THREE namespace via constructor
          if (typeof obj.constructor === 'function') {
            var proto = Object.getPrototypeOf(obj);
            while (proto) {
              if (proto.constructor && proto.constructor.AmbientLight) {
                return proto.constructor;
              }
              // Walk up — SpotLight/DirectionalLight live on same THREE module
              proto = Object.getPrototypeOf(proto);
            }
          }
        }
        if (obj.children && obj.children.length) {
          for (var c = 0; c < obj.children.length; c++) stack.push(obj.children[c]);
        }
      }
    } catch (e) {}
    return null;
  }

  function injectLights(mv) {
    if (mv.dataset.spotAdded === '1') return;
    var scene = findScene(mv);
    if (!scene) return;

    try {
      // Create lights using same Three.js module instance as model-viewer scene objects
      var sample = null;
      var stack = scene.children.slice();
      while (stack.length && !sample) {
        var o = stack.pop();
        if (o && o.isObject3D && o.constructor) sample = o;
        if (o && o.children) for (var i = 0; i < o.children.length; i++) stack.push(o.children[i]);
      }
      if (!sample) return;

      var THREE_Object = sample.constructor;
      // Resolve THREE namespace from Object3D → usually sample.constructor is Mesh/Object3D
      // SpotLight is a sibling export — clone directional if present, else build via scene.add of cloned light
      var existingLight = null;
      stack = scene.children.slice();
      while (stack.length) {
        var n = stack.pop();
        if (n && n.isLight) {
          existingLight = n;
          break;
        }
        if (n && n.children) for (var j = 0; j < n.children.length; j++) stack.push(n.children[j]);
      }

      if (existingLight && typeof existingLight.clone === 'function') {
        var key = existingLight.clone();
        key.name = 'ava_key_light';
        key.intensity = (existingLight.intensity || 1) * 2.5;
        if ('position' in key) key.position.set(2.5, 4.5, 3.5);
        if (key.target && key.target.position) key.target.position.set(0, 1, 0);
        key.castShadow = false;
        scene.add(key);

        var fill = existingLight.clone();
        fill.name = 'ava_fill_light';
        fill.intensity = (existingLight.intensity || 1) * 1.2;
        if ('position' in fill) fill.position.set(-3, 2.5, -2);
        scene.add(fill);

        var rim = existingLight.clone();
        rim.name = 'ava_rim_light';
        rim.intensity = (existingLight.intensity || 1) * 1.4;
        if ('position' in rim) rim.position.set(0, 3, -4);
        scene.add(rim);

        mv.dataset.spotAdded = '1';
        return;
      }
    } catch (e) {
      console.warn('AVA lighting inject skipped', e);
    }
  }

  function enhanceModelViewer(mv) {
    if (!mv || !mv.tagName || mv.tagName.toLowerCase() !== 'model-viewer') return;
    if (mv.dataset.lightBoost === '1') {
      injectLights(mv);
      return;
    }
    mv.dataset.lightBoost = '1';

    // Brighter studio HDR (neutral is too dark for dark armour)
    mv.setAttribute('environment-image', HDR);
    var exp = parseFloat(mv.getAttribute('exposure') || '1');
    if (!(exp > 2)) mv.setAttribute('exposure', '2.4');
    if (!mv.getAttribute('shadow-intensity')) mv.setAttribute('shadow-intensity', '1');
    mv.setAttribute('shadow-softness', mv.getAttribute('shadow-softness') || '0.8');

    var onLoad = function () {
      injectLights(mv);
      try {
        if (typeof mv.jumpCameraToGoal === 'function') mv.jumpCameraToGoal();
      } catch (e) {}
    };

    if (mv.loaded) onLoad();
    else mv.addEventListener('load', onLoad);

    // If src is set later, re-apply lights on each load
    mv.addEventListener('load', function () {
      mv.dataset.spotAdded = '';
      injectLights(mv);
    });
  }

  function enhanceAll() {
    document.querySelectorAll('model-viewer').forEach(enhanceModelViewer);
  }

  window.AVAEnhanceModelLighting = enhanceModelViewer;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', enhanceAll);
  } else {
    enhanceAll();
  }

  // Catch viewers added/updated after navigation within long-lived pages
  var obs = new MutationObserver(function (mutations) {
    mutations.forEach(function (m) {
      m.addedNodes.forEach(function (node) {
        if (node.nodeType !== 1) return;
        if (node.tagName && node.tagName.toLowerCase() === 'model-viewer') {
          enhanceModelViewer(node);
        } else if (node.querySelectorAll) {
          node.querySelectorAll('model-viewer').forEach(enhanceModelViewer);
        }
      });
    });
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });
})();
