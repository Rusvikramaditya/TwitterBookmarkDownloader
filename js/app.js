/**
 * Twitter Bookmarks Analyzer — Main App Controller
 * Manages views, state, event binding, and data flow.
 */

const App = {
  state: {
    currentView: 'import',
    dataset: null,
    analytics: null,
    searchQuery: '',
    filters: { sortBy: 'newest' },
    browsePageSize: 20,
    browsePage: 1,
    filteredBookmarks: [],
  },

  /**
   * Initialize the application
   */
  async init() {
    console.log('🏛️ BookmarkVault initializing...');

    // Generate bookmarklet + show script
    this.setupBookmarklet();
    this.renderScript();

    // Set up drag-and-drop file zone
    this.setupDropZone();

    // Check for stored data from previous session
    try {
      await Storage.init();
      const stored = await Storage.loadBookmarks();
      if (stored && stored.bookmarks && stored.bookmarks.length > 0) {
        this.state.dataset = stored;
        this.showToast(`✅ Loaded ${stored.bookmarks.length} bookmarks from previous session`);
        this.activateDashboard();
      }
    } catch (e) {
      console.warn('Storage init failed:', e);
    }

    // Nav click handlers
    document.querySelectorAll('[data-view]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!btn.disabled) {
          this.switchView(btn.dataset.view);
        }
      });
    });

    console.log('🏛️ BookmarkVault ready');
  },

  /**
   * Set up the draggable bookmarklet link
   */
  setupBookmarklet() {
    const link = document.getElementById('bookmarklet-link');
    if (!link) return;

    // Use the ExtractorScript's official generator
    link.href = ExtractorScript.getBookmarklet();

    // Prevent execution when clicked on OUR page
    link.addEventListener('click', (e) => {
      e.preventDefault();
      this.showToast("⬆️ Drag this button to your bookmarks bar — don't click it here!");
    });
  },

  async copyBookmarklet() {
    const code = ExtractorScript.getBookmarklet();
    const success = await Utils.copyToClipboard(code);
    if (success) {
      this.showToast('✅ Bookmarklet code copied to clipboard!');
    }
  },

  /**
   * Render the extraction script in the advanced/console section
   */
  renderScript() {
    const el = document.getElementById('script-content');
    if (el) {
      el.textContent = ExtractorScript.getScript();
    }
  },

  /**
   * Copy extraction script to clipboard
   */
  async copyScript() {
    const script = ExtractorScript.getScript();
    const success = await Utils.copyToClipboard(script);
    if (success) {
      const btn = document.getElementById('btn-copy-script');
      btn.textContent = '✅ Copied!';
      this.showToast('Script copied to clipboard!');
      setTimeout(() => { btn.textContent = '📋 Copy Script'; }, 2000);
    }
  },

  /**
   * Set up drag-and-drop file zone
   */
  setupDropZone() {
    const zone = document.getElementById('drop-zone');
    const input = document.getElementById('file-input');
    if (!zone || !input) return;

    zone.addEventListener('click', () => input.click());

    zone.addEventListener('dragover', (e) => {
      e.preventDefault();
      zone.classList.add('drag-over');
    });

    zone.addEventListener('dragleave', () => {
      zone.classList.remove('drag-over');
    });

    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.classList.remove('drag-over');
      const file = e.dataTransfer?.files?.[0];
      if (file) this.handleFile(file);
    });

    input.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) this.handleFile(file);
    });
  },

  /**
   * Handle uploaded file
   */
  async handleFile(file) {
    if (!file.name.endsWith('.json')) {
      this.showStatus('Only .json files accepted', 'error');
      return;
    }

    this.showStatus('Reading file...', 'info');

    try {
      const text = await file.text();
      this.processJSON(text);
    } catch (e) {
      this.showStatus('Error reading file: ' + e.message, 'error');
    }
  },

  /**
   * Import data from paste area or file
   */
  importData() {
    const textarea = document.getElementById('json-paste');
    const text = textarea?.value?.trim();
    if (!text) {
      this.showStatus('Paste your JSON data first, or upload a file above.', 'error');
      return;
    }
    this.processJSON(text);
  },

  /**
   * Process raw JSON into normalized dataset
   */
  async processJSON(text) {
    this.showStatus('Parsing and normalizing data...', 'info');

    try {
      const normalized = Ingestion.normalize(text);
      const validation = Ingestion.validate(normalized);

      if (!validation.valid) {
        this.showStatus('Validation errors: ' + validation.errors.join(', '), 'error');
        return;
      }

      this.state.dataset = normalized;

      // Persist
      try {
        await Storage.saveBookmarks(normalized);
      } catch (e) {
        console.warn('Failed to persist:', e);
      }

      this.showStatus(
        `✅ Successfully imported ${normalized.bookmarks.length} bookmarks! Switching to dashboard...`,
        'success'
      );

      // Switch to dashboard after short delay
      setTimeout(() => this.activateDashboard(), 800);

    } catch (e) {
      console.error('Import error:', e);
      this.showStatus('Import failed: ' + e.message, 'error');
    }
  },

  /**
   * Load demo data
   */
  async loadDemo() {
    this.showStatus('Loading demo data...', 'info');
    
    // Generate synthetic demo data
    const demoBookmarks = this.generateDemoData();
    const dataset = {
      meta: {
        exportDate: new Date().toISOString(),
        source: 'demo_data',
        totalBookmarks: demoBookmarks.length,
        version: '1.0',
      },
      bookmarks: demoBookmarks,
    };

    this.state.dataset = dataset;
    this.showStatus(`✅ Loaded ${demoBookmarks.length} demo bookmarks!`, 'success');
    setTimeout(() => this.activateDashboard(), 500);
  },

  /**
   * Generate synthetic demo bookmarks
   */
  generateDemoData() {
    const authors = [
      { name: 'Dan Abramov', username: 'dan_abramov', followerCount: 280000, verified: true },
      { name: 'Guillermo Rauch', username: 'raaboronch', followerCount: 195000, verified: true },
      { name: 'Cassidy Williams', username: 'cassidoo', followerCount: 320000, verified: true },
      { name: 'Kent C. Dodds', username: 'kentcdodds', followerCount: 250000, verified: true },
      { name: 'Sarah Drasner', username: 'sarah_edo', followerCount: 180000, verified: true },
      { name: 'Wes Bos', username: 'wesbos', followerCount: 350000, verified: true },
      { name: 'ThePrimeagen', username: 'ThePrimeagen', followerCount: 420000, verified: true },
      { name: 'TechBot42', username: 'techbot42', followerCount: 2500, verified: false },
      { name: 'IndieHacker Sara', username: 'indieSara', followerCount: 8200, verified: false },
      { name: 'ML Engineer Raj', username: 'rajml', followerCount: 15000, verified: false },
      { name: 'DevOps Kim', username: 'devopsKim', followerCount: 4500, verified: false },
      { name: 'Rust Enthusiast', username: 'rustLover99', followerCount: 1200, verified: false },
    ];

    const tweetTexts = [
      'Just shipped a new feature using React Server Components. The performance improvement is insane — 60% faster TTFB. Here\'s what I learned: 🧵',
      'Hot take: TypeScript strict mode should be the default. The amount of bugs I\'ve caught before they hit production is staggering.',
      'TIL you can use CSS container queries to create truly responsive components that don\'t depend on viewport size. Game changer for design systems.',
      'Built a RAG pipeline this weekend using LangChain + Pinecone. Here are 5 gotchas nobody tells you about vector embeddings...',
      'The best code review advice I\'ve ever received: "Read the PR description, not just the diff." Context is everything.',
      'PostgreSQL just keeps getting better. The new jsonb_path_query function eliminated the need for a separate NoSQL database in our stack.',
      'Anyone else feel like the JavaScript ecosystem moves too fast? We just migrated to the latest bundler and... there\'s already a new one.',
      'Deployed our ML model to production using ONNX Runtime. Inference time went from 200ms to 15ms. If you\'re not using ONNX, you\'re leaving performance on the table.',
      'Unpopular opinion: Monorepos are amazing when done right. We moved 15 services into a single repo and CI/CD became so much simpler.',
      'Just discovered htmx and it\'s honestly amazing for CRUD apps. Not everything needs a SPA framework. Sometimes hypermedia is the answer.',
      'New blog post: "Why We Moved from Microservices Back to a Modular Monolith" — turns out distributed systems are hard (who knew?) 😅',
      'The Rust borrow checker is like a strict but loving parent. It\'s annoying at first, but you end up writing much better code.',
      'Tailwind CSS v4 is looking incredible. Zero config, Lightning CSS integration, and the new @theme directive is 👌',
      'If you\'re not using OpenTelemetry for observability in 2026, what are you doing? The ecosystem has matured so much.',
      'Advice for junior devs: Don\'t just learn the framework. Learn HTTP, DNS, TCP, and how the internet actually works. It\'ll serve you forever.',
      'Just released my side project — a privacy-first bookmark manager. 2000 users in the first week! The indie hacker journey continues. 🚀',
      'Docker multi-stage builds reduced our image size from 1.2GB to 89MB. Here\'s the Dockerfile pattern I use for every Node.js project.',
      'GraphQL subscriptions + WebSockets for real-time features is SO much cleaner than polling. Here\'s our architecture:',
      'Spent 3 hours debugging a CSS z-index issue. The answer was a new stacking context created by an opacity property. CSS is fun.',
      'AI pair programming has genuinely made me 30% more productive. But only because I already know what good code looks like. It amplifies skill.',
      'We\'re hiring! Looking for senior full-stack engineers who are passionate about developer tools. Remote-first, great benefits. DM me.',
      'The fastest way to learn a new programming language: rewrite a small project you\'ve already built. You\'ll learn the idioms fast.',
      'Benchmarked Bun vs Node.js for our API server. Bun: 45k req/s. Node: 28k req/s. But Node has better ecosystem maturity.',
      'OAuth 2.0 + PKCE is the gold standard for SPAs in 2026. If you\'re still using implicit flow, please stop. Security matters.',
      'My VS Code extension hit 100k downloads today! Started as a weekend project 2 years ago. Consistency beats intensity.',
      'Kubernetes is massive overkill for most startups. Start with a VPS + Docker Compose. Scale when you actually need to.',
      'New research paper on transformer architectures just dropped. The attention mechanism improvements are promising for on-device inference.',
      'Convention over configuration saves so much time. That\'s why Rails and Next.js are so productive — they make the right choice the easy choice.',
      'Pro tip: Use git bisect to find the exact commit that introduced a bug. It\'s binary search for your codebase and it\'s incredibly powerful.',
      'The state of WebAssembly in 2026 is wild. We\'re running Python, Rust, and C++ in the browser at near-native speed. The web platform won.',
      'Functional programming concepts (immutability, pure functions, composition) will make you a better programmer regardless of what language you use.',
      'Just learned about CSS scroll-driven animations. You can create parallax effects and scroll-linked transitions with zero JavaScript.',
      'Edge computing is the future. We moved our auth and API gateway to Cloudflare Workers and p99 latency dropped from 180ms to 12ms.',
      'Shoutout to the entire Deno team. Deno 3 with npm compatibility is the best developer experience I\'ve had in years.',
      'Started writing technical blog posts 3 years ago. Today it generates more leads than any other marketing channel we have.',
      'The biggest lie in software engineering: "We\'ll refactor this later." Spoiler: you won\'t. Write it right the first time.',
      'Event sourcing and CQRS changed how I think about application architecture. Not for every project, but incredibly powerful for the right ones.',
      'Quick thread on database indexing strategies that cut our query times by 90%. Partial indexes are criminally underused. 🧵',
      'Building in public update: $5K MRR! 🎉 Transparent about our stack: Next.js, Supabase, Stripe, deployed on Vercel. Total infra cost: $47/mo.',
      'If your CI pipeline takes more than 10 minutes, you have a problem. Here are 7 techniques we used to cut ours from 25min to 4min.',
    ];

    const hashtags = [
      ['webdev', 'javascript'], ['typescript', 'devtools'], ['css', 'frontend'],
      ['ai', 'machinelearning'], ['codereview'], ['postgresql', 'database'],
      ['javascript'], ['ml', 'ai', 'onnx'], ['monorepo', 'devops'],
      ['htmx', 'webdev'], ['microservices'], ['rust', 'programming'],
      ['tailwindcss', 'css'], ['observability'], ['careeradvice'],
      ['indiehacker', 'buildinpublic'], ['docker', 'devops'], ['graphql'],
      ['css'], ['ai', 'copilot'], ['hiring'],
      ['programming', 'learning'], ['nodejs', 'bun'], ['security', 'oauth'],
      ['vscode', 'devtools'], ['kubernetes', 'devops'], ['ai', 'research'],
      ['rails', 'nextjs'], ['git'], ['wasm', 'webassembly'],
      ['functionalprogramming'], ['css', 'animations'], ['edge', 'cloudflare'],
      ['deno', 'typescript'], ['blogging', 'marketing'], ['refactoring'],
      ['eventsourcing', 'architecture'], ['database', 'performance'],
      ['buildinpublic', 'saas'], ['cicd', 'devops'],
    ];

    const bookmarks = [];
    const now = Date.now();

    for (let i = 0; i < 40; i++) {
      const author = authors[i % authors.length];
      const daysAgo = Math.floor(Math.random() * 365) + 1;
      const date = new Date(now - daysAgo * 86400000);

      const likeFactor = author.verified ? 5 : 1;
      const likes = Math.floor(Math.random() * 2000 * likeFactor) + 10;

      bookmarks.push({
        id: (1800000000000000000n + BigInt(i)).toString(),
        text: tweetTexts[i],
        createdAt: date.toUTCString(),
        author: {
          id: (900000000 + i).toString(),
          name: author.name,
          username: author.username,
          profileImageUrl: '',
          verified: author.verified,
          followerCount: author.followerCount,
          followingCount: Math.floor(author.followerCount * 0.1),
        },
        metrics: {
          likes,
          retweets: Math.floor(likes * (0.1 + Math.random() * 0.4)),
          replies: Math.floor(likes * (0.05 + Math.random() * 0.2)),
          bookmarks: Math.floor(likes * (0.02 + Math.random() * 0.1)),
          views: likes * (20 + Math.floor(Math.random() * 80)),
          quotes: Math.floor(likes * (0.01 + Math.random() * 0.05)),
        },
        media: i % 4 === 0 ? [{ type: 'photo', url: '' }] : i % 7 === 0 ? [{ type: 'video', url: '' }] : [],
        urls: i % 3 === 0 ? ['https://blog.example.com/post-' + i] : [],
        hashtags: hashtags[i] || [],
        mentions: [],
        lang: i % 12 === 0 ? 'ja' : i % 15 === 0 ? 'es' : 'en',
        conversationId: null,
        isReply: i % 8 === 0,
        isQuote: i % 10 === 0,
      });
    }

    return bookmarks;
  },

  /**
   * Activate dashboard after data is loaded
   */
  activateDashboard() {
    // Enable nav buttons
    document.getElementById('nav-dashboard').disabled = false;
    document.getElementById('nav-analytics').disabled = false;

    // Compute analytics
    this.state.analytics = Analysis.computeAll(this.state.dataset);
    this.state.filteredBookmarks = [...this.state.dataset.bookmarks];

    // Switch to dashboard
    this.switchView('dashboard');
    
    // Update count display
    const countEl = document.getElementById('dashboard-count');
    if (countEl) countEl.textContent = `${Utils.formatNumber(this.state.dataset.bookmarks.length)} bookmarks loaded`;
  },

  /**
   * Switch between views
   */
  switchView(viewId) {
    this.state.currentView = viewId;

    // Update nav
    document.querySelectorAll('[data-view]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === viewId);
    });

    // Show/hide views
    document.querySelectorAll('.view').forEach(v => {
      v.classList.remove('active');
    });
    const target = document.getElementById('view-' + viewId);
    if (target) {
      target.classList.add('active');
      // Trigger animations
      setTimeout(() => target.style.opacity = '1', 10);
    }

    // Render the correct view content
    if (viewId === 'dashboard') {
      this.renderBrowse();
    } else if (viewId === 'analytics') {
      this.renderAnalytics();
    }

    window.scrollTo(0, 0);
  },

  /**
   * Render the analytics charts
   */
  renderAnalytics() {
    const a = this.state.analytics;
    if (!a) return;

    // Stat cards
    this.renderStatCards(a.overview);

    // Charts (delay to ensure DOM is ready)
    requestAnimationFrame(() => {
      Charts.renderTimeline('chart-timeline', a.timeline);
      Charts.renderHourDistribution('chart-hour', a.timeline);
      Charts.renderTopAuthors('chart-authors', a.authors);
      Charts.renderEngagementDist('chart-engagement', a.engagement);
      Charts.renderLanguages('chart-languages', a.languages);
      Charts.renderMediaTypes('chart-media', a.media);
      Charts.renderDayOfWeek('chart-dayofweek', a.timeline);

      if (a.content.topHashtags.length > 0) {
        Charts.renderHashtags('chart-hashtags', a.content);
      }
      if (a.content.topDomains.length > 0) {
        Charts.renderDomains('chart-domains', a.content);
      }

      // Word cloud
      if (a.content.topWords.length > 0) {
        WordCloud.render('wordcloud-canvas', a.content.topWords);
      }
    });

    // Top mentions list
    this.renderMentionsList(a.content.topMentions);

    // Top bookmarks
    this.renderBookmarkList('top-bookmarks-list', a.engagement.viralHits);

    // Hidden gems
    this.renderBookmarkList('hidden-gems-list', a.engagement.hiddenGems);
  },

  /**
   * Render stat cards
   */
  renderStatCards(overview) {
    const container = document.getElementById('stat-cards');
    if (!container) return;

    const dateRange = overview.dateRange.oldest && overview.dateRange.newest
      ? `${Utils.formatDate(overview.dateRange.oldest)} — ${Utils.formatDate(overview.dateRange.newest)}`
      : 'Unknown range';

    container.innerHTML = `
      <div class="stat-card fade-in-up">
        <div class="stat-card__label">Total Bookmarks</div>
        <div class="stat-card__value blue">${Utils.formatNumber(overview.total)}</div>
        <div class="stat-card__sub">${dateRange}</div>
      </div>
      <div class="stat-card fade-in-up delay-1">
        <div class="stat-card__label">Unique Authors</div>
        <div class="stat-card__value cyan">${Utils.formatNumber(overview.uniqueAuthors)}</div>
        <div class="stat-card__sub">${(overview.total / overview.uniqueAuthors).toFixed(1)} bookmarks per author avg</div>
      </div>
      <div class="stat-card fade-in-up delay-2">
        <div class="stat-card__label">Avg Likes</div>
        <div class="stat-card__value purple">${Utils.formatNumber(overview.avgLikes)}</div>
        <div class="stat-card__sub">${Utils.formatNumber(overview.avgRetweets)} avg retweets</div>
      </div>
      <div class="stat-card fade-in-up delay-3">
        <div class="stat-card__label">Total Views</div>
        <div class="stat-card__value amber">${Utils.formatNumber(overview.totalViews)}</div>
        <div class="stat-card__sub">${Utils.formatNumber(overview.avgViews)} avg per bookmark</div>
      </div>
      <div class="stat-card fade-in-up delay-4">
        <div class="stat-card__label">With Media</div>
        <div class="stat-card__value green">${overview.mediaPercent}%</div>
        <div class="stat-card__sub">${overview.withMedia} of ${overview.total} bookmarks</div>
      </div>
      <div class="stat-card fade-in-up delay-4">
        <div class="stat-card__label">Engagement</div>
        <div class="stat-card__value pink">${Utils.formatNumber(overview.totalEngagement)}</div>
        <div class="stat-card__sub">likes + RTs + replies total</div>
      </div>
    `;
  },

  /**
   * Render a list of bookmark items
   */
  renderBookmarkList(containerId, bookmarks) {
    const container = document.getElementById(containerId);
    if (!container || !bookmarks) return;

    if (bookmarks.length === 0) {
      container.innerHTML = '<div class="empty-state"><div class="empty-state__icon">📭</div><p>No bookmarks found</p></div>';
      return;
    }

    container.innerHTML = bookmarks.map(b => `
      <div class="bookmark-item">
        <img class="bookmark-item__avatar" 
             src="${Utils.sanitizeHTML(b.author?.profileImageUrl || '')}" 
             alt="" 
             onerror="this.style.display='none'">
        <div class="bookmark-item__content">
          <div class="bookmark-item__author">
            <span class="bookmark-item__name">${Utils.sanitizeHTML(b.author?.name || 'Unknown')}</span>
            <span class="bookmark-item__handle">@${Utils.sanitizeHTML(b.author?.username || '?')}</span>
            ${b.author?.verified ? '<span title="Verified">✓</span>' : ''}
            <span style="color:var(--text-dim);font-size:0.75rem;margin-left:auto;">${b.createdAt ? Utils.formatDate(b.createdAt) : ''}</span>
          </div>
          <div class="bookmark-item__text">${Utils.formatTweetText(b.text)}</div>
          <div class="bookmark-item__metrics">
            <span class="bookmark-item__metric">❤️ ${Utils.formatNumber(b.metrics?.likes)}</span>
            <span class="bookmark-item__metric">🔄 ${Utils.formatNumber(b.metrics?.retweets)}</span>
            <span class="bookmark-item__metric">💬 ${Utils.formatNumber(b.metrics?.replies)}</span>
            <span class="bookmark-item__metric">👁️ ${Utils.formatNumber(b.metrics?.views)}</span>
          </div>
          ${b.id ? `<a class="bookmark-item__link" href="https://x.com/i/status/${b.id}" target="_blank" rel="noopener">View on X →</a>` : ''}
        </div>
      </div>
    `).join('');
  },

  /**
   * Render top mentions
   */
  renderMentionsList(mentions) {
    const container = document.getElementById('top-mentions-list');
    if (!container) return;

    if (!mentions || mentions.length === 0) {
      container.innerHTML = '<div class="empty-state"><p>No mentions found</p></div>';
      return;
    }

    container.innerHTML = `
      <h3 class="section-title" style="font-size:14px;">🔗 Top Mentioned Users</h3>
      ${mentions.slice(0, 15).map(([handle, count], i) => `
        <div style="display:flex;justify-content:space-between;padding:8px 12px;border-radius:6px;margin-bottom:4px;background:${i < 3 ? 'rgba(59,130,246,0.08)' : 'transparent'};">
          <span style="color:var(--accent-blue);font-size:0.85rem;">@${Utils.sanitizeHTML(handle)}</span>
          <span style="color:var(--text-muted);font-size:0.8rem;">${count}x</span>
        </div>
      `).join('')}
    `;
  },

  /**
   * Render browse view with search/filter
   */
  renderBrowse() {
    const query = document.getElementById('search-input')?.value || '';
    const sortBy = document.getElementById('filter-sort')?.value || 'newest';
    const mediaFilter = document.getElementById('filter-media')?.value || '';
    const dateFrom = document.getElementById('filter-date-from')?.value || '';
    const dateTo = document.getElementById('filter-date-to')?.value || '';

    const filters = {
      sortBy,
      hasMedia: mediaFilter === 'has_media' ? true : mediaFilter === 'text_only' ? false : undefined,
      dateFrom,
      dateTo
    };

    const bookmarks = this.state.dataset?.bookmarks || [];
    this.state.filteredBookmarks = Analysis.search(bookmarks, query, filters);

    // Pagination
    const total = this.state.filteredBookmarks.length;
    const totalPages = Math.ceil(total / this.state.browsePageSize);
    const page = Math.min(this.state.browsePage, totalPages || 1);
    const start = (page - 1) * this.state.browsePageSize;
    const end = start + this.state.browsePageSize;
    const pageItems = this.state.filteredBookmarks.slice(start, end);

    // Render grid
    const grid = document.getElementById('bookmarks-grid');
    if (grid) {
      if (pageItems.length === 0) {
        grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;"><div class="empty-state__icon">🔍</div><p>No bookmarks match your search</p></div>';
      } else {
        grid.innerHTML = pageItems.map(b => {
          let mediaHTML = '';
          if (b.media && b.media.length > 0) {
            const firstMedia = b.media[0];
            if (firstMedia.type === 'video' || firstMedia.type === 'animated_gif') {
              mediaHTML = `<div style="margin-top:10px;border-radius:8px;overflow:hidden;background:rgba(0,0,0,0.2);display:flex;align-items:center;justify-content:center;height:180px;"><span style="font-size:2rem;opacity:0.5;">▶️</span></div>`; 
              // We don't have actual video files stored, just URLs or placeholders, so we show a video dummy
              if (firstMedia.url) {
                mediaHTML = `<img src="${Utils.sanitizeHTML(firstMedia.url)}" style="width:100%;border-radius:8px;margin-top:10px;object-fit:cover;" onerror="this.style.display='none'">`;
              }
            } else if (firstMedia.url) {
              mediaHTML = `<img src="${Utils.sanitizeHTML(firstMedia.url)}" style="width:100%;border-radius:8px;margin-top:10px;object-fit:cover;" onerror="this.style.display='none'">`;
            }
          }
          
          return `
          <div class="bookmark-item">
            <img class="bookmark-item__avatar" 
                 src="${Utils.sanitizeHTML(b.author?.profileImageUrl || '')}" 
                 alt="" 
                 onerror="this.style.display='none'">
            <div class="bookmark-item__content">
              <div class="bookmark-item__author">
                <span class="bookmark-item__name">${Utils.sanitizeHTML(b.author?.name || 'Unknown')}</span>
                ${b.author?.verified ? '<svg style="width:14px;height:14px;color:var(--accent-blue);margin-left:4px;" fill="currentColor" viewBox="0 0 24 24"><path d="M22.5 12.5c0-1.58-.875-2.95-2.148-3.6.154-.435.238-.905.238-1.4 0-2.21-1.79-4-4-4-.495 0-.965.084-1.4.238C14.55 2.465 13.18 1.59 11.6 1.59c-1.58 0-2.95.875-3.6 2.148-.435-.154-.905-.238-1.4-.238-2.21 0-4 1.79-4 4 0 .495.084.965.238 1.4-1.273.65-2.148 2.02-2.148 3.6 0 1.58.875 2.95 2.148 3.6-.154.435-.238.905-.238 1.4 0 2.21 1.79 4 4 4 .495 0 .965-.084 1.4-.238.65 1.273 2.02 2.148 3.6 2.148 1.58 0 2.95-.875 3.6-2.148.435.154.905.238 1.4.238 2.21 0 4-1.79 4-4 0-.495-.084-.965-.238-1.4 1.273-.65 2.148-2.02 2.148-3.6zm-11.5 6l-5-5 1.5-1.5 3.5 3.5 7.5-7.5 1.5 1.5-9 9z"></path></svg>' : ''}
                <span class="bookmark-item__handle" style="margin-left:6px;">@${Utils.sanitizeHTML(b.author?.username || '?')}</span>
                <span style="color:var(--text-dim);font-size:0.75rem;margin-left:auto;">${b.createdAt ? Utils.formatDate(b.createdAt) : ''}</span>
              </div>
              <div class="bookmark-item__text">${Utils.formatTweetText(b.text)}</div>
              ${mediaHTML}
              <div class="bookmark-item__metrics" style="margin-top:12px;">
                <span class="bookmark-item__metric"><svg style="width:14px;height:14px;margin-right:4px" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"></path></svg> ${Utils.formatNumber(b.metrics?.likes)}</span>
                <span class="bookmark-item__metric"><svg style="width:14px;height:14px;margin-right:4px" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg> ${Utils.formatNumber(b.metrics?.retweets)}</span>
                <span class="bookmark-item__metric"><svg style="width:14px;height:14px;margin-right:4px" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg> ${Utils.formatNumber(b.metrics?.views)}</span>
              </div>
              ${b.id ? `<a class="bookmark-item__link" style="margin-top:8px;display:inline-block;font-size:0.8rem;" href="https://x.com/i/status/${b.id}" target="_blank" rel="noopener">View on X →</a>` : ''}
            </div>
          </div>
        `}).join('');
      }
    }

    // Pagination controls
    const paginationHTML = totalPages > 1 ? `
      <button class="btn btn-ghost" ${page <= 1 ? 'disabled' : ''} onclick="App.browsePage(${page - 1})">← Prev</button>
      <span class="pagination__info">Page ${page} of ${totalPages} (${total} bookmarks)</span>
      <button class="btn btn-ghost" ${page >= totalPages ? 'disabled' : ''} onclick="App.browsePage(${page + 1})">Next →</button>
    ` : `<span class="pagination__info">${total} bookmarks</span>`;

    document.getElementById('pagination-top').innerHTML = paginationHTML;
    document.getElementById('pagination-bottom').innerHTML = paginationHTML;
  },

  /**
   * Navigate browse pages
   */
  browsePage(page) {
    this.state.browsePage = page;
    this.renderBrowse();
    window.scrollTo(0, 0);
  },

  /**
   * Explicit search handler
   */
  onExplicitSearch() {
    this.state.browsePage = 1;
    this.renderBrowse();
  },

  /**
   * Export as JSON
   */
  exportJSON() {
    if (!this.state.dataset) return;
    Utils.downloadFile(this.state.dataset, 'bookmarks-export.json');
    this.showToast('JSON exported!');
  },

  /**
   * Export as CSV
   */
  exportCSV() {
    if (!this.state.dataset?.bookmarks) return;
    
    const headers = ['id', 'text', 'author_name', 'author_username', 'created_at', 'likes', 'retweets', 'replies', 'views', 'hashtags', 'lang'];
    const rows = this.state.dataset.bookmarks.map(b => [
      b.id,
      '"' + (b.text || '').replace(/"/g, '""') + '"',
      '"' + (b.author?.name || '').replace(/"/g, '""') + '"',
      b.author?.username || '',
      b.createdAt || '',
      b.metrics?.likes || 0,
      b.metrics?.retweets || 0,
      b.metrics?.replies || 0,
      b.metrics?.views || 0,
      '"' + (b.hashtags || []).join(', ') + '"',
      b.lang || '',
    ]);

    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    Utils.downloadFile(csv, 'bookmarks-export.csv', 'text/csv');
    this.showToast('CSV exported!');
  },

  /**
   * Clear stored data
   */
  async clearData() {
    if (!confirm('Clear all imported bookmark data? This cannot be undone.')) return;
    
    try {
      await Storage.clearBookmarks();
    } catch (e) { /* ignore */ }

    this.state.dataset = null;
    this.state.analytics = null;
    Charts.destroyAll();

    document.getElementById('nav-dashboard').disabled = true;
    document.getElementById('nav-browse').disabled = true;

    this.switchView('import');
    this.showToast('Data cleared');
  },

  /**
   * Show status message in import view
   */
  showStatus(message, type = 'info') {
    const el = document.getElementById('import-status');
    if (!el) return;
    el.textContent = message;
    el.className = `status-msg show ${type}`;
  },

  /**
   * Show toast notification
   */
  showToast(message) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 3000);
  },
};

// ── Boot ──
document.addEventListener('DOMContentLoaded', () => App.init());
