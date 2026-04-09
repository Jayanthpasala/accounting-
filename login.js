import { FirebaseService } from './firebase.js';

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
      const user = await FirebaseService.signIn(email, password);
      const profile = await FirebaseService.getUserProfile(user.uid);

      const resolvedUser = {
        uid: user.uid,
        email: user.email || '',
        username: profile?.username || user.email || 'Authenticated User',
        role: profile?.role || 'staff',
        sessionStart: Date.now()
      };

      await FirebaseService.upsertUserProfile(user.uid, {
        username: resolvedUser.username,
        role: resolvedUser.role,
        email: resolvedUser.email,
        last_login_at: new Date().toISOString()
      });

      localStorage.setItem('current_user', JSON.stringify(resolvedUser));
      await FirebaseService.addAuditLog({
        action: 'user_login',
        user: resolvedUser.username,
        timestamp: new Date().toISOString(),
        meta: { role: resolvedUser.role, email: resolvedUser.email }
      });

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
