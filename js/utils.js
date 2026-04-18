/**
 * Twitter Bookmarks Analyzer — Utility Functions
 */

const Utils = {
  /**
   * Format large numbers with K/M suffixes
   */
  formatNumber(num) {
    if (num === null || num === undefined) return '0';
    if (num >= 1_000_000) return (num / 1_000_000).toFixed(1) + 'M';
    if (num >= 1_000) return (num / 1_000).toFixed(1) + 'K';
    return num.toString();
  },

  /**
   * Format date to readable string
   */
  formatDate(dateStr) {
    if (!dateStr) return 'Unknown';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  },

  /**
   * Format relative time (e.g., "2 hours ago")
   */
  timeAgo(dateStr) {
    const now = Date.now();
    const then = new Date(dateStr).getTime();
    const diff = now - then;
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    const months = Math.floor(days / 30);
    if (months < 12) return `${months}mo ago`;
    return `${Math.floor(months / 12)}y ago`;
  },

  /**
   * Debounce function
   */
  debounce(fn, delay = 300) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  },

  /**
   * Sanitize HTML to prevent XSS
   */
  sanitizeHTML(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  },

  /**
   * Sanitize HTML then convert markdown-style emphasis to real HTML.
   * Runs sanitize first (XSS-safe), then applies lightweight formatting.
   */
  formatTweetText(str) {
    if (!str) return '';
    let safe = this.sanitizeHTML(str);
    // **bold** → <strong>
    safe = safe.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    // *italic* → <em>  (but not inside URLs or already-converted tags)
    safe = safe.replace(/(?<!\w)\*([^*]+?)\*(?!\w)/g, '<em>$1</em>');
    return safe;
  },

  /**
   * English stop words for word cloud filtering
   */
  STOP_WORDS: new Set([
    'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
    'of', 'with', 'by', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'shall',
    'should', 'may', 'might', 'must', 'can', 'could', 'i', 'me', 'my',
    'we', 'our', 'you', 'your', 'he', 'him', 'his', 'she', 'her', 'it',
    'its', 'they', 'them', 'their', 'this', 'that', 'these', 'those',
    'am', 'if', 'not', 'no', 'so', 'up', 'out', 'just', 'then', 'than',
    'too', 'very', 'all', 'any', 'each', 'every', 'both', 'few', 'more',
    'most', 'other', 'some', 'such', 'only', 'own', 'same', 'into',
    'from', 'about', 'between', 'through', 'during', 'before', 'after',
    'above', 'below', 'again', 'further', 'once', 'here', 'there',
    'when', 'where', 'why', 'how', 'what', 'which', 'who', 'whom',
    'also', 'as', 'like', 'get', 'got', 'still', 'even', 'much',
    'rt', 'https', 'http', 'co', 'amp', 'via', 'new', 'one', 'two',
  ]),

  /**
   * Extract words from text, filtering stop words
   */
  extractWords(text) {
    if (!text) return [];
    return text
      .toLowerCase()
      .replace(/https?:\/\/\S+/g, '')  // remove URLs
      .replace(/@\w+/g, '')             // remove mentions
      .replace(/[^a-z0-9\s]/g, ' ')     // remove special chars
      .split(/\s+/)
      .filter(w => w.length > 2 && !this.STOP_WORDS.has(w));
  },

  /**
   * Generate unique ID
   */
  uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
  },

  /**
   * Copy text to clipboard
   */
  async copyToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      return true;
    }
  },

  /**
   * Download data as file
   */
  downloadFile(data, filename, type = 'application/json') {
    const blob = new Blob([typeof data === 'string' ? data : JSON.stringify(data, null, 2)], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  },

  /**
   * Truncate text with ellipsis
   */
  truncate(str, maxLen = 100) {
    if (!str || str.length <= maxLen) return str || '';
    return str.slice(0, maxLen) + '…';
  },
};
