
const Parser = require("rss-parser");

const parser = new Parser({
  timeout: 20000,
  headers: {
    "User-Agent": "OVER-NEWS-AI/1.0"
  }
});

const SOURCES = [
  {
    name: "Zoomg",
    url: "https://www.zoomg.ir/feed/"
  },
  {
    name: "Gamefa",
    url: "https://gamefa.com/feed/"
  }
];

async function getNews() {
  const allNews = [];

  for (const source of SOURCES) {
    try {
      const feed = await parser.parseURL(source.url);

      for (const item of feed.items || []) {
        if (!item.title || !item.link) continue;

        allNews.push({
          id: item.guid || item.link,
          title: item.title.trim(),
          link: item.link,
          source: source.name,
          date: item.isoDate || item.pubDate || ""
        });
      }
    } catch (error) {
      console.log(
        "RSS ERROR:",
        source.name,
        error.message
      );
    }
  }

  allNews.sort((a, b) => {
    return new Date(b.date || 0) -
           new Date(a.date || 0);
  });

  return allNews;
}

module.exports = { getNews };
