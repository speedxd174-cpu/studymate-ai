// The readable part of a report: its title plus its sections.
// Used on the home page and again on the History page.

import { useMemo } from 'react';
import Icon from './Icon.jsx';
import Markdown from './Markdown.jsx';
import { linkCitations, parseReport } from '../services/formatReport.js';

const SECTION_ICONS = {
  verdict: 'flag',
  picks: 'table',
  table: 'columns',
  price: 'tag',
  swap: 'swap',
  warning: 'alert',
  steps: 'shield',
  ok: 'check',
  reason: 'lightbulb',
  other: 'dot',
};

export default function ReportBody({ report, sources = [], fallbackTitle, titleId }) {
  const parsed = useMemo(() => parseReport(report), [report]);
  const cite = (text) => linkCitations(text, sources);

  return (
    <div className="report-body">
      <h2 className="report-body__title" id={titleId}>
        {parsed.title || fallbackTitle}
      </h2>

      <Markdown>{cite(parsed.intro)}</Markdown>

      {parsed.sections.map((section, index) => (
        <section key={`${section.heading}-${index}`} className={`report-section report-section--${section.kind}`}>
          <h3 className="report-section__heading">
            <span className="report-section__icon">
              <Icon name={SECTION_ICONS[section.kind]} size={18} />
            </span>
            {section.heading}
          </h3>
          <Markdown>{cite(section.body)}</Markdown>
        </section>
      ))}
    </div>
  );
}
