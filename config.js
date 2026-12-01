// Настройки, которые не должны попадать в data/*.json. Загружается до всех остальных скриптов.
window.GIFT_CONFIG = {
  notifyUrl: "https://aged-tree-164a.leodegrin.workers.dev",     // адрес воркера gift-bot, без «/» на конце
  notifyKey: "w9iWVEhWso7bOnhgvzMXbIDrjlbbNg6R",   // SITE_KEY из секретов воркера
  memoryDefault: true            // true: «память» включена, пока не выключат; false: выключена, пока не включат
};
