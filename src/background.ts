// The right-click menu: "Enregistrer dans Agate" on a page or a selection
// opens the same popup as the toolbar button and the keyboard shortcut.

const MENU_ID = 'save-to-agate';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: 'Enregistrer dans Agate',
    contexts: ['page', 'selection', 'link', 'image'],
  });
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId !== MENU_ID) return;
  // The popup reads the selection itself, still there after the click.
  chrome.action.openPopup().catch(() => {
    // Older browsers open the popup only from the toolbar button.
  });
});
