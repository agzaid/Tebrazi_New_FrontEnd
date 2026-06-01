/**
 * i18n Configuration for Tebrazi Mobile
 * 
 * Supports 5 languages: English, Arabic (RTL), French, German, Swahili
 * Uses the same locale JSON files as the web app.
 */
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { I18nManager } from 'react-native';
import * as Localization from 'expo-localization';
import AsyncStorage from '@react-native-async-storage/async-storage';

import en from '../locales/en.json';
import ar from '../locales/ar.json';
import fr from '../locales/fr.json';
import de from '../locales/de.json';
import sw from '../locales/sw.json';

const RTL_LANGUAGES = ['ar'];

const resources = {
  en: { translation: en },
  ar: { translation: ar },
  fr: { translation: fr },
  de: { translation: de },
  sw: { translation: sw },
};

/**
 * Detect the best language:
 * 1. Saved preference from AsyncStorage
 * 2. Device locale
 * 3. Fallback to English
 */
const getInitialLanguage = async () => {
  try {
    const saved = await AsyncStorage.getItem('language');
    if (saved && resources[saved]) return saved;
  } catch (e) {
    // Ignore
  }
  
  // Use device locale
  const deviceLang = Localization.getLocales()?.[0]?.languageCode;
  if (deviceLang && resources[deviceLang]) return deviceLang;
  
  return 'en';
};

// Initialize with English first, then update asynchronously
i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: 'en', // Will be updated async
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false, // React Native doesn't need escaping
    },
    compatibilityJSON: 'v4',
  });

// Async language detection and RTL setup
getInitialLanguage().then((lang) => {
  i18n.changeLanguage(lang);
  const isRTL = RTL_LANGUAGES.includes(lang);
  if (I18nManager.isRTL !== isRTL) {
    I18nManager.allowRTL(isRTL);
    I18nManager.forceRTL(isRTL);
  }
});

/**
 * Change language and persist preference.
 * Handles RTL switching for Arabic.
 */
export const changeLanguage = async (lang) => {
  await i18n.changeLanguage(lang);
  await AsyncStorage.setItem('language', lang);
  
  const isRTL = RTL_LANGUAGES.includes(lang);
  if (I18nManager.isRTL !== isRTL) {
    I18nManager.allowRTL(isRTL);
    I18nManager.forceRTL(isRTL);
    // Note: RTL changes require app restart on React Native
  }
};

export default i18n;
