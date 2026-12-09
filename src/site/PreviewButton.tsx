export const PreviewButton = ({
  getMarkdown = () => "",
  formatPreview,
}: {
  getMarkdown?: () => string;
  formatPreview: (markdown: string) => void;
}) => {
  return (
    <button
      className="preview-button"
      onClick={() => {
        // console.log(getMarkdown());
        formatPreview(
          getMarkdown()
            // The editor automatically replaces [ with \[
            .replaceAll("\\[", "[")
            // The editor automatically does \--- if you type --- instead of inserting an hrule
            .replaceAll(/(^|\n)\\---+(\n|$)/g, "\n---\n")
            // The editor automatically does \=\=\= if you type === instead of inserting an hrule
            .replaceAll(/(^|\n)\\=\\=(\\=)+(\n|$)/g, "\n---\n"),
        );
        document.getElementById("formatted-header")?.scrollIntoView();
      }}
    >
      Preview
    </button>
  );
};
