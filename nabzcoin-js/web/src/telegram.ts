import { init } from '@tma.js/sdk-react';

type EndpointError = { message?: string; type?: string };
type ServerlessBridge = {
  call<T>(
    name: string,
    input: Record<string, unknown>,
    callback: (error: EndpointError | null, result?: T) => void,
  ): void;
};

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        ready?: () => void;
        expand?: () => void;
        Serverless?: ServerlessBridge;
      };
    };
  }
}

export function initializeTelegram(): boolean {
  try {
    init();
  } catch {
    // The Mini App can still render in a regular browser preview.
  }

  const webApp = window.Telegram?.WebApp;
  webApp?.ready?.();
  webApp?.expand?.();
  return Boolean(webApp?.Serverless?.call);
}

export function hasServerlessBridge(): boolean {
  return Boolean(window.Telegram?.WebApp?.Serverless?.call);
}

export function callEndpoint<T>(
  name: string,
  input: Record<string, unknown> = {},
): Promise<T> {
  const bridge = window.Telegram?.WebApp?.Serverless;
  if (!bridge?.call) {
    return Promise.reject(new Error('این پیش‌نمایش به سرور تلگرام متصل نیست.'));
  }

  return new Promise((resolve, reject) => {
    bridge.call<T>(name, input, (error, result) => {
      if (error) {
        reject(new Error(error.message || 'درخواست ناموفق بود.'));
        return;
      }
      if (result === undefined) {
        reject(new Error('پاسخ سرور خالی است.'));
        return;
      }
      resolve(result);
    });
  });
}
