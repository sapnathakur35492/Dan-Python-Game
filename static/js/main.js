// Basic front-end helpers for the AVA Training App UI.
// For now these are purely cosmetic; you can later replace
// the `navigateTo` function with real Django URL routing.

function navigateTo(path) {
  // Simple navigation helper so buttons can call this function.
  window.location.href = path;
}

// Small helper to show temporary inline errors for demo purposes.
function showTemporaryMessage(targetId, message, timeoutMs = 2500) {
  var el = document.getElementById(targetId);
  if (!el) return;

  el.textContent = message;
  el.style.opacity = '1';

  setTimeout(function () {
    el.style.opacity = '0';
    setTimeout(function () {
      el.textContent = '';
    }, 250);
  }, timeoutMs);
}

