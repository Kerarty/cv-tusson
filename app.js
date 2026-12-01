/* QA-смена: вкладки-шаги + мобильное меню. Без зависимостей. */
(function () {
  "use strict";

  var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
  var panels = tabs.map(function (t) { return document.getElementById(t.getAttribute("aria-controls")); });

  function select(index, focusPanel) {
    tabs.forEach(function (tab, i) {
      var on = i === index;
      tab.setAttribute("aria-selected", on ? "true" : "false");
      tab.tabIndex = on ? 0 : -1;
      if (panels[i]) panels[i].hidden = !on;
    });
    if (focusPanel && panels[index]) panels[index].focus();
  }

  tabs.forEach(function (tab, i) {
    tab.addEventListener("click", function () { select(i, false); });

    tab.addEventListener("keydown", function (e) {
      var last = tabs.length - 1;
      var next = null;

      if (e.key === "ArrowDown" || e.key === "ArrowRight") next = i === last ? 0 : i + 1;
      else if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = i === 0 ? last : i - 1;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = last;

      if (next !== null) {
        e.preventDefault();
        select(next, false);
        tabs[next].focus();
      }
    });
  });

  // Вертикальный список на десктопе — стрелки вверх/вниз, но горизонтальные тоже работают.
  var list = document.querySelector('[role="tablist"]');
  if (list) {
    list.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        var active = document.activeElement;
        if (active && active.getAttribute("role") === "tab") {
          e.preventDefault();
          active.click();
        }
      }
    });
  }

  // Мобильное меню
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
