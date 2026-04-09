(function () {
  const loginBtn = document.getElementById('loginBtn');
  const emailInput = document.getElementById('emailInput');
  const passInput = document.getElementById('passInput');
  const errorBox = document.getElementById('loginError');

  function setError(msg) {
    if (!errorBox) return;
    errorBox.textContent = msg;
    errorBox.style.display = msg ? 'block' : 'none';
  }

  async function handleLogin() {
    const email = (emailInput.value || '').trim();
    const password = passInput.value || '';

    if (!email || !password) {
      setError('Email and password are required.');
      return;
    }

    setError('');
    loginBtn.disabled = true;
    loginBtn.textContent = 'Authenticating...';

    try {
      const resolvedUser = {
        uid: 'local_' + Date.now().toString(36),
        email,
        username: email.split('@')[0] || 'AuthenticatedUser',
        role: email.toLowerCase().includes('admin') ? 'admin' : 'staff',
        sessionStart: Date.now()
      };

      localStorage.setItem('current_user', JSON.stringify(resolvedUser));
      const logs = JSON.parse(localStorage.getItem('audit_logs') || '[]');
      logs.push({
        id: 'log_' + Date.now().toString(36),
        action: 'user_login',
        user: resolvedUser.username,
        timestamp: new Date().toISOString(),
        meta: { role: resolvedUser.role, email: resolvedUser.email }
      });
      localStorage.setItem('audit_logs', JSON.stringify(logs));

      const redirect = sessionStorage.getItem('redirect_after_login');
      if (redirect) {
        sessionStorage.removeItem('redirect_after_login');
        window.location.href = redirect;
      } else {
        window.location.href = 'dashboard.html';
      }
    } catch (error) {
      console.error('Login failed:', error);
      setError(error?.message || 'Unable to sign in. Please verify credentials.');
      loginBtn.disabled = false;
      loginBtn.textContent = 'Authenticate Session';
    }
  }

  loginBtn.addEventListener('click', handleLogin);
  passInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleLogin();
    }
  });
})();
