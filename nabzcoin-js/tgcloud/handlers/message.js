import { api } from 'sdk';

const HELP_TEXT = [
  '🌊 <b>نبض‌کوین</b>',
  'دستیار فارسی بازار رمزارز',
  '',
  'نسخهٔ JavaScript در حال آماده‌سازی است.',
  'برای دریافت راهنما از /help استفاده کنید.',
  '',
  '<code>اطلاعات بازار توصیهٔ سرمایه‌گذاری نیست.</code>',
].join('\n');

export default async function (message) {
  const text = typeof message?.text === 'string' ? message.text.trim() : '';
  if (!text || !text.startsWith('/')) return;

  const command = text.split(/\s+/, 1)[0].split('@', 1)[0].toLowerCase();
  if (command !== '/start' && command !== '/help') return;

  const chatId = message?.chat?.id;
  if (chatId === undefined || chatId === null) return;

  await api.sendMessage({
    chat_id: chatId,
    text: HELP_TEXT,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  });
}
