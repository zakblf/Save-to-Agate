// The right-click menu: "Save to Agate" on a page or a selection
// opens the same popup as the toolbar button and the keyboard shortcut.

const MENU_ID = 'save-to-agate';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: chrome.i18n.getMessage('menuSave'),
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
