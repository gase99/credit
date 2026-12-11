import { EndpointError } from 'sdk';
import { ensureUser, setDigitStyle, setNotifications } from '../lib/repository.js';

export default async function (input, ctx) {
  const telegramUser = ctx?.initData?.user;
  if (!telegramUser?.id) throw new EndpointError('اطلاعات کاربر تلگرام معتبر نیست.');

  const user = await ensureUser(telegramUser);
  let updated = user;

  if (input?.digitStyle !== undefined) {
    if (input.digitStyle !== 'latin' && input.digitStyle !== 'persian') {
      throw new EndpointError('شیوه نمایش ارقام معتبر نیست.');
    }
    updated = await setDigitStyle(user.userId, input.digitStyle);
  }

  if (input?.notificationsEnabled !== undefined) {
    if (typeof input.notificationsEnabled !== 'boolean') {
      throw new EndpointError('وضعیت اعلان‌ها معتبر نیست.');
    }
    updated = await setNotifications(user.userId, input.notificationsEnabled);
  }

  return {
    digitStyle: updated.digitStyle,
    notificationsEnabled: updated.notificationsEnabled,
  };
}
