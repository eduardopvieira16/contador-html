(() => {
  "use strict";

  const STORAGE_KEY = "contador-html:value";

  class Counter {
    #value;

    constructor(initialValue = 0) {
      this.#value = Counter.normalize(initialValue);
    }

    get value() {
      return this.#value;
    }

    increment() {
      if (this.#value < Number.MAX_SAFE_INTEGER) {
        this.#value += 1;
      }

      return this.#value;
    }

    decrement() {
      if (this.#value > Number.MIN_SAFE_INTEGER) {
        this.#value -= 1;
      }

      return this.#value;
    }

    reset() {
      this.#value = 0;
      return this.#value;
    }

    static normalize(value) {
      const parsedValue = Number(value);
      return Number.isSafeInteger(parsedValue) ? parsedValue : 0;
    }
  }

  class CounterStorage {
    #available = false;
    #storage = null;

    constructor() {
      try {
        this.#storage = window.localStorage;

        const probeKey = `${STORAGE_KEY}:probe`;
        this.#storage.setItem(probeKey, "1");
        this.#storage.removeItem(probeKey);
        this.#available = true;
      } catch {
        this.#available = false;
      }
    }

    load(defaultValue = 0) {
      if (!this.#available) {
        return defaultValue;
      }

      try {
        const storedValue = this.#storage.getItem(STORAGE_KEY);
        return storedValue === null
          ? defaultValue
          : Counter.normalize(storedValue);
      } catch {
        this.#available = false;
        return defaultValue;
      }
    }

    save(value) {
      if (!this.#available) {
        return;
      }

      try {
        this.#storage.setItem(STORAGE_KEY, String(value));
      } catch {
        this.#available = false;
      }
    }
  }

  class CounterView {
    #decrementButton;
    #incrementButton;
    #resetButton;
    #valueOutput;

    constructor(documentRef) {
      this.#decrementButton = this.#required(documentRef, "decrement-button");
      this.#incrementButton = this.#required(documentRef, "increment-button");
      this.#resetButton = this.#required(documentRef, "reset-button");
      this.#valueOutput = this.#required(documentRef, "counter-value");
    }

    get valueOutput() {
      return this.#valueOutput;
    }

    bindActions({ onDecrement, onIncrement, onReset }) {
      this.#decrementButton.addEventListener("click", onDecrement);
      this.#incrementButton.addEventListener("click", onIncrement);
      this.#resetButton.addEventListener("click", onReset);
    }

    render(value, action = "initial") {
      this.#valueOutput.textContent = String(value);
      this.#valueOutput.dataset.state = value > 0
        ? "positive"
        : value < 0
          ? "negative"
          : "neutral";


      if (action !== "initial") {
        this.#animate(action);
      }
    }

    #animate(action) {
      const classByAction = {
        increment: "is-incrementing",
        decrement: "is-decrementing",
        reset: "is-resetting",
      };

      const animationClass = classByAction[action];

      if (!animationClass) {
        return;
      }

      this.#valueOutput.classList.remove(
        "is-incrementing",
        "is-decrementing",
        "is-resetting",
      );

      void this.#valueOutput.offsetWidth;
      this.#valueOutput.classList.add(animationClass);
    }

    #required(documentRef, id) {
      const element = documentRef.getElementById(id);

      if (!element) {
        throw new Error(`Elemento obrigatório não encontrado: #${id}`);
      }

      return element;
    }
  }

  class CounterController {
    #counter;
    #storage;
    #view;

    constructor({ counter, storage, view }) {
      this.#counter = counter;
      this.#storage = storage;
      this.#view = view;
    }

    start() {
      this.#view.bindActions({
        onDecrement: () => this.decrement(),
        onIncrement: () => this.increment(),
        onReset: () => this.reset(),
      });

      this.#view.render(this.#counter.value);
    }

    getCurrentValue() {
      return this.#counter.value;
    }

    increment() {
      this.#commit("increment");
    }

    decrement() {
      this.#commit("decrement");
    }

    reset() {
      this.#commit("reset");
    }

    #commit(action) {
      this.#counter[action]();
      this.#storage.save(this.#counter.value);
      this.#view.render(this.#counter.value, action);
    }
  }

  function enableKeyboard(controller) {
    document.addEventListener("keydown", (event) => {
      const target = event.target;
      const isEditable = target instanceof HTMLElement && (
        target.isContentEditable
        || target.matches("input, textarea, select")
      );

      if (isEditable || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      if (event.key === "ArrowUp") {
        event.preventDefault();
        controller.increment();
        return;
      }

      if (event.key === "ArrowDown") {
        event.preventDefault();
        controller.decrement();
        return;
      }

      if (event.key.toLowerCase() === "r") {
        event.preventDefault();
        controller.reset();
      }
    });
  }

  function enableInterfaceDeterrence() {
    const notice = document.getElementById("security-notice");
    let noticeTimer;

    const showNotice = () => {
      if (!notice) {
        return;
      }

      window.clearTimeout(noticeTimer);
      notice.hidden = false;
      notice.classList.remove("is-visible");
      void notice.offsetWidth;
      notice.classList.add("is-visible");

      noticeTimer = window.setTimeout(() => {
        notice.hidden = true;
        notice.classList.remove("is-visible");
      }, 1500);
    };

    document.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      showNotice();
    });

    document.addEventListener("keydown", (event) => {
      const key = event.key.toLowerCase();
      const blockedShortcut = event.key === "F12"
        || (event.ctrlKey && event.shiftKey && ["i", "j", "c", "k"].includes(key))
        || (event.metaKey && event.altKey && ["i", "j", "c"].includes(key))
        || (event.ctrlKey && key === "u");

      if (!blockedShortcut) {
        return;
      }

      event.preventDefault();
      event.stopImmediatePropagation();
      showNotice();
    }, true);
  }

  function protectCounterOutput(element, currentValueProvider) {
    const parent = element.parentNode;

    if (!parent) {
      return;
    }

    let restoring = false;

    const restore = () => {
      if (restoring) {
        return;
      }

      restoring = true;

      if (!parent.contains(element)) {
        parent.appendChild(element);
      }

      const expectedValue = String(currentValueProvider());

      if (element.textContent !== expectedValue) {
        element.textContent = expectedValue;
      }

      restoring = false;
    };

    const observer = new MutationObserver(restore);

    observer.observe(parent, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  }

  function bootstrap() {
    const storage = new CounterStorage();
    const counter = new Counter(storage.load());
    const view = new CounterView(document);
    const controller = new CounterController({ counter, storage, view });

    controller.start();
    enableKeyboard(controller);
    enableInterfaceDeterrence();
    protectCounterOutput(
      view.valueOutput,
      () => controller.getCurrentValue(),
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
  } else {
    bootstrap();
  }
})();
