/**
 * Twitter/X Bookmarks Extractor Script v3.1
 * 
 * APPROACH: Fetch + XHR Interception + Auto-Scroll + Deep Traversal
 * Instead of guessing queryIds or exact JSON paths, we recursively 
 * traverse all API responses looking for Tweet objects.
 */

const ExtractorScript = {
  getScript() {
    return `
(function() {
  'use strict';

  if (window.__BM_EXTRACTOR_RUNNING) {
    alert('Extractor already running!');
    return;
  }
  window.__BM_EXTRACTOR_RUNNING = true;

  var overlay = document.createElement('div');
  overlay.id = 'bm-extractor-overlay';
  overlay.innerHTML = '<div style="position:fixed;top:20px;right:20px;z-index:999999;background:rgba(10,14,26,0.95);backdrop-filter:blur(16px);border:1px solid rgba(59,130,246,0.3);border-radius:16px;padding:24px;min-width:340px;color:#e2e8f0;font-family:-apple-system,BlinkMacSystemFont,sans-serif;box-shadow:0 8px 32px rgba(0,0,0,0.5);"><div style="display:flex;align-items:center;gap:10px;margin-bottom:16px;"><span style="font-size:24px;">🏛️</span><span style="font-size:16px;font-weight:700;color:#3b82f6;">BookmarkVault Extractor</span><button id="bm-cancel" style="margin-left:auto;background:none;border:none;color:#64748b;font-size:18px;cursor:pointer;" title="Cancel">✕</button></div><div id="bm-status" style="font-size:14px;color:#94a3b8;margin-bottom:12px;">Preparing...</div><div style="background:rgba(255,255,255,0.1);border-radius:8px;height:6px;overflow:hidden;margin-bottom:8px;"><div id="bm-progress" style="height:100%;width:0%;background:linear-gradient(90deg,#3b82f6,#06b6d4);border-radius:8px;transition:width 0.3s;"></div></div><div id="bm-count" style="font-size:13px;color:#64748b;">0 bookmarks captured</div><div id="bm-error" style="display:none;margin-top:12px;padding:10px;background:rgba(239,68,68,0.15);border:1px solid rgba(239,68,68,0.3);border-radius:8px;color:#fca5a5;font-size:13px;"></div><div id="bm-actions" style="display:none;margin-top:16px;display:flex;gap:8px;"></div></div>';
  document.body.appendChild(overlay);

  var setStatus = function(msg) { var el = document.getElementById('bm-status'); if(el) el.textContent = msg; };
  var setCount = function(n) { var el = document.getElementById('bm-count'); if(el) el.textContent = n + ' bookmarks captured'; };
  var setProgress = function(pct) { var el = document.getElementById('bm-progress'); if(el) el.style.width = Math.min(pct, 100) + '%'; };
  var showError = function(msg) { var e = document.getElementById('bm-error'); if(e){ e.style.display = 'block'; e.textContent = msg; } };

  var cancelled = false;
  var origFetch = window.fetch;
  var origOpen = XMLHttpRequest.prototype.open;
  var origSend = XMLHttpRequest.prototype.send;
  var xhrUrls = new WeakMap();

  document.getElementById('bm-cancel').onclick = function() { cancelled = true; cleanup(); };

  function cleanup() {
    window.fetch = origFetch;
    XMLHttpRequest.prototype.open = origOpen;
    XMLHttpRequest.prototype.send = origSend;
    window.__BM_EXTRACTOR_RUNNING = false;
    if(overlay.parentNode) overlay.parentNode.removeChild(overlay);
  }

  if (!location.href.includes('x.com') && !location.href.includes('twitter.com')) {
    showError('Not on X/Twitter. Go to x.com/i/bookmarks first.');
    setTimeout(cleanup, 5000);
    return;
  }
  if (!location.pathname.includes('/bookmarks') && !location.pathname.includes('/likes')) {
    setStatus('Navigating to bookmarks...');
    location.href = 'https://x.com/i/bookmarks';
    return;
  }
  var ct0 = document.cookie.match(/ct0=([^;]+)/);
  if (!ct0) {
    showError('Not logged in. Log in to X first.');
    setTimeout(cleanup, 5000);
    return;
  }

  setStatus('Setting up capture...');

  var allBookmarks = [];
  var seenIds = new Set();
  var apiCallsSeen = 0;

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
      if (typeof values[i] === 'string' && values[i].trim()) return values[i].trim();
    }
    return '';
  }

  function parseTweetObject(t) {
    if (!t || !t.rest_id || seenIds.has(t.rest_id)) return;
    
    var legacy = t.legacy || {};
    var userLegacy = {};
    var userResult = {};
    if (t.core && t.core.user_results && t.core.user_results.result) {
      var ur = t.core.user_results.result;
      if (ur.result && typeof ur.result === 'object' && ur.result !== ur) ur = ur.result;
      if (ur.__typename === 'UserWithAuthorResult' && ur.user && ur.user.result) ur = ur.user.result;
      else if (ur.__typename === 'UserWithAuthorResult' && ur.user) ur = ur.user;
      
      userResult = ur;
      userLegacy = ur.legacy || {};
    }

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

    var id = t.rest_id || legacy.id_str;
    if (!id || seenIds.has(id)) return;
    seenIds.add(id);

    var mediaList = [];
    var mediaEntities = (legacy.extended_entities && legacy.extended_entities.media) || (legacy.entities && legacy.entities.media) || [];
    for (var i = 0; i < mediaEntities.length; i++) {
        var m = mediaEntities[i];
        var vUrl = null;
        if (m.video_info && m.video_info.variants) {
            var mp4s = m.video_info.variants.filter(function(v){ return v.content_type === 'video/mp4'; }).sort(function(a,b){ return (b.bitrate||0) - (a.bitrate||0); });
            if(mp4s.length) vUrl = mp4s[0].url;
        }
        mediaList.push({
            type: m.type || 'photo',
            url: m.media_url_https || m.url || '',
            expandedUrl: m.expanded_url || '',
            videoUrl: vUrl
        });
    }

    var urlsList = [];
    var urlEntities = legacy.entities && legacy.entities.urls || [];
    for(var j=0; j<urlEntities.length; j++) { urlsList.push(urlEntities[j].expanded_url || urlEntities[j].url); }

    var hashtagsList = [];
    var hashtagEntities = legacy.entities && legacy.entities.hashtags || [];
    for(var k=0; k<hashtagEntities.length; k++) { hashtagsList.push(hashtagEntities[k].text); }

    var mentionsList = [];
    var mentionEntities = legacy.entities && legacy.entities.user_mentions || [];
    for(var l=0; l<mentionEntities.length; l++) { mentionsList.push(mentionEntities[l].screen_name); }

    var b = {
      id: id,
      text: legacy.full_text || legacy.text || '',
      createdAt: legacy.created_at || null,
      author: {
        id: userResult.rest_id || userResult.id_str || userResult.id || legacy.user_id_str || '',
        name: authorName || 'Unknown',
        username: authorUsername || 'unknown',
        profileImageUrl: ((userResult.avatar && userResult.avatar.image_url) || readPath(userResult, ['core', 'avatar', 'image_url']) || userLegacy.profile_image_url_https || readPath(userResult, ['legacy', 'profile_image_url_https']) || '').replace('_normal', '_400x400'),
        verified: userResult.is_blue_verified || userResult.verified || userLegacy.verified || false,
        followerCount: userLegacy.followers_count || readPath(userResult, ['legacy', 'followers_count']) || userResult.followers_count || 0,
        followingCount: userLegacy.friends_count || readPath(userResult, ['legacy', 'friends_count']) || userResult.friends_count || 0
      },
      metrics: {
        likes: legacy.favorite_count || 0,
        retweets: legacy.retweet_count || 0,
        replies: legacy.reply_count || 0,
        bookmarks: legacy.bookmark_count || 0,
        views: t.views && t.views.count ? parseInt(t.views.count, 10) : 0,
        quotes: legacy.quote_count || 0
      },
      media: mediaList,
      urls: urlsList,
      hashtags: hashtagsList,
      mentions: mentionsList,
      lang: legacy.lang || 'und',
      conversationId: legacy.conversation_id_str || null,
      isReply: !!legacy.in_reply_to_status_id_str,
      isQuote: !!legacy.is_quote_status,
      source: (legacy.source || '').replace(/<[^>]*>/g, '')
    };

    allBookmarks.push(b);
    setCount(allBookmarks.length);
  }

  function isTweetObj(o) { return o && typeof o === 'object' && typeof o.rest_id === 'string' && o.rest_id.length > 5 && (o.legacy || o.core); }
  function unwrapTweet(t) {
    if (!t) return null;
    if (t.__typename === 'TweetWithVisibilityResults' || t.__typename === 'TweetWithVisibilityResult') return t.tweet || t;
    return t;
  }
  function deepFindTweets(obj, depth) {
    if (!obj || typeof obj !== 'object' || depth > 12) return;
    if (Array.isArray(obj)) { for(var i=0; i<obj.length; i++) deepFindTweets(obj[i], depth + 1); return; }
    if (obj.tweet_results && obj.tweet_results.result) { 
       var tw = unwrapTweet(obj.tweet_results.result); 
       if (tw) parseTweetObject(tw); 
    }
    else if (isTweetObj(obj)) { parseTweetObject(unwrapTweet(obj)); }
    for (var k in obj) { if (Object.prototype.hasOwnProperty.call(obj, k) && k !== 'quoted_status_result') deepFindTweets(obj[k], depth + 1); }
  }

  var isApiUrl = function(u) { return u.includes('/graphql/') || u.includes('/i/api/') || u.includes('/2/timeline'); };

  window.fetch = async function() {
    var args = Array.prototype.slice.call(arguments);
    var r = await origFetch.apply(this, args);
    try {
      var u = args[0] instanceof window.Request ? args[0].url : String(args[0]);
      if (isApiUrl(u)) {
        apiCallsSeen++;
        var ct = r.headers.get('content-type') || '';
        if (ct.includes('json')) {
          var clone = r.clone();
          var d = await clone.json();
          deepFindTweets(d, 0);
        }
      }
    } catch(e) { }
    return r;
  };

  XMLHttpRequest.prototype.open = function() {
    var args = Array.prototype.slice.call(arguments);
    xhrUrls.set(this, String(args[1] || ''));
    return origOpen.apply(this, args);
  };
  XMLHttpRequest.prototype.send = function() {
    var args = Array.prototype.slice.call(arguments);
    var xhr = this, u = xhrUrls.get(xhr) || '';
    if (isApiUrl(u)) {
      apiCallsSeen++;
      xhr.addEventListener('load', function() {
        try { deepFindTweets(JSON.parse(xhr.responseText), 0); } catch(ex) { }
      });
    }
    return origSend.apply(this, args);
  };

  setStatus('Scrolling through bookmarks...');
  setProgress(5);

  (async function runAutoScroll() {
    // FORCE FETCH: Click bookmarks nav link to trigger API call
    var bmLink = document.querySelector('a[href="/i/bookmarks"]');
    if (bmLink) bmLink.click();
    else window.scrollTo(0, 0);
    
    var sleep = function(ms) { return new Promise(function(r) { setTimeout(r, ms); }); };
    await sleep(1500);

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
        setStatus('Checking for more... (' + staleCount + '/' + MAX_STALE + ')');
        if (staleCount >= MAX_STALE) {
          setStatus('Final check...');
          await sleep(2500);
          var finalHeight = document.body.scrollHeight || document.documentElement.scrollHeight;
          if (finalHeight <= currentHeight) break;
          staleCount = 0;
        }
      } else {
        staleCount = 0;
      }
      lastScrollHeight = currentHeight;

      // Instead of throwing an error immediately, try to scroll up and down
      if (scrollCount > 5 && apiCallsSeen === 0 && staleCount === 0) {
         window.scrollTo(0, 0);
         await sleep(500);
      }
      setProgress(Math.min(90, 5 + scrollCount * 3));
      setStatus('Scrolling... (' + allBookmarks.length + ' captured)');
    }

    if (cancelled) return;

    setProgress(100);

    if (allBookmarks.length === 0) {
      showError('No bookmarks found. Try refreshing and running again.');
      cleanup();
      return;
    }

    var output = {
      meta: {
        exportDate: new Date().toISOString(),
        source: 'bookmarkvault_extractor_v3.1',
        totalBookmarks: allBookmarks.length,
        version: '3.1',
      },
      bookmarks: allBookmarks
    };

    var blob = new window.Blob([JSON.stringify(output, null, 2)], {type: 'application/json'});
    var url = window.URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'x-bookmarks-' + new Date().toISOString().slice(0,10) + '.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(function() { document.body.removeChild(a); window.URL.revokeObjectURL(url); }, 500);

    try { await navigator.clipboard.writeText(JSON.stringify(output)); } catch(e) {}

    setStatus('✅ Done! ' + allBookmarks.length + ' bookmarks exported.');
    var cEl = document.getElementById('bm-count');
    if(cEl) { cEl.textContent = allBookmarks.length + ' bookmarks saved to file'; cEl.style.color = '#34d399'; }

    var actionsEl = document.getElementById('bm-actions');
    if(actionsEl) {
      actionsEl.style.display = 'flex';
      actionsEl.innerHTML = '<button onclick="window.open(\\'http://127.0.0.1:8087\\',\\'_blank\\')" style="padding:8px 16px;background:#3b82f6;color:white;border:none;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;">Open BookmarkVault →</button><button id="bm-close-final" style="padding:8px 16px;background:rgba(255,255,255,0.08);color:#94a3b8;border:1px solid rgba(255,255,255,0.1);border-radius:8px;font-size:13px;cursor:pointer;">Close</button>';
      document.getElementById('bm-close-final').onclick = cleanup;
    }

    window.fetch = origFetch;
    XMLHttpRequest.prototype.open = origOpen;
    XMLHttpRequest.prototype.send = origSend;
    window.__BM_EXTRACTOR_RUNNING = false;
  })();
})();
    `.trim();
  },

  getBookmarklet() {
    const script = this.getScript();
    return 'javascript:' + encodeURIComponent(script);
  },

  getSmartBookmarklet(serverUrl) {
    const fallbackScript = this.getScript();
    return `javascript:void((async()=>{try{const r=await fetch('${serverUrl}/js/extractor-run.js');if(r.ok){const s=document.createElement('script');s.textContent=await r.text();document.head.appendChild(s);return;}}catch(e){}${
      encodeURIComponent(fallbackScript)
    }})())`;
  },
};
