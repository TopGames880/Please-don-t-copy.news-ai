
async function sendMessage(text) {
  const token = process.env.RUBIKA_TOKEN;
  const chatId = process.env.RUBIKA_CHANNEL_ID;

  if (!token || !chatId) {
    throw new Error("Rubika settings are missing!");
  }

  const response = await fetch(
    `https://botapi.rubika.ir/v3/${token}/sendMessage`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        chat_id: chatId,
        text: text
      })
    }
  );

  const result = await response.json();

  if (!response.ok || result.status !== "OK") {
    throw new Error(JSON.stringify(result));
  }

  return result;
}

module.exports = { sendMessage };
