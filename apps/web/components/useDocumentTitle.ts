import { useEffect } from 'react';

// The tab's name when the page knows a better one than its route did (a bill's title, a
// member's name). A <title> of React's own isn't enough: Next puts the route's title back
// ahead of it on every change of the query. So this one keeps itself first in <head> while
// the view is there, and the route's is left as it was for when it goes.
export function useDocumentTitle(title: string) {
  useEffect(() => {
    const el = document.createElement('title');
    el.textContent = title;
    const first = () => {
      if (document.head.querySelector('title') !== el) document.head.prepend(el);
    };
    first();
    const watch = new MutationObserver(first);
    watch.observe(document.head, { childList: true });
    return () => {
      watch.disconnect();
      el.remove();
    };
  }, [title]);
}
