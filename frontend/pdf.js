import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
export const money = (n) =>
  "₹" +
  (n / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const rs = (n) => money(n).replace("₹", "Rs. ");
export function words(n) {
  if (n < 20)
    return "Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen".split(
      " ",
    )[n];
  for (let [v, label] of [
    [10000000, "Crore"],
    [100000, "Lakh"],
    [1000, "Thousand"],
    [100, "Hundred"],
    [10, ""],
  ])
    if (n >= v)
      return (
        (v === 10
          ? "  Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety".split(
              " ",
            )[Math.floor(n / 10)]
          : words(Math.floor(n / v)) + " " + label) +
        (n % v ? " " + words(n % v) : "")
      );
}
function table(d, y, head, body, options = {}) {
  autoTable(d, {
    startY: y,
    head: head ? [head] : [],
    body,
    theme: "grid",
    styles: { fontSize: 8, cellPadding: 2, textColor: [22, 45, 69] },
    headStyles: { fillColor: [14, 48, 79], textColor: 255 },
    rowPageBreak: "avoid",
    ...options,
  });
  return d.lastAutoTable.finalY + 4;
}
export function invoice(s) {
  let d = new jsPDF(),
    c = s.company,
    b = s.customer;
  d.setTextColor(14, 48, 79);
  d.setFontSize(15);
  d.text(
    s.cancelled ? "CANCELLED" : s.id ? "TAX INVOICE" : "DRAFT INVOICE",
    196,
    15,
    { align: "right" },
  );
  if (c.logo) d.addImage(c.logo, 14, 6, 14, 14);
  let y = table(
    d,
    23,
    null,
    [
      [
        c.name +
          "\n" +
          c.address +
          "\nGSTIN " +
          c.gstin +
          " | " +
          c.phone +
          " | " +
          c.email,
        "Invoice " +
          s.number +
          "\nDate " +
          s.date +
          "\nPlace of supply " +
          s.place,
      ],
      [
        b.name +
          " | GSTIN " +
          (b.gstin || "Unregistered") +
          "\nBill to " +
          b.billing +
          " " +
          b.state +
          " " +
          b.pin +
          "\n" +
          b.phone,
        "Ship to " + (b.shipping || b.billing),
      ],
    ],
    { styles: { fontSize: 10, cellPadding: 3 } },
  );
  let groups = {};
  y = table(
    d,
    y,
    ["#", "Item name", "HSN/SAC", "Qty", "Unit", "Price/unit", "GST", "Amount"],
    s.items.map((i, k) => {
      let key = i.hsn + " / " + i.tax / 100 + "%",
        g = (groups[key] ??= { base: 0, gst: 0, tax: i.tax });
      g.base += i.taxable;
      g.gst += i.gst;
      return [
        k + 1,
        i.name,
        i.hsn,
        i.quantity / 1000,
        i.unit,
        rs(i.rate),
        i.tax / 100 + "%\n" + rs(i.gst),
        rs(i.total),
      ];
    }),
    { columnStyles: { 1: { cellWidth: 45 } } },
  );
  let carry = 0;
  y = table(
    d,
    y,
    [
      "HSN / Rate",
      "Taxable",
      ...(s.local ? ["CGST", "SGST"] : ["IGST"]),
      "Total GST",
    ],
    Object.entries(groups).map(([k, g]) => {
      let half = Math.ceil((g.gst - carry) / 2);
      carry = (carry + g.gst) % 2;
      return [
        k,
        rs(g.base),
        ...(s.local ? [half, g.gst - half] : [g.gst]).map(
          (v) => g.tax / (s.local ? 200 : 100) + "%  " + rs(v),
        ),
        rs(g.gst),
      ];
    }),
  );
  if (y > 216) {
    d.addPage();
    y = 15;
  }
  y = table(
    d,
    y,
    null,
    [
      ["Total quantity", s.quantity / 1000, "Taxable", rs(s.taxable)],
      ["GST", rs(s.gst), "Subtotal", rs(s.subtotal)],
      ["Round off", rs(s.adjustment), "Grand total", rs(s.total)],
      ["Received", rs(s.paid), "Balance", rs(s.balance)],
    ],
    { styles: { fontSize: 10, cellPadding: 2 } },
  );
  d.setFontSize(10);
  d.text("Rupees " + words(s.total / 100) + " Only", 14, y + 2, {
    maxWidth: 180,
  });
  d.text("Authorized signature", 196, y + 24, { align: "right" });
  return d;
}
export function report(title, rows) {
  let d = new jsPDF("landscape");
  d.text(title, 14, 14);
  table(
    d,
    21,
    Object.keys(rows[0]),
    rows.map((r) =>
      Object.values(r).map((v) => String(v).replaceAll("₹", "Rs. ")),
    ),
  );
  return d;
}
export function openPDF(d, print = false) {
  if (print) d.autoPrint();
  window.open(d.output("bloburl"), "_blank");
}
