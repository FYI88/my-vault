// One modal for messages that need an answer or more room than a toast.
// It can show file names, so closing it always empties it.
export function createNotice(dialog) {
  let settle = null;

  function make(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }
  function close(value = null) {
    if (dialog.open) dialog.close();
    dialog.replaceChildren();
    const done = settle;
    settle = null;
    done?.(value);
  }
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });

  return {
    get open() { return dialog.open; },
    close,
    // Resolves with the chosen action's value, or null when dismissed.
    show({ title, lines = [], groups = [], actions = [{ label: 'ok' }] }) {
      close();
      const card = make('div', 'notice-card');
      const heading = make('h3', '', title);
      heading.id = 'noticeTitle';
      card.append(heading, ...lines.map((text) => make('p', 'vault-sub', text)));
      for (const { label, rows } of groups) {
        const list = make('ul', 'notice-list');
        for (const { name, note } of rows) {
          const row = make('li');
          const file = make('span', 'notice-name', name);
          file.title = name;
          row.append(file);
          if (note) row.append(make('span', 'notice-note', note));
          list.append(row);
        }
        card.append(make('h4', '', label), list);
      }
      const buttons = make('div', 'vault-btn-row');
      actions.forEach(({ label, value = null, quiet }, i) => {
        const button = make('button', quiet ? 'add-btn ghost' : 'add-btn', label);
        button.type = 'button';
        button.autofocus = i === 0;
        button.addEventListener('click', () => close(value));
        buttons.append(button);
      });
      card.append(buttons);
      dialog.append(card);
      dialog.showModal();
      return new Promise((resolve) => { settle = resolve; });
    },
  };
}
