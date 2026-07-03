// Client-side validation for AVA Training App auth forms

function setupFieldError(field, message) {
  if (!field) return;

  // Add error class to input
  field.classList.add('input-error');

  // Try to find an existing field-error container next to the field
  let container = field.closest('.form-group');
  if (!container) {
    container = field.parentElement;
  }
  if (!container) return;

  let errorEl = container.querySelector('.field-error');
  if (!errorEl) {
    errorEl = document.createElement('div');
    errorEl.className = 'field-error';
    container.appendChild(errorEl);
  }
  errorEl.textContent = message;
}

function clearFieldError(field) {
  if (!field) return;
  field.classList.remove('input-error');
  const container = field.closest('.form-group') || field.parentElement;
  if (!container) return;
  const errorEl = container.querySelector('.field-error');
  if (errorEl) {
    errorEl.textContent = '';
  }
}

function validateEmailValue(value) {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(String(value).toLowerCase());
}

function attachAuthValidation() {
  document.addEventListener('submit', function (event) {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;

    const formId = form.id || '';
    if (formId === 'loginForm') {
      if (!validateLoginForm(form, event)) {
        event.preventDefault();
      }
    } else if (formId === 'registerForm') {
      if (!validateRegisterForm(form, event)) {
        event.preventDefault();
      }
    }
  });
}

function validateLoginForm(form) {
  let isValid = true;

  const username = form.querySelector('#id_username');
  const password = form.querySelector('#id_password');

  [username, password].forEach((field) => {
    if (!field) return;
    clearFieldError(field);
    if (!field.value.trim()) {
      setupFieldError(field, 'This field is required.');
      isValid = false;
    }
  });

  if (username && username.value && username.value.trim().length < 3) {
    setupFieldError(username, 'Username must be at least 3 characters.');
    isValid = false;
  }

  return isValid;
}

function validateRegisterForm(form) {
  let isValid = true;

  const username = form.querySelector('#id_username');
  const firstName = form.querySelector('#id_first_name');
  const lastName = form.querySelector('#id_last_name');
  const email = form.querySelector('#id_email');
  const password1 = form.querySelector('#id_password1');
  const password2 = form.querySelector('#id_password2');

  const fields = [username, firstName, lastName, email, password1, password2];

  fields.forEach((field) => {
    if (!field) return;
    clearFieldError(field);
    if (!field.value.trim()) {
      setupFieldError(field, 'This field is required.');
      isValid = false;
    }
  });

  if (email && email.value && !validateEmailValue(email.value)) {
    setupFieldError(email, 'Enter a valid email address.');
    isValid = false;
  }

  if (username && username.value && username.value.trim().length < 3) {
    setupFieldError(username, 'Username must be at least 3 characters.');
    isValid = false;
  }

  if (password1 && password1.value) {
    const val = password1.value;
    const hasLetter = /[A-Za-z]/.test(val);
    const hasDigit = /\d/.test(val);
    if (val.length < 8 || !hasLetter || !hasDigit) {
      setupFieldError(
        password1,
        'Password must be at least 8 characters and include letters and numbers.'
      );
      isValid = false;
    }
  }

  if (password1 && password2 && password1.value && password2.value && password1.value !== password2.value) {
    setupFieldError(password2, 'Passwords do not match.');
    isValid = false;
  }

  return isValid;
}

document.addEventListener('DOMContentLoaded', function () {
  attachAuthValidation();
});

