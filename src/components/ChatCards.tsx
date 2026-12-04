import type { ChatUi } from './chat-api';

const bdt = new Intl.NumberFormat('en-BD', { style: 'currency', currency: 'BDT', currencyDisplay: 'code' });
const litres = (value: string | number) => typeof value === 'number' ? `${value} L` : value;

export function ChatCards({ ui }: { ui: ChatUi }) {
  const { summary, dealers } = ui;
  return (
    <>
      {summary && (
        <section className="studio-chat-card" aria-label="Paint consultation summary">
          <h3>{summary.title || 'Paint consultation summary'}</h3>
          {summary.shades.length > 0 && (
            <ul className="studio-chat-swatches" aria-label="Recommended shades">
              {summary.shades.map((shade, index) => (
                <li key={index}>
                  {shade.hex && <span aria-hidden="true" style={{ backgroundColor: shade.hex }} />}
                  <div>{shade.name}{shade.name && shade.code ? ' · ' : ''}{shade.code}</div>
                </li>
              ))}
            </ul>
          )}
          {summary.products.map((product, index) => (
            <div className="studio-chat-product" key={index}>
              <strong>{product.name}</strong>
              {product.finish && <div>{product.finish}</div>}
              {product.note && <div>{product.note}</div>}
              {product.litres !== undefined && <div>Paint needed · {litres(product.litres)}</div>}
              {product.packs.length > 0 && (
                <ul aria-label="Pack sizes">
                  {product.packs.map((pack, packIndex) => (
                    <li key={packIndex}>
                      {pack.count !== undefined && `${pack.count} × `}{pack.size}{pack.unit && ` ${pack.unit}`}
                      {pack.costBdt !== undefined && ` · ${bdt.format(pack.costBdt)}`}
                    </li>
                  ))}
                </ul>
              )}
              {product.costBdt !== undefined && <div>Estimated cost · {bdt.format(product.costBdt)}</div>}
            </div>
          ))}
          {summary.litres !== undefined && <div>Total paint · {litres(summary.litres)}</div>}
          {summary.costBdt !== undefined && <div>Estimated total · {bdt.format(summary.costBdt)}</div>}
          {summary.assumptions.length > 0 && (
            <div>
              <strong>Assumptions</strong>
              <ul>{summary.assumptions.map((assumption, index) => <li key={index}>{assumption}</li>)}</ul>
            </div>
          )}
        </section>
      )}
      {dealers.map((dealer, index) => {
        const phone = /^[+\d][\d ()-]{5,24}$/.test(dealer.phone) ? dealer.phone.replace(/[ ()-]/g, '') : '';
        return (
          <section className="studio-chat-card" key={index} aria-label="Dealer information">
            <h3>{dealer.name}</h3>
            {dealer.address && <div>{dealer.address}</div>}
            {dealer.area && <div>{dealer.area}</div>}
            {dealer.hours && <div>{dealer.hours}</div>}
            {phone ? <a href={`tel:${phone}`}>{dealer.phone}</a> : dealer.phone && <div>{dealer.phone}</div>}
          </section>
        );
      })}
    </>
  );
}
