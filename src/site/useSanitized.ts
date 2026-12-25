import DOMPurify from 'dompurify';
import { useEffect, useState } from 'react';

import { parse } from '../marked/parser';

export const useSanitized = (markdown: string) => {
  const [sanitized, setSanitized] = useState<string>('');

  useEffect(() => {
    parse(markdown).then((md) =>
      setSanitized(
        DOMPurify.sanitize(md, {
          // No need for svg or mathml
          USE_PROFILES: { html: true },
          // These could theoretically cause problems, so remove them
          FORBID_TAGS: ['style', 'script'],
        }),
      ),
    );
  }, [markdown]);

  return sanitized;
};
