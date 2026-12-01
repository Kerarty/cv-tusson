/* Резюме: вкладки (смена + артефакты), фильтр сверки, мобильное меню.
   Без зависимостей, без сборки. */
(function () {
  "use strict";

  /* ---------- Универсальные вкладки ----------
     Работает для двух независимых групп: #shift (шаги) и #artifacts (артефакты).
     Клавиатура: стрелки, Home, End; Enter/Space на кнопке. */
  function initTabs(rootSelector) {
    var root = document.querySelector(rootSelector);
    if (!root) return;

    var tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));
    if (!tabs.length) return;

    function panelsOf() {
      return tabs.map(function (t) {
        return document.getElementById(t.getAttribute("aria-controls"));
      });
    }

    function select(index) {
      var panels = panelsOf();
      tabs.forEach(function (tab, i) {
        var on = i === index;
        tab.setAttribute("aria-selected", on ? "true" : "false");
        tab.tabIndex = on ? 0 : -1;
        if (panels[i]) panels[i].hidden = !on;
      });
    }

    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () { select(i); });

      tab.addEventListener("keydown", function (e) {
        var last = tabs.length - 1;
        var next = null;

        if (e.key === "ArrowDown" || e.key === "ArrowRight") next = i === last ? 0 : i + 1;
        else if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = i === 0 ? last : i - 1;
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = last;

        if (next !== null) {
          e.preventDefault();
          select(next);
          tabs[next].focus();
        }
      });
    });
  }

  initTabs("#shift");
  initTabs("#artifacts");

  /* ---------- Фильтр сверки ---------- */
  var filters = document.querySelectorAll(".filter");
  var rows = document.querySelectorAll(".tbl-match tbody tr");

  filters.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var want = btn.getAttribute("data-filter");

      filters.forEach(function (b) {
        var on = b === btn;
        b.classList.toggle("is-on", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
      });

      rows.forEach(function (row) {
        var status = row.getAttribute("data-status");
        row.hidden = want !== "all" && status !== want;
      });
    });
  });

  /* ---------- Мобильное меню ---------- */
  var burger = document.querySelector(".burger");
  var mnav = document.getElementById("mnav");

  if (burger && mnav) {
    burger.addEventListener("click", function () {
      var open = burger.getAttribute("aria-expanded") === "true";
      burger.setAttribute("aria-expanded", open ? "false" : "true");
      mnav.hidden = open;
    });

    mnav.addEventListener("click", function (e) {
      if (e.target.closest("a")) {
        burger.setAttribute("aria-expanded", "false");
        mnav.hidden = true;
      }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !mnav.hidden) {
        burger.setAttribute("aria-expanded", "false");
        mnav.hidden = true;
        burger.focus();
      }
    });
  }
})();
