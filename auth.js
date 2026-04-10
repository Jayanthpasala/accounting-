import { firebaseService } from './src/services/firebaseService.js';

(function () {
  const currentPath = window.location.pathname.split('/').pop().split('?')[0] || 'index.html';
  const publicPages = ['login.html'];

  if (publicPages.includes(currentPath)) return;

  function allowWithFallbackUser() {
    const localUser = localStorage.getItem('current_user');
    if (!localUser) {
      sessionStorage.setItem('redirect_after_login', currentPath);
      window.location.href = 'login.html';
      return;
    }
    const user = JSON.parse(localUser);
    window.CurrentUser = user;
  }

  if (!firebaseService.isConfigured()) {
    allowWithFallbackUser();
    return;
  }

  firebaseService.onAuthStateChanged(async (user) => {
    if (!user) {
      sessionStorage.setItem('redirect_after_login', currentPath);
      window.location.href = 'login.html';
      return;
    }

    try {
      const profile = await firebaseService.fetchUserProfile(user.uid);
      const role = (profile && profile.role) || 'staff';
      const appUser = {
        uid: user.uid,
        email: user.email,
        username: (profile && profile.username) || user.email,
        role
      };
      window.CurrentUser = appUser;
    } catch (_) {
      window.CurrentUser = { uid: user.uid, email: user.email, username: user.email, role: 'staff' };
    }
  });
})();
