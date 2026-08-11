(function(){
  var CSRF = document.querySelector('meta[name=csrf]').content;
  var SAVE_CHAR_URL = document.querySelector('meta[name=save-char-url]').content;
  var SAVE_AVT_URL = document.querySelector('meta[name=save-avt-url]').content;
  var SELECT_URL = document.querySelector('meta[name=select-url]').content;
  var EXISTING_URL = (document.querySelector('meta[name=existing-avatar]').content || '').trim();
  var EXISTING_GENDER = (document.querySelector('meta[name=existing-gender]') || {}).content || '';

  var MALE_MODEL = (document.querySelector('meta[name=free-character-male]') || {}).content || '/static/models/xsquad_male.glb';
  var FEMALE_MODEL = (document.querySelector('meta[name=free-character-female]') || {}).content || '/static/models/rdx_ava_female.glb';
  var FEMALE_READY = ((document.querySelector('meta[name=free-character-female-ready]') || {}).content || '0') === '1';
  var FREE_MODEL = (document.querySelector('meta[name=free-character-model]') || {}).content || MALE_MODEL;

  var TRAITS = ['health','attack','long_attack','defense','energy','stamina','resistance','speed','accuracy','intellect','stealth'];
  var PERCENT_TRAITS = ['long_attack','speed','accuracy'];
  var TRAIT_ICONS = {
    health:'Health logo PNG image.png', attack:'Attack logo PNG image.png',
    long_attack:'Long attack logo PNG image.png', defense:'Defence logo PNG image.png',
    energy:'Energy logo 2 PNG image.png', stamina:'Stamina logo PNG image.png',
    resistance:'Resistance Logo PNG image.png', speed:'Speed logo PNG image.png',
    accuracy:'Accuracy logo PNG image.png', intellect:'Intellect PNG image.png',
    stealth:'Stealth Logo PNG image.png'
  };

  function traitLabel(t){
    if(t === 'long_attack') return 'Long Attack';
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  function traitStatName(t){
    if(t === 'long_attack') return 'LONG ATTACK';
    return t.toUpperCase();
  }

  function formatTraitValue(t, val){
    if(PERCENT_TRAITS.indexOf(t) >= 0) return val + '%';
    return String(val);
  }

  var state = { avatarUrl: EXISTING_URL || '', gender: EXISTING_GENDER || '', name: '', traits: {} };
  TRAITS.forEach(function(t){ state.traits[t] = 1; });

  function modelForGender(gender){
    if(gender === 'female') return FEMALE_MODEL;
    return MALE_MODEL || FREE_MODEL;
  }

  function avatarIdForGender(gender){
    return gender === 'female' ? 'rdx_ava_female' : 'xsquad_male';
  }

  function selectGender(gender){
    if(gender === 'female' && !FEMALE_READY) return;
    state.gender = gender;
    document.querySelectorAll('#gender-select .preset-card').forEach(function(card){
      if(card.dataset.gender === gender) card.classList.add('selected');
      else card.classList.remove('selected');
    });
    var btnConfirm = document.getElementById('btn-initiate-scan');
    if(btnConfirm){
      btnConfirm.disabled = false;
      btnConfirm.textContent = gender === 'female'
        ? '◉ CONFIRM FEMALE CHARACTER'
        : '◉ CONFIRM MALE CHARACTER';
    }
    // Preview selected model before confirm
    state.avatarUrl = modelForGender(gender);
    showAvatarPreview();
  }

  function hasSavedAvatar(){
    return !!(state.avatarUrl && String(state.avatarUrl).trim());
  }

  function syncStep1Navigation(){
    var btnNext = document.getElementById('btn-step1-next');
    var btnScan = document.getElementById('btn-initiate-scan');
    var genderSelect = document.getElementById('gender-select');
    var s1Label = document.getElementById('s1-action-label');
    var avContainer = document.getElementById('avaturn-container');

    if(!hasSavedAvatar()) return;

    if(btnScan) btnScan.style.display = 'none';
    if(genderSelect) genderSelect.style.display = 'none';
    if(avContainer) avContainer.style.display = 'none';
    if(s1Label){
      s1Label.style.display = 'block';
      s1Label.innerHTML = 'AVATAR ALREADY GENERATED <br><span style="font-size:0.5rem; color:#fff;">Please proceed to stats assignment.</span>';
    }
    if(btnNext){
      btnNext.style.display = 'block';
      btnNext.disabled = false;
      btnNext.textContent = 'SET ATTRIBUTES →';
    }
  }

  if(state.avatarUrl) {
    showAvatarPreview();
    syncStep1Navigation();
    // Auto-advance returning users to attributes (Step 2)
    setTimeout(function(){ setStep(2); }, 50);
  }

  function onAvatarSelected(url, gender){
    state.avatarUrl = url;
    state.gender = gender || state.gender || 'male';

    var avaturnContainer = document.getElementById('avaturn-container');
    if(avaturnContainer) avaturnContainer.style.display = 'none';
    var btnScanEl = document.getElementById('btn-initiate-scan');
    if(btnScanEl) btnScanEl.style.display = 'none';
    var genderSelectEl = document.getElementById('gender-select');
    if(genderSelectEl) genderSelectEl.style.display = 'none';
    var s1Label = document.getElementById('s1-action-label');
    if(s1Label) s1Label.style.display = 'none';

    showAvatarPreview();

    fetch(SAVE_AVT_URL, {
      method:'POST',
      headers:{'Content-Type':'application/json','X-CSRFToken':CSRF},
      body:JSON.stringify({
        avatar_url: url,
        avatar_id: avatarIdForGender(state.gender),
        gender: state.gender
      })
    }).then(function() {
      setStep(2);
    }).catch(function(){
      setStep(2);
    });
  }

  function setModelStatus(text, kind){
    var el = document.getElementById('s1-status');
    if(!el) return;
    if(!text){ el.style.display = 'none'; el.textContent = ''; return; }
    el.style.display = 'block';
    el.className = 'model-status orbitron' + (kind ? ' ' + kind : '');
    el.textContent = text;
  }

  function loadOverlayIds(statusTarget){
    if(statusTarget === 's1') return { overlay:'s1-load-overlay', fill:'s1-load-fill', pct:'s1-load-pct', label:'s1-load-label' };
    if(statusTarget === 's2') return { overlay:'s2-load-overlay', fill:'s2-load-fill', pct:'s2-load-pct', label:'s2-load-label' };
    if(statusTarget === 's4') return { overlay:'s4-load-overlay', fill:'s4-load-fill', pct:'s4-load-pct', label:'s4-load-label' };
    return null;
  }

  function setLoadProgress(statusTarget, pct, opts){
    var ids = loadOverlayIds(statusTarget);
    if(!ids) return;
    var overlay = document.getElementById(ids.overlay);
    var fill = document.getElementById(ids.fill);
    var pctEl = document.getElementById(ids.pct);
    var label = document.getElementById(ids.label);
    if(!overlay) return;

    opts = opts || {};
    if(opts.hide){
      overlay.hidden = true;
      overlay.classList.remove('is-error');
      return;
    }

    overlay.hidden = false;
    if(opts.error) overlay.classList.add('is-error');
    else overlay.classList.remove('is-error');

    var safe = Math.max(0, Math.min(100, Math.round(pct || 0)));
    if(fill) fill.style.width = safe + '%';
    if(pctEl) pctEl.textContent = safe + '%';
    if(label && opts.label) label.textContent = opts.label;
  }

  function finishModelLoad(mv, statusTarget){
    if(!mv || mv.dataset.loadDone === '1') return;
    mv.dataset.loadDone = '1';
    forceViewerResize(mv);
    if(window.AVAEnhanceModelLighting) window.AVAEnhanceModelLighting(mv);
    try { if(typeof mv.jumpCameraToGoal === 'function') mv.jumpCameraToGoal(); } catch(e){}
    setLoadProgress(statusTarget, 100, { label: 'MODEL READY' });
    if(statusTarget === 's1') setModelStatus('MODEL READY', 'ok');
    setTimeout(function(){ setLoadProgress(statusTarget, 100, { hide: true }); forceViewerResize(mv); }, 250);
    setTimeout(function(){ forceViewerResize(mv); }, 600);
  }

  function bindModelViewer(mv, statusTarget){
    if(!mv || mv.dataset.bound === '1') return;
    mv.dataset.bound = '1';
    if(window.AVAEnhanceModelLighting) window.AVAEnhanceModelLighting(mv);

    mv.addEventListener('progress', function(ev){
      if(mv.dataset.loadDone === '1') return;
      var detail = ev.detail || {};
      var total = detail.totalProgress;
      if(typeof total !== 'number') return;
      var pct = Math.max(0, Math.min(100, Math.round(total * 100)));
      setLoadProgress(statusTarget, pct, { label: 'DOWNLOADING CHARACTER…' });
      if(statusTarget === 's1'){
        setModelStatus('DOWNLOADING… ' + pct + '%', '');
      }
      // model-viewer can report ~0.98 forever while `loaded` is already true
      if(mv.loaded || pct >= 99){
        finishModelLoad(mv, statusTarget);
      }
    });

    mv.addEventListener('load', function(){
      finishModelLoad(mv, statusTarget);
    });

    mv.addEventListener('error', function(){
      console.warn('Model load failed', mv.id, mv.getAttribute('src'));
      mv.dataset.loadDone = '1';
      setLoadProgress(statusTarget, 100, {
        error: true,
        label: 'DOWNLOAD FAILED'
      });
      if(statusTarget === 's1'){
        setModelStatus('3D MODEL FAILED TO LOAD — try Wi‑Fi / desktop, or refresh.', 'error');
      }
    });
  }

  function watchModelReady(mv, statusTarget){
    var tries = 0;
    var timer = setInterval(function(){
      tries += 1;
      if(mv.dataset.loadDone === '1'){ clearInterval(timer); return; }
      if(mv.loaded){
        finishModelLoad(mv, statusTarget);
        clearInterval(timer);
        return;
      }
      if(tries > 120) clearInterval(timer); // ~60s
    }, 500);
  }

  function forceViewerResize(mv){
    if(!mv) return;
    try {
      // display:none → block leaves canvas at 1×1 until layout/resize
      mv.style.width = '100%';
      if(!mv.style.height) mv.style.height = '340px';
      void mv.offsetWidth;
      window.dispatchEvent(new Event('resize'));
      if(typeof mv.updateFraming === 'function') mv.updateFraming();
      if(typeof mv.jumpCameraToGoal === 'function') mv.jumpCameraToGoal();
      var canvas = mv.shadowRoot && mv.shadowRoot.querySelector('canvas');
      if(canvas){
        canvas.style.width = '100%';
        canvas.style.height = '100%';
      }
    } catch(e){}
  }

  // A model-viewer whose src changes mid-download can finish the old GLB into the
  // same scene, leaving both characters on screen. Swapping in a fresh element
  // orphans the in-flight load instead.
  function recreateViewer(viewerId){
    var old = document.getElementById(viewerId);
    if(!old || !old.parentNode) return old;
    var fresh = old.cloneNode(true);
    fresh.removeAttribute('src');
    fresh.removeAttribute('data-bound');
    fresh.removeAttribute('data-load-done');
    fresh.removeAttribute('data-light-boost');
    fresh.removeAttribute('data-spot-added');
    old.parentNode.replaceChild(fresh, old);
    return document.getElementById(viewerId);
  }

  function versionedUrl(url){
    return url + (url.indexOf('?') === -1 ? '?v=19' : '&v=19');
  }

  function startViewerLoad(viewerId, url, statusTarget){
    var mv = recreateViewer(viewerId);
    if(!mv) return null;
    bindModelViewer(mv, statusTarget);
    if(statusTarget) setLoadProgress(statusTarget, 0, { label: 'DOWNLOADING CHARACTER…' });
    mv.src = versionedUrl(url);
    forceViewerResize(mv);
    setTimeout(function(){ forceViewerResize(mv); }, 100);
    setTimeout(function(){ forceViewerResize(mv); }, 500);
    if(statusTarget) watchModelReady(mv, statusTarget);
    return mv;
  }

  function showAvatarPreview(){
    if(!state.avatarUrl) return;
    document.getElementById('s1-placeholder').style.display = 'none';
    setModelStatus('DOWNLOADING CHARACTER…', '');
    document.getElementById('s1-badge').style.display = 'block';
    document.getElementById('btn-step1-next').disabled = false;

    var mv = startViewerLoad('s1-preview', state.avatarUrl, 's1');
    if(mv){
      mv.style.display = 'block';
      mv.style.visibility = 'visible';
    }
  }

  function loadModel(viewerId, url){
    if(!url) return;
    var statusTarget = '';
    if(viewerId === 's1-preview') statusTarget = 's1';
    else if(viewerId === 'avatar-viewer-s2') statusTarget = 's2';
    else if(viewerId === 'avatar-viewer-s4') statusTarget = 's4';
    startViewerLoad(viewerId, url, statusTarget);
  }

  // ─── MALE / FEMALE START CHARACTER ─────────────────
  var btnScan = document.getElementById('btn-initiate-scan');
  var btnMale = document.getElementById('btn-gender-male');
  var btnFemale = document.getElementById('btn-gender-female');

  if(btnMale){
    btnMale.addEventListener('click', function(){ selectGender('male'); });
  }
  if(btnFemale){
    btnFemale.addEventListener('click', function(){ selectGender('female'); });
  }

  function confirmGenderSelection(){
    if(!state.gender) return;
    if(state.gender === 'female' && !FEMALE_READY){
      alert('Female character is coming soon.');
      return;
    }
    if(btnScan){
      btnScan.textContent = 'LOADING...';
      btnScan.disabled = true;
    }
    onAvatarSelected(modelForGender(state.gender), state.gender);
  }

  if(btnScan) {
    btnScan.addEventListener('click', confirmGenderSelection);
  }

  // ─── STEP NAVIGATION ──────────────────────────────
  function setStep(n){
    for(var i=1;i<=4;i++){
      var el = document.getElementById('step-'+i);
      if(i===n) el.classList.add('active'); else el.classList.remove('active');
      var pd = document.getElementById('pd'+i);
      if(i===n){ pd.classList.add('active'); pd.classList.remove('done'); }
      else if(i<n){ pd.classList.remove('active'); pd.classList.add('done'); }
      else { pd.classList.remove('active'); pd.classList.remove('done'); }
    }
    if(n===1){
      syncStep1Navigation();
    }
    if(n===2){
      loadModel('avatar-viewer-s2', state.avatarUrl);
      document.getElementById('s2-name').textContent = state.name || '—';
    }
    if(n===3){
      loadModel('avatar-viewer-s3', state.avatarUrl);
    }
    if(n===4){
      loadModel('avatar-viewer-s4', state.avatarUrl);
      document.getElementById('s4-name').textContent = state.name || '—';
      buildFinalStats();
    }
    window.scrollTo(0,0);
  }

  // ─── TRAITS ────────────────────────────────────────
  (function buildTraits(){
    var c = document.getElementById('traits-container');
    TRAITS.forEach(function(t){
      var name = traitLabel(t);
      var icon = TRAIT_ICONS[t]||'';
      var pctSuffix = PERCENT_TRAITS.indexOf(t) >= 0 ? '<span class="trait-pct orbitron">%</span>' : '';
      var row = document.createElement('div');
      row.className = 'trait-row';
      row.innerHTML =
        '<div class="trait-top">'+
          '<div style="display:flex;align-items:center;gap:8px;flex:1;">'+
            '<img src="/static/img/'+icon+'" class="trait-icon" onerror="this.style.display=\'none\'">'+
            '<span class="trait-name orbitron">'+name+'</span>'+
          '</div>'+
          '<div class="trait-controls">'+
            '<button class="btn-trait-adj minus" data-t="'+t+'">-</button>'+
            '<input type="number" class="trait-input orbitron" id="tv_'+t+'" data-t="'+t+'" value="1" min="1" max="100">'+
            pctSuffix+
            '<button class="btn-trait-adj plus" data-t="'+t+'">+</button>'+
          '</div>'+
        '</div>'+
        '<div class="trait-track">'+
          '<div class="trait-fill" id="tf_'+t+'" style="width:1%"></div>'+
        '</div>';
      c.appendChild(row);
      state.traits[t] = 1;
    });
    var MAX = 100;
    var ptsEl = document.getElementById('pts-display');
    var warnEl = document.getElementById('pts-warn');

    function updateTotal() {
      var total = 0;
      c.querySelectorAll('.trait-input').forEach(function(inp){
        var val = parseInt(inp.value);
        total += (isNaN(val) || val < 1) ? 1 : val;
      });
      ptsEl.textContent = MAX - total;
      return total;
    }

    function enforceLimitAndVisuals(inp) {
      var val = parseInt(inp.value);
      if (isNaN(val)) val = 1;
      if(val < 1) { val = 1; inp.value = 1; }

      var total = updateTotal();
      if(total > MAX) {
        var excess = total - MAX;
        val = val - excess;
        inp.value = val;
        total = MAX;
        updateTotal();
        warnEl.textContent = '⚠ LIMIT REACHED';
        setTimeout(function(){ warnEl.textContent=''; }, 2000);
      }
      var t2 = inp.dataset.t;
      state.traits[t2] = val;
      document.getElementById('tf_'+t2).style.width = val+'%';
    }

    c.querySelectorAll('.trait-input').forEach(function(inp){
      inp.addEventListener('input', function(){ enforceLimitAndVisuals(inp); });
      inp.addEventListener('blur', function(){
        var val = parseInt(inp.value);
        if (isNaN(val) || val < 1) {
          inp.value = 1;
          enforceLimitAndVisuals(inp);
        }
      });
    });

    // Press-and-hold: one tap = ±1; hold to keep adjusting (speeds up)
    var holdTimer = null;
    var holdInterval = null;
    var holdActiveBtn = null;

    function applyAdj(btn){
      var t2 = btn.dataset.t;
      var inp = document.getElementById('tv_'+t2);
      if(!inp) return false;
      var val = parseInt(inp.value) || 1;
      if(btn.classList.contains('minus')){
        if(val <= 1) return false;
        inp.value = val - 1;
      } else if(btn.classList.contains('plus')){
        inp.value = val + 1;
      } else {
        return false;
      }
      enforceLimitAndVisuals(inp);
      return true;
    }

    function stopHold(){
      if(holdTimer){ clearTimeout(holdTimer); holdTimer = null; }
      if(holdInterval){ clearTimeout(holdInterval); holdInterval = null; }
      holdActiveBtn = null;
    }

    function startHold(btn){
      stopHold();
      holdActiveBtn = btn;
      applyAdj(btn);
      // After a short delay, keep stepping and accelerate
      holdTimer = setTimeout(function(){
        if(holdActiveBtn !== btn) return;
        var delay = 85;
        function tick(){
          if(holdActiveBtn !== btn) return;
          if(!applyAdj(btn)){ stopHold(); return; }
          delay = Math.max(30, delay - 5);
          holdInterval = setTimeout(tick, delay);
        }
        holdInterval = setTimeout(tick, delay);
      }, 350);
    }

    c.querySelectorAll('.btn-trait-adj').forEach(function(btn){
      btn.addEventListener('pointerdown', function(ev){
        if(ev.pointerType === 'mouse' && ev.button !== 0) return;
        ev.preventDefault();
        startHold(btn);
      });
      btn.addEventListener('pointerup', stopHold);
      btn.addEventListener('pointercancel', stopHold);
      // Block native click so we don't double-step after pointerup
      btn.addEventListener('click', function(ev){ ev.preventDefault(); });
    });
    // Safety: release if finger/mouse lifts anywhere
    window.addEventListener('pointerup', stopHold);
    window.addEventListener('pointercancel', stopHold);
    document.addEventListener('visibilitychange', function(){
      if(document.hidden) stopHold();
    });

    updateTotal();
  })();

  function buildFinalStats(){
    var g = document.getElementById('final-stats');
    g.innerHTML = '';
    TRAITS.forEach(function(t){
      var cell = document.createElement('div');
      cell.className = 'stat-cell';
      cell.innerHTML = '<div class="s-name orbitron">'+traitStatName(t)+'</div><div class="s-val orbitron">'+formatTraitValue(t, state.traits[t]||0)+'</div>';
      g.appendChild(cell);
    });
  }

  // ─── SAVE ──────────────────────────────────────────
  function saveCharacter(){
    var btn = document.getElementById('btn-confirm');
    btn.disabled = true;
    btn.textContent = 'INITIALIZING...';
    var payload = {
      name: state.name || 'AVA-'+Date.now().toString(36).toUpperCase(),
      appearance: {
        name: state.name,
        avatarUrl: state.avatarUrl,
        gender: state.gender || 'male',
        is_ai_avatar: false,
        traits: state.traits
      }
    };
    fetch(SAVE_CHAR_URL, {method:'POST',headers:{'Content-Type':'application/json','X-CSRFToken':CSRF},body:JSON.stringify(payload)})
    .then(function(r){ return r.json(); })
    .then(function(res){
      if(res.status==='success') window.location.href = SELECT_URL;
      else { alert('Error: '+res.message); btn.disabled=false; btn.textContent='◉ CONFIRM & INITIALIZE'; }
    })
    .catch(function(){ alert('Connection error.'); btn.disabled=false; btn.textContent='◉ CONFIRM & INITIALIZE'; });
  }

  // ─── EVENT WIRING ──────────────────────────────────
  document.getElementById('btn-step1-next').addEventListener('click', function(){
    setStep(2);
  });
  document.getElementById('btn-step2-back').addEventListener('click', function(){ setStep(1); });
  document.getElementById('btn-step2-next').addEventListener('click', function(){ setStep(3); });
  document.getElementById('btn-step3-back').addEventListener('click', function(){ setStep(2); });
  document.getElementById('btn-step3-next').addEventListener('click', function(){
    var container = document.getElementById('traits-container');
    if (container) {
      container.querySelectorAll('.trait-input').forEach(function(inp){
        var val = parseInt(inp.value);
        if (isNaN(val) || val < 1) {
          inp.value = 1;
          var t2 = inp.dataset.t;
          state.traits[t2] = 1;
          document.getElementById('tf_'+t2).style.width = '1%';
        }
      });
      var total = 0;
      container.querySelectorAll('.trait-input').forEach(function(inp){
        var val = parseInt(inp.value);
        total += (isNaN(val) || val < 1) ? 1 : val;
      });
      document.getElementById('pts-display').textContent = 100 - total;
    }

    var n = document.getElementById('charName').value.trim();
    if(!n){ alert('Please enter a character designation.'); return; }

    var invalidTraits = [];
    TRAITS.forEach(function(t){
      var val = state.traits[t] || 0;
      if(val < 1) {
        invalidTraits.push(t.toUpperCase());
      }
    });
    if(invalidTraits.length > 0){
      alert('The following traits must have a minimum of 1 point: ' + invalidTraits.join(', '));
      return;
    }

    var total = 0;
    TRAITS.forEach(function(t){ total += state.traits[t]; });
    if(total > 100){
      alert('Total points allocated cannot exceed 100.');
      return;
    }

    state.name = n;
    setStep(4);
  });
  document.getElementById('btn-step4-back').addEventListener('click', function(){ setStep(3); });
  document.getElementById('btn-confirm').addEventListener('click', saveCharacter);

  window.addEventListener('message', function(ev){
    if(!ev.data) return;
    var d = ev.data;

    if(d.source === 'avaturn' && d.eventName === 'v2.avatar.exported' && d.data && d.data.url) {
      onAvatarSelected(d.data.url, state.gender || 'male');
      return;
    }

    var url2 = '';
    if(typeof d === 'string' && (d.indexOf('.glb') !== -1 || d.indexOf('.gltf') !== -1)) url2 = d;
    else if(d.url && typeof d.url === 'string') url2 = d.url;
    else if(d.avatarUrl) url2 = d.avatarUrl;
    if(url2) onAvatarSelected(url2, state.gender || 'male');
  });
})();
