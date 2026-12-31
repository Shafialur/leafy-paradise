import { rupees } from './format';
import { istDateTime } from './orderText';
import { site } from './site';

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

function slip(order) {
  const rows = order.items
    .map((item) => `<tr><td>${escapeHtml(item.product_name)}</td><td class="num">${item.quantity}</td><td class="num">${escapeHtml(rupees(item.line_total))}</td></tr>`)
    .join('');
  return `
    <section class="slip">
      <header>
        <strong class="brand">${escapeHtml(site.name)}</strong>
        <span>${escapeHtml(site.phoneDisplay)}</span>
      </header>
      <p class="code">Order ${escapeHtml(order.order_code)}</p>
      <p class="meta">${escapeHtml(istDateTime(order.created_at))} | ${escapeHtml(order.status)}${order.payment?.status === 'paid' ? ' | Paid online' : ''}</p>

      <div class="to">
        <p class="label">Deliver to</p>
        <p class="name">${escapeHtml(order.customer_name)}</p>
        <p>${escapeHtml(order.phone)}</p>
        <p>${escapeHtml(order.address)}</p>
        <p>${escapeHtml(order.city)} - ${escapeHtml(order.pincode)}</p>
      </div>

      <table>
        <thead><tr><th>Plant</th><th class="num">Qty</th><th class="num">Amount</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><td>Total (${order.plant_count} plants)</td><td></td><td class="num">${escapeHtml(rupees(order.total_amount))}</td></tr></tfoot>
      </table>

      ${order.gift_note ? `<p><strong>Free gift:</strong> ${escapeHtml(order.gift_note)}</p>` : ''}
      ${order.tracking_id ? `<p><strong>${escapeHtml(site.courier.name)} tracking ID:</strong> ${escapeHtml(order.tracking_id)}</p>` : ''}
      ${order.notes ? `<p><strong>Note:</strong> ${escapeHtml(order.notes)}</p>` : ''}
    </section>`;
}

// Printed in plain black on white: no colours to manage, and it saves ink.
const STYLE = `
  * { box-sizing: border-box; }
  body { margin: 0; font: 14px/1.45 system-ui, sans-serif; }
  .slip { padding: 24px; break-after: page; }
  .slip:last-child { break-after: auto; }
  header { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid; padding-bottom: 8px; }
  .brand { font-size: 18px; }
  .code { font-size: 22px; font-weight: 700; margin: 16px 0 0; }
  .meta { margin: 2px 0 0; }
  .to { border: 1px solid; border-radius: 8px; padding: 12px 16px; margin: 16px 0; }
  .to p { margin: 0; font-size: 16px; }
  .to .label { font-size: 12px; margin-bottom: 4px; }
  .to .name { font-weight: 700; font-size: 18px; }
  table { width: 100%; border-collapse: collapse; margin: 8px 0 16px; }
  th, td { text-align: left; padding: 6px 4px; border-bottom: 1px solid; }
  tfoot td { font-weight: 700; border-bottom: 0; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  p { margin: 6px 0; }
`;

/**
 * Print one packing slip per order (or save them as a PDF from the print
 * dialog). Uses a hidden frame, so it works without opening a new window.
 */
export function printOrders(orders) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(frame);

  const doc = frame.contentDocument;
  doc.open();
  doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(site.name)} orders</title><style>${STYLE}</style></head><body>${orders.map(slip).join('')}</body></html>`);
  doc.close();

  const cleanUp = () => setTimeout(() => frame.remove(), 500);
  frame.contentWindow.addEventListener('afterprint', cleanUp);
  // Let the frame lay itself out before the print dialog opens.
  setTimeout(() => {
    frame.contentWindow.focus();
    frame.contentWindow.print();
  }, 150);
}
