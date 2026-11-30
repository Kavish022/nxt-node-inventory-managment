// Quote every cell and neutralize spreadsheet formulas in user-controlled text.
export function csv(rows: Array<Array<unknown>>): string {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((value) => {
            const text = String(value ?? "");
            const safe =
              typeof value === "string" && /^[\s]*[=+@-]/.test(text)
                ? `'${text}`
                : text;
            return `"${safe.replace(/"/g, '""')}"`;
          })
          .join(","),
      )
      .join("\r\n")
  );
}
