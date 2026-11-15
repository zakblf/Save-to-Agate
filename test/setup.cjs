// What a browser has and Node lacks, for Defuddle's Markdown step
// (Turndown), which looks for a DOMParser when it loads.
const { DOMParser } = require('linkedom');
globalThis.window = { DOMParser };
