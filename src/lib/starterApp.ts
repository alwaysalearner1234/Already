import type { AppVersion } from './types';

export const STARTER_APP_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Focus Queue</title>
    <style>
      :root {
        --bg: #f8fafc;
        --surface: #ffffff;
        --border: #e2e8f0;
        --text: #0f172a;
        --muted: #64748b;
        --accent: #ea580c;
        --accent-hover: #c2410c;
        --done: #16a34a;
      }
      * {
        box-sizing: border-box;
      }
      body {
        margin: 0;
        min-height: 100vh;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        background: var(--bg);
        color: var(--text);
        display: flex;
        justify-content: center;
        padding: 48px 20px;
      }
      .shell {
        width: 100%;
        max-width: 560px;
      }
      header {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        margin-bottom: 24px;
      }
      h1 {
        margin: 0;
        font-size: 26px;
        letter-spacing: -0.02em;
      }
      .count {
        font-size: 13px;
        color: var(--muted);
        font-variant-numeric: tabular-nums;
      }
      .composer {
        display: flex;
        gap: 10px;
        margin-bottom: 20px;
      }
      input[type="text"] {
        flex: 1;
        padding: 12px 14px;
        border: 1px solid var(--border);
        border-radius: 10px;
        font-size: 15px;
        background: var(--surface);
        color: var(--text);
        outline: none;
      }
      input[type="text"]:focus {
        border-color: var(--accent);
      }
      button {
        border: 0;
        border-radius: 10px;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        transition: background 150ms ease, opacity 150ms ease;
      }
      .add-btn {
        padding: 0 18px;
        background: var(--accent);
        color: #ffffff;
      }
      .add-btn:hover {
        background: var(--accent-hover);
      }
      .list {
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 12px;
        overflow: hidden;
      }
      .row {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 14px 16px;
        border-bottom: 1px solid var(--border);
      }
      .row:last-child {
        border-bottom: 0;
      }
      .row input[type="checkbox"] {
        width: 18px;
        height: 18px;
        accent-color: var(--done);
        cursor: pointer;
      }
      .label {
        flex: 1;
        font-size: 15px;
        line-height: 1.4;
      }
      .row.done .label {
        text-decoration: line-through;
        color: var(--muted);
      }
      .remove {
        background: transparent;
        color: var(--muted);
        padding: 6px 8px;
        font-size: 13px;
        font-weight: 500;
      }
      .remove:hover {
        color: #dc2626;
        background: #fef2f2;
      }
      .empty {
        padding: 36px 20px;
        text-align: center;
        color: var(--muted);
        font-size: 14px;
      }
      footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-top: 16px;
        font-size: 13px;
        color: var(--muted);
      }
      .clear-btn {
        background: transparent;
        color: var(--muted);
        padding: 6px 10px;
        font-weight: 500;
      }
      .clear-btn:hover:not(:disabled) {
        color: var(--text);
        background: #e2e8f0;
      }
      .clear-btn:disabled {
        opacity: 0.4;
        cursor: default;
      }
    </style>
  </head>
  <body>
    <main class="shell">
      <header>
        <h1>Focus Queue</h1>
        <span class="count" id="summary"></span>
      </header>

      <form class="composer" id="form">
        <input type="text" id="input" placeholder="Add a task to your queue..." autocomplete="off" />
        <button type="submit" class="add-btn">Add Task</button>
      </form>

      <section class="list" id="list" aria-live="polite"></section>

      <footer>
        <span id="completedCount"></span>
        <button type="button" class="clear-btn" id="clearDone">Clear completed</button>
      </footer>
    </main>

    <script>
      const items = [
        { id: 1, text: "Test a custom change in the prompt box", done: false },
        { id: 2, text: "Try clicking a pre-built suggestion on the left", done: false },
        { id: 3, text: "Inspect the side-by-side HTML diff", done: true }
      ];

      const listEl = document.getElementById("list");
      const formEl = document.getElementById("form");
      const inputEl = document.getElementById("input");
      const summaryEl = document.getElementById("summary");
      const completedEl = document.getElementById("completedCount");
      const clearBtn = document.getElementById("clearDone");

      function render() {
        const remaining = items.filter((item) => !item.done).length;
        const completed = items.length - remaining;
        summaryEl.textContent = remaining === 1 ? "1 item left" : remaining + " items left";
        completedEl.textContent = completed + " completed";
        clearBtn.disabled = completed === 0;

        if (items.length === 0) {
          listEl.innerHTML = '<div class="empty">Your queue is clear. Add a task above to start.</div>';
          return;
        }

        listEl.innerHTML = "";
        for (const item of items) {
          const row = document.createElement("div");
          row.className = item.done ? "row done" : "row";

          const checkbox = document.createElement("input");
          checkbox.type = "checkbox";
          checkbox.checked = item.done;
          checkbox.setAttribute("aria-label", item.text);
          checkbox.addEventListener("change", () => {
            item.done = checkbox.checked;
            render();
          });

          const span = document.createElement("span");
          span.className = "label";
          span.textContent = item.text;

          const removeBtn = document.createElement("button");
          removeBtn.type = "button";
          removeBtn.className = "remove";
          removeBtn.textContent = "Remove";
          removeBtn.addEventListener("click", () => {
            const idx = items.findIndex((t) => t.id === item.id);
            if (idx !== -1) {
              items.splice(idx, 1);
              render();
            }
          });

          row.append(checkbox, span, removeBtn);
          listEl.appendChild(row);
        }
      }

      formEl.addEventListener("submit", (e) => {
        e.preventDefault();
        const text = inputEl.value.trim();
        if (!text) return;
        items.unshift({ id: Date.now(), text, done: false });
        inputEl.value = "";
        render();
      });

      clearBtn.addEventListener("click", () => {
        for (let i = items.length - 1; i >= 0; i--) {
          if (items[i].done) items.splice(i, 1);
        }
        render();
      });

      render();
    </script>
  </body>
</html>`;

export function createStarterVersion(): AppVersion {
  return {
    id: 'v1-starter',
    index: 1,
    title: 'Starter App',
    summary: 'Initial self-contained Focus Queue task list running in the sandbox.',
    prompt: 'Initial starter template',
    html: STARTER_APP_HTML,
    createdAt: new Date().toISOString(),
    telemetry: {
      model: 'local-template',
      latencyMs: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      source: 'starter',
    },
  };
}
