// Независимая рецептурная книга для вкладки «Зелья».
// Данные редактируются отдельно в data/potions.json.
(() => {
  "use strict";

  const $ = (root, selector) => root.querySelector(selector);
  const make = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  };

  window.initPotionsBook = async function initPotionsBook() {
    const root = document.getElementById("potions-app");
    if (!root) return;

    root.innerHTML = '<div class="potions-error">Загружаю рецептурную книгу…</div>';

    let data;
    try {
      const response = await fetch("data/potions.json", { cache: "no-store" });
      if (!response.ok) throw new Error(`data/potions.json: HTTP ${response.status}`);
      data = await response.json();
      if (!data || !Array.isArray(data.recipes)) {
        throw new Error('В data/potions.json должно быть поле "recipes" — массив.');
      }
    } catch (error) {
      console.error("[potions.js] Не удалось загрузить книгу:", error);
      root.innerHTML = "";
      const message = make("div", "potions-error", `Не удалось открыть книгу: ${error.message}`);
      root.append(message);
      return;
    }

    const heading = make("header", "potions-heading");
    heading.append(make("p", "eyebrow", "Личная коллекция аптекаря"));
    heading.append(make("h1", "", data.title || "Книга зелий"));
    heading.append(make("p", "", data.subtitle || "Собрание рецептов, заметок и открытий"));

    const cover = make("section", "potions-cover");
    cover.append(make("div", "potions-cover-mark", "⚗"));
    cover.append(make("h2", "", data.coverTitle || "Книга зелий"));
    cover.append(make("p", "", data.coverText || "Записи о составах, свойствах и маленьких чудесах"));
    const openButton = make("button", "potions-open-btn", "ОТКРЫТЬ КНИГУ");
    openButton.type = "button";
    cover.append(openButton);

    const library = make("section", "potions-library");
    library.hidden = true;
    const book = make("div", "potions-book");
    const index = make("aside", "potions-index");
    index.append(make("h2", "", "Оглавление"));
    const indexList = make("ol", "potions-index-list");
    index.append(indexList);
    const page = make("article", "potions-page");
    page.setAttribute("aria-live", "polite");
    const pageInner = make("div", "potions-page-inner");
    page.append(pageInner);
    book.append(index, page);

    const controls = make("div", "potions-controls");
    const previous = make("button", "btn", "‹ предыдущий");
    const counter = make("span", "potions-counter", "0 / 0");
    const next = make("button", "btn", "следующий ›");
    previous.type = next.type = "button";
    controls.append(previous, counter, next);
    const close = make("button", "btn potions-close", "закрыть книгу");
    close.type = "button";
    library.append(book, controls, close);
    root.replaceChildren(heading, cover, library);

    const recipes = data.recipes;
    let current = 0;

    const addList = (parent, title, values, ordered) => {
      if (!Array.isArray(values) || !values.length) return;
      parent.append(make("h4", "potions-section-title", title));
      const list = make(ordered ? "ol" : "ul", "potions-list");
      values.forEach(value => list.append(make("li", "", String(value))));
      parent.append(list);
    };

    function renderIndex() {
      indexList.replaceChildren();
      if (!recipes.length) {
        indexList.append(make("li", "potions-index-empty", "Пока нет записей"));
        return;
      }
      recipes.forEach((recipe, i) => {
        const li = make("li");
        const button = make("button", i === current ? "active" : "", recipe.title || `Рецепт ${i + 1}`);
        button.type = "button";
        button.setAttribute("aria-current", i === current ? "page" : "false");
        button.addEventListener("click", () => showRecipe(i));
        li.append(button);
        indexList.append(li);
      });
    }

    function renderPage() {
      pageInner.replaceChildren();
      if (!recipes.length) {
        const empty = make("div", "potions-empty");
        empty.append(make("strong", "", "Книга пока пуста"));
        empty.append(make("p", "", "Добавь первую запись в массив recipes файла data/potions.json. Структура рецепта описана в README.md."));
        pageInner.append(empty);
        counter.textContent = "0 / 0";
        previous.disabled = next.disabled = true;
        return;
      }
      const recipe = recipes[current] || {};
      if (recipe.category) pageInner.append(make("p", "potions-category", recipe.category));
      pageInner.append(make("h3", "", recipe.title || `Рецепт ${current + 1}`));
      if (recipe.description) pageInner.append(make("p", "potions-description", recipe.description));
      if (recipe.image) {
        const image = make("img", "potions-illustration");
        image.src = recipe.image;
        image.alt = recipe.imageAlt || recipe.title || "Иллюстрация рецепта";
        image.onerror = () => { image.remove(); console.warn("[potions.js] Не найдена иллюстрация:", recipe.image); };
        pageInner.append(image);
      }
      addList(pageInner, "Состав", recipe.ingredients, false);
      addList(pageInner, "Порядок приготовления", recipe.steps, true);
      if (recipe.notes) pageInner.append(make("p", "potions-notes", `Заметка: ${recipe.notes}`));
      if (!recipe.description && !recipe.image && !recipe.ingredients?.length && !recipe.steps?.length && !recipe.notes) {
        pageInner.append(make("p", "potions-description", "Эта страница готова к заполнению."));
      }
      counter.textContent = `${current + 1} / ${recipes.length}`;
      previous.disabled = current === 0;
      next.disabled = current >= recipes.length - 1;
    }

    function showRecipe(index) {
      if (!recipes.length) return;
      current = Math.max(0, Math.min(index, recipes.length - 1));
      renderIndex();
      renderPage();
    }

    openButton.addEventListener("click", () => {
      cover.hidden = true;
      library.hidden = false;
      if (recipes.length) showRecipe(current);
      else { renderIndex(); renderPage(); }
    });
    close.addEventListener("click", () => {
      library.hidden = true;
      cover.hidden = false;
    });
    previous.addEventListener("click", () => showRecipe(current - 1));
    next.addEventListener("click", () => showRecipe(current + 1));

    renderIndex();
    renderPage();
  };
})();
