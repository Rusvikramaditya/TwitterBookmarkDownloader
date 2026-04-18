/**
 * BookmarkVault Extension - Content Script
 * Runs on x.com/twitter.com. Injects a main-world network interceptor,
 * captures bookmark timeline responses, scrolls through the page, and
 * exports a normalized JSON file.
 */

(function () {
  'use strict';

  var AUTO_START_KEY = '__bookmarkvault_pending_extraction__';
  var AUTO_START_MAX_AGE_MS = 2 * 60 * 1000;

  var running = false;
  var cancelled = false;
  var allBookmarks = [];
  var seenIds = new Set();
  var apiCallsSeen = 0;
  var filterOptions = {};
  var queuedIntercepts = [];
  var queuedApiCalls = 0;
  var bridgeAttached = false;

  chrome.runtime.onMessage.addListener(function (msg) {
    if (!msg || !msg.type) return;

    if (msg.type === 'BV_START') {
      if (running) {
        sendProgress('Already running...', 0, allBookmarks.length);
        return;
      }

      filterOptions = msg.options || {};

      if (!location.pathname.includes('/bookmarks')) {
        sendError('Navigate to x.com/i/bookmarks first.');
        return;
      }

      prepareFreshCapture();
    } else if (msg.type === 'BV_STOP') {
      cancelled = true;
      clearPendingExtraction();
      if (running) {
        sendStatus('Stopping extraction and saving the captured bookmarks...', 'info');
        updateOverlay('Stopping extraction and saving...', allBookmarks.length);
      }
    }
  });

  function sendProgress(status, percent, count) {
    try {
      chrome.runtime.sendMessage({
        type: 'BV_PROGRESS',
        status: status,
        percent: percent,
        count: count
      });
    } catch (e) { /* popup closed */ }
  }

  function sendDone(count, partial) {
    try {
      chrome.runtime.sendMessage({ type: 'BV_DONE', count: count, partial: !!partial });
    } catch (e) { /* popup closed */ }
  }

  function sendError(message) {
    try {
      chrome.runtime.sendMessage({ type: 'BV_ERROR', message: message });
    } catch (e) { /* popup closed */ }
  }

  function sendStatus(message, level) {
    try {
      chrome.runtime.sendMessage({ type: 'BV_STATUS', message: message, level: level || 'info' });
    } catch (e) { /* popup closed */ }
  }

  function buildDateLabel() {
    if (!filterOptions.dateFrom && !filterOptions.dateTo) return '';
    return '_' + (filterOptions.dateFrom || 'start') + '_to_' + (filterOptions.dateTo || 'now');
  }

  function buildOutput(partial) {
    return {
      meta: {
        exportDate: new Date().toISOString(),
        source: 'bookmarkvault_extension_v1.3',
        totalBookmarks: allBookmarks.length,
        version: '1.3',
        partialExport: !!partial,
        filters: {
          dateFrom: filterOptions.dateFrom || null,
          dateTo: filterOptions.dateTo || null
        }
      },
      bookmarks: allBookmarks
    };
  }

  async function downloadOutput(output, partial) {
    var blob = new Blob([JSON.stringify(output, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var anchor = document.createElement('a');

    anchor.href = url;
    anchor.download = 'x-bookmarks-' + new Date().toISOString().slice(0, 10) +
      buildDateLabel() + (partial ? '-partial' : '') + '.json';
    document.body.appendChild(anchor);
    anchor.click();

    setTimeout(function () {
      if (anchor.parentNode) anchor.parentNode.removeChild(anchor);
      URL.revokeObjectURL(url);
    }, 500);

    try {
      await navigator.clipboard.writeText(JSON.stringify(output));
    } catch (e) { /* ignore */ }
  }

  async function finalizeExtraction(partial) {
    if (allBookmarks.length === 0) {
      cleanup();
      updateOverlay(partial ? 'Stopped before any bookmarks were captured' : 'No bookmarks found', 0);
      setTimeout(removeOverlay, 3000);
      sendError(partial
        ? 'Extraction stopped before any bookmarks were captured.'
        : 'No bookmarks found. Try refreshing and running again.');
      return;
    }

    var output = buildOutput(partial);
    await downloadOutput(output, partial);
    sendDone(allBookmarks.length, partial);

    if (partial) {
      updateOverlay('Stopped. Saved ' + allBookmarks.length + ' bookmarks.', allBookmarks.length, true);
    } else {
      updateOverlay('Done! ' + allBookmarks.length + ' bookmarks exported.', allBookmarks.length, true);
    }

    cleanup();
    setTimeout(removeOverlay, 8000);
  }

  function decodeHtmlEntities(text) {
    return String(text || '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'");
  }

  function isNumericId(value) {
    return typeof value === 'string' && /^[0-9]+$/.test(value);
  }

  function normalizeUserResult(userResult) {
    var ur = userResult;
    if (!ur || typeof ur !== 'object') return {};

    if (ur.result && typeof ur.result === 'object' && ur.result !== ur) {
      ur = ur.result;
    }

    if (ur.__typename === 'UserWithAuthorResult' && ur.user && ur.user.result) {
      ur = ur.user.result;
    } else if (ur.__typename === 'UserWithAuthorResult' && ur.user) {
      ur = ur.user;
    } else if (ur.__typename === 'UserWithAuthorResult' && ur.user_results && ur.user_results.result) {
      ur = ur.user_results.result;
    }

    return ur || {};
  }

  function readPath(obj, path) {
    var current = obj;
    for (var i = 0; i < path.length; i++) {
      if (!current || typeof current !== 'object') return null;
      current = current[path[i]];
    }
    return current;
  }

  function firstNonEmptyString(values) {
    for (var i = 0; i < values.length; i++) {
      if (typeof values[i] === 'string' && values[i].trim()) {
        return decodeHtmlEntities(values[i].trim());
      }
    }
    return '';
  }

  function articleBlocksText(article) {
    var blocks = (article && article.content_state && article.content_state.blocks) || [];
    var texts = [];

    for (var i = 0; i < blocks.length && texts.length < 8; i++) {
      var blockText = String((blocks[i] && blocks[i].text) || '').trim();
      if (blockText) texts.push(blockText);
    }

    return texts.join('\n\n');
  }

  function extractTweetText(tweet) {
    var noteText = tweet &&
      tweet.note_tweet &&
      tweet.note_tweet.note_tweet_results &&
      tweet.note_tweet.note_tweet_results.result &&
      tweet.note_tweet.note_tweet_results.result.text;

    if (noteText) return decodeHtmlEntities(noteText);

    var article = tweet &&
      tweet.article &&
      tweet.article.article_results &&
      tweet.article.article_results.result;

    if (article) {
      var parts = [];
      if (article.title) parts.push(article.title);
      if (article.content) parts.push(article.content);

      if (!parts.length) {
        var blocksText = articleBlocksText(article);
        if (blocksText) parts.push(blocksText);
      }

      if (parts.length) return decodeHtmlEntities(parts.join('\n\n'));
    }

    var legacy = tweet && tweet.legacy ? tweet.legacy : {};
    return decodeHtmlEntities(legacy.full_text || legacy.text || '');
  }

  function bestVideoUrl(variants) {
    if (!Array.isArray(variants) || !variants.length) return null;

    var mp4s = variants
      .filter(function (variant) {
        return variant && variant.content_type === 'video/mp4' && variant.url;
      })
      .sort(function (a, b) {
        return (b.bitrate || 0) - (a.bitrate || 0);
      });

    return mp4s.length ? mp4s[0].url : null;
  }

  function extractMediaList(tweet) {
    var legacy = tweet && tweet.legacy ? tweet.legacy : {};
    var mediaEntities = (legacy.extended_entities && legacy.extended_entities.media) ||
      (legacy.entities && legacy.entities.media) || [];
    var mediaList = [];

    for (var i = 0; i < mediaEntities.length; i++) {
      var media = mediaEntities[i];
      var videoUrl = bestVideoUrl(media && media.video_info ? media.video_info.variants : []);

      mediaList.push({
        type: (media && media.type === 'animated_gif') ? 'gif' : ((media && media.type) || 'photo'),
        url: (media && (media.media_url_https || media.url)) || '',
        expandedUrl: (media && media.expanded_url) || '',
        videoUrl: videoUrl
      });
    }

    if (!mediaList.length) {
      var article = tweet &&
        tweet.article &&
        tweet.article.article_results &&
        tweet.article.article_results.result;

      var articleCoverUrl = article &&
        ((article.cover_media &&
          article.cover_media.media_info &&
          article.cover_media.media_info.original_img_url) ||
          (article.preview_image && article.preview_image.url));

      if (articleCoverUrl) {
        mediaList.push({
          type: 'photo',
          url: articleCoverUrl,
          expandedUrl: '',
          videoUrl: null
        });
      }
    }

    return mediaList;
  }

  function unwrapTweet(tweet) {
    if (!tweet) return null;

    if (tweet.__typename === 'TweetWithVisibilityResults' ||
      tweet.__typename === 'TweetWithVisibilityResult') {
      return tweet.tweet || tweet;
    }

    return tweet;
  }

  function isTweetObj(obj) {
    var tweet = unwrapTweet(obj);
    var legacy = tweet && tweet.legacy ? tweet.legacy : null;
    var id = tweet ? (tweet.rest_id || (legacy && legacy.id_str)) : null;

    return !!(
      tweet &&
      typeof tweet === 'object' &&
      isNumericId(id) &&
      legacy &&
      typeof legacy.created_at === 'string' &&
      legacy.created_at
    );
  }

  function parseTweetObject(tweet) {
    var t = unwrapTweet(tweet);
    if (!isTweetObj(t)) return;

    var legacy = t.legacy || {};
    var id = t.rest_id || legacy.id_str;
    if (!isNumericId(id) || seenIds.has(id)) return;

    if (legacy.created_at) {
      var tweetDate = new Date(legacy.created_at);

      if (filterOptions.dateFrom) {
        var fromDate = new Date(filterOptions.dateFrom);
        fromDate.setHours(0, 0, 0, 0);
        if (tweetDate < fromDate) return;
      }

      if (filterOptions.dateTo) {
        var toDate = new Date(filterOptions.dateTo);
        toDate.setHours(23, 59, 59, 999);
        if (tweetDate > toDate) return;
      }
    }

    var userResult = normalizeUserResult(
      t.core && t.core.user_results ? t.core.user_results.result : null
    );
    var userLegacy = userResult && userResult.legacy ? userResult.legacy : {};
    var authorName = firstNonEmptyString([
      readPath(userResult, ['core', 'name']),
      readPath(userResult, ['core', 'user_info', 'name']),
      userLegacy.name,
      readPath(userResult, ['legacy', 'name']),
      userResult.name,
      readPath(userResult, ['profile', 'name'])
    ]);
    var authorUsername = firstNonEmptyString([
      readPath(userResult, ['core', 'screen_name']),
      readPath(userResult, ['core', 'user_info', 'screen_name']),
      userLegacy.screen_name,
      readPath(userResult, ['legacy', 'screen_name']),
      userResult.screen_name,
      userResult.username,
      readPath(userResult, ['profile', 'screen_name'])
    ]);

    var urlsList = [];
    var urlEntities = (legacy.entities && legacy.entities.urls) || [];
    for (var i = 0; i < urlEntities.length; i++) {
      urlsList.push(urlEntities[i].expanded_url || urlEntities[i].url);
    }

    var hashtagsList = [];
    var hashtagEntities = (legacy.entities && legacy.entities.hashtags) || [];
    for (var j = 0; j < hashtagEntities.length; j++) {
      hashtagsList.push(hashtagEntities[j].text);
    }

    var mentionsList = [];
    var mentionEntities = (legacy.entities && legacy.entities.user_mentions) || [];
    for (var k = 0; k < mentionEntities.length; k++) {
      mentionsList.push(mentionEntities[k].screen_name);
    }

    seenIds.add(id);

    allBookmarks.push({
      id: id,
      text: extractTweetText(t),
      createdAt: legacy.created_at || null,
      author: {
        id: userResult.rest_id || userResult.id_str || userResult.id || legacy.user_id_str || '',
        name: authorName || 'Unknown',
        username: authorUsername || 'unknown',
        profileImageUrl: String(
          ((userResult.avatar && userResult.avatar.image_url) ||
            readPath(userResult, ['core', 'avatar', 'image_url']) ||
            userLegacy.profile_image_url_https ||
            readPath(userResult, ['legacy', 'profile_image_url_https']) ||
            '')
        ).replace('_normal', '_400x400'),
        verified: !!(userResult.is_blue_verified || userResult.verified || userLegacy.verified),
        followerCount: userLegacy.followers_count || readPath(userResult, ['legacy', 'followers_count']) || userResult.followers_count || 0,
        followingCount: userLegacy.friends_count || readPath(userResult, ['legacy', 'friends_count']) || userResult.friends_count || 0
      },
      metrics: {
        likes: legacy.favorite_count || 0,
        retweets: legacy.retweet_count || 0,
        replies: legacy.reply_count || 0,
        bookmarks: legacy.bookmark_count || 0,
        views: (t.views && t.views.count) ? parseInt(t.views.count, 10) : 0,
        quotes: legacy.quote_count || 0
      },
      media: extractMediaList(t),
      urls: urlsList,
      hashtags: hashtagsList,
      mentions: mentionsList,
      lang: legacy.lang || 'und',
      conversationId: legacy.conversation_id_str || null,
      isReply: !!legacy.in_reply_to_status_id_str,
      isQuote: !!legacy.is_quote_status,
      source: String(legacy.source || '').replace(/<[^>]*>/g, '')
    });
  }

  function deepFindTweets(obj, depth) {
    if (!obj || typeof obj !== 'object' || depth > 12) return;

    if (Array.isArray(obj)) {
      for (var i = 0; i < obj.length; i++) deepFindTweets(obj[i], depth + 1);
      return;
    }

    if (obj.tweet_results && obj.tweet_results.result) {
      parseTweetObject(obj.tweet_results.result);
    } else if (isTweetObj(obj)) {
      parseTweetObject(obj);
    }

    for (var key in obj) {
      if (!Object.prototype.hasOwnProperty.call(obj, key)) continue;
      if (key === 'quoted_status_result') continue;
      deepFindTweets(obj[key], depth + 1);
    }
  }

  function handleBridgeMessage(event) {
    if (event.source !== window || !event.data) return;

    if (event.data.type === 'BV_API_CALL') {
      queuedApiCalls++;
      if (running) apiCallsSeen++;
    } else if (event.data.type === 'BV_INTERCEPT') {
      if (running) {
        deepFindTweets(event.data.data, 0);
      } else {
        queuedIntercepts.push(event.data.data);
      }
    }
  }

  function setupInterception() {
    if (!bridgeAttached) {
      window.addEventListener('message', handleBridgeMessage);
      bridgeAttached = true;
    }

    if (document.getElementById('bv-inject')) return;

    var script = document.createElement('script');
    script.src = chrome.runtime.getURL('inject.js');
    script.id = 'bv-inject';
    script.async = false;
    script.onload = function () { this.remove(); };
    (document.documentElement || document.head).appendChild(script);
  }

  function clearPendingExtraction() {
    try {
      sessionStorage.removeItem(AUTO_START_KEY);
    } catch (e) { /* ignore */ }
  }

  function persistPendingExtraction(options) {
    try {
      sessionStorage.setItem(AUTO_START_KEY, JSON.stringify({
        options: options || {},
        createdAt: Date.now()
      }));
    } catch (e) { /* ignore */ }
  }

  function readPendingExtraction() {
    try {
      var raw = sessionStorage.getItem(AUTO_START_KEY);
      if (!raw) return null;

      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.createdAt || (Date.now() - parsed.createdAt) > AUTO_START_MAX_AGE_MS) {
        clearPendingExtraction();
        return null;
      }

      return parsed;
    } catch (e) {
      clearPendingExtraction();
      return null;
    }
  }

  function whenDocumentReady(callback) {
    if (document.readyState === 'interactive' || document.readyState === 'complete') {
      setTimeout(callback, 0);
      return;
    }

    document.addEventListener('DOMContentLoaded', callback, { once: true });
  }

  function maybeResumePendingExtraction() {
    var pending = readPendingExtraction();
    if (!pending) return;

    filterOptions = pending.options || {};

    whenDocumentReady(function () {
      clearPendingExtraction();
      startExtraction(true);
    });
  }

  function cleanup() {
    running = false;
  }

  function prepareFreshCapture() {
    persistPendingExtraction(filterOptions);
    sendStatus('Reloading bookmarks page so already-loaded items are captured too...', 'info');
    sendProgress('Reloading page to capture already-loaded bookmarks...', 1, 0);
    location.reload();
  }

  async function startExtraction(skipReload) {
    if (!skipReload) {
      prepareFreshCapture();
      return;
    }

    running = true;
    cancelled = false;
    allBookmarks = [];
    seenIds = new Set();
    apiCallsSeen = queuedApiCalls;
    queuedApiCalls = 0;

    var initialPayloads = queuedIntercepts.slice();
    queuedIntercepts = [];

    if (!location.pathname.includes('/bookmarks')) {
      sendError('Navigate to x.com/i/bookmarks first.');
      running = false;
      return;
    }

    var ct0 = document.cookie.match(/ct0=([^;]+)/);
    if (!ct0) {
      sendError('Not logged in. Log in to X first.');
      running = false;
      return;
    }

    sendProgress('Processing bookmarks already loaded on the page...', 5, 0);
    setupInterception();
    showOverlay();

    for (var i = 0; i < initialPayloads.length; i++) {
      deepFindTweets(initialPayloads[i], 0);
    }

    updateOverlay('Processing already loaded bookmarks...', allBookmarks.length);
    await sleep(1200);

    sendProgress('Scrolling through bookmarks...', 8, allBookmarks.length);
    updateOverlay('Scrolling through bookmarks...', allBookmarks.length);

    window.scrollTo(0, 0);
    await sleep(1200);

    var lastScrollHeight = 0;
    var staleCount = 0;
    var MAX_STALE = 5;
    var SCROLL_DELAY = 1500;
    var scrollCount = 0;

    while (!cancelled) {
      window.scrollTo(0, document.body.scrollHeight || document.documentElement.scrollHeight);
      scrollCount++;
      await sleep(SCROLL_DELAY);

      if (cancelled) break;

      var currentHeight = document.body.scrollHeight || document.documentElement.scrollHeight;
      if (currentHeight <= lastScrollHeight) {
        staleCount++;
        sendProgress(
          'Checking for more... (' + staleCount + '/' + MAX_STALE + ')',
          Math.min(90, 8 + scrollCount * 3),
          allBookmarks.length
        );
        updateOverlay('Checking for more... (' + staleCount + '/' + MAX_STALE + ')', allBookmarks.length);

        if (staleCount >= MAX_STALE) {
          sendProgress('Final check...', 95, allBookmarks.length);
          updateOverlay('Final check...', allBookmarks.length);
          await sleep(2500);

          var finalHeight = document.body.scrollHeight || document.documentElement.scrollHeight;
          if (finalHeight <= currentHeight) break;
          staleCount = 0;
        }
      } else {
        staleCount = 0;
      }

      lastScrollHeight = currentHeight;

      if (scrollCount > 5 && apiCallsSeen === 0 && staleCount === 0) {
        window.scrollTo(0, 0);
        await sleep(500);
      }

      var pct = Math.min(90, 8 + scrollCount * 3);
      sendProgress('Scrolling... (' + allBookmarks.length + ' captured)', pct, allBookmarks.length);
      updateOverlay('Scrolling... (' + allBookmarks.length + ' captured)', allBookmarks.length);
    }

    if (cancelled) {
      sendProgress('Saving partial export...', 95, allBookmarks.length);
      await finalizeExtraction(true);
      return;
    }

    sendProgress('Processing...', 95, allBookmarks.length);
    await finalizeExtraction(false);
  }

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function showOverlay() {
    removeOverlay();
    var div = document.createElement('div');
    div.id = 'bv-ext-overlay';
    div.innerHTML = '<div style="position:fixed;top:16px;right:16px;z-index:999999;background:rgba(10,14,26,0.95);backdrop-filter:blur(16px);border:1px solid rgba(59,130,246,0.3);border-radius:14px;padding:16px 20px;min-width:280px;color:#e2e8f0;font-family:-apple-system,BlinkMacSystemFont,sans-serif;box-shadow:0 8px 32px rgba(0,0,0,0.5);font-size:13px;">' +
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">' +
      '<span style="font-size:18px;">BV</span>' +
      '<span style="font-weight:700;color:#3b82f6;">BookmarkVault</span>' +
      '</div>' +
      '<div id="bv-overlay-status" style="color:#94a3b8;margin-bottom:6px;">Starting...</div>' +
      '<div style="background:rgba(255,255,255,0.1);border-radius:6px;height:4px;overflow:hidden;">' +
      '<div id="bv-overlay-progress" style="height:100%;width:0%;background:linear-gradient(90deg,#3b82f6,#06b6d4);border-radius:6px;transition:width 0.3s;"></div>' +
      '</div>' +
      '<div id="bv-overlay-count" style="font-size:12px;color:#64748b;margin-top:6px;">0 bookmarks</div>' +
      '</div>';
    document.body.appendChild(div);
  }

  function updateOverlay(status, count, done) {
    var statusEl = document.getElementById('bv-overlay-status');
    var countEl = document.getElementById('bv-overlay-count');
    var progressEl = document.getElementById('bv-overlay-progress');

    if (statusEl) statusEl.textContent = status;
    if (countEl) countEl.textContent = count + ' bookmarks' + (done ? ' saved to file' : ' captured');
    if (countEl && done) countEl.style.color = '#34d399';
    if (progressEl && done) progressEl.style.width = '100%';
  }

  function removeOverlay() {
    var el = document.getElementById('bv-ext-overlay');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  setupInterception();
  maybeResumePendingExtraction();
})();
