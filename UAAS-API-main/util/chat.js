// util/chat.js
const axios = require('axios');

const ZHIPU_API_KEY = process.env.ZHIPU_API_KEY;
const CHAT_URL = 'https://open.bigmodel.cn/api/paas/v4/chat/completions';

/**
 * 调用 GLM-4-Flash 模型（免费）
 * @param {string} userPrompt 用户输入
 * @param {object} options 可选 { temperature, stream 等 }
 * @returns {Promise<string>} 模型回复文本
 */
async function callGLM4Flash(userPrompt, options = {}) {
  if (!ZHIPU_API_KEY) throw new Error('请在 .env 中设置 ZHIPU_API_KEY');

  const response = await axios.post(
    CHAT_URL,
    {
      model: 'glm-4-flash',          // 免费模型
      messages: [
        { role: 'system', content: options.systemPrompt || '你是一个智能科研助手。' },
        { role: 'user', content: userPrompt }
      ],
            temperature: options.temperature ?? 1.0,
            ...(Number.isInteger(options.max_tokens) && options.max_tokens > 0
                ? { max_tokens: options.max_tokens } : {}),
      stream: false,                 // 简单起见设为 false，若需要流式可改
    },
    {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${ZHIPU_API_KEY}`,
      },
    }
  );
    const content = response.data.choices[0].message.content;
    return options.returnUsage ? { content, usage: response.data.usage || null } : content;
}

module.exports = { callGLM4Flash };
