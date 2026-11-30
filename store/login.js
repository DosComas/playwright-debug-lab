const form = /** @type {HTMLFormElement} */ (document.getElementById('login-form'));
const error = /** @type {HTMLElement} */ (
  document.querySelector('[data-testid=login-error]')
);
const passwordInput = /** @type {HTMLInputElement} */ (
  form.elements.namedItem('password')
);

let typedPassword = '';
passwordInput.addEventListener('keydown', (event) => {
  if (event.key === 'Backspace') typedPassword = typedPassword.slice(0, -1);
  else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey)
    typedPassword += event.key;
});
passwordInput.addEventListener('input', () => {
  if (passwordInput.value === '') typedPassword = '';
  if (passwordInput.value !== typedPassword) passwordInput.value = typedPassword;
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  error.hidden = true;
  const data = new FormData(form);

  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: data.get('username'), password: typedPassword }),
    });
    if (response.ok) {
      location.href = '/inventory.html';
      return;
    }
    const body = await response.json().catch(() => ({}));
    error.textContent = body.error || 'Login failed. Please try again.';
  } catch {
    error.textContent = 'Login failed. Please try again.';
  }
  error.hidden = false;
});
