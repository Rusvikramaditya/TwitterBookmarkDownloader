/**
 * Twitter Bookmarks Analyzer — Word Cloud Renderer
 * Canvas-based word cloud. No external dependencies.
 */

const WordCloud = {
  /**
   * Render word cloud on canvas element
   * @param {string} canvasId - Canvas element ID  
   * @param {Array} words - Array of [word, frequency] pairs
   */
  render(canvasId, words) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || !words || words.length === 0) return;

    const ctx = canvas.getContext('2d');
    const width = canvas.parentElement.clientWidth || 600;
    const height = 350;
    canvas.width = width * 2; // HiDPI
    canvas.height = height * 2;
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.scale(2, 2);

    // Clear
    ctx.clearRect(0, 0, width, height);

    // Color palette
    const colors = [
      '#3b82f6', '#06b6d4', '#8b5cf6', '#f59e0b', '#10b981',
      '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#a78bfa',
      '#22d3ee', '#84cc16', '#e879f9', '#fb923c', '#34d399',
    ];

    // Calculate font sizes (map frequency to size range)
    const maxFreq = words[0]?.[1] || 1;
    const minFreq = words[words.length - 1]?.[1] || 1;
    const minSize = 12;
    const maxSize = Math.min(48, width / 8);

    function fontSize(freq) {
      if (maxFreq === minFreq) return (minSize + maxSize) / 2;
      const t = (freq - minFreq) / (maxFreq - minFreq);
      return minSize + t * (maxSize - minSize);
    }

    // Place words using spiral layout
    const placed = [];
    const centerX = width / 2;
    const centerY = height / 2;

    for (let i = 0; i < Math.min(words.length, 60); i++) {
      const [word, freq] = words[i];
      const size = fontSize(freq);
      const color = colors[i % colors.length];
      
      ctx.font = `${Math.round(size * 0.8) < 16 ? '500' : '700'} ${Math.round(size)}px Inter, sans-serif`;
      const metrics = ctx.measureText(word);
      const textWidth = metrics.width;
      const textHeight = size;

      // Spiral placement
      let placed_ok = false;
      for (let r = 0; r < 500; r++) {
        const angle = r * 0.15;
        const radius = r * 0.8;
        const x = centerX + radius * Math.cos(angle) - textWidth / 2;
        const y = centerY + radius * Math.sin(angle) + textHeight / 3;

        // Bounds check
        if (x < 5 || x + textWidth > width - 5 || y - textHeight < 5 || y > height - 5) continue;

        // Collision check
        const bbox = { x, y: y - textHeight, w: textWidth + 4, h: textHeight + 4 };
        let collision = false;
        for (const p of placed) {
          if (bbox.x < p.x + p.w && bbox.x + bbox.w > p.x &&
              bbox.y < p.y + p.h && bbox.y + bbox.h > p.y) {
            collision = true;
            break;
          }
        }

        if (!collision) {
          ctx.fillStyle = color;
          ctx.globalAlpha = 0.85 + (0.15 * (1 - i / words.length));
          ctx.fillText(word, x, y);
          placed.push(bbox);
          placed_ok = true;
          break;
        }
      }
    }

    ctx.globalAlpha = 1;
  },
};
