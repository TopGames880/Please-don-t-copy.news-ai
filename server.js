require("dotenv").config({ path: "./env.env" });

require("dotenv").config();

const express = require("express");
const fs = require("fs");
const path = require("path");

const { getNews } = require("./news");
const { sendMessage, getUpdates } = require("./rubika");

const app = express();
const PORT = process.env.PORT || 3000;

const DB_FILE = path.join(__dirname, "posted.json");

let posted = new Set();
let checking = false;

function loadDatabase() {
  try {
    const data = JSON.parse(
      fs.readFileSync(DB_FILE, "utf8")
    );

    posted = new Set(data);
  } catch {
    posted = new Set();
  }
}

function saveDatabase() {
  fs.writeFileSync(
    DB_FILE,
    JSON.stringify([...posted].slice(-500), null, 2)
  );
}

function createPost(item) {
  return [
    "🎮 OVER GAMING NEWS",
    "",
    "📰 " + item.title,
    "",
    "🌐 منبع: " + item.source,
    "🔗 لینک خبر:",
    item.link,
    "",
    "💙 اخبار دنیای گیم به فارسی"
  ].join("\n");
}

async function checkNews() {
  if (checking) return;

  checking = true;

  try {
    console.log("Checking gaming news...");

    const news = await getNews();

    if (news.length === 0) {
      console.log("No news found.");
      return;
    }

    // اولین اجرا: فقط جدیدترین خبر
    if (posted.size === 0) {
      const latest = news[0];

      await sendMessage(createPost(latest));

      for (const item of news) {
        posted.add(item.id);
      }

      saveDatabase();

      console.log("First news published!");
      return;
    }

    // اجراهای بعدی: خبرهای تازه
    const freshNews = news
      .filter(item => !posted.has(item.id))
      .reverse();

    for (const item of freshNews) {
      await sendMessage(createPost(item));

      posted.add(item.id);
      saveDatabase();

      console.log("Published:", item.title);
    }

  } catch (error) {
    console.log("NEWS ERROR:", error.message);
  } finally {
    checking = false;
  }
}

app.get("/", (req, res) => {
  res.send("OVER NEWS AI is running! 🎮");
});

app.get("/health", (req, res) => {
  res.json({
    status: "online",
    project: "OVER NEWS AI",
    sources: 2,
    postedNews: posted.size
  });
});

loadDatabase();
async function findGroupId() {
  try {
    const result = await getUpdates();

    const updates =
      result?.data?.updates ||
      result?.updates ||
      [];

    console.log("Updates:", updates.length);

    for (const update of updates) {
      const chatId =
        update.chat_id ||
        update.update?.chat_id ||
        update.message?.chat_id;

      if (chatId) {
        console.log("GROUP CHAT ID:", chatId);
      }
    }

    if (updates.length === 0) {
      console.log("No updates. Send a new group message.");
    }

  } catch (error) {
    console.log("GET UPDATES ERROR:", error.message);
  }
}
app.listen(PORT, () => {
  console.log("OVER NEWS AI started!");
  setTimeout(findGroupId, 3000);
  console.log("Port:", PORT);

  checkNews();

  setInterval(checkNews, 30 * 60 * 1000);
});
