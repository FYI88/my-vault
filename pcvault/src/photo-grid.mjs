// photo-grid.mjs — the plain gallery: every photo in one scrolling grid.
// Also what the gallery falls back to on PCs without WebGL2.
//
// Items: { id, thumbUrl, title, name }. Scrolling, focus and keyboard use come
// from the browser, and the stylesheet does the layout.

export function createPhotoGrid(host, { onItemClick }) {
  host.classList.add('photo-grid');
  host.tabIndex = 0;
  host.setAttribute('role', 'group');
  host.setAttribute('aria-label', 'Photo grid');

  function tile(item) {
    const button = document.createElement('button');
    button.type = 'button';
    button.title = item.name;
    button.setAttribute('aria-label', item.title || item.name);
    if (item.thumbUrl) {
      const img = document.createElement('img');
      img.src = item.thumbUrl;
      img.alt = '';
      button.append(img);
    } else button.textContent = item.title;
    button.addEventListener('click', () => onItemClick(item.id));
    return button;
  }

  return {
    setItems(items) {
      const top = host.scrollTop;
      const focused = [...host.children].indexOf(document.activeElement);
      host.replaceChildren(...items.map(tile));
      host.scrollTop = top; // previews arriving must not move the page
      host.children[focused]?.focus({ preventScroll: true });
    },
    destroy() {
      host.replaceChildren();
      host.classList.remove('photo-grid');
      for (const name of ['tabindex', 'role', 'aria-label']) host.removeAttribute(name);
    },
  };
}
