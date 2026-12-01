// Firebase Google authentication: standalone login page + protected main site.
(() => {
  const firebaseConfig = {
    apiKey: "AIzaSyA55IXEuAdQn4l-1xXTsXA8gj1SNtz6c-4",
    authDomain: "gift-site-e384d.firebaseapp.com",
    projectId: "gift-site-e384d",
    storageBucket: "gift-site-e384d.firebasestorage.app",
    messagingSenderId: "931288279288",
    appId: "1:931288279288:web:db2573fb258c026c21330d"
  };

  const isLoginPage = document.body?.dataset.authPage === "login";
  const loginUrl = new URL("login.html", window.location.href);
  const siteUrl = new URL("index.html", window.location.href);
  const button = document.getElementById("googleSignIn");
  const status = document.getElementById("authStatus");
  const providerParameters = { prompt: "select_account" };

  let auth = null;
  let firebase = null;
  let currentUser = null;
  let initPromise = null;
  let persistenceWarning = "";

  function allowed(user) {
    return Boolean(user && user.emailVerified &&
      Array.isArray(user.providerData) &&
      user.providerData.some(item => item.providerId === "google.com"));
  }

  function showError(message) {
    if (status) status.textContent = message;
    if (button) {
      button.disabled = false;
      button.textContent = "Повторить / войти через Google";
    }
  }

  function revealSite() {
    document.documentElement.classList.remove("auth-pending");
  }

  function installSignOut(user) {
    if (isLoginPage) return;
    document.getElementById("giftSignOut")?.remove();
    const logout = document.createElement("button");
    logout.id = "giftSignOut";
    logout.type = "button";
    logout.textContent = "выйти";
    logout.title = `Вы вошли как ${user.email || "Google"}`;
    logout.addEventListener("click", async () => {
      logout.disabled = true;
      logout.textContent = "выход…";
      try {
        await firebase.signOut(auth);
        window.location.replace(loginUrl.href);
      } catch (error) {
        console.error("Google sign-out:", error);
        logout.disabled = false;
        logout.textContent = "выйти";
      }
    });
    document.body.append(logout);
  }

  async function initializeAuth() {
    if (auth) return;
    if (initPromise) return initPromise;

    initPromise = (async () => {
      const [appSdk, authSdk] = await Promise.all([
        import("https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js"),
        import("https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js")
      ]);
      firebase = authSdk;
      const app = appSdk.getApps().length
        ? appSdk.getApp()
        : appSdk.initializeApp(firebaseConfig);
      auth = firebase.getAuth(app);

      try {
        await firebase.setPersistence(auth, firebase.browserLocalPersistence);
      } catch (localError) {
        console.warn("Firebase local persistence unavailable:", localError);
        try {
          await firebase.setPersistence(auth, firebase.browserSessionPersistence);
          persistenceWarning = " Постоянное сохранение сессии недоступно; вход сохранится до закрытия браузера.";
        } catch (sessionError) {
          console.warn("Firebase session persistence unavailable:", sessionError);
          persistenceWarning = " Браузер не разрешил сохранение сессии; возможно, потребуется войти снова.";
        }
      }

      firebase.onAuthStateChanged(auth, user => {
        currentUser = user;
        if (allowed(user)) {
          if (isLoginPage) {
            window.location.replace(siteUrl.href);
          } else {
            installSignOut(user);
            revealSite();
          }
          return;
        }

        document.getElementById("giftSignOut")?.remove();
        if (!isLoginPage) {
          // Keep the protected page hidden while redirecting to the separate login screen.
          window.location.replace(loginUrl.href);
        } else if (user) {
          firebase.signOut(auth).catch(console.error);
          currentUser = null;
          showError("Для входа нужен Google-аккаунт с подтверждённым адресом электронной почты.");
        } else if (status) {
          status.textContent = "Выполни вход через Google." + persistenceWarning;
          if (button) {
            button.disabled = false;
            button.textContent = "Продолжить с Google";
          }
        }
      }, error => {
        console.error("Firebase auth state:", error);
        if (!isLoginPage) window.location.replace(loginUrl.href);
        else showError("Не удалось проверить сессию. Нажми кнопку, чтобы повторить.");
      });
    })();

    try {
      await initPromise;
    } catch (error) {
      initPromise = null;
      throw error;
    }
  }

  window.GIFT_AUTH = {
    get user() { return currentUser; },
    getIdToken: async () => currentUser && allowed(currentUser) ? currentUser.getIdToken() : null,
    signOut: async () => {
      if (auth && firebase) await firebase.signOut(auth);
    }
  };

  if (isLoginPage && button) {
    button.addEventListener("click", async () => {
      button.disabled = true;
      button.textContent = "Подключение…";
      status.textContent = "Подключаем Google-вход…";
      try {
        await initializeAuth();
        const provider = new firebase.GoogleAuthProvider();
        provider.setCustomParameters(providerParameters);
        const result = await firebase.signInWithPopup(auth, provider);
        if (!allowed(result.user)) {
          await firebase.signOut(auth);
          throw new Error("Выбери Google-аккаунт с подтверждённым адресом электронной почты.");
        }
        currentUser = result.user;
        window.location.replace(siteUrl.href);
      } catch (error) {
        console.error("Google sign-in:", error);
        if (error.code === "auth/popup-closed-by-user") {
          showError("Окно входа закрыто. Нажми кнопку, чтобы повторить.");
        } else if (error.code === "auth/unauthorized-domain") {
          showError("Добавь этот домен в Firebase → Authentication → Settings → Authorized domains.");
        } else if (error.code === "auth/popup-blocked") {
          showError("Браузер заблокировал окно входа. Разреши всплывающие окна и повтори.");
        } else {
          showError(error.message || "Не удалось выполнить вход. Попробуй ещё раз.");
        }
      }
    });
  }

  initializeAuth().catch(error => {
    console.error("Firebase startup failed:", error);
    if (!isLoginPage) {
      window.location.replace(loginUrl.href + "?error=auth");
    } else {
      showError("Firebase не запустился. Проверь интернет и нажми кнопку, чтобы повторить.");
    }
  });
})();
