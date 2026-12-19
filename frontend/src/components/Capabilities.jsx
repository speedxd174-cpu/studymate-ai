// What ShopMate does, laid out like a spec sheet: the job on the left, what
// you get on the right. Each row starts that kind of request.

import Icon from './Icon.jsx';

const ROWS = [
  {
    icon: 'search',
    name: 'Recommends for your needs and budget',
    text: 'Describe the job and the money. You get three to five options that fit, best first, with the reason for each.',
    action: { label: 'Get a recommendation', mode: 'recommend' },
  },
  {
    icon: 'columns',
    name: 'Compares specifications',
    text: 'Name the products. Their specs are set side by side in one table, with the differences that matter explained in plain words.',
    action: { label: 'Compare products', mode: 'compare' },
  },
  {
    icon: 'store',
    name: 'Compares prices across websites',
    text: 'Reports list the prices found at each shop, each with a link to where it was seen, so you can spot the outlier.',
    action: { label: 'Compare prices', mode: 'compare' },
  },
  {
    icon: 'swap',
    name: 'Finds better alternatives',
    text: 'About to buy something? Check whether a rival does the same job better or for less, and what you would give up by switching.',
    action: { label: 'Find alternatives', mode: 'alternatives' },
  },
  {
    icon: 'shield',
    name: 'Flags suspicious listings',
    text: 'Paste a listing. Its address is checked for imitation shop names, its wording for risky payment terms, its website for age, and its price against the usual range.',
    action: { label: 'Check a listing', mode: 'listing' },
  },
  {
    icon: 'trend',
    name: 'Tracks price changes',
    text: 'Add a product to the tracker with a target price. Each check is saved, so you can see whether today is a real drop or the usual price.',
    action: { label: 'Open the price tracker', target: 'tracker' },
  },
];

export default function Capabilities({ onStart, onNavigate }) {
  return (
    <section className="section section--tinted" id="what-it-does" aria-labelledby="what-title">
      <div className="container">
        <div className="section__head">
          <h2 className="section__title" id="what-title">
            What it does
          </h2>
          <p className="section__lead">Six jobs that usually take an evening of open tabs.</p>
        </div>
        <ul className="specs">
          {ROWS.map((row) => (
            <li key={row.name} className="specs__row">
              <h3 className="specs__name">
                <Icon name={row.icon} size={22} />
                {row.name}
              </h3>
              <p className="specs__text">{row.text}</p>
              <button
                type="button"
                className="btn btn--outline btn--compact"
                onClick={() => (row.action.target ? onNavigate(row.action.target) : onStart(row.action.mode))}
              >
                {row.action.label}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
