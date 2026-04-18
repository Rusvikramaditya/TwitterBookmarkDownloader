/**
 * Twitter Bookmarks Analyzer — Analytics Engine
 * All computations run client-side. No data leaves browser.
 */

const Analysis = {
  /**
   * Compute all analytics from normalized dataset
   */
  computeAll(dataset) {
    const bookmarks = dataset.bookmarks || [];
    if (bookmarks.length === 0) return null;

    return {
      overview: this.computeOverview(bookmarks),
      timeline: this.computeTimeline(bookmarks),
      authors: this.computeAuthors(bookmarks),
      engagement: this.computeEngagement(bookmarks),
      content: this.computeContent(bookmarks),
      media: this.computeMedia(bookmarks),
      languages: this.computeLanguages(bookmarks),
      topBookmarks: this.getTopBookmarks(bookmarks),
    };
  },

  /**
   * Overview statistics
   */
  computeOverview(bookmarks) {
    const dates = bookmarks
      .map(b => b.createdAt ? new Date(b.createdAt) : null)
      .filter(Boolean)
      .sort((a, b) => a - b);

    const uniqueAuthors = new Set(bookmarks.map(b => b.author?.username).filter(Boolean));

    const totalLikes = bookmarks.reduce((s, b) => s + (b.metrics?.likes || 0), 0);
    const totalRetweets = bookmarks.reduce((s, b) => s + (b.metrics?.retweets || 0), 0);
    const totalViews = bookmarks.reduce((s, b) => s + (b.metrics?.views || 0), 0);
    const totalReplies = bookmarks.reduce((s, b) => s + (b.metrics?.replies || 0), 0);

    const withMedia = bookmarks.filter(b => b.media && b.media.length > 0).length;
    const withUrls = bookmarks.filter(b => b.urls && b.urls.length > 0).length;
    const replies = bookmarks.filter(b => b.isReply).length;
    const quotes = bookmarks.filter(b => b.isQuote).length;

    return {
      total: bookmarks.length,
      uniqueAuthors: uniqueAuthors.size,
      dateRange: {
        oldest: dates[0] || null,
        newest: dates[dates.length - 1] || null,
      },
      avgLikes: Math.round(totalLikes / bookmarks.length),
      avgRetweets: Math.round(totalRetweets / bookmarks.length),
      avgViews: Math.round(totalViews / bookmarks.length),
      totalEngagement: totalLikes + totalRetweets + totalReplies,
      totalViews,
      withMedia,
      withUrls,
      replies,
      quotes,
      textOnly: bookmarks.length - withMedia,
      mediaPercent: Math.round((withMedia / bookmarks.length) * 100),
    };
  },

  /**
   * Timeline analysis — when bookmarks were created
   */
  computeTimeline(bookmarks) {
    const byDay = {};
    const byHour = new Array(24).fill(0);
    const byDayOfWeek = new Array(7).fill(0);
    const byMonth = {};

    for (const b of bookmarks) {
      if (!b.createdAt) continue;
      const d = new Date(b.createdAt);
      if (isNaN(d.getTime())) continue;

      // By day (YYYY-MM-DD)
      const dayKey = d.toISOString().slice(0, 10);
      byDay[dayKey] = (byDay[dayKey] || 0) + 1;

      // By hour
      byHour[d.getUTCHours()]++;

      // By day of week (0=Sun)
      byDayOfWeek[d.getUTCDay()]++;

      // By month (YYYY-MM)
      const monthKey = d.toISOString().slice(0, 7);
      byMonth[monthKey] = (byMonth[monthKey] || 0) + 1;
    }

    // Find peak day
    let peakDay = null;
    let peakDayCount = 0;
    for (const [day, count] of Object.entries(byDay)) {
      if (count > peakDayCount) { peakDay = day; peakDayCount = count; }
    }

    // Find peak hour
    const peakHour = byHour.indexOf(Math.max(...byHour));

    return {
      byDay,
      byHour,
      byDayOfWeek,
      byMonth,
      peakDay,
      peakDayCount,
      peakHour,
    };
  },

  /**
   * Author analysis
   */
  computeAuthors(bookmarks) {
    const authorMap = {};

    for (const b of bookmarks) {
      const username = b.author?.username;
      if (!username) continue;

      if (!authorMap[username]) {
        authorMap[username] = {
          ...b.author,
          bookmarkCount: 0,
          totalLikes: 0,
          totalRetweets: 0,
          totalViews: 0,
        };
      }

      authorMap[username].bookmarkCount++;
      authorMap[username].totalLikes += b.metrics?.likes || 0;
      authorMap[username].totalRetweets += b.metrics?.retweets || 0;
      authorMap[username].totalViews += b.metrics?.views || 0;
    }

    // Sort by bookmark count descending
    const ranked = Object.values(authorMap)
      .sort((a, b) => b.bookmarkCount - a.bookmarkCount);

    return {
      all: ranked,
      top20: ranked.slice(0, 20),
      totalUnique: ranked.length,
    };
  },

  /**
   * Engagement analysis
   */
  computeEngagement(bookmarks) {
    const sorted = [...bookmarks].sort(
      (a, b) => (b.metrics?.likes || 0) - (a.metrics?.likes || 0)
    );

    // Engagement distribution buckets
    const likeBuckets = { '0': 0, '1-10': 0, '11-100': 0, '101-1K': 0, '1K-10K': 0, '10K+': 0 };
    for (const b of bookmarks) {
      const likes = b.metrics?.likes || 0;
      if (likes === 0) likeBuckets['0']++;
      else if (likes <= 10) likeBuckets['1-10']++;
      else if (likes <= 100) likeBuckets['11-100']++;
      else if (likes <= 1000) likeBuckets['101-1K']++;
      else if (likes <= 10000) likeBuckets['1K-10K']++;
      else likeBuckets['10K+']++;
    }

    // Hidden gems — high engagement but low follower count
    const hiddenGems = [...bookmarks]
      .filter(b => (b.author?.followerCount || 0) < 5000 && (b.metrics?.likes || 0) > 50)
      .sort((a, b) => (b.metrics?.likes || 0) - (a.metrics?.likes || 0))
      .slice(0, 10);

    // Viral hits — highest total engagement
    const viralHits = [...bookmarks]
      .sort((a, b) => {
        const ea = (a.metrics?.likes || 0) + (a.metrics?.retweets || 0) * 2;
        const eb = (b.metrics?.likes || 0) + (b.metrics?.retweets || 0) * 2;
        return eb - ea;
      })
      .slice(0, 10);

    // Scatter data for chart (likes vs retweets)
    const scatterData = bookmarks.map(b => ({
      x: b.metrics?.likes || 0,
      y: b.metrics?.retweets || 0,
      r: Math.max(3, Math.min(20, Math.sqrt(b.metrics?.views || 0) / 50)),
      id: b.id,
      text: (b.text || '').slice(0, 50),
    }));

    return {
      mostLiked: sorted.slice(0, 10),
      likeBuckets,
      hiddenGems,
      viralHits,
      scatterData,
    };
  },

  /**
   * Content analysis — words, hashtags, URLs, domains
   */
  computeContent(bookmarks) {
    const wordFreq = {};
    const hashtagFreq = {};
    const domainFreq = {};
    const mentionFreq = {};

    for (const b of bookmarks) {
      // Words
      const words = Utils.extractWords(b.text);
      for (const w of words) {
        wordFreq[w] = (wordFreq[w] || 0) + 1;
      }

      // Hashtags
      for (const h of (b.hashtags || [])) {
        const tag = h.toLowerCase();
        hashtagFreq[tag] = (hashtagFreq[tag] || 0) + 1;
      }

      // URLs → domains
      for (const url of (b.urls || [])) {
        try {
          const domain = new URL(url).hostname.replace('www.', '');
          domainFreq[domain] = (domainFreq[domain] || 0) + 1;
        } catch { /* invalid URL */ }
      }

      // Mentions
      for (const m of (b.mentions || [])) {
        mentionFreq[m.toLowerCase()] = (mentionFreq[m.toLowerCase()] || 0) + 1;
      }
    }

    // Sort and take top N
    const sortFreq = (obj, n = 30) =>
      Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n);

    return {
      topWords: sortFreq(wordFreq, 50),
      topHashtags: sortFreq(hashtagFreq, 20),
      topDomains: sortFreq(domainFreq, 15),
      topMentions: sortFreq(mentionFreq, 20),
      totalUniqueWords: Object.keys(wordFreq).length,
      totalUniqueHashtags: Object.keys(hashtagFreq).length,
    };
  },

  /**
   * Media breakdown
   */
  computeMedia(bookmarks) {
    const types = { photo: 0, video: 0, animated_gif: 0, none: 0 };

    for (const b of bookmarks) {
      if (!b.media || b.media.length === 0) {
        types.none++;
      } else {
        for (const m of b.media) {
          const t = m.type || 'photo';
          types[t] = (types[t] || 0) + 1;
        }
      }
    }

    return types;
  },

  /**
   * Language distribution
   */
  computeLanguages(bookmarks) {
    const langFreq = {};
    for (const b of bookmarks) {
      const lang = b.lang || 'und';
      langFreq[lang] = (langFreq[lang] || 0) + 1;
    }

    const LANG_NAMES = {
      en: 'English', ja: 'Japanese', es: 'Spanish', fr: 'French',
      de: 'German', pt: 'Portuguese', ko: 'Korean', zh: 'Chinese',
      ar: 'Arabic', hi: 'Hindi', ru: 'Russian', it: 'Italian',
      nl: 'Dutch', th: 'Thai', tr: 'Turkish', pl: 'Polish',
      und: 'Undetermined', qme: 'Media Only', qst: 'Short Text',
      in: 'Indonesian', tl: 'Filipino', ca: 'Catalan', uk: 'Ukrainian',
    };

    return Object.entries(langFreq)
      .sort((a, b) => b[1] - a[1])
      .map(([code, count]) => ({
        code,
        name: LANG_NAMES[code] || code.toUpperCase(),
        count,
        percent: Math.round((count / bookmarks.length) * 100),
      }));
  },

  /**
   * Get top bookmarks by various criteria
   */
  getTopBookmarks(bookmarks) {
    return {
      mostLiked: [...bookmarks].sort((a, b) => (b.metrics?.likes || 0) - (a.metrics?.likes || 0)).slice(0, 5),
      mostRetweeted: [...bookmarks].sort((a, b) => (b.metrics?.retweets || 0) - (a.metrics?.retweets || 0)).slice(0, 5),
      mostViewed: [...bookmarks].sort((a, b) => (b.metrics?.views || 0) - (a.metrics?.views || 0)).slice(0, 5),
      newest: [...bookmarks].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5),
      oldest: [...bookmarks].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)).slice(0, 5),
    };
  },

  /**
   * Search and filter bookmarks
   */
  search(bookmarks, query, filters = {}) {
    let results = [...bookmarks];

    // Text search
    if (query) {
      const q = query.toLowerCase();
      results = results.filter(b =>
        (b.text || '').toLowerCase().includes(q) ||
        (b.author?.name || '').toLowerCase().includes(q) ||
        (b.author?.username || '').toLowerCase().includes(q) ||
        (b.hashtags || []).some(h => h.toLowerCase().includes(q))
      );
    }

    // Author filter
    if (filters.author) {
      results = results.filter(b =>
        b.author?.username?.toLowerCase() === filters.author.toLowerCase()
      );
    }

    // Media filter
    if (filters.hasMedia !== undefined) {
      if (filters.hasMedia) {
        results = results.filter(b => b.media && b.media.length > 0);
      } else {
        results = results.filter(b => !b.media || b.media.length === 0);
      }
    }

    // Date range
    if (filters.dateFrom) {
      const from = new Date(filters.dateFrom).getTime();
      results = results.filter(b => b.createdAt && new Date(b.createdAt).getTime() >= from);
    }
    if (filters.dateTo) {
      const to = new Date(filters.dateTo).getTime();
      results = results.filter(b => b.createdAt && new Date(b.createdAt).getTime() <= to);
    }

    // Min likes
    if (filters.minLikes) {
      results = results.filter(b => (b.metrics?.likes || 0) >= filters.minLikes);
    }

    // Language
    if (filters.lang) {
      results = results.filter(b => b.lang === filters.lang);
    }

    // Sort
    if (filters.sortBy) {
      const sortFns = {
        newest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
        oldest: (a, b) => new Date(a.createdAt) - new Date(b.createdAt),
        likes: (a, b) => (b.metrics?.likes || 0) - (a.metrics?.likes || 0),
        retweets: (a, b) => (b.metrics?.retweets || 0) - (a.metrics?.retweets || 0),
        views: (a, b) => (b.metrics?.views || 0) - (a.metrics?.views || 0),
      };
      if (sortFns[filters.sortBy]) {
        results.sort(sortFns[filters.sortBy]);
      }
    }

    return results;
  },
};
