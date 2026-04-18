/**
 * Twitter Bookmarks Analyzer — Data Persistence
 * Uses localStorage for settings + IndexedDB for large datasets
 */

const Storage = {
  DB_NAME: 'BookmarkAnalyzerDB',
  DB_VERSION: 1,
  STORE_NAME: 'bookmarks',
  SETTINGS_KEY: 'bma_settings',

  _db: null,

  /**
   * Initialize IndexedDB
   */
  async init() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(this.DB_NAME, this.DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(this.STORE_NAME)) {
          db.createObjectStore(this.STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = (e) => {
        this._db = e.target.result;
        resolve(this._db);
      };
      req.onerror = () => reject(req.error);
    });
  },

  /**
   * Save bookmarks dataset to IndexedDB
   */
  async saveBookmarks(dataset) {
    if (!this._db) await this.init();
    const record = {
      id: 'current',
      data: dataset,
      savedAt: new Date().toISOString(),
    };
    return new Promise((resolve, reject) => {
      const tx = this._db.transaction(this.STORE_NAME, 'readwrite');
      tx.objectStore(this.STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  /**
   * Load bookmarks dataset from IndexedDB
   */
  async loadBookmarks() {
    if (!this._db) await this.init();
    return new Promise((resolve, reject) => {
      const tx = this._db.transaction(this.STORE_NAME, 'readonly');
      const req = tx.objectStore(this.STORE_NAME).get('current');
      req.onsuccess = () => resolve(req.result?.data || null);
      req.onerror = () => reject(req.error);
    });
  },

  /**
   * Clear stored bookmarks
   */
  async clearBookmarks() {
    if (!this._db) await this.init();
    return new Promise((resolve, reject) => {
      const tx = this._db.transaction(this.STORE_NAME, 'readwrite');
      tx.objectStore(this.STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  /**
   * Save settings to localStorage
   */
  saveSettings(settings) {
    try {
      localStorage.setItem(this.SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) {
      console.warn('Failed to save settings:', e);
    }
  },

  /**
   * Load settings from localStorage
   */
  loadSettings() {
    try {
      const raw = localStorage.getItem(this.SETTINGS_KEY);
      return raw ? JSON.parse(raw) : { theme: 'dark' };
    } catch {
      return { theme: 'dark' };
    }
  },

  /**
   * Check if data exists
   */
  async hasData() {
    const data = await this.loadBookmarks();
    return data && data.bookmarks && data.bookmarks.length > 0;
  },
};
