
require("dotenv").config({ path: "./env.env" });

const express = require("express");
const fs = require("fs");
const path = require("path");

const { getNews } = require("./news");
const { sendMessage, getUpdates } = require("./rubika");

const app = express();
const PORT = process.env.PORT || 3000;

const ADMIN_USER_ID = process.env.ADMIN_USER_ID;

const GROUPS_FILE = path.join(__dirname, "groups.json");
const POSTED_FILE = path.join(__dirname, "posted.json");
const SETTINGS_FILE = path.join(__dirname, "settings.json");
const ADMIN_CHAT_FILE = path.join(__dirname, "admin-chat.json");

let groups = [];
let posted = {};
let settings = { intervalMinutes: 2 };
let adminChatId = null;

let offsetId = null;
let polling = false;
let checking = false;

let pendingInviteLink = null;
let awaitingLink = false;
let awaitingInterval = false;
let awaitingDelete = false;

let lastNewsCheck = 0;

const MENU = {
  rows: [
    {
      buttons: [
        {
          id: "add_group",
          type: "Simple",
          button_text: "➕ افزودن گروه"
        },
        {
          id: "list_groups",
          type: "Simple",
          button_text: "📋 گروه‌های متصل"
        }
      ]
    },
    {
      buttons: [
        {
          id: "interval",
          type: "Simple",
          button_text: "⏱ تنظیم فاصله"
        },
        {
          id: "test",
          type: "Simple",
          button_text: "📨 ارسال آزمایشی"
        }
      ]
    },
    {
      buttons: [
        {
          id: "check_news",
          type: "Simple",
          button_text: "📰 بررسی اخبار"
        }
      ]
    }
  ]
};

function readJSON(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJSON(file, data) {
  fs.writeFileSync(
    file,
    JSON.stringify(data, null, 2)
  );
}

function loadData() {
  groups = readJSON(GROUPS_FILE, []);

  const oldPosted = readJSON(POSTED_FILE, {});
  posted = Array.isArray(oldPosted)
    ? {}
    : oldPosted;

  settings = readJSON(SETTINGS_FILE, {
    intervalMinutes: 2
  });

  const adminData = readJSON(ADMIN_CHAT_FILE, {});
  adminChatId = adminData.chatId || null;
}

function saveGroups() {
  writeJSON(GROUPS_FILE, groups);
}

function savePosted() {
  writeJSON(POSTED_FILE, posted);
}

function saveSettings() {
  writeJSON(SETTINGS_FILE, settings);
}

async function reply(chatId, text, keyboard = true) {
  try {
    await sendMessage(
      chatId,
      text,
      keyboard ? MENU : null
    );
  } catch (error) {
    console.log("SEND ERROR:", error.message);
  }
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

    if (groups.length === 0) {
      console.log("No registered groups.");
      return;
    }

    const news = await getNews();

    if (news.length === 0) {
      console.log("No news found.");
      return;
    }

    for (const group of groups) {
      if (group.active === false) continue;

      const chatId = group.chatId;

      if (!posted[chatId]) {
        posted[chatId] = [];
      }

      const sent = new Set(posted[chatId]);

      if (sent.size === 0) {
        const latest = news[0];

        try {
          await sendMessage(
            chatId,
            createPost(latest)
          );

          for (const item of news) {
            sent.add(item.id);
          }

          posted[chatId] = [...sent];
          savePosted();

          console.log("First news sent:", chatId);
        } catch (error) {
          console.log(
            "GROUP SEND ERROR:",
            chatId,
            error.message
          );
        }

        continue;
      }

      const freshNews = news
        .filter(item => !sent.has(item.id))
        .reverse();

      for (const item of freshNews) {
        try {
          await sendMessage(
            chatId,
            createPost(item)
          );

          sent.add(item.id);
          posted[chatId] = [...sent].slice(-500);

          savePosted();

          console.log("Published:", item.title);
        } catch (error) {
          console.log(
            "GROUP SEND ERROR:",
            chatId,
            error.message
          );
          break;
        }
      }
    }

  } catch (error) {
    console.log("NEWS ERROR:", error.message);
  } finally {
    checking = false;
  }
}

async function handlePrivateMessage(chatId, text) {
  adminChatId = chatId;

  writeJSON(ADMIN_CHAT_FILE, {
    chatId
  });

  if (text === "/start" || text === "منوی اصلی") {
    awaitingLink = false;
    awaitingInterval = false;
    awaitingDelete = false;

    await reply(
      chatId,
      "🎮 به OVER NEWS CONTROL PANEL خوش آمدی!\n\n" +
      "مدیریت گروه‌ها و انتشار اخبار از اینجا انجام می‌شود."
    );

    return;
  }

  if (text === "➕ افزودن گروه") {
    awaitingLink = true;
    pendingInviteLink = null;

    await reply(
      chatId,
      "🔗 لینک دعوت گروه روبیکا را بفرست.\n\n" +
      "بعد از ارسال لینک، باید در همان گروه یک پیام بفرستی."
    );

    return;
  }

  if (awaitingLink && !pendingInviteLink) {
    if (!/rubika\.ir\//i.test(text)) {
      await reply(
        chatId,
        "❌ لینک معتبر روبیکا ارسال کن."
      );
      return;
    }

    pendingInviteLink = text.trim();
    awaitingLink = false;

    await reply(
      chatId,
      "✅ لینک دریافت شد.\n\n" +
      "حالا وارد همان گروه شو و یک پیام معمولی بفرست.\n" +
      "ربات با دریافت پیام تو، گروه را ثبت می‌کند."
    );

    return;
  }

  if (text === "📋 گروه‌های متصل") {
    if (groups.length === 0) {
      await reply(chatId, "هنوز گروهی ثبت نشده است.");
      return;
    }

    let output = "📋 گروه‌های ثبت‌شده:\n\n";

    groups.forEach((group, index) => {
      output +=
        `${index + 1}. ${group.chatId}\n` +
        `${group.active === false ? "غیرفعال" : "فعال"}\n\n`;
    });

    output +=
      "برای حذف گروه بنویس:\n" +
      "حذف گروه 1";

    awaitingDelete = true;

    await reply(chatId, output);
    return;
  }

  if (awaitingDelete) {
    const match = text.match(/^حذف گروه (\d+)$/);

    if (match) {
      const index = Number(match[1]) - 1;

      if (index >= 0 && index < groups.length) {
        const removed = groups.splice(index, 1)[0];

        delete posted[removed.chatId];

        saveGroups();
        savePosted();

        awaitingDelete = false;

        await reply(
          chatId,
          "🗑 گروه با موفقیت حذف شد."
        );

        return;
      }
    }
  }

  if (text === "⏱ تنظیم فاصله") {
    awaitingInterval = true;

    await reply(
      chatId,
      "فاصله بررسی اخبار را انتخاب کن:\n\n" +
      "عدد 1 برای هر یک دقیقه\n" +
      "عدد 2 برای هر دو دقیقه"
    );

    return;
  }

  if (awaitingInterval) {
    if (text === "1" || text === "2") {
      settings.intervalMinutes = Number(text);

      saveSettings();

      awaitingInterval = false;

      lastNewsCheck = 0;

      await reply(
        chatId,
        "✅ فاصله بررسی اخبار روی " +
        text +
        " دقیقه تنظیم شد."
      );

      return;
    }

    await reply(chatId, "فقط عدد 1 یا 2 را بفرست.");
    return;
  }

  if (text === "📨 ارسال آزمایشی") {
    if (groups.length === 0) {
      await reply(chatId, "هیچ گروهی ثبت نشده است.");
      return;
    }

    let success = 0;

    for (const group of groups) {
      if (group.active === false) continue;

      try {
        await sendMessage(
          group.chatId,
          "✅ پیام آزمایشی از OVER NEWS AI\n" +
          "اتصال این گروه به ربات برقرار است."
        );

        success++;
      } catch (error) {
        console.log("TEST ERROR:", error.message);
      }
    }

    await reply(
      chatId,
      `📨 تست تمام شد.\nموفق: ${success} گروه`
    );

    return;
  }

  if (text === "📰 بررسی اخبار") {
    await reply(chatId, "🔎 در حال بررسی اخبار...");

    await checkNews();

    return;
  }

  await reply(
    chatId,
    "از دکمه‌های پنل مدیریت استفاده کن."
  );
}

async function processUpdate(item) {
  const update = item.update || item;

  const message =
    update.new_message ||
    update.message ||
    item.new_message;

  if (!message) return;

  const chatId =
    update.chat_id ||
    item.chat_id ||
    message.chat_id;

  const senderId = message.sender_id;
  const text = (message.text || "").trim();

  if (!chatId || !senderId) return;

  if (!ADMIN_USER_ID) {
    if (chatId === senderId) {
      console.log(
        "PRIVATE ADMIN SETUP:",
        "sender_id =",
        senderId,
        "chat_id =",
        chatId
      );
    }
    return;
  }

  if (senderId !== ADMIN_USER_ID) return;

  if (!adminChatId && chatId === senderId) {
    adminChatId = chatId;
    writeJSON(ADMIN_CHAT_FILE, { chatId });
  }

  if (adminChatId && chatId === adminChatId) {
    await handlePrivateMessage(chatId, text);
    return;
  }

  if (pendingInviteLink) {
    const alreadyExists = groups.some(
      group => group.chatId === chatId
    );

    if (!alreadyExists) {
      groups.push({
        chatId,
        inviteLink: pendingInviteLink,
        active: true,
        addedAt: new Date().toISOString()
      });

      saveGroups();
    }

    pendingInviteLink = null;

    if (adminChatId) {
      await reply(
        adminChatId,
        "🎉 گروه با موفقیت ثبت شد!\n\n" +
        "شناسه گروه:\n" + chatId
      );
    }

    await sendMessage(
      chatId,
      "🎮 OVER NEWS AI به این گروه متصل شد!"
    ).catch(error => {
      console.log("GROUP CONFIRM ERROR:", error.message);
    });
  }
}

async function pollUpdates() {
  if (polling) return;

  polling = true;

  try {
    const result = await getUpdates(offsetId);

    const data = result.data || result;

    const updates = data.updates || [];

    for (const item of updates) {
      await processUpdate(item);
    }

    if (data.next_offset_id) {
      offsetId = data.next_offset_id;
    }

  } catch (error) {
    console.log("POLL ERROR:", error.message);
  } finally {
    polling = false;
  }
}

loadData();

app.get("/", (req, res) => {
  res.send("OVER NEWS AI v2 is running! 🎮");
});

app.get("/health", (req, res) => {
  res.json({
    status: "online",
    project: "OVER NEWS AI",
    version: "2.0",
    groups: groups.length,
    intervalMinutes: settings.intervalMinutes
  });
});

app.listen(PORT, () => {
  console.log("OVER NEWS AI v2 started!");
  console.log("Port:", PORT);
  console.log("Groups:", groups.length);

  if (!ADMIN_USER_ID) {
    console.log("ADMIN_USER_ID is not configured.");
  }

  pollUpdates();

  setInterval(pollUpdates, 5000);

  checkNews();
  lastNewsCheck = Date.now();

  setInterval(() => {
    const interval =
      settings.intervalMinutes * 60 * 1000;

    if (Date.now() - lastNewsCheck >= interval) {
      lastNewsCheck = Date.now();
      checkNews();
    }
  }, 5000);
});
        
