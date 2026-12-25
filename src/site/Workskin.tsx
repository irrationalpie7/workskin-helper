import { ExportButton } from './ExportButton';

import './texting.css';

export const Workskin = ({ html }: { html: string }) => {
  return (
    <section id="workskin" className="preview-workskin">
      <h2 id="formatted-header">As formatted html</h2>
      <ExportButton html={html} />
      <div dangerouslySetInnerHTML={{ __html: html }} />
    </section>
  );
};
