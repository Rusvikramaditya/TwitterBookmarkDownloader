/**
 * Twitter Bookmarks Analyzer — Data Ingestion & Normalization
 * Handles multiple JSON formats and normalizes to internal schema.
 */

const Ingestion = {
  /**
   * Auto-detect format and normalize JSON data
   * Supports: our extractor format, Twitter API v2, raw GraphQL, extension exports
   */
  normalize(rawData) {
    if (!rawData) throw new Error('No data provided');

    // Parse string if needed
    let data = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;

    // Detect format
    const format = this.detectFormat(data);
    console.log('Detected format:', format);

    switch (format) {
      case 'extractor_v1':
        return this._normalizeExtractorV1(data);
      case 'twitter_api_v2':
        return this._normalizeApiV2(data);
      case 'graphql_raw':
        return this._normalizeGraphQL(data);
      case 'generic_array':
        return this._normalizeGenericArray(data);
      default:
        throw new Error(
          'Unrecognized JSON format. Expected output from our extractor script, ' +
          'Twitter API v2, or a bookmark array.'
        );
    }
  },

  /**
   * Detect JSON format
   */
  detectFormat(data) {
    // Our extractor format
    if (data.meta?.source?.startsWith('x_bookmarks_extractor') && data.bookmarks) {
      return 'extractor_v1';
    }

    // Twitter API v2 format
    if (data.data && Array.isArray(data.data) && data.data[0]?.id && data.data[0]?.text) {
      return 'twitter_api_v2';
    }

    // Raw GraphQL response
    if (data.data?.bookmark_timeline_v2 || data.data?.bookmark_timeline) {
      return 'graphql_raw';
    }

    // Generic array of tweet-like objects
    if (Array.isArray(data) && data.length > 0 && (data[0].id || data[0].text)) {
      return 'generic_array';
    }

    // Check if it's wrapped in a meta+bookmarks structure from another tool
    if (data.bookmarks && Array.isArray(data.bookmarks)) {
      return 'extractor_v1'; // close enough structure
    }

    return 'unknown';
  },

  /**
   * Normalize our extractor output (already in correct format)
   */
  _normalizeExtractorV1(data) {
    // Validate each bookmark
    const bookmarks = (data.bookmarks || []).map(b => this._ensureSchema(b));
    return {
      meta: {
        exportDate: data.meta?.exportDate || new Date().toISOString(),
        source: data.meta?.source || 'extractor_v1',
        totalBookmarks: bookmarks.length,
        version: data.meta?.version || '1.0',
      },
      bookmarks,
    };
  },

  /**
   * Normalize Twitter API v2 response
   */
  _normalizeApiV2(data) {
    const tweets = data.data || [];
    const includes = data.includes || {};
    const users = {};
    const media = {};

    // Index includes
    (includes.users || []).forEach(u => { users[u.id] = u; });
    (includes.media || []).forEach(m => { media[m.media_key] = m; });

    const bookmarks = tweets.map(tweet => {
      const author = users[tweet.author_id] || {};
      const tweetMedia = (tweet.attachments?.media_keys || [])
        .map(k => media[k])
        .filter(Boolean);

      return this._ensureSchema({
        id: tweet.id,
        text: tweet.text || '',
        createdAt: tweet.created_at || null,
        author: {
          id: author.id || tweet.author_id || '',
          name: author.name || '',
          username: author.username || '',
          profileImageUrl: author.profile_image_url || '',
          verified: author.verified || false,
          followerCount: author.public_metrics?.followers_count || 0,
        },
        metrics: {
          likes: tweet.public_metrics?.like_count || 0,
          retweets: tweet.public_metrics?.retweet_count || 0,
          replies: tweet.public_metrics?.reply_count || 0,
          bookmarks: tweet.public_metrics?.bookmark_count || 0,
          views: tweet.public_metrics?.impression_count || 0,
          quotes: tweet.public_metrics?.quote_count || 0,
        },
        media: tweetMedia.map(m => ({
          type: m.type || 'photo',
          url: m.url || m.preview_image_url || '',
        })),
        urls: (tweet.entities?.urls || []).map(u => u.expanded_url || u.url),
        hashtags: (tweet.entities?.hashtags || []).map(h => h.tag),
        mentions: (tweet.entities?.mentions || []).map(m => m.username),
        lang: tweet.lang || 'und',
        conversationId: tweet.conversation_id || null,
        isReply: !!tweet.in_reply_to_user_id,
      });
    });

    return {
      meta: {
        exportDate: new Date().toISOString(),
        source: 'twitter_api_v2',
        totalBookmarks: bookmarks.length,
        version: '1.0',
      },
      bookmarks,
    };
  },

  /**
   * Normalize raw GraphQL response (same parsing as extractor)
   */
  _normalizeGraphQL(data) {
    const timeline = data.data?.bookmark_timeline_v2?.timeline
      || data.data?.bookmark_timeline?.timeline;

    if (!timeline) throw new Error('Invalid GraphQL bookmark response');

    const bookmarks = [];
    const instructions = timeline.instructions || [];

    for (const instruction of instructions) {
      const entries = instruction.entries || [];
      for (const entry of entries) {
        if (!entry.entryId?.startsWith('tweet-')) continue;

        const tweetResult = entry.content?.itemContent?.tweet_results?.result;
        if (!tweetResult) continue;

        const tweet = tweetResult.__typename === 'TweetWithVisibilityResults'
          ? tweetResult.tweet : tweetResult;
        if (!tweet?.legacy) continue;

        const legacy = tweet.legacy;
        const userLegacy = tweet.core?.user_results?.result?.legacy || {};

        bookmarks.push(this._ensureSchema({
          id: tweet.rest_id || legacy.id_str,
          text: legacy.full_text || '',
          createdAt: legacy.created_at || null,
          author: {
            id: legacy.user_id_str || '',
            name: userLegacy.name || '',
            username: userLegacy.screen_name || '',
            profileImageUrl: userLegacy.profile_image_url_https || '',
            verified: userLegacy.verified || false,
            followerCount: userLegacy.followers_count || 0,
          },
          metrics: {
            likes: legacy.favorite_count || 0,
            retweets: legacy.retweet_count || 0,
            replies: legacy.reply_count || 0,
            bookmarks: legacy.bookmark_count || 0,
            views: parseInt(tweet.views?.count) || 0,
          },
          hashtags: (legacy.entities?.hashtags || []).map(h => h.text),
          mentions: (legacy.entities?.user_mentions || []).map(m => m.screen_name),
          urls: (legacy.entities?.urls || []).map(u => u.expanded_url || u.url),
          lang: legacy.lang || 'und',
        }));
      }
    }

    return {
      meta: {
        exportDate: new Date().toISOString(),
        source: 'graphql_raw',
        totalBookmarks: bookmarks.length,
        version: '1.0',
      },
      bookmarks,
    };
  },

  /**
   * Normalize a generic array of tweet objects
   */
  _normalizeGenericArray(data) {
    const bookmarks = data.map(item => this._ensureSchema({
      id: item.id || item.id_str || item.tweet_id || '',
      text: item.text || item.full_text || item.content || '',
      createdAt: item.createdAt || item.created_at || item.date || null,
      author: {
        id: item.author?.id || item.user?.id || item.author_id || '',
        name: item.author?.name || item.user?.name || '',
        username: item.author?.username || item.user?.screen_name || item.username || '',
        profileImageUrl: item.author?.profileImageUrl || item.user?.profile_image_url_https || '',
        verified: item.author?.verified || item.user?.verified || false,
        followerCount: item.author?.followerCount || item.user?.followers_count || 0,
      },
      metrics: {
        likes: item.metrics?.likes || item.favorite_count || item.likes || 0,
        retweets: item.metrics?.retweets || item.retweet_count || item.retweets || 0,
        replies: item.metrics?.replies || item.reply_count || item.replies || 0,
        bookmarks: item.metrics?.bookmarks || item.bookmark_count || 0,
        views: item.metrics?.views || item.views || 0,
      },
      hashtags: item.hashtags || [],
      mentions: item.mentions || [],
      urls: item.urls || [],
      lang: item.lang || 'und',
    }));

    return {
      meta: {
        exportDate: new Date().toISOString(),
        source: 'generic_import',
        totalBookmarks: bookmarks.length,
        version: '1.0',
      },
      bookmarks,
    };
  },

  /**
   * Ensure bookmark matches expected schema with all fields
   */
  _ensureSchema(b) {
    return {
      id: b.id || '',
      text: b.text || '',
      createdAt: b.createdAt || null,
      bookmarkedAt: b.bookmarkedAt || null,
      author: {
        id: b.author?.id || '',
        name: b.author?.name || '',
        username: b.author?.username || '',
        profileImageUrl: b.author?.profileImageUrl || '',
        verified: b.author?.verified || false,
        followerCount: b.author?.followerCount || 0,
        followingCount: b.author?.followingCount || 0,
      },
      metrics: {
        likes: b.metrics?.likes || 0,
        retweets: b.metrics?.retweets || 0,
        replies: b.metrics?.replies || 0,
        bookmarks: b.metrics?.bookmarks || 0,
        views: b.metrics?.views || 0,
        quotes: b.metrics?.quotes || 0,
      },
      media: b.media || [],
      urls: b.urls || [],
      hashtags: b.hashtags || [],
      mentions: b.mentions || [],
      lang: b.lang || 'und',
      conversationId: b.conversationId || null,
      isReply: b.isReply || false,
      isQuote: b.isQuote || false,
      quotedTweetId: b.quotedTweetId || null,
      source: b.source || '',
    };
  },

  /**
   * Validate imported data
   */
  validate(dataset) {
    const errors = [];
    if (!dataset.bookmarks || !Array.isArray(dataset.bookmarks)) {
      errors.push('Missing bookmarks array');
    }
    if (dataset.bookmarks?.length === 0) {
      errors.push('No bookmarks found in data');
    }
    // Check a sample bookmark
    if (dataset.bookmarks?.[0]) {
      const sample = dataset.bookmarks[0];
      if (!sample.id) errors.push('Bookmarks missing ID field');
      if (!sample.text) errors.push('Bookmarks missing text field');
    }
    return { valid: errors.length === 0, errors };
  },
};
