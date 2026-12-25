export const PreviewButton = ({
  getMarkdown = () => '',
  formatPreview,
}: {
  getMarkdown?: () => string;
  formatPreview: (markdown: string) => void;
}) => {
  return (
    <button
      className="preview-button"
      onClick={() => {
        formatPreview(
          getMarkdown()
            // The editor automatically replaces [ with \[
            .replaceAll('\\[', '[')
            // The editor automatically does \--- if you type --- instead of inserting an hrule
            .replaceAll(/(^|\n)\\---+(\n|$)/g, '\n---\n')
            // The editor automatically does \=\=\= if you type === instead of inserting an hrule
            .replaceAll(/(^|\n)\\=\\=(\\=)+(\n|$)/g, '\n---\n')
            // Remove image heights, because they cause weird stretching when paired with max-width
            // (Mdx editor allows using drag to resize images, but sets both width and height when you do)
            .replaceAll(/(?<=<img [^>]*)height="\d+"/g, ''),
          // FIXME: replace <hr> with ---?
        );
        document.getElementById('formatted-header')?.scrollIntoView();
      }}>
      Preview
    </button>
  );
};
