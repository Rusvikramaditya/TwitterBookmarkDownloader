# 🏛️ BookmarkVault — X/Twitter Bookmark Extractor & Analyzer

[![GitHub license](https://img.shields.io/github/license/Rusvikramaditya/TwitterBookmarkDownloader?style=flat-square)](https://github.com/Rusvikramaditya/TwitterBookmarkDownloader/blob/main/LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/Rusvikramaditya/TwitterBookmarkDownloader?style=flat-square)](https://github.com/Rusvikramaditya/TwitterBookmarkDownloader/stargazers)
[![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-blue?style=flat-square&logo=google-chrome)](./extension)
[![Privacy](https://img.shields.io/badge/Privacy-100%25%20Local-green?style=flat-square)](https://github.com/Rusvikramaditya/TwitterBookmarkDownloader#%EF%B8%8F-privacy--security)

**BookmarkVault** is a privacy-first, zero-API-key tool to extract, analyze, and browse your X (Twitter) bookmarks. It turns your buried bookmarks into a searchable, visualized knowledge base that stays entirely on your machine.

---

## 📸 Screenshots

<p align="center">
  <img src="./docs/screenshots/landing.png" width="800" alt="Landing Page">
  <br>
  <em>The Landing Page - Easy extraction via Bookmarklet or JSON import.</em>
</p>

<p align="center">
  <img src="./docs/screenshots/analytics.png" width="800" alt="Analytics View">
  <br>
  <em>Deep Analytics - Timeline charts, author stats, and word clouds.</em>
</p>

<p align="center">
  <img src="./docs/screenshots/dashboard.png" width="800" alt="Dashboard View">
  <br>
  <em>Searchable Archive - Blazing fast search and advanced filtering.</em>
</p>

---


## 🚀 Features

### 📥 Effortless Extraction
- **Chrome Extension**: One-click capture using Manifest V3.
- **Bookmarklet**: Drag-and-drop magic button for extraction without installation.
- **Fail-safe Script**: Raw console script for power users when all else fails.

### 📊 Deep Analytics
- **Visual Insights**: Timeline charts, activity by hour, and engagement metrics using Chart.js.
- **Content Discovery**: Word clouds, hashtag breakdowns, and domain analysis.
- **Hidden Gems**: Automatically identifies high-value content from smaller accounts using a custom engagement-to-follower ratio.

### 🔍 Powerful Dashboard
- **Instant Search**: Blazing fast search across all bookmark text and metadata.
- **Advanced Filters**: Filter by date range, media type (video/images), and sorting (Likes, Views, Retweets).
- **Offline Access**: Your bookmarks are saved as JSON, allowing you to browse your archive without an internet connection.

### 🔒 Privacy & Security
- **100% Client-Side**: No data ever leaves your computer. No servers, no tracking.
- **No API Keys**: Runs via browser automation/scraping principles, so you don't need a developer account.

---

## 🛠️ Installation & Usage

### 1. Extraction (Getting your data)

You have three ways to get your data:

#### 🌟 A. Chrome Extension (Recommended Approach)
Using the Chrome Extension is the **most reliable and easiest way** to extract your bookmarks. It handles auto-scrolling and data capture automatically.

**How to load the extension (Developer Mode):**
1. **Download/Clone** this repository to your local machine.
2. Open Google Chrome and navigate to `chrome://extensions/` by typing it in the address bar.
3. In the top right corner, toggle the **Developer mode** switch to **ON**.
4. Click the **Load unpacked** button that appears in the top left.
5. In the file picker, navigate to your project folder and select the **`extension`** directory.
6. The "BookmarkVault" extension will now appear in your list.
7. Click the **Extensions puzzle icon** 🧩 in your Chrome toolbar and **pin** BookmarkVault for easy access.
8. Go to [x.com/i/bookmarks](https://x.com/i/bookmarks), click the extension icon, and hit **Start Extraction**.

#### B. Bookmarklet
1. Open `index.html` in your browser.
2. Drag the **🏛️ Extract Bookmarks** button to your bookmarks bar.
3. Visit [x.com/i/bookmarks](https://x.com/i/bookmarks) and click the bookmark.

#### C. Manual Console Script
1. Visit [x.com/i/bookmarks](https://x.com/i/bookmarks).
2. Press `F12` and go to the **Console** tab.
3. Copy the script from `bookmarklet.txt` or the dashboard's advanced section.
4. Paste and press `Enter`. It will download a `bookmarks.json` file once finished.

### 2. Analysis Dashboard

1. Open `index.html` in any modern browser.
2. Upload the `bookmarks.json` file you extracted.
3. Explore your stats in the **Analytics** tab or browse specific tweets in the **Dashboard**.

---

## 🏗️ Tech Stack

- **Frontend**: Vanilla HTML5, CSS3 (Modern Glassmorphism UI)
- **Logic**: Vanilla JavaScript (ES6+)
- **Charts**: [Chart.js](https://www.chartjs.org/)
- **Storage**: JSON-based local files

---

## 🤝 Contributing

Contributions are welcome! Whether it's fixing a bug, adding a new chart, or improving the extraction logic:

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3. Commit your Changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the Branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## 📜 License

Distributed under the MIT License. See `LICENSE` for more information.

---

## 💖 Support

If you find this tool useful, consider giving it a ⭐ on GitHub!

Created by [Rusvikramaditya](https://github.com/Rusvikramaditya)
