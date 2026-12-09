export const ExportButton = ({ html }: { html: string }) => {
  return (
    <button
      onClick={() => {
        // console.log(html);
        navigator.clipboard.writeText(html);
      }}
    >
      Export html (copy to clipboard)
    </button>
  );
};
