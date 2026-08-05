/**
 * Brighter lighting for <model-viewer> — XSQUAD dark armour needs a real key spotlight.
 * Boosts HDR / exposure / commerce tone-mapping and injects key + fill + rim lights
 * using the same Three.js instance as model-viewer (clone existing lights).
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

  function injectLights(mv) {
    if (mv.dataset.spotAdded === '1') return;
    var scene = findScene(mv);
    if (!scene) return;

    try {
      var existingLight = null;
      var stack = scene.children ? scene.children.slice() : [];
      while (stack.length) {
        var n = stack.pop();
        if (n && n.isLight) {
          existingLight = n;
          break;
        }
        if (n && n.children) {
          for (var j = 0; j < n.children.length; j++) stack.push(n.children[j]);
        }
      }

      if (existingLight && typeof existingLight.clone === 'function') {
        var base = existingLight.intensity || 1;

        // Key spotlight / key light — front-high, strong (Dan request)
        var key = existingLight.clone();
        key.name = 'ava_key_spotlight';
        key.intensity = base * 4.5;
        if ('position' in key) key.position.set(2.8, 5.5, 4.2);
        if (key.target && key.target.position) {
          key.target.position.set(0, 1.1, 0);
          if (!key.target.parent) scene.add(key.target);
        }
        if ('angle' in key) key.angle = Math.PI / 4;
        if ('penumbra' in key) key.penumbra = 0.4;
        if ('distance' in key) key.distance = 40;
        key.castShadow = false;
        scene.add(key);

        // Soft fill from camera-left
        var fill = existingLight.clone();
        fill.name = 'ava_fill_light';
        fill.intensity = base * 2.2;
        if ('position' in fill) fill.position.set(-3.5, 3.2, 1.5);
        if (fill.target && fill.target.position) {
          fill.target.position.set(0, 1, 0);
          if (!fill.target.parent) scene.add(fill.target);
        }
        scene.add(fill);

        // Rim / back light so silhouette reads on dark armour
        var rim = existingLight.clone();
        rim.name = 'ava_rim_light';
        rim.intensity = base * 2.8;
        if ('position' in rim) rim.position.set(0, 3.5, -4.5);
        scene.add(rim);

        // Top down bounce
        var top = existingLight.clone();
        top.name = 'ava_top_light';
        top.intensity = base * 1.8;
        if ('position' in top) top.position.set(0, 7, 0);
        scene.add(top);

        mv.dataset.spotAdded = '1';
        return;
      }
    } catch (e) {
      console.warn('AVA lighting inject skipped', e);
    }
  }

  function enhanceModelViewer(mv) {
    if (!mv || !mv.tagName || mv.tagName.toLowerCase() !== 'model-viewer') return;

    // Always keep surface attrs bright (safe to re-apply)
    mv.setAttribute('environment-image', HDR);
    mv.setAttribute('tone-mapping', 'commerce');
    mv.setAttribute('exposure', '3.4');
    mv.setAttribute('shadow-intensity', mv.getAttribute('shadow-intensity') || '1.1');
    mv.setAttribute('shadow-softness', mv.getAttribute('shadow-softness') || '0.85');
    try {
      if ('environmentIntensity' in mv) mv.environmentIntensity = 1.35;
    } catch (e) {}

    if (mv.dataset.lightBoost === '1') {
      injectLights(mv);
      return;
    }
    mv.dataset.lightBoost = '1';

    var onLoad = function () {
      injectLights(mv);
      try {
        if (typeof mv.jumpCameraToGoal === 'function') mv.jumpCameraToGoal();
      } catch (e) {}
    };

    if (mv.loaded) onLoad();
    else mv.addEventListener('load', onLoad);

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
