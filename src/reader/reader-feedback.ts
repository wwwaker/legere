import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

const NOTICE_MS = 900;

export type WindowFullscreen = { active: boolean; set: (active: boolean) => void };

export function useReaderFeedback(host: RefObject<HTMLElement | null>, windowFullscreen?: WindowFullscreen) {
  const [notice, setNotice] = useState<string | null>(null);
  const [localFullscreen, setLocalFullscreen] = useState(false);
  const fullscreen = windowFullscreen?.active ?? localFullscreen;
  const setFullscreen = windowFullscreen?.set ?? setLocalFullscreen;
  const managesFullscreen = windowFullscreen === undefined;
  const noticeTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    },
    [],
  );

  const showNotice = useCallback((text: string) => {
    setNotice(text);
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), NOTICE_MS);
  }, []);

  /// 全屏阅读：用 Tauri 的窗口 API，不改任何后端契约。
  const toggleFullscreen = useCallback(async () => {
    const next = !fullscreen;
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().setFullscreen(next);
      setFullscreen(next);
      showNotice(next ? "已进入全屏，Esc 退出阅读" : "已退出全屏");
    } catch (err) {
      // 全屏失败不该打断阅读：提示一句即可（受限环境/权限不足时会走到这里）。
      console.warn("切换全屏失败", err);
      showNotice("当前环境不支持全屏");
    }
  }, [fullscreen, setFullscreen, showNotice]);

  // 离开阅读器时一定退出全屏，别把用户锁在全屏窗口里。
  useEffect(
    () => () => {
      if (!managesFullscreen) return;
      void import("@tauri-apps/api/window")
        .then(({ getCurrentWindow }) => getCurrentWindow().setFullscreen(false))
        .catch(() => undefined);
    },
    [managesFullscreen],
  );

  // 复制选中文字后给一句「已复制」（docs/16 §6 的第 3 条文案，之前没接）。
  useEffect(() => {
    const onCopy = (): void => {
      const selection = window.getSelection();
      if (selection?.anchorNode && host.current?.contains(selection.anchorNode) &&
          selection.toString().length > 0) showNotice("已复制");
    };
    document.addEventListener("copy", onCopy);
    return () => document.removeEventListener("copy", onCopy);
  }, [host, showNotice]);

  return { notice, showNotice, fullscreen, toggleFullscreen };
}
