/**
 * Twitter Bookmarks Analyzer — Chart Rendering
 * Uses Chart.js via CDN. Themed to match dark glassmorphism design.
 */

const Charts = {
  instances: {},
  
  // Design system colors
  colors: {
    primary: '#3b82f6',
    secondary: '#06b6d4',
    accent: '#8b5cf6',
    warning: '#f59e0b',
    success: '#10b981',
    danger: '#ef4444',
    pink: '#ec4899',
    gridColor: 'rgba(255,255,255,0.06)',
    textColor: '#94a3b8',
    palette: [
      '#3b82f6', '#06b6d4', '#8b5cf6', '#f59e0b', '#10b981',
      '#ef4444', '#ec4899', '#14b8a6', '#f97316', '#6366f1',
      '#84cc16', '#e879f9', '#22d3ee', '#fb923c', '#a78bfa',
    ],
  },

  /**
   * Default chart options for dark theme
   */
  defaultOptions() {
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: {
            color: this.colors.textColor,
            font: { family: 'Inter, sans-serif', size: 12 },
            padding: 16,
          },
        },
        tooltip: {
          backgroundColor: 'rgba(10, 14, 26, 0.95)',
          titleColor: '#e2e8f0',
          bodyColor: '#94a3b8',
          borderColor: 'rgba(59, 130, 246, 0.3)',
          borderWidth: 1,
          cornerRadius: 8,
          padding: 12,
          titleFont: { family: 'Inter, sans-serif', weight: '600' },
          bodyFont: { family: 'Inter, sans-serif' },
        },
      },
      scales: {
        x: {
          grid: { color: this.colors.gridColor },
          ticks: { color: this.colors.textColor, font: { family: 'Inter, sans-serif', size: 11 } },
        },
        y: {
          grid: { color: this.colors.gridColor },
          ticks: { color: this.colors.textColor, font: { family: 'Inter, sans-serif', size: 11 } },
        },
      },
    };
  },

  /**
   * Destroy existing chart instance
   */
  destroy(id) {
    if (this.instances[id]) {
      this.instances[id].destroy();
      delete this.instances[id];
    }
  },

  /**
   * Timeline chart — bookmarks per month
   */
  renderTimeline(canvasId, timelineData) {
    this.destroy(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    const months = Object.entries(timelineData.byMonth)
      .sort(([a], [b]) => a.localeCompare(b));

    const opts = this.defaultOptions();
    opts.plugins.legend.display = false;

    this.instances[canvasId] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: months.map(([m]) => m),
        datasets: [{
          data: months.map(([, c]) => c),
          backgroundColor: this.colors.primary + '80',
          borderColor: this.colors.primary,
          borderWidth: 1,
          borderRadius: 4,
          hoverBackgroundColor: this.colors.primary,
        }],
      },
      options: {
        ...opts,
        plugins: {
          ...opts.plugins,
          legend: { display: false },
          title: {
            display: true,
            text: 'Bookmarks by Month',
            color: '#e2e8f0',
            font: { family: 'Inter, sans-serif', size: 14, weight: '600' },
            padding: { bottom: 16 },
          },
        },
      },
    });
  },

  /**
   * Hour of day distribution
   */
  renderHourDistribution(canvasId, timelineData) {
    this.destroy(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    const labels = Array.from({ length: 24 }, (_, i) =>
      i === 0 ? '12am' : i < 12 ? i + 'am' : i === 12 ? '12pm' : (i - 12) + 'pm'
    );

    this.instances[canvasId] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          data: timelineData.byHour,
          backgroundColor: timelineData.byHour.map((_, i) =>
            i === timelineData.peakHour ? this.colors.warning : this.colors.secondary + '60'
          ),
          borderColor: timelineData.byHour.map((_, i) =>
            i === timelineData.peakHour ? this.colors.warning : this.colors.secondary
          ),
          borderWidth: 1,
          borderRadius: 3,
        }],
      },
      options: {
        ...this.defaultOptions(),
        plugins: {
          legend: { display: false },
          title: {
            display: true,
            text: 'Tweet Creation Hour (UTC)',
            color: '#e2e8f0',
            font: { family: 'Inter, sans-serif', size: 14, weight: '600' },
          },
        },
      },
    });
  },

  /**
   * Top authors bar chart
   */
  renderTopAuthors(canvasId, authorData) {
    this.destroy(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    const top = authorData.top20.slice(0, 10);

    this.instances[canvasId] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: top.map(a => '@' + a.username),
        datasets: [{
          label: 'Bookmarks',
          data: top.map(a => a.bookmarkCount),
          backgroundColor: this.colors.palette.slice(0, 10).map(c => c + '80'),
          borderColor: this.colors.palette.slice(0, 10),
          borderWidth: 1,
          borderRadius: 4,
        }],
      },
      options: {
        ...this.defaultOptions(),
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
          title: {
            display: true,
            text: 'Most Bookmarked Authors',
            color: '#e2e8f0',
            font: { family: 'Inter, sans-serif', size: 14, weight: '600' },
          },
        },
      },
    });
  },

  /**
   * Engagement distribution pie chart
   */
  renderEngagementDist(canvasId, engagementData) {
    this.destroy(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    const buckets = engagementData.likeBuckets;
    const labels = Object.keys(buckets);
    const values = Object.values(buckets);

    this.instances[canvasId] = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: labels.map(l => l + ' likes'),
        datasets: [{
          data: values,
          backgroundColor: this.colors.palette.slice(0, labels.length),
          borderColor: 'rgba(10, 14, 26, 0.8)',
          borderWidth: 2,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'right',
            labels: {
              color: this.colors.textColor,
              font: { family: 'Inter, sans-serif', size: 11 },
              padding: 12,
            },
          },
          title: {
            display: true,
            text: 'Engagement Distribution',
            color: '#e2e8f0',
            font: { family: 'Inter, sans-serif', size: 14, weight: '600' },
          },
        },
      },
    });
  },

  /**
   * Language distribution chart
   */
  renderLanguages(canvasId, langData) {
    this.destroy(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    const top = langData.slice(0, 8);

    this.instances[canvasId] = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: top.map(l => l.name),
        datasets: [{
          data: top.map(l => l.count),
          backgroundColor: this.colors.palette.slice(0, top.length),
          borderColor: 'rgba(10, 14, 26, 0.8)',
          borderWidth: 2,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'right',
            labels: {
              color: this.colors.textColor,
              font: { family: 'Inter, sans-serif', size: 11 },
              padding: 12,
            },
          },
          title: {
            display: true,
            text: 'Languages',
            color: '#e2e8f0',
            font: { family: 'Inter, sans-serif', size: 14, weight: '600' },
          },
        },
      },
    });
  },

  /**
   * Media type breakdown
   */
  renderMediaTypes(canvasId, mediaData) {
    this.destroy(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    const labels = { none: 'Text Only', photo: 'Photo', video: 'Video', animated_gif: 'GIF' };
    const filtered = Object.entries(mediaData).filter(([, v]) => v > 0);

    this.instances[canvasId] = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: filtered.map(([k]) => labels[k] || k),
        datasets: [{
          data: filtered.map(([, v]) => v),
          backgroundColor: [this.colors.primary, this.colors.success, this.colors.danger, this.colors.warning],
          borderColor: 'rgba(10, 14, 26, 0.8)',
          borderWidth: 2,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'right',
            labels: {
              color: this.colors.textColor,
              font: { family: 'Inter, sans-serif', size: 11 },
              padding: 12,
            },
          },
          title: {
            display: true,
            text: 'Media Types',
            color: '#e2e8f0',
            font: { family: 'Inter, sans-serif', size: 14, weight: '600' },
          },
        },
      },
    });
  },

  /**
   * Hashtag frequency chart
   */
  renderHashtags(canvasId, contentData) {
    this.destroy(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    const hashtags = contentData.topHashtags.slice(0, 15);
    if (hashtags.length === 0) return;

    this.instances[canvasId] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: hashtags.map(([h]) => '#' + h),
        datasets: [{
          data: hashtags.map(([, c]) => c),
          backgroundColor: this.colors.accent + '80',
          borderColor: this.colors.accent,
          borderWidth: 1,
          borderRadius: 4,
        }],
      },
      options: {
        ...this.defaultOptions(),
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
          title: {
            display: true,
            text: 'Top Hashtags',
            color: '#e2e8f0',
            font: { family: 'Inter, sans-serif', size: 14, weight: '600' },
          },
        },
      },
    });
  },

  /**
   * Domains chart
   */
  renderDomains(canvasId, contentData) {
    this.destroy(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    const domains = contentData.topDomains.slice(0, 10);
    if (domains.length === 0) return;

    this.instances[canvasId] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: domains.map(([d]) => d),
        datasets: [{
          data: domains.map(([, c]) => c),
          backgroundColor: this.colors.success + '80',
          borderColor: this.colors.success,
          borderWidth: 1,
          borderRadius: 4,
        }],
      },
      options: {
        ...this.defaultOptions(),
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
          title: {
            display: true,
            text: 'Top Linked Domains',
            color: '#e2e8f0',
            font: { family: 'Inter, sans-serif', size: 14, weight: '600' },
          },
        },
      },
    });
  },

  /**
   * Day of week chart
   */
  renderDayOfWeek(canvasId, timelineData) {
    this.destroy(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    this.instances[canvasId] = new Chart(ctx, {
      type: 'radar',
      data: {
        labels: days,
        datasets: [{
          data: timelineData.byDayOfWeek,
          backgroundColor: this.colors.primary + '30',
          borderColor: this.colors.primary,
          borderWidth: 2,
          pointBackgroundColor: this.colors.primary,
          pointBorderColor: '#fff',
          pointRadius: 4,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          title: {
            display: true,
            text: 'Day of Week Distribution',
            color: '#e2e8f0',
            font: { family: 'Inter, sans-serif', size: 14, weight: '600' },
          },
        },
        scales: {
          r: {
            grid: { color: this.colors.gridColor },
            pointLabels: { color: this.colors.textColor, font: { family: 'Inter, sans-serif', size: 12 } },
            ticks: { display: false },
          },
        },
      },
    });
  },

  /**
   * Destroy all chart instances
   */
  destroyAll() {
    Object.keys(this.instances).forEach(id => this.destroy(id));
  },
};
