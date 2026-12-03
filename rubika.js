
const BASE_URL = "https://botapi.rubika.ir/v3";

async function apiRequest(method, data = {}) {
  const token = process.env.RUBIKA_TOKEN;

  if (!token) {
    throw new Error("RUBIKA_TOKEN is missing!");
  }

  const response = await fetch(
    `${BASE_URL}/${token}/${method}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(data)
    }
  );

  const result = await response.json();

  if (!response.ok || (
    result.status && result.status !== "OK"
  )) {
    throw new Error(JSON.stringify(result));
  }

  return result;
}

async function sendMessage(chatId, text, keypad = null) {
  const data = {
    chat_id: chatId,
    text
  };

  if (keypad) {
    data.chat_keypad = keypad;
    data.chat_keypad_type = "New";
  }

  return await apiRequest("sendMessage", data);
}

async function getUpdates(offsetId = null) {
  const data = {
    limit: 10
  };

  if (offsetId) {
    data.offset_id = offsetId;
  }

  return await apiRequest("getUpdates", data);
}

module.exports = {
  sendMessage,
  getUpdates
};
