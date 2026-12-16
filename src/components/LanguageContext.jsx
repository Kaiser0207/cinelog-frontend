// Moved to src/i18n. This file only forwards, so the components that still import
// from here share the one language state instead of keeping a second copy.
export { LanguageProvider, useLanguage } from '../i18n/index.jsx';
